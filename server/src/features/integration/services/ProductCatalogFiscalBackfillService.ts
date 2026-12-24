/**
 * CP-20 (BE-INCR-CADASTRO-PRODUTO) — passa código de barras e unidade do perfil fiscal para o cadastro do produto.
 *
 * Regra única: o repasse **nunca muda o que a nota imprimiria**. O perfil só fica vazio quando o cadastro, lido pela mesma
 * função da emissão, dá o mesmo valor. Diferente nos dois lados: nada muda e a linha sai como `DIVERGENTE`.
 *
 * Cada campo é uma transação (cadastro e perfil juntos) com conferência do valor lido. `onLine` recebe a linha **antes** da
 * escrita: se o processo cair no meio, o relatório já tem o que desfazer, e `undo` só mexe no que ainda vale o que o
 * repasse gravou.
 */
import type { Prisma } from 'generated/prisma';
import type { UserContext } from '../../../lib/authUtils';
import { AppError } from '../../../lib/errors';
import { isValidGtin } from '../../../lib/gtin';
import type { AccountingScope } from '../../accounting/public/accountingScope.types';
import { itemDoCatalogo } from '../../accounting/public/nfeItemCatalogo';
import { resolveAccountingScopeInternal } from '../../accounting/public/resolveAccountingScopeInternal';
import type { DynamicTableReader } from '../../dynamicTables/public/DynamicTableReader';
import type { IDynamicTableWriteEffects } from './IDynamicTableWriteEffects';

/** Campo do perfil fiscal → campo do cadastro. */
const CATALOG_FIELD = { cEan: 'barcode', uCom: 'unitOfMeasure' } as const;
export type ProfileField = keyof typeof CATALOG_FIELD;

export interface Change {
  before: string | null;
  after: string | null;
}
export type BackfillStatus =
  | 'REPASSADO' // o cadastro responde pelo valor e o perfil ficou vazio
  | 'DIVERGENTE' // valores diferentes nos dois lados
  | 'USO_INTERNO' // mesmo código, mas de circulação restrita: vazio, a nota passaria a dizer SEM GTIN
  | 'RECUSADO' // o cadastro não aceitou o valor (`reason`)
  | 'SEM_PRODUTO'; // o perfil aponta para produto que não existe mais
export interface BackfillLine {
  userId: string;
  productRef: string;
  product: string | null;
  field: ProfileField;
  status: BackfillStatus;
  profile: Change;
  catalog: Change;
  reason?: string;
}
export type AccountResult = { skipped: 'SEM_TABELA' | 'SEM_CAMPOS' } | { lines: BackfillLine[] };
export interface UndoLine extends BackfillLine {
  undo: 'DEVOLVIDO' | 'MANTIDO';
}

export interface ProductProfilePort {
  listByOwner(scope: AccountingScope): Promise<Array<{ productRef: string } & Record<ProfileField, string | null>>>;
  swapCatalogField(scope: AccountingScope, productRef: string, field: ProfileField, from: string | null, to: string | null, tx: Prisma.TransactionClient): Promise<boolean>;
}
export interface ProductWritePort {
  updateTableData(user: UserContext, dataId: string, dto: { data: Record<string, unknown> }, options: { tx: Prisma.TransactionClient }): Promise<unknown>;
}
type RunInTransaction = <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) => Promise<T>;

const text = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null);
const changed = (c: Change) => c.before !== c.after;
const untouched = (value: string | null): Change => ({ before: value, after: value });

/** O valor lido antes da transação já não é o de agora: desfaz a transação daquela linha. */
class ChangedMeanwhile extends Error {}

export class ProductCatalogFiscalBackfillService {
  constructor(
    private readonly reader: DynamicTableReader,
    private readonly products: ProductWritePort,
    private readonly profiles: ProductProfilePort,
    private readonly runInTransaction: RunInTransaction,
    private readonly effects: Pick<IDynamicTableWriteEffects, 'afterDataWrite'>,
  ) {}

