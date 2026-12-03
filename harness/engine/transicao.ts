import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { EstadoTarefa } from '../schemas/estado-tarefa.ts';
import { Evento } from '../schemas/evento.ts';
import { Limites } from '../schemas/limites.ts';
import type { LinhaAuditoria } from '../schemas/linha-auditoria.ts';
import { canonico, hashDoManifesto, Manifesto } from '../schemas/manifesto.ts';
import type { Ambiente } from './ambiente.ts';
import { comTrava, lerEstado, lerGravado, prepararEstado } from './armazem.ts';
import { espelharNaCaixa, noDaLacuna, sessoesNaCaixa, tomar } from './caixa.ts';
import { ErroDoMotor, guarda, infra, uso } from './erros.ts';
import { acrescentar, lerTrilha, ultimaLinha } from './auditoria.ts';
import { anotarNaFila, type ItemDaFila } from './fila.ts';
import { avaliar, type Conferencia, type Fatos, linhasDe, repetida } from './maquina.ts';
import { lerPr, type PrLido, somenteLeitura } from './merge-queue.ts';
import { lerSpec, temForkPendente, writeSetEfetivo } from './no.ts';
import { primeiraLinha } from './processo.ts';
import { ambiguidade, e2eOk, lerSaida, limite, mortaJaContada, revisaoPass, type SaidaLida, saidaLida } from './saida.ts';

/** `transicao <task_id> <evento>`: mede os fatos, avalia na máquina e grava estado e trilha sob a trava. */

export const OPCOES = ['saida', 'pr', 'frase', 'release', 'rotina', 'sessao', 'motivo', 'manifesto'] as const;
export type Opcao = (typeof OPCOES)[number];
export type Opcoes = Partial<Record<Opcao, string>>;

/** Opção aceita e ignorada é defeito: cada evento recusa (saída 2) o que não lê. */
export const DO_EVENTO: Readonly<Record<Evento, { aceita: readonly Opcao[]; exige?: readonly Opcao[] }>> = {
  spec_entregue: { aceita: [] },
  incidente_critico: { aceita: [] },
  plano_aprovado: { aceita: [] },
  despacho: { aceita: ['rotina', 'sessao'], exige: ['rotina', 'sessao'] },
  saida_lida: { aceita: ['saida', 'pr'] },
  ci_verde: { aceita: ['pr'] },
  ci_vermelho: { aceita: ['pr'] },
  revisao_pass: { aceita: ['saida', 'pr'] },
  revisao_reprova: { aceita: ['pr'] },
  merge_observado: { aceita: ['pr'] },
  e2e_ok: { aceita: ['saida', 'pr'] },
  e2e_falhou: { aceita: ['motivo'], exige: ['motivo'] },
  pacote_pronto: { aceita: ['manifesto', 'pr'] },
  assinado: { aceita: ['release', 'manifesto'] },
  ambiguidade: { aceita: ['saida'] },
  limite: { aceita: ['saida', 'motivo'] },
  pr_fechado: { aceita: ['motivo', 'pr'], exige: ['motivo'] },
  assinatura_recusada: { aceita: ['frase'], exige: ['frase'] },
  dono_libera: { aceita: ['frase', 'sessao'], exige: ['frase', 'sessao'] },
  dono_cancela: { aceita: ['frase', 'sessao'], exige: ['frase', 'sessao'] },
};

/** `ator` dono = o motor não autentica ninguém: registra a frase citada e quem chamou (BRIEF §4.10). */
const DO_DONO: readonly Evento[] = ['assinado', 'assinatura_recusada', 'dono_libera', 'dono_cancela'];

