/**
 * EFICIENCIA-FISCAL PR-5 (BRIEF itens 28 e 29; F-EF-12 a; Emenda 28/10 item 2) — ISS fixo da SUP de SP, contra a tabela oficial
 * SUP 2026 da SF/SP (dossiê pesquisas-legais/fila-2026-10-27-bloco3-eficiencia [D10]): ISS trimestral por profissional, por
 * faixa, a 5 % e a 2 %. Lei SP 13.701 art. 15 §§ 12–13 (progressivo) e art. 16 (alíquota).
 */
import * as fs from 'fs';
import * as path from 'path';
import { erroDeFormato } from '../../../legalParameters/models/formatoLinha';
import { LEGAL_PARAMETER_TABELAS, type LegalParameterTabela } from '../../../legalParameters/models/legalParameter';
import { aplicarIssFixoSup, checklistSup, issFixoTrimestral, tabelaIssFixoSupDe, trimestreDe } from '../issFixoSup';
import { LEGAL_PARAMS_SEED_FILE_ISS_FIXO_SUP, fotografiaSemente, legalParamsSeedRows } from '@test/helpers/legalParams';

const SP = '3550308';
const tabela = () => tabelaIssFixoSupDe(fotografiaSemente(), SP, '2026-06-30')!.tabela;

describe('item 28 — semente ISS_FIXO_SUP (SP, 2026)', () => {
  it('a migração carrega o texto de prisma/data/legal_parameters_iss_fixo_sup_v1.sql e só insere', () => {
    const norm = (s: string) => s.replace(/\r\n/g, '\n');
    const mig = norm(fs.readFileSync(path.resolve(__dirname, '../../../../../prisma/migrations/20261028200100_legal_parameters_iss_fixo_sup/migration.sql'), 'utf8'));
    expect(mig).toContain(norm(fs.readFileSync(LEGAL_PARAMS_SEED_FILE_ISS_FIXO_SUP, 'utf8')).trimEnd());
    expect(mig.split('\n').filter((l) => l.trim() && !l.startsWith('--')).every((l) => l.startsWith('INSERT OR IGNORE INTO "legal_parameters" '))).toBe(true);
  });

  it('1 linha SP PUBLISHED (sai de DRAFT pela Emenda 28/10), 2026-01-01 a 2026-12-31, formato aceito, sem os códigos de uso restrito', () => {
    const [l, ...resto] = legalParamsSeedRows(LEGAL_PARAMS_SEED_FILE_ISS_FIXO_SUP);
    expect(resto).toHaveLength(0);
    expect(LEGAL_PARAMETER_TABELAS).toContain('ISS_FIXO_SUP');
    expect(l).toMatchObject({ tabela: 'ISS_FIXO_SUP', chave: SP, status: 'PUBLISHED', vigenteDesde: '2026-01-01', vigenteAte: '2026-12-31' });
    expect(erroDeFormato({ ...l, tabela: l.tabela as LegalParameterTabela, valorJson: JSON.parse(l.valorJson as string) })).toBeNull();
    expect(l.fonte).toContain('Lei SP 13.701/2003 art. 15');
    expect(l.valorJson).not.toContain('265648');
    expect(tabelaIssFixoSupDe(fotografiaSemente(), SP, '2027-01-01')).toBeNull(); // 2027 exige a correção do ano (§ 5º)
  });
});

