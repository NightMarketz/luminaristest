import { z } from 'zod';
import { ValidationError } from '../../../lib/errors';
import { findLinha } from '../paises/br/models/Lalur.model';
import { ParametroLegalAusenteError } from '../../legalParameters/models/legalParameter';
import {
  TAX_ASSESSMENT_TABELA_VERSAO,
  arred,
  linhaVigente,
  type CodigoReceitaVigente,
  mulBp,
  parametroVigente,
  primeiraVigenciaDe,
  type ParametroApuracao,
  type TabelaApuracao,
} from './taxAssessmentParams';

/**
 * BE-INCR-TAX-ASSESSMENT Fase A (nó X7, BRIEF itens 8–11) — funções PURAS `(entrada, tabela vigente) → memória` da
 * apuração trimestral de IRPJ/CSLL (Presumido e Real). Sem I/O: quem lê razão, perfil, e-Lalur e memórias
 * confirmadas é o serviço do PR-2. Erros de entrada = `ValidationError` (400).
 *
 * Toda linha da memória guarda o valor já arredondado pela função única `arred` (F-TA-2 a).
 */

// ─── Contrato de saída: memória de cálculo (contrato §2, `MemoriaLinha` / `MemoriaCalculoSchema`) ───────────────

export const MemoriaLinhaSchema = z
  .object({
    codigo: z.string().min(1),
    descricao: z.string(),
    valorCents: z.string().regex(/^-?\d+$/),
    fonte: z.string(),
  })
  .strict();
export const MemoriaCalculoSchema = z.array(MemoriaLinhaSchema);
export type MemoriaLinha = z.infer<typeof MemoriaLinhaSchema>;

export const PERIODOS_TRIMESTRAIS = ['T01', 'T02', 'T03', 'T04'] as const;
export type PeriodoTrimestral = (typeof PERIODOS_TRIMESTRAIS)[number];
export type TributoApuracao = 'IRPJ' | 'CSLL';
/** Fase B (BRIEF B item 11; nomes do ADR §6): + os 3 modos do Real anual. */
export type ModoApuracao = 'PRESUMIDO' | 'REAL_TRIMESTRAL' | 'ESTIMATIVA_RECEITA' | 'BALANCETE_SUSPENSAO_REDUCAO' | 'AJUSTE_ANUAL';

/**
 * Quem reteve (F-C8-R1 a, dono, chat, 03/11: "Sim, opção (a)"): a linha da ECF da dedução retida depende dele — Lei 9.430
 * art. 64 (órgão federal), Lei 10.833 art. 34 (demais entidades federais), art. 30 (PJ privada), art. 33 (estados, DF, municípios).
 */
export const RETENTORES = ['ORGAO_FEDERAL', 'ENTIDADE_ADM_FEDERAL', 'PJ_PRIVADA', 'ORGAO_ESTADUAL_MUNICIPAL'] as const;
export type RetentorDeducao = (typeof RETENTORES)[number];

/** Dedução informada pelo operador (F-X7-11 a; shape do `TaxAssessmentPreviewSchema.deducoes` do contrato §2). */
export interface DeducaoInformada {
  tributo: TributoApuracao;
  tipo: 'IRRF' | 'CSLL_RETIDA' | 'OUTRA';
  valorCents: string;
  documento?: string;
  retentor?: RetentorDeducao; // obrigatório na CSLL_RETIDA, opcional no IRRF (ausente = linha genérica)
}

/** Memória CONFIRMADA de um trimestre anterior do mesmo tributo e ano (F-TA-3 a: a fonte é a memória, não o razão). */
export interface MemoriaAnterior {
  periodo: PeriodoTrimestral;
  memoria: MemoriaLinha[];
}

export interface ResultadoApuracao {
  tributo: TributoApuracao;
  modo: ModoApuracao;
  codigoReceita: string;
  baseCents: bigint;
  devidoCents: bigint;
  deducoesCents: bigint;
  aPagarCents: bigint;
  saldoNegativoCents: bigint;
  memoria: MemoriaLinha[];
  tabelaVersao: string;
}


// ─── helpers ────────────────────────────────────────────────────────────────────────────────────────────────

const indice = (p: PeriodoTrimestral): number => PERIODOS_TRIMESTRAIS.indexOf(p) + 1;

/** Último dia do trimestre (date-only) — a data em que a tabela de parâmetros é consultada. */
export function fimDoTrimestre(ano: number, periodo: PeriodoTrimestral): string {
  return `${ano}-${['03-31', '06-30', '09-30', '12-31'][indice(periodo) - 1]}`;
}

/**
 * IN RFB 2.305/2025 art. 15 § 9º (F-TA-4 b): trimestres do ano que tocam o intervalo [início, encerramento] de
 * atividade. Datas nulas = atividade desde antes / até depois do ano.
 */
export function trimestresEmAtividade(ano: number, inicioAtividadeEm: string | null, encerramentoAtividadeEm: string | null): PeriodoTrimestral[] {
  const ini = inicioAtividadeEm ?? `${ano}-01-01`;
  const fim = encerramentoAtividadeEm ?? `${ano}-12-31`;
  return PERIODOS_TRIMESTRAIS.filter((p) => {
    const q = indice(p);
    const qIni = `${ano}-${String(q * 3 - 2).padStart(2, '0')}-01`;
    return qIni <= fim && fimDoTrimestre(ano, p) >= ini;
  });
}

/**
 * Lei 9.249/1995 art. 3º § 1º: meses do período de apuração = meses do trimestre que tocam [início, encerramento] de
 * atividade. Premissa (A6, leitura mais segura): o mês fracionado conta inteiro, como no anual (`mesesEmAtividade`).
 * Trimestre fora da atividade ⇒ 400 (F-TA-4 b).
 */
export function mesesDoTrimestreEmAtividade(
  ano: number,
  periodo: PeriodoTrimestral,
  perfil: { inicioAtividadeEm: string | null; encerramentoAtividadeEm: string | null },
): bigint {
  const ini = perfil.inicioAtividadeEm ?? `${ano}-01-01`;
  const fim = perfil.encerramentoAtividadeEm ?? `${ano}-12-31`;
  const q = indice(periodo);
  const meses = [q * 3 - 2, q * 3 - 1, q * 3].filter((m) => {
    const mm = String(m).padStart(2, '0');
    return `${ano}-${mm}-01` <= fim && new Date(Date.UTC(ano, m, 0)).toISOString().slice(0, 10) >= ini;
  }).length;
  if (meses === 0) throw new ValidationError(`${periodo}/${ano} está fora do período de atividade da PJ (F-TA-4 b).`);
  return BigInt(meses);
}

export function valorLinha(memoria: MemoriaLinha[], codigo: string, periodo: string): bigint {
  const l = memoria.find((m) => m.codigo === codigo);
  if (!l) throw new ValidationError(`memória confirmada de ${periodo} sem a linha ${codigo}.`);
  return BigInt(l.valorCents);
}

export const temLinha = (memoria: MemoriaLinha[], codigo: string): boolean => memoria.some((m) => m.codigo === codigo);
export const maxZero = (v: bigint): bigint => (v > 0n ? v : 0n);
const minB = (a: bigint, b: bigint): bigint => (a < b ? a : b);
export const linha = (codigo: string, descricao: string, valorCents: bigint, fonte: string): MemoriaLinha => ({
  codigo,
  descricao,
  valorCents: valorCents.toString(),
  fonte,
});

function anteriorDe(anteriores: MemoriaAnterior[], periodo: PeriodoTrimestral): MemoriaAnterior | undefined {
  const q = indice(periodo);
  return anteriores.find((a) => indice(a.periodo) === q - 1);
}

// ─── Item 9 — acréscimo da LC 224 (IN RFB 2.305/2025 art. 15, redação da IN 2.306/2026) ─────────────────────

