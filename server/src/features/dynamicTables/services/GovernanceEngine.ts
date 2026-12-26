import { IDynamicTable, ITableSchema } from '../models/DynamicTable.model';
import { IDynamicTableRepository } from '../repositories/IDynamicTableRepository';
import { ValidationError } from '../../../lib/errors';

type Row = Record<string, unknown>;

/** Só leitura que quem cria o registro grava (snapshot do preço de catálogo, ADR-INCR-EFICIENCIA-FISCAL D4.1). */
const SET_BY_CREATOR: Record<string, readonly string[]> = { saleItems: ['catalogUnitPrice'] };

/** Campos só de leitura presentes no pedido. */
function readOnlySent(schema: ITableSchema, data: Row): string[] {
  return schema.fields.filter(f => f.readOnly && data?.[f.name] !== undefined).map(f => f.name);
}

export function readOnlySentOnCreate(schema: ITableSchema, data: Row, internalName?: string | null): string[] {
  const allowed = SET_BY_CREATOR[internalName ?? ''] ?? [];
  return readOnlySent(schema, data).filter(name => !allowed.includes(name));
}

function refuseReadOnly(names: string[]): void {
  if (names.length > 0) {
    throw new ValidationError(`Field(s) [${names.join(', ')}] are read-only and cannot be modified directly.`);
  }
}

/**
 * Declarative governance engine for dynamic tables.
 *
 * Holds the schema-driven rule enforcement: the three update guards (readOnly / immutableAfter /
 * lifecycle), the delete-side immutability guard, the advanced rules (unique / relation /
 * compositeUnique / requiredIf / compare) and the anti-overlap check. The guards are pure; the
 * advanced/overlap checks take a (tx-bound) repository explicitly. `DynamicTableService` delegates
 * here — this is the single implementation (the service keeps no copy).
 */
export class GovernanceEngine {
  /** Guard 1: reject payloads that try to modify a readOnly field directly. */
  assertReadOnly(schema: ITableSchema, incomingData: Row): void {
    refuseReadOnly(readOnlySent(schema, incomingData));
  }

  /** A mesma guarda na criação, sobre o que o chamador mandou (antes de padrões e plugins). */
  assertReadOnlyOnCreate(schema: ITableSchema, incomingData: Row, internalName?: string | null): void {
    refuseReadOnly(readOnlySentOnCreate(schema, incomingData, internalName));
  }

  private immutableConditionMet(rule: NonNullable<ITableSchema['immutableAfter']>[number], currentData: Row): boolean {
    const currentFieldValue = currentData[rule.condition.field];
    return rule.condition.op === 'eq'
      ? currentFieldValue === rule.condition.value
      : Array.isArray(rule.condition.value) && rule.condition.value.includes(String(currentFieldValue));
  }

  /** Guard 2: once an immutability condition is met, block changes (whole record or named fields). */
  assertImmutableAfter(schema: ITableSchema, currentData: Row, incomingData: Row): void {
    const immutableRules = schema.immutableAfter ?? [];
    if (immutableRules.length === 0) return;
    for (const rule of immutableRules) {
      if (!this.immutableConditionMet(rule, currentData)) continue;
      const currentFieldValue = currentData[rule.condition.field];
      if (rule.scope === 'all') {
        const changedFields = Object.keys(incomingData || {}).filter(
          key => JSON.stringify(currentData[key]) !== JSON.stringify(incomingData[key])
        );
        if (changedFields.length > 0) {
          throw new ValidationError(
            rule.errorMessage ?? `This record cannot be edited in its current state (${rule.condition.field}: ${currentFieldValue}).`
          );
        }
      } else {
        const blockedAndChanged = rule.scope.filter(
          fieldName => incomingData?.[fieldName] !== undefined
            && JSON.stringify(currentData[fieldName]) !== JSON.stringify(incomingData[fieldName])
        );
        if (blockedAndChanged.length > 0) {
          throw new ValidationError(
            rule.errorMessage ?? `Fields [${blockedAndChanged.join(', ')}] cannot be changed in this state.`
          );
        }
      }
    }
  }

  /**
   * Delete-side guard (GAP-MAP 8, fork (a), dono 2026-09-26): a row that an `immutableAfter`
   * rule with scope `'all'` makes immutable cannot be deleted either (nor CASCADE-deleted as a child).
   * Field-list scopes keep allowing the delete. `lifecycle` is update-only.
   */
  assertNotImmutableForDelete(schema: ITableSchema, data: Row | undefined): void {
    if (!data) return;
    for (const rule of schema.immutableAfter ?? []) {
      if (rule.scope !== 'all') continue;
      if (this.immutableConditionMet(rule, data)) {
        throw new ValidationError(
          rule.errorMessage ?? `This record cannot be deleted in its current state (${rule.condition.field}: ${data[rule.condition.field]}).`
        );
      }
    }
  }

