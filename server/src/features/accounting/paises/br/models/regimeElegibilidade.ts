import type { LinhaLegal } from '../../../../legalParameters/public/legalParameter.types';
import type { OutraParticipacao } from '../../../dtos/PartnerDto';
import type { SocioComParticipacoes } from '../../../models/taxOptimizationAlertas';
import type { AlertaSimples } from '../../../dtos/SimplesDto';
import type { RegimeSimulado } from '../../../dtos/TaxSimulationDto';
import type { TetoPresumidoResultado } from '../../../models/presumidoTeto';
import type { EligibilityReason, YearEligibility } from '../../../models/regimeEligibility';

/**
 * Elegibilidade de regime do Brasil (borda; BE-INCR-EFICIENCIA-FISCAL-EMENDA-MONTADOR-UNICO §2 e §5.2, item 2 do PR-0).
 *
 * Instância brasileira dos tipos do centro (`models/regimeEligibility.ts`), com o vocabulário da lei (F-PBA-2 a): o catálogo
 * das vedações ao Simples Nacional (Res. CGSN 140/2018 art. 15 I–XXVII) e das obrigações ao Lucro Real (Lei 9.718/1998
 * art. 14 I–VII), um código por inciso, com o inciso e a base no próprio objeto.
 *
 * Fontes (dossiê `pesquisas-legais/simulacao-montador-unico/`, adendo da Res. CGSN 196): Res. CGSN 140 multivigente de
 * 25/11/2026 (`pesquisas-legais/dp-tabelas-irrf-das-sst/docs/D24`, linhas 294–330; incisos VI, XIII, XXIII, XXV e XXVI na
 * redação da Res. CGSN 183/2025, XXVII incluído por ela; a Res. 196 não toca o art. 15); Lei 9.718 compilada do acervo
 * `ctresb/leis` (cópia de 13/10/2026; art. 14 VII na redação da Lei 14.430/2022).
 *
 * `conferencia` diz como a função pura do PR-1 confere o inciso: pela `RECEITA` (os códigos de limite e excesso, §2), pelo
 * `CADASTRO` (sócios, interdependência, locação) ou só por `DECLARACAO` (F-MU-8 a; sem ela, `UNVERIFIED`).
 *
 * PR-0: catálogo e tipos. O corpo de `elegibilidadeRegimeAno` e de `limitesDoSimples` entra no PR-1 (itens 5–12).
 */
export type Conferencia = 'RECEITA' | 'CADASTRO' | 'DECLARACAO';

export interface ItemCatalogo<TCodigo extends string> {
  codigo: TCodigo;
  /** Inciso do artigo, em romano. */
  inciso: string;
  /** Norma e dispositivo: o da resolução/lei e o da LC 123 que ele consolida. */
  base: string;
  descricao: string;
  conferencia: Conferencia;
  /** Descrição que vale até 2024, quando a de hoje é da LC 214/2025; `null` = o inciso ainda não existia. */
  redacaoAte2024?: string | null;
  /** Por que 2025 não se decide sozinho: a lei e a resolução mudaram em datas diferentes. */
  divergencia2025?: string;
  /** Quem a vedação não alcança (Res. CGSN 140 art. 15 §§ 1º a 3º). */
  excecao?: string;
}

const CGSN = 'Res. CGSN 140/2018 art. 15';
const LC = 'LC 123/2006';

/**
 * Vigência: a LC 214/2025 art. 516 mudou a LC 123 com efeito desde 01/01/2025 (art. 544 II); a Res. CGSN 183/2025 só levou a
 * mudança ao art. 15 em 13/10/2025. Até 2024 vale a redação anterior; de 2026 em diante, a atual. Fontes: D04 do dossiê
 * `das-espelho-guia` (linhas 9599–9665 e 10855–10860) e D24 (linhas 292–350).
 */
const DIVERGENCIA = 'em 2025 a lei vale desde 01/01 (LC 214/2025 arts. 516 e 544 II) e a resolução desde 13/10 (Res. CGSN 183/2025): confira com o contador';
const PARAGRAFO_1 = 'não alcança participação em cooperativa de crédito, central de compras, bolsa de subcontratação, consórcio, sociedade de propósito específico ou sociedade de defesa exclusiva das ME e EPP (Res. CGSN 140/2018 art. 15 § 1º; LC 123/2006 art. 3º § 5º)';
/** A lei restringe esta exceção às vedações por atividade do art. 17; por isso ela só acompanha os incisos XII e XVI a XXIII. */
const PARAGRAFO_2 = 'não alcança quem se dedica só a atividade tributada pelos Anexos no art. 25, ou a exerce junto com atividade não vedada (Res. CGSN 140/2018 art. 15 § 2º; LC 123/2006 art. 17 §§ 1º e 2º)';
const PARAGRAFO_3 = 'nem as atividades do art. 5º XI "a" a "c" (Res. CGSN 140/2018 art. 15 § 3º II; LC 123/2006 art. 18 § 5º-H)';

