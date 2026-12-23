/**
 * BE-INCR-CICLO-FISCAL PR-1 (BRIEF itens 7 a 9) — os adaptadores das famílias: o que cada um pede ao serviço dono, o que
 * guarda da prévia e qual erro nomeado vira pré-requisito.
 */
import { ConflictError, ValidationError } from '@/lib/errors';
import { ParametroLegalAusenteError } from '@/features/legalParameters/models/legalParameter';
import type { OccurrenceRef } from '../../../../ports/ObligationHandlerPort';
import { resolveAccountingScopeInternal } from '../../../../../platform/public/resolveAccountingScopeInternal';
import { apurarAjusteAnual } from '../../../../models/taxAssessmentCalcAnual';
import { apurarRealTrimestral } from '../../../../models/taxAssessmentCalc';
import { IbsCbsObrigacaoAdapter } from '../obrigacoes/IbsCbsObrigacaoAdapter';
import { SimplesObrigacaoAdapter } from '../obrigacoes/SimplesObrigacaoAdapter';
import { X7ObrigacaoAdapter } from '../obrigacoes/X7ObrigacaoAdapter';
import { MODO_PIS_COFINS } from '../../../../models/pisCofinsCalc';
import { X8ObrigacaoAdapter } from '../obrigacoes/X8ObrigacaoAdapter';

const semUso = { previewPeloSistema: jest.fn(), recalcularPeloSistema: jest.fn(), confirmarPeloSistema: jest.fn(), reconcileProvisaoPeloSistema: jest.fn(), estornarEstimadasPeloSistema: jest.fn() };
const repo = { findConfirmedByYear: jest.fn(), findMany: jest.fn() };
const mit = { findByYear: jest.fn() };

const scope = resolveAccountingScopeInternal({ userId: 'pj' }, 'un-1');
const ocorrencia = (obligation: string, period: string): OccurrenceRef => ({ id: 'o', obligation, period, fiscalYear: Number(period.slice(0, 4)), dueDate: '2026-12-21', informedInput: null });
const linha = (base: string, devido: string, aPagar: string) => ({ baseCents: base, devidoCents: devido, aPagarCents: aPagar });
const SHA = 'a'.repeat(64);