export interface Contexto {
  amb: Ambiente; tarefa: EstadoTarefa; evento: Evento; opcoes: Opcoes; limites: Limites;
  /** Só em `saida_lida`, lido antes da checagem de repetição (o mesmo envelope é o mesmo evento). */
  saida?: SaidaLida;
}
/** O que o motor mediu que também fica na linha da trilha. */
export type Marca = { sem_envelope?: true; e2e?: 'verde' | 'nao_aplicavel' };
export interface Colhido {
  fatos: Omit<Fatos, 'limites'>; muda?: Partial<EstadoTarefa>; fila?: ItemDaFila; marca?: Marca;
  /** A pergunta de uma ambiguidade, que a caixa guarda no destino. */
  pergunta?: string;
}
type Coletor = (ctx: Contexto) => Colhido | Promise<Colhido>;

export const lerLimites = (): Limites =>
  Limites.parse(JSON.parse(readFileSync(new URL('../limits.json', import.meta.url), 'utf8')));

const specDe = ({ amb, tarefa }: Contexto) => lerSpec(amb.repo, tarefa.spec_id);

/** O nó do plano de uma tarefa. Para lacuna, o campo `no` da caixa. */
export const noDaTarefa = (amb: Ambiente, tarefa: EstadoTarefa): string | undefined =>
  (tarefa.tipo === 'no' ? tarefa.task_id : noDaLacuna(amb, tarefa.task_id));

function prDe({ amb, tarefa }: Contexto): PrLido | undefined {
  return tarefa.pr === undefined ? undefined : lerPr(amb.gh, tarefa.pr);
}

const doDia = (d: Date): string => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/** O que a trilha guarda de cada chamada, além do evento: quem chamou e o que citou. */
const comandoDe = (opcoes: Opcoes, marca?: Marca): string | undefined => {
  const { rotina, sessao, frase, motivo, release } = opcoes;
  const texto = canonico({ rotina, sessao, frase, motivo, release, ...marca });
  if (texto === '{}') return undefined;
  if (texto.length > 500) throw guarda(`frase ou motivo longo demais para a trilha (${texto.length} de 500)`);
  return texto;
};

const campoDoComando = (linha: LinhaAuditoria | undefined, campo: string): unknown =>
  linha?.comando ? (JSON.parse(linha.comando) as Record<string, unknown>)[campo] : undefined;

/**
 * Sessões que a rotina abriu hoje (dia local). As de lacuna são contadas pela caixa; as de nó, que a caixa não vê,
 * pelas linhas de `despacho` da trilha.
 */
function sessoesHoje({ amb, opcoes }: Contexto): number {
  const rotina = opcoes.rotina as string;
  const hoje = doDia(amb.agora());
  const deNo = lerTrilha(amb.raiz).filter((l) => l.evento === 'despacho' && !l.task_id?.startsWith('L-')
    && doDia(new Date(l.ts)) === hoje && campoDoComando(l, 'rotina') === rotina).length;
  return sessoesNaCaixa(amb, rotina) + deNo;
}

function ciDoPr({ amb, tarefa }: Contexto): 'verde' | 'nao_verde' {
  const r = somenteLeitura(amb.gh)(['pr', 'checks', String(tarefa.pr), '--json', 'bucket,name,state']);
  let baldes: string[];
  try {
    baldes = (JSON.parse(r.stdout) as { bucket: string }[]).map((c) => c.bucket);
  } catch {
    // o gh sai com código ≠ 0 quando há check vermelho ou pendente, e ainda assim imprime o JSON
    throw infra(`gh pr checks ${tarefa.pr} saiu com ${r.status}: ${primeiraLinha(r.stderr)}`);
  }
  const bons = baldes.every((b) => b === 'pass' || b === 'skipping');
  return bons && baldes.includes('pass') ? 'verde' : 'nao_verde';
}

function revisorObrigatorio({ amb, tarefa }: Contexto): boolean {
  const r = amb.classeRisco(['pr', String(tarefa.pr), '--json']);
  try {
    const { revisor } = JSON.parse(r.stdout) as { revisor: unknown };
    if (typeof revisor === 'boolean') return revisor;
  } catch { /* cai na recusa abaixo */ }
  throw infra(`classe-risco pr ${tarefa.pr} saiu com ${r.status}: ${primeiraLinha(r.stderr)}`);
}

