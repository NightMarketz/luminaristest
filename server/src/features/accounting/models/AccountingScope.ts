/**
 * Escopo contábil do lado da contabilidade: as duas perguntas de permissão que só a `AccountingPolicy` faz (policy não
 * importa porta executável, regra `L5`). O tipo e o where-builder moram em `platform/models/AccountingScope`
 * (ADR-PAIS-NA-BORDA §5, fatia F2, item 7); as reexportações são ponte até a troca dos importadores.
 */
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import type { Capability } from '../../platform/public/tenantAccess.types';

export type { AccountingScope } from '../../platform/public/accountingScope.types'; // F2: ponte, sai com os importadores
export { accountingScopeWhere } from '../../platform/public/accountingScope'; // F2: ponte, sai com os importadores

/** Há ator e, se for funcionário, o papel dele tem a capacidade. Quem não é funcionário não é restringido aqui. */
export function scopeCan(scope: AccountingScope, capability: Capability): boolean {
  return !!scope.actorUserId && (scope.access?.capabilities.has(capability) ?? true);
}

/**
 * Configuração do lado do dono (item 19): nenhuma capacidade abre para funcionário. Não exige `owner === actor`, para
 * contador e jobs (ator diferente do dono, sem `access`) continuarem como antes.
 */
export function scopeIsNotMember(scope: AccountingScope): boolean {
  return !!scope.actorUserId && scope.access == null;
}
