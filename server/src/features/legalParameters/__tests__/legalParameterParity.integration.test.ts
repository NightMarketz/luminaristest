/**
 * BE-INCR-LEGAL-PARAMS PR-1 — teste de PARIDADE do item 6: para cada tabela migrada, o lookup antigo (a tabela em
 * código, congelada aqui como estava em `origin/main` 5c077e30) e o novo (banco semeado pela migração → serviço →
 * fotografia → adaptador) devolvem o mesmo valor E a mesma fonte em todas as chaves, nas datas de borda (véspera e
 * dia de cada vigência) e no fim de cada mês de 2025–2027. Só com este teste verde as tabelas TS saíram.
 */
import fs from 'fs';
import path from 'path';
import { pushTestSchema, resetDb, disconnectDb } from '@test/helpers';
import { LEGAL_PARAMS_SEED_FILE_LC239_ACRESCIMO } from '@test/helpers/legalParams';
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { linhaVigente, tabelaApuracaoDe, type AtividadePresuncao, type ChaveParametro } from '@/features/accounting/models/taxAssessmentParams';
import { parametroPisCofinsVigente, tabelaPisCofinsDe, type ModalidadePisCofins, type TributoPisCofins } from '@/features/accounting/models/pisCofinsParams';

// ─── Tabelas antigas, congeladas (git show 5c077e30:server/src/features/accounting/models/{taxAssessmentParams,pisCofinsParams}.ts)
type Antiga = { chave: ChaveParametro; atividade?: AtividadePresuncao; valor: number; fonte: string; vigenteDesde: string };
const LEI_9249 = '1996-01-01';
const IN_1700 = '2017-03-16';
const LEI_9250 = '1996-01-01';
const ANTIGA_APURACAO: Antiga[] = [
  { chave: 'IRPJ_ALIQ', valor: 1500, fonte: 'IN RFB 1.700/2017 art. 29 caput', vigenteDesde: IN_1700 },
  { chave: 'IRPJ_ADIC_ALIQ', valor: 1000, fonte: 'IN RFB 1.700/2017 art. 29 § 1º', vigenteDesde: IN_1700 },
  { chave: 'IRPJ_ADIC_LIMITE_MES_CENTS', valor: 2_000_000, fonte: 'IN RFB 1.700/2017 art. 29 §§ 1º–2º (R$ 20.000,00 × meses do período)', vigenteDesde: IN_1700 },
  { chave: 'PRESUNCAO_IRPJ', atividade: 'SERVICO', valor: 3200, fonte: 'Lei 9.249/1995 art. 15 § 1º III a', vigenteDesde: LEI_9249 },
  { chave: 'PRESUNCAO_IRPJ', atividade: 'REVENDA', valor: 800, fonte: 'Lei 9.249/1995 art. 15 caput', vigenteDesde: LEI_9249 },
  { chave: 'PRESUNCAO_CSLL', atividade: 'SERVICO', valor: 3200, fonte: 'Lei 9.249/1995 art. 20 (32% p/ as atividades do art. 15 § 1º III)', vigenteDesde: LEI_9249 },
  { chave: 'PRESUNCAO_CSLL', atividade: 'REVENDA', valor: 1200, fonte: 'Lei 9.249/1995 art. 20 caput', vigenteDesde: LEI_9249 },
  { chave: 'COMPENSACAO_TETO', valor: 3000, fonte: 'IN RFB 1.700/2017 art. 64', vigenteDesde: IN_1700 },
  { chave: 'LC224_ACRESCIMO_IRPJ', valor: 1000, fonte: 'IN RFB 2.305/2025 art. 14 e art. 3º I (IRPJ desde 01/01/2026)', vigenteDesde: '2026-01-01' },
  { chave: 'LC224_ACRESCIMO_CSLL', valor: 1000, fonte: 'IN RFB 2.305/2025 art. 14 e art. 3º II (CSLL desde 01/04/2026)', vigenteDesde: '2026-04-01' },
  // LC 239/2026: nasceram no banco (migração 20261223120000), nunca na tabela em código; entram aqui para a paridade por data seguir exata.
  { chave: 'LC224_ACRESCIMO_IRPJ', valor: 2000, fonte: 'LC 224/2025 art. 4º § 4º VII (redação da LC 239/2026 art. 4º); LC 239/2026 art. 15 II (IRPJ desde 01/01/2027)', vigenteDesde: '2027-01-01' },
  { chave: 'LC224_ACRESCIMO_CSLL', valor: 2000, fonte: 'LC 224/2025 art. 4º § 4º VII (redação da LC 239/2026 art. 4º); LC 239/2026 art. 15 I (CSLL desde 01/03/2027)', vigenteDesde: '2027-03-01' },
  { chave: 'LC224_LIMITE_TRIMESTRE_CENTS', valor: 125_000_000, fonte: 'IN RFB 2.305/2025 art. 15 § 2º (redação da IN 2.306/2026)', vigenteDesde: '2026-01-01' },
  { chave: 'PRESUNCAO_IRPJ_REDUZIDA', valor: 1600, fonte: 'IN RFB 1.700/2017 art. 33 § 7º e art. 215 § 10; Lei 9.250/1995 art. 40', vigenteDesde: LEI_9250 },
  { chave: 'RECEITA_LIMITE_REDUZIDA_ANO_CENTS', valor: 12_000_000, fonte: 'IN RFB 1.700/2017 art. 33 § 7º e art. 215 § 10; Lei 9.250/1995 art. 40 (R$ 120.000,00 no ano)', vigenteDesde: LEI_9250 },
];
const ANTIGA_CSLL: Record<string, { valor: number; fonte: string }> = {
  '1': { valor: 900, fonte: 'Lei 7.689/1988 art. 3º III' },
  '4': { valor: 1500, fonte: 'Lei 7.689/1988 art. 3º I' },
};
const IN_2121 = '2022-12-15';
const ATE = '2026-12-31';
const CODIGOS_FONTE = 'Receita Federal, DCTF — Tabelas de códigos de receita PIS (27/02/2024) e Cofins (27/07/2023)';
// Lacuna 84ad: as 4 linhas foram republicadas (supersedes) com a LC 214 acrescentada à `fonte`; o resto da paridade (alíquota, código, vigência) não muda.
const FONTE_LC214 = '; LC 214/2025 art. 542 (revoga, a partir de 1º/01/2027, dispositivos das leis do PIS e da Cofins); efeito: art. 544 III (red. LC 227/2026)';
const ANTIGA_PIS_COFINS = [
  { tributo: 'PIS', modalidade: 'CUMULATIVO', aliquotaBp: 65, codigoReceita: '810902', fonte: `IN RFB 2.121/2022 art. 128; ${CODIGOS_FONTE}${FONTE_LC214}`, vigenteDesde: IN_2121, vigenteAte: ATE },
  { tributo: 'COFINS', modalidade: 'CUMULATIVO', aliquotaBp: 300, codigoReceita: '217201', fonte: `IN RFB 2.121/2022 art. 128; Lei 9.718/1998 art. 8º; ${CODIGOS_FONTE}${FONTE_LC214}`, vigenteDesde: IN_2121, vigenteAte: ATE },
  { tributo: 'PIS', modalidade: 'NAO_CUMULATIVO', aliquotaBp: 165, codigoReceita: '691201', fonte: `IN RFB 2.121/2022 art. 150; Lei 10.637/2002 art. 2º; ${CODIGOS_FONTE}${FONTE_LC214}`, vigenteDesde: IN_2121, vigenteAte: ATE },
  { tributo: 'COFINS', modalidade: 'NAO_CUMULATIVO', aliquotaBp: 760, codigoReceita: '585601', fonte: `IN RFB 2.121/2022 art. 150; Lei 10.833/2003 art. 2º; ${CODIGOS_FONTE}${FONTE_LC214}`, vigenteDesde: IN_2121, vigenteAte: ATE },
] as const;

