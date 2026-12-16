import { useCallback, useEffect, useRef } from 'react';
import { useLatestRef } from './useLatestRef';

/**
 * Descarta resposta velha: cada `begin()` invalida os anteriores e devolve `isCurrent()`.
 * Desmontar também invalida. Uso: `const isCurrent = begin(); const r = await f(); if (!isCurrent()) return;`.
 */
export function useLatestRequest() {
  const seq = useRef(0);
  useEffect(() => () => { seq.current += 1; }, []);
  return useCallback(() => {
    const mine = ++seq.current;
    return () => mine === seq.current;
  }, []);
}

/**
 * Função estável que sempre chama a versão do último render. Para recarregar depois de um `await` ou a partir de
 * um callback entregue a um filho: o carregador guardado no clique pediria o recorte velho e, por ser o último
 * `begin()`, a resposta dele passaria a valer.
 */
export function useLatestCallback<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
  const ref = useLatestRef(fn);
  return useCallback((...args: A) => ref.current(...args), [ref]);
}
