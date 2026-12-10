import { DynamicTableService } from '../../../lib/services/dynamic-table.service';

type Service = typeof DynamicTableService;

export interface RecordActions {
  createRecord: (...args: Parameters<Service['createRecord']>) => ReturnType<Service['createRecord']>;
  updateRecord: (...args: Parameters<Service['updateRecord']>) => ReturnType<Service['updateRecord']>;
  deleteRecord: (...args: Parameters<Service['deleteRecord']>) => ReturnType<Service['deleteRecord']>;
  deleteRecordsBatch: (...args: Parameters<Service['deleteRecordsBatch']>) => ReturnType<Service['deleteRecordsBatch']>;
}

const actions: RecordActions = {
  createRecord: (...args) => DynamicTableService.createRecord(...args),
  updateRecord: (...args) => DynamicTableService.updateRecord(...args),
  deleteRecord: (...args) => DynamicTableService.deleteRecord(...args),
  deleteRecordsBatch: (...args) => DynamicTableService.deleteRecordsBatch(...args),
};

/**
 * Escritas de registro de tabela dinâmica para as telas genéricas do dashboard (botão de criar, botão de editar,
 * card do Kanban, exclusão em lote da view em abas) — Contrato §3: o hook fica entre a tela e `lib/services`.
 *
 * Forma: só ações, sem `saving` e sem a união do BRIEF §5.2 — as telas são genéricas (qualquer tabela) e cada ação
 * devolve a Promise do serviço com a mesma assinatura; payload, `silent`, erro de campo, fechamento e recarga
 * continuam na tela. Só as quatro escritas que essas telas usam; leitura é do `useTableData`.
 */
export function useRecordActions(): RecordActions {
  return actions;
}
