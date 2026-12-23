import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};

/**
 * Elemento do `id` para um portal; `null` no servidor, na hidratação ou se ele não existe. Substitui o par
 * `useState(null)` + `useEffect(() => setRoot(document.getElementById(id)))`. O React relê o valor depois do
 * commit, então o alvo montado no mesmo commit que o componente também é encontrado.
 */
export function usePortalTarget(id: string): HTMLElement | null {
  return useSyncExternalStore(subscribe, () => document.getElementById(id), () => null);
}
