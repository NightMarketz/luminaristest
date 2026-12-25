import { assertTransition, autoConfirmBlock, canProvisionEstimate, dueStatusOf, NOTICE_BUSINESS_DAYS, OCCURRENCE_STATES, OCCURRENCE_TRANSITIONS, type AutoConfirmFacts } from '../complianceCycle';

describe('complianceCycle (CICLO-FISCAL PR-0, BRIEF §7)', () => {
  it('cada par de estados: a transição da tabela passa, a fora dela é 409 com o código nomeado', () => {
    for (const from of OCCURRENCE_STATES) {
      for (const to of OCCURRENCE_STATES) {
        const tentar = () => assertTransition(from, to, 'motivo');
        if (OCCURRENCE_TRANSITIONS[from].includes(to)) expect(tentar).not.toThrow();
        else expect(tentar).toThrow(expect.objectContaining({ statusCode: 409, errorCode: 'TAX_OBLIGATION_INVALID_TRANSITION' }));
      }
    }
  });

  it('de todo estado não final se dispensa, e só com motivo (vazio ou em branco ⇒ 400)', () => {
    for (const from of OCCURRENCE_STATES.filter((s) => s !== 'COMPLETED' && s !== 'WAIVED')) {
      expect(() => assertTransition(from, 'WAIVED', 'sem fato gerador')).not.toThrow();
      for (const semMotivo of [undefined, '', '   ']) {
        expect(() => assertTransition(from, 'WAIVED', semMotivo)).toThrow(expect.objectContaining({ statusCode: 400 }));
      }
    }
  });

  it('de um estado final só se volta ao começo (desfazer a marcação)', () => {
    for (const from of ['COMPLETED', 'WAIVED'] as const) expect(OCCURRENCE_TRANSITIONS[from]).toEqual(['EXPECTED']);
  });

  it('a declaração sem prévia chega ao arquivo e à pessoa sem passar por PREVIEW_CALCULATED (itens 14 e 19 a 22)', () => {
    for (const from of ['EXPECTED', 'AWAITING_PREREQUISITE'] as const) {
      expect(() => assertTransition(from, 'FILE_GENERATED')).not.toThrow();
      expect(() => assertTransition(from, 'AWAITING_HUMAN')).not.toThrow();
      expect(() => assertTransition(from, 'COMPLETED')).toThrow();
    }
  });

  it('a situação do prazo sai do relógio: em dia, perto, no dia, vencida; em estado final não há prazo', () => {
    const v = '2026-12-21';
    expect(dueStatusOf('EXPECTED', v, '2026-12-01', NOTICE_BUSINESS_DAYS + 1)).toBe('ON_TIME');
    expect(dueStatusOf('EXPECTED', v, '2026-12-14', NOTICE_BUSINESS_DAYS)).toBe('DUE_SOON');
    expect(dueStatusOf('AWAITING_HUMAN', v, v, 0)).toBe('DUE_SOON');
    expect(dueStatusOf('AWAITING_HUMAN', v, '2026-12-22', -1)).toBe('OVERDUE');
    expect([dueStatusOf('COMPLETED', v, '2027-01-01', -8), dueStatusOf('WAIVED', v, '2027-01-01', -8)]).toEqual([null, null]);
  });
});

describe('autoConfirmBlock (PR-2 item 17; F-CF-3 e F-CF-6)', () => {
  const pode: AutoConfirmFacts = {
    today: '2026-12-07', enabledSince: '2026-11-20', cutoffDay: '2026-12-07', confirmedByPersonOn: null, confirmedByRoutine: false,
    incomplete: false, prerequisites: [], blockingNotices: [], input: 'SAME', delivered: false, waitsFor: null,
  };

  it('com tudo certo, no dia de corte, pode', () => {
    expect(autoConfirmBlock(pode)).toBeNull();
  });

  it.each<[string, Partial<AutoConfirmFacts>, boolean, RegExp | null]>([
    ['família desligada, ou sem a data em que foi ligada', { enabledSince: null }, true, null],
    ['corte no próprio dia em que foi ligada', { enabledSince: '2026-12-07' }, true, /anterior à confirmação automática/],
    ['uma pessoa confirmou até o dia em que foi ligada', { confirmedByPersonOn: '2026-11-20' }, true, /anterior à confirmação automática/],
    ['irmã fora da rotina', { incomplete: true }, false, /encerrada, ou espera você/],
    ['pré-requisito', { prerequisites: ['Falta X.', 'Falta Y.'] }, false, /^A rotina não confirma: Falta X\. Falta Y\.$/],
    ['aviso que trava', { blockingNotices: ['Há retenção.'] }, false, /com este aviso: Há retenção\.$/],
    ['entradas diferentes entre as irmãs', { input: 'DIFFERENT' }, false, /não é a mesma/],
    ['entrada desconhecida', { input: 'UNKNOWN' }, false, /não guardou/],
    ['já entregue', { delivered: true }, false, /já foi entregue/],
    ['período anterior que a rotina deve', { waitsFor: { period: '2026-10', by: 'ROUTINE' } }, false, /^Espera a confirmação do período 2026-10\.$/],
    ['período anterior que é da pessoa', { waitsFor: { period: '2026-01', by: 'PERSON' } }, false, /^Espera você resolver o período 2026-01: .*marque como paga ou dispensada\.$/],
    ['véspera do corte', { today: '2026-12-06' }, false, /a partir de 07\/12\/2026/],
  ])('%s: não', (_caso, fato, outOfReach, reason) => {
    expect(autoConfirmBlock({ ...pode, ...fato })).toEqual({ outOfReach, reason: reason === null ? null : expect.stringMatching(reason) });
  });

  it('o que a rotina já confirmou continua dela, mesmo com a família religada depois; o que a pessoa confirmou depois de ligar também', () => {
    expect(autoConfirmBlock({ ...pode, enabledSince: '2026-12-07', confirmedByRoutine: true })).toBeNull();
    expect(autoConfirmBlock({ ...pode, confirmedByPersonOn: '2026-11-21' })).toBeNull();
    expect(autoConfirmBlock({ ...pode, enabledSince: null, confirmedByRoutine: true })).toEqual({ outOfReach: true, reason: null });
  });
});

describe('canProvisionEstimate (PR-2 item 17b)', () => {
  const pode = { today: '2026-12-07', enabledSince: '2026-11-20', cutoffDay: '2026-12-07', prerequisites: [], blockingNotices: [] };

  it.each<[string, Partial<Parameters<typeof canProvisionEstimate>[0]>, boolean]>([
    ['com tudo certo, no dia de corte', {}, true],
    ['depois dele', { today: '2026-12-20' }, true],
    ['véspera do corte', { today: '2026-12-06' }, false],
    ['família desligada', { enabledSince: null }, false],
    ['corte no próprio dia em que foi ligada', { enabledSince: '2026-12-07' }, false],
    ['pré-requisito', { prerequisites: ['Falta X.'] }, false],
    ['aviso que trava', { blockingNotices: ['Faltam meses.'] }, false],
  ])('%s', (_caso, fato, esperado) => {
    expect(canProvisionEstimate({ ...pode, ...fato })).toBe(esperado);
  });
});
