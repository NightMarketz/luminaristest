/** BE-INCR-CICLO-FISCAL PR-0 (BRIEF item 1) — tabela PRAZO_OBRIGACAO: semente, migração e formato. */
import fs from 'fs';
import path from 'path';
import { LEGAL_PARAMS_SEED_FILE_PRAZO_OBRIGACAO, LEGAL_PARAMS_SEED_FILE_PRAZO_OBRIGACAO_V2, legalParamsSeedRows } from '@test/helpers/legalParams';
import { createFormatRegistry } from '../models/formatRegistry';
import { ACCOUNTING_BR_LEGAL_PARAMETER_FORMATS } from '../../accounting/paises/br/legalParameters';

const formatos = createFormatRegistry(ACCOUNTING_BR_LEGAL_PARAMETER_FORMATS);
const migracao = (pasta: string) => path.resolve(__dirname, `../../../../prisma/migrations/${pasta}/migration.sql`);
const norm = (s: string) => s.replace(/\r\n/g, '\n');
const erro = (chave: string, discriminador: string, valor: { valorTexto?: string; valorJson?: unknown }) =>
  formatos.formatError({ tabela: 'PRAZO_OBRIGACAO', chave, discriminador, ...valor });

describe('PRAZO_OBRIGACAO', () => {
  const rows = legalParamsSeedRows([LEGAL_PARAMS_SEED_FILE_PRAZO_OBRIGACAO, LEGAL_PARAMS_SEED_FILE_PRAZO_OBRIGACAO_V2]);

  it.each([
    ['20261226120000_compliance_cycle_pr0', LEGAL_PARAMS_SEED_FILE_PRAZO_OBRIGACAO],
    ['20261230120000_legal_parameters_prazo_obrigacao_v2', LEGAL_PARAMS_SEED_FILE_PRAZO_OBRIGACAO_V2],
  ])('a migração %s carrega o texto da semente, byte a byte', (pasta, semente) => {
    expect(norm(fs.readFileSync(migracao(pasta), 'utf8'))).toContain(norm(fs.readFileSync(semente, 'utf8')).trimEnd());
  });

  it('linhas publicadas, com fonte, hash e no formato; CBS e IBS não têm linha aqui', () => {
    expect(rows.map((r) => `${r.chave}/${r.discriminador}=${r.valorTexto}`)).toEqual([
      'DAS/MENSAL=DIA_20_ADIA',
      'DARF_IRPJ/TRIMESTRAL=ULTIMO_DIA_UTIL_BANCARIO_MES_SEGUINTE',
      'DARF_IRPJ/ESTIMATIVA=ULTIMO_DIA_UTIL_BANCARIO_MES_SEGUINTE',
      'DARF_IRPJ/AJUSTE_ANUAL=ULTIMO_DIA_UTIL_MARCO_ANO_SEGUINTE',
      'DARF_CSLL/TRIMESTRAL=ULTIMO_DIA_UTIL_BANCARIO_MES_SEGUINTE',
      'DARF_CSLL/ESTIMATIVA=ULTIMO_DIA_UTIL_BANCARIO_MES_SEGUINTE',
      'DARF_CSLL/AJUSTE_ANUAL=ULTIMO_DIA_UTIL_MARCO_ANO_SEGUINTE',
      'PIS/MENSAL=DIA_25_ANTECIPA',
      'COFINS/MENSAL=DIA_25_ANTECIPA',
      'DCTFWEB/MENSAL=ULTIMO_DIA_UTIL_MES_SEGUINTE',
      'REINF/MENSAL=DIA_15_ADIA',
      'REINF/ISENTOS_TRIMESTRAL=DIA_15_2O_MES_POS_TRIMESTRE_ADIA',
      'ECD/ANUAL=ULTIMO_DIA_UTIL_JUNHO_ANO_SEGUINTE',
      'ECF/ANUAL=ULTIMO_DIA_UTIL_JULHO_ANO_SEGUINTE',
      'DEFIS/ANUAL=DATA_FIXA_31_MARCO_ANO_SEGUINTE',
      'PGDAS_D_ANUAL/ANUAL=JANELA_JAN_MAR',
      'DASN_SIMEI/ANUAL=DATA_FIXA_ULTIMO_DIA_MAIO',
      'DCTFWEB/ANUAL=DIA_20_DEZEMBRO_ANTECIPA',
      'ECD/SITUACAO_ESPECIAL=ULTIMO_DIA_UTIL_JUNHO_OU_MES_SEGUINTE',
      'ECF/SITUACAO_ESPECIAL=ULTIMO_DIA_UTIL_JULHO_OU_3O_MES_SEGUINTE',
      'DEFIS/SITUACAO_ESPECIAL=DATA_FIXA_30_JUNHO_OU_FIM_DO_MES_SEGUINTE',
      'PGDAS_D_ANUAL/SITUACAO_ESPECIAL=DIA_20_ADIA',
      'DASN_SIMEI/SITUACAO_ESPECIAL=DATA_FIXA_30_JUNHO_OU_FIM_DO_MES_SEGUINTE',
      'DAS/MENSAL_MEI=DIA_20_ADIA',
      'DARF_IRPJ/SITUACAO_ESPECIAL=ULTIMO_DIA_UTIL_BANCARIO_MES_SEGUINTE',
      'DARF_CSLL/SITUACAO_ESPECIAL=ULTIMO_DIA_UTIL_BANCARIO_MES_SEGUINTE',
    ]);
    for (const r of rows) {
      expect([r.id, r.tabela, r.status, r.fonteSha256?.length, !!r.fonteUrl]).toEqual([r.id, 'PRAZO_OBRIGACAO', 'PUBLISHED', 64, true]);
      expect([r.id, erro(r.chave, r.discriminador ?? '', { valorTexto: r.valorTexto ?? undefined })]).toEqual([r.id, null]);
      expect([r.id, formatos.endRequiredError(r)]).toEqual([r.id, null]);
    }
  });

  it('PIS, COFINS e DEFIS terminam em 31/12/2026, e uma linha aberta delas é recusada', () => {
    expect(rows.filter((r) => r.vigenteAte).map((r) => [r.chave, r.vigenteAte])).toEqual([['PIS', '2026-12-31'], ['COFINS', '2026-12-31'], ['DEFIS', '2026-12-31'], ['DEFIS', '2026-12-31']]);
    for (const chave of ['PIS', 'COFINS', 'DEFIS']) expect(formatos.endRequiredError({ tabela: 'PRAZO_OBRIGACAO', chave, discriminador: 'MENSAL', vigenteAte: null })).not.toBeNull();
  });

  it('aceita a exceção do município e a prorrogação com data', () => {
    expect(erro('DAS', 'MENSAL@3550308', { valorTexto: 'DIA_20_ADIA' })).toBeNull();
    expect(erro('ECF', 'ANUAL', { valorJson: { data: '2027-08-31' } })).toBeNull();
  });

  it.each<[string, string, string, { valorTexto?: string; valorJson?: unknown }]>([
    ['regra fora do enum', 'DAS', 'MENSAL', { valorTexto: 'DIA_21_ADIA' }],
    ['DATA_DA_LINHA sem a data', 'ECF', 'ANUAL', { valorTexto: 'DATA_DA_LINHA' }],
    ['data impossível', 'ECF', 'ANUAL', { valorJson: { data: '2027-02-30' } }],
    ['chave a mais no JSON', 'ECF', 'ANUAL', { valorJson: { data: '2027-08-31', obs: 'x' } }],
    ['obrigação que o calendário não conhece', 'DIRF', 'ANUAL', { valorTexto: 'DIA_20_ADIA' }],
    ['modalidade que a obrigação não tem', 'ECD', 'MENSAL', { valorTexto: 'DIA_20_ADIA' }],
    ['CBS, que já tem o prazo em IBS_CBS', 'CBS', 'MENSAL', { valorTexto: 'ULTIMO_DIA_UTIL_MES_SEGUINTE' }],
    ['código de município malformado', 'DAS', 'MENSAL@35', { valorTexto: 'DIA_20_ADIA' }],
  ])('recusa %s', (_caso, chave, discriminador, valor) => {
    expect(erro(chave, discriminador, valor)).toEqual(expect.any(String));
  });
});