const F_15_2 = 'IN RFB 2.305/2025 art. 15 § 2º';
const F_15_3 = 'IN RFB 2.305/2025 art. 15 § 3º';
const F_15_4 = 'IN RFB 2.305/2025 art. 15 § 4º';
const F_15_5 = 'IN RFB 2.305/2025 art. 15 § 5º';
const F_15_9 = 'IN RFB 2.305/2025 art. 15 § 9º';
/**
 * F-E1-1 (a): a CSLL só tem a LC 224 desde 01/04/2026 (art. 3º II; P&R LC 224 v5 item 13; SC Disit/SRRF10 10010/2026).
 * Onda 3.2: a data NÃO é mais literal aqui — é o `vigenteDesde` da linha `TAX_ASSESSMENT/LC224_ACRESCIMO_CSLL` (a mesma que
 * dá o acréscimo), lida por `primeiraVigenciaDe`. Sem essa linha o cálculo da CSLL recusa (`ParametroLegalAusenteError`, fail-closed).
 */

export interface EntradaLc224 {
  /** BE-INCR-LEGAL-PARAMS (F-LP-4 a): fotografia das linhas de plataforma, montada pelo serviço. */
  tabela: TabelaApuracao;
  ano: number;
  periodo: PeriodoTrimestral;
  tributo: TributoApuracao;
  receitaTrimestreCents: bigint;
  anteriores: MemoriaAnterior[];
  inicioAtividadeEm: string | null;
  encerramentoAtividadeEm: string | null;
}

export interface ResultadoLc224 {
  /** `false` ⇒ limite sem linha vigente (ano anterior a 2026): nenhuma linha LC 224 na memória. */
  vigente: boolean;
  limiteTrimestreCents: bigint;
  sobraAnteriorCents: bigint;
  /** Parcela excedente do trimestre JÁ com a regra do T04 aplicada (§ 3º; § 5º no T04). */
  excedenteCents: bigint;
  /** T04 (§ 5º): o ramo e, nos ramos I/II, a parcela excedente recalculada de cada trimestre anterior. */
  t04?: {
    ramo: 'I' | 'II' | 'III';
    receitaAcumuladaCents: bigint;
    limiteAnualCents: bigint;
    excedenteAnualCents: bigint;
    somaExcedentesAnterioresCents: bigint;
    excedentesRecalculados: { periodo: PeriodoTrimestral; excedenteCents: bigint }[];
  };
  memoria: MemoriaLinha[];
}

/**
 * Parcela da receita bruta do trimestre sobre a qual incide o acréscimo (10%; 20% pela LC 239/2026) nos percentuais de presunção. Comum a
 * IRPJ e CSLL (o limite conta igual para os dois — P-2); o acréscimo de cada tributo sai da tabela (item 4).
 *
 *  - limite do trimestre = R$ 1.250.000,00 (§ 2º) + a sobra NÃO USADA do trimestre anterior (§ 4º), lida da memória
 *    confirmada (F-TA-3 a): sobra = max(0, limite + sobra anterior − receita) daquele trimestre;
 *  - parcela excedente = max(0, receita − limite) (§ 3º);
 *  - T04 (§ 5º), com limite anual = trimestres em atividade × 1.250.000 (§ 9º), E = max(0, receita acumulada − limite
 *    anual) e S = Σ parcelas excedentes de T01..T03 (memórias):
 *      E ≥ S ⇒ excedente do T04 = min(excedente do trimestre, E − S) — ramo III (ou I, se a acumulada ≤ limite anual,
 *              quando E = S = 0);
 *      E < S ⇒ sem acréscimo no T04 e cada trimestre anterior é recalculado com excedente' = arred(exc × E / S) —
 *              ramo II (item 1–3 do § 5º II b) ou I (acumulada ≤ limite ⇒ E = 0 ⇒ excedente' = 0, § 5º I b).
 *    Nas igualdades que a IN não nomeia (acumulada = limite anual; E = S) os dois ramos vizinhos dão o mesmo número
 *    (teste `§ 5º — fronteiras`). O "poderá" dos ramos I-b e II-b vira sempre aplicar (P-3).
 */
export function parcelaExcedenteLc224(e: EntradaLc224): ResultadoLc224 {
  const dataFim = fimDoTrimestre(e.ano, e.periodo);
  const limiteParam = linhaVigente(e.tabela, 'LC224_LIMITE_TRIMESTRE_CENTS', dataFim);
  // F-E1-1 (a): para a CSLL, trimestre anterior a 01/04/2026 conta como fora de atividade (§ 9º).
  const csllDesde = e.tributo === 'CSLL' ? primeiraVigenciaDe(e.tabela, 'LC224_ACRESCIMO_CSLL') : undefined;
  // Fail-closed (dono, chat, 24/11/2026: vigência por linha, igual aos demais PRs da Onda 3.2): sem a linha do acréscimo da CSLL o
  // marco é desconhecido — recusa com 400 PARAMETRO_LEGAL_AUSENTE em vez de tratar como "CSLL sem LC 224" em silêncio.
  if (e.tributo === 'CSLL' && csllDesde === undefined) throw new ParametroLegalAusenteError('TAX_ASSESSMENT', dataFim, 'LC224_ACRESCIMO_CSLL');
  const inicio = csllDesde !== undefined && (e.inicioAtividadeEm ?? '') < csllDesde ? csllDesde : e.inicioAtividadeEm;
  const ativos = trimestresEmAtividade(e.ano, inicio, e.encerramentoAtividadeEm);
  if (!limiteParam || !ativos.includes(e.periodo)) {
    return { vigente: false, limiteTrimestreCents: 0n, sobraAnteriorCents: 0n, excedenteCents: 0n, memoria: [] };
  }

  const limite = BigInt(limiteParam.valor);
  const ant = anteriorDe(e.anteriores, e.periodo);
  let sobra = 0n;
  if (ant && temLinha(ant.memoria, 'LC224_LIMITE_TRIMESTRE')) {
    const limiteAnt = valorLinha(ant.memoria, 'LC224_LIMITE_TRIMESTRE', ant.periodo) + valorLinha(ant.memoria, 'LC224_SOBRA_ANTERIOR', ant.periodo);
    sobra = maxZero(limiteAnt - receitaDaMemoria(ant));
  }
  const excedenteTrimestre = maxZero(e.receitaTrimestreCents - (limite + sobra));
  const memoria: MemoriaLinha[] = [
    linha('LC224_LIMITE_TRIMESTRE', 'Limite proporcional do trimestre', limite, F_15_2),
    linha('LC224_SOBRA_ANTERIOR', 'Diferença não usada dos trimestres anteriores', sobra, F_15_4),
  ];

  if (e.periodo !== 'T04') {
    memoria.push(linha('LC224_EXCEDENTE', 'Parcela excedente = max(0, receita bruta do trimestre − (limite do trimestre + sobra anterior))', excedenteTrimestre, F_15_3));
    return { vigente: true, limiteTrimestreCents: limite, sobraAnteriorCents: sobra, excedenteCents: excedenteTrimestre, memoria };
  }

  const anteriores = e.anteriores.filter((a) => a.periodo !== 'T04' && ativos.includes(a.periodo));
  const n = BigInt(ativos.length);
  const limiteAnual = n * limite;
  const acumulada = anteriores.reduce((s, a) => s + receitaDaMemoria(a), 0n) + e.receitaTrimestreCents;
  const excedenteAnual = maxZero(acumulada - limiteAnual);
  const somaAnteriores = anteriores.reduce((s, a) => s + valorLinha(a.memoria, 'LC224_EXCEDENTE', a.periodo), 0n);

  let excedente: bigint;
  let ramo: 'I' | 'II' | 'III';
  let excedentesRecalculados: { periodo: PeriodoTrimestral; excedenteCents: bigint }[] = [];
  if (excedenteAnual >= somaAnteriores) {
    excedente = minB(excedenteTrimestre, excedenteAnual - somaAnteriores);
    ramo = acumulada <= limiteAnual ? 'I' : 'III';
  } else {
    excedente = 0n;
    ramo = acumulada <= limiteAnual ? 'I' : 'II';
    excedentesRecalculados = anteriores.map((a) => ({
      periodo: a.periodo,
      excedenteCents: arred(valorLinha(a.memoria, 'LC224_EXCEDENTE', a.periodo) * excedenteAnual, somaAnteriores),
    }));
  }
  memoria.push(
    linha('LC224_LIMITE_ANUAL', `Limite anual: ${n} trimestre(s) em atividade × limite do trimestre`, limiteAnual, F_15_9),
    linha('LC224_RECEITA_ACUMULADA', `Receita bruta acumulada do ano-calendário = Σ receita bruta de ${[...anteriores.map((a) => a.periodo), e.periodo].join(', ')}`, acumulada, F_15_5),
    linha('LC224_EXCEDENTE_ANUAL', 'Excedente anual = max(0, receita acumulada − limite anual)', excedenteAnual, F_15_5),
    linha('LC224_EXCEDENTES_ANTERIORES', `Σ parcelas excedentes confirmadas de ${anteriores.map((a) => a.periodo).join(', ') || 'nenhum trimestre'}`, somaAnteriores, F_15_5),
    linha('LC224_EXCEDENTE', `Parcela excedente do último trimestre (§ 5º ${ramo}) = ${excedenteAnual >= somaAnteriores ? 'min(excedente do trimestre, excedente anual − Σ excedentes anteriores)' : '0 (excedente anual < Σ excedentes anteriores)'}`, excedente, `${F_15_5} ${ramo}`),
  );
  return {
    vigente: true,
    limiteTrimestreCents: limite,
    sobraAnteriorCents: sobra,
    excedenteCents: excedente,
    t04: { ramo, receitaAcumuladaCents: acumulada, limiteAnualCents: limiteAnual, excedenteAnualCents: excedenteAnual, somaExcedentesAnterioresCents: somaAnteriores, excedentesRecalculados },
    memoria,
  };
}

