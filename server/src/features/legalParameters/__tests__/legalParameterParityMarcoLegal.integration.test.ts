/**
 * Onda 3.2 fatia 4 (dono, 24/11/2026: tabela `MARCO_LEGAL`) — PARIDADE: o banco semeado pela migração (→ serviço →
 * fotografia) devolve a MESMA linha que `prisma/data/legal_parameters_marco_legal_v1.sql`, e o marco que o cálculo lê dele
 * é o que o literal `INICIO_LC214 = '2027-01'` valia (a prova de que o literal pôde sair). Sem consumidor lendo o literal
 * de novo: o cálculo recusa sem a linha (fail-closed).
 */
import fs from 'fs';
import path from 'path';
import { pushTestSchema, resetDb, disconnectDb } from '@test/helpers';
import { LEGAIS_SEMENTE, LEGAL_PARAMS_SEED_FILE_MARCO_LEGAL, LEGAL_PARAMS_SEED_FILE_MARCO_LEGAL_V2, LEGAL_PARAMS_SEED_FILE_MARCO_LEGAL_V3, LEGAL_PARAMS_SEED_FILE_MARCO_LEGAL_V4, legalParamsSeedRows } from '@test/helpers/legalParams';
import prisma from '@/lib/prisma';
import { getFactory } from '@/lib/factory';
import { createFormatRegistry } from '../models/formatRegistry';
import { ACCOUNTING_BR_LEGAL_PARAMETER_FORMATS } from '../../accounting/paises/br/legalParameters';
import { DP_BR_LEGAL_PARAMETER_FORMATS } from '../../dp/paises/br/legalParameters';
import { ParametroLegalAusenteError, type LinhaLegal } from '../models/legalParameter';
import { dataDoMarco, inicioLc214Competencia } from '@/features/accounting/models/marcoLegal';
import { fatorReducaoIssBp } from '@/features/accounting/models/issTransicao';

// PAIS-NA-BORDA-F3 item 8: a mesma regra de antes, agora declarada pela borda (contabilidade BR + DP BR).
const erroDeFormato = createFormatRegistry([...ACCOUNTING_BR_LEGAL_PARAMETER_FORMATS, ...DP_BR_LEGAL_PARAMETER_FORMATS]).formatError;

/** O valor que o literal `INICIO_LC214` tinha em `simplesCalc.ts` antes desta fatia (origin/main d3f3a201c). */
const LITERAL_ANTIGO_INICIO_LC214 = '2027-01';

let fot: LinhaLegal[];

