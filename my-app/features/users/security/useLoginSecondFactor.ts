import { useRef, useState } from 'react';
import { SecondFactorService } from '../../../lib/services/secondFactor.service';
import type {
  LoginSecondFactorInput,
  LoginSecondFactorResponseInput,
} from '../../../types/contracts/users/SecondFactorDto.gen';
import { errorCodeOf } from './secondFactorErrors';

interface Handlers {
  onSuccess: (result: LoginSecondFactorResponseInput) => void;
  /** Desafio ausente, vencido ou de sessão antiga: só a senha recomeça. */
  onExpired: () => void;
}

export function useLoginSecondFactor({ onSuccess, onExpired }: Handlers) {
  const inFlight = useRef(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const submit = async (body: LoginSecondFactorInput): Promise<void> => {
    // O `disabled` do botão só vale depois de redesenhar; o segundo clique chega antes.
    if (inFlight.current) return;
    inFlight.current = true;
    setLoading(true);
    setError(null);
    try {
      onSuccess(await SecondFactorService.login(body));
    } catch (err) {
      if (errorCodeOf(err) === 'SECOND_FACTOR_CHALLENGE_EXPIRED') onExpired();
      else setError(err);
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  };

  return { submit, loading, error, clearError: () => setError(null) };
}
