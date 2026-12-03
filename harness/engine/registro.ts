import { resolve } from 'node:path';
import type { EstadoTarefa } from '../schemas/estado-tarefa.ts';
import type { Evento } from '../schemas/evento.ts';
import type { LinhaAuditoria } from '../schemas/linha-auditoria.ts';
import { canonico, hashDoManifesto, Manifesto } from '../schemas/manifesto.ts';
import { lerGravado, prepararEstado } from './armazem.ts';
import { acrescentar } from './auditoria.ts';
import { ErroDoMotor, guarda, infra } from './erros.ts';
import type { Conferencia } from './maquina.ts';
import type { Contexto, Marca, Opcoes } from './transicao.ts';

/** O que uma transição grava (linha da trilha e estado) e a conferência do manifesto da tarefa. */

/** `ator` dono = o motor não autentica ninguém: registra a frase citada e quem chamou (BRIEF §4.10). */
const DO_DONO: readonly Evento[] = ['assinado', 'assinatura_recusada', 'dono_libera', 'dono_cancela'];

/** O que a trilha guarda de cada chamada, além do evento: quem chamou e o que citou. */
const comandoDe = (opcoes: Opcoes, marca?: Marca): string | undefined => {
  const { rotina, sessao, frase, motivo, release } = opcoes;
  const texto = canonico({ rotina, sessao, frase, motivo, release, ...marca });
  if (texto === '{}') return undefined;
  if (texto.length > 500) throw guarda(`frase ou motivo longo demais para a trilha (${texto.length} de 500)`);
  return texto;
};

export const campoDoComando = (linha: LinhaAuditoria | undefined, campo: string): unknown =>
  linha?.comando ? (JSON.parse(linha.comando) as Record<string, unknown>)[campo] : undefined;

export const arquivoDoManifesto = ({ amb, tarefa, opcoes }: Contexto): string =>
  resolve(amb.repo, opcoes.manifesto ?? `evidence/${tarefa.task_id}/manifest.json`);

/** `EVIDENCE_READY → HUMAN_SIGNOFF`: o manifesto da tarefa existe e é desta tarefa. Quem o compila é a fase G. */
export function conferirPacote(ctx: Contexto): { pacote: Conferencia; hash?: string; manifesto?: Manifesto; caminho: string } {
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
