import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useProposalToConfirm } from '../useProposalToConfirm';

interface P {
    id: string;
}
interface M {
    role: string;
    type?: string;
    proposal?: P;
}

const text: M = { role: 'assistant', type: 'TEXT' };
const proposal = (id: string): M => ({ role: 'assistant', type: 'ACTION_PROPOSAL', proposal: { id } });

function setup(initial: M[], conversationId: string | null = 'c1') {
    return renderHook(
        ({ messages, conversationId: id }) => useProposalToConfirm<P, M>(messages, id),
        { initialProps: { messages: initial, conversationId } },
    );
}

describe('useProposalToConfirm', () => {
    it('sem mensagens: nenhuma proposta', () => {
        const { result } = setup([]);
        expect(result.current[0]).toBeNull();
    });

    it('lista que já nasce com proposta na última: aparece na primeira passada (como o efeito de montagem)', () => {
        const { result } = setup([text, proposal('a')]);
        expect(result.current[0]).toEqual({ id: 'a' });
    });

    it('nova mensagem de proposta abre; texto depois não fecha sozinho', () => {
        const { result, rerender } = setup([text]);
        expect(result.current[0]).toBeNull();
        rerender({ messages: [text, proposal('b')], conversationId: 'c1' });
        expect(result.current[0]).toEqual({ id: 'b' });
        rerender({ messages: [text, proposal('b'), text], conversationId: 'c1' });
        expect(result.current[0]).toEqual({ id: 'b' });
    });

    it('só a última mensagem conta; usuário com proposta é ignorado', () => {
        const { result, rerender } = setup([proposal('a'), text]);
        expect(result.current[0]).toBeNull();
        rerender({ messages: [{ role: 'user', type: 'ACTION_PROPOSAL', proposal: { id: 'x' } }], conversationId: 'c1' });
        expect(result.current[0]).toBeNull();
    });

    it('mensagem do assistente com proposal mas type TEXT não abre proposta', () => {
        const { result } = setup([{ role: 'assistant', type: 'TEXT', proposal: { id: 'x' } }]);
        expect(result.current[0]).toBeNull();
    });

    it('depois de fechar (set null), re-render com a mesma lista não reabre; lista nova com proposta reabre', () => {
        const msgs = [proposal('a')];
        const { result, rerender } = setup(msgs);
        expect(result.current[0]).toEqual({ id: 'a' });
        act(() => result.current[1](null));
        expect(result.current[0]).toBeNull();
        rerender({ messages: msgs, conversationId: 'c1' });
        expect(result.current[0]).toBeNull();
        rerender({ messages: [...msgs, proposal('c')], conversationId: 'c1' });
        expect(result.current[0]).toEqual({ id: 'c' });
    });

    it('a proposta pertence à conversa em que nasceu: trocar de conversa a descarta', () => {
        const msgs = [proposal('a')];
        const { result, rerender } = setup(msgs, 'c1');
        expect(result.current[0]).toEqual({ id: 'a' });
        rerender({ messages: [text], conversationId: 'c2' });
        expect(result.current[0]).toBeNull();
        // voltar para a conversa de origem não reabre o modal sozinho
        rerender({ messages: [text], conversationId: 'c1' });
        expect(result.current[0]).toBeNull();
    });

    it('enquanto a conversa não está definida (carregando) não há proposta; depois dela, a proposta nova abre', () => {
        const { result, rerender } = setup([proposal('a')], null);
        expect(result.current[0]).toBeNull();
        // conversa definida e uma proposta nova chegando: aí sim abre, na conversa de origem
        rerender({ messages: [proposal('a')], conversationId: 'c1' });
        expect(result.current[0]).toEqual({ id: 'a' });
    });

    it('o setter só mexe na proposta da conversa mostrada', () => {
        const { result, rerender } = setup([proposal('a')], 'c1');
        act(() => result.current[1]((prev) => (prev ? { id: `${prev.id}!` } : prev)));
        expect(result.current[0]).toEqual({ id: 'a!' });
        rerender({ messages: [text], conversationId: 'c2' });
        act(() => result.current[1](null));
        expect(result.current[0]).toBeNull();
    });

    it('lista estável entre renders não gera laço de re-render ao trocar de conversa', () => {
        const stable = [text];
        const { result, rerender } = setup(stable, 'c1');
        for (const id of ['c2', 'c1', 'c3', 'c3', 'c2']) {
            rerender({ messages: stable, conversationId: id });
        }
        expect(result.current[0]).toBeNull();
    });
});
