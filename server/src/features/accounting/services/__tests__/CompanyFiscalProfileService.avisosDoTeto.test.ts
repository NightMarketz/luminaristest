/**
 * MONTADOR-UNICO item 7 (F-PBA-5): os avisos do teto no perfil fiscal leem a elegibilidade, com os mesmos textos.
 * O cálculo do teto é do PresumidoTetoService (testado lá); aqui ele é falso.
 */
import { CompanyFiscalProfileService } from '../CompanyFiscalProfileService';
import type { AccountingScope } from '../../../platform/public/accountingScope.types';
import type { TetoPresumidoResultado } from '../../models/presumidoTeto';
import { legalParamsSemente } from '@test/helpers/legalParams';

const scope = { ownerUserId: 'u1', actorUserId: 'u1', unitId: 'unit-1', ledgerCode: 'DEFAULT', baseCurrencyCode: 'BRL', timeZone: 'America/Sao_Paulo' } as AccountingScope;

type Perfil = { regime: string | null; lucroRealObrigatorio: boolean | null };
type ComAvisos = { avisosDoTeto(s: AccountingScope, ano: number, view: Perfil): Promise<string[]> };

function build(situacao: TetoPresumidoResultado['situacao'], avisos: string[] = []) {
  const avaliar = jest.fn(async () => ({ situacao, receitaUsadaCents: 78_000_000_01n, limiteCents: 78_000_000_00n, mesesConsiderados: 12, fonte: 'DECLARADA', avisos }) as TetoPresumidoResultado);
  const nada = {} as never;
  const svc = new CompanyFiscalProfileService(nada, nada, nada, nada, nada, nada, nada, nada, legalParamsSemente, nada, { avaliar }, { companyRegimes: ['MEI', 'SIMPLES', 'PRESUMIDO', 'REAL'] });
  const avisosDe = (regime: string | null, lucroRealObrigatorio: boolean | null = null) =>
    (svc as unknown as ComAvisos).avisosDoTeto(scope, 2026, { regime, lucroRealObrigatorio });
  return { avisosDe, avaliar };
}

const AVISO_REAL =
  'lucroRealObrigatorio = false, mas a receita total de 2025 passou do teto do Presumido — a empresa é obrigada ao Lucro Real (Lei 9.718/1998 art. 14 I) e o código de receita do DARF é o 0220, não o 3373.';

describe('avisosDoTeto (item 7)', () => {
  it.each(['EXCEDIDO', 'NAO_CONFERIDO', 'DENTRO'] as const)('PRESUMIDO %s: devolve todos os avisos do teto, sem mudar o texto', async (situacao) => {
    const avisos = [`aviso ${situacao}`, 'receita do razão diverge da declarada'];
    const { avisosDe, avaliar } = build(situacao, avisos);
    expect(await avisosDe('PRESUMIDO')).toEqual(avisos);
    expect(avaliar).toHaveBeenCalledWith(scope, 2026);
  });

  it('REAL com lucroRealObrigatorio = false e teto EXCEDIDO: avisa o código de receita 0220', async () => {
    expect(await build('EXCEDIDO', ['aviso do teto']).avisosDe('REAL', false)).toEqual([AVISO_REAL]);
  });

  it.each(['NAO_CONFERIDO', 'DENTRO', 'NAO_SE_APLICA'] as const)('REAL com lucroRealObrigatorio = false e teto %s: sem aviso', async (situacao) => {
    expect(await build(situacao, ['aviso do teto']).avisosDe('REAL', false)).toEqual([]);
  });

  it.each([
    ['REAL', true],
    ['REAL', null],
    ['MEI', null],
    ['SIMPLES', false],
    [null, null],
  ] as const)('regime %s com lucroRealObrigatorio = %s: nem lê o teto', async (regime, obrigatorio) => {
    const { avisosDe, avaliar } = build('EXCEDIDO', ['aviso do teto']);
    expect(await avisosDe(regime, obrigatorio)).toEqual([]);
    expect(avaliar).not.toHaveBeenCalled();
  });
});