function receitaDaMemoria(a: MemoriaAnterior): bigint {
  return receitaServicoDaMemoria(a.memoria, a.periodo) + valorLinha(a.memoria, 'RECEITA_REVENDA', a.periodo);
}

// ─── BE-INCR-H1-REFERENCIAL-3-4 (F-HR-3 b) — a 3.4 (receita por não uso de pacote) com campo próprio ────────────
// Decisão (b) do dono, 11/10 (D-2026-10-11-QUESTIONARIO-DONO): receita bruta da atividade (DL 1.598 art. 12 IV),
// presunção de serviço. `RECEITA_SERVICO` segue só a 3.1; a 3.4 tem a sua linha; a base de serviço soma as duas.

export const RECEITA_NAO_USO = 'RECEITA_NAO_USO';
const F_NAO_USO = 'DL 1.598/1977 art. 12 IV; decisão (b) do dono 2026-10-11 (BE-INCR-H1-REFERENCIAL-3-4)';

/** Base de serviço = max(0, 3.1 + 3.4): a 3.4 vem com sinal (débito líquido = estorno de vencimento reduz a base). */
export function baseServicoCents(servicoCents: bigint, naoUsoCents: bigint = 0n): bigint {
  return maxZero(servicoCents + naoUsoCents);
}

/** Linha de memória da 3.4 — só quando houve movimento, para não mudar a memória de quem não tem pacote vencido. */
export function linhaNaoUso(naoUsoCents: bigint | undefined, periodoDesc: string): MemoriaLinha[] {
  return naoUsoCents ? [linha(RECEITA_NAO_USO, `Receita por não uso de pacote do ${periodoDesc} (conta 3.4), presunção de serviço`, naoUsoCents, F_NAO_USO)] : [];
}

/** Base de serviço lida de uma memória confirmada; memória anterior a este incremento não tem a linha da 3.4 (= 0). */
/** EFICIENCIA-FISCAL PR-5 (item 26): linha da receita hospitalar — só quando houver, para não mudar a memória de quem não tem. */
export const RECEITA_HOSPITALAR = 'RECEITA_HOSPITALAR';
const F_HOSPITALAR = 'Lei 9.249/1995 art. 15 § 1º III "a" e § 2º; art. 20 III';
export function linhaHospitalar(hospitalarCents: bigint, periodoDesc: string): MemoriaLinha[] {
  return hospitalarCents > 0n ? [linha(RECEITA_HOSPITALAR, `Parte da receita de serviço do ${periodoDesc} em serviço hospitalar = min(Σ receita dos serviços hospitalares na subrazão por serviço, receita de serviço)`, hospitalarCents, F_HOSPITALAR)] : [];
}
/**
 * Achado 1 do #1021 (dono, chat, 03/11: "Linha nova"): com hospitalar, a receita de serviço que fica a 32 % — é o valor da
 * P200 8 / P400 4 da ECF, que leva a hospitalar para a P200 4 / P400 2. Só quando houver, como a linha hospitalar.
 */
export const RECEITA_SERVICO_COMUM = 'RECEITA_SERVICO_COMUM';
export function linhaServicoComum(hospitalarCents: bigint, servicoCents: bigint, periodoDesc: string): MemoriaLinha[] {
  return hospitalarCents > 0n
    ? [linha(RECEITA_SERVICO_COMUM, `Receita de serviço do ${periodoDesc} fora do serviço hospitalar (3.1 + 3.4 − hospitalar)`, servicoCents - hospitalarCents, F_HOSPITALAR)]
    : [];
}
export function receitaHospitalarDaMemoria(memoria: MemoriaLinha[], periodo: string): bigint {
  return temLinha(memoria, RECEITA_HOSPITALAR) ? valorLinha(memoria, RECEITA_HOSPITALAR, periodo) : 0n;
}
/** A parte hospitalar nunca passa da receita de serviço do razão (teto na 3.1 — dono, 28/10, lacuna 1) nem fica negativa. */
export function hospitalarComTeto(hospitalarCents: bigint | undefined, servicoCents: bigint): bigint {
  const h = hospitalarCents ?? 0n;
  if (h <= 0n || servicoCents <= 0n) return 0n;
  return h > servicoCents ? servicoCents : h;
}
/** Linha `PRESUNCAO_*`/HOSPITALAR vigente; ausente ⇒ erro explícito (a tabela cobre todo ano apurável). */
export function presuncaoHospitalar(t: TabelaApuracao, chave: 'PRESUNCAO_IRPJ' | 'PRESUNCAO_CSLL', data: string): ParametroApuracao {
  const p = linhaVigente(t, chave, data, 'HOSPITALAR');
  if (!p) throw new Error(`taxAssessmentParams: sem linha vigente de ${chave}/HOSPITALAR em ${data}`);
  return p;
}

export function receitaServicoDaMemoria(memoria: MemoriaLinha[], periodo: string): bigint {
  const naoUso = temLinha(memoria, RECEITA_NAO_USO) ? valorLinha(memoria, RECEITA_NAO_USO, periodo) : 0n;
  return baseServicoCents(valorLinha(memoria, 'RECEITA_SERVICO', periodo), naoUso);
}

// ─── Item 8 — Presumido trimestral ────────────────────────────────────────────────────────────────────────────

export interface PerfilApuracaoPresumido {
  ecfIndAliqCsll: string | null;
  ecfIndRecReceita: string | null;
  lc224AcrescimoSuspenso: boolean;
  lc224LiminarReferencia: string | null;
  inicioAtividadeEm: string | null;
  encerramentoAtividadeEm: string | null;
  /** BE-INCR-TAX-PRESUMIDO-16 item 2 (F-P16-0 a) — a mesma flag da estimativa do Real anual. */
  prestadoraExclusivaServicos: boolean;
  /** F-P16-1 (a) — confirmação de que a PJ não é profissão regulamentada, hospitalar nem transporte (Lei 9.250 art. 40 p.ú.). */
  declaraNaoProfissaoRegulamentada: boolean;
}

