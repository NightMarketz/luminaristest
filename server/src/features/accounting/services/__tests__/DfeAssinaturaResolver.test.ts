import { PscAssinador } from '../../adapters/dfe/psc/PscAssinador';
import type { AccountingScope } from '../../../platform/public/accountingScope.types';
import { DfeAssinaturaResolver } from '../DfeAssinaturaResolver';

const scope: AccountingScope = { ownerUserId: 'dono', actorUserId: 'dono', unitId: 'u1', ledgerCode: 'DEFAULT', baseCurrencyCode: 'BRL', timeZone: 'America/Sao_Paulo' };
const PORTA = { capabilities: { assinaturaRemota: true } } as Parameters<DfeAssinaturaResolver['paraUnidade']>[1];

describe('DfeAssinaturaResolver — EN-4: o segredo não entra no DfeCallContext', () => {
  it('PSC: o contexto leva só a parte pública; o token fica no fechamento do assinador', async () => {
    const psc = {
      resolveForEmission: jest.fn().mockResolvedValue({
        ok: true,
        credencial: { pscProviderId: 'p', baseUrl: 'https://psc.teste/v0/', accessToken: 'token-secreto', titularCnpj: '11444777000161', certificadoPem: 'PEM', escopo: ['NFCE'] },
      }),
      registrarConsumo: jest.fn().mockResolvedValue(undefined),
    };
    const r = await new DfeAssinaturaResolver(psc, new PscAssinador()).paraUnidade(scope, PORTA);

    if (!r.ok || !r.assinatura) throw new Error('esperava a assinatura da unidade');
    expect(r.assinatura.credencial).toEqual({ titularCnpj: '11444777000161', certificadoPem: 'PEM', escopo: ['NFCE'] });
    expect(JSON.stringify({ ambiente: 'homologacao', assinatura: r.assinatura })).not.toContain('token-secreto');
  });
});
