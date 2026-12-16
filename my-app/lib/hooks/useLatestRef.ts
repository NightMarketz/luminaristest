import { useLayoutEffect, useRef, type MutableRefObject } from 'react';

/**
 * Ref que guarda o valor do ÚLTIMO render commitado. Para callbacks e effects que precisam enxergar o valor
 * atual sem entrar nas dependências.
 *
 * Grava num layout effect, nunca no corpo do render (regra `react-hooks/refs`: render que escreve em ref
 * quebra com render concorrente, que pode descartar um render sem commitar).
 *
 * Contrato de ordem:
 * - callback de evento, `await` já resolvido e `useEffect` (de qualquer componente) enxergam o valor novo,
 *   porque layout effects rodam antes de todo effect passivo;
 * - NÃO leia durante o render, nem num `useLayoutEffect` de componente FILHO: o filho roda antes do pai
 *   gravar e vê o valor do render anterior. Nesses dois casos use o valor direto, não o ref.
 */
export function useLatestRef<T>(value: T): MutableRefObject<T> {
  const ref = useRef(value);
  useLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
}
