import { mascararDadosPessoais } from '../../server/src/lib/pii/mascara.ts';
import type { Estado } from '../schemas/estado.ts';
import type { EstadoTarefa } from '../schemas/estado-tarefa.ts';
import type { Ambiente } from './ambiente.ts';
import { ultimaLinha } from './auditoria.ts';
import type { Colhido, Contexto, Opcao, Opcoes } from './contexto.ts';
import { type CodigoDeErro, ErroDoMotor, infra, uso } from './erros.ts';
import { primeiraLinha } from './processo.ts';
import { campoDoComando } from './registro.ts';

/**
 * A ponte com a caixa de lacunas (BRIEF §5, F-HAR-6 = a): o ciclo, a posse e o teto de despachos da lacuna são da
 * caixa, e o motor só fala com ela pela CLI. Quando a caixa recusa, o motor sai com o código dela e não grava nada.
 */

function chamar(amb: Ambiente, args: readonly string[]): string {
  const r = amb.caixa(args);
  if (r.status === 0) return r.stdout;
  const codigo = ([2, 3, 4].includes(r.status) ? r.status : 1) as CodigoDeErro;
  throw new ErroDoMotor(codigo, `caixa ${args[0]}: ${primeiraLinha(r.stderr) || `saiu com ${r.status}`}`);
}

/** A caixa lê um valor que começa com `--` como outra opção, e grava a posse ou conta as sessões com o nome errado. */
function nome(opcoes: Opcoes, opcao: Opcao): string {
  const valor = opcoes[opcao]?.trim();
  if (!valor || valor.startsWith('--')) throw uso(`--${opcao} pede um valor que não comece com "--"`);
  return valor;
}

interface Registro { no?: unknown; estado?: unknown; posse?: Record<'ferramenta' | 'rotina' | 'sessao' | 'modo' | 'desde' | 'ate', unknown> }

function registro(amb: Ambiente, id: string): Registro {
  const texto = chamar(amb, ['show', id]);
  let lido: unknown;
  try {
    lido = JSON.parse(texto);
  } catch { /* cai na recusa abaixo */ }
  if (typeof lido !== 'object' || lido === null) throw infra(`caixa show ${id} não devolveu JSON`);
  return lido;
}

/** O nó do plano de uma tarefa. Para lacuna, o campo `no` do registro dela na caixa. */
export function noDaTarefa(amb: Ambiente, tarefa: EstadoTarefa): string | undefined {
  if (tarefa.tipo === 'no') return tarefa.task_id;
  const { no } = registro(amb, tarefa.task_id);
  return typeof no === 'string' && no.trim() ? no.trim() : undefined;
}

/** Sessões que a rotina abriu hoje em lacunas: quem conta é a caixa (`pulso --rotina`). */
export function sessoesNaCaixa(amb: Ambiente, opcoes: Opcoes): number {
  const achado = /^SESSOES HOJE (\d+)\//m.exec(chamar(amb, ['pulso', '--rotina', nome(opcoes, 'rotina')]));
  if (!achado) throw infra('caixa pulso não imprimiu a linha SESSOES HOJE');
  return Number(achado[1]);
}

const modoDaPosse = (tarefa: EstadoTarefa) => (tarefa.pr === undefined ? 'sessao' : 'correcao');

/**
 * Desde quando a lacuna está na posse viva desta mesma sessão. É o `tomar` que deu certo e cuja gravação no motor
 * falhou: repeti-lo não conta outro despacho na caixa. Os campos comparados são os do `mesmoDono` dela.
 */
export function posseDaSessao({ amb, tarefa, opcoes }: Contexto): Date | undefined {
  if (tarefa.tipo !== 'lacuna') return undefined;
  const { posse } = registro(amb, tarefa.task_id);
  const minha = posse?.ferramenta === 't3' && posse.rotina === nome(opcoes, 'rotina') && posse.sessao === nome(opcoes, 'sessao')
    && posse.modo === modoDaPosse(tarefa);
  return minha && Date.parse(String(posse.ate)) > amb.agora().getTime() ? new Date(String(posse.desde)) : undefined;
}

/** O destino vai sem dado pessoal (J3), numa linha só e, pelo mesmo motivo do `nome`, nunca começa com `--`. */
const emUmaLinha = (texto: string): string => {
  const limpo = mascararDadosPessoais(texto.replace(/\s+/g, ' ').trim());
  return limpo.startsWith('--') ? `· ${limpo}` : limpo;
};

