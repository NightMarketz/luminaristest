/**
 * API pública de `accounting` — tipos e constantes das linhas e jobs de importação que `features/integration` (importação de
 * cadastro) usa. Arquivo `*.types.ts`: pela `M4` só reexporta de `models/` e `dtos/` desta feature.
 */
export {
  CADASTRO_IMPORT_KINDS,
  CADASTRO_JOB_STATUSES,
  CADASTRO_ROW_STATUSES,
  CADASTRO_ROW_ACTIONS,
} from '../models/DataExchange.model';
export type {
  CadastroImportKind,
  CadastroJobStatus,
  CadastroRowStatus,
  CadastroRowAction,
  CadastroRowCount,
  CadastroJobTransition,
  CreateJobInput,
  CreateRowInput,
  UpdateRowInput,
} from '../models/DataExchange.model';
