import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};

/**
 * `false` no servidor e na hidratação, `true` no navegador depois dela. Substitui o par
 * `useState(false)` + `useEffect(() => setMounted(true))` (portais, `document`, `window`) sem o
 * `setState` dentro de effect. O primeiro render do cliente ainda bate com o HTML do servidor.
 */
export function useIsClient(): boolean {
  return useSyncExternalStore(subscribe, () => true, () => false);
}