  async runAccount(user: UserContext, options: { dryRun: boolean; onLine?: (line: BackfillLine) => void }): Promise<AccountResult> {
    const table = await this.reader.tableOf(user.userId, 'products');
    if (!table) return { skipped: 'SEM_TABELA' };
    // Sem o campo no esquema o motor descartaria o valor em silêncio, e o perfil ficaria vazio à toa.
    const names = new Set((table.schema as unknown as { fields: Array<{ name: string }> }).fields.map((f) => f.name));
    if (!Object.values(CATALOG_FIELD).every((name) => names.has(name))) return { skipped: 'SEM_CAMPOS' };

    const scope = resolveAccountingScopeInternal({ userId: user.userId }, '');
    const taken = new Set<string>(); // códigos que este repasse já deu a um produto (na simulação eles não estão no banco)
    const lines: BackfillLine[] = [];
    for (const profile of await this.profiles.listByOwner(scope)) {
      for (const field of ['cEan', 'uCom'] as const) {
        const value = profile[field];
        if (value === null) continue;
        const row = await this.reader.rowIn(table, profile.productRef);
        const base = { userId: user.userId, productRef: profile.productRef, product: text(row?.data.name), field };
        if (!row) {
          lines.push({ ...base, status: 'SEM_PRODUTO', profile: untouched(value), catalog: untouched(null) });
          continue;
        }
        const current = text(row.data[CATALOG_FIELD[field]]);
        const fills = current === null && (field === 'uCom' || isValidGtin(value));
        if (fills && field === 'cEan' && (taken.has(value) || (await this.reader.rowsByField(table, 'barcode', value)).length > 0)) {
          lines.push({ ...base, status: 'RECUSADO', profile: untouched(value), catalog: untouched(null), reason: 'código de barras já usado em outro produto' });
          continue;
        }
        let line = plan(base, value, current, fills ? value : current);
        if (!options.dryRun && (changed(line.catalog) || changed(line.profile))) {
          options.onLine?.(line);
          line = await this.write(user, scope, table, line);
        }
        if (fills && field === 'cEan' && line.status !== 'RECUSADO') taken.add(value);
        lines.push(line);
      }
    }
    if (!options.dryRun && lines.some((l) => changed(l.catalog))) this.effects.afterDataWrite(user.userId);
    if (!options.dryRun) lines.filter((l) => !changed(l.catalog) && !changed(l.profile)).forEach((l) => options.onLine?.(l));
    return { lines };
  }

  /** Devolve o perfil e depois o cadastro, só onde ainda vale o que o repasse gravou. */
  async undoAccount(user: UserContext, lines: readonly BackfillLine[]): Promise<UndoLine[]> {
    const table = await this.reader.tableOf(user.userId, 'products');
    const scope = resolveAccountingScopeInternal({ userId: user.userId }, '');
    const out: UndoLine[] = [];
    for (const line of lines.filter((l) => changed(l.profile) || changed(l.catalog))) {
      const campo = CATALOG_FIELD[line.field];
      try {
        await this.runInTransaction(async (tx) => {
          if (changed(line.profile) && !(await this.profiles.swapCatalogField(scope, line.productRef, line.field, line.profile.after, line.profile.before, tx))) {
            throw new ChangedMeanwhile();
          }
          if (!changed(line.catalog)) return;
          const row = table ? await this.reader.inTx(tx).rowIn(table, line.productRef) : null;
          // Editado depois do repasse: o valor novo é do dono do cadastro e fica.
          if (text(row?.data[campo]) !== line.catalog.after) return;
          await this.products.updateTableData(user, line.productRef, { data: { [campo]: line.catalog.before } }, { tx });
        });
        out.push({ ...line, undo: 'DEVOLVIDO' });
      } catch (e) {
        if (!(e instanceof ChangedMeanwhile)) throw e;
        out.push({ ...line, undo: 'MANTIDO' });
      }
    }
    if (out.length > 0) this.effects.afterDataWrite(user.userId);
    return out;
  }

  private async write(user: UserContext, scope: AccountingScope, table: { id: string }, line: BackfillLine): Promise<BackfillLine> {
    const campo = CATALOG_FIELD[line.field];
    try {
      await this.runInTransaction(async (tx) => {
        const row = await this.reader.inTx(tx).rowIn(table, line.productRef);
        if (!row || text(row.data[campo]) !== line.catalog.before) throw new ChangedMeanwhile();
        if (changed(line.catalog)) await this.products.updateTableData(user, line.productRef, { data: { [campo]: line.catalog.after } }, { tx });
        if (changed(line.profile) && !(await this.profiles.swapCatalogField(scope, line.productRef, line.field, line.profile.before, line.profile.after, tx))) {
          throw new ChangedMeanwhile();
        }
      });
      return line;
    } catch (e) {
      const reason = e instanceof ChangedMeanwhile ? 'o cadastro ou o perfil mudou durante o repasse' : e instanceof AppError ? e.message : null;
      if (reason === null) throw e;
      return { ...line, status: 'RECUSADO', profile: untouched(line.profile.before), catalog: untouched(line.catalog.before), reason };
    }
  }
}

function plan(base: Pick<BackfillLine, 'userId' | 'productRef' | 'product' | 'field'>, value: string, before: string | null, after: string | null): BackfillLine {
  const printed = itemDoCatalogo({ cEan: null, uCom: null }, { [CATALOG_FIELD[base.field]]: after })[base.field];
  const same = printed === value;
  return {
    ...base,
    status: same ? 'REPASSADO' : after === value ? 'USO_INTERNO' : 'DIVERGENTE',
    profile: { before: value, after: same ? null : value },
    catalog: { before, after },
  };
}
