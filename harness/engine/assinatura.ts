import { resolve } from 'node:path';
import { EstadoTarefa } from '../schemas/estado-tarefa.ts';
import type { Limites } from '../schemas/limites.ts';
import { hashDoManifestoDeRelease, ManifestoRelease } from '../schemas/manifesto-release.ts';
import { type Assinatura, nomeDeRelease } from '../schemas/manifesto.ts';
import type { Ambiente } from './ambiente.ts';
import { comTrava, lerEstado, lerGravado } from './armazem.ts';
import { lerTrilha } from './auditoria.ts';
import { ErroDoMotor, guarda, uso } from './erros.ts';
import { avaliar, type Conferencia } from './maquina.ts';
import { conferirPacote, gravarComTrilha, linhaDaTrilha } from './registro.ts';
import type { Colhido, Contexto, Opcoes } from './transicao.ts';

/**
 * O sign-off (F-HAR-8 a, BRIEF §4.9): o dono assina o release, e o fast-track assina a própria tarefa. O motor só
 * confere a assinatura que está no manifesto; quem a grava lá é a fase G.
 */
function conferirAssinatura(assinatura: Assinatura | undefined, hash: string, de: string): Conferencia {
  if (!assinatura) return { ok: false, motivo: `${de} sem assinatura` };
  if (assinatura.sha256_manifesto !== hash) return { ok: false, motivo: `a assinatura de ${de} é de outro conteúdo` };
  return { ok: true };
}

/** `assinado` sem `--release`: só a tarefa que passou pelo fast-track. */
export function assinado(ctx: Contexto): Colhido {
  const urgente = lerTrilha(ctx.amb.raiz).some((l) => l.task_id === ctx.tarefa.task_id && l.para === 'FAST_TRACK_HOTFIX');
  if (!urgente) {
    return { fatos: { assinatura: { ok: false, motivo: 'o sign-off é do release (F-HAR-8): use --release <tag>' } } };
  }
  const { pacote, hash, manifesto, caminho } = conferirPacote(ctx);
  if (!pacote.ok) return { fatos: { assinatura: pacote } };
  const assinatura = conferirAssinatura(manifesto?.assinatura, hash as string, caminho);
  return { fatos: { assinatura }, marca: { sha256_assinado: hash } };
}

function lerRelease({ repo }: Ambiente, tag: string, manifesto?: string): { tarefas: ManifestoRelease['tarefas']; hash: string } {
  const caminho = resolve(repo, manifesto ?? `evidence/${tag}/release.json`);
  const lido = lerGravado(caminho, ManifestoRelease);
  if (!lido) throw guarda(`manifesto de release não encontrado em ${caminho}`);
  if (lido.dado.release !== tag) throw guarda(`${caminho} é do release ${lido.dado.release}`);
  const hash = hashDoManifestoDeRelease(lido.bruto);
  const conferida = conferirAssinatura(lido.dado.assinatura, hash, caminho);
  if (!conferida.ok) throw guarda(conferida.motivo);
  return { tarefas: lido.dado.tarefas, hash };
}

/** A transição de uma tarefa do pacote; `undefined` = já está em `DONE` por este release. */
function assinarTarefa(amb: Ambiente, tag: string, id: string, sha256: string, doRelease: string, limites: Limites) {
  const recusa = (motivo: string) => `release ${tag}, ${id}: ${motivo}`;
  const tarefa = lerEstado(amb.raiz, id);
  if (!tarefa) throw guarda(recusa('a tarefa não existe'));
  if (tarefa.estado === 'DONE' && tarefa.release === tag) return undefined;
  const ctx: Contexto = { amb, tarefa, evento: 'assinado', opcoes: { release: tag }, limites };
  const { pacote, hash, manifesto } = conferirPacote(ctx);
  if (!pacote.ok) throw guarda(recusa(pacote.motivo));
  if (hash !== sha256) throw guarda(recusa('o manifesto da tarefa mudou depois de o release ser montado'));
  if (manifesto?.release !== undefined && manifesto.release !== tag) throw guarda(recusa(`o manifesto é do ${manifesto.release}`));
  const veredito = avaliar(tarefa, 'assinado', { assinatura: { ok: true }, limites });
  if (!veredito.ok) throw new ErroDoMotor(veredito.saida, recusa(veredito.motivo));
  const nova = EstadoTarefa.parse({ ...tarefa, estado: veredito.para, release: tag, atualizado_em: amb.agora().toISOString() });
  return { nova, linha: linhaDaTrilha(ctx, 'transicao', veredito.para, { sha256_assinado: doRelease }) };
}

/**
 * `assinado --release <tag>`: confere o pacote inteiro antes de gravar a primeira tarefa. Uma tarefa que não confere
 * recusa todas. Se a gravação parar no meio, repetir termina as que faltam.
 */
export async function assinarRelease(amb: Ambiente, id: string, opcoes: Opcoes, limites: Limites): Promise<string> {
  const tag = opcoes.release as string;
  if (!nomeDeRelease.safeParse(tag).success) throw uso(`--release pede release-AAAAMMDD-HHMM: ${tag}`);
  const { tarefas, hash } = lerRelease(amb, tag, opcoes.manifesto);
  const ids = tarefas.map((t) => t.task_id);
  if (!ids.includes(id)) throw guarda(`${id} não está no release ${tag}`);
  return comTrava(amb.raiz, ids, () => {
    const pendentes = tarefas.flatMap((t) => assinarTarefa(amb, tag, t.task_id, t.sha256_manifesto, hash, limites) ?? []);
    if (pendentes.length === 0) return `repetido: o release ${tag} já está assinado; nada gravado`;
    for (const { nova, linha } of pendentes) gravarComTrilha(amb.raiz, nova, linha);
    return `release ${tag}: ${pendentes.map((p) => p.nova.task_id).join(', ')} -> DONE`;
  });
}
