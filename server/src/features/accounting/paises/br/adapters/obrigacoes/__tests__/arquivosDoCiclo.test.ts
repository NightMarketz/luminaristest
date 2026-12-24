/** BE-INCR-CICLO-FISCAL PR-3 (itens 19 e 20) — as bordas dos dois geradores que não pedem banco. */
import { ConflictError, MitNadaAExportarError, ReinfNadaAGerarError } from '../../../../../../../lib/errors';
import type { AccountingScope } from '../../../../../../platform/public/accountingScope.types';
import type { ExpectedOccurrence } from '../../../../../models/complianceCycle';
import type { OccurrenceRef } from '../../../../../ports/ObligationHandlerPort';
import { MitObrigacaoAdapter } from '../MitObrigacaoAdapter';
import { ReinfObrigacaoAdapter } from '../ReinfObrigacaoAdapter';

const scope = { ownerUserId: 'pj', unitId: 'u1', actorUserId: 'PLATFORM' } as AccountingScope;
const ref = (period: string) => ({ period }) as OccurrenceRef;
const esperada = (obligation: string, period: string) => ({ obligation, period }) as ExpectedOccurrence;
const linha = (tributo: string, anoCalendario: number, periodo: string) => ({ tributo, anoCalendario, periodo, status: 'CONFIRMED', deletedAt: null }) as never;

function mit({ calendario = {} as Record<number, ExpectedOccurrence[]>, confirmadas = {} as Record<number, never[]>, semPrazo = [] as string[], erro = null as Error | null } = {}) {
  const gerarPeloSistema = jest.fn(async () => {
    if (erro) throw erro;
    return { id: 'novo' } as never;
  });
  const adapter = new MitObrigacaoAdapter(
    { gerarPeloSistema, vigentePeloSistema: async () => null },
    { findConfirmedByYear: async (_o, ano) => confirmadas[ano] ?? [] },
    { findByYear: async () => ({ regime: 'REAL' }) as never },
    { expectedOccurrences: async (_o, ano) => (calendario[ano] ? { occurrences: calendario[ano], failures: semPrazo.map((obligation) => ({ obligation, error: new Error(`${obligation} sem prazo`) })) } : null) },
  );
  return { adapter, gerarPeloSistema };
}

describe('MIT', () => {
  const calendario = {
    2026: [esperada('DARF_IRPJ', '2026-A00'), esperada('DARF_CSLL', '2026-A00'), esperada('PIS', '2026-03')],
    2027: [esperada('DARF_IRPJ', '2027-A03'), esperada('PIS', '2027-03'), esperada('PIS', '2027-04'), esperada('CBS', '2027-03')],
  };

  it('março pede também o A00 do ano anterior; abril, não; CBS não entra no MIT', async () => {
    const confirmadas = { 2027: [linha('IRPJ', 2027, 'A03'), linha('PIS', 2027, 'M03')] };
    const marco = mit({ calendario, confirmadas });
    expect(await marco.adapter.generateFile(scope, ref('2027-03'))).toMatchObject({
      kind: 'AWAITING_PREREQUISITE', prerequisites: [{ code: 'MIT_APURACAO_PENDENTE', detail: 'Falta confirmar a apuração: IRPJ 2026-A00, CSLL 2026-A00.' }],
    });
    expect(marco.gerarPeloSistema).not.toHaveBeenCalled();
    const completo = mit({ calendario, confirmadas: { ...confirmadas, 2026: [linha('IRPJ', 2026, 'A00'), linha('CSLL', 2026, 'A00')] } });
    expect(await completo.adapter.generateFile(scope, ref('2027-03'))).toMatchObject({ kind: 'GENERATED', created: true, record: { sourceId: 'novo' } });
    expect(await mit({ calendario }).adapter.generateFile(scope, ref('2027-04'))).toMatchObject({ prerequisites: [{ detail: 'Falta confirmar a apuração: PIS 2027-M04.' }] });
  });

  it('uma guia do MIT sem prazo no calendário ⇒ não se sabe o que falta confirmar: erro, nunca arquivo incompleto; a da CBS não importa', async () => {
    const pis = mit({ calendario, semPrazo: ['PIS'] });
    await expect(pis.adapter.generateFile(scope, ref('2027-05'))).rejects.toThrow('PIS sem prazo');
    expect(pis.gerarPeloSistema).not.toHaveBeenCalled();
    expect(await mit({ calendario, semPrazo: ['CBS', 'ECF'] }).adapter.generateFile(scope, ref('2027-05'))).toMatchObject({ kind: 'GENERATED' });
  });

  it('a DCTFWeb do 13º não tem MIT: não gera nem pede nada', async () => {
    const { adapter, gerarPeloSistema } = mit({ calendario });
    expect(await adapter.generateFile(scope, ref('2027-13'))).toEqual({ kind: 'AWAITING_PREREQUISITE', prerequisites: [] });
    expect(gerarPeloSistema).not.toHaveBeenCalled();
  });

  it.each([
    [new MitNadaAExportarError('Nenhum débito a exportar neste mês.'), 'MIT_SEM_DEBITO'],
    [new ConflictError('Liminar.', 'MIT_LC224_LIMINAR'), 'MIT_LC224_LIMINAR'],
  ])('recusa prevista vira pré-requisito, nunca dispensa (%#)', async (erro, code) => {
    expect(await mit({ erro }).adapter.generateFile(scope, ref('2027-01'))).toMatchObject({ kind: 'AWAITING_PREREQUISITE', prerequisites: [{ code }] });
  });

  it('erro não previsto sobe', async () => {
    await expect(mit({ erro: new Error('disco') }).adapter.generateFile(scope, ref('2027-01'))).rejects.toThrow('disco');
  });
});

describe('EFD-Reinf', () => {
  const semFato = new ReinfNadaAGerarError('dispensada sem fato (IN RFB 2.043 art. 4º)', 'REINF_SEM_FATO');
  const reinf = (atual: { id: string; desatualizado: boolean } | null, erro: Error = semFato) => {
    const gerarPeloSistema = jest.fn(async () => {
      throw erro;
    });
    return { adapter: new ReinfObrigacaoAdapter({ findByCompetencia: async () => [] }, { gerarPeloSistema, vigentePeloSistema: async () => atual }), gerarPeloSistema };
  };

  it('sem fato dispensa; com um lote já gerado, não dispensa', async () => {
    expect(await reinf(null).adapter.generateFile(scope, ref('2026-11'))).toEqual({ kind: 'WAIVED', reason: semFato.message });
    expect(await reinf({ id: 'l1', desatualizado: true }).adapter.generateFile(scope, ref('2026-11'))).toMatchObject({ kind: 'AWAITING_PREREQUISITE', prerequisites: [{ code: 'REINF_FATOS_ESTORNADOS' }] });
  });

  it('lote em dia é adotado sem gerar; a ocorrência trimestral não gera nem pede nada', async () => {
    const emDia = reinf({ id: 'l1', desatualizado: false });
    expect(await emDia.adapter.generateFile(scope, ref('2026-11'))).toMatchObject({ kind: 'GENERATED', created: false });
    expect(await emDia.adapter.generateFile(scope, ref('2026-T04'))).toEqual({ kind: 'AWAITING_PREREQUISITE', prerequisites: [] });
    expect(emDia.gerarPeloSistema).not.toHaveBeenCalled();
  });
});
