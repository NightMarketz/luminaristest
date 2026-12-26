import { useCallback, useEffect, useRef, useState } from 'react';
import { SecondFactorService } from '../../../lib/services/secondFactor.service';
import type { TrustedDeviceListResponseInput } from '../../../types/contracts/users/SecondFactorDto.gen';

export type DeviceListState =
  | { phase: 'loading' }
  | { phase: 'error'; error: unknown }
  | { phase: 'ready'; devices: TrustedDeviceListResponseInput };

/** Os aparelhos lembrados da própria conta. Revogar relê a lista, também quando falha: ela pode ter mudado fora daqui. */
export function useTrustedDevices() {
  const [state, setState] = useState<DeviceListState>({ phase: 'loading' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const latest = useRef(0);
  const inFlight = useRef(false);

  const load = useCallback(() => {
    const turn = ++latest.current;
    return SecondFactorService.devices().then(
      (devices) => {
        if (turn === latest.current) setState({ phase: 'ready', devices });
      },
      (err: unknown) => {
        if (turn === latest.current) setState({ phase: 'error', error: err });
      },
    );
  }, []);

  useEffect(() => {
    void load();
    // Resposta que chega depois de sair da tela é descartada.
    return () => {
      latest.current++;
    };
  }, [load]);

  const retry = () => {
    setState({ phase: 'loading' });
    void load();
  };

  const write = async (work: () => Promise<unknown>) => {
    // O `disabled` do botão só vale depois de redesenhar; o segundo clique chega antes.
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (err) {
      setError(err);
    } finally {
      await load();
      inFlight.current = false;
      setBusy(false);
    }
  };

  return {
    state,
    busy,
    error,
    retry,
    revoke: (id: string) => write(() => SecondFactorService.revokeDevice(id)),
    revokeAll: () => write(() => SecondFactorService.revokeAllDevices()),
  };
}
