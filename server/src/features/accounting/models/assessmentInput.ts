import type { LinhaLegal } from '../../legalParameters/public/legalParameter.types';

/**
 * Entrada etiquetada de uma apuração (centro; BE-INCR-EFICIENCIA-FISCAL-EMENDA-MONTADOR-UNICO §5.1, item 1 do PR-0).
 *
 * Conceito universal, nomeado em inglês (ADR-PAIS-NA-BORDA R1, F-PBA-1 a): o que entra num cálculo de tributo é FATO (lido do
 * razão, do cadastro ou da apuração confirmada), PREMISSA (valor que não existe no regime e foi suposto, com o motivo) ou NÃO
 * CONFERIDO. Os códigos de premissa e de componente são do país (BR: `paises/br/`); o centro só carrega `string`.
 * Este arquivo não importa `paises/` (regra `P1-center-not-country`).
 */
export const PROVENANCES = ['FACT', 'ASSUMPTION', 'UNVERIFIED'] as const;
export type Provenance = (typeof PROVENANCES)[number];

/** O que não é fato numa entrada montada: declarado, nunca escondido (F-MU-2 a). */
export interface Assumption {
  /** Código do país. BR: `PARTE_A_NAO_ESCRITURADA`, `DEDUCOES_NAO_INFORMADAS`, `CPP_SEM_RAT_FAP_TERCEIROS`… */
  code: string;
  /** Componente do país. BR: chave de `Componentes` (`irpj`, `csll`, `pis`, `cofins`, `cbs`, `ibs`, `cpp`, `iss`, `das`). */
  component: string;
  /** Período do componente: `T01`, `M03`, `2026-03`… */
  period: string;
  /** `null` = o valor não entrou no cálculo. */
  assumedValueCents: bigint | null;
  /** Texto com a base legal ou a falta de dado. */
  reason: string;
}

/**
 * Um valor com a sua procedência. Na tipagem, `ASSUMPTION` exige a premissa e os outros dois não a carregam; para valor que
 * chega sem tipo (JSON, `unknown`), `requireAssumption` faz a mesma cobrança em tempo de execução.
 */
export type LabeledValue<T> =
  | { value: T; provenance: 'FACT' | 'UNVERIFIED'; assumption?: undefined }
  | { value: T; provenance: 'ASSUMPTION'; assumption: Assumption };

/** Lança se o valor não for uma premissa com a `Assumption` preenchida (código, componente, período e motivo não vazios). */
export function requireAssumption<T>(
  v: LabeledValue<T>,
): asserts v is Extract<LabeledValue<T>, { provenance: 'ASSUMPTION' }> {
  const a = (v as { assumption?: Partial<Assumption> }).assumption;
  if (v.provenance !== 'ASSUMPTION') {
    throw new Error(`requireAssumption: procedência ${String(v.provenance)} não é ASSUMPTION`);
  }
  const vazio = (s: unknown) => typeof s !== 'string' || s.trim() === '';
  if (!a || vazio(a.code) || vazio(a.component) || vazio(a.period) || vazio(a.reason)) {
    throw new Error('requireAssumption: valor ASSUMPTION sem a premissa preenchida (code, component, period e reason)');
  }
  if (a.assumedValueCents !== null && typeof a.assumedValueCents !== 'bigint') {
    throw new Error('requireAssumption: assumedValueCents tem de ser bigint ou null');
  }
}

/** O que cada montador devolve: a entrada pronta para a função pura e o que nela não é fato (§5.1). */
export interface AssembledInput<TInput, TAlert = never> {
  /** BR: `ApuracaoInput`, `EntradaPresumido`, `EntradaReal`, `EntradaPisCofins`, `ApuracaoIbsCbsInput`. */
  input: TInput;
  assumptions: Assumption[];
  /** BR: `AlertaSimples` no montador do Simples; `[]` nos demais. */
  alerts: TAlert[];
  /** BR Simples: a `impressao` de hoje, byte a byte; nos demais, JSON canônico das leituras. */
  imprint: string;
  legalLines: LinhaLegal[];
}

/**
 * `ASSESSMENT`: a rota de apuração (o regime é o do perfil; os gates de hoje valem). `HYPOTHESIS`: a simulação (o regime é
 * suposto; os gates do regime são pulados e o que falta vira premissa — tabela do §5.4 do BRIEF).
 */
export const ASSEMBLY_MODES = ['ASSESSMENT', 'HYPOTHESIS'] as const;
export type AssemblyMode = (typeof ASSEMBLY_MODES)[number];
