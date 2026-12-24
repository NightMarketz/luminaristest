/**
 * USUARIOS-DO-TENANT UT-3.1 (item 19): as 5 policies, método a método. A coluna `antes` é a resposta que o código
 * anterior dava a dono, contador e job; a coluna `abre` é a capacidade que abre o método ao funcionário.
 */
import { CAPABILITIES, type Capability, type TenantAccess } from '../../../tenantAccess/public/tenantAccess.types';
import { DpPolicy } from '../../../dp/policies/DpPolicy';
import { PackageAcceptancePolicy } from '../../../packages/policies/PackageAcceptancePolicy';
import { PackageBalancePolicy } from '../../../packages/policies/PackageBalancePolicy';
import type { AccountingScope } from '../../../platform/public/accountingScope.types';
import { resolveAccountingScopeInternal } from '../../../platform/public/resolveAccountingScopeInternal';
import { AccountingPolicy } from '../AccountingPolicy';
import { AccountingScopeResetPolicy } from '../AccountingScopeResetPolicy';

const owner = resolveAccountingScopeInternal({ userId: 'dono' }, 'A');
const accountant: AccountingScope = { ...owner, actorUserId: 'contador' };
const job: AccountingScope = { ...owner, actorUserId: 'PLATFORM' };
const active = { ownerUserId: 'dono', accountantUserId: 'contador' } as never;

const member = (...capabilities: Capability[]): AccountingScope => {
  const access: TenantAccess = { membershipId: 'm1', roleKeys: [], capabilities: new Set(capabilities), tableGrants: new Map(), unitIds: null };
  return { ...owner, actorUserId: 'ana', access };
};

const policies = {
  accounting: new AccountingPolicy(),
  reset: new AccountingScopeResetPolicy(),
  dp: new DpPolicy(),
  packageAcceptance: new PackageAcceptancePolicy(),
  packageBalance: new PackageBalancePolicy(),
};

/** `dono` / `outro` (ator diferente do dono: job). O contador tem as linhas próprias abaixo. */
type Before = 'todos' | 'so-dono';
/** Conjunto mínimo de capacidades que abre; vários conjuntos = qualquer um deles. */
type Opens = Capability[][];
type Row = [keyof typeof policies, string, Before, Opens, ...unknown[]];

const one = (...c: Capability[]): Opens => c.map((x) => [x]);
const read = one('accounting.read');
const post = one('accounting.post');
const close = one('accounting.close');
const payables = one('finance.payables');
const receivables = one('finance.receivables');
const recon = one('accounting.reconcile');
const NEVER: Opens = [];

const rows: Row[] = [
  ['accounting', 'canManage', 'todos', post],
  ['accounting', 'canPost', 'todos', post],
  ['accounting', 'canRead', 'todos', read],
  ['accounting', 'canClosePeriod', 'todos', close],
  ['accounting', 'canReconcile', 'todos', recon],
  ['accounting', 'canReadReferential', 'todos', read],
  ['accounting', 'canManageReferential', 'todos', post],
  ['accounting', 'canManagePayable', 'todos', payables],
  ['accounting', 'canReadPayable', 'todos', payables],
  ['accounting', 'canManageWithholdingProfile', 'todos', payables],
  ['accounting', 'canReadWithholdingProfile', 'todos', payables],
  ['accounting', 'canManageReceivable', 'todos', receivables],
  ['accounting', 'canReadReceivable', 'todos', receivables],
  ['accounting', 'canManageDimension', 'todos', post],
  ['accounting', 'canReadDimension', 'todos', read],
  ['accounting', 'canManageCounterparty', 'todos', post],
  ['accounting', 'canReadCounterparty', 'todos', read],
  ['accounting', 'canManageAccountingContact', 'todos', post],
  ['accounting', 'canReadAccountingContact', 'todos', read],
  ['accounting', 'canManageLalur', 'todos', one('fiscal.file')],
  ['accounting', 'canReadLalur', 'todos', one('fiscal.read')],
  ['accounting', 'canManageTaxAssessment', 'todos', one('fiscal.file')],
  ['accounting', 'canReadTaxAssessment', 'todos', one('fiscal.read')],
  ['accounting', 'canManageInventory', 'todos', post],
  ['accounting', 'canReadInventory', 'todos', read],
  ['accounting', 'canManageEntryApproval', 'todos', one('accounting.post', 'accounting.approve')],
  ['accounting', 'canApproveEntry', 'todos', one('accounting.approve')],
  ['accounting', 'canManageReconcilePending', 'todos', recon],
  ['accounting', 'canReadReconcilePending', 'todos', recon],
  ['accounting', 'canReadBankSettlement', 'todos', [['accounting.read', 'accounting.reconcile']]],
  ['accounting', 'canManageBankSettlement', 'todos', [['accounting.reconcile', 'finance.payables']], 'PAYABLE'],
  ['accounting', 'canManageBankSettlement', 'todos', [['accounting.reconcile', 'finance.receivables']], 'RECEIVABLE'],
  ['accounting', 'canReadAccountingSettings', 'todos', read],
  ['accounting', 'canReadPaymentAccounts', 'todos', receivables],
  ['accounting', 'canReadFiscalProfile', 'todos', read],
  ['accounting', 'canReadFiscalDocument', 'todos', one('fiscal.read', 'fiscal.issue')],
  ['accounting', 'canReadFiscalOperation', 'todos', one('fiscal.read')],
  ['accounting', 'canEmitFiscalDocument', 'todos', one('fiscal.issue')],
  ['accounting', 'canCancelFiscalDocument', 'todos', one('fiscal.issue')],
  ['accounting', 'canManageFixedAssets', 'todos', close],
  ['accounting', 'canReviewAccounting', 'todos', close],
  // Configuração do lado do dono: nenhuma capacidade abre.
  ['accounting', 'canVoidFiscalNumber', 'todos', NEVER],
  ['accounting', 'canManageAccountingSettings', 'todos', NEVER],
  ['accounting', 'canManagePaymentAccounts', 'todos', NEVER],
  ['accounting', 'canManageFiscalProfile', 'todos', NEVER],
  ['accounting', 'canManageFiscalCertificate', 'todos', NEVER],
  ['accounting', 'canManagePscCredential', 'todos', NEVER],
  ['accounting', 'canManageDfeSigner', 'todos', NEVER],
  ['accounting', 'canManageServiceFiscalProfile', 'todos', NEVER],
  ['accounting', 'canManageProductFiscalProfile', 'todos', NEVER],
  ['accounting', 'canManageIssBeneficioMunicipal', 'todos', NEVER],
  ['accounting', 'canManageTaxOptimization', 'todos', NEVER],
  ['accounting', 'canDecideTaxSuggestion', 'so-dono', NEVER, null, 'OUTRA'],
  ['accounting', 'canManageAccountantAssignment', 'so-dono', NEVER],
  ['accounting', 'canProposePolicyVersion', 'so-dono', NEVER, 'FISCAL_PROFILE'],
  ['accounting', 'canProposePolicyVersion', 'so-dono', NEVER, 'ACCOUNTING_SETTINGS'],
  ['accounting', 'canSignOffReview', 'so-dono', NEVER, null],
  ['accounting', 'canReopenPeriod', 'so-dono', NEVER, null],
  ['accounting', 'canReadPolicyVersions', 'so-dono', NEVER, null],
  ['reset', 'canPurgeSetup', 'so-dono', NEVER],
  ['dp', 'canRead', 'todos', one('dp.manage')],
  ['dp', 'canManage', 'todos', one('dp.manage')],
  ['packageAcceptance', 'canRecord', 'todos', one('sales.operate')],
  ['packageAcceptance', 'canRead', 'todos', one('sales.operate')],
  ['packageBalance', 'canMutate', 'todos', one('sales.operate')],
  ['packageBalance', 'canRead', 'todos', one('sales.operate')],
];

