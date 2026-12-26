import { z } from 'zod';
/**
 * Regras da folha como dado — BE-INCR-DP-F2 item 67 (PR-0R; regra de parâmetro do dono, 06/11: "uma mudança em escala
 * ou em leis não pode mudar de fato alguma coisa além de fórmulas pra nós").
 *
 * Leitor puro sobre a fotografia do `LegalParameterService`, com o mesmo contrato de `parametrosFolha`: linha ausente na
 * data ⇒ `ParametroLegalAusenteError` nomeando tabela, chave e data; nunca cai em valor padrão nem na linha de outra
 * vigência. `RegrasFolha` é o único caminho de número de regra para as calculadoras do F2 (§0.1 do BRIEF): nelas não há
 * literal numérico de regra legal.
 */
import { exigirLinhaVigente, linhasEmVigor, ParametroLegalAusenteError, SemLinhaVigenteError, type LinhaLegal } from '../../legalParameters/models/legalParameter';
import { primeiroDia, ultimoDia, type Competencia } from './competencia';
import type { DpLegalTable } from './legalTables';
import { CATEGORIAS_NUCLEO, CHAVES_IDADE_POR_CATEGORIA, vespera, type CategoriaNucleo, type RegrasIdade } from './vinculo';
import type { MesesFerias } from './ferias';
import { DIAS_SEMANA, type DiaSemana } from './escala';

/**
 * BE-INCR-DP-F2 PR-0R item 65 — chaves fechadas da `FOLHA_REGRA` e o valor de cada uma. `int` = número inteiro (bp,
 * minutos, segundos, dias, anos ou meses, conforme o nome); `texto` = uma das formas que o código conhece. O código guarda
 * a forma da regra; o número e a escolha da forma chegam por linha com vigência (§0.1 do BRIEF). BE-INCR-PAIS-NA-BORDA-F3 item 5: veio do `legalParameters/models/formatoLinha.ts` (o schema mora com quem o lê; a borda o registra).
 */
export const FOLHA_REGRA_CHAVES_INT = {
  HE_ADICIONAL_BP: { min: 0, max: 100_000 },
  HE_REPOUSO_ADICIONAL_BP: { min: 0, max: 100_000 },
  NOTURNO_ADICIONAL_BP: { min: 0, max: 100_000 },
  NOTURNO_HORA_SEGUNDOS: { min: 1, max: 3600 },
  NOTURNO_INICIO_MIN: { min: 0, max: 1439 },
  NOTURNO_FIM_MIN: { min: 0, max: 1439 },
  AFASTAMENTO_DIAS_EMPRESA: { min: 0, max: 366 },
  MENSALISTA_BASE_DIAS: { min: 1, max: 31 },
  JORNADA_LIMITE_SEMANAL_MIN: { min: 1, max: 10_080 },
  REPOUSO_DIAS_MIN: { min: 0, max: 7 },
  SALARIO_FAMILIA_IDADE_MAX: { min: 0, max: 120 },
  EMPREGADO_IDADE_MIN: { min: 0, max: 120 },
  APRENDIZ_IDADE_MIN: { min: 0, max: 120 },
  APRENDIZ_IDADE_MAX: { min: 0, max: 120 },
  APRENDIZ_PRAZO_MAX_MESES: { min: 1, max: 1200 },
  FERIAS_AQUISITIVO_MESES: { min: 1, max: 120 },
  FERIAS_CONCESSIVO_MESES: { min: 1, max: 120 },
  // BE-INCR-DP-PATERNIDADE item 1: lidas só por `regrasPaternidade`, nunca por `regrasFolha` (item 5).
  PATERNIDADE_DIAS: { min: 1, max: 366 },
  PATERNIDADE_ACRESCIMO_DEFICIENCIA_DIAS: { min: 1, max: 366 },
  PATERNIDADE_EMPRESA_CIDADA_DIAS: { min: 1, max: 366 },
  PATERNIDADE_ESTABILIDADE_MESES: { min: 1, max: 120 },
} as const;
export const FOLHA_REGRA_CHAVES_TEXTO = {
  SEMANA_DSR_INICIO: DIAS_SEMANA,
  // Item 3: as duas formas do divisor do salário-hora que existem em código.
  SALARIO_HORA_DIVISOR: ['SEMANA_SEIS_DIAS', 'DIAS_DE_TRABALHO_DA_ESCALA'],
  // F-DPF-3 (revisto 06/11): truncar em cada faixa, como o MOS do S-5001 item 2.13, ou a soma exata arredondada no total.
  ARREDONDAMENTO_INSS: ['TRUNCAR_POR_FAIXA', 'MEIO_PARA_CIMA_NO_TOTAL'],
  // Demais pontos declarados de arredondamento.
  ARREDONDAMENTO: ['MEIO_PARA_CIMA_CENTAVO', 'TRUNCA_CENTAVO'],
} as const;
export type FolhaRegraChaveInt = keyof typeof FOLHA_REGRA_CHAVES_INT;
export type FolhaRegraChaveTexto = keyof typeof FOLHA_REGRA_CHAVES_TEXTO;

