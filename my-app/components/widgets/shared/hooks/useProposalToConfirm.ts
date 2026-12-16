import { useState, type Dispatch, type SetStateAction } from 'react';

interface MessageWithProposal<P> {
    role: string;
    type?: string;
    proposal?: P;
}

/**
 * Proposta de ação (ACTION_PROPOSAL) a confirmar no modal do chat.
 *
 * Quando a lista de mensagens muda e a última é uma proposta do assistente, a proposta passa a ser a pendente.
 * Era um `useEffect` com `setState`; o ajuste agora acontece no próprio render (padrão "ajustar o estado quando a
 * entrada muda"), sem um render a mais depois do commit. A comparação é por identidade da lista, como as
 * dependências do efeito, e a primeira passada também confere (como o efeito de montagem).
 */
export function useProposalToConfirm<P, M extends MessageWithProposal<P>>(
    messages: M[],
): [P | null, Dispatch<SetStateAction<P | null>>] {
    const [proposal, setProposal] = useState<P | null>(null);
    const [seenMessages, setSeenMessages] = useState<M[] | null>(null);

    if (seenMessages !== messages) {
        setSeenMessages(messages);
        const last = messages[messages.length - 1];
        if (last?.role === 'assistant' && last.type === 'ACTION_PROPOSAL' && last.proposal) {
            setProposal(last.proposal);
        }
    }

    return [proposal, setProposal];
}