export const CODIGOS_VEDACAO_SIMPLES = [
  { codigo: 'VEDACAO_SIMPLES_RECEITA_ACIMA_DO_LIMITE', inciso: 'I', base: `${CGSN} I; ${LC} art. 3º II e §§ 2º, 9º, 9º-A, 10, 12 e 14`, descricao: 'Receita bruta acima de R$ 4,8 milhões no mercado interno ou em exportação, no ano anterior ou no ano em curso', conferencia: 'RECEITA' },
  { codigo: 'VEDACAO_SIMPLES_PJ_NO_CAPITAL', inciso: 'II', base: `${CGSN} II; ${LC} art. 3º § 4º I`, descricao: 'Outra pessoa jurídica ou sociedade em conta de participação no capital', conferencia: 'CADASTRO' },
  { codigo: 'VEDACAO_SIMPLES_FILIAL_DE_ESTRANGEIRA', inciso: 'III', base: `${CGSN} III; ${LC} art. 3º § 4º II`, descricao: 'Filial, sucursal, agência ou representação, no País, de pessoa jurídica com sede no exterior', conferencia: 'DECLARACAO' },
  { codigo: 'VEDACAO_SIMPLES_SOCIO_EMPRESARIO_OUTRA_ME_EPP', inciso: 'IV', base: `${CGSN} IV; ${LC} art. 3º § 4º III e § 14`, descricao: 'Sócio pessoa física empresário ou sócio de outra empresa beneficiada pela LC 123 (ME ou EPP, optante ou não pelo Simples), com receita bruta global acima do limite', conferencia: 'CADASTRO' },
  { codigo: 'VEDACAO_SIMPLES_SOCIO_MAIS_DE_10PCT_OUTRA_EMPRESA', inciso: 'V', base: `${CGSN} V; ${LC} art. 3º § 4º IV e § 14`, descricao: 'Titular ou sócio com mais de 10% do capital de empresa não beneficiada pela LC 123, com receita bruta global acima do limite', conferencia: 'CADASTRO', excecao: PARAGRAFO_1 },
  { codigo: 'VEDACAO_SIMPLES_SOCIO_ADMINISTRADOR_OUTRA_PJ', inciso: 'VI', base: `${CGSN} VI; ${LC} art. 3º § 4º V e § 14`, descricao: 'Sócio ou titular, de fato ou de direito, administrador de outra pessoa jurídica com fins lucrativos, com receita bruta global acima do limite', conferencia: 'CADASTRO', redacaoAte2024: 'Sócio ou titular em cargo de administrador de outra pessoa jurídica com fins lucrativos, com receita bruta global acima do limite' },
  { codigo: 'VEDACAO_SIMPLES_COOPERATIVA', inciso: 'VII', base: `${CGSN} VII; ${LC} art. 3º § 4º VI`, descricao: 'Cooperativa, salvo de consumo', conferencia: 'DECLARACAO' },
  { codigo: 'VEDACAO_SIMPLES_PARTICIPA_DE_OUTRA_PJ', inciso: 'VIII', base: `${CGSN} VIII; ${LC} art. 3º § 4º VII`, descricao: 'Participa do capital de outra pessoa jurídica ou de sociedade em conta de participação', conferencia: 'DECLARACAO', excecao: PARAGRAFO_1 },
  { codigo: 'VEDACAO_SIMPLES_ATIVIDADE_FINANCEIRA', inciso: 'IX', base: `${CGSN} IX; ${LC} art. 3º § 4º VIII`, descricao: 'Banco, crédito, financiamento, corretora ou distribuidora de valores, arrendamento mercantil, seguros, capitalização ou previdência complementar', conferencia: 'DECLARACAO' },
  { codigo: 'VEDACAO_SIMPLES_CISAO_NOS_5_ANOS', inciso: 'X', base: `${CGSN} X; ${LC} art. 3º § 4º IX`, descricao: 'Resultante ou remanescente de cisão ou desmembramento nos 5 anos-calendário anteriores', conferencia: 'DECLARACAO' },
  { codigo: 'VEDACAO_SIMPLES_SOCIEDADE_POR_ACOES', inciso: 'XI', base: `${CGSN} XI; ${LC} art. 3º § 4º X`, descricao: 'Sociedade por ações', conferencia: 'DECLARACAO' },
  { codigo: 'VEDACAO_SIMPLES_FACTORING', inciso: 'XII', base: `${CGSN} XII; ${LC} art. 17 I`, descricao: 'Assessoria creditícia, gestão de crédito, administração de contas, asset management ou factoring, de forma cumulativa e contínua', conferencia: 'DECLARACAO', excecao: PARAGRAFO_2 },
  { codigo: 'VEDACAO_SIMPLES_SOCIO_NO_EXTERIOR', inciso: 'XIII', base: `${CGSN} XIII; ${LC} art. 17 II`, descricao: 'Titular ou sócio domiciliado no exterior', conferencia: 'CADASTRO', redacaoAte2024: 'Sócio domiciliado no exterior' },
  { codigo: 'VEDACAO_SIMPLES_ADMINISTRACAO_PUBLICA_NO_CAPITAL', inciso: 'XIV', base: `${CGSN} XIV; ${LC} art. 17 III`, descricao: 'Entidade da administração pública no capital', conferencia: 'DECLARACAO' },
  { codigo: 'VEDACAO_SIMPLES_DEBITO_EXIGIVEL', inciso: 'XV', base: `${CGSN} XV; ${LC} art. 17 V`, descricao: 'Débito com o INSS ou com as Fazendas Públicas sem exigibilidade suspensa', conferencia: 'DECLARACAO' },
  { codigo: 'VEDACAO_SIMPLES_TRANSPORTE_INTERMUNICIPAL_PASSAGEIROS', inciso: 'XVI', base: `${CGSN} XVI; ${LC} art. 17 VI`, descricao: 'Transporte intermunicipal ou interestadual de passageiros, fora as exceções do inciso', conferencia: 'DECLARACAO', excecao: PARAGRAFO_2 },
  { codigo: 'VEDACAO_SIMPLES_ENERGIA_ELETRICA', inciso: 'XVII', base: `${CGSN} XVII; ${LC} art. 17 VII`, descricao: 'Geração, transmissão, distribuição ou comercialização de energia elétrica', conferencia: 'DECLARACAO', excecao: PARAGRAFO_2 },
  { codigo: 'VEDACAO_SIMPLES_AUTOMOVEIS_MOTOCICLETAS', inciso: 'XVIII', base: `${CGSN} XVIII; ${LC} art. 17 VIII`, descricao: 'Importação ou fabricação de automóveis e motocicletas', conferencia: 'DECLARACAO', excecao: PARAGRAFO_2 },
  { codigo: 'VEDACAO_SIMPLES_IMPORTACAO_COMBUSTIVEIS', inciso: 'XIX', base: `${CGSN} XIX; ${LC} art. 17 IX`, descricao: 'Importação de combustíveis', conferencia: 'DECLARACAO', excecao: PARAGRAFO_2 },
  { codigo: 'VEDACAO_SIMPLES_FUMO_ARMAS_BEBIDAS', inciso: 'XX', base: `${CGSN} XX; ${LC} art. 17 X e § 5º`, descricao: 'Produção ou venda no atacado de cigarros, armas, munições, explosivos, cervejas sem álcool ou bebidas alcoólicas, fora as exceções do inciso', conferencia: 'DECLARACAO', excecao: PARAGRAFO_2 },
  { codigo: 'VEDACAO_SIMPLES_CESSAO_DE_MAO_DE_OBRA', inciso: 'XXI', base: `${CGSN} XXI; ${LC} art. 17 XII`, descricao: 'Cessão ou locação de mão de obra', conferencia: 'DECLARACAO', excecao: `${PARAGRAFO_2}; ${PARAGRAFO_3}` },
  { codigo: 'VEDACAO_SIMPLES_LOTEAMENTO_INCORPORACAO', inciso: 'XXII', base: `${CGSN} XXII; ${LC} art. 17 XIV`, descricao: 'Loteamento e incorporação de imóveis', conferencia: 'DECLARACAO', excecao: PARAGRAFO_2 },
  { codigo: 'VEDACAO_SIMPLES_LOCACAO_IMOVEL_PROPRIO', inciso: 'XXIII', base: `${CGSN} XXIII; ${LC} art. 17 XV`, descricao: 'Locação de imóveis próprios', conferencia: 'CADASTRO', redacaoAte2024: 'Locação de imóveis próprios, exceto quando se referir a prestação de serviços tributados pelo ISS', divergencia2025: DIVERGENCIA, excecao: PARAGRAFO_2 },
  { codigo: 'VEDACAO_SIMPLES_CADASTRO_FISCAL_IRREGULAR', inciso: 'XXIV', base: `${CGSN} XXIV; ${LC} art. 17 XVI e § 4º`, descricao: 'Sem inscrição exigível em cadastro fiscal federal, estadual ou municipal, ou com cadastro irregular', conferencia: 'DECLARACAO' },
  { codigo: 'VEDACAO_SIMPLES_PESSOALIDADE_COM_CONTRATANTE', inciso: 'XXV', base: `${CGSN} XXV; ${LC} art. 3º § 4º XI`, descricao: 'Titulares ou sócios com pessoalidade, subordinação e habitualidade, cumulativas, com o contratante do serviço', conferencia: 'DECLARACAO' },
  { codigo: 'VEDACAO_SIMPLES_SOCIEDADE_EM_CONTA_DE_PARTICIPACAO', inciso: 'XXVI', base: `${CGSN} XXVI; ${LC} art. 3º caput e art. 30 § 3º I`, descricao: 'Sociedade em conta de participação', conferencia: 'DECLARACAO' },
  { codigo: 'VEDACAO_SIMPLES_FILIAL_NO_EXTERIOR', inciso: 'XXVII', base: `${CGSN} XXVII; ${LC} art. 3º § 4º XII`, descricao: 'Filial, sucursal, agência ou representação no exterior', conferencia: 'DECLARACAO', redacaoAte2024: null, divergencia2025: DIVERGENCIA },
] as const satisfies ReadonlyArray<ItemCatalogo<string>>;
export type CodigoVedacaoSimples = (typeof CODIGOS_VEDACAO_SIMPLES)[number]['codigo'];

