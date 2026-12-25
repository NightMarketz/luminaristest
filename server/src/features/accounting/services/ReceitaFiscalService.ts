import { ForbiddenError } from '../../../lib/errors';
import { reaisToCents } from '../../../lib/saleLine';
import { CLOSING_SOURCE_TYPE } from '../models/closing';
import { LEDGER_STATUSES } from '../models/ledgerStatus';
import { monthBounds } from '../../platform/public/dates';
import { RESALE_REVENUE_ACCOUNT, SERVICE_REVENUE_ACCOUNT, splitRevenueCredit } from '../domain/mappers/revenueSplit';
import type { SaleRevenueLine } from './bridges/saleItems';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import type { IAccountingPolicy } from '../policies/IAccountingPolicy';
import type { IAccountRepository } from '../repositories/IAccountRepository';
import type { IPostingRepository } from '../repositories/IPostingRepository';
import type { IReceitaFiscalRepository, ReceitaFiscalLinhaData, TipoLinhaReceita, TomadorTipo } from '../repositories/IReceitaFiscalRepository';
import type { IServiceFiscalProfileRepository } from '../repositories/IServiceFiscalProfileRepository';
import type { IProductFiscalProfileRepository } from '../repositories/IProductFiscalProfileRepository';
import type { IFiscalProfileRepository } from '../repositories/IFiscalProfileRepository';
import type { LegalParameterService } from '../../legalParameters/services/LegalParameterService';
import { segregacaoPorNcm } from '../models/segregacaoNcm';
import { divHalfUp } from '../models/retencaoParams';
import { UF_IBGE } from '../models/nfeMontagem';
import type { SimplesEntradasService } from './SimplesEntradasService';

/** Conta de devoluções (ChartOfAccountsFixture): entra no tie-out com sinal de dedução. */
export const DEVOLUCOES_ACCOUNT = '3.2';

/** As contas que o `tieOut` soma no razão. A dedução do DAS não pode ser nenhuma delas (`FiscalProfileService`). */
export const CONTAS_DO_TIEOUT: readonly string[] = [SERVICE_REVENUE_ACCOUNT, RESALE_REVENUE_ACCOUNT, DEVOLUCOES_ACCOUNT];

/** Linha sintética de uma venda sem itens classificáveis: o razão lançou tudo em 3.1 (fallback do `splitRevenueCredit`). */
export const ITEM_VENDA_INTEIRA = '__venda__';

export interface VendaReconhecida {
  saleId: string;
  /** `totalAmount` em reais, como o mapper o recebe (ele arredonda ×100 — aqui também). */
  amount: number;
  /** Dia da receita (YYYY-MM-DD), o mesmo `occurredAt` do `sale.finalized`. */
  dia: string;
  lines: readonly SaleRevenueLine[];
  /** X14 PR-4 (F-PR4-9): documento do cliente da venda (`loadSaleTomadorTipo`). */
  tomadorTipo: TomadorTipo;
}

export interface TieOut {
  competencia: string;
  subrazaoCents: number;
  razaoCents: number;
  ok: boolean;
  alerta: { codigo: 'TIEOUT_DIVERGENTE'; detalhe: string } | null;
}

/**
 * Item 15 — rateio PURO dos créditos que o razão lançou (`splitRevenueCredit`, o mesmo do `SaleFinalizedMapper`) pelos
 * itens da venda, na proporção de quantidade × preço dentro de cada natureza. O resíduo de centavo de cada natureza vai
 * para o último item dela, então Σ das linhas = crédito 3.1 + crédito 3.3 da venda, exatamente.
 *
 * Onda 2.3 (auditoria de 24/11/2026): o total entra por `reaisToCents` (o conversor canônico, o mesmo arredondamento do
 * `SaleFinalizedMapper` — o tie-out depende de os dois lados converterem igual) e a proporção é de INTEIROS — peso = centavos
 * da linha, `divHalfUp` em BigInt —, não `lineReais / base` em float, que perdia o centavo de um empate exato (0,01 de 0,20 × 10).
 */