export interface EntradaPresumido {
  tabela: TabelaApuracao; // BE-INCR-LEGAL-PARAMS (F-LP-4 a)
  ano: number;
  periodo: PeriodoTrimestral;
  tributo: TributoApuracao;
  /** Item 6 — `receitaBrutaPorAtividade` do trimestre (o gate de exaustividade já rodou). */
  receitaServicoCents: bigint;
  receitaRevendaCents: bigint;
  /** BE-INCR-H1-REFERENCIAL-3-4 (F-HR-3 b) — conta 3.4 do trimestre, com sinal; ausente = 0. */
  receitaNaoUsoCents?: bigint;
  /**
   * EFICIENCIA-FISCAL PR-5 (item 26) — parte de `receitaServicoCents` dos serviços HOSPITALAR na data (subrazão por serviço,
   * `presuncaoHospitalar.ts`); o teto na 3.1 é aplicado aqui. Ausente = 0 (memória igual à de antes).
   */
  receitaHospitalarCents?: bigint;
  perfil: PerfilApuracaoPresumido;
  anteriores: MemoriaAnterior[];
  deducoes: DeducaoInformada[];
}

/** D8: alíquota da CSLL do perfil; nula ⇒ 400 (perfil incompleto). */
export function aliquotaCsll(t: TabelaApuracao, ind: string | null, dataFim: string): { valor: number; fonte: string } {
  const a = ind ? t.aliquotaCsll(ind, dataFim) : undefined;
  if (!a) throw new ValidationError('perfil incompleto: informe ecf.indAliqCsll (alíquota da CSLL) no perfil fiscal da empresa do ano (ADR D8).', null, 'COMPANY_PROFILE_INCOMPLETE');
  return a;
}

const PRESUNCAO = { IRPJ: 'PRESUNCAO_IRPJ', CSLL: 'PRESUNCAO_CSLL' } as const;
const ACRESCIMO = { IRPJ: 'LC224_ACRESCIMO_IRPJ', CSLL: 'LC224_ACRESCIMO_CSLL' } as const;

/** 400 da recusa abaixo. */
export const LC224_TAXA_MUDA_NO_TRIMESTRE = 'LC224_TAXA_MUDA_NO_TRIMESTRE';

/**
 * LC 239/2026 (dono, 19/12/2026): quando a taxa do acréscimo muda DENTRO do trimestre e há parcela excedente, recusa. É o caso
 * da CSLL no T01/2027: 10% até 28/02 e 20% desde 01/03 (art. 15 I), sem regra de repartição na lei. Ponto de lei aberto: nenhuma
 * leitura (10% em tudo, rateio, 20% em tudo) é escolhida aqui. O corte vem das linhas da tabela, sem data em código.
 * Chave sem linha no início do trimestre não é mudança de taxa (o marco de início é de `parcelaExcedenteLc224`).
 */
function assertTaxaUnicaNoTrimestre(t: TabelaApuracao, tributo: TributoApuracao, ano: number, periodo: PeriodoTrimestral, excedenteCents: bigint, suspenso: boolean): void {
  if (suspenso || excedenteCents <= 0n) return;
  const antes = linhaVigente(t, ACRESCIMO[tributo], `${ano}-${String(indice(periodo) * 3 - 2).padStart(2, '0')}-01`);
  const depois = linhaVigente(t, ACRESCIMO[tributo], fimDoTrimestre(ano, periodo));
  if (!antes || !depois || antes.valor === depois.valor) return;
  const data = depois.vigenteDesde.split('-').reverse().join('/');
  throw new ValidationError(
    `${tributo} do ${periodo}/${ano} não calculada: o acréscimo da presunção passa de ${antes.valor / 100}% para ${depois.valor / 100}% em ${data}, no meio do trimestre, e a lei não diz como dividir. ` +
      `A receita passou do limite do trimestre, então o valor depende dessa regra, e o sistema não escolhe uma por conta própria. Confirme com o contador (${depois.fonte}).`,
    null,
    LC224_TAXA_MUDA_NO_TRIMESTRE,
  );
}

/**
 * Base e devido do Presumido de UM trimestre (usada no trimestre apurado e no recálculo do § 5º): base por atividade =
 * receita × percentual + parcela excedente da atividade × percentual × acréscimo (§ 3º: percentual acrescido em 10%, ou 20% desde a LC 239/2026,
 * só sobre a parcela excedente; leitura multiplicativa = P-1); parcela excedente repartida pela receita de cada
 * atividade no trimestre (§§ 1º II e 6º).
 */
function basePresumido(
  t: TabelaApuracao,
  tributo: TributoApuracao,
  dataFim: string,
  receitaServico: bigint,
  receitaRevenda: bigint,
  excedente: bigint,
  suspenso: boolean,
  aliqCsll: { valor: number; fonte: string },
  meses: bigint, // Lei 9.249 art. 3º § 1º: meses do trimestre em atividade
  reduzida16?: ParametroApuracao, // PRESUMIDO-16 item 2: substitui a presunção de serviço do IRPJ
  receitaHospitalar: bigint = 0n, // EFICIENCIA-FISCAL PR-5 item 26: parte de receitaServico a 8 %/12 % (art. 15 § 2º)
): { baseCents: bigint; devidoCents: bigint; memoria: MemoriaLinha[] } {
  const receita = receitaServico + receitaRevenda;
  const excServicoTotal = receita > 0n ? arred(excedente * receitaServico, receita) : 0n;
  const excRevenda = excedente - excServicoTotal;
  // Item 26 (dono, 28/10, lacuna 2): a parcela excedente do serviço se reparte também pela receita hospitalar (§ 6º).
  const excHospitalar = receitaServico > 0n ? arred(excServicoTotal * receitaHospitalar, receitaServico) : 0n;
  const excServico = excServicoTotal - excHospitalar;
  const servicoComum = receitaServico - receitaHospitalar;
  const acrescimo = suspenso ? 0 : parametroVigente(t, ACRESCIMO[tributo], dataFim);
  const pS = reduzida16 ?? linhaVigente(t, PRESUNCAO[tributo], dataFim, 'SERVICO')!;
  const pR = linhaVigente(t, PRESUNCAO[tributo], dataFim, 'REVENDA')!;
  const presS = mulBp(servicoComum, pS.valor);
  const presR = mulBp(receitaRevenda, pR.valor);
  const acrS = mulBp(excServico, pS.valor, acrescimo);
  const acrR = mulBp(excRevenda, pR.valor, acrescimo);
  let base = presS + presR + acrS + acrR;
  const fonteAcr = linhaVigente(t, ACRESCIMO[tributo], dataFim)?.fonte ?? `${ACRESCIMO[tributo]} sem linha vigente (acréscimo 0)`;
  const hospitalar: MemoriaLinha[] = [];
  if (receitaHospitalar > 0n) {
    const pH = presuncaoHospitalar(t, PRESUNCAO[tributo], dataFim);
    const presH = mulBp(receitaHospitalar, pH.valor);
    const acrH = mulBp(excHospitalar, pH.valor, acrescimo);
    base += presH + acrH;
    hospitalar.push(
      linha('PRESUNCAO_HOSPITALAR', `Receita de serviço hospitalar × ${pH.valor / 100}%`, presH, pH.fonte),
      linha('LC224_ACRESCIMO_HOSPITALAR', `Parcela excedente do serviço hospitalar (${excHospitalar} centavos) × ${pH.valor / 100}% × ${acrescimo / 100}%`, acrH, `${fonteAcr}; IN RFB 2.305/2025 art. 15 §§ 1º II e 6º`),
    );
  }
  const memoria = [
    reduzida16
      ? linha('PRESUNCAO_REDUZIDA_16', `Receita de serviço × ${pS.valor / 100}% (prestadora exclusiva, acumulada ≤ limite)`, presS, F_215_10)
      : linha('PRESUNCAO_SERVICO', `Receita de serviço × ${pS.valor / 100}%`, presS, pS.fonte),
    linha('PRESUNCAO_REVENDA', `Receita de revenda × ${pR.valor / 100}%`, presR, pR.fonte),
    linha('LC224_ACRESCIMO_SERVICO', `Parcela excedente do serviço (${excServico} centavos) × ${pS.valor / 100}% × ${acrescimo / 100}%`, acrS, `${fonteAcr}; IN RFB 2.305/2025 art. 15 §§ 1º II e 6º`),
    linha('LC224_ACRESCIMO_REVENDA', `Parcela excedente da revenda (${excRevenda} centavos) × ${pR.valor / 100}% × ${acrescimo / 100}%`, acrR, `${fonteAcr}; IN RFB 2.305/2025 art. 15 §§ 1º II e 6º`),
    ...hospitalar,
    linha('BASE', 'Base de cálculo = Σ presunções + Σ acréscimos da LC 224', base, 'Lei 9.430/1996 art. 25 I'),
  ];
  const imposto = impostoSobreBase(t, tributo, dataFim, base, aliqCsll, meses);
  return { baseCents: base, devidoCents: imposto.devidoCents, memoria: [...memoria, ...imposto.memoria] };
}