const L9718 = 'Lei 9.718/1998 art. 14';

export const CODIGOS_OBRIGACAO_REAL = [
  { codigo: 'OBRIGACAO_REAL_RECEITA_ACIMA_DO_TETO', inciso: 'I', base: `${L9718} I`, descricao: 'Receita total do ano anterior acima de R$ 78 milhões, ou proporcional aos meses quando o período for menor', conferencia: 'RECEITA' },
  { codigo: 'OBRIGACAO_REAL_ATIVIDADE_FINANCEIRA', inciso: 'II', base: `${L9718} II`, descricao: 'Banco, crédito, financiamento, corretora ou distribuidora de valores, arrendamento mercantil, cooperativa de crédito, seguros, previdência aberta ou capitalização', conferencia: 'DECLARACAO' },
  { codigo: 'OBRIGACAO_REAL_RENDA_DO_EXTERIOR', inciso: 'III', base: `${L9718} III`, descricao: 'Lucros, rendimentos ou ganhos de capital oriundos do exterior', conferencia: 'DECLARACAO' },
  { codigo: 'OBRIGACAO_REAL_BENEFICIO_FISCAL', inciso: 'IV', base: `${L9718} IV`, descricao: 'Benefício fiscal de isenção ou redução do imposto', conferencia: 'DECLARACAO' },
  { codigo: 'OBRIGACAO_REAL_ESTIMATIVA_MENSAL_PAGA', inciso: 'V', base: `${L9718} V`, descricao: 'Pagamento mensal pelo regime de estimativa no ano-calendário (Lei 9.430/1996 art. 2º)', conferencia: 'DECLARACAO' },
  { codigo: 'OBRIGACAO_REAL_FACTORING', inciso: 'VI', base: `${L9718} VI`, descricao: 'Assessoria creditícia, mercadológica, gestão de crédito, administração de contas ou factoring, de forma cumulativa e contínua', conferencia: 'DECLARACAO' },
  { codigo: 'OBRIGACAO_REAL_SECURITIZACAO', inciso: 'VII', base: `${L9718} VII`, descricao: 'Securitização de crédito', conferencia: 'DECLARACAO' },
] as const satisfies ReadonlyArray<ItemCatalogo<string>>;
export type CodigoObrigacaoReal = (typeof CODIGOS_OBRIGACAO_REAL)[number]['codigo'];

