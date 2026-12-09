import { EstadoTarefa } from '../schemas/estado-tarefa.ts';
import { Evento } from '../schemas/evento.ts';
import type { Limites } from '../schemas/limites.ts';
import type { Ambiente } from './ambiente.ts';
import { comTrava, lerEstado } from './armazem.ts';
import { assinado, assinarRelease } from './assinatura.ts';
import { espelharNaCaixa, sessoesNaCaixa, tomar } from './caixa.ts';
import { ErroDoMotor, guarda, infra, uso } from './erros.ts';
import { conferirEscopo } from './escopo.ts';
import { lerTrilha, ultimaLinha } from './auditoria.ts';
import { anotarNaFila, type ItemDaFila } from './fila.ts';
import { type Avaliacao, avaliar, type Fatos, linhasDe, repetida } from './maquina.ts';
import { lerPr, type PrLido, somenteLeitura } from './merge-queue.ts';
import { lerSpec, temForkPendente, writeSetEfetivo } from './no.ts';
import { primeiraLinha } from './processo.ts';
import { campoDoComando, conferirPacote, gravarComTrilha, linhaDaTrilha } from './registro.ts';
import { ambiguidade, e2eOk, entregue, limite, mortaJaContada, revisaoPass, type SaidaLida, saidaLida } from './saida.ts';
import { lerLimites, noDaTarefa } from './tarefa.ts';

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

export interface Contexto {
  amb: Ambiente; tarefa: EstadoTarefa; evento: Evento; opcoes: Opcoes; limites: Limites;
  /** O envelope de `--saida`, lido num ponto só (`entregue`). */
  saida?: SaidaLida;
}
/** O que o motor mediu que também fica na linha da trilha. */
export type Marca = { sem_envelope?: true; e2e?: 'verde' | 'nao_aplicavel'; sha256_assinado?: string };
export interface Colhido {
  fatos: Omit<Fatos, 'limites'>; muda?: Partial<EstadoTarefa>; fila?: ItemDaFila; marca?: Marca;
  /** A pergunta de uma ambiguidade, que a caixa guarda no destino. */
  pergunta?: string;
}
type Coletor = (ctx: Contexto) => Colhido | Promise<Colhido>;

const specDe = ({ amb, tarefa }: Contexto) => lerSpec(amb.repo, tarefa.spec_id);

function prDe({ amb, tarefa }: Contexto): PrLido | undefined {
  return tarefa.pr === undefined ? undefined : lerPr(amb.gh, tarefa.pr);
}

const doDia = (d: Date): string => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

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

const comFrase: Coletor = ({ opcoes }) => ({ fatos: { frase: opcoes.frase } });
const semFatos: Coletor = () => ({ fatos: {} });

/**
 * Na liberação, o PR fechado sem merge sai da tarefa, para a tentativa nova poder publicar outro. PR aberto fica: o que
 * vem depois é correção sobre ele.
 */
const donoLibera: Coletor = (ctx) => {
  const fechado = prDe(ctx)?.estado === 'CLOSED';
  return { fatos: { frase: ctx.opcoes.frase }, muda: fechado ? { pr: undefined, head_sha: undefined } : undefined };
};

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
  ci_verde: async (ctx) => {
    const pr = prDe(ctx);
    if (!pr) return { fatos: {} };
    const ci = ciDoPr(ctx);
    // `STATIC_GATES` é CI verde e escopo: o diff fora do que a tarefa pode escrever não passa, mesmo com o CI verde.
    if (ci === 'verde' && ctx.tarefa.estado === 'STATIC_GATES') await conferirEscopo(ctx.amb, ctx.tarefa);
    return { fatos: { pr, ci, revisorObrigatorio: revisorObrigatorio(ctx) }, muda: { head_sha: pr.head } };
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
  assinado,
  assinatura_recusada: comFrase,
  dono_libera: donoLibera,
  dono_cancela: comFrase,
};

type Aceito = Extract<Avaliacao, { ok: true }>;

