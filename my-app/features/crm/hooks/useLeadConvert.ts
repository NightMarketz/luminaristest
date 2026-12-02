'use client';

import { useCallback, useEffect, useState } from 'react';
import { CrmService } from '../../../lib/services/crm.service';
import { DynamicTableService } from '../../../lib/services/dynamic-table.service';
import type { ConvertLeadInput } from '@/types/contracts/crm/CrmPipelineDto.gen';

export interface LeadConvertState {
  /** Opções de Porte (`crmAccounts.size`) do schema instalado; vazio sem a tabela/campo ou se a lista falhar. */
  sizeOptions: string[];
  /** Opções de Papel (`crmContacts.role`) do schema instalado; idem. */
  roleOptions: string[];
  /** Falha da última carga das opções (`null` sem falha). Objeto novo a cada falha; a tela resolve a mensagem de `cause`. */
  loadError: { cause: unknown } | null;
  /** Converte o lead em conta + contato. A falha sobe para a tela. */
  convert: (payload: ConvertLeadInput) => Promise<unknown>;
}

/**
 * Dados e escrita do modal "Converter lead" (Contrato §3: o hook fica entre a tela e `lib/services`).
 * Porte/Papel são freeSelects: as opções são as do schema INSTALADO do tenant (o servidor valida contra elas),
 * buscadas a cada abertura (`enabled`). Tabela/campo ausente → sem opções.
 *
 * Forma: opções soltas + `loadError` em vez da união do BRIEF §5.2 (as opções da abertura anterior ficam na tela
 * até a nova lista chegar), e `convert` sem `saving` — o "enviando" da tela cobre também `onConverted` e o fechamento.
 */
export function useLeadConvert(opts?: { enabled?: boolean }): LeadConvertState {
  const enabled = opts?.enabled ?? true;
  const [sizeOptions, setSizeOptions] = useState<string[]>([]);
  const [roleOptions, setRoleOptions] = useState<string[]>([]);
  const [loadError, setLoadError] = useState<{ cause: unknown } | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    type Table = { internalName?: string; schema?: { fields?: { name: string; options?: string[] }[] } };
    DynamicTableService.getTables()
      .then((res) => {
        if (!alive) return;
        const tables = (res?.data ?? []) as Table[];
        const options = (table: string, field: string) =>
          tables.find((tb) => tb.internalName === table)?.schema?.fields?.find((f) => f.name === field)?.options ?? [];
        setSizeOptions(options('crmAccounts', 'size'));
        setRoleOptions(options('crmContacts', 'role'));
      })
      .catch((err) => {
        if (alive) {
          setSizeOptions([]);
          setRoleOptions([]);
          setLoadError({ cause: err });
        }
      });
    return () => {
      alive = false;
    };
  }, [enabled]);

  const convert = useCallback((payload: ConvertLeadInput) => CrmService.convertLead(payload), []);

  return { sizeOptions, roleOptions, loadError, convert };
}