/** Obrigação ao Real sem inciso apontado: a declaração geral do cadastro, ou a falta dela (Lei 9.718 art. 14). */
export const CODIGOS_OBRIGACAO_GERAL = ['OBRIGACAO_REAL_DECLARADA', 'OBRIGACAO_REAL_NAO_DECLARADA'] as const;

/**
 * Toda empresa tem titular ou sócio: cadastro vazio, ou sócio sem resposta sobre outras empresas, é falta de dado. A LC 123
 * art. 3º § 4º não permite presumir que não há vedação.
 */
export const CODIGOS_QUADRO_SOCIETARIO = ['QUADRO_SOCIETARIO_NAO_INFORMADO'] as const;

/** Códigos de receita (§2): o inciso I do art. 15 se desdobra nos efeitos do excesso da LC 123 art. 3º §§ 9º, 9º-A, 10 e 12. */
export const CODIGOS_RECEITA = [
  'LIMITE_EPP_ANO_ANTERIOR',
  'EXCESSO_EPP_ACIMA_20',
  'EXCESSO_EPP_ATE_20',
  'EXCESSO_INICIO_ATIVIDADE',
  'TETO_PRESUMIDO_EXCEDIDO',
  'TETO_PRESUMIDO_NAO_CONFERIDO',
] as const;
export type CodigoMotivoBr = CodigoVedacaoSimples | CodigoObrigacaoReal | (typeof CODIGOS_RECEITA)[number] | (typeof CODIGOS_OBRIGACAO_GERAL)[number] | (typeof CODIGOS_QUADRO_SOCIETARIO)[number];

