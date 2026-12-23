/**
 * CP-2 (BE-INCR-CADASTRO-PRODUTO) — leva os campos novos de `products` e `productUnits` a uma conta que já existia.
 *
 * Só chama o sync ADITIVO do preset: acrescenta campo, nunca muda tipo nem linha. Repetir não grava nada, e tabela que a
 * conta não tem é pulada. Roda de novo depois de cada PR que acrescenta campo a estas tabelas.
 */
import type { UserContext } from '../../../lib/authUtils';
import type { IDynamicTableWriteEffects } from './IDynamicTableWriteEffects';

/** O que este serviço usa do `PresetSyncService`. */
export interface PresetFieldSyncPort {
  syncInstalledTableFromPreset(user: UserContext, internalName: string): Promise<{ added: string[] }>;
}
export interface InstalledTableLookup {
  findTableByInternalName(userId: string, internalName: string): Promise<{ id: string } | null>;
}

export const PRODUCT_CATALOG_TABLES = ['products', 'productUnits'] as const;

export class ProductCatalogRolloutService {
  constructor(
    private readonly presets: PresetFieldSyncPort,
    private readonly tables: InstalledTableLookup,
    private readonly effects: Pick<IDynamicTableWriteEffects, 'afterStructureWrite'>,
  ) {}

  /** Campos acrescentados, por tabela; vazio quando a conta já está em dia. */
  async syncAccount(user: UserContext): Promise<Record<string, string[]>> {
    const synced: Record<string, string[]> = {};
    for (const table of PRODUCT_CATALOG_TABLES) {
      if (!(await this.tables.findTableByInternalName(user.userId, table))) continue;
      const { added } = await this.presets.syncInstalledTableFromPreset(user, table);
      if (added.length > 0) synced[table] = added;
    }
    if (Object.keys(synced).length > 0) await this.effects.afterStructureWrite(user.userId);
    return synced;
  }
}
