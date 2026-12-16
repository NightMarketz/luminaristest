import { EstadoTarefa } from '../schemas/estado-tarefa.ts';
import type { Limites } from '../schemas/limites.ts';
import type { LinhaAuditoria } from '../schemas/linha-auditoria.ts';
import { hashDoManifestoDeRelease, ManifestoRelease } from '../schemas/manifesto-release.ts';
import { type Assinatura, nomeDeRelease } from '../schemas/manifesto.ts';
import type { Ambiente } from './ambiente.ts';
import { comTrava, lerEstado, lerGravado } from './armazem.ts';
import { ultimaLinha } from './auditoria.ts';
import type { Colhido, Contexto, Opcoes } from './contexto.ts';
import { ErroDoMotor, guarda, uso } from './erros.ts';
import { arquivoDaWorktree } from './lugar.ts';
import { avaliar, type Conferencia } from './maquina.ts';
import { acertarTrilha, campoDoComando, conferirPacote, gravarComTrilha, linhaDaTrilha } from './registro.ts';

/**
 * O sign-off (F-HAR-8 a, BRIEF §4.9): o dono assina o release, e o fast-track assina a própria tarefa. O motor só
 * confere a assinatura que está no manifesto; quem a grava lá é a fase G. Conferir é comparar o hash: prova que o
 * conteúdo é o que foi assinado, e não quem assinou.
 */
function conferirAssinatura(assinatura: Assinatura | undefined, hash: string, de: string): Conferencia {
  if (!assinatura) return { ok: false, motivo: `${de} sem assinatura` };
  if (assinatura.sha256_manifesto !== hash) return { ok: false, motivo: `a assinatura de ${de} é de outro conteúdo` };
  return { ok: true };
}

/**
 * `assinado` sem `--release`: só a tarefa que está no fast-track agora. Um `PLAN_APPROVED` depois dele (o dono liberou o
 * disjuntor, ou a spec voltou) a põe no ciclo normal, e ela assina no release (dono, 2026-12-16, L-20261203-214429-81b9).
 */
export function assinado(ctx: Contexto): Colhido {
  const entrada = ultimaLinha(ctx.amb.raiz, ctx.tarefa.task_id, (l) =>
    l.tipo === 'transicao' && (l.para === 'FAST_TRACK_HOTFIX' || l.para === 'PLAN_APPROVED'));
  if (entrada?.para !== 'FAST_TRACK_HOTFIX') {
    return { fatos: { assinatura: { ok: false, motivo: 'o sign-off é do release (F-HAR-8): use --release <tag>' } } };
  }
  const { pacote, hash, manifesto, caminho } = conferirPacote(ctx);
  if (!pacote.ok) return { fatos: { assinatura: pacote } };
  const assinatura = conferirAssinatura(manifesto?.assinatura, hash as string, caminho);
  return { fatos: { assinatura }, marca: { sha256_assinado: hash } };
}

interface Pacote { tag: string; tarefas: ManifestoRelease['tarefas']; hash: string }

function lerRelease(repo: string, tag: string, pedido = `evidence/${tag}/release.json`): Pacote {
  const caminho = arquivoDaWorktree(repo, pedido, 'o manifesto de release');
  const lido = lerGravado(caminho, ManifestoRelease);
  if (!lido) throw guarda(`manifesto de release não encontrado em ${caminho}`);
  if (lido.dado.release !== tag) throw guarda(`${caminho} é do release ${lido.dado.release}`);
  const hash = hashDoManifestoDeRelease(lido.bruto);
  const conferida = conferirAssinatura(lido.dado.assinatura, hash, caminho);
  if (!conferida.ok) throw guarda(conferida.motivo);
  return { tag, tarefas: lido.dado.tarefas, hash };
}

/** A trilha guarda 180 dias: sem a linha, vale a tag que está no estado. */
function assinadoPorOutro(raiz: string, id: string, hash: string): boolean {
  const linha = ultimaLinha(raiz, id, (l) => l.tipo === 'transicao' && l.evento === 'assinado');
  return ![undefined, hash].includes(campoDoComando(linha, 'sha256_assinado') as string | undefined);
}

/** A transição de uma tarefa do pacote; `undefined` = já está em `DONE` por este release. */
function assinarTarefa(
  amb: Ambiente, { tag, hash: doRelease }: Pacote, { task_id: id, sha256_manifesto }: ManifestoRelease['tarefas'][number],
  opcoes: Opcoes, limites: Limites,
): { nova: EstadoTarefa; linha: LinhaAuditoria } | undefined {
  const recusa = (motivo: string): ErroDoMotor => guarda(`release ${tag}, ${id}: ${motivo}`);
  const tarefa = lerEstado(amb.raiz, id);
  if (!tarefa) throw recusa('a tarefa não existe');
  if (tarefa.estado === 'DONE' && tarefa.release === tag) {
    if (assinadoPorOutro(amb.raiz, id, doRelease)) throw recusa('já foi assinada por outro conteúdo deste release');
    return undefined;
  }
  // `--manifesto` aqui é o do release; o da tarefa fica sempre no lugar dele
  const ctx: Contexto = { amb, tarefa, evento: 'assinado', opcoes: { ...opcoes, manifesto: undefined } };
  const { pacote, hash, manifesto } = conferirPacote(ctx);
  if (!pacote.ok) throw recusa(pacote.motivo);
  if (hash !== sha256_manifesto) throw recusa('o manifesto da tarefa mudou depois de o release ser montado');
  if (manifesto?.release !== undefined && manifesto.release !== tag) throw recusa(`o manifesto é do ${manifesto.release}`);
  const veredito = avaliar(tarefa, 'assinado', { assinatura: { ok: true }, limites });
  if (!veredito.ok) throw new ErroDoMotor(veredito.saida, recusa(veredito.motivo).message);
  const nova = EstadoTarefa.parse({ ...tarefa, estado: veredito.para, release: tag, atualizado_em: amb.agora().toISOString() });
  return { nova, linha: linhaDaTrilha(ctx, 'transicao', veredito.para, { sha256_assinado: doRelease }) };
}

/**
 * `assinado --release <tag>`: confere o pacote inteiro antes de gravar a primeira tarefa. Uma tarefa que não confere
 * recusa todas. Se a gravação parar no meio, repetir termina as que faltam.
 */
export async function assinarRelease(amb: Ambiente, id: string, opcoes: Opcoes, limites: Limites): Promise<string> {
  const tag = opcoes.release ?? '';
  if (!nomeDeRelease.safeParse(tag).success) throw uso(`--release pede release-AAAAMMDD-HHMM: ${tag}`);
  const release = lerRelease(amb.repo, tag, opcoes.manifesto);
  const ids = release.tarefas.map((t) => t.task_id);
  if (!ids.includes(id)) throw guarda(`${id} não está no release ${tag}`);
  return comTrava(amb.raiz, ids, () => {
    for (const t of ids) acertarTrilha(amb.raiz, t);
    const pendentes = release.tarefas.flatMap((t) => assinarTarefa(amb, release, t, opcoes, limites) ?? []);
    if (pendentes.length === 0) return `repetido: o release ${tag} já está assinado; nenhuma transição nova`;
    for (const { nova, linha } of pendentes) gravarComTrilha(amb.raiz, nova, linha);
    return `release ${tag}: ${pendentes.map((p) => p.nova.task_id).join(', ')} -> DONE`;
  });
}
