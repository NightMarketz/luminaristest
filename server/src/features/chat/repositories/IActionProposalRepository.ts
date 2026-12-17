import { ActionProposal } from 'generated/prisma';

/** Ciclo da proposta (BE-INCR-TEAMMATES PR-7, itens 31–32). */
export type ActionProposalStatus = 'PENDING' | 'EXECUTED' | 'REJECTED' | 'EXPIRED';

export interface IActionProposalRepository {
    create(data: ActionProposalCreateInput): Promise<ActionProposal>;
    findById(id: string): Promise<ActionProposal | null>;
    delete(id: string): Promise<void>;
    findByUserId(userId: string): Promise<ActionProposal[]>;
    deleteOldProposals(hours: number): Promise<void>;
    /** PR-7 item 31: a caixa única — as duas origens (chat e teammates) do dono, num status. */
    listByStatus(userId: string, status: ActionProposalStatus): Promise<ActionProposal[]>;
    /** Apaga TODAS as propostas do usuário (reset do sistema / compensação do onboarding). */
    deleteByUserId(userId: string): Promise<void>;
}

/** Campos da emenda F-TM-8 a (BE-INCR-TEAMMATES PR-0) são opcionais: o default do Prisma cobre `kind = TABLE_ROW`. */
export type ActionProposalCreateInput = Omit<ActionProposal, 'id' | 'createdAt' | 'updatedAt' | ActionProposalAmendmentField> &
    Partial<Pick<ActionProposal, ActionProposalAmendmentField>>;
type ActionProposalAmendmentField = 'kind' | 'payload' | 'teammateId' | 'channelMessageId' | 'expiresAt';
