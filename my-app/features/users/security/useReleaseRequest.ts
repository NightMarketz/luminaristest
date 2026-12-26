import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import { AuthService } from '../../../lib/services/auth.service';
import { SECOND_FACTOR_CHANGED, SecondFactorService } from '../../../lib/services/secondFactor.service';

export interface ReleaseRequest {
  requestedAt: string;
  availableAt: string;
}

interface ReleaseKindConfig {
  load: (userId: string) => Promise<ReleaseRequest | null>;
  cancel: (currentPassword: string) => Promise<void>;
  /** Código do 409 de "já não há pedido". */
  notFoundCode: string;
  /** Evento de `window` de quando esta aba mexe no estado por outro caminho, se houver um. */
  changedEvent?: string;
  /** `message` recebe `{{date}}`. */
  text: { label: string; message: string; cancelled: string; gone: string };
}

/** Um tipo de pedido por linha: a faixa é a mesma para todos. */
const RELEASE_KINDS = {
  secondFactor: {
    load: async () => (await SecondFactorService.status()).resetRequest,
    cancel: (currentPassword) => SecondFactorService.cancelReset({ currentPassword }),
    notFoundCode: 'SECOND_FACTOR_RESET_REQUEST_NOT_FOUND',
    changedEvent: SECOND_FACTOR_CHANGED,
    text: {
      label: 'secondFactor.releaseLabel',
      message: 'secondFactor.releaseMessage',
      cancelled: 'secondFactor.releaseCancelled',
      gone: 'secondFactor.releaseGone',
    },
  },
  password: {
    load: async (userId) => (await AuthService.getRecoveryState(userId)).passwordRelease,
    cancel: (currentPassword) => AuthService.cancelPasswordRelease({ currentPassword }),
    notFoundCode: 'PASSWORD_RELEASE_NOT_FOUND',
    text: {
      label: 'passwordRelease.label',
      message: 'passwordRelease.message',
      cancelled: 'passwordRelease.cancelled',
      gone: 'passwordRelease.gone',
    },
  },
} satisfies Record<string, ReleaseKindConfig>;

export type ReleaseKind = keyof typeof RELEASE_KINDS;

/**
 * Pedido de liberação aberto da própria conta. Lê uma vez por montagem (a faixa fica montada entre as telas) e relê só
 * quando a própria aba muda o estado; se a leitura falhar, a navegação seguinte tenta de novo, sem avisar ninguém.
 */
export function useReleaseRequest(kind: ReleaseKind, userId: string) {
  // Objeto da tabela do módulo: estável entre renderizações.
  const config: ReleaseKindConfig = RELEASE_KINDS[kind];
  const { load, changedEvent } = config;
  const { asPath } = useRouter();
  const [request, setRequest] = useState<ReleaseRequest | null>(null);
  const latest = useRef(0);
  const reading = useRef(false);
  const answered = useRef(false);

  const read = useCallback(() => {
    const turn = ++latest.current;
    reading.current = true;
    load(userId).then(
      (next) => {
        if (turn !== latest.current) return;
        reading.current = false;
        answered.current = true;
        setRequest(next);
      },
      () => {
        if (turn === latest.current) reading.current = false;
      },
    );
  }, [load, userId]);

  useEffect(() => {
    if (!answered.current && !reading.current) read();
  }, [read, asPath]);

  useEffect(() => {
    if (!changedEvent) return;
    window.addEventListener(changedEvent, read);
    return () => window.removeEventListener(changedEvent, read);
  }, [read, changedEvent]);

  /** Depois de cancelar: nada que ainda esteja em voo traz a faixa de volta. */
  const clear = () => {
    latest.current++;
    setRequest(null);
  };

  return { request, clear, config };
}
