import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { EstadoTarefa } from '../schemas/estado-tarefa.ts';
import type { LinhaAuditoria } from '../schemas/linha-auditoria.ts';
import { OutputEnvelope } from '../schemas/output-envelope.ts';
import { ultimaLinha } from './auditoria.ts';
import { guarda, infra } from './erros.ts';
import { repetida } from './maquina.ts';
import { lerPr, type PrLido, somenteLeitura } from './merge-queue.ts';
import { primeiraLinha } from './processo.ts';
import type { Colhido, Contexto } from './transicao.ts';

/**
 * O Output Envelope (BRIEF §4.4, F-HAR-5): o arquivo `.harness/saida/<attempt>.json` da worktree da sessão, entregue em
 * `--saida`. O agente declara; o motor valida, copia o hash para o estado e mede o resto.
 */
export interface SaidaLida { envelope: OutputEnvelope; sha256: string }

function lerSaida({ amb, tarefa, opcoes }: Contexto): SaidaLida | undefined {
  if (opcoes.saida === undefined) return undefined;
  const caminho = resolve(amb.repo, opcoes.saida);
  let bytes: Buffer;
  try {
    bytes = readFileSync(caminho);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') throw guarda(`Output Envelope não encontrado em ${caminho}`);
    throw infra(`não li ${caminho}: ${(e as Error).message}`);
  }
  let bruto: unknown;
  try {
    bruto = JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, ''));
  } catch {
    throw guarda(`${caminho} não é JSON`);
  }
  const lido = OutputEnvelope.safeParse(bruto);
  if (!lido.success) {
    const falha = lido.error.issues[0];
    throw guarda(`Output Envelope fora do esquema: ${falha?.path.join('.') || '(raiz)'}: ${falha?.message}`);
  }
  if (lido.data.task_id !== tarefa.task_id) throw guarda(`o Output Envelope é da tarefa ${lido.data.task_id}`);
  return { envelope: lido.data, sha256: createHash('sha256').update(bytes).digest('hex') };
}

/**
 * A entrada única de `--saida` (BRIEF §4.5). Envelope que já está em `saidas` só passa como repetição, que `repetida`
 * decide: foi este evento que o consumiu, a última transição da tarefa é este evento e a tarefa continua no mesmo estado
 * de destino. Nos outros casos, inclusive com o mesmo evento, sai 3; envelope consumido nunca volta às guardas.
 */
export function entregue(ctx: Contexto, ultima: LinhaAuditoria | undefined): SaidaLida | undefined {
  const saida = lerSaida(ctx);
  const antes = ctx.tarefa.saidas.find((s) => s.sha256 === saida?.sha256);
  if (antes && !repetida(ctx.tarefa, ctx.evento, ultima, antes.sha256)) {
    throw guarda(`o Output Envelope já foi consumido por ${antes.evento}; não é prova nova`);
  }
  return saida;
}

/** A tentativa em construção; no planejamento, antes do primeiro despacho, é a 1. */
function daTentativa(tarefa: EstadoTarefa, saida: SaidaLida | undefined): SaidaLida | undefined {
  const esperada = Math.max(1, tarefa.attempt);
  if (saida && saida.envelope.attempt !== esperada) {
    throw guarda(`o Output Envelope é da tentativa ${saida.envelope.attempt}, a tarefa está na ${esperada}`);
  }
  return saida;
}

function copiada({ tarefa, evento }: Contexto, saida: SaidaLida | undefined): Partial<EstadoTarefa> {
  if (!saida || tarefa.saidas.some((s) => s.sha256 === saida.sha256)) return {};
  const { attempt, codigo_declarado } = saida.envelope;
  return { saidas: [...tarefa.saidas, { attempt, evento, sha256: saida.sha256, codigo_declarado }] };
}

/** O PR da tarefa, citado no envelope ou em `--pr`: os três, quando existem, têm de ser o mesmo. */
function prCitado({ amb, tarefa, opcoes }: Contexto, saida?: SaidaLida): PrLido | undefined {
  const citados = [saida?.envelope.pr, opcoes.pr === undefined ? undefined : Number(opcoes.pr), tarefa.pr]
    .filter((n): n is number => n !== undefined);
  const [numero] = citados;
  if (citados.some((n) => n !== numero)) throw guarda(`PRs diferentes entre envelope, --pr e tarefa: ${citados.join(', ')}`);
  return numero === undefined ? undefined : lerPr(amb.gh, numero);
}

const aberto = (pr: PrLido | undefined): Partial<EstadoTarefa> =>
  pr?.estado === 'OPEN' ? { pr: pr.numero, head_sha: pr.head } : {};

const HORA = 3_600_000;
const venceu = ({ amb, limites }: Contexto, desde: string): boolean =>
  amb.agora().getTime() - Date.parse(desde) >= limites.posse_h * HORA;