/** Item 66 — o que a categoria do núcleo recolhe (INSS de empregado, de contribuinte individual ou nenhum; qual FGTS). */
export const DpCategoriaEncargoJson = z
  .object({
    inss: z.enum(['EMPREGADO', 'CONTRIBUINTE_INDIVIDUAL', 'NENHUM']),
    fgtsChave: z.enum(['FGTS_BP', 'FGTS_APRENDIZ_BP']).nullable(),
    irrf: z.boolean(),
  })
  .strict();

/** As tabelas que o leitor consome — o que o serviço pede à `fotografia`. */
export const TABELAS_REGRAS_FOLHA = ['FOLHA_REGRA', 'DP_CATEGORIA_ENCARGO'] as const satisfies readonly DpLegalTable[];

export interface EncargoCategoria {
  inss: 'EMPREGADO' | 'CONTRIBUINTE_INDIVIDUAL' | 'NENHUM';
  fgtsChave: 'FGTS_BP' | 'FGTS_APRENDIZ_BP' | null;
  irrf: boolean;
}

/** Valor de uma regra com a linha de onde veio (a prova do cálculo cita `LP:<id>`; as mensagens citam a `fonte`). */
export interface ValorRegra<T> {
  valor: T;
  linhaId: string;
  fonte: string;
}

/** §3.1 do BRIEF (item 67), com as duas chaves de arredondamento do item 65. */
export interface RegrasFolha {
  heAdicionalBp: ValorRegra<number>;
  heRepousoAdicionalBp: ValorRegra<number>;
  noturno: { adicionalBp: ValorRegra<number>; horaSegundos: ValorRegra<number>; inicioMin: ValorRegra<number>; fimMin: ValorRegra<number> };
  afastamentoDiasEmpresa: ValorRegra<number>;
  mensalistaBaseDias: ValorRegra<number>;
  semanaDsrInicio: ValorRegra<DiaSemana>;
  jornadaLimiteSemanalMin: ValorRegra<number>;
  repousoDiasMin: ValorRegra<number>;
  salarioHoraDivisor: ValorRegra<(typeof FOLHA_REGRA_CHAVES_TEXTO)['SALARIO_HORA_DIVISOR'][number]>;
  arredondamentoInss: ValorRegra<(typeof FOLHA_REGRA_CHAVES_TEXTO)['ARREDONDAMENTO_INSS'][number]>;
  arredondamento: ValorRegra<(typeof FOLHA_REGRA_CHAVES_TEXTO)['ARREDONDAMENTO'][number]>;
  salarioFamiliaIdadeMax: ValorRegra<number>;
  encargoPorCategoria: Record<CategoriaNucleo, ValorRegra<EncargoCategoria>>;
}

/** Uma regra inteira de `FOLHA_REGRA` vigente na `data` (discriminador = categoria, quando a regra varia por ela). */
export function regraInt(fotografia: readonly LinhaLegal[], chave: FolhaRegraChaveInt, data: string, categoria: string | null = null): ValorRegra<number> {
  const l = exigirLinhaVigente(fotografia, 'FOLHA_REGRA', chave, data, categoria);
  if (l.valorInt === null) throw new ParametroLegalAusenteError('FOLHA_REGRA', data, chave);
  return { valor: l.valorInt, linhaId: l.id, fonte: l.fonte };
}

/** Uma regra de texto de `FOLHA_REGRA` vigente na `data`; valor fora das formas que o código conhece ⇒ ausente. */
export function regraTexto<K extends FolhaRegraChaveTexto>(
  fotografia: readonly LinhaLegal[],
  chave: K,
  data: string,
): ValorRegra<(typeof FOLHA_REGRA_CHAVES_TEXTO)[K][number]> {
  const l = exigirLinhaVigente(fotografia, 'FOLHA_REGRA', chave, data);
  const opcoes: readonly string[] = FOLHA_REGRA_CHAVES_TEXTO[chave];
  if (l.valorTexto === null || !opcoes.includes(l.valorTexto)) throw new ParametroLegalAusenteError('FOLHA_REGRA', data, chave);
  return { valor: l.valorTexto as (typeof FOLHA_REGRA_CHAVES_TEXTO)[K][number], linhaId: l.id, fonte: l.fonte };
}

