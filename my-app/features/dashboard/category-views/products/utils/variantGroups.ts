import type { DynamicRecord, ProductData } from '../hooks/useProductsData';

type Product = DynamicRecord<ProductData>;
export interface VariantLabels { color: string | null; size: string | null }
/** Nome do produto de origem e quantas variações dele estão na lista. */
export interface VariantGroup { name: string; count: number }

export const MAX_VARIANTS = 100;
export const MAX_LABELS = 20;
export const MAX_LABEL_LENGTH = 40;

const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() !== '' ? value.trim() : null);

/** Id do produto de origem do grupo, ou `null` para produto sem variação. */
export const variantGroupOf = (product: Product): string | null => text(product.data?.variantGroup);
export const labelsOf = (product: Product): VariantLabels => ({ color: text(product.data?.color), size: text(product.data?.size) });

/** A mesma régua do servidor (`ProductVariantService`): "Vermelho" e " vermelho " são a mesma cor. */
const keyOf = ({ color, size }: VariantLabels): string => JSON.stringify([color, size].map((v) => (v ? v.trim().toLocaleLowerCase('pt-BR') : null)));

/** Junta as variações sob o produto de origem, sem tirar o grupo da posição em que a ordenação o pôs. */
export function groupVariants(rows: Product[], all: Product[]): { rows: Product[]; groups: Map<string, VariantGroup> } {
  const members = new Map<string, Product[]>();
  rows.forEach((row) => {
    const id = variantGroupOf(row);
    if (id) members.set(id, [...(members.get(id) ?? []), row]);
  });

  const groups = new Map<string, VariantGroup>();
  members.forEach((list, id) => {
    const count = list.filter((row) => row.id !== id).length;
    const source = count > 0 ? all.find((row) => row.id === id) : undefined; // origem apagada: as variações ficam soltas
    if (source) groups.set(id, { name: String(source.data?.name ?? ''), count });
  });
  if (groups.size === 0) return { rows, groups };

  const placed = new Set<string>();
  const ordered: Product[] = [];
  rows.forEach((row) => {
    const id = variantGroupOf(row);
    if (!id || !groups.has(id)) {
      ordered.push(row);
    } else if (!placed.has(id)) {
      placed.add(id);
      const list = members.get(id) ?? [];
      ordered.push(...list.filter((m) => m.id === id), ...list.filter((m) => m.id !== id));
    }
  });
  return { rows: ordered, groups };
}

/** Prévia: quantos produtos o pedido cria e quantos já existem no grupo. Quem decide é o servidor. */
export function previewVariants(source: Product, all: Product[], colors: string[], sizes: string[]): { requested: number; toCreate: number; existing: number } {
  if (colors.length + sizes.length === 0) return { requested: 0, toCreate: 0, existing: 0 };
  const taken = new Set([source, ...all.filter((p) => variantGroupOf(p) === source.id && p.id !== source.id)].map((p) => keyOf(labelsOf(p))));
  const wanted = new Set<string>();
  (colors.length ? colors : [null]).forEach((color) => (sizes.length ? sizes : [null]).forEach((size) => wanted.add(keyOf({ color, size }))));
  let existing = 0;
  wanted.forEach((key) => { if (taken.has(key)) existing += 1; });
  return { requested: (colors.length || 1) * (sizes.length || 1), toCreate: wanted.size - existing, existing };
}
