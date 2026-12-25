import { useState } from 'react';
import { useLatestRequest } from '../../../lib/hooks/useLatestRequest';
import { taxAssessmentsService, type TaxAssessmentPreview } from '../../../lib/services/taxAssessments.service';
import type { EntradaIrpjCsll, PeriodoApuracao } from '../components/apuracao/entradaIrpjCsll';
import { resolveErrorWithCode } from '../lib/resolveError';
import { useAccountingT } from '../lib/useAccountingT';

const ERROS: Record<string, string> = {
  TAX_ASSESSMENT_CAS: 'O valor a pagar mudou desde a prévia. Calcule de novo e confira.',
  TAX_ASSESSMENT_STALE: 'O perfil fiscal ou outra apuração do ano mudou. Calcule de novo e confira.',
  TAX_ASSESSMENT_ORDER: 'O período anterior ainda não foi confirmado. Confirme na ordem do ano.',
  TAX_ASSESSMENT_ALREADY_CONFIRMED: 'Este período já foi confirmado. Calcule de novo para conferir antes de substituir.',
  TAX_ASSESSMENT_SUPERSEDES: 'A apuração confirmada deste período mudou. Calcule de novo e confira.',
  TAX_ASSESSMENT_REGIME: 'O regime do perfil fiscal é diferente do usado nas apurações já confirmadas do ano.',
  PRESUMIDO_TETO_EXCEDIDO: 'A receita do ano anterior passou do teto do Lucro Presumido. Neste ano a empresa precisa apurar pelo Lucro Real.',
};

interface Pedido {
  unitId: string;
  ano: number;
  periodo: PeriodoApuracao;
  /** `null` = o formulário ainda não dá uma entrada válida. */
  entrada: EntradaIrpjCsll | null;
  /** As confirmadas que esta apuração substituiria, em ordem fixa. */
  supersedesIds: readonly string[];
  onConfirmada: () => void;
  onFalhaAoConfirmar: () => void;
}

/**
 * Prévia e confirmação de IRPJ/CSLL (FE-INCR-TAX-ASSESSMENT itens 5 e 6). A prévia vale para o que foi informado E para as
 * confirmadas que ela substituiria: mudou um dos dois, `previa` volta a `null` e não há o que confirmar até calcular de novo.
 */
export function useApuracaoIrpjCsll({ unitId, ano, periodo, entrada, supersedesIds, onConfirmada, onFalhaAoConfirmar }: Pedido) {
  const { tRef } = useAccountingT();
  const [calculada, setCalculada] = useState<{ chave: string; view: TaxAssessmentPreview } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [busy, setBusy] = useState<'previa' | 'confirmar' | null>(null);
  const begin = useLatestRequest();

  const chave = entrada ? JSON.stringify([entrada, supersedesIds]) : null;
  const previa = calculada !== null && calculada.chave === chave ? calculada.view : null;

  function mensagem(e: unknown, padrao: string): string {
    const { message, code } = resolveErrorWithCode(e, padrao);
    return code && ERROS[code] ? tRef.current(`taxAssessment.erro.${code}`, ERROS[code]) : message;
  }

  async function calcular() {
    if (!entrada || chave === null) return;
    const isCurrent = begin();
    setBusy('previa');
    setErro(null);
    setCalculada(null);
    try {
      const view = await taxAssessmentsService.preview({ unitId, anoCalendario: ano, periodo, ...entrada });
      if (isCurrent()) setCalculada({ chave, view });
    } catch (e: unknown) {
      if (isCurrent()) setErro(mensagem(e, tRef.current('taxAssessment.erro.previa', 'Não foi possível calcular a prévia.')));
    } finally {
      if (isCurrent()) setBusy(null);
    }
  }

  async function confirmar() {
    if (!entrada || !previa) return;
    const isCurrent = begin();
    setBusy('confirmar');
    setErro(null);
    try {
      await taxAssessmentsService.confirm({
        unitId, anoCalendario: ano, periodo, ...entrada,
        expectedAPagarCents: { IRPJ: previa.irpj.aPagarCents, CSLL: previa.csll.aPagarCents },
        ...(supersedesIds.length > 0 ? { supersedesIds: [...supersedesIds] } : {}),
      });
      if (isCurrent()) onConfirmada();
    } catch (e: unknown) {
      if (!isCurrent()) return;
      setCalculada(null);
      setErro(mensagem(e, tRef.current('taxAssessment.erro.confirmar', 'Não foi possível confirmar. Confira na lista se a apuração foi gravada antes de tentar de novo.')));
      setBusy(null);
      onFalhaAoConfirmar();
    }
  }

  return { previa, erro, busy, calcular, confirmar, limparErro: () => setErro(null) };
}
