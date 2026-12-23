import { ActionProposal, Prisma } from 'generated/prisma';

/** Ciclo da proposta (BE-INCR-TEAMMATES PR-7, itens 31–32). */
export type ActionProposalStatus = 'PENDING' | 'EXECUTED' | 'REJECTED' | 'EXPIRED';

export interface IActionProposalRepository {
    create(data: ActionProposalCreateInput): Promise<ActionProposal>;
    findById(id: string): Promise<ActionProposal | null>;
    delete(id: string): Promise<void>;
    findByUserId(userId: string): Promise<ActionProposal[]>;
    /**
     * Apaga as PENDING do chat com mais de `hours` horas. Só as sem `expiresAt` (D-2026-11-07-TM-PR7-LACUNAS, L-PR7-3):
     * a proposta com prazo próprio (teammate) segue o ciclo PENDING → EXECUTED/REJECTED/EXPIRED e fica na caixa.
     */
    deleteOldProposals(hours: number): Promise<void>;
    /** PR-7 item 31: a caixa única — as duas origens (chat e teammates) do dono, num status. */
    listByStatus(userId: string, status: ActionProposalStatus): Promise<ActionProposal[]>;
    /** Propostas do dono de um `kind`, em qualquer status, da mais nova para a mais antiga (TEAMMATES PR-4 item 23). */
    listByKind(userId: string, kind: string): Promise<ActionProposal[]>;
    /** Proposta do dono (outro dono ⇒ `null` ⇒ 404). */
    findOwned(userId: string, id: string, tx?: Prisma.TransactionClient): Promise<ActionProposal | null>;
    /** Troca o status só se ainda for `from` (corrida entre dois cliques): `false` = alguém chegou antes. */
    transition(id: string, from: ActionProposalStatus, to: ActionProposalStatus, tx?: Prisma.TransactionClient): Promise<boolean>;
    /** Item 33: `PENDING` com prazo passado → `EXPIRED`, de todos os donos; devolve quantas mudaram. Sem prazo nunca vence. */
    expireDue(now: Date): Promise<number>;
    runTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T>;
    /** Apaga TODAS as propostas do usuário (reset do sistema / compensação do onboarding). */
    deleteByUserId(userId: string): Promise<void>;
}

/** Campos da emenda F-TM-8 a (BE-INCR-TEAMMATES PR-0) são opcionais: o default do Prisma cobre `kind = TABLE_ROW`. */
export type ActionProposalCreateInput = Omit<ActionProposal, 'id' | 'createdAt' | 'updatedAt' | ActionProposalAmendmentField> &
    Partial<Pick<ActionProposal, ActionProposalAmendmentField>>;
type ActionProposalAmendmentField = 'kind' | 'payload' | 'teammateId' | 'channelMessageId' | 'expiresAt';
