import type { Estado } from '../schemas/estado.ts';
import type { Ambiente } from './ambiente.ts';
import { type CodigoDeErro, ErroDoMotor, infra } from './erros.ts';
import { primeiraLinha } from './processo.ts';
import type { Colhido, Contexto } from './transicao.ts';

/**
 * A ponte com a caixa de lacunas (BRIEF §5, F-HAR-6 = a): o ciclo, a posse e o teto de despachos da lacuna são da
 * caixa, e o motor só fala com ela pela CLI. Quando a caixa recusa, o motor sai com o código dela e não grava nada.
 */

function chamar(amb: Ambiente, args: readonly string[]): string {
  const r = amb.caixa(args);
  if (r.status === 0) return r.stdout;
  const codigo = ([2, 3, 4].includes(r.status) ? r.status : 1) as CodigoDeErro;
  throw new ErroDoMotor(codigo, `caixa ${args[0]}: ${primeiraLinha(r.stderr)}`);
}

/** O nó do plano de uma lacuna é o campo `no` do registro dela. */
export function noDaLacuna(amb: Ambiente, id: string): string | undefined {
  const texto = chamar(amb, ['show', id]);
  let no: unknown;
  try {
    no = (JSON.parse(texto) as { no?: unknown }).no;
  } catch {
    throw infra(`caixa show ${id} não devolveu JSON`);
  }
  return typeof no === 'string' && no.trim() ? no.trim() : undefined;
}

/** Sessões que a rotina abriu hoje em lacunas: quem conta é a caixa (`pulso --rotina`). */
export function sessoesNaCaixa(amb: Ambiente, rotina: string): number {
  const achado = /^SESSOES HOJE (\d+)\//m.exec(chamar(amb, ['pulso', '--rotina', rotina]));
  if (!achado) throw infra('caixa pulso não imprimiu a linha SESSOES HOJE');
  return Number(achado[1]);
}

/** A caixa lê um valor que começa com `--` como outra opção; o destino vai numa linha só e nunca começa assim. */
const emUmaLinha = (texto: string): string => {
  const limpo = texto.replace(/\s+/g, ' ').trim();
  return limpo.startsWith('--') ? `· ${limpo}` : limpo;
};

function marcar(amb: Ambiente, id: string, estado: 'em-pr' | 'com-dono' | 'descartada', destino: string, pr?: number): void {
  chamar(amb, ['set', id, '--estado', estado, '--destino', emUmaLinha(destino), ...(pr === undefined ? [] : ['--pr', String(pr)])]);
}

/** Tarefa com PR já publicado só volta a ter posse em modo correção. */
export function tomar({ amb, tarefa, opcoes }: Contexto): void {
  if (tarefa.tipo !== 'lacuna') return;
  chamar(amb, [
    'tomar', tarefa.task_id, '--ferramenta', 't3', '--rotina', opcoes.rotina as string, '--sessao', opcoes.sessao as string,
    ...(tarefa.pr === undefined ? [] : ['--correcao']),
  ]);
}

/** A tabela do §5: o que uma transição de lacuna faz na caixa. Evento fora da tabela não chama nada. */
export function espelharNaCaixa(ctx: Contexto, para: Estado, colhido: Colhido, motivo: string): void {
  const { amb, tarefa, evento, opcoes } = ctx;
  if (tarefa.tipo !== 'lacuna') return;
  const id = tarefa.task_id;
  if (evento === 'despacho') return tomar(ctx);
  if (para === 'CANCELLED') return marcar(amb, id, 'descartada', opcoes.frase as string);
  if (para === 'CIRCUIT_BREAKER_TRIPPED') return marcar(amb, id, 'com-dono', motivo);
  if (para === 'BLOCKED_AMBIGUITY') return marcar(amb, id, 'com-dono', `fork: ${colhido.pergunta ?? motivo}`);
  if (evento !== 'saida_lida') return;
  const { pr } = colhido.fatos;
  if (pr?.estado !== 'OPEN') return void chamar(amb, ['soltar', id]); // sessão encerrada sem PR
  marcar(amb, id, 'em-pr', `PR #${pr.numero}`, pr.numero);
  // Numa correção a lacuna já era `em-pr` e a marca de posse não cai com o `set`.
  if (tarefa.pr !== undefined) chamar(amb, ['soltar', id]);
}