/**
 * IRPJ = 15% + adicional de 10% sobre o que exceder R$ 20.000 × `meses` (D7: os meses em atividade no trimestre; Fase B: 1 na estimativa,
 * n no balancete, os meses em atividade no ajuste); CSLL = alíquota do perfil (D8). `codigoDevido` = código da linha
 * do devido (o balancete grava `DEVIDO_PERIODO_EM_CURSO`, Fase B item 8).
 */
export function impostoSobreBase(
  t: TabelaApuracao,
  tributo: TributoApuracao,
  dataFim: string,
  base: bigint,
  aliqCsll: { valor: number; fonte: string } | null,
  meses: bigint,
  codigoDevido = 'DEVIDO',
): { devidoCents: bigint; memoria: MemoriaLinha[] } {
  if (tributo === 'CSLL') {
    const a = aliqCsll!;
    const v = mulBp(base, a.valor);
    return { devidoCents: v, memoria: [linha('ALIQUOTA', `Base × ${a.valor / 100}%`, v, a.fonte), linha(codigoDevido, 'CSLL devida = base × alíquota', v, a.fonte)] };
  }
  const aliq = linhaVigente(t, 'IRPJ_ALIQ', dataFim)!;
  const adicAliq = linhaVigente(t, 'IRPJ_ADIC_ALIQ', dataFim)!;
  const limiteMes = linhaVigente(t, 'IRPJ_ADIC_LIMITE_MES_CENTS', dataFim)!;
  const normal = mulBp(base, aliq.valor);
  const adicional = mulBp(maxZero(base - BigInt(limiteMes.valor) * meses), adicAliq.valor);
  return {
    devidoCents: normal + adicional,
    memoria: [
      linha('ALIQUOTA', `Base × ${aliq.valor / 100}%`, normal, aliq.fonte),
      linha('ADICIONAL', `${adicAliq.valor / 100}% × (base − ${limiteMes.valor} centavos × ${meses} meses)`, adicional, limiteMes.fonte),
      linha(codigoDevido, 'IRPJ devido = alíquota + adicional', normal + adicional, aliq.fonte),
    ],
  };
}

const F_215_10 = 'IN RFB 1.700/2017 art. 215 § 10; Lei 9.250/1995 art. 40';

export const HOSPITALAR_INCOMPATIVEL_COM_16 = 'HOSPITALAR_INCOMPATIVEL_COM_16';
/**
 * EFICIENCIA-FISCAL PR-5 (item 26; dono, 28/10, lacuna 2): receita a 8 %/12 % com a declaração do 16 % ⇒ 400 — o art. 40 da
 * Lei 9.250 "não se aplica às pessoas jurídicas que prestam serviços hospitalares" (p.ú.) e a declaração diz o contrário.
 */
export function assertHospitalarSem16(receitaHospitalarCents: bigint): void {
  if (receitaHospitalarCents > 0n) {
    throw new ValidationError(
      `${HOSPITALAR_INCOMPATIVEL_COM_16}: há receita de serviço hospitalar (8 %/12 %) no período, mas o perfil fiscal declara prestadora exclusiva de serviços com o 16 % — o 16 % não se aplica a quem presta serviço hospitalar (Lei 9.250/1995 art. 40 parágrafo único). Revise a declaração ou a equiparação dos serviços.`, null, 'COMPANY_PROFILE_INCOMPLETE',
    );
  }
}
const F_215_11 = 'IN RFB 1.700/2017 art. 215 § 11';

/**
 * BE-INCR-TAX-PRESUMIDO-16 (F-P16-0 a) — só IRPJ, com `prestadoraExclusivaServicos`: revenda no ano ⇒ 400 (item 3);
 * acumulada do ano até o trimestre ≤ limite ⇒ 16% (item 2); no 1º trimestre acima do limite, 32% e a diferença
 * postergada dos trimestres a 16% (item 4, § 11); depois, 32% sem nova diferença (item 5). Pré-condições (400), nos
 * dois tributos: a confirmação do F-P16-1 (a) e a LC 224 (F-P16-3 b: receita do trimestre acima do limite com a flag).
 */
function regra16(
  e: EntradaPresumido,
  dataFim: string,
  lc: { vigente: boolean; limiteTrimestreCents: bigint },
): { reduzida16?: ParametroApuracao; memoria: MemoriaLinha[]; diferenca: { total: bigint; linhas: MemoriaLinha[] } | null } {
  if (!e.perfil.prestadoraExclusivaServicos) return { memoria: [], diferenca: null };
  assertHospitalarSem16(e.receitaHospitalarCents ?? 0n);
  if (!e.perfil.declaraNaoProfissaoRegulamentada) {
    throw new ValidationError(
      'declarou prestadora exclusiva de serviços sem confirmar que não é sociedade de profissão legalmente regulamentada nem prestadora de serviço hospitalar ou de transporte (Lei 9.250/1995 art. 40 parágrafo único; F-P16-1).', null, 'COMPANY_PROFILE_INCOMPLETE',
    );
  }
  const receitaTrimestre = baseServicoCents(e.receitaServicoCents, e.receitaNaoUsoCents) + e.receitaRevendaCents;
  if (lc.vigente && receitaTrimestre > lc.limiteTrimestreCents) {
    throw new ValidationError(
      `declarou prestadora exclusiva de serviços (16% até R$ 120.000,00 no ano, IN RFB 1.700/2017 art. 215 § 10) com receita do trimestre acima do limite da LC 224 (${lc.limiteTrimestreCents} centavos): combinação impossível — revise a declaração no perfil fiscal (F-P16-3).`, null, 'COMPANY_PROFILE_INCOMPLETE',
    );
  }
  if (e.tributo !== 'IRPJ') return { memoria: [], diferenca: null }; // a CSLL não tem redução (art. 215 § 10 fala só do IRPJ)
  const revendaAno = e.anteriores.reduce((s, a) => s + valorLinha(a.memoria, 'RECEITA_REVENDA', a.periodo), 0n) + e.receitaRevendaCents;
  if (revendaAno > 0n) {
    throw new ValidationError(
      'declarou prestadora exclusiva de serviços, mas há receita de revenda no ano — exclusividade é condição do 16% (IN RFB 1.700/2017 art. 215 § 10).', null, 'COMPANY_PROFILE_INCOMPLETE',
    );
  }
  const limite = linhaVigente(e.tabela, 'RECEITA_LIMITE_REDUZIDA_ANO_CENTS', dataFim)!;
  const acumuladaAnterior = e.anteriores.reduce((s, a) => s + receitaDaMemoria(a), 0n);
  const acumulada = acumuladaAnterior + receitaTrimestre;
  const somados = [...e.anteriores.map((a) => a.periodo), e.periodo].join(', ');
  const memoria = [linha('RECEITA_ACUMULADA_ANO', `Receita bruta acumulada do ano até ${e.periodo} = Σ receita bruta de ${somados} (limite ${limite.valor} centavos)`, acumulada, F_215_10)];
  if (acumulada <= BigInt(limite.valor)) return { reduzida16: linhaVigente(e.tabela, 'PRESUNCAO_IRPJ_REDUZIDA', dataFim)!, memoria, diferenca: null };
  if (acumuladaAnterior > BigInt(limite.valor)) return { memoria, diferenca: null }; // item 5: o excesso já foi cobrado antes
  return { memoria, diferenca: diferencaPostergada16Trimestral(e) };
}

