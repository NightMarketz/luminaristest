import { useCallback, useEffect, useRef } from 'react';

/**
 * O botão que a pessoa usou pode sair da tela (tentar de novo, estornar, informar o custo): sem isto o foco cai no
 * `body`. `arm` no clique; quando o foco se perder, vai para o bloco de `ref` (com `tabIndex={-1}`).
 */
export function useFocusFallback() {
    const ref = useRef<HTMLDivElement>(null);
    const armed = useRef(false);
    useEffect(() => {
        // Com um diálogo aberto o foco é dele.
        if (!armed.current || document.activeElement !== document.body || document.querySelector('[aria-modal="true"]')) return;
        armed.current = false;
        ref.current?.focus();
    });
    const arm = useCallback(() => { armed.current = true; }, []);
    return { ref, arm };
}