export const arquivoDoManifesto = ({ amb, tarefa, opcoes }: Contexto): string =>
  resolve(amb.repo, opcoes.manifesto ?? `evidence/${tarefa.task_id}/manifest.json`);

/** `EVIDENCE_READY → HUMAN_SIGNOFF`: o manifesto da tarefa existe e é desta tarefa. Quem o compila é a fase G. */
function conferirPacote(ctx: Contexto): { pacote: Conferencia; hash?: string; caminho: string } {
  const caminho = arquivoDoManifesto(ctx);
  const lido = lerGravado(caminho, Manifesto);
  const nao = (motivo: string) => ({ pacote: { ok: false as const, motivo }, caminho });
  if (!lido) return nao(`manifesto não encontrado em ${caminho}`);
  const { dado } = lido;
  const t = ctx.tarefa;
  if (dado.task_id !== t.task_id) return nao(`o manifesto é da tarefa ${dado.task_id}`);
  if (dado.spec_id !== t.spec_id || dado.spec_hash !== t.spec_hash) return nao('o manifesto cita outro BRIEF (spec_id ou spec_hash)');
  if (dado.pr !== t.pr) return nao(`o manifesto cita o PR ${dado.pr}, a tarefa o ${t.pr ?? '(nenhum)'}`);
  return { pacote: { ok: true }, hash: hashDoManifesto(lido.bruto), caminho };
}

const comFrase: Coletor = ({ opcoes }) => ({ fatos: { frase: opcoes.frase } });
const semFatos: Coletor = () => ({ fatos: {} });

/** Quem não está aqui não mede nada: a guarda que precisa do fato recusa. */
export const COLETORES: Partial<Record<Evento, Coletor>> = {
  spec_entregue: (ctx) => {
    const spec = specDe(ctx);
    return { fatos: { spec }, muda: { spec_hash: spec?.hash } };
  },
  // O fato do incidente vem do sanitizador (fase H); até lá a guarda recusa.
  incidente_critico: (ctx) => {
    const spec = specDe(ctx);
    return { fatos: { spec }, muda: { spec_hash: spec?.hash } };
  },
  plano_aprovado: async (ctx) => {
    const spec = specDe(ctx);
    const noId = noDaTarefa(ctx.amb, ctx.tarefa);
    const writeSet = noId ? await writeSetEfetivo(ctx.amb.repo, noId, spec) : undefined;
    return { fatos: { spec, forkPendente: spec && temForkPendente(spec.texto), writeSet } };
  },
  despacho: (ctx) => ({ fatos: { sessoesHoje: sessoesHoje(ctx) } }),
  ci_verde: (ctx) => {
    const pr = prDe(ctx);
    if (!pr) return { fatos: {} };
    return { fatos: { pr, ci: ciDoPr(ctx), revisorObrigatorio: revisorObrigatorio(ctx) }, muda: { head_sha: pr.head } };
  },
  merge_observado: (ctx) => ({ fatos: { pr: prDe(ctx) } }),
  pr_fechado: (ctx) => ({ fatos: { pr: prDe(ctx), motivo: ctx.opcoes.motivo } }),
  e2e_falhou: ({ opcoes }) => ({ fatos: { motivo: opcoes.motivo } }),
  saida_lida: saidaLida,
  ambiguidade,
  limite,
  revisao_pass: revisaoPass,
  e2e_ok: e2eOk,
  pacote_pronto: (ctx) => {
    const { pacote, hash, caminho } = conferirPacote(ctx);
    return {
      fatos: { pacote },
      fila: {
        tipo: 'gate-humano',
        alvo: ctx.tarefa.task_id,
        travou: `o pacote de evidência ${caminho} (hash ${hash}, PR #${ctx.tarefa.pr}) espera a assinatura do dono`,
        opcoes: [
          '(recomendada) ler a evidência e assinar; custo: a leitura',
          'recusar: transição `assinatura_recusada` com a sua frase; a tarefa para em CIRCUIT_BREAKER_TRIPPED',
        ],
        destrava: 'o evento `assinado` leva a tarefa a DONE; sem resposta o release fica parado (G5)',
      },
    };
  },
  assinatura_recusada: comFrase,
  dono_libera: comFrase,
  dono_cancela: comFrase,
};