export function ratearReceita(amount: number, lines: readonly SaleRevenueLine[]): Array<{ line: SaleRevenueLine | null; natureza: 'SERVICO' | 'REVENDA'; receitaCents: number }> {
  const totalCents = reaisToCents(amount);
  const serviceReais = lines.filter((l) => l.nature === 'Service').reduce((s, l) => s + l.lineReais, 0);
  const productReais = lines.filter((l) => l.nature === 'Product').reduce((s, l) => s + l.lineReais, 0);
  const creditos = splitRevenueCredit(totalCents, { serviceReais, productReais });
  const credito = (code: string) => creditos.find((c) => c.accountCode === code)?.creditCents ?? 0;

  // Sem decomposição utilizável o razão lançou tudo em 3.1: uma linha só, de serviço, para a venda inteira.
  if (serviceReais + productReais <= 0) return [{ line: null, natureza: 'SERVICO', receitaCents: totalCents }];

  const out: Array<{ line: SaleRevenueLine | null; natureza: 'SERVICO' | 'REVENDA'; receitaCents: number }> = [];
  for (const [nature, natureza, cents] of [
    ['Service', 'SERVICO', credito(SERVICE_REVENUE_ACCOUNT)],
    ['Product', 'REVENDA', credito(RESALE_REVENUE_ACCOUNT)],
  ] as const) {
    const doBalde = lines.filter((l) => l.nature === nature && l.lineReais > 0);
    const pesos = doBalde.map((l) => BigInt(reaisToCents(l.lineReais)));
    const base = pesos.reduce((s, p) => s + p, 0n);
    // Defesa (review PR-2): crédito numa natureza sem item positivo — o rateio não teria onde pôr; uma linha sintética
    // leva o valor inteiro para nenhum centavo sumir do subrazão.
    if (doBalde.length === 0) {
      if (cents !== 0) out.push({ line: null, natureza, receitaCents: cents });
      continue;
    }
    let resto = cents;
    doBalde.forEach((l, i) => {
      // Pesos todos < 0,5 centavo (base 0): nada a proporcionar, o último item leva o crédito inteiro (o resíduo).
      const v = i === doBalde.length - 1 ? resto : base > 0n ? Number(divHalfUp(BigInt(cents) * pesos[i], base)) : 0;
      resto -= v;
      out.push({ line: l, natureza, receitaCents: v });
    });
  }
  return out;
}

/**
 * BE-INCR-SIMPLES-NACIONAL PR-2 (nó X14, BRIEF itens 15–16; F-SN-5 → c) — subrazão fiscal de receita e tie-out contra o
 * razão.
 *
 * atomicUntil: commit 1 = o `sale.finalized` (postEntry, tx raiz própria, na ponte); commit 2 = `registrarVenda` (as
 * linhas da venda numa tx). Nunca "mesma tx" (memória postentry-tx-raiz-subrazao-2-commits): uma falha entre os dois
 * deixa a receita no razão sem subrazão, e a passada `reconcileReceitaFiscal` do job de reconcile regrava — idempotente
 * pela @@unique (PJ, unidade, venda, item).
 *
 * Ponte = finalização (competência), não liquidação: a base do Simples é a receita AUFERIDA salvo opção pelo caixa (Res.
 * CGSN 140 art. 16; LC 123 art. 18 § 3º) — decisão pela lei, dono 07/10 ("pesquisa qual a convenção").
 */
export class ReceitaFiscalService {
  constructor(
    private readonly repo: IReceitaFiscalRepository,
    private readonly serviceFiscalRepo: Pick<IServiceFiscalProfileRepository, 'findManyByServiceRefs'>,
    private readonly entradas: Pick<SimplesEntradasService, 'contratoEmEfeito'>,
    private readonly accountRepo: Pick<IAccountRepository, 'findByCode'>,
    private readonly postingRepo: Pick<IPostingRepository, 'groupByAccount'>,
    private readonly policy: IAccountingPolicy,
    // EFICIENCIA-FISCAL PR-2 (item 13): NCM do produto × UF da unidade × tabelas de lei ⇒ `excluir` da linha de revenda.
    private readonly productFiscalRepo: Pick<IProductFiscalProfileRepository, 'findManyByProductRefs'>,
    private readonly fiscalProfileRepo: Pick<IFiscalProfileRepository, 'findByScope'>,
    private readonly legalParams: Pick<LegalParameterService, 'fotografia'>,
  ) {}

