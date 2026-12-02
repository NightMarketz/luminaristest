import { useCallback } from 'react';
import {
  SetupService,
  type CreateDashboardPayload,
  type CreateDashboardResult,
  type Preset,
  type PresetDetails,
} from '../../../lib/services/setup.service';

export interface SetupActions {
  /** Modelos de dashboard disponíveis; a falha sobe para a tela. */
  fetchPresets: () => Promise<Preset[]>;
  /** Tabelas e schema de um modelo. */
  fetchPresetDetails: (key: string) => Promise<PresetDetails>;
  createDashboard: (payload: CreateDashboardPayload) => Promise<CreateDashboardResult>;
}

/**
 * Leituras e criação do setup de dashboard (`QuickSetup` e `TotalControlSetup`).
 *
 * São ações que devolvem a Promise, e não a união `loading | error | loaded` do §5.2 do
 * FE-VIEW-VIA-HOOK-brief: cada tela já guarda o seu `isLoading`, `loadError` e "tentar de
 * novo" atados à autenticação e ao passo do formulário, e mover esse estado mudaria o
 * comportamento. Não usa o cache do `usePresetName`: aqui cada carga vai à rota.
 */
export function useSetupActions(): SetupActions {
  const fetchPresets = useCallback(() => SetupService.getPresets(), []);
  const fetchPresetDetails = useCallback((key: string) => SetupService.getPresetDetails(key), []);
  const createDashboard = useCallback(
    (payload: CreateDashboardPayload) => SetupService.createDashboard(payload),
    [],
  );
  return { fetchPresets, fetchPresetDetails, createDashboard };
}