/** Item 66 — o que a categoria recolhe na `data`; sem linha ⇒ `PARAMETRO_LEGAL_AUSENTE`. */
export function encargoDaCategoria(fotografia: readonly LinhaLegal[], categoria: string, data: string): ValorRegra<EncargoCategoria> {
  const l = exigirLinhaVigente(fotografia, 'DP_CATEGORIA_ENCARGO', categoria, data);
  const v = DpCategoriaEncargoJson.safeParse(JSON.parse(l.valorJson ?? 'null'));
  if (!v.success) throw new ParametroLegalAusenteError('DP_CATEGORIA_ENCARGO', data, categoria);
  return { valor: v.data, linhaId: l.id, fonte: l.fonte };
}

/** Item 67 — todas as regras da folha vigentes na `data`. */
export function regrasFolha(fotografia: readonly LinhaLegal[], data: string): RegrasFolha {
  const i = (c: FolhaRegraChaveInt) => regraInt(fotografia, c, data);
  const encargoPorCategoria = Object.fromEntries(CATEGORIAS_NUCLEO.map((c) => [c, encargoDaCategoria(fotografia, c, data)])) as Record<
    CategoriaNucleo,
    ValorRegra<EncargoCategoria>
  >;
  return {
    heAdicionalBp: i('HE_ADICIONAL_BP'),
    heRepousoAdicionalBp: i('HE_REPOUSO_ADICIONAL_BP'),
    noturno: { adicionalBp: i('NOTURNO_ADICIONAL_BP'), horaSegundos: i('NOTURNO_HORA_SEGUNDOS'), inicioMin: i('NOTURNO_INICIO_MIN'), fimMin: i('NOTURNO_FIM_MIN') },
    afastamentoDiasEmpresa: i('AFASTAMENTO_DIAS_EMPRESA'),
    mensalistaBaseDias: i('MENSALISTA_BASE_DIAS'),
    semanaDsrInicio: regraTexto(fotografia, 'SEMANA_DSR_INICIO', data),
    jornadaLimiteSemanalMin: i('JORNADA_LIMITE_SEMANAL_MIN'),
    repousoDiasMin: i('REPOUSO_DIAS_MIN'),
    salarioHoraDivisor: regraTexto(fotografia, 'SALARIO_HORA_DIVISOR', data),
    arredondamentoInss: regraTexto(fotografia, 'ARREDONDAMENTO_INSS', data),
    arredondamento: regraTexto(fotografia, 'ARREDONDAMENTO', data),
    salarioFamiliaIdadeMax: i('SALARIO_FAMILIA_IDADE_MAX'),
    encargoPorCategoria,
  };
}

/** Um trecho do mês com o mesmo limite semanal e o mesmo repouso mínimo (datas inclusivas). */
export interface TrechoJornada {
  inicio: string;
  fim: string;
  limiteSemanalMin: ValorRegra<number>;
  repousoDiasMin: ValorRegra<number>;
}

/**
 * Dono, 24/12/2026 (DSR de 12/2026 fatiado em 16/12) — o mês cortado em cada `vigenteDesde` que cai dentro dele, das
 * linhas `JORNADA_LIMITE_SEMANAL_MIN` e `REPOUSO_DIAS_MIN`. Cada trecho lê a regra vigente no seu último dia; trechos
 * vizinhos com os mesmos números se juntam (linha republicada com o mesmo valor não corta o mês).
 */
