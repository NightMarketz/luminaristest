import type { CodigoSaida } from '../schemas/codigo-saida.ts';
import { Estado } from '../schemas/estado.ts';
import type { EstadoTarefa } from '../schemas/estado-tarefa.ts';
import type { Evento } from '../schemas/evento.ts';
import type { Limites } from '../schemas/limites.ts';

/**
 * A máquina de estados do ADR-HARNESS §2.4 como dado. Tudo aqui é puro: quem mede (gh, git, caixa, arquivo) é o `cli.ts`,
 * que entrega os fatos. A posse (F-HAR-6) não é guarda desta tabela: é a chamada à caixa, feita antes de gravar o estado.
 */

export type Saida = 3 | 4; // 3 = guarda; 4 = limite (BRIEF §4.2)
export interface Recusa { saida: Saida; motivo: string }

export type Conferencia = { ok: true } | { ok: false; motivo: string };

/** Classes de incidente do H1 (D-2026-12-02-LINHA-DETERMINISTICA). */
export const CLASSES_H1 = [
  'producao_fora', 'dado_perdido', 'documento_fiscal', 'vazamento_pii', 'cruzamento_de_tenant',
] as const;

/** O que o motor mediu antes de avaliar. Campo ausente = não medido: a guarda que precisa dele recusa. */
export interface Fatos {
  limites: Limites;
  /** BRIEF lido em `spec_id`; ausente = o arquivo não existe. */
  spec?: { hash: string };
  forkPendente?: boolean;
  writeSet?: readonly string[];
  incidente?: { sanitizado: boolean; classe: string };
  sessoesHoje?: number;
  /** A caixa recusou a sessão nova pelo teto de 3 sessões da lacuna (saída 4 do `tomar`): ela já pôs a lacuna com o dono. */
  tetoDaCaixa?: boolean;
  orcamentoEstourado?: boolean;
  /** Código declarado no Output Envelope já validado. */
  codigo?: CodigoSaida;
  pr?: { numero: number; estado: 'OPEN' | 'CLOSED' | 'MERGED'; head?: string };
  ci?: 'verde' | 'nao_verde';
  revisorObrigatorio?: boolean;
  /** PASS declarado pela revisão, no SHA que ela leu. */
  revisao?: { sha: string };
  e2e?: 'verde' | 'nao_aplicavel';
  pacote?: Conferencia;
  assinatura?: Conferencia;
  motivo?: string;
  /** Frase citada do dono. */
  frase?: string;
}

export type Guarda = (tarefa: EstadoTarefa, fatos: Fatos) => Recusa | null;

const exige = (ok: boolean, motivo: string, saida: Saida = 3): Recusa | null => (ok ? null : { saida, motivo });
const preenchido = (texto: string | undefined): boolean => (texto ?? '').trim().length > 0;

