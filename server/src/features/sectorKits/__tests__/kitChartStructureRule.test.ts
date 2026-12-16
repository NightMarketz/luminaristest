/**
 * PAIS-NA-BORDA F1, A′3 (R3.5): o que a regra de estrutura da ECD diz da `chartExtension` de cada versão publicada.
 * Só descreve a regra; não passa pela instalação. A fronteira do sectorKits não importa `accounting/paises/**`, então a regra
 * vem da factory, que é quem a compõe: é a mesma instância que o `PostingService` recebe.
 */
import { CANONICAL_ACCOUNTS, CANONICAL_ACCOUNTS_PRE_L8 } from '@/features/accounting/fixtures/ChartOfAccountsFixture';
import { KIT_REGISTRY } from '@/features/sectorKits/domain/registry';
import { ValidationError } from '@/lib/errors';
import { ecdChartStructureRule } from '@/lib/factory';

/** Publicadas sobre o plano de 3 níveis (literal de propósito: versão publicada é imutável). */
const VERSOES_PRE_L8 = [1, 2, 3, 4, 5];

/** Por versão: contas na extensão e quantas a regra recusa (fato 9 do brief). */
const TABELA: ReadonlyArray<{ versao: number; contas: number; recusadas: number }> = [
  { versao: 1, contas: 0, recusadas: 0 },
  { versao: 2, contas: 0, recusadas: 0 },
  { versao: 3, contas: 8, recusadas: 8 },
  { versao: 4, contas: 8, recusadas: 8 },
  { versao: 5, contas: 8, recusadas: 8 },
  { versao: 6, contas: 11, recusadas: 0 },
];

describe.each(Object.keys(KIT_REGISTRY))('kit %s × regra de estrutura da ECD', (kitKey) => {
  it('a tabela cobre todas as versões publicadas', () => {
    expect(KIT_REGISTRY[kitKey].map((k) => k.kitVersion)).toEqual(TABELA.map((t) => t.versao));
  });

  it.each(TABELA)('v$versao: $contas contas, $recusadas recusadas', async ({ versao, contas, recusadas }) => {
    const kit = KIT_REGISTRY[kitKey].find((k) => k.kitVersion === versao)!;
    const base = VERSOES_PRE_L8.includes(versao) ? CANONICAL_ACCOUNTS_PRE_L8 : CANONICAL_ACCOUNTS;
    const plano = new Map<string, { acceptsEntries: boolean }>(base.map((a) => [a.code, a]));
    const recusas: string[] = [];

    for (const conta of kit.chartExtension) {
      try {
        await ecdChartStructureRule.assertNewAccount(conta, async (code) => plano.get(code) ?? null);
        plano.set(conta.code, conta);
      } catch (error) {
        expect(error).toBeInstanceOf(ValidationError);
        recusas.push(conta.code);
      }
    }

    expect(kit.chartExtension).toHaveLength(contas);
    expect(recusas).toHaveLength(recusadas);
  });
});
