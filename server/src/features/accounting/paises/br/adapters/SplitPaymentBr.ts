import type { LegalParameter, Prisma } from 'generated/prisma';
import { ValidationError } from '../../../../../lib/errors';
import type { AccountingScope } from '../../../../platform/public/accountingScope.types';
import { IBS_CBS_ANTES_DE_2027 } from '../../../dtos/IbsCbsAssessmentDto';
import { SPLIT_ACCOUNT_NOT_CONFIGURED } from '../../../models/BankSettlement.model';
import { antesDoInicioDaApuracaoIbsCbs } from '../../../models/ibsCbsParams';
import type { SplitPaymentPort } from '../../../ports/SplitPaymentPort';
import type { IAccountRepository } from '../../../repositories/IAccountRepository';
import type { ICompanyFiscalProfileRepository } from '../../../repositories/ICompanyFiscalProfileRepository';
import type { IFiscalProfileRepository } from '../../../repositories/IFiscalProfileRepository';
import { IBS_CBS_SIMPLES_MEI } from '../../../services/IbsCbsAssessmentService';

/**
 * BE-INCR-PAIS-NA-BORDA-F5 P3: o split de IBS/CBS (IBS-CBS-2027 PR-4, item 19a). Competência ≥ 2027-01 (F-IBS-7 b), regime
 * regular na competência (LC 214 art. 41 § 1º) e as contas a recolher do perfil fiscal, nesta ordem.
 */
export class SplitPaymentBr implements SplitPaymentPort {
  constructor(
    private readonly companyProfileRepo: Pick<ICompanyFiscalProfileRepository, 'findByYear'>,
    private readonly fiscalProfileRepo: Pick<IFiscalProfileRepository, 'findByScope'>,
    private readonly accountRepo: Pick<IAccountRepository, 'findById'>,
    // Onda 3.2 (fatia 3): o início da apuração de IBS/CBS é linha (`OBRIGACAO_REGIME/IBS_CBS_APURACAO`), não `2027-01` no DTO.
    private readonly legalParams: { fotografia(tabelas: readonly string[]): Promise<LegalParameter[]> },
  ) {}

  async resolverContas(
    scope: AccountingScope,
    split: { competencia: string; ibsCents: number; cbsCents: number },
    tx: Prisma.TransactionClient,
  ): Promise<{ ibsAccountId: string | null; cbsAccountId: string | null }> {
    if (antesDoInicioDaApuracaoIbsCbs(await this.legalParams.fotografia(['OBRIGACAO_REGIME']), split.competencia)) {
      throw new ValidationError(IBS_CBS_ANTES_DE_2027, null, 'IBS_CBS_ANTES_DE_2027');
    }
    const ano = Number(split.competencia.slice(0, 4));
    const perfil = await this.companyProfileRepo.findByYear(scope, ano, tx);
    if (!perfil) throw new ValidationError(`perfil fiscal da empresa de ${ano} ausente — cadastre-o antes de informar o split.`);
    if (perfil.regime === 'SIMPLES' || perfil.regime === 'MEI') throw new ValidationError(IBS_CBS_SIMPLES_MEI, null, 'IBS_CBS_SIMPLES_MEI');
    const fp = await this.fiscalProfileRepo.findByScope(scope, tx);
    const conta = async (cents: number, accountId: string | null | undefined, rotulo: string): Promise<string | null> => {
      if (cents === 0) return null;
      const account = accountId ? await this.accountRepo.findById(scope, accountId, tx) : null;
      if (!account || account.deletedAt) {
        throw new ValidationError(`${SPLIT_ACCOUNT_NOT_CONFIGURED}: conta de ${rotulo} a recolher não configurada no perfil fiscal da unidade (F-TA-7).`);
      }
      return account.id;
    };
    return {
      ibsAccountId: await conta(split.ibsCents, fp?.ibsRecolherAccountId, 'IBS'),
      cbsAccountId: await conta(split.cbsCents, fp?.cbsRecolherAccountId, 'CBS'),
    };
  }
}
