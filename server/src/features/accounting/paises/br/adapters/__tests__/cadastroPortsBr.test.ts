/**
 * BE-INCR-PAIS-NA-BORDA-F5 P5 — adaptadores do BR para os cadastros: o sócio recebe por lucro ou por JCP, e o mapeamento
 * referencial existe só no escopo.
 */
import type { AccountingScope } from '../../../../../platform/public/accountingScope.types';
import { PartnerDistributionBr } from '../PartnerDistributionBr';
import { ReferentialMappingLookupBr } from '../ReferentialMappingLookupBr';

const scope = { ownerUserId: 'owner-1', unitId: 'unit-1', actorUserId: 'actor-1' } as unknown as AccountingScope;
const TX = { tx: true } as never;

describe('PartnerDistributionBr', () => {
  it.each([
    [false, false, false],
    [true, false, true],
    [false, true, true],
  ])('lucro %s, JCP %s → %s, lendo na tx recebida', async (lucro, jcp, esperado) => {
    const distribuicoes = { existsDoSocio: jest.fn(async () => lucro) };
    const alocacoes = { existsAlocacaoDoSocio: jest.fn(async () => jcp) };
    await expect(new PartnerDistributionBr(distribuicoes, alocacoes).hasDistribution('owner-1', 'p-1', TX)).resolves.toBe(esperado);
    expect(distribuicoes.existsDoSocio).toHaveBeenCalledWith('owner-1', 'p-1', TX);
    if (!lucro) expect(alocacoes.existsAlocacaoDoSocio).toHaveBeenCalledWith('owner-1', 'p-1', TX);
  });
});

describe('ReferentialMappingLookupBr', () => {
  it('existe só o que o repositório acha no escopo', async () => {
    const findById = jest.fn(async (_scope: AccountingScope, id: string) => (id === 'map-1' ? ({ id } as never) : null));
    const lookup = new ReferentialMappingLookupBr({ findById });
    await expect(lookup.exists(scope, 'map-1')).resolves.toBe(true);
    await expect(lookup.exists(scope, 'map-alheio')).resolves.toBe(false);
    expect(findById).toHaveBeenCalledWith(scope, 'map-alheio');
  });
});
