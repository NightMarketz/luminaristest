import { useSyncExternalStore } from 'react';

const MINUTE_MS = 60_000;

function subscribe(onChange: () => void): () => void {
  const id = setInterval(onChange, MINUTE_MS);
  return () => clearInterval(id);
}

// Arredondado ao minuto: o valor só muda quando o minuto vira, então o snapshot é estável entre renders.
function getSnapshot(): number {
  return Math.floor(Date.now() / MINUTE_MS) * MINUTE_MS;
}

/**
 * "Agora" em ms, atualizado a cada minuto (decisão do dono para as telas do CRM).
 * Para comparar datas durante o render sem chamar `Date.now()` ali (regra de pureza do React).
 * No servidor devolve 0: a comparação só vale depois da hidratação.
 */
export function useMinuteClock(): number {
  return useSyncExternalStore(subscribe, getSnapshot, () => 0);
}
