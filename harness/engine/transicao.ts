import { EstadoTarefa } from '../schemas/estado-tarefa.ts';
import type { Evento } from '../schemas/evento.ts';
import type { Ambiente } from './ambiente.ts';
import { comTrava, listarEstados } from './armazem.ts';
import { assinado, assinarRelease } from './assinatura.ts';
import { lerTrilha, ultimaLinha } from './auditoria.ts';
import { espelharNaCaixa, noDaTarefa, posseDaSessao, sessoesNaCaixa, tomar } from './caixa.ts';
import { type Colhido, lerLimites, OPCOES, type Opcao, type Opcoes } from './contexto.ts';
import { ErroDoMotor, guarda, infra, uso } from './erros.ts';
import { conferirEscopo } from './escopo.ts';
import { anotarNaFila, type ItemDaFila } from './fila.ts';
import { type Avaliacao, avaliar, linhasDe, repetida } from './maquina.ts';
import { lerPr, type PrLido, somenteLeitura } from './merge-queue.ts';
import { lerSpec, temForkPendente, writeSetEfetivo } from './no.ts';
import { primeiraLinha } from './processo.ts';
import { acertarTrilha, campoDoComando, conferirPacote, gravarComTrilha, linhaDaTrilha } from './registro.ts';
import { ambiguidade, type ContextoDaSaida as Contexto, e2eOk, entregue, limite, mortaJaContada, revisaoPass, saidaLida } from './saida.ts';

/** `transicao <task_id> <evento>`: mede os fatos, avalia na máquina e grava estado e trilha sob a trava. */