describe('item 28 — ISS trimestral por profissional igual à tabela oficial (trunca no centavo)', () => {
  // [faixa: nº de profissionais que cai nela, ISS trimestral por profissional a 5 %, a 2 %] — tabela SUP 2026 da SF/SP.
  const OFICIAL: Array<[number, number, number]> = [
    [5, 362_04, 144_81], [10, 907_25, 362_90], [20, 1_814_51, 725_80], [30, 3_629_04, 1_451_61],
    [50, 5_443_55, 2_177_42], [100, 7_258_07, 2_903_23], [101, 10_887_12, 4_354_84],
  ];
  it.each(OFICIAL)('faixa até %i: 5 %% = %i centavos, 2 %% = %i centavos por profissional', (ate, a5, a2) => {
    const anteriores = OFICIAL.filter(([x]) => x < ate);
    const base = (aliq: 0 | 1) => anteriores.reduce((s, [x, c5, c2], i) => s + BigInt((x - (i === 0 ? 0 : anteriores[i - 1][0])) * (aliq ? c2 : c5)), 0n);
    const n = ate === 101 ? 101 : ate;
    const naFaixa = n - (anteriores.at(-1)?.[0] ?? 0);
    expect(issFixoTrimestral(tabela(), n, '07.01').trimestralCents).toBe(base(0) + BigInt(naFaixa * a5)); // 7.01 ⇒ 5 % (art. 16 IV)
    expect(issFixoTrimestral(tabela(), n, '04.01').trimestralCents).toBe(base(1) + BigInt(naFaixa * a2)); // 4.01 ⇒ 2 % (art. 16 I "a")
  });

  it('progressivo (§ 13): 7 médicos = 5 × 144,81 + 2 × 362,90 = 1.449,85 por trimestre', () => {
    const r = issFixoTrimestral(tabela(), 7, '04.01');
    expect(r).toMatchObject({ trimestralCents: 144_985n, aliquotaBp: 200 });
    expect(r.memoria).toHaveLength(2);
  });

  it('subitem fora do caput do art. 15 (salão 6.01) ⇒ SUP_SUBITEM_INELEGIVEL; profissionais < 1 ⇒ erro', () => {
    expect(() => issFixoTrimestral(tabela(), 3, '06.01')).toThrow(/SUP_SUBITEM_INELEGIVEL/);
    expect(() => issFixoTrimestral(tabela(), 0, '04.01')).toThrow(RangeError);
    expect(issFixoTrimestral(tabela(), 1, '040101').trimestralCents).toBe(144_81n); // aceita o cTribNac de 6 dígitos
  });

  it('checklist do Tema 1.323: nada inferido; sociedade empresária ⇒ SEM_ESTRUTURA_EMPRESARIAL não atendido; SP cita o amparo judicial', () => {
    const c = checklistSup(SP, { sociedadeEmpresaria: true });
    expect(c.map((x) => [x.requisito, x.atendido])).toEqual([
      ['PRESTACAO_PESSOAL', null], ['RESPONSABILIDADE_TECNICA_INDIVIDUAL', null], ['SEM_ESTRUTURA_EMPRESARIAL', false], ['SOCIOS_HABILITADOS', null], ['EXIGENCIA_MUNICIPAL', null],
    ]);
    expect(c[4].fonte).toContain('limitada: exige amparo judicial');
  });
});

describe('item 29 — o ISS fixo no relatório da Fase C', () => {
  const linha = (competencia: string, retido: boolean, vIss: string) => ({ competencia, municipioIbge: SP, retido, documentos: 2, documentosSemIss: 0, divergentes: 0, vServCents: '100000', baseIssCents: '100000', vIssCents: vIss });

  it('troca o ISS próprio pelo fixo (0 nos meses 1–2, o trimestral no mês 3), mantém o retido e cria a linha do mês sem nota', () => {
    const r = aplicarIssFixoSup(
      [linha('2026-01', false, '5000'), linha('2026-01', true, '700'), linha('2026-03', false, '5000')],
      [{ codMun: SP, competencia: '2026-01', vIssCents: 0n }, { codMun: SP, competencia: '2026-02', vIssCents: 0n }, { codMun: SP, competencia: '2026-03', vIssCents: 144_985n }],
    );
    expect(r.map((l) => [l.competencia, l.retido, l.documentos, l.vIssCents])).toEqual([
      ['2026-01', false, 2, '0'], ['2026-01', true, 2, '700'], ['2026-02', false, 0, '0'], ['2026-03', false, 2, '144985'],
    ]);
    expect(trimestreDe('2026-03')).toEqual({ trimestre: 1, fecha: true });
    expect(trimestreDe('2026-11')).toEqual({ trimestre: 4, fecha: false });
  });
});
