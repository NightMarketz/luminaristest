import { useCallback, useEffect, useState } from 'react';
import { useLatestRef } from './useLatestRef';

export interface Resource<T> {
  /** Última resposta boa. Continua a mesma durante a recarga, a troca de chave e um erro. */
  data: T | undefined;
  /** Erro da busca ATUAL (chave e recarga de agora); `undefined` enquanto ela está no ar. */
  error: unknown;
  loading: boolean;
  /** Busca de novo a mesma chave. */
  reload: () => void;
}

interface Settled<T> {
  run: string | null;
  data: T | undefined;
  error: unknown;
}

/**
 * Carga de dados por chave, sem `setState` síncrono em effect: só a resposta é gravada, junto da chave que a
 * pediu; "carregando" é deduzido. Resposta de chave velha é descartada. `key === null` = nada a buscar.
 * `load` pode mudar a cada render: quem dispara a busca é a chave, então ela tem de conter tudo o que o `load` usa.
 */
export function useResource<T>(key: string | null, load: () => Promise<T>): Resource<T> {
  // Cada troca de chave é um pedido novo, mesmo voltando a uma chave já respondida (A → B → A).
  const [request, setRequest] = useState({ key, turn: 0 });
  if (request.key !== key) setRequest({ key, turn: request.turn + 1 });
  const run = key === null ? null : `${request.turn}:${key}`;
  const [settled, setSettled] = useState<Settled<T>>({ run: null, data: undefined, error: undefined });
  const loadRef = useLatestRef(load);

  useEffect(() => {
    if (run === null) return undefined;
    let current = true;
    new Promise<T>((resolve) => resolve(loadRef.current())).then(
      (data) => {
        if (current) setSettled({ run, data, error: undefined });
      },
      (error: unknown) => {
        if (current) setSettled((prev) => ({ run, data: prev.data, error }));
      },
    );
    return () => {
      current = false;
    };
  }, [run, loadRef]);

  const reload = useCallback(() => setRequest((r) => ({ key: r.key, turn: r.turn + 1 })), []);
  const done = settled.run === run;

  return {
    data: key === null ? undefined : settled.data,
    error: done ? settled.error : undefined,
    loading: run !== null && !done,
    reload,
  };
}