/** Item 4 — § 11: "em relação a cada trimestre transcorrido", lido das memórias confirmadas (F-TA-3 a). */
function diferencaPostergada16Trimestral(e: EntradaPresumido): { total: bigint; linhas: MemoriaLinha[] } {
  let total = 0n;
  const linhas: MemoriaLinha[] = [];
  const trimestres = e.anteriores.filter((a) => temLinha(a.memoria, 'PRESUNCAO_REDUZIDA_16')).sort((a, b) => a.periodo.localeCompare(b.periodo));
  for (const a of trimestres) {
    const dataFimK = fimDoTrimestre(e.ano, a.periodo);
    const pS = linhaVigente(e.tabela, 'PRESUNCAO_IRPJ', dataFimK, 'SERVICO')!;
    const mesesK = mesesDoTrimestreEmAtividade(e.ano, a.periodo, e.perfil);
    const devido32 = impostoSobreBase(e.tabela, 'IRPJ', dataFimK, mulBp(receitaServicoDaMemoria(a.memoria, a.periodo), pS.valor), null, mesesK).devidoCents;
    const devido = valorLinha(a.memoria, 'DEVIDO', a.periodo);
    total += devido32 - devido;
    linhas.push(
      linha(`DIFERENCA_POSTERGADA_${a.periodo}`, `${a.periodo}: IRPJ a ${pS.valor / 100}% (${devido32} centavos) − devido confirmado (${devido} centavos)`, devido32 - devido, F_215_11),
    );
  }
  return { total, linhas };
}

function memoriaDiferencaTrimestral(t: TabelaApuracao, d: { total: bigint; linhas: MemoriaLinha[] }, ano: number, periodo: PeriodoTrimestral): MemoriaLinha[] {
  const cod = t.codigoReceita('IRPJ_PRESUMIDO_DIFERENCA_POSTERGADA_16', fimDoTrimestre(ano, periodo)).codigo;
  const mesSeguinte = periodo === 'T04' ? `01/${ano + 1}` : `${String(Number(periodo.slice(1)) * 3 + 1).padStart(2, '0')}/${ano}`;
  return [
    ...d.linhas,
    linha('DIFERENCA_POSTERGADA', `Diferença do imposto postergado = Σ diferenças dos períodos (código de receita ${cod})`, d.total, F_215_11),
    linha('DIFERENCA_POSTERGADA_VENCIMENTO', `Vencimento: último dia útil de ${mesSeguinte}, sem acréscimos no prazo (informativo)`, 0n, 'IN RFB 1.700/2017 art. 215 §§ 12–13'),
  ];
}

/**
 * Item 8 (A4) — Presumido trimestral. Recusas (400): `ecfIndAliqCsll` nulo (D8); `ecfIndRecReceita = '1'` (caixa —
 * IN 1.700 art. 223, fora da Fase A). A receita fora de 3.1/3.3 já foi recusada pelo gate do item 6.
 * BE-INCR-TAX-PRESUMIDO-16: o 16% do prestador exclusivo (`regra16`); a diferença postergada sai na coluna
 * `diferencaPostergadaCents` da linha 208901 (F-P16-2, dono 06/10: a coluna que o X9 lê).
 */
export function apurarPresumidoTrimestral(e: EntradaPresumido): ResultadoApuracao & { diferencaPostergadaCents: bigint } {
  const aliqCsll = aliquotaCsll(e.tabela, e.perfil.ecfIndAliqCsll, fimDoTrimestre(e.ano, e.periodo));
  if (e.perfil.ecfIndRecReceita === '1') {
    throw new ValidationError(
      'Presumido pelo regime de caixa (ecf.indRecReceita = 1) fica fora da Fase A: a segregação lê o razão por competência (IN RFB 1.700/2017 art. 223).', null, 'CASH_BASIS_NOT_SUPPORTED',
    );
  }
  const dataFim = fimDoTrimestre(e.ano, e.periodo);
  const servico = baseServicoCents(e.receitaServicoCents, e.receitaNaoUsoCents);
  const receita = servico + e.receitaRevendaCents;
  const lc = parcelaExcedenteLc224({
    tabela: e.tabela,
    ano: e.ano,
    periodo: e.periodo,
    tributo: e.tributo,
    receitaTrimestreCents: receita,
    anteriores: e.anteriores,
    inicioAtividadeEm: e.perfil.inicioAtividadeEm,
    encerramentoAtividadeEm: e.perfil.encerramentoAtividadeEm,
  });
  const suspenso = e.perfil.lc224AcrescimoSuspenso;
  const hosp = hospitalarComTeto(e.receitaHospitalarCents, servico);
  const r16 = regra16({ ...e, receitaHospitalarCents: hosp }, dataFim, lc);
  const memoria: MemoriaLinha[] = [
    linha('RECEITA_SERVICO', 'Receita bruta de serviço do trimestre = max(0, crédito − débito da conta 3.1)', e.receitaServicoCents, 'IN RFB 1.700/2017 art. 215 caput'),
    ...linhaNaoUso(e.receitaNaoUsoCents, 'trimestre'),
    linha('RECEITA_REVENDA', 'Receita bruta de revenda do trimestre = max(0, crédito − débito da conta 3.3)', e.receitaRevendaCents, 'IN RFB 1.700/2017 art. 215 caput'),
    ...linhaHospitalar(hosp, 'trimestre'),
    ...linhaServicoComum(hosp, servico, 'trimestre'),
    ...r16.memoria,
    ...lc.memoria,
  ];
  if (suspenso && lc.vigente) {
    memoria.push(
      linha('LC224_SUSPENSO', `Acréscimo da LC 224 suspenso por liminar (processo ${e.perfil.lc224LiminarReferencia ?? '—'}); limite e sobra continuam contados`, 0n, 'F-TA-5 (a) — chave do perfil fiscal da empresa'),
    );
  }
  assertTaxaUnicaNoTrimestre(e.tabela, e.tributo, e.ano, e.periodo, lc.excedenteCents, suspenso);
  // T04 (§ 5º): o acerto parte do excedente dos trimestres anteriores; se um deles caiu na recusa acima, o T04 também recusa.
  if (lc.t04) {
    for (const a of e.anteriores) {
      if (temLinha(a.memoria, 'LC224_EXCEDENTE')) assertTaxaUnicaNoTrimestre(e.tabela, e.tributo, e.ano, a.periodo, valorLinha(a.memoria, 'LC224_EXCEDENTE', a.periodo), temLinha(a.memoria, 'LC224_SUSPENSO'));
    }
  }
  const meses = mesesDoTrimestreEmAtividade(e.ano, e.periodo, e.perfil);
  const calc = basePresumido(e.tabela, e.tributo, dataFim, servico, e.receitaRevendaCents, lc.excedenteCents, suspenso, aliqCsll, meses, r16.reduzida16, hosp);
  memoria.push(...calc.memoria);

  // § 5º I-b / II-b: recalcula os trimestres anteriores com a parcela excedente' e deduz a diferença no T04.
  let acerto = 0n;
  if (lc.t04 && lc.t04.excedentesRecalculados.length > 0) {
    for (const r of lc.t04.excedentesRecalculados) {
      const a = e.anteriores.find((x) => x.periodo === r.periodo)!;
      const recalc = basePresumido(
        e.tabela,
        e.tributo,
        fimDoTrimestre(e.ano, a.periodo),
        receitaServicoDaMemoria(a.memoria, a.periodo),
        valorLinha(a.memoria, 'RECEITA_REVENDA', a.periodo),
        r.excedenteCents,
        temLinha(a.memoria, 'LC224_SUSPENSO'), // o trimestre suspenso foi apurado (e é recalculado) sem acréscimo
        aliqCsll,
        mesesDoTrimestreEmAtividade(e.ano, a.periodo, e.perfil),
        undefined,
        receitaHospitalarDaMemoria(a.memoria, a.periodo), // item 26: o recálculo do § 5º usa a mesma repartição
      );
      acerto += valorLinha(a.memoria, 'DEVIDO', a.periodo) - recalc.devidoCents;
    }
    memoria.push(
      linha(
        'LC224_ACERTO_T04',
        `Σ (devido apurado − devido recalculado) dos trimestres anteriores (§ 5º ${lc.t04.ramo}), deduzida no último trimestre`,
        acerto,
        `${F_15_5} ${lc.t04.ramo} b (P-3: sempre aplicada)`,
      ),
    );
  }
  const codigoReceita = e.tabela.codigoReceita(e.tributo === 'IRPJ' ? 'IRPJ_PRESUMIDO' : 'CSLL_PRESUMIDO', dataFim);
  const r = fecharComDeducoes(e.tributo, 'PRESUMIDO', codigoReceita, calc.baseCents, calc.devidoCents, acerto, e.deducoes, memoria);
  if (r16.diferenca) r.memoria.push(...memoriaDiferencaTrimestral(e.tabela, r16.diferenca, e.ano, e.periodo));
  return { ...r, diferencaPostergadaCents: r16.diferenca?.total ?? 0n };
}

