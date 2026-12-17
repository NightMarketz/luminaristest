import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { EstadoTarefa } from '../schemas/estado-tarefa.ts';
import type { Limites } from '../schemas/limites.ts';
import type { LinhaAuditoria } from '../schemas/linha-auditoria.ts';
import { OutputEnvelope } from '../schemas/output-envelope.ts';
import { ultimaLinha } from './auditoria.ts';
import type { Colhido, Contexto } from './contexto.ts';
import { guarda, infra, uso } from './erros.ts';
import { arquivoDaWorktree } from './lugar.ts';
import { repetida, semEnvelope } from './maquina.ts';
import { lerPr, type PrLido, somenteLeitura } from './merge-queue.ts';
import { primeiraLinha } from './processo.ts';

/**
 * O Output Envelope (BRIEF §4.4, F-HAR-5): o arquivo `.harness/saida/<attempt>.json` da worktree da sessão, entregue em
 * `--saida`. O agente declara; o motor valida, copia o hash para o estado e mede o resto.
 */
export interface SaidaLida { envelope: OutputEnvelope; sha256: string }

export interface ContextoDaSaida extends Contexto {
  limites: Limites;
  /** O envelope de `--saida`, lido num ponto só (`entregue`). */
  saida?: SaidaLida;
}

/** Relativo à worktree em que o comando roda (`amb.repo`), que é a da sessão. Sem `..`, sem caminho absoluto. */
const LUGAR = /^(?:\.[\\/])?\.harness[\\/]saida[\\/]([1-9]\d*)\.json$/;

/** Um lugar só por tentativa, conferido antes de abrir. */
function lugarDoEnvelope(repo: string, pedido: string): { caminho: string; attempt: number } {
  const attempt = LUGAR.exec(pedido)?.[1];
  if (!attempt) throw guarda(`--saida só aceita .harness/saida/<tentativa>.json da worktree da sessão: ${pedido}`);
  return { caminho: arquivoDaWorktree(repo, `.harness/saida/${attempt}.json`, 'o Output Envelope'), attempt: Number(attempt) };
}

function lerJson(caminho: string, bytes: Buffer): unknown {
  let texto: string;
  try {
    texto = new TextDecoder('utf-8', { fatal: true }).decode(bytes); // tira o BOM
  } catch {
    throw guarda(`${caminho} não é UTF-8`);
  }
  if (!texto.trim()) throw guarda(`${caminho} está vazio`);
  try {
    return JSON.parse(texto);
  } catch {
    throw guarda(`${caminho} não é JSON`);
  }
}

function lerSaida({ amb, tarefa, opcoes }: Contexto): SaidaLida | undefined {
  if (opcoes.saida === undefined) return undefined;
  const { caminho, attempt } = lugarDoEnvelope(amb.repo, opcoes.saida);
  let bytes: Buffer;
  try {
    bytes = readFileSync(caminho);
  } catch (e) {
    const { code, message } = e as NodeJS.ErrnoException;
    if (code === 'ENOENT' || code === 'ENOTDIR') throw guarda(`Output Envelope não encontrado: falta ${caminho}`);
    throw infra(`não li ${caminho}: ${message}`);
  }
  const bruto = lerJson(caminho, bytes);
  const versao = (bruto as { versao?: unknown } | null)?.versao;
  if (typeof versao === 'number' && versao > 1) throw infra(`versao ${versao} em ${caminho} é maior que a deste motor (1)`);
  const lido = OutputEnvelope.safeParse(bruto);
  if (!lido.success) {
    const falha = lido.error.issues[0];
    throw guarda(`Output Envelope fora do esquema: ${falha?.path.join('.') || '(raiz)'}: ${falha?.message}`);
  }
  const envelope = lido.data;
  if (envelope.task_id !== tarefa.task_id) throw guarda(`o Output Envelope é da tarefa ${envelope.task_id}`);
  if (envelope.attempt !== attempt) throw guarda(`${caminho} declara a tentativa ${envelope.attempt}`);
  return { envelope, sha256: createHash('sha256').update(bytes).digest('hex') };
}

