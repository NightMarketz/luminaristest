/**
 * Contrato HTTP de `/cadastro-imports` (BE-INCR-IMPORTACAO-PLANILHA §5): os nomes que a tela usa, tirados do contrato
 * gerado a partir do DTO do servidor. Não escreva campo aqui; mude o DTO e gere de novo.
 */
import type {
  CadastroImportErrorInput,
  CadastroImportFileQueryInput,
  CadastroImportJobListResponseInput,
  CadastroImportJobResponseInput,
  CadastroImportKindInput,
  CadastroImportRowListResponseInput,
  CadastroImportRowResponseInput,
  CadastroImportRowWarningInput,
  CadastroImportUploadResponseInput,
  CreateCadastroImportInput,
} from '../../types/contracts/integration/CadastroImportDto.gen';

export type CadastroImportKind = CadastroImportKindInput;
export type CadastroImportMode = NonNullable<CreateCadastroImportInput['mode']>;
export type CadastroImportFormat = NonNullable<CadastroImportFileQueryInput['format']>;
export type CadastroImportJob = CadastroImportJobResponseInput;
export type CadastroImportStatus = CadastroImportJob['status'];
export type CadastroImportRow = CadastroImportRowResponseInput;
export type CadastroImportRowStatus = CadastroImportRow['status'];
export type CadastroImportNotice = CadastroImportRowWarningInput;
export type CadastroImportUploadResult = CadastroImportUploadResponseInput;
/** `T` é `CadastroImportJob` ou `CadastroImportRow`: as duas listas têm o mesmo envelope. */
export type CadastroImportPage<T> = Pick<
  CadastroImportJobListResponseInput & CadastroImportRowListResponseInput,
  'total' | 'page' | 'limit'
> & { items: T[] };
/** `details` do 409 `FILE_ALREADY_IMPORTED`. */
export type CadastroImportDuplicate = Extract<CadastroImportErrorInput, { code: 'FILE_ALREADY_IMPORTED' }>['details'];
