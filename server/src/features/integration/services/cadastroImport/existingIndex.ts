import { taxIdKey } from './formats';
import { foldText } from './columns';

/**
 * Índices do que já existe, montados uma vez: cada linha do arquivo consulta um `Map`, sem comparação par a par.
 * Quem chama lê o banco; aqui não há I/O.
 */
export interface ExistingRecord {
  id: string;
  data: Record<string, unknown>;
}

/** Código da planilha gravado por uma linha `COMMITTED` do mesmo tipo e dono, do mais novo para o mais antigo. */
export interface ExternalCodeEntry {
  externalCode: string;
  targetId: string;
}

export interface ExistingIndex {
  records: Map<string, Record<string, unknown>>;
  taxId: Map<string, Set<string>>;
  email: Map<string, Set<string>>;
  sku: Map<string, Set<string>>;
  barcode: Map<string, Set<string>>;
  externalCode: Map<string, string>;
  names: Set<string>;
}

const asText = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

function add(index: Map<string, Set<string>>, key: string, id: string): void {
  if (key === '') return;
  const ids = index.get(key);
  if (ids) ids.add(id);
  else index.set(key, new Set([id]));
}

/** `records` são só os vivos (sem os desativados). */
export function buildExistingIndex(records: ExistingRecord[], codes: ExternalCodeEntry[] = []): ExistingIndex {
  const index: ExistingIndex = {
    records: new Map(), taxId: new Map(), email: new Map(), sku: new Map(), barcode: new Map(),
    externalCode: new Map(), names: new Set(),
  };
  for (const { id, data } of records) {
    index.records.set(id, data);
    add(index.taxId, taxIdKey(asText(data.taxId)), id);
    add(index.email, asText(data.email).toLowerCase(), id);
    add(index.sku, asText(data.sku), id);
    add(index.barcode, asText(data.barcode), id);
    const name = foldText(asText(data.name));
    if (name) index.names.add(name);
  }
  for (const { externalCode, targetId } of codes) {
    const code = externalCode.trim();
    // Só casa com registro vivo; vale o mais novo.
    if (code && !index.externalCode.has(code) && index.records.has(targetId)) index.externalCode.set(code, targetId);
  }
  return index;
}

/** Unidade pelo nome exato; `null` quando duas unidades têm o mesmo nome (não há como escolher). */
export function buildUnitIndex(units: ExistingRecord[]): Map<string, string | null> {
  const index = new Map<string, string | null>();
  for (const { id, data } of units) {
    const name = asText(data.name);
    if (name) index.set(name, index.has(name) ? null : id);
  }
  return index;
}
