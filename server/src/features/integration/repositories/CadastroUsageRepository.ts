/**
 * Quem usa um cadastro FORA das tabelas dinâmicas. As relações entre tabelas o motor já trava no apagar; estas são
 * colunas de texto em tabelas Prisma de outros módulos, que só a camada de integração cruza. Só leitura, por dono.
 */
import prisma from '../../../lib/prisma';
import type { CadastroImportKind } from '../../accounting/public/dataExchange.types';

export interface ICadastroUsage {
  usageOf(ownerUserId: string, kind: CadastroImportKind, id: string): Promise<string | null>;
}

export class CadastroUsageRepository implements ICadastroUsage {
  /** O que ainda aponta para o registro, em português, ou `null`. */
  async usageOf(ownerUserId: string, kind: CadastroImportKind, id: string): Promise<string | null> {
    const own = { userId: ownerUserId };
    const live = { ...own, deletedAt: null };
    const checks: Record<CadastroImportKind, Array<[string, () => Promise<number>]>> = {
      IMPORT_CUSTOMERS: [
        ['títulos a receber', () => prisma.receivable.count({ where: { ...live, customerRef: id } })],
        ['pacotes', () => prisma.customerPackageBalance.count({ where: { ...live, customerId: id } })],
        ['aceites de pacote', () => prisma.packageValidityAcceptance.count({ where: { ...own, customerId: id } })],
      ],
      IMPORT_STOCK: [], // não grava cadastro: quem recusa o estorno é o próprio ajuste
      IMPORT_PRODUCTS: [
        ['estoque contábil', () => prisma.inventoryItem.count({ where: { ...live, productRef: id } })],
        ['perfil fiscal', () => prisma.productFiscalProfile.count({ where: { ...live, productRef: id } })],
        ['destinação padrão', () => prisma.productDestinationDefault.count({ where: { ...live, productRef: id } })],
      ],
      IMPORT_SERVICES: [
        ['perfil fiscal', () => prisma.serviceFiscalProfile.count({ where: { ...live, serviceRef: id } })],
        ['evidência de custo', () => prisma.serviceCostEvidence.count({ where: { ...live, serviceRef: id } })],
      ],
    };
    for (const [label, count] of checks[kind]) {
      if ((await count()) > 0) return label;
    }
    return null;
  }
}
