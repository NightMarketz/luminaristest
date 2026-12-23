import { useCallback, useEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import { useLatestRef } from '@/lib/hooks/useLatestRef';

interface DeliverableMessage {
    role: string;
    content: string;
    type?: string;
    proposal?: unknown;
}

/**
 * Põe a resposta na lista. O histórico recarregado (ida e volta A→B→A) pode já trazer o texto, mas sem
 * `type`/`proposal`, que o servidor não devolve: nesse caso a última mensagem ganha os dois.
 */
function withReply<M extends DeliverableMessage>(messages: M[], reply: M): M[] {
    const last = messages[messages.length - 1];
    if (last?.role === 'assistant' && last.content === reply.content) {
        return reply.proposal ? [...messages.slice(0, -1), { ...last, type: reply.type, proposal: reply.proposal }] : messages;
    }
    return [...messages, reply];
}

/**
 * Entrega a resposta do assistente à conversa que a pediu. Se ela não está na tela (outra conversa, ou
 * ainda carregando), a resposta fica guardada e entra quando essa conversa terminar de carregar.
 */
export function useReplyDelivery<M extends DeliverableMessage>(
    chatInstanceId: string | null,
    isInstanceLoading: boolean,
    setMessages: Dispatch<SetStateAction<M[]>>,
): (sentChatId: string, reply: M, query: string) => void {
    const currentChatIdRef = useLatestRef(chatInstanceId);
    const isLoadingRef = useLatestRef(isInstanceLoading);
    const heldRef = useRef(new Map<string, { reply: M; query: string }>());

    useEffect(() => {
        if (!chatInstanceId || isInstanceLoading) return;
        const held = heldRef.current.get(chatInstanceId);
        if (!held) return;
        heldRef.current.delete(chatInstanceId);
        setMessages((messages) => {
            // Se depois da pergunta a conversa já andou, a resposta atrasada não vai para o fim da lista.
            const asked = messages.map((m) => (m.role === 'user' ? m.content : null)).lastIndexOf(held.query);
            const movedOn = asked !== -1 && asked < messages.length - 1;
            const last = messages[messages.length - 1];
            if (movedOn && !(asked === messages.length - 2 && last.content === held.reply.content)) return messages;
            return withReply(messages, held.reply);
        });
    }, [chatInstanceId, isInstanceLoading, setMessages]);

    return useCallback((sentChatId: string, reply: M, query: string) => {
        if (currentChatIdRef.current === sentChatId && !isLoadingRef.current) {
            setMessages((messages) => withReply(messages, reply));
        } else {
            heldRef.current.set(sentChatId, { reply, query });
        }
    }, [currentChatIdRef, isLoadingRef, setMessages]);
}
