/**
 * BE-INCR-IMPORTACAO-PLANILHA IP-21 — o e-mail do cliente fica opcional na tabela `customers` JÁ instalada.
 *
 * A sincronização de presets nunca muda `required` de campo que existe (`PresetSyncService`), então o ajuste é próprio,
 * no molde do `SchedulingRolloutService.applySchemaChanges`. Só o `required` do campo `email` muda; o resto do esquema
 * (campo criado pelo dono, ordem, opções, regras) volta igual. Afrouxar não invalida linha: revalidação `none`.
 * Idempotente. O efeito pós-escrita é de quem chama (`scripts/customers-email-rollout.ts`).
 */
import type { ITableSchema } from '../../dynamicTables/public/dynamicTable.types';

/** Existe a tabela `internalName` para o dono? */
export interface CustomersTableLookup {
  findTableByInternalName(userId: string, internalName: string): Promise<{ id: string; schema?: unknown } | null>;
}

export interface CustomersSchemaPort {
  updateTableSchemaAsSystem(tableId: string, data: { schema: ITableSchema }, revalidateMode: 'none'): Promise<unknown>;
}

export type CustomersEmailOutcome = 'changed' | 'would_change' | 'already_optional' | 'no_table' | 'no_field';

export class CustomersEmailRolloutService {
  constructor(
    private readonly tables: CustomersTableLookup,
    private readonly schemas: CustomersSchemaPort,
  ) {}

  async rollout(userId: string, options: { dryRun: boolean }): Promise<CustomersEmailOutcome> {
    const table = await this.tables.findTableByInternalName(userId, 'customers');
    if (!table?.schema) return 'no_table';
    const schema = table.schema as ITableSchema;
    const email = schema.fields.find((f) => f.name === 'email');
    if (!email) return 'no_field';
    if (!email.required) return 'already_optional';
    if (options.dryRun) return 'would_change';
    const fields = schema.fields.map((f) => (f.name === 'email' ? { ...f, required: false } : f));
    await this.schemas.updateTableSchemaAsSystem(table.id, { schema: { ...schema, fields } }, 'none');
    return 'changed';
  }
}
