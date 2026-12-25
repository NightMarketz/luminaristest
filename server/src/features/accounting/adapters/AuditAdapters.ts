/**
 * Adaptadores da contabilidade para a trilha de auditoria, que mora em `features/platform` (ADR-PAIS-NA-BORDA §5, fatia F2,
 * item 11). Ligados só no `lib/factory.ts`.
 */
import type { Prisma } from 'generated/prisma';
import type { AuditReadGuard, AuditUnitOfWork, PersonNamesReader } from '../../platform/public/audit';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import type { IAccountingPolicy } from '../policies/IAccountingPolicy';
import type { ICounterpartyRepository } from '../repositories/ICounterpartyRepository';
import type { IPostingRepository } from '../repositories/IPostingRepository';

/** A transação é a do repositório de partidas, como antes da mudança. */
export class PostingAuditUnitOfWork implements AuditUnitOfWork {
  constructor(private readonly postingRepo: IPostingRepository) {}

  runTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return this.postingRepo.runTransaction(fn);
  }
}

/** Quem lê a contabilidade lê a trilha. */
export class AccountingAuditReadGuard implements AuditReadGuard {
  constructor(private readonly policy: IAccountingPolicy) {}

  canRead(scope: AccountingScope): boolean {
    return this.policy.canRead(scope);
  }
}

/**
 * Os nomes são os das contrapartes ativas da unidade, lidos na `tx` do append. `includeArchived: false` porque o arquivamento
 * troca o nome por `deleted:<id>:<name>` (SEC-A1-4), e essa forma não é o que o operador digita.
 */
export class CounterpartyNamesReader implements PersonNamesReader {
  constructor(private readonly counterpartyRepo: ICounterpartyRepository) {}

  listNames(tx: Prisma.TransactionClient, scope: AccountingScope): ReturnType<PersonNamesReader['listNames']> {
    return this.counterpartyRepo.findManyByUnit(scope, { includeArchived: false }, tx);
  }
}