// ─── Item 10 — Real trimestral ────────────────────────────────────────────────────────────────────────────────

export interface EntradaReal {
  tabela: TabelaApuracao; // BE-INCR-LEGAL-PARAMS (F-LP-4 a)
  ano: number;
  periodo: PeriodoTrimestral;
  tributo: TributoApuracao;
  /** Item 7 — `resultadoAntesIrpjCsll` do trimestre (sem encerramento, sem as despesas da provisão). */
  resultadoAntesCents: bigint;
  /** Item 7 — `false` ⇒ as contas da provisão não estão configuradas e a guarda de circularidade não excluiu nada. */
  contasProvisaoConfiguradas: boolean;
  /** Linhas vivas da Parte A do trimestre: livro `lalur` (IRPJ) ou `lacs` (CSLL). */
  linhasParteA: { codigo: string; valorCents: bigint }[];
  /** Existe `LalurParteBClosing` da unidade × ano × trimestre (mesma pré-condição da ECF). */
  parteBFechada: boolean;
  perfil: { ecfIndAliqCsll: string | null; lucroRealObrigatorio: boolean | null; inicioAtividadeEm: string | null; encerramentoAtividadeEm: string | null };
  deducoes: DeducaoInformada[];
}

const F_M300 = 'ECF Leiaute 12, Tabela Dinâmica M300A/M350A (TIPO LANÇ A/E/P)';
/** Código do 400 de quem apura o Lucro Real com a Parte B aberta (trimestre e ajuste anual). */
export const PARTE_B_ABERTA = 'LALUR_PARTE_B_ABERTA';

/**
 * Item 10 (A5) — Real trimestral. L = resultado (já antes da CSLL: a linha 9 `CA` da M300A não se soma) + Σ linhas
 * `A` − Σ linhas `E`; C = Σ linhas `P` (173/174). D6: L > 0 e C > arred(30% × L), ou L ≤ 0 e C > 0 ⇒ 400 por tributo.
 * Lucro real = L − C; ≤ 0 ⇒ imposto 0 (o prejuízo é da Parte B).
 */
export function apurarRealTrimestral(e: EntradaReal): ResultadoApuracao {
  if (!e.parteBFechada) {
    throw new ValidationError(`Feche a Parte B do e-Lalur/e-Lacs de ${e.periodo}/${e.ano} antes de apurar o Real (mesma pré-condição da ECF).`, null, PARTE_B_ABERTA);
  }
  let codigoReceita: CodigoReceitaVigente;
  if (e.tributo === 'IRPJ') {
    if (e.perfil.lucroRealObrigatorio === null) {
      throw new ValidationError('perfil incompleto: informe lucroRealObrigatorio no perfil fiscal da empresa do ano (código 0220 × 3373).', null, 'COMPANY_PROFILE_INCOMPLETE');
    }
    codigoReceita = e.tabela.codigoReceita(e.perfil.lucroRealObrigatorio ? 'IRPJ_REAL_TRIMESTRAL_OBRIGADA' : 'IRPJ_REAL_TRIMESTRAL_OPTANTE', fimDoTrimestre(e.ano, e.periodo));
  } else {
    codigoReceita = e.tabela.codigoReceita('CSLL_REAL_TRIMESTRAL', fimDoTrimestre(e.ano, e.periodo));
  }
  const dataFim = fimDoTrimestre(e.ano, e.periodo);
  const aliqCsll = e.tributo === 'CSLL' ? aliquotaCsll(e.tabela, e.perfil.ecfIndAliqCsll, dataFim) : null;
  const ajustes = ajustesParteA(e.tabela, e.tributo, e.resultadoAntesCents, e.linhasParteA, dataFim);
  const memoria: MemoriaLinha[] = [
    linha('LAIR', 'Resultado antes de IRPJ/CSLL no trimestre (sem encerramento, sem as despesas da provisão)', e.resultadoAntesCents, 'ADR-INCR-TAX-ASSESSMENT D4'),
  ];
  if (!e.contasProvisaoConfiguradas) {
    memoria.push(linha('GUARDA_CIRCULARIDADE', 'guarda de circularidade sem contas configuradas', 0n, 'BRIEF X7 item 7'));
  }
  memoria.push(...ajustes.memoria);
  const imposto = impostoSobreBase(e.tabela, e.tributo, dataFim, ajustes.base, aliqCsll, mesesDoTrimestreEmAtividade(e.ano, e.periodo, e.perfil));
  memoria.push(...imposto.memoria);
  return fecharComDeducoes(e.tributo, 'REAL_TRIMESTRAL', codigoReceita, ajustes.base, imposto.devidoCents, 0n, e.deducoes, memoria);
}

/**
 * Parte A do Real (trimestral e, na Fase B, balancete e ajuste anual): L = resultado + Σ `A` − Σ `E`; C = Σ `P`; D6
 * por tributo; base = max(0, L − C). Devolve as linhas ADICOES..BASE da memória.
 */
