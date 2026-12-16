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

function setup(initial: M[]) {
    return renderHook(({ messages }) => useProposalToConfirm<P, M>(messages), { initialProps: { messages: initial } });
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
        rerender({ messages: [text, proposal('b')] });
        expect(result.current[0]).toEqual({ id: 'b' });
        rerender({ messages: [text, proposal('b'), text] });
        expect(result.current[0]).toEqual({ id: 'b' });
    });

    it('só a última mensagem conta; usuário com proposta é ignorado', () => {
        const { result, rerender } = setup([proposal('a'), text]);
        expect(result.current[0]).toBeNull();
        rerender({ messages: [{ role: 'user', type: 'ACTION_PROPOSAL', proposal: { id: 'x' } }] });
        expect(result.current[0]).toBeNull();
    });

    it('depois de fechar (set null), re-render com a mesma lista não reabre; lista nova com proposta reabre', () => {
        const msgs = [proposal('a')];
        const { result, rerender } = setup(msgs);
        expect(result.current[0]).toEqual({ id: 'a' });
        act(() => result.current[1](null));
        expect(result.current[0]).toBeNull();
        rerender({ messages: msgs });
        expect(result.current[0]).toBeNull();
        rerender({ messages: [...msgs, proposal('c')] });
        expect(result.current[0]).toEqual({ id: 'c' });
    });
});