describe('X7 (IRPJ e CSLL)', () => {
  const previa = { irpj: linha('800', '120', '100'), csll: linha('1200', '108', '90'), provisaoContasConfiguradas: true, avisos: [] as string[], retencoesSugeridas: [] as unknown[], parametrosSha256: SHA, tetoExcedido: false };
  const montar = (over: object = {}) => {
    const previewPeloSistema = jest.fn().mockResolvedValue({ ...previa, ...over });
    return { previewPeloSistema, x7: new X7ObrigacaoAdapter({ ...semUso, previewPeloSistema }, repo, mit) };
  };

  it('trimestre: só o tributo da ocorrência, sem modo mensal', async () => {
    const { x7, previewPeloSistema } = montar();
    const r = await x7.preview(scope, ocorrencia('DARF_CSLL', '2026-T03'));
    expect(previewPeloSistema).toHaveBeenCalledWith(scope, { unitId: 'un-1', anoCalendario: 2026, periodo: 'T03', deducoes: [] });
    expect(r).toMatchObject({ prerequisites: [], preview: { taxes: { CSLL: { baseCents: '1200', dueCents: '108', payableCents: '90' } }, parametersSha256: SHA, notices: [] } });
    expect(Object.keys(r.preview.taxes)).toEqual(['CSLL']);
  });

  it('estimativa mensal: calcula pela receita bruta e avisa que o modo foi presumido; o ajuste anual não', async () => {
    const { x7, previewPeloSistema } = montar();
    const mensal = await x7.preview(scope, ocorrencia('DARF_IRPJ', '2026-A05'));
    expect(previewPeloSistema).toHaveBeenLastCalledWith(scope, expect.objectContaining({ periodo: 'A05', modoMensal: 'RECEITA_BRUTA' }));
    expect(mensal.preview.notices).toEqual([expect.objectContaining({ code: 'MODO_MENSAL_PRESUMIDO', blocking: true })]);
    const anual = await x7.preview(scope, ocorrencia('DARF_IRPJ', '2026-A00'));
    expect(previewPeloSistema.mock.lastCall[1]).not.toHaveProperty('modoMensal');
    expect(anual.preview.notices).toEqual([]);
  });

  it('teto do Presumido e contas da provisão viram pré-requisito, com a prévia mantida', async () => {
    const r = await montar({ tetoExcedido: true, provisaoContasConfiguradas: false }).x7.preview(scope, ocorrencia('DARF_IRPJ', '2026-T01'));
    expect(r.prerequisites.map((p) => p.code)).toEqual(['TETO_PRESUMIDO_EXCEDIDO', 'PROVISION_ACCOUNTS_MISSING']);
    expect(r.prerequisites[0].detail).toContain('2025');
    expect(r.preview.taxes.IRPJ.payableCents).toBe('100');
  });

  it('avisos: o código que abre o texto, senão o genérico; a retenção esquecida bloqueia, e só a do tributo aparece', async () => {
    const { x7 } = montar({
      avisos: ['HOSPITALAR_REQUISITO_AUSENTE: falta o alvará.', 'IRPJ: ajuste abaixo do provisionado.'],
      retencoesSugeridas: [{ tributo: 'IRPJ', tipo: 'IRRF', valorCents: '1550', jaDeduzidoCents: '0', ids: [] }, { tributo: 'CSLL', tipo: 'CSLL_RETIDA', valorCents: '10', jaDeduzidoCents: '0', ids: [] }],
    });
    const { preview } = await x7.preview(scope, ocorrencia('DARF_IRPJ', '2026-T01'));
    expect(preview.notices).toEqual([
      { code: 'HOSPITALAR_REQUISITO_AUSENTE', detail: 'falta o alvará.', blocking: false },
      { code: 'AVISO_DA_APURACAO', detail: 'IRPJ: ajuste abaixo do provisionado.', blocking: false },
      { code: 'RETENCAO_NAO_INFORMADA', detail: expect.stringMatching(/15,50 de IRPJ/), blocking: true },
    ]);
  });

  it('unidade: a da última confirmação de IRPJ/CSLL, sem olhar as de PIS/Cofins', async () => {
    const em = (tributo: string, unitId: string, dia: string) => ({ tributo, unitId, confirmedAt: new Date(`2026-${dia}T12:00:00Z`) });
    const findConfirmedByYear = jest.fn().mockResolvedValue([em('IRPJ', 'velha', '04-20'), em('CSLL', 'nova', '07-20'), em('PIS', 'outra', '08-20')]);
    const x7 = new X7ObrigacaoAdapter(semUso, { ...repo, findConfirmedByYear }, mit);
    expect(await x7.lastConfirmedUnit('pj', 2026)).toBe('nova');
    expect(findConfirmedByYear).toHaveBeenCalledWith('pj', 2026);
    expect(await new X8ObrigacaoAdapter(semUso, { ...repo, findConfirmedByYear }, mit, semUso).lastConfirmedUnit('pj', 2026)).toBe('outra');
    findConfirmedByYear.mockResolvedValue([]);
    expect(await x7.lastConfirmedUnit('pj', 2026)).toBeNull();
  });
});

it('X8: a competência vira M11 e só o tributo da ocorrência sai', async () => {
  const previewPeloSistema = jest.fn().mockResolvedValue({
    pis: linha('1000', '7', '5'), cofins: linha('1000', '30', '28'), provisaoContasConfiguradas: false, avisos: ['ajustes não informados: a base tributa toda a receita.'],
    retencoesSugeridas: [{ tributo: 'PIS', valorCents: '2', ids: [] }], parametrosSha256: SHA,
  });
  const r = await new X8ObrigacaoAdapter({ ...semUso, previewPeloSistema }, repo, mit, semUso).preview(scope, ocorrencia('COFINS', '2026-11'));
  expect(previewPeloSistema).toHaveBeenCalledWith(scope, expect.objectContaining({ anoCalendario: 2026, periodo: 'M11', ajustesBase: [], outrosCreditos: [], retencoes: [] }));
  expect(r).toMatchObject({ prerequisites: [{ code: 'PROVISION_ACCOUNTS_MISSING' }], preview: { taxes: { COFINS: { payableCents: '28' } }, notices: [{ code: 'AVISO_DA_APURACAO', blocking: false }] } });
});