/** Sessão que morreu sem envelope consome a tentativa quando a posse vence (BRIEF §4.10): vale como `INFRA_ERROR`. */
function sessaoMorta(ctx: Contexto): Colhido {
  if (ctx.tarefa.estado !== 'BUILDING') return { fatos: {} };
  if (!venceu(ctx, ctx.tarefa.atualizado_em)) {
    throw guarda(`sem Output Envelope, e a posse de ${ctx.limites.posse_h} h ainda não venceu`);
  }
  const pr = prCitado(ctx);
  return { fatos: { codigo: 'INFRA_ERROR', pr }, muda: aberto(pr), marca: { sem_envelope: true } };
}

/** A sessão morta já foi contada e nada aconteceu na tarefa desde então: repetir não conta outra. */
export function mortaJaContada(ctx: Contexto): boolean {
  const ultima = ultimaLinha(ctx.amb.raiz, ctx.tarefa.task_id, () => true);
  if (ultima?.evento !== 'saida_lida' || !ultima.comando?.includes('"sem_envelope":true')) return false;
  return !venceu(ctx, ultima.ts);
}

export function saidaLida(ctx: Contexto): Colhido {
  const saida = daTentativa(ctx.tarefa, ctx.saida);
  if (!saida) return sessaoMorta(ctx);
  const pr = prCitado(ctx, saida);
  return { fatos: { codigo: saida.envelope.codigo_declarado, pr }, muda: { ...copiada(ctx, saida), ...aberto(pr) } };
}

export function ambiguidade(ctx: Contexto): Colhido {
  const saida = daTentativa(ctx.tarefa, ctx.saida);
  if (!saida) return { fatos: {} };
  const { codigo_declarado: codigo, bloqueio } = saida.envelope;
  return {
    fatos: { codigo },
    muda: copiada(ctx, saida),
    pergunta: bloqueio?.pergunta,
    fila: bloqueio && {
      tipo: 'fork',
      alvo: ctx.tarefa.task_id,
      travou: `a sessão declarou BLOCKED_AMBIGUITY em ${ctx.tarefa.estado} (o motor não recomenda opção): ${bloqueio.pergunta}`,
      opcoes: bloqueio.opcoes,
      destrava: 'o BRIEF com a resposta e o evento `spec_entregue` voltam a tarefa a SPEC_LOCKED',
    },
  };
}

export function limite(ctx: Contexto): Colhido {
  const saida = daTentativa(ctx.tarefa, ctx.saida);
  return {
    fatos: { codigo: saida?.envelope.codigo_declarado, motivo: ctx.opcoes.motivo },
    muda: copiada(ctx, saida),
  };
}

/** PASS = envelope da revisão (`papel` revisor-independente) com `SUCCESS` e o SHA que ela leu; a guarda compara com o cabeça do PR. */
export function revisaoPass(ctx: Contexto): Colhido {
  const saida = daTentativa(ctx.tarefa, ctx.saida);
  const papel = saida?.envelope.papel;
  if (papel && papel !== 'revisor-independente') {
    throw guarda(`revisao_pass só aceita o Output Envelope de revisor-independente; este declara ${papel}`);
  }
  const pr = prCitado(ctx, saida);
  const { codigo_declarado: codigo, head_sha: sha } = saida?.envelope ?? {};
  return {
    fatos: { pr, revisao: codigo === 'SUCCESS' && sha ? { sha } : undefined },
    muda: { ...copiada(ctx, saida), ...(pr && { head_sha: pr.head }) },
  };
}

const SEM_RUNTIME = /^(docs|scripts|harness)\//;

/** Lê o diff inteiro (a origem de um `rename` conta). Cabeçalho que não se lê conta como runtime. */
function temRuntime({ amb }: Contexto, pr: number): boolean {
  const r = somenteLeitura(amb.gh)(['pr', 'diff', String(pr)]);
  if (r.status !== 0) throw infra(`gh pr diff ${pr} saiu com ${r.status}: ${primeiraLinha(r.stderr)}`);
  const cabecalhos = r.stdout.split(/\r?\n/).filter((l) => l.startsWith('diff --git '));
  return cabecalhos.length === 0 || cabecalhos.some((l) => {
    const [, de, para] = /^diff --git a\/(\S+) b\/(\S+)$/.exec(l) ?? [];
    return !de || !para || !SEM_RUNTIME.test(de) || !SEM_RUNTIME.test(para);
  });
}

/** E2E verde = envelope `SUCCESS` com o gate local `e2e` em 0; sem superfície de runtime vale `nao_aplicavel`. */
export function e2eOk(ctx: Contexto): Colhido {
  const saida = daTentativa(ctx.tarefa, ctx.saida);
  const { pr } = ctx.tarefa;
  if (pr === undefined) return { fatos: {} };
  const provas = saida?.envelope.gates_locais.filter((g) => g.nome === 'e2e') ?? [];
  if (provas.some((g) => g.exit !== 0)) throw guarda('o envelope declara E2E vermelho: o evento é e2e_falhou');
  const verde = saida?.envelope.codigo_declarado === 'SUCCESS' && provas.length > 0;
  const e2e = verde ? 'verde' as const : temRuntime(ctx, pr) ? undefined : 'nao_aplicavel' as const;
  return { fatos: { e2e }, muda: copiada(ctx, saida), marca: e2e && { e2e } };
}
