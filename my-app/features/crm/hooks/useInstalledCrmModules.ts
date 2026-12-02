'use client';

import { useEffect, useState } from 'react';
import { DynamicTableService } from '../../../lib/services/dynamic-table.service';
import { installedCrmModules, type CrmModuleKey } from '../lib/crmModules';

/** Módulos de CRM instalados no tenant, ou `'all'` quando a lista de tabelas falha. */
export type InstalledCrmModules = Set<CrmModuleKey> | 'all';

/**
 * Módulos de CRM instalados (I8 comportamento 9), lidos da lista de tabelas do tenant. Usado pelo `CrmNav` e pelo
 * `Lead360Modal` (Contrato §3: o hook fica entre a tela e `lib/services`).
 *
 * Forma: devolve o valor direto, não a união `loading | error | loaded` do BRIEF §5.2 — as duas telas não têm estado
 * de carga nem de erro para isto: até a lista chegar vale só a base (CRM-0); se ela falhar, vale tudo (não se esconde
 * área por erro).
 */
export function useInstalledCrmModules(): InstalledCrmModules {
  const [modules, setModules] = useState<InstalledCrmModules>(() => new Set<CrmModuleKey>(['CRM-0']));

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

  return modules;
}