it.each([
  ['não cumulativo, sem o saldo credor do mês anterior', 'NAO_CUMULATIVO' as const, [], true],
  ['não cumulativo, com o saldo lido ou informado, mesmo zero', 'NAO_CUMULATIVO' as const, [{ codigo: 'SALDO_CREDOR_ANTERIOR' }], false],
  ['cumulativo, que não tem crédito', 'CUMULATIVO' as const, [], false],
])('X8 %s: o aviso que trava só no 1º caso', async (_caso, modalidade, memoria, trava) => {
  const t = { ...linha('1000', '7', '5'), modo: MODO_PIS_COFINS[modalidade], memoria };
  const previewPeloSistema = jest.fn().mockResolvedValue({ pis: t, cofins: t, provisaoContasConfiguradas: true, avisos: [], retencoesSugeridas: [], parametrosSha256: SHA });
  const { preview } = await new X8ObrigacaoAdapter({ ...semUso, previewPeloSistema }, repo, mit, semUso).preview(scope, ocorrencia('PIS', '2026-11'));
  expect(preview.notices).toEqual(trava ? [expect.objectContaining({ code: 'SALDO_CREDOR_NAO_INFORMADO', blocking: true })] : []);
});

describe('IBS e CBS', () => {
  const previa = { status: 'CALCULATED', warnings: [], saldoCents: '500', saldoARecolherCents: '300', documentosSemGrupo: 0, parametrosSha256: SHA };
  const montar = (over: object) => {
    const previewPeloSistema = jest.fn().mockResolvedValue({ ...previa, ...over });
    return { previewPeloSistema, adapter: new IbsCbsObrigacaoAdapter({ ...semUso, previewPeloSistema }, { findMany: jest.fn() }) };
  };

  it('o a pagar já vem sem o split extinto, e não há base única', async () => {
    const { adapter, previewPeloSistema } = montar({});
    const r = await adapter.preview(scope, ocorrencia('CBS', '2027-03'));
    expect(previewPeloSistema).toHaveBeenCalledWith(scope, { unitId: 'un-1', anoCalendario: 2027, mes: 3, tributo: 'CBS' });
    expect(r).toMatchObject({ prerequisites: [], preview: { taxes: { CBS: { baseCents: null, dueCents: '500', payableCents: '300' } }, notices: [] } });
  });

  it('alíquota provisória ⇒ CBS_REFERENCIA_PROVISORIA; documento sem grupo ⇒ aviso que bloqueia', async () => {
    const { adapter } = montar({ status: 'CALCULATED_PROVISIONAL', warnings: [{ code: 'X', message: 'aguarda o Senado' }], documentosSemGrupo: 2 });
    const r = await adapter.preview(scope, ocorrencia('CBS', '2027-01'));
    expect(r.prerequisites).toEqual([{ code: 'CBS_REFERENCIA_PROVISORIA', detail: 'aguarda o Senado' }]);
    expect(r.preview.notices).toEqual([expect.objectContaining({ code: 'DOCUMENTOS_SEM_GRUPO', blocking: true })]);
  });
});

it('Simples: a prévia é o espelho do DAS e o passo que falta é da pessoa; só o alerta que impede o registro bloqueia', async () => {
  const calcularPeloSistema = jest.fn().mockResolvedValue({
    mei: false, receitaCents: '1000000', totalCents: '60000', parametrosSha256: SHA,
    alertas: [{ codigo: 'RBT12_INCOMPLETO', detalhe: 'faltam meses', severity: 'error' }, { codigo: 'SEM_NCM', detalhe: 'produto sem NCM', severity: 'warning' }],
  });
  const r = await new SimplesObrigacaoAdapter({ calcularPeloSistema, provisionarEstimativaPeloSistema: jest.fn(), reconcileProvisaoPeloSistema: jest.fn(), estornarEstimadasPeloSistema: jest.fn() }, { findUltimaConfirmadaDaPj: jest.fn() }).preview(scope, ocorrencia('DAS', '2026-11'));
  expect(calcularPeloSistema).toHaveBeenCalledWith(scope, '2026-11');
  expect(r.humanStep).toBe('Transmita o PGDAS-D até 21/12/2026 e registre o DAS.');
  expect(r.preview.taxes).toEqual({ DAS: { baseCents: '1000000', dueCents: '60000', payableCents: '60000' } });
  expect(r.preview.notices.map((n) => [n.code, n.blocking])).toEqual([['RBT12_INCOMPLETO', true], ['SEM_NCM', false]]);
});