/** Opção aceita e ignorada é defeito: cada evento recusa (saída 2) o que não lê. */
const DO_EVENTO: Readonly<Record<Evento, { aceita: readonly Opcao[]; exige?: readonly Opcao[] }>> = {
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

type Coletor = (ctx: Contexto) => Colhido | Promise<Colhido>;

const specDe = ({ amb, tarefa }: Contexto) => lerSpec(amb.repo, tarefa.spec_id);

function prDe({ amb, tarefa }: Contexto): PrLido | undefined {
  return tarefa.pr === undefined ? undefined : lerPr(amb.gh, tarefa.pr);
}

const doDia = (d: Date): string => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/**
 * Sessões que a rotina abriu hoje (dia local). As de lacuna são contadas pela caixa; as de nó, que a caixa não vê, pelas
 * linhas de `despacho` da trilha e pelas que uma gravação interrompida deixou no estado de outra tarefa. Essas são só
 * lidas: pô-las na trilha regravaria o estado de uma tarefa cuja trava não é nossa. Os estados vêm antes da trilha, para
 * a linha que passa de um para a outra no meio da leitura não sumir da conta.
 *
 * A própria sessão não conta contra o teto: se a caixa já mostra a lacuna na posse dela, tomada hoje, o `pulso` já a
 * contou, e repetir o despacho cuja gravação falhou não abre outra (dono, chat, 2026-12-16).
 *
 * A conta não é exata com despachos simultâneos: a trava é de cada tarefa, e duas tarefas podem contar antes de qualquer
 * uma gravar. As duas passam, e o dia fecha com sessões além do teto.
 */
function sessoesHoje(ctx: Contexto): number {
  const { amb, opcoes } = ctx;
  const hoje = doDia(amb.agora());
  const linhas = [...listarEstados(amb.raiz).flatMap((t) => t.linha_pendente ?? []), ...lerTrilha(amb.raiz)];
  const unicas = [...new Map(linhas.map((l) => [JSON.stringify(l), l])).values()];
  const deNo = unicas.filter((l) => l.evento === 'despacho' && !l.task_id?.startsWith('L-')
    && doDia(new Date(l.ts)) === hoje && campoDoComando(l, 'rotina') === opcoes.rotina).length;
  const desde = posseDaSessao(ctx);
  return sessoesNaCaixa(amb, opcoes) + deNo - (desde && doDia(desde) === hoje ? 1 : 0);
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
 * Quando o dono responde, o PR fechado ou já mergeado sai da tarefa, para a tentativa nova poder publicar outro (o
 * mergeado: dono, 2026-12-17). PR aberto fica: o que vem depois é correção sobre ele.
 */
const prNaVolta = (ctx: Contexto): Colhido => {
  const pr = prDe(ctx);
  return { fatos: { pr }, muda: pr && pr.estado !== 'OPEN' ? { pr: undefined, head_sha: undefined } : undefined };
};

const donoLibera: Coletor = (ctx) => {
  const { fatos, muda } = prNaVolta(ctx);
  return { fatos: { ...fatos, frase: ctx.opcoes.frase }, muda };
};

/** Quem não está aqui não mede nada: a guarda que precisa do fato recusa. */
const COLETORES: Partial<Record<Evento, Coletor>> = {
  spec_entregue: (ctx) => {
    const spec = specDe(ctx);
    const { fatos, muda } = prNaVolta(ctx); // só a tarefa que volta de uma ambiguidade já pode ter PR
    return { fatos: { ...fatos, spec }, muda: { ...muda, spec_hash: spec?.hash } };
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
  // Sem comparar com o `head_sha` de antes: o merge já aconteceu. É a esta cabeça que o E2E se prende.
  merge_observado: (ctx) => {
    const pr = prDe(ctx);
    return { fatos: { pr }, muda: pr && { head_sha: pr.head } };
  },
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
        fila: 'fila-produto-fiscal', // a assinatura não é delegada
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

/** Toda entrada em `CIRCUIT_BREAKER_TRIPPED` deixa um item para o dono; a de `BLOCKED_AMBIGUITY` vem do coletor. */
function itemDeParada(ctx: Contexto, aceito: Aceito, codigo?: string): ItemDaFila | undefined {
  if (aceito.para !== 'CIRCUIT_BREAKER_TRIPPED') return undefined;
  const { tarefa } = ctx;
  return {
    tipo: 'outro',
    alvo: tarefa.task_id,
    fila: 'fila-produto-fiscal', // só a frase do dono libera ou cancela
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
 * Uma parada, um ok (dono, 2026-12-17). O teto de 3 sessões da lacuna é da caixa: quando o `tomar` sai 4, ela já pôs a lacuna
 * com o dono, e o motor para junto, na mesma chamada, com a recusa dela na trilha e um item na fila. O `dono_libera` zera as
 * duas contagens. A chamada sai 4 como antes, e ninguém abre sessão.
 */
function tomarOuParar(ctx: Contexto, chamada: () => void): void {
  try {
    chamada();
  } catch (e) {
    if (!(e instanceof ErroDoMotor) || e.codigo !== 4) throw e;
    const { amb, tarefa, opcoes, limites } = ctx;
    const veredito = avaliar(tarefa, 'despacho', { limites, tetoDaCaixa: true });
    if (!veredito.ok) throw new ErroDoMotor(veredito.saida, veredito.motivo);
    const parada = { ...ctx, opcoes: { ...opcoes, motivo: e.message } };
    const nova = EstadoTarefa.parse({
      ...tarefa, estado: veredito.para, attempt: veredito.attempt, rodada_revisao: veredito.rodada_revisao,
      atualizado_em: amb.agora().toISOString(),
    });
    const item = itemDeParada(parada, veredito);
    if (item) anotarNaFila(amb.turno, item, amb.agora());
    gravarComTrilha(amb.raiz, nova, linhaDaTrilha(parada, 'transicao', veredito.para));
    throw e;
  }
}

/**
 * `despacho` com a tarefa já em `BUILDING` retoma a mesma tentativa (BRIEF §4.10: repetir tem de ser seguro). Mesma
 * rotina e sessão do despacho que abriu a tentativa: nada novo no motor, mas a lacuna repete o `tomar`, porque a posse
 * pode ter sido solta; a recusa da caixa é a saída do `despacho`. Sessão nova, ou primeira sessão de uma tentativa
 * aberta por outro evento (saída, CI vermelho, reprovação): passa pela caixa, conta no teto do dia (com a folga de
 * `sessoesHoje`) e vira linha `acao`, sem gastar tentativa.
 */
function retomarDespacho(ctx: Contexto): string {
  const { amb, tarefa, opcoes, limites } = ctx;
  const abriu = ultimaLinha(amb.raiz, tarefa.task_id, (l) => l.evento === 'despacho' || (l.tipo === 'transicao' && l.para === 'BUILDING'));
  if (abriu?.evento === 'despacho' && campoDoComando(abriu, 'rotina') === opcoes.rotina && campoDoComando(abriu, 'sessao') === opcoes.sessao) {
    tomarOuParar(ctx, () => tomar(ctx));
    return jaEsta(tarefa);
  }
  if (sessoesHoje(ctx) >= limites.sessoes_dia) {
    throw new ErroDoMotor(4, `teto de ${limites.sessoes_dia} sessões no dia atingido`);
  }
  const nova = { ...tarefa, atualizado_em: amb.agora().toISOString() };
  const linha = linhaDaTrilha(ctx, 'acao', tarefa.estado);
  tomarOuParar(ctx, () => tomar(ctx));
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
  // O envelope vem antes da checagem de repetição: trocado depois de consumido, ele não pode passar por repetido.
  const saida = entregue(ctx, ultima);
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
  const item = colhido.fila ?? itemDeParada(ctx, veredito, colhido.fatos.codigo);
  // A caixa e a fila vêm antes do estado: se ela recusar, nada é gravado; se a gravação falhar, repetir é seguro.
  const espelhar = () => espelharNaCaixa(ctx, veredito.para, colhido, porqueParou(ctx, veredito, colhido.fatos.codigo));
  if (evento === 'despacho') tomarOuParar(ctx, espelhar);
  else espelhar();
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
    const tarefa = acertarTrilha(amb.raiz, id); // antes de qualquer decisão: a gravação interrompida termina primeiro
    if (!tarefa) throw uso(`tarefa ${id} não existe`);
    return aplicar({ amb, tarefa, evento, opcoes, limites: lerLimites() });
  });
}