export function ajustesParteA(
  t: TabelaApuracao,
  tributo: TributoApuracao,
  resultadoAntesCents: bigint,
  linhasParteA: { codigo: string; valorCents: bigint }[],
  dataFim: string,
): { base: bigint; memoria: MemoriaLinha[] } {
  const livro = tributo === 'IRPJ' ? 'lalur' : 'lacs';
  let adicoes = 0n;
  let exclusoes = 0n;
  let compensacao = 0n;
  const linhasP: string[] = [];
  for (const l of linhasParteA) {
    const cat = findLinha(livro, l.codigo);
    if (!cat || cat.tipo !== 'E') throw new ValidationError(`linha ${livro}/${l.codigo} não é linha de entrada (E) da tabela dinâmica.`, null, 'ASSESSMENT_INPUT_INVALID');
    if (cat.tipoLanc === 'A') adicoes += l.valorCents;
    else if (cat.tipoLanc === 'E') exclusoes += l.valorCents;
    else if (cat.tipoLanc === 'P') {
      compensacao += l.valorCents;
      if (l.valorCents > 0n) linhasP.push(l.codigo);
    } else throw new ValidationError(`linha ${livro}/${l.codigo} tem TIPO LANÇ ${cat.tipoLanc} — fora de A/E/P.`, null, 'ASSESSMENT_INPUT_INVALID');
  }
  const lucroAjustado = resultadoAntesCents + adicoes - exclusoes;
  const teto = linhaVigente(t, 'COMPENSACAO_TETO', dataFim)!;
  const tetoCents = lucroAjustado > 0n ? mulBp(lucroAjustado, teto.valor) : 0n;
  if (compensacao > tetoCents) {
    throw new ValidationError(
      `${tributo}: compensação de ${compensacao} centavos (linha(s) ${livro}/${linhasP.join(', ')}) acima do teto de ${tetoCents} centavos ` +
        `(${teto.valor / 100}% do lucro ajustado de ${lucroAjustado} centavos — ${teto.fonte}).`, null, 'ASSESSMENT_INPUT_INVALID',
    );
  }
  const base = maxZero(lucroAjustado - compensacao);
  const memoria: MemoriaLinha[] = [
    linha('ADICOES', `Σ linhas A do ${livro}`, adicoes, F_M300),
    linha('EXCLUSOES', `Σ linhas E do ${livro}`, exclusoes, F_M300),
    linha('LUCRO_AJUSTADO', 'Lucro ajustado (LAIR + adições − exclusões)', lucroAjustado, F_M300),
    linha('COMPENSACAO', `Σ linhas P do ${livro}`, compensacao, F_M300),
    linha('COMPENSACAO_TETO', `${teto.valor / 100}% do lucro ajustado`, tetoCents, teto.fonte),
    linha('BASE', 'Lucro real / base de cálculo = max(0, lucro ajustado − compensação)', base, F_M300),
  ];
  return { base, memoria };
}

// ─── Item 11 — deduções (F-X7-11 a) + excedente (F-TA-9 a / § 7º) ────────────────────────────────────────────

/**
 * a pagar = max(0, devido − deduções − dedução do § 5º); o que sobrar vai para `saldoNegativoCents` com a linha
 * SALDO_NEGATIVO (restituição/compensação fora do sistema — F-TA-9 a; IN 2.305 art. 15 § 7º). Só as deduções do
 * próprio tributo entram. Incentivos (PAT etc.) ficam fora, declarados (ADR F-X7-11).
 */
export function fecharComDeducoes(
  tributo: TributoApuracao,
  modo: ModoApuracao,
  codigoReceita: CodigoReceitaVigente,
  base: bigint,
  devido: bigint,
  acertoT04: bigint,
  deducoes: DeducaoInformada[],
  memoria: MemoriaLinha[],
): ResultadoApuracao {
  const deducoesCents = somarDeducoes(tributo, deducoes, memoria);
  const liquido = devido - deducoesCents - acertoT04;
  const aPagar = maxZero(liquido);
  const saldoNegativo = maxZero(-liquido);
  memoriaDoRetido(tributo, deducoes, saldoNegativo, memoria);
  memoria.push(linha('A_PAGAR', 'Valor a pagar = max(0, devido − deduções − acerto do § 5º)', aPagar, `código de receita ${codigoReceita.codigo} (${codigoReceita.fonte})`));
  if (saldoNegativo > 0n) {
    const fonte = acertoT04 > 0n ? 'IN RFB 2.305/2025 art. 15 § 7º — pedido fora do sistema' : 'F-TA-9 (a) — restituição/compensação fora do sistema';
    memoria.push(linha('SALDO_NEGATIVO', 'Saldo negativo = max(0, deduções + acerto do § 5º − devido) — restituição/compensação fora do sistema', saldoNegativo, fonte));
  }
  return {
    tributo,
    modo,
    codigoReceita: codigoReceita.codigo,
    baseCents: base,
    devidoCents: devido,
    deducoesCents,
    aPagarCents: aPagar,
    saldoNegativoCents: saldoNegativo,
    memoria,
    tabelaVersao: TAX_ASSESSMENT_TABELA_VERSAO,
  };
}

/** RETENCOES-FONTE item 31: IRRF/CSLL retidos informados no período — a provisão os reconhece no "retido a compensar". */
export const RETIDO_PERIODO = 'RETIDO_PERIODO';
/** RETENCOES-FONTE item 31: parte do retido que abateu o tributo — a provisão a baixa do "retido a compensar". */
export const RETIDO_ABATIDO = 'RETIDO_ABATIDO';
/** RETENCOES-FONTE item 31, só no `A00`: o que sobrou do retido dos meses e segue no "retido a compensar". */
export const RETIDO_EXCEDENTE_MESES = 'RETIDO_EXCEDENTE_MESES';
const FONTE_RETIDO = 'F-RET-14 (a); BRIEF RETENCOES-FONTE item 31';

/**
 * RETENCOES-FONTE item 31 (molde X8): grava o retido do período e a parte abatida. A retenção abate por último (depois de
 * `OUTRA` e do acerto do T04), então o saldo negativo é atribuído primeiro a ela: abatido = max(0, retido − saldo negativo).
 * Sem retido, nenhuma linha. Apuração confirmada antes do item 31 não tem as linhas e segue provisionando como antes.
 */
export function memoriaDoRetido(tributo: TributoApuracao, deducoes: DeducaoInformada[], saldoNegativoCents: bigint, memoria: MemoriaLinha[], excedenteMeses = 0n): void {
  const doPeriodo = deducoes.filter((d) => d.tributo === tributo && d.tipo !== 'OUTRA').reduce((s, d) => s + BigInt(d.valorCents), 0n);
  const disponivel = doPeriodo + excedenteMeses;
  if (disponivel === 0n) return;
  memoria.push(linha(RETIDO_PERIODO, 'Σ do imposto retido na fonte informado no período', doPeriodo, FONTE_RETIDO));
  if (excedenteMeses > 0n) memoria.push(linha(RETIDO_EXCEDENTE_MESES, 'Σ do retido dos meses que não abateu a estimativa', excedenteMeses, FONTE_RETIDO));
  memoria.push(linha(RETIDO_ABATIDO, 'Retido que abateu o devido = max(0, retido − saldo negativo); o restante segue a compensar', maxZero(disponivel - saldoNegativoCents), FONTE_RETIDO));
}

/** Item 11 — soma as deduções informadas do próprio tributo e grava uma linha `DEDUCAO_n` por dedução. */
export function somarDeducoes(tributo: TributoApuracao, deducoes: DeducaoInformada[], memoria: MemoriaLinha[]): bigint {
  let total = 0n;
  deducoes
    .filter((d) => d.tributo === tributo)
    .forEach((d, i) => {
      const v = BigInt(d.valorCents);
      total += v;
      // `tipo/retentor` abre a descrição: é dela que a tabela de correspondência lê a linha da ECF (F-C8-R1 a).
      const rotulo = d.retentor ? `${d.tipo}/${d.retentor}` : d.tipo;
      memoria.push(linha(`DEDUCAO_${i + 1}`, `${rotulo}${d.documento ? ` — ${d.documento}` : ''}`, v, 'Lei 9.430/1996 art. 2º § 4º III; ADR F-X7-11 (a)'));
    });
  return total;
}
