import type { Account, FiscalProfile, LegalParameter, Prisma, Receivable, ReceivableReceipt, TaxWithholding } from 'generated/prisma';
import { ConflictError, ValidationError } from '../../../lib/errors';
import { linhaLegalVigente, parametrosUsados } from '../../legalParameters/public/legalParameter';
import type { RegisterReceiptInput, SufferedWithholdingInput } from '../dtos/ReceivableDto';
import { accountingScopeWhere } from '../../platform/public/accountingScope';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import { WITHHOLDING_KIND, WITHHOLDING_METHOD } from '../models/Payable.model';
import { NATUREZAS_IRRF_ALIQUOTA } from '../models/retencaoParams';
import type { IAccountRepository } from '../repositories/IAccountRepository';
import type { IFiscalProfileRepository } from '../repositories/IFiscalProfileRepository';
import type { IReceivableRepository } from '../repositories/IReceivableRepository';
import type { ITaxWithholdingRepository } from '../repositories/ITaxWithholdingRepository';
import type { IWithholdingProfileRepository } from '../repositories/IWithholdingProfileRepository';
import type { AuditService } from '../../platform/public/audit';

export const AR_WITHHOLDING_RECORDED = 'ar.withholding.recorded';
export const AR_WITHHOLDING_REVERSED = 'ar.withholding.reversed';

type TributoSofrido = SufferedWithholdingInput['tributo'];

const IRRF_CSLL_INSS = { campo: 'retencaoConciliarAccountId', rotulo: 'retenções de IRRF, CSLL e INSS a conciliar' } as const;
const PIS_COFINS = { campo: 'pisCofinsRetencaoConciliarAccountId', rotulo: 'retenções de PIS/COFINS a conciliar' } as const;

/** F-RET-14 a: a transitória "retenções a conciliar" de cada tributo, no perfil fiscal da unidade. */
const PAPEL_A_CONCILIAR: Record<TributoSofrido, typeof IRRF_CSLL_INSS | typeof PIS_COFINS> = {
  IRRF: IRRF_CSLL_INSS,
  CSLL: IRRF_CSLL_INSS,
  INSS: IRRF_CSLL_INSS,
  PIS: PIS_COFINS,
  COFINS: PIS_COFINS,
};

interface LinhaSofrida extends SufferedWithholdingInput {
  accountId: string;
  aliquotaBp: number | null;
  naturezaServico: string | null;
}

export interface PlanoSofridas {
  linhas: LinhaSofrida[];
  brutoCents: number;
  parametrosIds: string[];
  parametrosSha256: string;
}

/**
 * BE-INCR-RETENCOES-FONTE PR-3 (item 24): retenções SOFRIDAS no recebimento. O valor é o que o cliente reteve, informado
 * pelo usuário; a alíquota gravada é a de `legal_parameters` na data do recebimento, só como registro. Grava o subrazão na
 * tx do `ReceivableService`, que continua dono do razão e do saldo do título. O ISS fica fora (emenda de 30/10: a dedução é
 * na emissão da NFS-e).
 */
export class SufferedWithholdingService {
  constructor(
    private readonly taxRepo: ITaxWithholdingRepository,
    private readonly receivableRepo: IReceivableRepository,
    private readonly profileRepo: Pick<IWithholdingProfileRepository, 'list'>,
    private readonly fiscalProfileRepo: Pick<IFiscalProfileRepository, 'findByScope'>,
    private readonly accountRepo: Pick<IAccountRepository, 'findById'>,
    private readonly legalParams: { fotografia(tabelas: readonly string[]): Promise<LegalParameter[]> },
    private readonly auditService: AuditService,
  ) {}

