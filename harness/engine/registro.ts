import { mascararDadosPessoais } from '../../server/src/lib/pii/mascara.ts';
import type { EstadoTarefa } from '../schemas/estado-tarefa.ts';
import type { Evento } from '../schemas/evento.ts';
import type { LinhaAuditoria } from '../schemas/linha-auditoria.ts';
import { canonico, hashDoManifesto, Manifesto } from '../schemas/manifesto.ts';
import type { Ambiente } from './ambiente.ts';
import { gravarEstado, lerEstado, lerGravado } from './armazem.ts';
import { acrescentar, completarTrilha } from './auditoria.ts';
import { guarda, infra } from './erros.ts';
import { arquivoDaWorktree } from './lugar.ts';
import type { Conferencia } from './maquina.ts';

/** O que uma transição grava (linha da trilha e estado) e a conferência do manifesto da tarefa. */

/** O que este módulo lê da transição em curso; o contexto da `transicao` tem isto e mais. */
export interface EmCurso {
  amb: Pick<Ambiente, 'repo' | 'agora'>;
  tarefa: EstadoTarefa;
  evento: Evento;
  opcoes: { rotina?: string; sessao?: string; frase?: string; motivo?: string; release?: string; manifesto?: string };
}
/** O que o motor mediu que também fica na linha da trilha. */
export type Marca = { sem_envelope?: true; e2e?: 'verde' | 'nao_aplicavel'; sha256_assinado?: string };

/** `ator` dono = o motor não autentica ninguém: registra a frase citada e quem chamou (BRIEF §4.10). */
const DO_DONO: readonly Evento[] = ['assinado', 'assinatura_recusada', 'dono_libera', 'dono_cancela'];

const semDadoPessoal = (texto: string | undefined): string | undefined => texto && mascararDadosPessoais(texto);

/**
 * O que a trilha guarda de cada chamada, além do evento: quem chamou e o que citou. A frase e o motivo são texto livre e
 * vão mascarados (J3), antes de medir o limite; os outros campos são identificadores que o motor relê, e vão como vieram.
 */
function comandoDe({ rotina, sessao, frase, motivo, release }: EmCurso['opcoes'], marca?: Marca): string | undefined {
  const texto = canonico({ rotina, sessao, frase: semDadoPessoal(frase), motivo: semDadoPessoal(motivo), release, ...marca });
  if (texto === '{}') return undefined;
  if (texto.length > 500) throw guarda(`frase ou motivo longo demais para a trilha (${texto.length} de 500)`);
  return texto;
}

/** Comando ilegível é erro, e não campo ausente: quem conta as sessões do dia contaria uma a menos. */
export function campoDoComando(linha: LinhaAuditoria | undefined, campo: string): unknown {
  if (!linha?.comando) return undefined;
  let lido: unknown;
  try {
    lido = JSON.parse(linha.comando);
  } catch { /* cai na recusa abaixo */ }
  if (typeof lido !== 'object' || lido === null) throw infra(`comando ilegível na trilha (${linha.task_id ?? '?'}, ${linha.ts})`);
  return (lido as Record<string, unknown>)[campo];
}

/** `--manifesto` é conferido como o `--saida`: relativo à worktree, sem `..` nem link (`lugar.ts`). */
export const arquivoDoManifesto = ({ amb, tarefa, opcoes }: Omit<EmCurso, 'evento'>): string =>
  arquivoDaWorktree(amb.repo, opcoes.manifesto ?? `evidence/${tarefa.task_id}/manifest.json`, 'o manifesto');

/** `EVIDENCE_READY → HUMAN_SIGNOFF`: o manifesto da tarefa existe e é desta tarefa. Quem o compila é a fase G. */
export function conferirPacote(ctx: EmCurso): { pacote: Conferencia; hash?: string; manifesto?: Manifesto; caminho: string } {
  const caminho = arquivoDoManifesto(ctx);
  const lido = lerGravado(caminho, Manifesto);
  const nao = (motivo: string) => ({ pacote: { ok: false as const, motivo }, caminho });
  if (!lido) return nao(`manifesto não encontrado em ${caminho}`);
  const { dado } = lido;
  const t = ctx.tarefa;
  if (dado.task_id !== t.task_id) return nao(`o manifesto é da tarefa ${dado.task_id}`);
  if (dado.spec_id !== t.spec_id || dado.spec_hash !== t.spec_hash) return nao('o manifesto cita outro BRIEF (spec_id ou spec_hash)');
  if (dado.pr !== t.pr) return nao(`o manifesto cita o PR ${dado.pr}, a tarefa o ${t.pr ?? '(nenhum)'}`);
  return { pacote: { ok: true }, hash: hashDoManifesto(lido.bruto), manifesto: dado, caminho };
}

export function linhaDaTrilha(
  ctx: EmCurso, tipo: LinhaAuditoria['tipo'], para: EstadoTarefa['estado'], marca?: Marca,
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

function porNaTrilha(raiz: string, linha: LinhaAuditoria): void {
  try {
    acrescentar(raiz, linha);
  } catch (e) {
    throw infra(`o estado de ${linha.task_id} foi gravado e a linha da trilha não; repita o comando: ${(e as Error).message}`);
  }
}

/**
 * Termina a gravação que parou no meio e devolve o estado, já sem `linha_pendente`. A linha cortada de outra tarefa também
 * é completada, para a trilha voltar a ser lida. Chame dentro de `comTrava`, antes de decidir pela trilha ou pelo estado.
 */
export function acertarTrilha(raiz: string, id: string): EstadoTarefa | undefined {
  completarTrilha(raiz);
  const gravado = lerEstado(raiz, id);
  if (!gravado?.linha_pendente) return gravado;
  const { linha_pendente, ...tarefa } = gravado;
  porNaTrilha(raiz, linha_pendente);
  gravarEstado(raiz, tarefa);
  return tarefa;
}

/**
 * O estado novo é gravado com a linha dentro dele, depois a linha vai à trilha e sai do estado. Chame dentro de `comTrava`.
 * Se falhar antes do estado, nada aconteceu; depois dele, a linha está guardada e `acertarTrilha` a põe na trilha uma vez
 * só. Assim não há linha de transição que não aconteceu, e nenhuma que aconteceu fica sem linha.
 */
export function gravarComTrilha(raiz: string, tarefa: EstadoTarefa, linha: LinhaAuditoria): void {
  acertarTrilha(raiz, tarefa.task_id); // gravar por cima perderia a linha que ainda esperava
  gravarEstado(raiz, { ...tarefa, linha_pendente: linha });
  porNaTrilha(raiz, linha);
  gravarEstado(raiz, { ...tarefa, linha_pendente: undefined });
}
