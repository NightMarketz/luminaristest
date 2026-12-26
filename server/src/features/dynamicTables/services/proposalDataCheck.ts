import { ValidationError } from '../../../lib/errors';
import type { ITableSchema } from '../models/DynamicTable.model';
import { SchemaValidator } from './SchemaValidator';
import { readOnlySentOnCreate } from './GovernanceEngine';

/** O da factory, com os formatos de país (`configureProposalDataCheck`). Sem ela, o do motor: recusa o que não conhece. */
let validator = new SchemaValidator();

export function configureProposalDataCheck(configured: SchemaValidator): void {
  validator = configured;
}

/**
 * BRD F-57.3: a proposta de linha é conferida contra o schema da tabela ao ser criada (completa no CREATE, parcial no
 * UPDATE), com o mesmo validador da confirmação. Devolve a frase de recusa para o modelo, ou `null` se os dados valem.
 * Só nomes de campo na frase, nunca valores (o dado de registro pode ser PII). Fonte única do chat
 * (`LuminarisAgentService`) e do `TeammateRunner`: as duas portas de proposta recusam igual.
 */
export function proposalDataIssue(data: Record<string, unknown>, schema: unknown, isPartial: boolean, tableName: string, internalName?: string | null): string | null {
  if (!isPartial) {
    const readOnly = readOnlySentOnCreate(schema as ITableSchema, data, internalName);
    if (readOnly.length) return `Os dados não valem para a tabela "${tableName}": não envie ${readOnly.join(', ')}, quem preenche é o sistema.`;
  }
  try {
    validator.validateDataAgainstSchema(data, schema as ITableSchema, isPartial);
    return null;
  } catch (error) {
    if (!(error instanceof ValidationError)) throw error;
    const fields = error.details ? Object.keys(error.details) : [];
    return `Os dados não valem para a tabela "${tableName}"${fields.length ? `: confira ${fields.join(', ')}` : ''}.`;
  }
}
