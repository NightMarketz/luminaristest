import type { AccountingScope } from '../../platform/public/accountingScope.types';

/** Policy do DP (item 14): só decisões boolean, sem acesso a dado. */
export interface IDpPolicy {
  canRead(scope: AccountingScope): boolean;
  canManage(scope: AccountingScope): boolean;
}
