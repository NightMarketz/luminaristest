import { LocationService } from '../../../lib/services/location.service';

export interface CepLookup {
  /** Consulta o CEP (8 dígitos); CEP inválido, tempo esgotado e falha de rede sobem para a tela. */
  fetchCep: (cep: string) => ReturnType<typeof LocationService.fetchCepData>;
}

const lookup: CepLookup = {
  fetchCep: (cep) => LocationService.fetchCepData(cep),
};

/**
 * Consulta de CEP do campo de endereço dos formulários dinâmicos (Contrato §3: o hook fica entre a tela e `lib/services`).
 *
 * Forma: ação que devolve a Promise, sem a união do BRIEF §5.2 — o campo dispara a consulta quando o CEP completa
 * 8 dígitos e, no mesmo passo da resposta, monta o patch do formulário ou mostra o erro.
 */
export function useCepLookup(): CepLookup {
  return lookup;
}