function marcar(amb: Ambiente, id: string, estado: 'aberta' | 'em-pr' | 'com-dono' | 'descartada', destino: string, pr?: number): void {
  chamar(amb, ['set', id, '--estado', estado, '--destino', emUmaLinha(destino), ...(pr === undefined ? [] : ['--pr', String(pr)]), ...(estado === 'aberta' ? ['--sem-pr'] : [])]);
}

/**
 * Encerra a posse desta sessão, e só a dela (L-20261216-154215-127f): a posse vence em 12 h e outra rotina pode ter tomado
 * a lacuna. Quem abriu a sessão é a última linha de `despacho` da trilha; sem ela o motor não sabe de quem é a posse e
 * não solta nenhuma, que vence sozinha.
 */
function soltar({ amb, tarefa }: Contexto): void {
  const abriu = ultimaLinha(amb.raiz, tarefa.task_id, (l) => l.evento === 'despacho');
  const [rotina, sessao] = [campoDoComando(abriu, 'rotina'), campoDoComando(abriu, 'sessao')];
  if (typeof rotina !== 'string' || typeof sessao !== 'string') return;
  chamar(amb, ['soltar', tarefa.task_id, '--ferramenta', 't3', '--rotina', rotina, '--sessao', sessao]);
}

/** Tarefa com PR já publicado só volta a ter posse em modo correção. */
export function tomar({ amb, tarefa, opcoes }: Contexto): void {
  if (tarefa.tipo !== 'lacuna') return;
  chamar(amb, [
    'tomar', tarefa.task_id, '--ferramenta', 't3', '--rotina', nome(opcoes, 'rotina'), '--sessao', nome(opcoes, 'sessao'),
    ...(modoDaPosse(tarefa) === 'correcao' ? ['--correcao'] : []),
  ]);
}

/**
 * O dono respondeu (dono, 2026-12-16): a lacuna que esperava por ele volta como correção do PR aberto ou, sem PR, à fila.
 * Com o PR já mergeado volta à fila como correção nova, e o número dele fica no destino (dono, 2026-12-17).
 * À fila ela volta sem o PR antigo: com ele, o `sincronizar` a fecharia ou devolveria no meio da sessão nova.
 * Fora de `com-dono`, alguém já mexeu nela, e fica como está.
 */
function reabrir({ amb, tarefa, opcoes }: Contexto, { fatos: { pr } }: Colhido): void {
  if (registro(amb, tarefa.task_id).estado !== 'com-dono') return;
  const novo = pr?.estado === 'MERGED' ? `, correção nova depois do PR #${pr.numero} mergeado` : '';
  const porque = `reaberta pelo dono${novo}: ${opcoes.frase ?? 'BRIEF novo depois da ambiguidade'}`;
  if (pr?.estado === 'OPEN') marcar(amb, tarefa.task_id, 'em-pr', `PR #${pr.numero}, ${porque}`, pr.numero);
  else marcar(amb, tarefa.task_id, 'aberta', porque);
}

/** A tabela do §5: o que uma transição de lacuna faz na caixa. Evento fora da tabela não chama nada. */
export function espelharNaCaixa(ctx: Contexto, para: Estado, colhido: Colhido, motivo: string): void {
  const { amb, tarefa, evento, opcoes } = ctx;
  if (tarefa.tipo !== 'lacuna') return;
  const id = tarefa.task_id;
  if (evento === 'despacho') return tomar(ctx);
  if (evento === 'dono_libera' || (evento === 'spec_entregue' && tarefa.estado === 'BLOCKED_AMBIGUITY')) return reabrir(ctx, colhido);
  if (para === 'CANCELLED') return marcar(amb, id, 'descartada', opcoes.frase ?? motivo);
  if (para === 'CIRCUIT_BREAKER_TRIPPED') return marcar(amb, id, 'com-dono', motivo);
  if (para === 'BLOCKED_AMBIGUITY') return marcar(amb, id, 'com-dono', `fork: ${colhido.pergunta ?? motivo}`);
  if (evento !== 'saida_lida') return;
  const { pr } = colhido.fatos;
  if (pr?.estado !== 'OPEN') return soltar(ctx); // sessão encerrada sem PR aberto
  marcar(amb, id, 'em-pr', `PR #${pr.numero}`, pr.numero);
  // Numa correção a lacuna já era `em-pr`, e a posse não cai com o `set`.
  if (tarefa.pr !== undefined) soltar(ctx);
}