export const guardas = {
  autorizacaoCitada: (t) => exige(preenchido(t.autorizacao), 'autorização citada vazia (ORCH-006)'),
  briefExiste: (t, f) => exige(f.spec !== undefined, `BRIEF não encontrado em ${t.spec_id}`),
  briefMudou: (t, f) => exige(f.spec !== undefined && f.spec.hash !== t.spec_hash, 'o BRIEF não mudou (spec_hash igual)'),
  incidenteSanitizado: (_t, f) => exige(f.incidente?.sanitizado === true, 'entrada de incidente sem passar pelo sanitizador (H2)'),
  classeDoH1: (_t, f) =>
    exige((CLASSES_H1 as readonly string[]).includes(f.incidente?.classe ?? ''), 'classe de incidente fora da lista do H1'),
  hashIgual: (t, f) => exige(t.spec_hash !== undefined && f.spec?.hash === t.spec_hash, 'spec_hash diferente do arquivo'),
  semForkPendente: (_t, f) => exige(f.forkPendente === false, 'o BRIEF tem fork com ratificação pendente'),
  temWriteSet: (_t, f) => exige((f.writeSet?.length ?? 0) > 0, 'nó sem write_set'),
  cabeTentativa: (t, f) =>
    exige(t.attempt + 1 <= f.limites.despachos_max, `tentativa ${t.attempt + 1} passa do teto de ${f.limites.despachos_max}`, 4),
  cabeSessaoNoDia: (_t, f) => {
    if (f.sessoesHoje === undefined) return { saida: 3, motivo: 'sessões do dia não medidas' };
    return exige(f.sessoesHoje < f.limites.sessoes_dia, `teto de ${f.limites.sessoes_dia} sessões no dia atingido`, 4);
  },
  dentroDoOrcamento: (_t, f) => exige(f.orcamentoEstourado !== true, 'orçamento do papel estourado (I2)', 4),
  prAberto: (_t, f) => exige(f.pr?.estado === 'OPEN', 'sem PR aberto'),
  ciVerde: (_t, f) => exige(f.ci === 'verde', 'CI do PR não está verde'),
  passNoHead: (_t, f) =>
    exige(f.revisao !== undefined && f.revisao.sha === f.pr?.head, 'sem PASS da revisão no SHA de cabeça do PR'),
  cabeRodada: (t, f) =>
    exige(t.rodada_revisao + 1 <= f.limites.rodadas_revisao, `${t.rodada_revisao + 1}ª rodada de revisão passa do teto`, 4),
  prMergeado: (_t, f) => exige(f.pr?.estado === 'MERGED', 'o PR não está MERGED'),
  prFechadoSemMerge: (_t, f) => exige(f.pr?.estado === 'CLOSED', 'o PR não está CLOSED sem merge'),
  e2eProvado: (_t, f) => exige(f.e2e !== undefined, 'sem E2E verde e o diff tem superfície de runtime'),
  pacoteGravado: (_t, f) => exige(f.pacote?.ok === true, f.pacote?.ok === false ? f.pacote.motivo : 'manifesto não conferido'),
  assinaturaConfere: (_t, f) =>
    exige(f.assinatura?.ok === true, f.assinatura?.ok === false ? f.assinatura.motivo : 'assinatura não conferida'),
  declarouAmbiguidade: (_t, f) => exige(f.codigo === 'BLOCKED_AMBIGUITY', 'sem envelope declarando BLOCKED_AMBIGUITY'),
  limiteAtingido: (t, f) =>
    exige(
      t.attempt >= f.limites.despachos_max || t.rodada_revisao >= f.limites.rodadas_revisao || f.orcamentoEstourado === true ||
        f.codigo === 'LOOP_DETECTED' || f.codigo === 'BUDGET_EXCEEDED' || f.codigo === 'NEEDS_HUMAN',
      'nenhum limite atingido',
    ),
  temMotivo: (_t, f) => exige(preenchido(f.motivo), 'falta o motivo'),
  temFraseDoDono: (_t, f) => exige(preenchido(f.frase), 'falta a frase citada do dono'),
} satisfies Record<string, Guarda>;

export interface Linha {
  id: string;
  de: readonly Estado[];
  para: Estado;
  evento: Evento;
  /** Códigos do C2 que esta linha trata. */
  codigos?: readonly CodigoSaida[];
  /** Escolhe entre linhas do mesmo evento (vale a primeira que serve); não é recusa. */
  quando?: (fatos: Fatos, tarefa: EstadoTarefa) => boolean;
  guardas: readonly Guarda[];
  contador?: 'gasta_tentativa' | 'gasta_rodada' | 'zera_tentativa';
  /** Lote em que o item do dono entra quando esta linha para a tarefa. */
  rotulo?: string;
}
export type TabelaTransicoes = readonly Linha[];

export const FINAIS: readonly Estado[] = ['DONE', 'CANCELLED'];
export const NAO_FINAIS: readonly Estado[] = Estado.options.filter((e) => !FINAIS.includes(e));

const declarou = (...codigos: CodigoSaida[]) => ({
  codigos,
  quando: (f: Fatos) => f.codigo !== undefined && codigos.includes(f.codigo),
});

const g = guardas;

