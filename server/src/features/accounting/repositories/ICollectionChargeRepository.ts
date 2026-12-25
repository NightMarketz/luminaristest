import type { CollectionCharge, Prisma } from 'generated/prisma';
import type { AccountingScope } from '../../platform/public/accountingScope.types';

/**
 * Linha da lista da unidade com o nº do título (EMENDA-1 16b; D-2026-10-29-F5-16B-E-P-RET-4 item 2) e o `deletedAt` dele
 * (título cancelado sai do AR; D-2026-10-29-F5-16B-TITULO-CANCELADO).
 */
export type CollectionChargeWithReceivableNumber = CollectionCharge & {
  receivable: { documentNumber: string | null; deletedAt: Date | null };
};

export interface CreateCollectionChargeData {
  userId: string;
  unitId: string;
  paymentAccountId: string;
  receivableId: string;
  counterpartyId: string | null;
  kind: string;
  amountCents: bigint;
  expiresAt: Date;
  status: string;
  payerSnapshotJson: string;
  createdById: string | null;
}

/**
 * Contrato do repositório de `collection_charges` (BE-INCR-PAYMENT-PROVIDER PR-2). Único lugar com
 * `prisma.collectionCharge.*`. Tenancy via AccountingScope nas leituras de usuário; as leituras SEM escopo
 * (`…AnyScope`, `findPollable`) servem só ao webhook público e ao job, que derivam o escopo da própria linha.
 * Transição de status = CAS (`casStatus`): `updateMany where { id, status: from }` — a contagem 0 diz que outro
 * caminho já transicionou (P2-6). Wrapper fino: nenhuma regra de negócio aqui.
 */
export interface ICollectionChargeRepository {
  create(data: CreateCollectionChargeData, tx?: Prisma.TransactionClient): Promise<CollectionCharge>;
  findById(scope: AccountingScope, id: string, tx?: Prisma.TransactionClient): Promise<CollectionCharge | null>;
  findByIdAnyScope(id: string, tx?: Prisma.TransactionClient): Promise<CollectionCharge | null>;
  findByProviderRefAnyScope(
    paymentAccountId: string,
    providerRef: string,
    tx?: Prisma.TransactionClient,
  ): Promise<CollectionCharge | null>;
  /** F5 PR-3 (P3-6): cobrança do escopo E da conta do extrato, por `id` (= EXTERNAL_REFERENCE) ou `providerPaymentRef` (SOURCE_ID). */
  findForReleaseLine(
    scope: AccountingScope,
    paymentAccountId: string,
    key: { id: string } | { providerPaymentRef: string },
    tx?: Prisma.TransactionClient,
  ): Promise<CollectionCharge | null>;
  findLiveByReceivable(
    scope: AccountingScope,
    receivableId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<CollectionCharge | null>;
  findManyByReceivable(scope: AccountingScope, receivableId: string, tx?: Prisma.TransactionClient): Promise<CollectionCharge[]>;
  /** Página das cobranças da unidade (EMENDA-1 PR-0, 0b), `createdAt desc, id desc`. */
  findPageByUnit(
    scope: AccountingScope,
    params: { status?: string; kind?: string; page: number; limit: number },
  ): Promise<{ items: CollectionChargeWithReceivableNumber[]; total: number }>;
  findLastByCounterparty(scope: AccountingScope, counterpartyId: string): Promise<CollectionCharge | null>;
  /**
   * PENDING (inclusive vencidas) + CREATING com `updatedAt` anterior a `staleBefore` (P2-3/P2-9), só de conta ACTIVE. No
   * máximo `limit`, a há mais tempo sem consulta primeiro (`nextPollAt` nulo = nunca consultada) — lacuna 7eb4.
   */
  findPollable(staleBefore: Date, now: Date, limit: number): Promise<CollectionCharge[]>;
  /** CAS: aplica `data` só se o status atual for `from`. Devolve quantas linhas mudaram (0 ou 1). */
  casStatus(id: string, from: string, data: Prisma.CollectionChargeUncheckedUpdateInput, tx?: Prisma.TransactionClient): Promise<number>;
  /** `declarante.nome` do perfil fiscal mais recente da PJ — para a descrição enviada ao MP (F9). */
  /**
   * Onda 4 / 4.3 — grava SÓ o controle de retentativa do job (nunca o `status`): `pollAttempts`, `nextPollAt`,
   * `pollGaveUpAt`, `pollLastError`. `null` limpa. Bumpa o `updatedAt` (não decide nada para PENDING; a CREATING velha tem o próprio relógio).
   */
  updatePollState(id: string, patch: { pollAttempts?: number; pollPermanentCount?: number; nextPollAt?: Date | null; pollGaveUpAt?: Date | null; pollLastError?: string | null }, tx?: Prisma.TransactionClient): Promise<void>;
  /** Grava `pollGaveUpAt` numa escrita condicional: só quem segue PENDING, no teto e sem marca (L-20261125-120205-670c). */
  markPollGaveUp(ids: readonly string[], minPermanentCount: number, at: Date): Promise<number>;
  findCompanyName(userId: string): Promise<string | null>;
  runTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T>;
}