  /** Guard 3: enforce the declared status state machine (only explicitly-allowed transitions). */
  assertLifecycle(schema: ITableSchema, currentData: Row, mergedData: Row): void {
    const lifecycleRules = schema.lifecycle ?? [];
    for (const rule of lifecycleRules) {
      const prev = currentData[rule.field];
      const next = mergedData[rule.field];
      // No state change (or field not present in this update) → nothing to validate.
      if (next === undefined || next === prev) continue;
      const prevKey = String(prev);
      const nextKey = String(next);
      const allowedTargets = rule.transitions[prevKey];
      // Source state absent from transitions map ⇒ terminal: no outgoing change allowed.
      if (!allowedTargets || !allowedTargets.includes(nextKey)) {
        throw new ValidationError(
          rule.errorMessage ?? `Invalid status transition: '${prevKey}' → '${nextKey}'.`
        );
      }
    }
  }

  /**
   * Enforces schema-declared anti-overlap rules (e.g. appointment scheduling conflicts).
   * Bypassed for system-originated writes. Each bound must be a valid date; otherwise the rule
   * is skipped (presence is enforced elsewhere by `required`/`compare`).
   *
   * `previous` is the stored row on update: a rule whose interval and scope did not change is skipped,
   * so a pair that already overlapped when the rule was introduced stays editable.
   */
  async enforceNoOverlap(
    table: IDynamicTable,
    schema: ITableSchema,
    data: Row,
    isSystem: boolean,
    repo: IDynamicTableRepository,
    excludeId?: string,
    previous?: Row,
  ): Promise<void> {
    if (isSystem) return;
    const sameInstant = (a: unknown, b: Date): boolean =>
      a !== undefined && a !== null && new Date(a as string | number | Date).getTime() === b.getTime();
    const scopeKey = (v: unknown): string => String(v ?? '').trim();
    const rules = schema.noOverlap ?? [];
    for (const rule of rules) {
      const startValue = data[rule.startField];
      const endValue = data[rule.endField];
      if (startValue === undefined || startValue === null || endValue === undefined || endValue === null) continue;
      const start = new Date(startValue as string | number | Date);
      const end = new Date(endValue as string | number | Date);
      if (!isFinite(start.getTime()) || !isFinite(end.getTime())) continue;

      const scope: Array<{ field: string; value: string }> = [];
      for (const f of rule.scopeFields ?? []) {
        const v = data[f];
        if (v !== undefined && v !== null && String(v).trim() !== '') {
          scope.push({ field: f, value: String(v) });
        }
      }
      // F-ESC-17 (opt-in): an empty scope field means "no conflict to check", not "conflict with every row".
      if (rule.skipWhenScopeEmpty && scope.length < (rule.scopeFields ?? []).length) continue;
      // A record without the field is still checked (the value may only be defaulted later); only another value frees it.
      const occupies = (row: Row): boolean => {
        const v = row[rule.onlyWhen?.field ?? ''];
        return !rule.onlyWhen || v === undefined || v === null || rule.onlyWhen.in.includes(String(v));
      };
      if (!occupies(data)) continue;
      if (
        previous &&
        occupies(previous) &&
        sameInstant(previous[rule.startField], start) &&
        sameInstant(previous[rule.endField], end) &&
        (rule.scopeFields ?? []).every((f) => scopeKey(previous[f]) === scopeKey(data[f]))
      ) {
        continue;
      }

      // Normalize to ISO before binding: validated date fields arrive as Date objects (z.coerce.date),
      // and `String(date)` yields a non-ISO form ("Thu Jan 01 2026 ...") that SQLite's datetime()
      // parses as NULL — silently disabling the overlap check.
      const count = await repo.countOverlaps(
        table.id,
        rule.startField,
        rule.endField,
        start.toISOString(),
        end.toISOString(),
        scope,
        excludeId,
        rule.onlyWhen,
      );
      if (count > 0) {
        throw new ValidationError(rule.errorMessage ?? 'This record overlaps an existing one in the same period.');
      }
    }
  }

