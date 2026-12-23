import type { ScreenGrant } from '../models/TenantAccess.model';

/**
 * Gerador de sugestão de concessão por tela (F-UT-6, BRIEF §4.UT-1). Chamado só ao ligar tela e papel; nunca na
 * autorização da requisição, que lê só o que o papel gravou. O E7.6 de MODULOS-DE-PARCEIROS pluga a fonte real.
 */
export interface ScreenGrantSource {
  suggestFor(tenantUserId: string, screenKey: string): Promise<ScreenGrant[]>;
}

/** Fonte nula: nada a sugerir. É a ligada na Factory até o E7.6. */
export class NullScreenGrantSource implements ScreenGrantSource {
  public async suggestFor(_tenantUserId: string, _screenKey: string): Promise<ScreenGrant[]> {
    return [];
  }
}
