/**
 * Por que uma linha não foi gravada. O texto é sempre nosso: a mensagem do motor pode citar o valor digitado (CPF,
 * e-mail), e a linha do job sobrevive à limpeza dos dados pessoais. Nunca repetir valor aqui.
 */
import { AppError } from '../../../../lib/errors';
import type { CadastroImportRowError } from '../../dtos/CadastroImportDto';
import type { CadastroColumn } from './columns';

/** Recusa decidida pela própria importação: a linha vira `FAILED` e o lote segue. */
export class RowRefusal extends Error {
  constructor(
    readonly code: string,
    readonly field: string,
    message: string,
  ) {
    super(message);
  }
}

const UNIQUE = /for field '(.+)' already exists and must be unique/;

/** `null` = não é recusa de negócio (queda, banco ocupado): o erro sobe e a linha continua por gravar. */
export function refusalOf(
  error: unknown,
  columns: readonly CadastroColumn[],
  labelOfField: (label: string) => string | undefined,
): CadastroImportRowError | null {
  if (error instanceof RowRefusal) return { field: error.field, code: error.code, message: error.message };
  if (!(error instanceof AppError) || error.statusCode >= 500) return null;
  if (error.errorCode === 'PRODUCT_IN_SERVICE') {
    const message = 'O produto está ligado a um serviço ativo e não pode ser inativado: tire-o do serviço antes.';
    return { field: 'ativo', code: error.errorCode, message };
  }
  const label = UNIQUE.exec(error.message)?.[1];
  if (label !== undefined) {
    const field = labelOfField(label);
    const column = columns.find((c) => c.field === field)?.name ?? '';
    const message = `Já existe um cadastro com o mesmo valor da coluna "${column}".`;
    return { field: column, code: 'DUPLICATE_VALUE', message };
  }
  const message = 'O cadastro recusou esta linha. Confira os dados dela e tente criar o registro pela tela.';
  return { field: '', code: 'WRITE_REFUSED', message };
}
