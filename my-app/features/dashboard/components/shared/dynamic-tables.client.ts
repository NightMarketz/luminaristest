export interface IDynamicTableData {
  id: string;
  data: Record<string, unknown>;
}

export interface ISchemaField { name: string; label?: string; type: string; required?: boolean; hidden?: boolean; readOnly?: boolean; format?: string; defaultValue?: unknown; validation?: { minValue?: number; maxValue?: number }; requiredIf?: { field: string; op: 'eq' | 'neq' | 'in'; value: unknown }; options?: Array<string | { label: string; value: string }>; numberFormat?: 'currency' | 'percentage' | 'integer' | 'decimal'; relation?: { targetTable?: string; allowMultiple?: boolean } }
export interface ITableSchema { defaultDisplayField?: string; fields: ISchemaField[]; ui?: { presentation?: 'standalone' | 'embedded' | 'system' } }

export interface IDynamicTable {
  id: string;
  name: string;
  key?: string;
  internalName?: string | null;
  category?: string;
  schema: ITableSchema | null;
}

export function isTableSchema(value: unknown): value is ITableSchema {
  return Boolean(value) && typeof value === 'object' && Array.isArray((value as { fields?: unknown }).fields);
}