  /** Tudo o que pode recusar o pedido, ANTES do CAS do título: tributo repetido, conta a conciliar e tributo sem linha vigente. */
  async planejar(
    scope: AccountingScope,
    receivable: Pick<Receivable, 'counterpartyId'>,
    dto: Pick<RegisterReceiptInput, 'amountCents' | 'receivedAt'>,
    retencoes: readonly SufferedWithholdingInput[],
  ): Promise<PlanoSofridas> {
    if (new Set(retencoes.map((r) => r.tributo)).size !== retencoes.length) {
      throw new ValidationError('RETENCAO_TRIBUTO_REPETIDO: informe cada tributo retido uma única vez por recebimento.', null, 'RETENCAO_TRIBUTO_REPETIDO');
    }
    const data = dto.receivedAt;
    const [fp, tabela, perfis] = await Promise.all([
      this.fiscalProfileRepo.findByScope(scope),
      this.legalParams.fotografia(['RETENCAO']),
      this.profileRepo.list(scope, receivable.counterpartyId),
    ]);
    const vigentes = perfis.filter((p) => p.vigenteDesde <= data && (p.vigenteAte === null || p.vigenteAte >= data));
    const linhas: LinhaSofrida[] = [];
    for (const r of retencoes) {
      const conta = await this.contaAConciliar(scope, fp, r.tributo);
      linhas.push({ ...r, accountId: conta.id, ...this.aliquota(tabela, r.tributo, data, vigentes) });
    }
    const { ids, sha256 } = parametrosUsados(tabela, data, data);
    return { linhas, brutoCents: dto.amountCents + retencoes.reduce((s, r) => s + r.amountCents, 0), parametrosIds: ids, parametrosSha256: sha256 };
  }

  /** CSRF: tributo sem linha vigente na data não é retido (PIS e COFINS saem em 2027). IRRF e INSS dependem da natureza do perfil. */
  private aliquota(
    tabela: readonly LegalParameter[],
    tributo: TributoSofrido,
    data: string,
    perfis: readonly { naturezaServico: string; irrf: boolean; inss: boolean; inssCprb: boolean | null }[],
  ): { aliquotaBp: number | null; naturezaServico: string | null } {
    if (tributo === 'IRRF' || tributo === 'INSS') {
      const doTributo = perfis.filter((p) =>
        tributo === 'IRRF' ? p.irrf && (NATUREZAS_IRRF_ALIQUOTA as readonly string[]).includes(p.naturezaServico) : p.inss,
      );
      // Nenhuma ou mais de uma natureza possível: não há como saber qual o cliente usou; a alíquota fica nula, o valor é o do comprovante.
      if (doTributo.length !== 1) return { aliquotaBp: null, naturezaServico: null };
      const p = doTributo[0];
      const disc = tributo === 'IRRF' ? p.naturezaServico : p.inssCprb ? 'CPRB' : 'CESSAO_MAO_DE_OBRA';
      return { aliquotaBp: linhaLegalVigente(tabela, 'RETENCAO', tributo, data, disc)?.valorInt ?? null, naturezaServico: p.naturezaServico };
    }
    const aliquotaBp = linhaLegalVigente(tabela, 'RETENCAO', 'CSRF', data, tributo)?.valorInt ?? null;
    if (aliquotaBp === null) {
      throw new ValidationError(
        `RETENCAO_SEM_PARAMETRO_VIGENTE: não há retenção de ${tributo} vigente em ${data} nos parâmetros legais; confira a data e o comprovante do cliente.`,
        null,
        'RETENCAO_SEM_PARAMETRO_VIGENTE',
      );
    }
    return { aliquotaBp, naturezaServico: null };
  }

  private async contaAConciliar(scope: AccountingScope, fp: FiscalProfile | null, tributo: TributoSofrido): Promise<Account> {
    const papel = PAPEL_A_CONCILIAR[tributo];
    const id = fp?.[papel.campo];
    const conta = id ? await this.accountRepo.findById(scope, id) : null;
    if (!conta || conta.deletedAt || !conta.acceptsEntries) {
      throw new ValidationError(
        `CONTA_RETENCAO_NAO_CONFIGURADA: conta de ${papel.rotulo} não configurada no perfil fiscal da unidade.`,
        null,
        'CONTA_RETENCAO_NAO_CONFIGURADA',
      );
    }
    return conta;
  }