/** Por que a tarefa parou: o que quem chamou citou ou, sem isso, o que o motor mediu. */
function porqueParou({ tarefa, evento, opcoes }: Contexto, codigo?: string): string {
  const medido = `${codigo ? `${codigo}, ` : ''}tentativa ${tarefa.attempt}, rodada ${tarefa.rodada_revisao}`;
  return `${evento} em ${tarefa.estado}: ${opcoes.motivo ?? opcoes.frase ?? medido}`;
}

/** Toda entrada em `CIRCUIT_BREAKER_TRIPPED` ou `BLOCKED_AMBIGUITY` deixa um item para o dono. */
function itemDeParada(ctx: Contexto, para: EstadoTarefa['estado'], codigo?: string): ItemDaFila | undefined {
  if (para !== 'CIRCUIT_BREAKER_TRIPPED') return undefined;
  const { tarefa } = ctx;
  return {
    tipo: 'outro',
    alvo: tarefa.task_id,
    travou: porqueParou(ctx, codigo),
    opcoes: [
      '(recomendada) ler a trilha e liberar com `dono_libera` e a sua frase; custo: a tarefa gasta novas tentativas',
      'cancelar com `dono_cancela` e a sua frase; custo: o trabalho da tarefa é descartado',
    ],
    destrava: '`dono_libera` volta a PLAN_APPROVED; `dono_cancela` encerra em CANCELLED',
  };
}

export function linhaDaTrilha(
  ctx: Contexto, tipo: LinhaAuditoria['tipo'], para: EstadoTarefa['estado'], marca?: Marca,
): LinhaAuditoria {
  return {
    versao: 1,
    ts: ctx.amb.agora().toISOString(),
    ator: DO_DONO.includes(ctx.evento) ? 'dono' : 'motor',
    tipo,
    task_id: ctx.tarefa.task_id,
    de: ctx.tarefa.estado,
    para,
    evento: ctx.evento,
    comando: comandoDe(ctx.opcoes, marca),
  };
}

/** Estado em temporário, linha na trilha, `rename`: sem linha não há estado novo. */
export function gravarComTrilha(raiz: string, tarefa: EstadoTarefa, linha: LinhaAuditoria): void {
  const preparado = prepararEstado(raiz, tarefa);
  try {
    acrescentar(raiz, linha);
  } catch (e) {
    preparado.descartar();
    throw e instanceof ErroDoMotor ? e : infra(`não gravei a trilha: ${(e as Error).message}`);
  }
  preparado.publicar();
}

const jaEsta = (t: EstadoTarefa): string => `repetido: ${t.task_id} já está em ${t.estado}; nada gravado`;

/**
 * `despacho` com a tarefa já em `BUILDING` retoma a mesma tentativa (BRIEF §4.10: repetir tem de ser seguro). Mesma
 * rotina e sessão do despacho que abriu a tentativa: nada novo. Sessão nova, ou primeira sessão de uma tentativa
 * aberta por outro evento (saída, CI vermelho, reprovação): passa pela caixa, conta no teto do dia e vira linha
 * `acao`, sem gastar tentativa.
 */
function retomarDespacho(ctx: Contexto): string {
  const { amb, tarefa, opcoes, limites } = ctx;
  const abriu = ultimaLinha(amb.raiz, tarefa.task_id, (l) => l.evento === 'despacho' || (l.tipo === 'transicao' && l.para === 'BUILDING'));
  if (abriu?.evento === 'despacho' && campoDoComando(abriu, 'rotina') === opcoes.rotina && campoDoComando(abriu, 'sessao') === opcoes.sessao) {
    return jaEsta(tarefa);
  }
  if (sessoesHoje(ctx) >= limites.sessoes_dia) {
    throw new ErroDoMotor(4, `teto de ${limites.sessoes_dia} sessões no dia atingido`);
  }
  const nova = { ...tarefa, atualizado_em: amb.agora().toISOString() };
  const linha = linhaDaTrilha(ctx, 'acao', tarefa.estado);
  tomar(ctx);
  gravarComTrilha(amb.raiz, nova, linha);
  return `${tarefa.task_id}: tentativa ${tarefa.attempt} retomada por outra sessão`;
}

