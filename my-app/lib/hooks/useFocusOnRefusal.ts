import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * O botão desabilitado durante o envio solta o foco no `body`. Chame o retorno quando o servidor recusar: com a recusa já
 * desenhada, o foco vai para o elemento que `pick` devolver (a mensagem, com `tabIndex={-1}`, ou o campo marcado).
 */
export function useFocusOnRefusal(pick: () => HTMLElement | null) {
    const [refusals, setRefusals] = useState(0);
    const seen = useRef(0);
    useEffect(() => {
        if (seen.current === refusals) return;
        seen.current = refusals;
        pick()?.focus();
    });
    return useCallback(() => setRefusals((n) => n + 1), []);
}
