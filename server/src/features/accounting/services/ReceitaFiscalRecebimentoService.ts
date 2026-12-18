import { ValidationError } from '../../../lib/errors';
import { reaisToCents } from '../../../lib/saleLine';
import { dateOnlyFromDayNumber, dayNumberFromDateOnly } from '../models/dates';
import type { AccountingScope } from '../models/AccountingScope';
import type { ICompanyFiscalProfileRepository } from '../repositories/ICompanyFiscalProfileRepository';
import type { IReceitaFiscalRecebimentoRepository, OrigemRecebimento } from '../repositories/IReceitaFiscalRecebimentoRepository';

/** Meio de pagamento que consome o adiantamento de pacote (SelectPresets.paymentMethod). */
export const MEIO_PACOTE = 'Package Balance';
const MEIOS_CARTAO = { 'Debit Card': 'simplesCaixaPrazoCartaoDebitoDias', 'Credit Card': 'simplesCaixaPrazoCartaoCreditoDias' } as const;

export interface RecebimentoDaVenda {
  saleId: string;
  /** `totalAmount` da venda em reais (pagamento integral — a venda do salão tem um único pagamento). */
  amount: number;
  meio: string;
  /** Dia (YYYY-MM-DD) do `sale.settled`: o `paidAt` no fuso do escopo. */
  diaPagamento: string;
  /** Dia (YYYY-MM-DD) do `sale.finalized`: a prestação do serviço. */
  diaPrestacao: string;
}

/**
 * BE-INCR-SIMPLES-CAIXA PR-1 (nó X14-CAIXA, itens 1, 5, 6 e 7a; F-CX-1 a) — recebimentos de venda, base do DAS no
 * regime de caixa (Res. CGSN 140 art. 16 § 1º, vigente até 31/12/2026).
 *
 * atomicUntil: commit 1 = o `sale.settled` (postEntry, tx raiz própria, na ponte de liquidação); commit 2 = `registrar`
 * (a linha do recebimento). Nunca "mesma tx": uma falha entre os dois deixa a liquidação no razão sem recebimento, e a
 * passada `reconcileReceitaFiscalRecebimentos` (job de reconcile e backfill sob demanda) regrava — idempotente pela
 * @@unique (PJ, unidade, venda, origem). O estorno segue o mesmo par: commit 1 = reversal do `sale.settled`; commit 2 =
 * `estornar`. A anulação também (#1680, A2): commit 1 = `sale.returned`; commit 2 = `anularNaoLiquidado`; o reconcile
 * anula depois se a ponte falhou (teste: vendaPagaDevolucao.integration.test.ts › "ponte da anulação falhou").
 */
export class ReceitaFiscalRecebimentoService {
  constructor(
    private readonly repo: IReceitaFiscalRecebimentoRepository,
    private readonly companyRepo: Pick<ICompanyFiscalProfileRepository, 'findByYear'>,
  ) {}

  /** Grava o recebimento da venda (idempotente). Devolve true quando criou a linha. */
  async registrar(scope: AccountingScope, r: RecebimentoDaVenda): Promise<boolean> {
    // Onda 2.3: o conversor canônico (o do razão). NaN/Infinity e acima de MAX_CENTS agora recusam na borda (ValidationError
    // do conversor); `0`, negativo e ausente seguem na mensagem do recebimento.
    const valorCents = reaisToCents(r.amount);
    if (!Number.isSafeInteger(valorCents) || valorCents <= 0) {
      throw new ValidationError(`Valor inválido para o recebimento da venda '${r.saleId}'.`);
    }
    // Item 6 — o consumo de pacote é recebimento no dia da prestação: o adiantamento é reconhecido na prestação, "ainda
    // que no regime de caixa" (Res. CGSN 140 art. 2º § 9º).
    const origem: OrigemRecebimento = r.meio === MEIO_PACOTE ? 'PACKAGE_BALANCE' : 'SALE_SETTLED';
    const dia = origem === 'PACKAGE_BALANCE' ? r.diaPrestacao : await this.diaDoRecebimento(scope, r.meio, r.diaPagamento);
    return this.repo.createIfAbsent(scope, {
      saleId: r.saleId,
      dia,
      competenciaCaixa: dia.slice(0, 7),
      valorCents: BigInt(valorCents),
      meio: r.meio,
      origem,
    });
  }

  /** Item 5 — o estorno do `sale.settled` (cancelamento da venda paga) marca o recebimento REVERTED, com o dia. */
  async estornar(scope: AccountingScope, saleId: string, diaEstorno: string): Promise<number> {
    return this.repo.markReverted(scope, saleId, diaEstorno);
  }

  /**
   * #1680 (A2; decisão do dono 17/12/2026, "Anular o recebimento") — devolução de venda paga ANTES do crédito da
   * adquirente (cartão D+N): o dinheiro não entrou, então o recebimento é anulado e não vira receita de caixa nem DAS em
   * mês nenhum. Recebimento já liquidado (dia ≤ devolução) segue o caminho do item 14 (dedução no mês da devolução).
   * Idempotente: só ACTIVE muda; a linha anulada continua ocupando a @@unique, então o reconcile não a regrava.
   */
  async anularNaoLiquidado(scope: AccountingScope, saleId: string, diaDevolucao: string): Promise<number> {
    return this.repo.markAnnulled(scope, saleId, diaDevolucao);
  }

  async registrado(scope: AccountingScope, saleId: string): Promise<boolean> {
    return (await this.repo.findBySale(scope, saleId)).length > 0;
  }

  async ativo(scope: AccountingScope, saleId: string): Promise<boolean> {
    return (await this.repo.findBySale(scope, saleId)).some((l) => l.status === 'ACTIVE');
  }

  /**
   * #1680 (achado A2): o recebimento da venda ainda não chegou em `hoje`? Linha ACTIVE com dia depois de hoje (cartão
   * D+N no caixa) ⇒ true. Sem linha gravada (ponte falhou), prevê o dia pelo meio e pelo perfil, como `registrar`.
   * Recebimento já estornado ⇒ false. Serve à guarda da devolução de venda paga: o BRIEF do caixa não diz onde deduzir
   * a devolução feita antes do crédito da adquirente, então ela fica barrada até o dono decidir.
   */
  async pendenteEm(scope: AccountingScope, saleId: string, meio: string, diaPagamento: string, hoje: string): Promise<boolean> {
    const linhas = await this.repo.findBySale(scope, saleId);
    const ativas = linhas.filter((l) => l.status === 'ACTIVE');
    if (ativas.length > 0) return ativas.some((l) => l.dia > hoje);
    if (linhas.length > 0 || meio === MEIO_PACOTE) return false;
    return (await this.diaDoRecebimento(scope, meio, diaPagamento)) > hoje;
  }

  /**
   * Item 7a (F-CX-2 c + F-CX-2.1 a) — no cartão, o recebimento é `paidAt + N`, com o N do perfil do ano do pagamento.
   * Sem prazo no perfil (perfil por competência ou ausente), N = 0: a receita desse ano é tributada pela competência.
   */
  private async diaDoRecebimento(scope: AccountingScope, meio: string, diaPagamento: string): Promise<string> {
    const campo = MEIOS_CARTAO[meio as keyof typeof MEIOS_CARTAO];
    if (!campo) return diaPagamento;
    const perfil = await this.companyRepo.findByYear(scope, Number(diaPagamento.slice(0, 4)));
    const n = perfil?.[campo] ?? 0;
    return dateOnlyFromDayNumber(dayNumberFromDateOnly(diaPagamento) + n);
  }
}
