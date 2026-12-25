/**
 * BE-INCR-PAIS-NA-BORDA-F5 P2 — os geradores de exportação do BR: a policy, o que cada um lê na janela e o cabeçalho. As
 * linhas e as somas de cada tipo são dos testes dos models; o arquivo, o job e a trilha, do `DataExchangeExportService`.
 */
import { ForbiddenError } from '@/lib/errors';
import { legalParamsSemente } from '@test/helpers/legalParams';
import { IMPLEMENTED_EXPORT_KINDS } from '../../../../dtos/DataExchangeDto';
import type { TaxOptimizationReport } from '../../../../dtos/TaxOptimizationDto';
import { IBS_CBS_MEMO_COLUMNS } from '../../../../models/ibsCbsMemoExport';
import { RETENCOES_COLUMNS } from '../../../../models/retencoesExport';
import { ECONOMIA_COLUMNS } from '../../../../models/taxOptimizationReport';
import { resolveAccountingScopeInternal } from '../../../../../platform/public/resolveAccountingScopeInternal';
import { EconomiaFiscalExportGenerator } from '../exportacao/EconomiaFiscalExportGenerator';
import { IssPorCompetenciaExportGenerator } from '../exportacao/IssPorCompetenciaExportGenerator';
import { MemoriaDeTributosExportGenerator } from '../exportacao/MemoriaDeTributosExportGenerator';
import { MemoriaIbsCbsExportGenerator } from '../exportacao/MemoriaIbsCbsExportGenerator';
import { RetencoesExportGenerator } from '../exportacao/RetencoesExportGenerator';

const scope = resolveAccountingScopeInternal({ userId: 'pj' }, 'un-1');
const JANELA = { periodStart: '2026-12-01', periodEnd: '2027-01-31' };
const pode = { canReadTaxAssessment: () => true, canReadFiscalOperation: () => true };
const naoPode = { canReadTaxAssessment: () => false, canReadFiscalOperation: () => false };

function leitores() {
  return {
    apuracoes: { findConfirmedByYear: jest.fn(async () => []) },
    ibsCbs: { findMany: jest.fn(async () => []) },
    economia: {
      relatorio: jest.fn(async (_s: unknown, competencia: string) => ({
        competencia, linhas: [], totais: { aceitasCents: '150', medidaCents: '40' }, contagem: { PROPOSED: 1, REJECTED: 0, EXPIRED: 0 },
      }) as unknown as TaxOptimizationReport),
    },
    retencoes: {
      linhasFeitas: jest.fn(async () => []),
      resumo: jest.fn(async () => ({ sofridas: [] }) as never),
    },
    iss: { findForIssReport: jest.fn(async () => []), conferirIssRetido: jest.fn(async () => new Map()) },
  };
}

function geradores(policy: typeof pode, l = leitores()) {
  return [
    new MemoriaDeTributosExportGenerator(policy, l.apuracoes, legalParamsSemente),
    new MemoriaIbsCbsExportGenerator(policy, l.ibsCbs),
    new EconomiaFiscalExportGenerator(l.economia),
    new RetencoesExportGenerator(l.retencoes),
    new IssPorCompetenciaExportGenerator(policy, l.iss, legalParamsSemente),
  ];
}

it('cada gerador responde por um tipo só, e todos são tipos que o DTO aceita', () => {
  const tipos = geradores(pode).map((g) => g.kind);
  expect(new Set(tipos).size).toBe(tipos.length);
  expect(IMPLEMENTED_EXPORT_KINDS).toEqual(expect.arrayContaining(tipos));
});

it.each([
  ['EXPORT_TAX_ASSESSMENT_MEMO', 'Não autorizado a ler apurações de tributos.'],
  ['EXPORT_IBS_CBS_MEMO', 'Não autorizado a ler apurações de tributos.'],
  ['EXPORT_ISS_BY_COMPETENCE', 'Não autorizado a ler documentos fiscais.'],
])('%s: sem a permissão ⇒ 403 antes de qualquer leitura', async (kind, mensagem) => {
  const l = leitores();
  const gerador = geradores(naoPode, l).find((g) => g.kind === kind)!;
  await expect(gerador.generate(scope, JANELA)).rejects.toThrow(new ForbiddenError(mensagem));
  for (const f of [l.apuracoes.findConfirmedByYear, l.ibsCbs.findMany, l.iss.findForIssReport]) expect(f).not.toHaveBeenCalled();
});

it('memória do IBS/CBS: lê os dois anos da janela da PJ e devolve meta e colunas', async () => {
  const l = leitores();
  const t = await new MemoriaIbsCbsExportGenerator(pode, l.ibsCbs).generate(scope, JANELA);
  expect(l.ibsCbs.findMany.mock.calls).toEqual([['pj', 2026], ['pj', 2027]]);
  expect(t.headers).toHaveLength(1);
  expect(t.headers[0]).toMatch(/^# kind=EXPORT_IBS_CBS_MEMO; periodStart=2026-12-01; periodEnd=2027-01-31; apuracoes=0; /);
  expect(t.rows).toEqual([[...IBS_CBS_MEMO_COLUMNS]]);
});

it('economia fiscal: um relatório por competência, em ordem, e a soma na linha-meta', async () => {
  const l = leitores();
  const t = await new EconomiaFiscalExportGenerator(l.economia).generate(scope, JANELA);
  expect(l.economia.relatorio.mock.calls).toEqual([[scope, '2026-12'], [scope, '2027-01']]);
  expect(t.headers[0]).toContain('aceitasCents=300; medidaCents=80; ');
  expect(t.rows).toEqual([[...ECONOMIA_COLUMNS]]);
});

it('retenções: feitas e sofridas de cada competência, em ordem', async () => {
  const l = leitores();
  const t = await new RetencoesExportGenerator(l.retencoes).generate(scope, JANELA);
  for (const f of [l.retencoes.linhasFeitas, l.retencoes.resumo]) expect(f.mock.calls).toEqual([[scope, '2026-12'], [scope, '2027-01']]);
  expect(t.headers[0]).toMatch(/^# kind=EXPORT_RETENCOES; .*feitasCents=0; sofridasCents=0; /);
  expect(t.rows).toEqual([[...RETENCOES_COLUMNS]]);
});
