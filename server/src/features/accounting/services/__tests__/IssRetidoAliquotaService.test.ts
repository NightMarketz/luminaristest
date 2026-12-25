/** RETENCOES-FONTE item 25 (P2) — quando a alíquota do ISS retido para a emissão e quando não para. */
import { ValidationError } from '@/lib/errors';
import { resolveAccountingScopeInternal } from '../../../platform/public/resolveAccountingScopeInternal';
import type { DpsPayload } from '../../dtos/DpsPayloadDto';
import { ISS_RETIDO_ALIQUOTA_DIVERGENTE, IssRetidoAliquotaService } from '../IssRetidoAliquotaService';

const SCOPE = resolveAccountingScopeInternal({ userId: 'u1' }, 'unit-1');

const nota = (pAliq: string | undefined, over: { cTribNac?: string; dCompet?: string; tpRetISSQN?: number; opSimpNac?: number; regApTribSN?: number } = {}) => {
  const { cTribNac = '060101', dCompet = '2026-11-10', tpRetISSQN = 2, opSimpNac = 3, regApTribSN = 1 } = over;
  return {
    cTribNac,
    payload: {
      infDPS: { dCompet, prest: { regTrib: { opSimpNac, regApTribSN } }, valores: { trib: { tribMun: { tpRetISSQN, pAliq } } } },
    } as unknown as DpsPayload,
  };
};
const calculo = (issRetencao: string | null, regra = 'NORMAL') => ({
  regra, mesReferencia: '2026-10', atividades: [{ natureza: 'SERVICO', cTribNac: '060101', issRetencao }],
});
function montar(resultado: unknown = calculo('3.4320')) {
  const aliquotas = jest.fn(async () => {
    if (resultado instanceof Error) throw resultado;
    return resultado;
  });
  return { aliquotas, svc: new IssRetidoAliquotaService(aliquotas as never) };
}

describe('IssRetidoAliquotaService', () => {
  it('divergente: para, com o código e os dois números na mensagem e nos detalhes', async () => {
    const { svc } = montar();
    const erro = await svc.exigirLiberacao(SCOPE, [nota('5.00')]).then(() => null, (e: unknown) => e as ValidationError);
    expect(erro).toBeInstanceOf(ValidationError);
    expect(erro).toMatchObject({ errorCode: ISS_RETIDO_ALIQUOTA_DIVERGENTE });
    expect(erro?.message).toMatch(/5,00%.*3,4320%.*2026-10/);
    expect(erro?.details).toMatchObject({
      divergenciasAliquotaIss: [{ cTribNac: '060101', competencia: '2026-11', aliquotaNota: '5.00', aliquotaEfetiva: '3.4320', mesReferencia: '2026-10' }],
    });
  });

  it('motivo escrito libera e volta aparado; motivo em branco não libera', async () => {
    const { svc } = montar();
    await expect(svc.exigirLiberacao(SCOPE, [nota('5.00')], { motivo: '   ' })).rejects.toMatchObject({ errorCode: ISS_RETIDO_ALIQUOTA_DIVERGENTE });
    expect(await svc.exigirLiberacao(SCOPE, [nota('5.00')], { motivo: ' orientação do contador ' })).toEqual([
      expect.objectContaining({ aliquotaNota: '5.00', aliquotaEfetiva: '3.4320', motivo: 'orientação do contador' }),
    ]);
  });

  it.each([
    ['arredondada', '3.4367', '3.44'],
    ['cortada', '3.4367', '3.43'],
    ['igual', '3.4300', '3.43'],
  ])('mesma alíquota %s na nota não para', async (_nome, calculada, pAliq) => {
    expect(await montar(calculo(calculada)).svc.divergencias(SCOPE, [nota(pAliq)])).toEqual([]);
  });

  it('um centésimo de ponto de diferença já para', async () => {
    expect(await montar(calculo('3.4300')).svc.divergencias(SCOPE, [nota('3.44')])).toHaveLength(1);
  });

  it('mês de início: 2% não para, mesmo sem linha do serviço no cálculo; 5% para', async () => {
    for (const r of [calculo('2.0000', 'INICIO_ATIVIDADE'), { ...calculo(null, 'INICIO_ATIVIDADE'), atividades: [] }]) {
      const { svc } = montar(r);
      expect(await svc.exigirLiberacao(SCOPE, [nota('2.00')])).toEqual([]);
      await expect(svc.exigirLiberacao(SCOPE, [nota('5.00')])).rejects.toMatchObject({ errorCode: ISS_RETIDO_ALIQUOTA_DIVERGENTE });
    }
  });

  it('cálculo impossível (falta cadastro ou serviço sem ISS) também pede motivo e diz por quê', async () => {
    const semReceita = montar(new ValidationError('Informe a receita de 2026-05.')).svc;
    await expect(semReceita.exigirLiberacao(SCOPE, [nota('3.43')])).rejects.toThrow(/não conseguiu calcular.*Informe a receita de 2026-05/);
    const semIss = montar(calculo(null)).svc;
    expect(await semIss.divergencias(SCOPE, [nota('3.43')])).toEqual([expect.objectContaining({ aliquotaEfetiva: null, detalhe: expect.stringMatching(/sem parcela de ISS/) })]);
  });

  it('falha que não é de cadastro sobe como está', async () => {
    await expect(montar(new Error('banco fora')).svc.divergencias(SCOPE, [nota('3.43')])).rejects.toThrow('banco fora');
  });

  it.each([
    ['sem retenção', { tpRetISSQN: 1 }],
    ['MEI', { opSimpNac: 2 }],
    ['regime normal', { opSimpNac: 1 }],
    ['ISS fora do Simples', { regApTribSN: 2 }],
  ])('%s: não consulta nem para', async (_nome, over) => {
    const { svc, aliquotas } = montar();
    expect(await svc.divergencias(SCOPE, [nota('5.00', over)])).toEqual([]);
    expect(aliquotas).not.toHaveBeenCalled();
  });

  it('consulta uma vez por mês de prestação e compara cada serviço com o seu', async () => {
    const { svc, aliquotas } = montar({
      ...calculo('3.4320'),
      atividades: [{ natureza: 'SERVICO', cTribNac: '060101', issRetencao: '3.4320' }, { natureza: 'SERVICO', cTribNac: '010101', issRetencao: '2.7900' }],
    });
    const d = await svc.divergencias(SCOPE, [nota('3.43'), nota('3.43', { cTribNac: '010101' }), nota('3.43', { dCompet: '2026-12-01' })]);
    expect(d.map((x) => [x.cTribNac, x.aliquotaEfetiva])).toEqual([['010101', '2.7900']]);
    expect(aliquotas.mock.calls).toEqual([[SCOPE, '2026-11'], [SCOPE, '2026-12']]);
  });
});
