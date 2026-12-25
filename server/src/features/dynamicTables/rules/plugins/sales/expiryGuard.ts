/**
 * CP-11 (BE-INCR-CADASTRO-PRODUTO, F-CP-2): produto com a validade vencida na unidade não entra em venda.
 *
 * Vencido = dia ESCRITO em `productUnits.nextExpiryDate` menor que hoje no fuso da unidade. O motor grava instante UTC, então
 * o dia se lê do texto, nunca por `new Date` no fuso do processo. No dia da validade ainda vende. Unidade sem fuso usa o
 * padrão da borda (`ctx.defaultTimeZone`): em produção o processo roda em UTC e recusaria a partir das 21h do último dia.
 * Sem data, sem linha de estoque ou venda sem unidade: nada a recusar.
 */
import type { RuleContext } from '../../RuleTypes';
import { ValidationError } from '../../../../../lib/errors';
import { isValidDateOnly } from '../../../../../lib/dateOnly';
import { localDay } from '../../../../scheduling/public/agenda';
import { unitTimeZone } from '../../shared/schedulingRows';
import { readProductUnit } from './productUnits';

export async function assertProductNotExpired(ctx: RuleContext, productId: unknown, saleUnitId: unknown): Promise<void> {
  if (!productId || !saleUnitId) return;
  const { entry } = await readProductUnit(ctx, String(productId), String(saleUnitId));
  const day = String((entry?.data as Record<string, unknown> | undefined)?.nextExpiryDate ?? '').slice(0, 10);
  if (!isValidDateOnly(day)) return;
  if (day >= localDay(Date.now(), await unitTimeZone(ctx, String(saleUnitId), ctx.defaultTimeZone))) return;

  const product = await ctx.repository.findDataById(String(productId));
  const productName = String((product?.data as Record<string, unknown> | undefined)?.name ?? '');
  throw new ValidationError(
    `Produto vencido em ${day.split('-').reverse().join('/')} nesta unidade: ${productName}. Retire os vencidos da prateleira e corrija a validade no estoque para vender.`,
    { code: 'PRODUCT_EXPIRED', productId: String(productId), productName, unitId: String(saleUnitId), nextExpiryDate: day },
    'PRODUCT_EXPIRED',
  );
}