it('MEI: valor fixo, sem base, e o passo é a guia do PGMEI', async () => {
  const calcularPeloSistema = jest.fn().mockResolvedValue({ mei: true, receitaCents: '1000000', totalCents: '8705', parametrosSha256: SHA, alertas: [] });
  const r = await new SimplesObrigacaoAdapter({ calcularPeloSistema, provisionarEstimativaPeloSistema: jest.fn(), reconcileProvisaoPeloSistema: jest.fn(), estornarEstimadasPeloSistema: jest.fn() }, { findUltimaConfirmadaDaPj: jest.fn() }).preview(scope, ocorrencia('DAS', '2026-11'));
  expect(r.preview.taxes).toEqual({ DAS: { baseCents: null, dueCents: '8705', payableCents: '8705' } });
  expect(r.humanStep).toBe('Emita a guia do MEI no PGMEI, pague até 21/12/2026 e registre o DAS.');
});

it('Simples, item 17b: a estimada vai pelo valor da prévia, na ocorrência dela; o acerto é na unidade do DAS registrado', async () => {
  const provisionarEstimativaPeloSistema = jest.fn().mockResolvedValue(undefined);
  const reconcileProvisaoPeloSistema = jest.fn().mockResolvedValue(undefined);
  const findUltimaConfirmadaDaPj = jest.fn().mockResolvedValue({ id: 'ap-1', unitId: 'un-das', provisaoEntryId: null });
  const adapter = new SimplesObrigacaoAdapter({ calcularPeloSistema: jest.fn(), provisionarEstimativaPeloSistema, reconcileProvisaoPeloSistema, estornarEstimadasPeloSistema: jest.fn() }, { findUltimaConfirmadaDaPj });
  const oc = ocorrencia('DAS', '2026-11');
  await adapter.provisionEstimate(scope, oc, { taxes: { DAS: { baseCents: '1', dueCents: '60000', payableCents: '60000' } }, parametersSha256: SHA, notices: [], calculatedAt: '' });
  expect(provisionarEstimativaPeloSistema).toHaveBeenCalledWith(scope, oc.id, '2026-11', 60_000n);
  await adapter.settleProvision(scope, oc);
  expect(reconcileProvisaoPeloSistema).toHaveBeenCalledWith({ ...scope, unitId: 'un-das' }, '2026-11');
  expect(await adapter.ownRecordState(scope.ownerUserId, oc)).toEqual({ sourceType: 'simples_apuracao', sourceId: 'ap-1', provisionPending: true });
});

describe('erro do serviço dono → pré-requisito', () => {
  const { toPrerequisite } = new X8ObrigacaoAdapter(semUso, repo, mit, semUso);
  const lancado = (fn: () => unknown): unknown => {
    try {
      return fn();
    } catch (e) {
      return e;
    }
  };

  it.each([
    ['LEGAL_PARAMETER_MISSING', new ParametroLegalAusenteError('PIS_COFINS', '2026-11-30')],
    ['PREVIOUS_PERIOD_PENDING', new ConflictError('confirme M10/2026', 'TAX_ASSESSMENT_ORDER')],
    ['PREVIOUS_PERIOD_PENDING', new ConflictError('confirme na ordem', 'IBS_CBS_ASSESSMENT_ORDER')],
    ['TETO_PRESUMIDO_EXCEDIDO', new ValidationError('teto', null, 'PRESUMIDO_TETO_EXCEDIDO')],
    // Os dois lançados pelo próprio cálculo, para o código não se perder se a mensagem mudar.
    ['LALUR_PARTE_B', lancado(() => apurarRealTrimestral({ parteBFechada: false } as never))],
    ['LALUR_PARTE_B', lancado(() => apurarAjusteAnual({ parteBFechada: false } as never))],
    ['PREVIOUS_PERIOD_PENDING', lancado(() => apurarAjusteAnual({ parteBFechada: true, ano: 2026, tributo: 'IRPJ', meses: [], perfil: { inicioAtividadeEm: null, encerramentoAtividadeEm: null } } as never))],
  ])('%s', (code, error) => {
    expect(toPrerequisite(error)).toEqual({ code, detail: (error as Error).message });
  });

  it('erro sem nome conhecido não é pré-requisito', () => {
    expect(toPrerequisite(new Error('banco fora do ar'))).toBeNull();
    expect(toPrerequisite(new ValidationError('perfil incompleto'))).toBeNull();
  });
});
