import { useEffect, useState } from 'react';
import { ehMei, simplesService, type Apuracao, type SimplesIssRetido } from '../../../lib/services/simples.service';

interface Params {
  aberto: boolean;
  previa: Apuracao | null;
  competencia: string;
  unitId: string;
}

/**
 * RETENCOES-FONTE item 25 (P1): o ISS retido que sai do DAS da competência, para a pessoa confirmar.
 * Cada prévia nova consulta de novo e zera a confirmação. MEI não consulta. `iss` nulo = a consulta falhou.
 */
export function useSimplesIssRetido({ aberto, previa, competencia, unitId }: Params) {
  const [consulta, setConsulta] = useState<{ previa: Apuracao; iss: SimplesIssRetido | null } | null>(null);
  const [confirmado, setConfirmado] = useState<number | null>(null);
  useEffect(() => {
    if (!aberto || !previa || ehMei(previa)) return;
    let vivo = true;
    const receber = (iss: SimplesIssRetido | null) => {
      if (!vivo) return;
      setConsulta({ previa, iss });
      setConfirmado(null);
    };
    simplesService.obterIssRetido(competencia, { unitId }).then(receber, () => receber(null));
    return () => {
      vivo = false;
    };
  }, [aberto, previa, competencia, unitId]);
  const consultado = !!previa && (ehMei(previa) || consulta?.previa === previa);
  const iss = consultado && consulta?.previa === previa ? consulta?.iss : undefined;
  return { consultado, iss, confirmado, setConfirmado };
}