export const TRANSICOES = [
  { id: 'spec', de: ['INTAKE'], para: 'SPEC_LOCKED', evento: 'spec_entregue', guardas: [g.autorizacaoCitada, g.briefExiste] },
  { id: 'incidente', de: ['INTAKE'], para: 'FAST_TRACK_HOTFIX', evento: 'incidente_critico', guardas: [g.incidenteSanitizado, g.classeDoH1] },
  { id: 'plano', de: ['SPEC_LOCKED'], para: 'PLAN_APPROVED', evento: 'plano_aprovado', guardas: [g.hashIgual, g.semForkPendente, g.temWriteSet] },
  // Uma parada, um ok (dono, 2026-12-17): o teto de 3 sessões é da caixa, e quando ela recusa o motor para junto, na mesma
  // chamada; o `dono_libera` zera as duas contagens. A linha vem antes de `despacho` para valer quando o fato existe.
  { id: 'teto-caixa', de: ['PLAN_APPROVED', 'FAST_TRACK_HOTFIX', 'BUILDING'], para: 'CIRCUIT_BREAKER_TRIPPED', evento: 'despacho', quando: (f) => f.tetoDaCaixa === true, guardas: [], rotulo: 'teto de 3 sessões da lacuna' },
  { id: 'despacho', de: ['PLAN_APPROVED', 'FAST_TRACK_HOTFIX'], para: 'BUILDING', evento: 'despacho', quando: (f) => f.tetoDaCaixa !== true, guardas: [g.cabeTentativa, g.cabeSessaoNoDia, g.dentroDoOrcamento], contador: 'gasta_tentativa' },
  { id: 'saida-pr', de: ['BUILDING'], para: 'STATIC_GATES', evento: 'saida_lida', ...declarou('SUCCESS'), guardas: [g.prAberto] },
  { id: 'saida-refaz', de: ['BUILDING'], para: 'BUILDING', evento: 'saida_lida', ...declarou('SCOPE_EXCEEDED', 'GATE_FAILED', 'NOT_REPRODUCED'), guardas: [g.cabeTentativa], contador: 'gasta_tentativa' },
  { id: 'ci-revisao', de: ['STATIC_GATES'], para: 'RED_TEAM', evento: 'ci_verde', quando: (f) => f.revisorObrigatorio === true, guardas: [g.ciVerde] },
  { id: 'ci-fila', de: ['STATIC_GATES'], para: 'MERGE_QUEUE', evento: 'ci_verde', quando: (f) => f.revisorObrigatorio === false, guardas: [g.ciVerde] },
  { id: 'ci-vermelho', de: ['STATIC_GATES'], para: 'BUILDING', evento: 'ci_vermelho', guardas: [g.cabeTentativa], contador: 'gasta_tentativa' },
  { id: 'pass', de: ['RED_TEAM'], para: 'MERGE_QUEUE', evento: 'revisao_pass', guardas: [g.passNoHead] },
  // D-2026-11-06-REVISAO-CONVERGENCIA item 4: só volta a BUILDING a reprova que deixa outra rodada; a do teto para.
  { id: 'reprova', de: ['RED_TEAM'], para: 'BUILDING', evento: 'revisao_reprova', quando: (f, t) => t.rodada_revisao + 1 < f.limites.rodadas_revisao, guardas: [], contador: 'gasta_rodada' },
  { id: 'reprova-teto', de: ['RED_TEAM'], para: 'CIRCUIT_BREAKER_TRIPPED', evento: 'revisao_reprova', guardas: [g.cabeRodada], contador: 'gasta_rodada', rotulo: 'repensar a abordagem' },
  { id: 'merge', de: ['MERGE_QUEUE'], para: 'E2E_LOCAL', evento: 'merge_observado', guardas: [g.prMergeado] },
  { id: 'e2e', de: ['E2E_LOCAL'], para: 'EVIDENCE_READY', evento: 'e2e_ok', guardas: [g.e2eProvado] },
  { id: 'pacote', de: ['EVIDENCE_READY'], para: 'HUMAN_SIGNOFF', evento: 'pacote_pronto', guardas: [g.pacoteGravado] },
  { id: 'assinado', de: ['HUMAN_SIGNOFF'], para: 'DONE', evento: 'assinado', guardas: [g.assinaturaConfere] },
  { id: 'ambiguidade', de: ['SPEC_LOCKED', 'BUILDING'], para: 'BLOCKED_AMBIGUITY', evento: 'ambiguidade', codigos: ['BLOCKED_AMBIGUITY'], guardas: [g.declarouAmbiguidade] },
  { id: 'spec-nova', de: ['BLOCKED_AMBIGUITY'], para: 'SPEC_LOCKED', evento: 'spec_entregue', guardas: [g.briefExiste, g.briefMudou] },
  { id: 'limite', de: NAO_FINAIS.filter((e) => e !== 'CIRCUIT_BREAKER_TRIPPED'), para: 'CIRCUIT_BREAKER_TRIPPED', evento: 'limite', codigos: ['LOOP_DETECTED', 'BUDGET_EXCEEDED', 'NEEDS_HUMAN'], guardas: [g.limiteAtingido] },
  // F-HAR-10 (a): as quatro saídas de falha.
  { id: 'saida-infra', de: ['BUILDING'], para: 'BUILDING', evento: 'saida_lida', ...declarou('INFRA_ERROR'), guardas: [g.cabeTentativa], contador: 'gasta_tentativa' },
  { id: 'e2e-falhou', de: ['E2E_LOCAL'], para: 'CIRCUIT_BREAKER_TRIPPED', evento: 'e2e_falhou', guardas: [g.temMotivo] },
  { id: 'pr-fechado', de: ['MERGE_QUEUE'], para: 'CIRCUIT_BREAKER_TRIPPED', evento: 'pr_fechado', guardas: [g.prFechadoSemMerge, g.temMotivo] },
  { id: 'recusa', de: ['HUMAN_SIGNOFF'], para: 'CIRCUIT_BREAKER_TRIPPED', evento: 'assinatura_recusada', guardas: [g.temFraseDoDono] },
  { id: 'libera', de: ['CIRCUIT_BREAKER_TRIPPED'], para: 'PLAN_APPROVED', evento: 'dono_libera', guardas: [g.temFraseDoDono], contador: 'zera_tentativa' },
  { id: 'cancela', de: NAO_FINAIS, para: 'CANCELLED', evento: 'dono_cancela', guardas: [g.temFraseDoDono] },
] as const satisfies TabelaTransicoes;

