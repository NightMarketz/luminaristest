/** BE-INCR-CICLO-FISCAL PR-3 — o que a rotina de arquivos faz com qualquer porta, sem saber que obrigação é. */
import type { TaxObligationOccurrence } from 'generated/prisma';
import type { FileOutcome, ObligationFilePort } from '../../ports/ObligationHandlerPort';
import { ComplianceCycleFiles } from '../ComplianceCycleFiles';

const linha = (id: string, extra: Partial<TaxObligationOccurrence> = {}) =>
  ({ id, obligation: 'X', period: '2026-11', fiscalYear: 2026, state: 'EXPECTED', version: 0, notice: null, prerequisites: null, sourceType: null, sourceId: null, ...extra }) as TaxObligationOccurrence;
const resumo = () => ({ files: 0, awaiting: 0, unchanged: 0, completed: 0 });

function montar(linhas: TaxObligationOccurrence[], generateFile: ObligationFilePort['generateFile'], pergunta?: string, semPrazo: string[] = []) {
  const refresh = jest.fn(async () => undefined);
  const move = jest.fn(async () => undefined as never);
  const files = new ComplianceCycleFiles<ReturnType<typeof resumo>>({
    repo: { findById: async (_o: string, id: string) => linhas.find((l) => l.id === id) ?? null, refresh, runTransaction: async (fn: (tx: never) => unknown) => fn(undefined as never) } as never,
    calendar: {
      periodBounds: (p: string) => ({ start: `${p}-01`, end: `${p}-30` }),
      countryPrerequisites: ['C'],
      expectedOccurrences: async () => ({ occurrences: linhas.map(({ obligation, period }) => ({ obligation, period, pendingQuestion: pergunta })), failures: semPrazo.map((obligation) => ({ obligation, error: new Error('sem prazo') })) }),
    } as never,
    files: [{ family: 'F', obligations: ['X'], generateFile }],
    declarations: [],
    derive: async () => false,
    move,
    unitFor: async () => 'u1',
    scopeFor: (ownerUserId, unitId) => ({ ownerUserId, unitId }) as never,
    attempt: async (_c, step) => step().then(() => true, () => false),
  });
  const rodar = (summary = resumo()) => files.run('pj', linhas, new Set([2026]), '2026-12-01', summary).then((ok) => ({ ok, summary }));
  return { rodar, refresh, move };
}

const falta: FileOutcome = { kind: 'AWAITING_PREREQUISITE', prerequisites: [{ code: 'C', detail: 'falta isto' }] };

describe('ComplianceCycleFiles', () => {
  it('arquivo já gerado que passa a ter pendência: estado e referência ficam, o aviso diz que não vale mais; repetir não grava', async () => {
    const gerada = linha('a', { state: 'FILE_GENERATED', sourceType: 's', sourceId: '1', notice: 'envie' });
    const { rodar, refresh, move } = montar([gerada], async () => falta);
    await rodar();
    expect(move).not.toHaveBeenCalled();
    expect(refresh).toHaveBeenCalledWith('pj', gerada, expect.objectContaining({ notice: expect.stringMatching(/não vale mais.*falta isto/), prerequisites: falta.prerequisites }));
    Object.assign(gerada, { notice: (refresh.mock.calls[0] as unknown[] as [string, unknown, { notice: string }])[2].notice, prerequisites: falta.prerequisites });
    expect((await rodar()).summary).toMatchObject({ unchanged: 1, awaiting: 0 });
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('a porta deixou de ter o que pedir: a que esperava volta ao começo, com a pergunta do calendário; a que já está no começo não se grava', async () => {
    const semUnidade = { state: 'AWAITING_PREREQUISITE', prerequisites: [{ code: 'UNIT_NOT_DEFINED', detail: 'sem unidade' }] };
    const nada: FileOutcome = { kind: 'AWAITING_PREREQUISITE', prerequisites: [] };
    const { rodar, move, refresh } = montar([linha('a', semUnidade), linha('b', { period: '2026-10' })], async () => nada, 'Houve folha?');
    expect((await rodar()).summary).toMatchObject({ unchanged: 1, awaiting: 0 });
    expect(move.mock.calls).toEqual([['pj', expect.objectContaining({ id: 'a' }), 'EXPECTED', { unitId: 'u1', prerequisites: [], notice: 'Houve folha?', lastRunAt: expect.any(Date) }, undefined]]);
    expect(refresh).not.toHaveBeenCalled();
  });

  it('sem o prazo da obrigação, a pergunta do calendário não se perde: a volta ao começo falha e fica para a próxima passada', async () => {
    const nada: FileOutcome = { kind: 'AWAITING_PREREQUISITE', prerequisites: [] };
    const presa = linha('a', { state: 'AWAITING_PREREQUISITE', prerequisites: [{ code: 'UNIT_NOT_DEFINED', detail: 'sem unidade' }] });
    const { rodar, move } = montar([presa], async () => nada, 'Houve folha?', [presa.obligation]);
    expect((await rodar()).ok).toBe(false);
    expect(move).not.toHaveBeenCalled();
  });

  it('pré-requisito fora do catálogo ⇒ falha, e a ocorrência não muda (L-20261224-115135-7fc5)', async () => {
    const { rodar, move, refresh } = montar([linha('a')], async () => ({ kind: 'AWAITING_PREREQUISITE', prerequisites: [{ code: 'INVENTADO', detail: 'x' }] }));
    expect((await rodar()).ok).toBe(false);
    expect([move.mock.calls, refresh.mock.calls]).toEqual([[], []]);
  });

  it('a falha de uma ocorrência não segura a outra', async () => {
    const { rodar, move } = montar([linha('a'), linha('b', { period: '2026-10' })], async (_s, o) => {
      if (o.id === 'a') throw new Error('disco');
      return { kind: 'GENERATED', record: { sourceType: 's', sourceId: '2' }, created: true, humanStep: 'envie' };
    });
    expect(await rodar()).toMatchObject({ ok: false, summary: { files: 1 } });
    expect(move).toHaveBeenCalledTimes(1);
  });

  it('período aberto, estado final ou já com a pessoa: a porta nem é chamada', async () => {
    const generateFile = jest.fn(async () => falta);
    const { rodar } = montar([linha('a', { period: '2026-12' }), linha('b', { state: 'WAIVED' }), linha('c', { state: 'COMPLETED' }), linha('d', { state: 'AWAITING_HUMAN' })], generateFile);
    await rodar();
    expect(generateFile).not.toHaveBeenCalled();
  });
});