/**
 * A entrada única de `--saida` (BRIEF §4.5). Envelope que já está em `saidas` só passa como repetição, que `repetida`
 * decide: é o envelope que a última transição da tarefa consumiu, por este evento, e a tarefa continua no estado que ela
 * deixou. Nos outros casos, inclusive com o mesmo evento, sai 3; envelope consumido nunca volta às guardas.
 *
 * Envelope que não está em `saidas`, com a tarefa ainda onde este evento a deixou, também não é repetição: o arquivo foi
 * trocado depois de consumido, ou a transição não usou envelope. Depois que a tarefa anda (reprova, `dono_libera`), a
 * mesma tentativa pode entregar outro.
 */
export function entregue(ctx: Contexto, ultima: LinhaAuditoria | undefined): SaidaLida | undefined {
  const saida = lerSaida(ctx);
  if (!saida) return undefined;
  const { tarefa, evento } = ctx;
  const antes = tarefa.saidas.find((s) => s.sha256 === saida.sha256);
  if (antes) {
    if (repetida(tarefa, evento, ultima, antes.sha256)) return saida;
    throw guarda(`o Output Envelope já foi consumido por ${antes.evento}; não é prova nova`);
  }
  const consumido = tarefa.saidas.at(-1);
  const parada = ultima?.evento === evento && ultima.para === tarefa.estado && !semEnvelope(ultima);
  if (parada && consumido?.evento === evento && consumido.attempt === saida.envelope.attempt) {
    throw guarda(`o Output Envelope da tentativa ${consumido.attempt} mudou depois de consumido (sha256 era ${consumido.sha256})`);
  }
  if (repetida(tarefa, evento, ultima)) throw guarda(`${evento} já foi aplicado sem este Output Envelope`);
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
  if (!saida) return {};
  const { attempt, codigo_declarado } = saida.envelope;
  return { saidas: [...tarefa.saidas, { attempt, evento, sha256: saida.sha256, codigo_declarado }] };
}

/** O PR citado no envelope, em `--pr` e na tarefa: os três, quando existem, têm de ser o mesmo. */
function numeroCitado({ tarefa, opcoes }: Contexto, saida?: SaidaLida): number | undefined {
  if (opcoes.pr !== undefined && !/^[1-9]\d*$/.test(opcoes.pr)) throw uso(`--pr pede um número: ${opcoes.pr}`);
  const citados = [saida?.envelope.pr, opcoes.pr === undefined ? undefined : Number(opcoes.pr), tarefa.pr]
    .filter((n): n is number => n !== undefined);
  const [numero] = citados;
  if (citados.some((n) => n !== numero)) throw guarda(`PRs diferentes entre envelope, --pr e tarefa: ${citados.join(', ')}`);
  if (numero !== undefined && numero < 1) throw guarda(`o Output Envelope cita o PR ${numero}`);
  return numero;
}

function prCitado(ctx: Contexto, saida?: SaidaLida): PrLido | undefined {
  const numero = numeroCitado(ctx, saida);
  return numero === undefined ? undefined : lerPr(ctx.amb.gh, numero);
}

const aberto = (pr: PrLido | undefined): Partial<EstadoTarefa> =>
  pr?.estado === 'OPEN' ? { pr: pr.numero, head_sha: pr.head } : {};

const HORA = 3_600_000;
const venceu = ({ amb, limites }: ContextoDaSaida, desde: string): boolean =>
  amb.agora().getTime() - Date.parse(desde) >= limites.posse_h * HORA;

/** Sessão que morreu sem envelope consome a tentativa quando a posse vence (BRIEF §4.10): vale como `INFRA_ERROR`. */
function sessaoMorta(ctx: ContextoDaSaida): Colhido {
  if (ctx.tarefa.estado !== 'BUILDING') return { fatos: {} };
  if (!venceu(ctx, ctx.tarefa.atualizado_em)) {
    throw guarda(`sem Output Envelope, e a posse de ${ctx.limites.posse_h} h ainda não venceu`);
  }
  const pr = prCitado(ctx);
  return { fatos: { codigo: 'INFRA_ERROR', pr }, muda: aberto(pr), marca: { sem_envelope: true } };
}