  /** Item 15 — commit 2 da venda finalizada. Idempotente: linhas já gravadas ficam. Devolve quantas criou. */
  async registrarVenda(scope: AccountingScope, venda: VendaReconhecida): Promise<number> {
    const rateio = ratearReceita(venda.amount, venda.lines);
    const servicos = [...new Set(venda.lines.map((l) => l.serviceRef).filter((r): r is string => r !== null))];
    const perfis = servicos.length > 0 ? await this.serviceFiscalRepo.findManyByServiceRefs(scope, servicos) : [];
    const cTribNacDe = new Map(perfis.map((p) => [p.serviceRef, p.cTribNac]));
    const excluirDe = await this.excluirPorProduto(scope, venda);

    const linhas: ReceitaFiscalLinhaData[] = [];
    for (const r of rateio) {
      const l = r.line;
      let parceriaContratoId: string | null = null;
      let cotaProfissionalCents = 0n;
      // Parceria só em serviço de beleza (Lei 12.592 art. 1º-A caput); a cota do profissional sai da receita bruta (§ 5º).
      if (l && l.nature === 'Service' && l.employeeRef) {
        const contrato = await this.entradas.contratoEmEfeito(scope, l.employeeRef, venda.dia);
        if (contrato) {
          parceriaContratoId = contrato.id;
          cotaProfissionalCents = divHalfUp(BigInt(r.receitaCents) * BigInt(10000 - contrato.cotaSalaoBp), 10_000n);
        }
      }
      linhas.push({
        competencia: venda.dia.slice(0, 7),
        dia: venda.dia,
        saleId: venda.saleId,
        itemRef: l?.itemRef ?? (r.natureza === 'SERVICO' ? ITEM_VENDA_INTEIRA : `${ITEM_VENDA_INTEIRA}:REVENDA`),
        natureza: r.natureza,
        cTribNac: l?.serviceRef ? (cTribNacDe.get(l.serviceRef) ?? null) : null,
        serviceRef: r.natureza === 'SERVICO' ? (l?.serviceRef ?? null) : null, // EFICIENCIA-FISCAL PR-5 item 26
        productRef: l?.productRef ?? null,
        receitaCents: BigInt(r.receitaCents),
        // EFICIENCIA-FISCAL PR-2 (item 13; ADR D7): derivado da NCM do `ProductFiscalProfile`. Serviço e produto sem perfil
        // ⇒ `[]` (o aviso `SEM_NCM` é da apuração); a segregação manual da competência prevalece na apuração (I-8).
        excluir: r.natureza === 'REVENDA' && l?.productRef ? (excluirDe.get(l.productRef) ?? []) : [],
        parceriaContratoId,
        cotaProfissionalCents,
        tipo: 'VENDA',
        tomadorTipo: venda.tomadorTipo,
      });
    }
    return this.repo.createLinhasDaVenda(scope, linhas);
  }

  /**
   * Item 13 — `segregacaoPorNcm` de cada produto da venda, na data da receita e na UF da unidade (`FiscalProfile.codMun`,
   * IBGE). Sem produto na venda, nenhuma leitura.
   */
  private async excluirPorProduto(scope: AccountingScope, venda: VendaReconhecida): Promise<Map<string, string[]>> {
    const produtos = [...new Set(venda.lines.filter((l) => l.nature === 'Product').map((l) => l.productRef).filter((r): r is string => r !== null))];
    if (produtos.length === 0) return new Map();
    const [perfis, fiscal, linhas] = await Promise.all([
      this.productFiscalRepo.findManyByProductRefs(scope, produtos),
      this.fiscalProfileRepo.findByScope(scope),
      this.legalParams.fotografia(['PIS_COFINS_MONOFASICO_NCM', 'ICMS_ST_NCM_UF', 'PIS_COFINS']),
    ]);
    const cUf = fiscal?.codMun && UF_IBGE[fiscal.codMun.slice(0, 2)] ? fiscal.codMun.slice(0, 2) : null;
    return new Map(perfis.map((p) => [p.productRef, segregacaoPorNcm(p.ncm, cUf, venda.dia, linhas)]));
  }

  /** O reconcile pergunta antes de regravar. */
  async vendaRegistrada(scope: AccountingScope, saleId: string, tipo: TipoLinhaReceita = 'VENDA'): Promise<boolean> {
    return (await this.repo.countLinhasDaVenda(scope, saleId, tipo)) > 0;
  }

