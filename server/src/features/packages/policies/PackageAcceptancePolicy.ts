import type { AccountingScope } from '../../accounting/public/accountingScope.types';
import type { IPackageAcceptancePolicy } from './IPackageAcceptancePolicy';

/**
 * Any authenticated user operates within their OWN userId silo (Contract §2) — same stance as
 * `PackageBalancePolicy`: a wrong unitId only creates a separate sub-partition under that same userId.
 */
export class PackageAcceptancePolicy implements IPackageAcceptancePolicy {
  canRecord(scope: AccountingScope): boolean {
    return !!scope.actorUserId && (scope.access?.capabilities.has('sales.operate') ?? true);
  }

  canRead(scope: AccountingScope): boolean {
    return !!scope.actorUserId && (scope.access?.capabilities.has('sales.operate') ?? true);
  }
}
