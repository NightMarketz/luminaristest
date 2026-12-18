/**
 * SaleReturnGuard — #1680 (laudo r1, achados A1, A2 e P2): o que ainda barra a devolução de uma venda PAGA.
 *
 * O dono liberou a devolução da venda paga (17/12/2026; BRIEF E1 §B8), com o valor como crédito do cliente em 1.1.2.
 * Três casos seguem barrados, com mensagem clara, porque a regra deles ainda não está escrita:
 *  1. Venda com pacote vendido (A1): a devolução do pacote é do dono (F-E1D-3/4/5). Sem a guarda, o cliente fica com
 *     o pacote e com o crédito.
 *  2. Consumo pago com saldo de pacote (P2): o crédito em 1.1.2 não tem caixa por trás e o saldo não volta.
 *  3. Recebimento ainda não liquidado (A2): no Simples pelo caixa, cartão D+N devolvido antes do crédito da adquirente.
 *     O BRIEF do caixa (item 14, F-CX-4) não diz onde deduzir; é escolha fiscal, levada ao dono.
 *
 * Só lê (repositório da DynamicTable, recebimentos, razão); roda no service de cancelamento ANTES da escrita, nunca
 * dentro de `DynamicTableService`, `RuleContext` ou `RulePlugin` (§2.1).
 */

import { getFactory } from '../../../../lib/factory';
import { ValidationError } from '../../../../lib/errors';
import type { UserContext } from '../../../../lib/authUtils';
import { scopeToday } from '../../models/dates';
import { resolveAccountingScopeInternal } from '../../models/resolveAccountingScopeInternal';
import { MEIO_PACOTE } from '../ReceitaFiscalRecebimentoService';
import { ledgerDays } from './ReceitaFiscalRecebimentoBridge';
import { loadSalePackageInfo } from './saleItems';

export const MSG_DEVOLUCAO_PACOTE =
  'Venda paga com pacote não pode ser devolvida ainda: a devolução de pacote aguarda decisão do dono.';
export const MSG_DEVOLUCAO_SALDO_PACOTE =
  'Venda paga com saldo de pacote não pode ser devolvida ainda: a volta do saldo aguarda decisão do dono.';
export const MSG_DEVOLUCAO_NAO_RECEBIDA =
  'Venda paga ainda não recebida (cartão a liquidar) não pode ser devolvida ainda: a dedução no regime de caixa aguarda decisão do dono.';

/** Lança `ValidationError` se a venda PAGA não pode ser devolvida. Venda não paga passa direto (regra de antes). */
export async function assertPaidSaleReturnable(user: UserContext, saleId: string, data: Record<string, unknown>): Promise<void> {
  if (data.paymentStatus !== 'Paid') return;
  const meio = typeof data.paymentMethod === 'string' ? data.paymentMethod : '';
  if (meio === MEIO_PACOTE) throw new ValidationError(MSG_DEVOLUCAO_SALDO_PACOTE);

  const itens = await loadSalePackageInfo(user.userId, saleId);
  if (itens.kind === 'Package' || itens.packageIds.length > 0) throw new ValidationError(MSG_DEVOLUCAO_PACOTE);

  const unitId = typeof data.unitId === 'string' ? data.unitId : '';
  if (!unitId) return; // sem unidade não há recebimento nem razão a proteger (a ponte de estorno também pula)
  const scope = resolveAccountingScopeInternal(user, unitId);
  const hoje = scopeToday(scope);
  const diaPagamento = (await ledgerDays().entryDay(scope, 'sale.settled', saleId)) ?? hoje;
  const pendente = await getFactory().getReceitaFiscalRecebimentoService().pendenteEm(scope, saleId, meio, diaPagamento, hoje);
  if (pendente) throw new ValidationError(MSG_DEVOLUCAO_NAO_RECEBIDA);
}
