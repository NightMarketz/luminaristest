import { useCallback, useState, type Dispatch, type SetStateAction } from 'react';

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
 *
 * A proposta pertence à conversa em que nasceu: `conversationId` é a conversa mostrada agora (null enquanto
 * carrega ou sem conversa). Ao trocar de conversa a proposta é descartada, e só é exposta enquanto a conversa
 * mostrada for a mesma, então a confirmação nunca sai por outra conversa.
 *
 * `messages` precisa ser uma referência estável entre renders (uma lista nova a cada render gera
 * "Too many re-renders").
 */
export function useProposalToConfirm<P, M extends MessageWithProposal<P>>(
    messages: M[],
    conversationId: string | null,
): [P | null, Dispatch<SetStateAction<P | null>>] {
    const [stored, setStored] = useState<{ conversationId: string | null; value: P } | null>(null);
    const [seenMessages, setSeenMessages] = useState<M[] | null>(null);
    const [seenConversationId, setSeenConversationId] = useState<string | null>(conversationId);

    if (seenConversationId !== conversationId) {
        setSeenConversationId(conversationId);
        setStored(null);
    }
    if (seenMessages !== messages) {
        setSeenMessages(messages);
        const last = messages[messages.length - 1];
        if (conversationId !== null && last?.role === 'assistant' && last.type === 'ACTION_PROPOSAL' && last.proposal) {
            setStored({ conversationId, value: last.proposal });
        }
    }

    const proposal = stored !== null && conversationId !== null && stored.conversationId === conversationId ? stored.value : null;

    const setProposal = useCallback<Dispatch<SetStateAction<P | null>>>((next) => {
        setStored((prev) => {
            const current = prev !== null && prev.conversationId === conversationId ? prev.value : null;
            const value = typeof next === 'function' ? (next as (previous: P | null) => P | null)(current) : next;
            return value === null || conversationId === null ? null : { conversationId, value };
        });
    }, [conversationId]);

    return [proposal, setProposal];
}