/** Por que a tarefa parou: o rótulo da linha e o que quem chamou citou ou, sem isso, o que o motor mediu. */
function porqueParou({ tarefa, evento, opcoes }: Contexto, { linha, rodada_revisao }: Aceito, codigo?: string): string {
  const medido = `${codigo ? `${codigo}, ` : ''}tentativa ${tarefa.attempt}, rodada ${rodada_revisao}`;
  const rotulo = linha.rotulo ? `${linha.rotulo}; ` : '';
  return `${evento} em ${tarefa.estado}: ${rotulo}${opcoes.motivo ?? opcoes.frase ?? medido}`;
}

/** Toda entrada em `CIRCUIT_BREAKER_TRIPPED` ou `BLOCKED_AMBIGUITY` deixa um item para o dono. */
function itemDeParada(ctx: Contexto, aceito: Aceito, codigo?: string): ItemDaFila | undefined {
  if (aceito.para !== 'CIRCUIT_BREAKER_TRIPPED') return undefined;
  const { tarefa } = ctx;
  return {
    tipo: 'outro',
    alvo: tarefa.task_id,
    travou: porqueParou(ctx, aceito, codigo),
    opcoes: [
      '(recomendada) ler a trilha e liberar com `dono_libera` e a sua frase; custo: a tarefa gasta novas tentativas',
      'cancelar com `dono_cancela` e a sua frase; custo: o trabalho da tarefa é descartado',
    ],
    destrava: '`dono_libera` volta a PLAN_APPROVED; `dono_cancela` encerra em CANCELLED',
  };
}

const jaEsta = (t: EstadoTarefa): string => `repetido: ${t.task_id} já está em ${t.estado}; nada gravado`;

/**
 * `despacho` com a tarefa já em `BUILDING` retoma a mesma tentativa (BRIEF §4.10: repetir tem de ser seguro). Mesma
 * rotina e sessão do despacho que abriu a tentativa: nada novo no motor, mas a lacuna repete o `tomar`, porque a posse
 * pode ter sido solta; a recusa da caixa é a saída do `despacho`. Sessão nova, ou primeira sessão de uma tentativa
 * aberta por outro evento (saída, CI vermelho, reprovação): passa pela caixa, conta no teto do dia e vira linha
 * `acao`, sem gastar tentativa.
 */
function retomarDespacho(ctx: Contexto): string {
  const { amb, tarefa, opcoes, limites } = ctx;
  const abriu = ultimaLinha(amb.raiz, tarefa.task_id, (l) => l.evento === 'despacho' || (l.tipo === 'transicao' && l.para === 'BUILDING'));
  if (abriu?.evento === 'despacho' && campoDoComando(abriu, 'rotina') === opcoes.rotina && campoDoComando(abriu, 'sessao') === opcoes.sessao) {
    tomar(ctx);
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
  // `saida_lida` lê o envelope antes da checagem de repetição; os outros, só quando o estado ainda tem linha para eles.
  const cedo = evento === 'saida_lida';
  let saida = cedo ? entregue(ctx, ultima) : undefined;
  if (repetida(tarefa, evento, ultima, saida?.sha256)) return jaEsta(tarefa);
  if (cedo && !saida && mortaJaContada(ctx)) return jaEsta(tarefa);
  if (linhasDe(tarefa.estado, evento).length === 0) throw guarda(`evento ${evento} não vale em ${tarefa.estado}`);
  if (!cedo) {
    saida = entregue(ctx, ultima);
    if (repetida(tarefa, evento, ultima, saida?.sha256)) return jaEsta(tarefa);
  }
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
  const item = colhido.fila ?? itemDeParada(ctx, veredito, colhido.fatos.codigo);
  // A caixa e a fila vêm antes do estado: se ela recusar, nada é gravado; se a gravação falhar, repetir é seguro.
  espelharNaCaixa(ctx, veredito.para, colhido, porqueParou(ctx, veredito, colhido.fatos.codigo));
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
  // O sign-off de release anda várias tarefas de uma vez, e a repetição dele é do pacote inteiro.
  if (evento === 'assinado' && opcoes.release !== undefined) return assinarRelease(amb, id, opcoes, lerLimites());
  return comTrava(amb.raiz, [id], () => {
    const tarefa = lerEstado(amb.raiz, id);
    if (!tarefa) throw uso(`tarefa ${id} não existe`);
    return aplicar({ amb, tarefa, evento, opcoes, limites: lerLimites() });
  });
}