  /**
   * Advanced, repository-backed validation: field uniqueness, relation existence (single/multi),
   * compositeUnique, requiredIf and cross-field compare rules.
   */
  async validateAdvancedRules(
    table: IDynamicTable,
    data: Row,
    repo: IDynamicTableRepository,
    dataIdToExclude?: string,
  ): Promise<void> {
    const schema = table.schema as unknown as ITableSchema;

    for (const field of schema.fields) {
      const value = data[field.name];
      if (value === undefined || value === null) continue;

      // 1. Validate Uniqueness
      if (field.unique) {
        const count = await repo.countByFieldValue(table.id, field.name, value, dataIdToExclude);
        if (count > 0) {
          throw new ValidationError(`The value '${value}' for field '${field.label}' already exists and must be unique.`);
        }
      }

      // 2. Validate Relation
      if (field.type === 'relation' && field.relation) {
        if (field.relation.allowMultiple) {
          if (!Array.isArray(value)) {
            throw new ValidationError(`Field '${field.label}' expects a list of IDs.`);
          }
          const ids = value as string[];
          const unique = new Set(ids);
          if (unique.size !== ids.length) {
            throw new ValidationError(`Field '${field.label}' contains duplicate IDs.`);
          }
          // Batch existence check (single query) instead of N serial lookups.
          const targetTable = field.relation.targetTable;
          const rows = await repo.findDataByIds(ids);
          const validIds = new Set(rows.filter(r => r.dynamicTableId === targetTable).map(r => r.id));
          const missing = ids.find(id => !validIds.has(id));
          if (missing !== undefined) {
            throw new ValidationError(`Related record with ID '${missing}' in the target table for field '${field.label}' was not found.`);
          }
        } else {
          const relatedExists = await repo.existsByIdInTable(value as string, field.relation.targetTable);
          if (!relatedExists) {
            throw new ValidationError(`Related record with ID '${value}' in the target table for field '${field.label}' was not found.`);
          }
        }
      }
    }

    // 3. Validate compositeUnique rules — indexed count (`json_extract`), not a table scan.
    const compositeRules = schema.compositeUnique ?? [];
    for (const rule of compositeRules) {
      // Only check if ALL fields in the composite key are present in the payload
      const allPresent = rule.fields.every(f => data[f] !== undefined && data[f] !== null);
      if (!allPresent) continue;

      const count = await repo.countByCompositeFieldValues(
        table.id,
        rule.fields.map(f => ({ name: f, value: data[f] })),
        dataIdToExclude,
      );

      if (count > 0) {
        throw new ValidationError(
          rule.errorMessage ?? `Duplicate entry: the combination of [${rule.fields.join(', ')}] must be unique.`
        );
      }
    }

    // 4. Validate requiredIf — conditional required fields
    for (const field of schema.fields) {
      if (!field.requiredIf) continue;

      const { field: condField, op, value: condValue } = field.requiredIf;
      const actualCondValue = data[condField];

      let conditionMet = false;
      if (op === 'eq') {
        conditionMet = actualCondValue === condValue;
      } else if (op === 'neq') {
        conditionMet = actualCondValue !== condValue;
      } else if (op === 'in') {
        const arr: unknown[] = Array.isArray(condValue) ? condValue : [condValue];
        conditionMet = arr.includes(actualCondValue);
      }

      if (conditionMet) {
        const fieldValue = data[field.name];
        const isEmpty = fieldValue === null || fieldValue === undefined || fieldValue === '';
        if (isEmpty) {
          throw new ValidationError(
            `Field '${field.label || field.name}' is required when '${condField}' is '${Array.isArray(condValue) ? condValue.join(' | ') : condValue}'.`,
            { [field.name]: [`Required when ${condField} = ${condValue}`] }
          );
        }
      }
    }

    // 5. Validate compare — cross-field comparison rules
    const compareRules = schema.compare ?? [];
    for (const rule of compareRules) {
      const leftRaw = data[rule.left];
      const rightRaw = data[rule.right];

      // Skip if either field is absent (presence is enforced by required/requiredIf)
      if (leftRaw === undefined || leftRaw === null || rightRaw === undefined || rightRaw === null) continue;

      // Resolve typed values for comparison
      const leftField = schema.fields.find(f => f.name === rule.left);
      const rightField = schema.fields.find(f => f.name === rule.right);
      const fieldType = leftField?.type ?? rightField?.type ?? 'string';

      let leftVal: number | string;
      let rightVal: number | string;

      if (fieldType === 'date' || fieldType === 'datetime') {
        leftVal = new Date(leftRaw as string).getTime();
        rightVal = new Date(rightRaw as string).getTime();
      } else if (fieldType === 'number') {
        leftVal = Number(leftRaw);
        rightVal = Number(rightRaw);
      } else {
        leftVal = String(leftRaw);
        rightVal = String(rightRaw);
      }

      let passed = true;
      switch (rule.op) {
        case 'gt':  passed = leftVal > rightVal;  break;
        case 'gte': passed = leftVal >= rightVal; break;
        case 'lt':  passed = leftVal < rightVal;  break;
        case 'lte': passed = leftVal <= rightVal; break;
        case 'eq':  passed = leftVal === rightVal; break;
        case 'neq': passed = leftVal !== rightVal; break;
      }

      if (!passed) {
        const defaultMsg = `Field '${rule.left}' must be ${rule.op} '${rule.right}'.`;
        throw new ValidationError(rule.errorMessage ?? defaultMsg);
      }
    }
  }
}
