import { useEffect, useState } from 'react';
import { DynamicTableService } from '../../../lib/services/dynamic-table.service';
import { installedCrmModules, type CrmModuleKey } from '../lib/crmModules';

/** Módulos CRM instalados. Até a lista chegar só o CRM-0; se ela falhar, mostra tudo (sem esconder por erro). */
export function useCrmModules(): (module: CrmModuleKey) => boolean {
  const [modules, setModules] = useState<Set<CrmModuleKey> | 'all'>(() => new Set<CrmModuleKey>(['CRM-0']));

  useEffect(() => {
    let alive = true;
    DynamicTableService.getTables()
      .then((res) => {
        const list = Array.isArray(res?.data) ? (res.data as { internalName?: string | null }[]) : [];
        if (alive) setModules(installedCrmModules(list.map((x) => x?.internalName)));
      })
      .catch(() => {
        if (alive) setModules('all');
      });
    return () => {
      alive = false;
    };
  }, []);

  return (module) => modules === 'all' || modules.has(module);
}