  /**
   * X14 PR-3 (lacuna 1 do PR-2; dono 07/10: "mês do estorno/devolução") — cancelamento (estorno do `sale.finalized`) e
   * devolução (D 3.2 pelo total) tiram a venda inteira da receita bruta (Res. CGSN 140 art. 2º II: "excluídas as vendas
   * canceladas"). As linhas negativas espelham as da VENDA, item a item, com a data do lançamento do razão — o tie-out
   * fecha por construção. Sem linhas de VENDA não há o que espelhar (devolve 0; o reconcile grava a venda antes).
   * Idempotente por (venda, tipo).
   */
  async registrarEstorno(scope: AccountingScope, saleId: string, tipo: 'CANCELAMENTO' | 'DEVOLUCAO', dia: string): Promise<number> {
    const vendas = await this.repo.findLinhasDaVenda(scope, saleId, 'VENDA');
    if (vendas.length === 0) return 0;
    // Review do PR-3 (achado 8): devolvida e depois cancelada (ou o contrário) sai da receita UMA vez — o outro evento
    // não grava linha. O razão é quem diz se a 2ª transição aconteceu; o subrazão nunca vai a −2×.
    const outro = tipo === 'CANCELAMENTO' ? 'DEVOLUCAO' : 'CANCELAMENTO';
    if ((await this.repo.countLinhasDaVenda(scope, saleId, outro)) > 0) return 0;
    const sufixo = tipo === 'CANCELAMENTO' ? '#cancelamento' : '#devolucao';
    return this.repo.createLinhasDaVenda(
      scope,
      vendas.map((v) => ({
        competencia: dia.slice(0, 7),
        dia,
        saleId,
        itemRef: `${v.itemRef}${sufixo}`,
        natureza: v.natureza as ReceitaFiscalLinhaData['natureza'],
        cTribNac: v.cTribNac,
        serviceRef: v.serviceRef,
        productRef: v.productRef,
        receitaCents: -v.receitaCents,
        excluir: v.excluir as string[],
        parceriaContratoId: v.parceriaContratoId,
        cotaProfissionalCents: -v.cotaProfissionalCents,
        tipo,
        tomadorTipo: v.tomadorTipo as TomadorTipo,
      })),
    );
  }

  async mesesComSubrazao(scope: AccountingScope, competencias: readonly string[]): Promise<Set<string>> {
    this.assertRead(scope);
    return new Set(await this.repo.competenciasComLinhas(scope, competencias));
  }

  /**
   * Item 16 — Σ do subrazão da competência × saldo do razão no mês: (C − D) de 3.1 + 3.3 + 3.2 (a devolução tem saldo
   * devedor, então entra subtraindo), sem o lançamento de encerramento. Divergência ⇒ `TIEOUT_DIVERGENTE`; o bloqueio da
   * confirmação é do PR-3 (item 20).
   */
  async tieOut(scope: AccountingScope, competencia: string): Promise<TieOut> {
    this.assertRead(scope);
    const subrazaoCents = (await this.repo.findByCompetencia(scope, competencia)).reduce((s, l) => s + Number(l.receitaCents), 0);
    const contas = await Promise.all(CONTAS_DO_TIEOUT.map((c) => this.accountRepo.findByCode(scope, c)));
    const ids = new Set(contas.filter((c) => c !== null).map((c) => c!.id));
    const [ano, mes] = competencia.split('-').map(Number);
    const { from, to } = monthBounds(ano, mes);
    const totais = await this.postingRepo.groupByAccount(scope, LEDGER_STATUSES, { from, to, excludeSourceTypes: [CLOSING_SOURCE_TYPE] });
    const razaoCents = totais.filter((t) => ids.has(t.accountId)).reduce((s, t) => s + t.creditCents - t.debitCents, 0);
    const ok = subrazaoCents === razaoCents;
    return {
      competencia,
      subrazaoCents,
      razaoCents,
      ok,
      alerta: ok ? null : { codigo: 'TIEOUT_DIVERGENTE', detalhe: `subrazão ${subrazaoCents} × razão ${razaoCents} centavos em ${competencia}` },
    };
  }

  private assertRead(scope: AccountingScope): void {
    if (!this.policy.canReadTaxAssessment(scope)) throw new ForbiddenError('Você não tem permissão para ler a apuração do Simples Nacional.');
  }
}