  /** Na tx do chamador: uma baixa sem caixa (`WITHHOLDING`) e uma `TaxWithholding SUFFERED` por tributo, ligadas ao recibo do caixa. */
  async gravar(
    scope: AccountingScope,
    plano: PlanoSofridas,
    receivable: Pick<Receivable, 'id' | 'counterpartyId'>,
    recibo: ReceivableReceipt,
    tx: Prisma.TransactionClient,
  ): Promise<void> {
    const data = recibo.receivedAt.toISOString().slice(0, 10);
    const competencia = data.slice(0, 7);
    for (const l of plano.linhas) {
      const baixa = await this.receivableRepo.createReceipt(
        {
          ...accountingScopeWhere(scope),
          receivableId: receivable.id,
          amountCents: l.amountCents,
          method: WITHHOLDING_METHOD,
          receivedAt: recibo.receivedAt,
          receivedByUserId: scope.actorUserId,
          status: 'ACTIVE',
          debitAccountId: l.accountId,
          kind: WITHHOLDING_KIND,
        },
        tx,
      );
      const tw = await this.taxRepo.create(
        scope,
        {
          direction: 'SUFFERED',
          tributo: l.tributo,
          event: 'SETTLEMENT',
          titleType: 'RECEIVABLE',
          titleId: receivable.id,
          settlementId: baixa.id,
          originSettlementId: recibo.id,
          counterpartyId: receivable.counterpartyId,
          naturezaServico: l.naturezaServico,
          natRend: null,
          dataFatoGerador: data,
          competencia,
          brutoCents: BigInt(plano.brutoCents),
          baseCents: BigInt(plano.brutoCents),
          aliquotaBp: l.aliquotaBp,
          amountCents: BigInt(l.amountCents),
          dispensa: null,
          overrideMotivo: null,
          codigoReceita: null,
          taxPayableId: null,
          documentoNumero: l.documento,
          documentoSerie: null,
          pfDetalhe: null,
          parametrosIds: JSON.stringify(plano.parametrosIds),
          parametrosSha256: plano.parametrosSha256,
        },
        tx,
      );
      await this.auditService.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: AR_WITHHOLDING_RECORDED,
        targetType: 'receivable',
        targetId: receivable.id,
        payload: { withholdingId: tw.id, receivableId: receivable.id, receiptId: baixa.id, tributo: l.tributo, amountCents: String(l.amountCents), competencia },
      });
    }
  }

  /** As retenções ativas que nasceram com este recibo de caixa. */
  async doRecibo(scope: AccountingScope, receiptId: string, tx?: Prisma.TransactionClient): Promise<TaxWithholding[]> {
    return (await this.taxRepo.findActiveByOriginSettlement(scope, receiptId, tx)).filter((l) => l.direction === 'SUFFERED');
  }

  async ligarLancamento(scope: AccountingScope, withholdingId: string, entryId: string, tx: Prisma.TransactionClient): Promise<void> {
    await this.taxRepo.setEntryId(scope, withholdingId, entryId, tx);
  }

  /** Na tx do chamador: cancela as baixas e as retenções do recibo. Devolve os centavos que o chamador tira do `receivedCents`. */
  async reverterNaTx(scope: AccountingScope, receiptId: string, tx: Prisma.TransactionClient): Promise<number> {
    let liberado = 0;
    for (const l of await this.doRecibo(scope, receiptId, tx)) {
      const marcada = await this.taxRepo.markReversed(scope, [l.id], tx);
      if (marcada !== 1 || (await this.receivableRepo.cancelReceiptIfActive(scope, l.settlementId!, tx)) !== 1) {
        throw new ConflictError('A retenção deste recebimento mudou durante o estorno; tente de novo.', 'RETENCAO_ESTORNO_CONCORRENTE');
      }
      liberado += Number(l.amountCents);
      await this.auditService.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: AR_WITHHOLDING_REVERSED,
        targetType: 'receivable',
        targetId: l.titleId,
        payload: { withholdingId: l.id, receivableId: l.titleId, receiptId: l.settlementId!, tributo: l.tributo, amountCents: l.amountCents.toString() },
      });
    }
    return liberado;
  }
}
