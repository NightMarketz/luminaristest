import { useCallback, useEffect, useRef, useState } from 'react';
import { SecondFactorService } from '../../../lib/services/secondFactor.service';
import type { SecondFactorStatusInput } from '../../../types/contracts/users/SecondFactorDto.gen';

export type SectionState =
  | { phase: 'loading' }
  | { phase: 'error'; error: unknown }
  | { phase: 'ready'; status: SecondFactorStatusInput; isMember: boolean };

/** Estado da seção e as escritas dela. Quem chama guarda o que a resposta trouxer; aqui só o estado sem segredo. */
export function useSecondFactorSection() {
  const [state, setState] = useState<SectionState>({ phase: 'loading' });
  const latest = useRef(0);

  const load = useCallback(() => {
    const turn = ++latest.current;
    return Promise.all([SecondFactorService.status(), SecondFactorService.actorKind()]).then(
      ([status, kind]) => {
        if (turn === latest.current) setState({ phase: 'ready', status, isMember: kind === 'MEMBER' });
      },
      (error: unknown) => {
        if (turn === latest.current) setState({ phase: 'error', error });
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

  const { setup, confirm, disable, changePhrase, confirmPhrase, changePhone } = SecondFactorService;
  return { state, reload: load, retry, actions: { setup, confirm, disable, changePhrase, confirmPhrase, changePhone } };
}

export type SecondFactorActions = ReturnType<typeof useSecondFactorSection>['actions'];