const ask = ([policy, method, , , ...args]: Row, scope: AccountingScope): boolean =>
  (policies[policy] as unknown as Record<string, (...a: unknown[]) => boolean>)[method](scope, ...args);

it.each(rows)('%s.%s: dono, contador e job respondem como antes', (...row) => {
  const [, , before] = row as Row;
  expect(ask(row as Row, owner)).toBe(true);
  expect(ask(row as Row, { ...owner, access: null })).toBe(true);
  expect(ask(row as Row, job)).toBe(before === 'todos');
  expect(ask(row as Row, accountant)).toBe(before === 'todos');
});

it.each(rows)('%s.%s: funcionário só com a capacidade do método', (...row) => {
  const [, , , opens] = row as Row;
  expect(ask(row as Row, member())).toBe(false);
  for (const set of opens) expect(ask(row as Row, member(...set))).toBe(true);
  // Sem nenhuma das capacidades que abrem, ter todas as outras não basta.
  const without = CAPABILITIES.filter((c) => !opens.flat().includes(c));
  expect(ask(row as Row, member(...without))).toBe(false);
  // Conjunto composto: faltar qualquer uma recusa.
  for (const set of opens) {
    if (set.length > 1) for (const c of set) expect(ask(row as Row, member(...set.filter((x) => x !== c)))).toBe(false);
  }
});

it('contador ativo continua decidindo o que é dele, e o funcionário não', () => {
  const p = policies.accounting;
  for (const method of ['canDecidePolicyVersion', 'canReadPolicyVersions', 'canSignOffReview', 'canReopenPeriod'] as const) {
    expect(p[method](accountant, active)).toBe(true);
    expect(p[method](member(...CAPABILITIES), active)).toBe(false);
  }
  expect(p.canDecideTaxSuggestion(accountant, active, 'CRITERIO_CARGA')).toBe(true);
  expect(p.canDecideTaxSuggestion(member(...CAPABILITIES), active, 'CRITERIO_CARGA')).toBe(false);
});

it('segregação de funções liga para o funcionário e não para o dono', () => {
  expect(policies.accounting.enforcesSegregationOfDuties(owner)).toBe(false);
  expect(policies.accounting.enforcesSegregationOfDuties(member())).toBe(true);
});

it('todo método das 5 policies está na tabela', () => {
  // Os dois recebem o id do ator, não o escopo; os demais têm teste próprio acima.
  const outside = ['constructor', 'canRespondToAssignment', 'canEndAssignment', 'canDecidePolicyVersion', 'enforcesSegregationOfDuties', 'isActiveAccountant'];
  for (const [name, policy] of Object.entries(policies)) {
    const methods = Object.getOwnPropertyNames(Object.getPrototypeOf(policy)).filter((m) => !outside.includes(m));
    const listed = new Set(rows.filter((r) => r[0] === name).map((r) => r[1]));
    expect(methods.filter((m) => !listed.has(m))).toEqual([]);
  }
});