/** A sessão morta já foi contada e nada aconteceu na tarefa desde então: repetir não conta outra. */
export function mortaJaContada(ctx: ContextoDaSaida): boolean {
  const ultima = ultimaLinha(ctx.amb.raiz, ctx.tarefa.task_id, () => true);
  if (ultima?.evento !== 'saida_lida' || !semEnvelope(ultima)) return false;
  return !venceu(ctx, ultima.ts);
}

export function saidaLida(ctx: ContextoDaSaida): Colhido {
  const saida = daTentativa(ctx.tarefa, ctx.saida);
  if (!saida) return sessaoMorta(ctx);
  const pr = prCitado(ctx, saida);
  return { fatos: { codigo: saida.envelope.codigo_declarado, pr }, muda: { ...copiada(ctx, saida), ...aberto(pr) } };
}

export function ambiguidade(ctx: ContextoDaSaida): Colhido {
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
      // O motor não sabe se a pergunta é fiscal: vai para a fila em que a resposta não pode ser delegada.
      fila: 'fila-produto-fiscal',
      travou: `a sessão declarou BLOCKED_AMBIGUITY em ${ctx.tarefa.estado} (o motor não recomenda opção): ${bloqueio.pergunta}`,
      opcoes: bloqueio.opcoes,
      destrava: 'o BRIEF com a resposta e o evento `spec_entregue` voltam a tarefa a SPEC_LOCKED',
    },
  };
}

export function limite(ctx: ContextoDaSaida): Colhido {
  const saida = daTentativa(ctx.tarefa, ctx.saida);
  return {
    fatos: { codigo: saida?.envelope.codigo_declarado, motivo: ctx.opcoes.motivo },
    muda: copiada(ctx, saida),
    marca: saida ? undefined : { sem_envelope: true },
  };
}

/** PASS = envelope da revisão (`papel` revisor-independente) com `SUCCESS` e o SHA que ela leu; a guarda compara com o cabeça do PR. */
export function revisaoPass(ctx: ContextoDaSaida): Colhido {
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

/**
 * E2E verde = envelope `SUCCESS` de `testador-e2e`, com o gate local `e2e` em 0 e o SHA da última versão do PR; sem
 * superfície de runtime vale `nao_aplicavel`, sem envelope. O papel é declarado: barra engano, não fraude. O SHA é a
 * cabeça do PR que `merge_observado` leu, e não o commit do merge: pode diferir do que entrou na `main` (BRIEF §4.4).
 */
export function e2eOk(ctx: ContextoDaSaida): Colhido {
  const saida = daTentativa(ctx.tarefa, ctx.saida);
  const { pr } = ctx.tarefa;
  if (pr === undefined) return { fatos: {} };
  const papel = saida?.envelope.papel;
  if (papel && papel !== 'testador-e2e') throw guarda(`e2e_ok só aceita o Output Envelope de testador-e2e; este declara ${papel}`);
  numeroCitado(ctx, saida);
  const { codigo_declarado: codigo, gates_locais: gates = [], head_sha: sha } = saida?.envelope ?? {};
  const provas = gates.filter((g) => g.nome === 'e2e');
  if (provas.some((g) => g.exit !== 0)) throw guarda('o envelope declara E2E vermelho: o evento é e2e_falhou');
  if (codigo && codigo !== 'SUCCESS') throw guarda(`e2e_ok só aceita Output Envelope SUCCESS; este declara ${codigo}`);
  if (saida && (!sha || sha !== ctx.tarefa.head_sha)) {
    throw guarda(`o E2E não é da última versão do PR: o envelope traz ${sha ?? 'nenhum head_sha'}, a tarefa tem ${ctx.tarefa.head_sha ?? 'nenhum'}`);
  }
  const e2e = provas.length > 0 ? 'verde' as const : temRuntime(ctx, pr) ? undefined : 'nao_aplicavel' as const;
  return { fatos: { e2e }, muda: copiada(ctx, saida), marca: e2e && { e2e } };
}