export function trechosJornada(fotografia: readonly LinhaLegal[], competencia: Competencia): TrechoJornada[] {
  const de = primeiroDia(competencia);
  const ate = ultimoDia(competencia);
  const cortes = linhasEmVigor(fotografia)
    .filter((l) => l.tabela === 'FOLHA_REGRA' && (l.chave === 'JORNADA_LIMITE_SEMANAL_MIN' || l.chave === 'REPOUSO_DIAS_MIN') && l.vigenteDesde > de && l.vigenteDesde <= ate)
    .map((l) => l.vigenteDesde);
  const inicios = [...new Set([de, ...cortes])].sort();
  const out: TrechoJornada[] = [];
  inicios.forEach((inicio, i) => {
    const fim = i + 1 < inicios.length ? vespera(inicios[i + 1]) : ate;
    const t: TrechoJornada = { inicio, fim, limiteSemanalMin: regraInt(fotografia, 'JORNADA_LIMITE_SEMANAL_MIN', fim), repousoDiasMin: regraInt(fotografia, 'REPOUSO_DIAS_MIN', fim) };
    const ant = out[out.length - 1];
    if (ant && ant.limiteSemanalMin.valor === t.limiteSemanalMin.valor && ant.repousoDiasMin.valor === t.repousoDiasMin.valor) out[out.length - 1] = { ...t, inicio: ant.inicio };
    else out.push(t);
  });
  return out;
}

/**
 * Item 73 — a mensagem leva o número e o artigo da linha, não do código: o `{n}` vira o valor e `({fonte})` a fonte.
 * Trocar a linha troca o número e o artigo na mensagem.
 */
export function mensagemComRegra(modelo: string, r: ValorRegra<number>): string {
  return modelo.replace('{n}', String(r.valor)).replace('{fonte}', r.fonte);
}

/** Item 72 — as regras de idade e prazo que a categoria usa, na `data` (admissão). 901 e 723 não leem linha nenhuma. */
export function regrasIdadeDaCategoria(fotografia: readonly LinhaLegal[], categoria: CategoriaNucleo, data: string): RegrasIdade {
  const campo = {
    EMPREGADO_IDADE_MIN: 'empregadoIdadeMin',
    APRENDIZ_IDADE_MIN: 'aprendizIdadeMin',
    APRENDIZ_IDADE_MAX: 'aprendizIdadeMax',
    APRENDIZ_PRAZO_MAX_MESES: 'aprendizPrazoMaxMeses',
  } as const satisfies Partial<Record<FolhaRegraChaveInt, keyof RegrasIdade>>;
  const out: RegrasIdade = {};
  for (const chave of CHAVES_IDADE_POR_CATEGORIA[categoria]) out[campo[chave]] = regraInt(fotografia, chave, data);
  return out;
}

/** Item 72 — meses de aquisitivo e de concessivo das férias na `data` (admissão). */
export function mesesFerias(fotografia: readonly LinhaLegal[], data: string): MesesFerias {
  return { aquisitivo: regraInt(fotografia, 'FERIAS_AQUISITIVO_MESES', data).valor, concessivo: regraInt(fotografia, 'FERIAS_CONCESSIVO_MESES', data).valor };
}

/** Números da licença-paternidade da Lei 15.371/2026 (BE-INCR-DP-PATERNIDADE §3.1). */
export interface RegrasPaternidade {
  dias: ValorRegra<number>;
  /** Dias a mais se a criança ou o adolescente tem deficiência (art. 12), já em dias: o arredondamento é dado, não código. */
  acrescimoDeficienciaDias: ValorRegra<number>;
  empresaCidadaDias: ValorRegra<number>;
  estabilidadeMeses: ValorRegra<number>;
}

/**
 * BE-INCR-DP-PATERNIDADE item 4 — regras vigentes na data do FATO (nascimento, adoção ou guarda), não na do gozo
 * (F-PAT-1). Antes de 2027 e depois de 2028 não há linha ⇒ `ParametroLegalAusenteError` (F-PAT-3). Fica fora de
 * `regrasFolha` (item 5): lá, toda folha de 2026 falharia por parâmetro ausente.
 */
export function regrasPaternidade(fotografia: readonly LinhaLegal[], dataFato: string): RegrasPaternidade {
  const i = (c: FolhaRegraChaveInt) => regraInt(fotografia, c, dataFato);
  return {
    dias: i('PATERNIDADE_DIAS'),
    acrescimoDeficienciaDias: i('PATERNIDADE_ACRESCIMO_DEFICIENCIA_DIAS'),
    empresaCidadaDias: i('PATERNIDADE_EMPRESA_CIDADA_DIAS'),
    estabilidadeMeses: i('PATERNIDADE_ESTABILIDADE_MESES'),
  };
}

/** BE-INCR-DP-F2 item 27 — a tabela, a chave e a data que faltaram, se o erro é de linha legal ausente; senão `null`. */
export function linhaLegalAusente(e: unknown): { tabela: string; chave: string | null; data: string } | null {
  return e instanceof SemLinhaVigenteError ? { tabela: e.tabela, chave: e.chave, data: e.data } : null;
}