describe('Onda 3.2 fatia 4 — paridade MARCO_LEGAL: semente × banco migrado', () => {
  beforeAll(() => pushTestSchema());
  beforeAll(async () => {
    await resetDb();
    fot = await getFactory().getLegalParameterService().fotografia(['MARCO_LEGAL']);
  });
  afterAll(() => disconnectDb());

  it('o banco tem exatamente as linhas da semente (id, chave, valor, fonte, vigência, status)', () => {
    const semente = legalParamsSeedRows([LEGAL_PARAMS_SEED_FILE_MARCO_LEGAL, LEGAL_PARAMS_SEED_FILE_MARCO_LEGAL_V2, LEGAL_PARAMS_SEED_FILE_MARCO_LEGAL_V3, LEGAL_PARAMS_SEED_FILE_MARCO_LEGAL_V4]); // v1 (RBT12) + v2 (ressalva #1363: opção IBS/CBS no DAS, fim do caixa, IBS municipal)
    const pick = (l: LinhaLegal) => ({ id: l.id, tabela: l.tabela, chave: l.chave, discriminador: l.discriminador, valorTexto: l.valorTexto, fonte: l.fonte, vigenteDesde: l.vigenteDesde, vigenteAte: l.vigenteAte, status: l.status });
    expect(fot.map(pick).sort((a, b) => a.id.localeCompare(b.id))).toEqual(semente.map(pick).sort((a, b) => a.id.localeCompare(b.id)));
    expect(fot.length).toBe(11);
    expect(dataDoMarco(fot, 'INICIO_TRANSICAO_ISS', '2026-06-01')).toBe('2029-01-01');
    expect(dataDoMarco(fot, 'FIM_RESULTADO_TRANSICAO_LUCROS', '2026-06-01')).toBe('2026-01-01');
    expect(dataDoMarco(fot, 'FIM_PIS_COFINS', '2026-06-01')).toBe('2027-01-01');
    expect(dataDoMarco(fot, 'ANO_TESTE_IBS_CBS', '2026-06-01')).toBe('2026-01-01');
    expect(dataDoMarco(fot, 'FIM_DEFIS', '2026-06-01')).toBe('2027-01-01');
    expect(dataDoMarco(fot, 'INICIO_NFSE_NACIONAL_SIMPLES', '2026-06-01')).toBe('2026-11-01');
    expect(dataDoMarco(fot, 'INICIO_CGSN190_MES_SEGUINTE', '2026-06-01')).toBe('2027-01-01');
    expect(dataDoMarco(fot, 'INICIO_OPCAO_IBS_CBS_DAS', '2026-06-01')).toBe('2027-01-01');
    expect(dataDoMarco(fot, 'FIM_REGIME_CAIXA_SIMPLES', '2026-06-01')).toBe('2027-01-01');
    expect(dataDoMarco(fot, 'INICIO_IBS_MUNICIPAL', '2026-06-01')).toBe('2027-01-01');
  });

  it('o marco lido do banco é o do literal antigo (2027-01) e toda linha passa no formato e tem fonte', () => {
    expect(inicioLc214Competencia(fot, '2027-03-01')).toBe(LITERAL_ANTIGO_INICIO_LC214);
    expect(dataDoMarco(fot, 'INICIO_LC214_RBT12', '2026-06-01')).toBe('2027-01-01');
    for (const l of fot) {
      expect(l.fonte.trim()).not.toBe('');
      expect(erroDeFormato({ tabela: 'MARCO_LEGAL', chave: l.chave, discriminador: l.discriminador, valorTexto: l.valorTexto })).toBeNull();
    }
  });

  it('o lookup não depende da data do fato: um PA de 2025 e um de 2030 leem o mesmo marco', () => {
    expect(dataDoMarco(fot, 'INICIO_LC214_RBT12', '2025-01-01')).toBe(dataDoMarco(fot, 'INICIO_LC214_RBT12', '2030-12-01'));
  });

  it('sem linha em vigor o marco recusa (PARAMETRO_LEGAL_AUSENTE), não devolve o literal antigo', () => {
    expect(() => dataDoMarco([], 'INICIO_LC214_RBT12', '2027-03-01')).toThrow(ParametroLegalAusenteError);
  });

  it('PAIS-NA-BORDA-F3 item 19: a migração v3 carrega o texto da semente v3', () => {
    const norm = (s: string) => s.replace(/\r\n/g, '\n');
    const mig = fs.readFileSync(path.resolve(__dirname, '../../../../prisma/migrations/20261216120000_legal_parameters_marco_legal_v3/migration.sql'), 'utf8');
    expect(norm(mig)).toContain(norm(fs.readFileSync(LEGAL_PARAMS_SEED_FILE_MARCO_LEGAL_V3, 'utf8')).trimEnd());
  });

  it('PAIS-NA-BORDA-F3 item 19: a migração v4 carrega o texto da semente v4, só insere e, rodada de novo com as linhas presentes, não muda nada', async () => {
    const norm = (s: string) => s.replace(/\r\n/g, '\n');
    const mig = norm(fs.readFileSync(path.resolve(__dirname, '../../../../prisma/migrations/20261216130000_legal_parameters_marco_legal_v4/migration.sql'), 'utf8'));
    expect(mig).toContain(norm(fs.readFileSync(LEGAL_PARAMS_SEED_FILE_MARCO_LEGAL_V4, 'utf8')).trimEnd());
    const comandos = mig.split('\n').filter((l) => l !== '' && !l.startsWith('--'));
    expect(comandos).toHaveLength(5);
    expect(comandos.every((l) => l.startsWith('INSERT OR IGNORE INTO "legal_parameters"'))).toBe(true);
    const ler = () => prisma.legalParameter.findMany({ where: { tabela: 'MARCO_LEGAL' }, orderBy: { id: 'asc' } });
    const antes = await ler();
    for (let i = 0; i < 2; i++) for (const sql of comandos) expect(await prisma.$executeRawUnsafe(sql)).toBe(0);
    expect(await ler()).toEqual(antes);
  });

  it('PAIS-NA-BORDA-F3 item 22 (INICIO_TRANSICAO_ISS): o fator do ISS segue a linha — 0 até a véspera, 10% no marco; adiado o marco, 2029 volta a 0; sem linha recusa', () => {
    const ehMarco = (l: LinhaLegal) => l.tabela === 'MARCO_LEGAL' && l.chave === 'INICIO_TRANSICAO_ISS';
    expect([fatorReducaoIssBp(LEGAIS_SEMENTE, '2028-12-31'), fatorReducaoIssBp(LEGAIS_SEMENTE, '2029-01-01')]).toEqual([0, 1000]);
    expect(fatorReducaoIssBp(LEGAIS_SEMENTE.map((l) => (ehMarco(l) ? { ...l, valorTexto: '2030-01-01' } : l)), '2029-06-01')).toBe(0);
    const semMarco = LEGAIS_SEMENTE.filter((l) => !ehMarco(l));
    for (const data of ['2028-12-31', '2029-01-01']) expect(() => fatorReducaoIssBp(semMarco, data)).toThrow(ParametroLegalAusenteError);
  });
});
