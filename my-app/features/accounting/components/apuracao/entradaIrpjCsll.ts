import type { TaxAssessmentPreviewInput } from '@/types/contracts/accounting/TaxAssessmentDto.gen';
import type { RetencaoSugerida } from '../../../../lib/services/taxAssessments.service';
import { parseBrl } from '../../lib/parseBrl';
import { VALOR_BR, centsParaTexto } from '../../lib/simplesForms';

/**
 * Entrada da apuração de IRPJ/CSLL (FE-INCR-TAX-ASSESSMENT item 5, F-6 a; AGENDA-FISCAL 5.2): o texto da tela ⇄ o corpo da
 * prévia. É a mesma entrada na aba "Apuração" e no "Informar dados" do calendário, que a guarda por família (IRPJ + CSLL).
 * Só a forma é conferida aqui, espelho do `TaxAssessmentPreviewSchema`; a regra fiscal é do servidor.
 */
export type PeriodoApuracao = TaxAssessmentPreviewInput['periodo'];
export type EntradaIrpjCsll = Pick<TaxAssessmentPreviewInput, 'deducoes' | 'modoMensal' | 'estimativasPagas'>;
type Deducao = NonNullable<EntradaIrpjCsll['deducoes']>[number];
type Estimativa = NonNullable<EntradaIrpjCsll['estimativasPagas']>[number];
export type TributoLucro = Deducao['tributo'];
export type TipoDeducao = Deducao['tipo'];
export type Retentor = NonNullable<Deducao['retentor']>;
export type ModoMensal = NonNullable<EntradaIrpjCsll['modoMensal']>;

export const TRIBUTOS_LUCRO: readonly TributoLucro[] = ['IRPJ', 'CSLL'];
export const MESES_ESTIMATIVA: readonly Estimativa['periodo'][] = ['A01', 'A02', 'A03', 'A04', 'A05', 'A06', 'A07', 'A08', 'A09', 'A10', 'A11', 'A12'];
const TRIMESTRES: readonly PeriodoApuracao[] = ['T01', 'T02', 'T03', 'T04'];
const MAX_DEDUCOES = 50;

/** Os períodos do ano na ordem da apuração: o ajuste anual (`A00`) fecha o ano. Sem forma no perfil, é trimestral (ADR D1). */
export function periodosDaForma(forma: 'TRIMESTRAL' | 'ANUAL' | null): readonly PeriodoApuracao[] {
  return forma === 'ANUAL' ? [...MESES_ESTIMATIVA, 'A00'] : TRIMESTRES;
}

export const ehMensal = (periodo: string): boolean => (MESES_ESTIMATIVA as readonly string[]).includes(periodo);

export interface DeducaoForm {
  tipo: TipoDeducao;
  tributo: TributoLucro;
  valor: string;
  documento: string;
  retentor: Retentor | '';
}
type ChaveEstimativa = `${Estimativa['periodo']}-${TributoLucro}`;
export interface EntradaForm {
  modoMensal: ModoMensal | '';
  deducoes: DeducaoForm[];
  /** Só no `A00`. Em branco = vale o confirmado do mês; zero = o mês não foi pago (F-TB-2 b). */
  estimativas: Partial<Record<ChaveEstimativa, string>>;
}

/** O tipo decide o tributo: IRRF é do IRPJ, CSLL retida é da CSLL; só "outra" deixa escolher. */
export function comTipo(d: DeducaoForm, tipo: TipoDeducao): DeducaoForm {
  if (tipo === 'OUTRA') return { ...d, tipo, retentor: '' };
  return { ...d, tipo, tributo: tipo === 'IRRF' ? 'IRPJ' : 'CSLL' };
}

export const deducaoVazia = (): DeducaoForm => ({ tipo: 'IRRF', tributo: 'IRPJ', valor: '', documento: '', retentor: '' });

/** A retenção gravada nos recebimentos vira uma linha a conferir; quem reteve não vem gravado e a pessoa escolhe. */
export const deducaoDaSugestao = (s: RetencaoSugerida): DeducaoForm => ({
  tipo: s.tipo, tributo: s.tributo, valor: centsParaTexto(Number(s.valorCents)), documento: '', retentor: '',
});

export function formDaEntrada(e: EntradaIrpjCsll | null | undefined): EntradaForm {
  return {
    modoMensal: e?.modoMensal ?? '',
    deducoes: (e?.deducoes ?? []).map((d) => ({
      tipo: d.tipo, tributo: d.tributo, valor: centsParaTexto(Number(d.valorCents)), documento: d.documento ?? '', retentor: d.retentor ?? '',
    })),
    estimativas: Object.fromEntries((e?.estimativasPagas ?? []).map((p) => [`${p.periodo}-${p.tributo}`, centsParaTexto(Number(p.valorCents))])),
  };
}

export type ErroEntrada = 'modoObrigatorio' | 'deducoesDemais' | 'valorInvalido' | 'documentoObrigatorio' | 'retentorObrigatorio' | 'estimativaInvalida';
/** `campo` é o id do campo a marcar: `modo`, `deducao-0-valor`, `estimativa-A03-CSLL`. */
export interface FalhaEntrada { ok: false; erro: ErroEntrada; campo: string }

/** Centavos como o contrato pede (dígitos). `parseBrl('abc')` devolve 0 em silêncio — o formato é checado antes. */
function centavos(texto: string): string | null {
  const v = texto.trim();
  if (!VALOR_BR.test(v)) return null;
  const cents = parseBrl(v);
  return Number.isSafeInteger(cents) ? String(cents) : null;
}

export function toEntrada(form: EntradaForm, periodo: PeriodoApuracao): { ok: true; entrada: EntradaIrpjCsll } | FalhaEntrada {
  const falha = (erro: ErroEntrada, campo: string): FalhaEntrada => ({ ok: false, erro, campo });
  const mensal = ehMensal(periodo);
  if (mensal && !form.modoMensal) return falha('modoObrigatorio', 'modo');
  if (form.deducoes.length > MAX_DEDUCOES) return falha('deducoesDemais', 'deducoes');

  const deducoes: Deducao[] = [];
  for (let i = 0; i < form.deducoes.length; i += 1) {
    const d = form.deducoes[i];
    const valorCents = centavos(d.valor);
    if (valorCents === null || valorCents === '0') return falha('valorInvalido', `deducao-${i}-valor`);
    const documento = d.documento.trim();
    if (d.tipo === 'OUTRA' && !documento) return falha('documentoObrigatorio', `deducao-${i}-documento`);
    if (d.tipo === 'CSLL_RETIDA' && !d.retentor) return falha('retentorObrigatorio', `deducao-${i}-retentor`);
    deducoes.push({ tributo: d.tributo, tipo: d.tipo, valorCents, ...(documento ? { documento } : {}), ...(d.retentor ? { retentor: d.retentor } : {}) });
  }

  const estimativasPagas: Estimativa[] = [];
  if (periodo === 'A00') {
    for (const mes of MESES_ESTIMATIVA) {
      for (const tributo of TRIBUTOS_LUCRO) {
        const texto = form.estimativas[`${mes}-${tributo}`]?.trim();
        if (!texto) continue;
        const valorCents = centavos(texto);
        if (valorCents === null) return falha('estimativaInvalida', `estimativa-${mes}-${tributo}`);
        estimativasPagas.push({ periodo: mes, tributo, valorCents });
      }
    }
  }
  return {
    ok: true,
    entrada: {
      deducoes,
      ...(mensal && form.modoMensal ? { modoMensal: form.modoMensal } : {}),
      ...(estimativasPagas.length > 0 ? { estimativasPagas } : {}),
    },
  };
}