export type MotivoElegibilidade = EligibilityReason<CodigoMotivoBr>;
export type ElegibilidadeAno = YearEligibility<RegimeSimulado, AlertaSimples, CodigoMotivoBr>;
export type DeclaracaoSimNao = 'SIM' | 'NAO';

/** O que a função pura do PR-1 lê, montada pelo `IElegibilidadeEntradaMontador` (§5.2). */
export interface EntradaElegibilidade {
  ano: number;
  regimeAtual: string | null;
  /** `YYYY-MM`. */
  inicioAtividade: string | null;
  /** Y−1 e Y, soma de todas as unidades (F-MU-11 a; Res. CGSN 140 art. 16 § 2º), por competência `YYYY-MM`. */
  receitaMensalPj: ReadonlyMap<string, bigint>;
  /** Até onde o ano é realizado (rota: o PA; simulação: dezembro). */
  competenciaCorte: string;
  /** `SIMPLES_LIMITE`, `TAX_ASSESSMENT`. */
  linhas: readonly LinhaLegal[];
  socios: ReadonlyArray<{
    id: string;
    nome: string;
    tipoPessoa: 'PF' | 'PJ';
    residenteBrasil: boolean;
    /** `null` = não informado; `[]` = informado que não há. */
    outrasParticipacoes: OutraParticipacao[] | null;
    vigente: boolean;
  }>;
  locacaoImovelProprio: boolean | null;
  /** De `PresumidoTetoService.avaliar`. */
  tetoPresumido: TetoPresumidoResultado;
  /** Só existe no REAL e só escolhe o código do DARF (obrigada × optante): `false` não dispensa `declaracaoObrigacaoReal`. */
  lucroRealObrigatorioDeclarado: boolean | null;
  /** F-MU-8 a, do satélite `BrCompanyFiscalProfile` (PR-1b); `null` = não declarado. */
  declaracaoVedacoes: Partial<Record<CodigoVedacaoSimples, DeclaracaoSimNao>> | null;
  declaracaoObrigacaoReal: Partial<Record<CodigoObrigacaoReal, DeclaracaoSimNao>> | null;
}

/**
 * Pura, sem I/O nem `new Date`. O `state` de cada regime vem de `aggregateEligibility(reasons)` (centro). Regime atual
 * (F-MU-16 a): as vedações/obrigações NÃO deriváveis contam como conferidas para o regime em que a empresa já está no ano;
 * as deriváveis seguem pelo dado. Corpo: PR-1.
 */
export type ElegibilidadeRegimeAno = (e: EntradaElegibilidade) => ElegibilidadeAno;

/** O que os limites do Simples leem; uma `EntradaElegibilidade` completa também serve. */
export type EntradaLimitesDoSimples = Pick<EntradaElegibilidade, 'linhas' | 'receitaMensalPj' | 'inicioAtividade'> & {
  socios: readonly SocioComParticipacoes[];
};

/** Pura. Os alertas de limite que o X14 já emite, com os mesmos códigos e textos, e o booleano do sublimite. Corpo: `domain/limitesDoSimples.ts`. */
export type LimitesDoSimples = (
  e: EntradaLimitesDoSimples,
  competencia: string,
) => { alertas: AlertaSimples[]; sublimiteExcedido: boolean };
