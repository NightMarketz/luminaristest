/**
 * BE-INCR-PAIS-NA-BORDA-F5 P5 — os códigos que o serviço confere são os da fonte de cada lista do BR.
 */
import type { AccountingScope } from '../../../../../platform/public/accountingScope.types';
import { CompanySignerService } from '../../../../services/CompanySignerService';
import { registrationVocabularyBr } from '../registrationVocabularyBr';

const scope = { ownerUserId: 'owner-1', unitId: 'unit-1', actorUserId: 'actor-1' } as unknown as AccountingScope;

describe('registrationVocabularyBr', () => {
  it('traz as listas vigentes do BR', () => {
    expect(registrationVocabularyBr.companyRegimes).toEqual(['MEI', 'SIMPLES', 'PRESUMIDO', 'REAL']);
    expect(registrationVocabularyBr.counterpartyRegimes).toEqual(['SIMPLES', 'MEI', 'PRESUMIDO', 'REAL', 'ARBITRADO', 'PF', 'COOPERATIVA', 'EXTERIOR']);
    // J930 (ECD, 19 códigos) e 0930 (ECF, 17): 001 e 940 só existem na primeira.
    const { signerQualifEcd: ecd, signerQualifEcf: ecf } = registrationVocabularyBr;
    expect([ecd.length, ecf.length]).toEqual([19, 17]);
    expect(ecd.filter((c) => !ecf.includes(c)).sort()).toEqual(['001', '940']);
  });

  it('signatário: código de uma tabela só é recusado na outra, e os dois erros saem juntos', async () => {
    const repo = { runTransaction: jest.fn() };
    const service = new CompanySignerService(repo as never, { canManageFiscalProfile: () => true } as never, {} as never, registrationVocabularyBr);
    const dados = { unitId: 'unit-1', nome: 'Maria', cpf: '52998224725', email: 'm@e.com', fone: '11987654321' };
    const codigo = { statusCode: 400, errorCode: 'QUALIFICACAO_SIGNATARIO_DESCONHECIDA' };

    const soEcf = await service.create(scope, { ...dados, qualifEcd: '940', qualifEcf: '940' }).catch((e: unknown) => e);
    expect(soEcf).toMatchObject(codigo);
    expect(Object.keys((soEcf as { details: object }).details)).toEqual(['qualifEcf']);
    // 305 não existe: a tabela do Manual da ECD (p. 202) prevalece sobre o exemplo da p. 200.
    const osDois = await service.update(scope, 's-1', { ...dados, qualifEcd: '305', qualifEcf: '888' }).catch((e: unknown) => e);
    expect(osDois).toMatchObject(codigo);
    expect(Object.keys((osDois as { details: object }).details)).toEqual(['qualifEcd', 'qualifEcf']);
    expect(repo.runTransaction).not.toHaveBeenCalled();
  });
});