function conferirPr({ tarefa, opcoes }: Contexto): void {
  if (opcoes.pr === undefined) return;
  if (!/^[1-9]\d*$/.test(opcoes.pr)) throw uso(`--pr pede um número: ${opcoes.pr}`);
  if (tarefa.pr !== undefined && tarefa.pr !== Number(opcoes.pr)) throw guarda(`a tarefa é do PR ${tarefa.pr}, não do ${opcoes.pr}`);
}

async function aplicar(ctx: Contexto): Promise<string> {
  const { amb, tarefa, evento } = ctx;
  conferirPr(ctx);
  if (evento === 'despacho' && tarefa.estado === 'BUILDING') return retomarDespacho(ctx);
  if (evento === 'spec_entregue' && tarefa.estado === 'SPEC_LOCKED' && specDe(ctx)?.hash !== tarefa.spec_hash) {
    throw guarda('o BRIEF mudou depois de travado: a máquina não tem linha para trocar o spec_hash em SPEC_LOCKED');
  }
  const ultima = ultimaLinha(amb.raiz, tarefa.task_id, (l) => l.tipo === 'transicao');
  const saida = evento === 'saida_lida' ? lerSaida(ctx) : undefined;
  if (repetida(tarefa, evento, ultima, saida?.sha256)) return jaEsta(tarefa);
  if (evento === 'saida_lida' && !saida && mortaJaContada(ctx)) return jaEsta(tarefa);
  if (linhasDe(tarefa.estado, evento).length === 0) throw guarda(`evento ${evento} não vale em ${tarefa.estado}`);
  const colhido = await (COLETORES[evento] ?? semFatos)({ ...ctx, saida });
  const veredito = avaliar(tarefa, evento, { ...colhido.fatos, limites: ctx.limites });
  if (!veredito.ok) throw new ErroDoMotor(veredito.saida, veredito.motivo);
  const nova = EstadoTarefa.parse({
    ...tarefa,
    ...colhido.muda,
    estado: veredito.para,
    attempt: veredito.attempt,
    rodada_revisao: veredito.rodada_revisao,
    atualizado_em: amb.agora().toISOString(),
  });
  const linha = linhaDaTrilha(ctx, 'transicao', veredito.para, colhido.marca);
  const item = colhido.fila ?? itemDeParada(ctx, veredito.para, colhido.fatos.codigo);
  // A caixa e a fila vêm antes do estado: se ela recusar, nada é gravado; se a gravação falhar, repetir é seguro.
  espelharNaCaixa(ctx, veredito.para, colhido, porqueParou(ctx, colhido.fatos.codigo));
  if (item) anotarNaFila(amb.turno, item, amb.agora());
  gravarComTrilha(amb.raiz, nova, linha);
  return `${tarefa.task_id}: ${tarefa.estado} -> ${veredito.para} (tentativa ${veredito.attempt}, rodada ${veredito.rodada_revisao})`;
}

export function transicionar(amb: Ambiente, id: string, evento: Evento, opcoes: Opcoes): Promise<string> {
  const { aceita, exige } = DO_EVENTO[evento];
  for (const nome of OPCOES) {
    if (opcoes[nome] !== undefined && !aceita.includes(nome)) throw uso(`o evento ${evento} não lê --${nome}`);
  }
  for (const nome of exige ?? []) if (!opcoes[nome]?.trim()) throw uso(`o evento ${evento} exige --${nome}`);
  return comTrava(amb.raiz, [id], () => {
    const tarefa = lerEstado(amb.raiz, id);
    if (!tarefa) throw uso(`tarefa ${id} não existe`);
    return aplicar({ amb, tarefa, evento, opcoes, limites: lerLimites() });
  });
}