export type IdLinha = (typeof TRANSICOES)[number]['id'];

const tabela: TabelaTransicoes = TRANSICOES;

export const linhasDe = (estado: Estado, evento: Evento): TabelaTransicoes =>
  tabela.filter((l) => l.evento === evento && l.de.includes(estado));

export type Avaliacao =
  | { ok: true; linha: Linha; para: Estado; attempt: number; rodada_revisao: number }
  | ({ ok: false } & Recusa);

export function avaliar(tarefa: EstadoTarefa, evento: Evento, fatos: Fatos): Avaliacao {
  const candidatas = linhasDe(tarefa.estado, evento);
  if (candidatas.length === 0) return { ok: false, saida: 3, motivo: `evento ${evento} não vale em ${tarefa.estado}` };
  const linha = candidatas.find((l) => l.quando?.(fatos, tarefa) ?? true);
  if (!linha) return { ok: false, saida: 3, motivo: semLinha(evento, fatos) };
  for (const guarda of linha.guardas) {
    const recusa = guarda(tarefa, fatos);
    if (recusa) return { ok: false, ...recusa };
  }
  return {
    ok: true,
    linha,
    para: linha.para,
    attempt: linha.contador === 'zera_tentativa' ? 0 : tarefa.attempt + (linha.contador === 'gasta_tentativa' ? 1 : 0),
    rodada_revisao: tarefa.rodada_revisao + (linha.contador === 'gasta_rodada' ? 1 : 0),
  };
}

function semLinha(evento: Evento, f: Fatos): string {
  if (evento === 'ci_verde') return 'PR sem classe de risco medida';
  if (f.codigo === undefined) return 'sem Output Envelope';
  const pede = f.codigo === 'BLOCKED_AMBIGUITY' ? 'ambiguidade' : 'limite';
  return `código ${f.codigo} pede o evento ${pede}`;
}

/** A marca da linha da sessão morta contada e do `limite` sem `--saida`: a transição não consumiu Output Envelope. */
export const semEnvelope = (linha: { comando?: string } | undefined): boolean =>
  linha?.comando?.includes('"sem_envelope":true') ?? false;

/**
 * ADR §2.5: o mesmo evento repetido no mesmo estado de destino não conta de novo, ou seja, a última transição da tarefa
 * é este evento e a tarefa continua no estado que ela deixou. Sem envelope consumido: havendo linha para (estado,
 * evento), é evento novo. Output Envelope que já está em `saidas` (BRIEF §4.10, pelo sha256) é repetição só se for o que
 * essa última transição consumiu: foi este evento que o consumiu, ele é o último de `saidas` e a linha da transição não é
 * marcada `sem_envelope`; nos outros casos `entregue` recusa. No destino de `limite`, `ambiguidade`, `revisao_pass` e
 * `e2e_ok`, sem linha no estado que deixam, o motor pergunta aqui sem ler o envelope.
 */
export function repetida(
  tarefa: EstadoTarefa,
  evento: Evento,
  ultima: { evento?: Evento; para?: Estado; comando?: string } | undefined,
  sha256Saida?: string,
): boolean {
  // `despacho` repetido em `BUILDING` retoma a tentativa (`retomarDespacho`). Nos outros estados nunca é repetição: o que a
  // parada pelo teto da caixa deixou em CIRCUIT_BREAKER_TRIPPED não pode devolver 0 e mandar abrir a sessão.
  if (evento === 'despacho') return false;
  const consumido = tarefa.saidas.find((s) => s.sha256 === sha256Saida);
  if (consumido) {
    if (consumido.evento !== evento || consumido !== tarefa.saidas.at(-1) || semEnvelope(ultima)) return false;
  } else if (linhasDe(tarefa.estado, evento).length > 0) return false;
  return ultima?.evento === evento && ultima.para === tarefa.estado;
}
