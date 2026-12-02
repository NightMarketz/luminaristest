import { useCallback, useEffect, useState } from 'react';
import { DynamicTableService } from '../../../lib/services/dynamic-table.service';

/** Categoria da barra lateral, como a API (`GET /dashboard/sidebar`) a entrega. */
export interface SidebarCategory {
  key: string;
  displayName: string;
  i18nKey?: string;
  icon?: string;
  count: number;
}

export interface DashboardSidebarState {
  /** Categorias da API, seguidas das de `defaults` que a API não trouxe. */
  categories: SidebarCategory[];
  isLoading: boolean;
  error: string | null;
  /** Refaz a carga (botão "tentar de novo" do erro). */
  reload: () => void;
  /** Apaga o sistema da conta; a falha já é avisada pelo apiClient e sobe para a tela. */
  deleteSystem: () => Promise<unknown>;
}

/**
 * Categorias da barra lateral do dashboard e a exclusão do sistema (Contrato §3: o hook fica entre a tela e
 * `lib/services`). `defaults` são as categorias que sempre aparecem; entram depois das da API, só as que faltam.
 *
 * Forma: `categories`, `isLoading` e `error` soltos, sem a união do BRIEF §5.2 (é como a tela já os lia), e
 * `deleteSystem` sem `saving` — `isDeleting` cobre também a confirmação e o redirecionamento, e fica na tela.
 */
export function useDashboardSidebar(defaults: SidebarCategory[]): DashboardSidebarState {
  const [categories, setCategories] = useState<SidebarCategory[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    async function fetchSidebarData() {
      try {
        setIsLoading(true);
        setError(null);
        const result = await DynamicTableService.getSidebar();

        // Merge API categories with Defaults
        const apiCategories = result.data as SidebarCategory[];
        const existingKeys = new Set(apiCategories.map(c => c.key));

        // Add defaults only if they don't exist in API response
        const newCategories = [...apiCategories];
        defaults.forEach(def => {
          if (!existingKeys.has(def.key)) {
            newCategories.push(def);
          }
        });

        setCategories(newCategories);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to load sidebar');
      } finally {
        setIsLoading(false);
      }
    }

    fetchSidebarData();
  }, [reloadKey, defaults]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);
  const deleteSystem = useCallback(() => DynamicTableService.deleteSystem(), []);

  return { categories, isLoading, error, reload, deleteSystem };
}