function antigaApuracao(chave: ChaveParametro, data: string, atividade?: AtividadePresuncao): Antiga | undefined {
  let melhor: Antiga | undefined;
  for (const p of ANTIGA_APURACAO) {
    if (p.chave !== chave || p.atividade !== atividade || p.vigenteDesde > data) continue;
    if (!melhor || p.vigenteDesde > melhor.vigenteDesde) melhor = p;
  }
  return melhor;
}

const vespera = (d: string): string => new Date(Date.parse(`${d}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
const fimDoMes = (ano: number, m: number): string => new Date(Date.UTC(ano, m, 0)).toISOString().slice(0, 10);

/** Datas apuráveis (o 1º ano apurável é 2025, `taxAssessmentParams.ts`): fim de cada mês 2025–2027 + bordas das vigências ≥ 2025. */
const DATAS = [
  ...[2025, 2026, 2027].flatMap((a) => Array.from({ length: 12 }, (_, i) => fimDoMes(a, i + 1))),
  ...['2026-01-01', '2026-04-01', '2027-01-01'].flatMap((d) => [vespera(d), d]),
  '2025-01-01',
  ATE,
];

describe('BE-INCR-LEGAL-PARAMS item 6 — paridade tabela em código × banco', () => {
  beforeAll(() => pushTestSchema());
  afterEach(() => resetDb());
  afterAll(() => disconnectDb());

  it('TAX_ASSESSMENT: mesmo valor e mesma fonte em toda chave × atividade × data', async () => {
    const t = tabelaApuracaoDe(await getFactory().getLegalParameterService().fotografia(['TAX_ASSESSMENT', 'CSLL_ALIQUOTA', 'CODIGO_RECEITA']));
    const pares = [...new Set(ANTIGA_APURACAO.map((p) => `${p.chave}|${p.atividade ?? ''}`))];
    let comparados = 0;
    for (const par of pares) {
      const [chave, atv] = par.split('|') as [ChaveParametro, string];
      const atividade = (atv || undefined) as AtividadePresuncao | undefined;
      for (const data of DATAS) {
        const antiga = antigaApuracao(chave, data, atividade);
        const nova = linhaVigente(t, chave, data, atividade);
        expect([par, data, nova?.valor, nova?.fonte]).toEqual([par, data, antiga?.valor, antiga?.fonte]);
        comparados += 1;
      }
    }
    expect(comparados).toBe(pares.length * DATAS.length);
    // PRESUMIDO-TETO-78MI item 1: as 2 linhas do teto (em reais) nasceram no banco, sem par na tabela antiga em código.
    // EFICIENCIA-FISCAL PR-5 item 26: as 2 linhas HOSPITALAR (8 %/12 %) também nasceram no banco, sem par na tabela antiga.
    expect(t.linhas.filter((l) => !l.chave.startsWith('PRESUMIDO_TETO_') && l.atividade !== 'HOSPITALAR')).toHaveLength(ANTIGA_APURACAO.length);
    expect(t.linhas.filter((l) => l.atividade === 'HOSPITALAR').map((l) => [l.chave, l.valor])).toEqual([['PRESUNCAO_IRPJ', 800], ['PRESUNCAO_CSLL', 1200]]);
  });

  it('LC 239/2026: a migração carrega a semente, entra em banco que já tem as linhas de 10% sem tocá-las e, rodada de novo, não muda nada', async () => {
    const norm = (s: string) => s.replace(/\r\n/g, '\n');
    const mig = norm(fs.readFileSync(path.resolve(__dirname, '../../../../prisma/migrations/20261223120000_legal_parameters_lc239_acrescimo/migration.sql'), 'utf8'));
    expect(mig).toContain(norm(fs.readFileSync(LEGAL_PARAMS_SEED_FILE_LC239_ACRESCIMO, 'utf8')).trimEnd());
    const comandos = mig.split('\n').filter((l) => l !== '' && !l.startsWith('--'));
    expect(comandos).toHaveLength(2);
    expect(comandos.every((l) => l.startsWith('INSERT OR IGNORE INTO "legal_parameters"'))).toBe(true);
    const ids = ['lp-lc239-acrescimo-csll', 'lp-lc239-acrescimo-irpj'];
    const outras = () => prisma.legalParameter.findMany({ where: { id: { notIn: ids } }, orderBy: { id: 'asc' } });
    const novas = () => prisma.legalParameter.findMany({ where: { id: { in: ids } }, orderBy: { id: 'asc' } });
    await prisma.legalParameter.deleteMany({ where: { id: { in: ids } } }); // o banco de antes desta migração
    const antes = await outras();
    expect(antes.filter((l) => l.chave.startsWith('LC224_ACRESCIMO_')).map((l) => l.valorInt)).toEqual([1000, 1000]);
    for (const sql of comandos) expect(await prisma.$executeRawUnsafe(sql)).toBe(1);
    const gravadas = await novas();
    expect(gravadas.map((l) => [l.id, l.valorInt, l.vigenteDesde])).toEqual([[ids[0], 2000, '2027-03-01'], [ids[1], 2000, '2027-01-01']]);
    for (const sql of comandos) expect(await prisma.$executeRawUnsafe(sql)).toBe(0);
    expect(await novas()).toEqual(gravadas);
    expect(await outras()).toEqual(antes);
  });

  it('CSLL_ALIQUOTA: indicadores 1 e 4 com mesmo valor e fonte em toda data apurável; indicador ausente segue ausente', async () => {
    const t = tabelaApuracaoDe(await getFactory().getLegalParameterService().fotografia(['TAX_ASSESSMENT', 'CSLL_ALIQUOTA', 'CODIGO_RECEITA']));
    for (const data of DATAS) {
      for (const ind of ['1', '4']) expect(t.aliquotaCsll(ind, data)).toEqual(ANTIGA_CSLL[ind]);
      for (const ind of ['2']) expect(t.aliquotaCsll(ind, data)).toBeUndefined(); // CSLL-LC224 item 4: o 3 (bancos, lp4-csll-3) existe desde 01/04/2026
    }
  });

  it('PIS_COFINS: mesma alíquota, código, fonte e vigência em todo tributo × modalidade × data (2027 não resolve)', async () => {
    const t = tabelaPisCofinsDe(await getFactory().getLegalParameterService().fotografia(['PIS_COFINS', 'CODIGO_RECEITA']));
    for (const a of ANTIGA_PIS_COFINS) {
      for (const data of DATAS) {
        const antiga = a.vigenteDesde <= data && data <= a.vigenteAte ? a : undefined;
        const nova = parametroPisCofinsVigente(t, a.tributo as TributoPisCofins, a.modalidade as ModalidadePisCofins, data);
        expect([a.tributo, a.modalidade, data, nova && { ...nova }]).toEqual([a.tributo, a.modalidade, data, antiga && { ...antiga }]);
      }
    }
  });
});
