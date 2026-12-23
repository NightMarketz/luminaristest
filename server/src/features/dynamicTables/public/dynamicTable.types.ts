/**
 * Porta pública do motor DynamicTable — só tipo: a tabela, o esquema, o campo, a relação e a regra de não sobreposição.
 * Arquivo `*.types.ts`: reexporta de `models/` e é o que policy, model e DTO de outra feature podem importar
 * (regras `M4`, `L5`, `L6`). ADR-MODULE-BOUNDARIES §11.8; dono, questionário, 25/11/2026: "Pagar as 29".
 */
export type { IDynamicTable, IDynamicTableData, ITableSchema, ISchemaField, IFieldRelation, INoOverlapRule } from '../models/DynamicTable.model';
