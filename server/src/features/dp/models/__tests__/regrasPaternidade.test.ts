/**
 * BE-INCR-DP-PATERNIDADE PR-1c itens 1 a 7 — a carga `legal_parameters_dp_paternidade_v1.sql` e o leitor `regrasPaternidade`
 * (§3.4 do BRIEF): a duração segue a data do fato, 2026 e 2029 não têm número e a folha de 2026 não muda.
 */
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
import { LEGAL_PARAMS_SEED_FILE_DP_REGRAS, legalParamsSeedRows } from '@test/helpers/legalParams';
import { ParametroLegalAusenteError } from '../../../legalParameters/models/legalParameter';
import { createFormatRegistry } from '../../../legalParameters/models/formatRegistry';
import { ACCOUNTING_BR_LEGAL_PARAMETER_FORMATS } from '../../../accounting/paises/br/legalParameters';
import { DP_BR_LEGAL_PARAMETER_FORMATS } from '../../paises/br/legalParameters';
import { regraInt, regrasFolha, regrasPaternidade } from '../regrasFolha';

const PRISMA = path.resolve(__dirname, '../../../../../prisma');
const CARGA = path.join(PRISMA, 'data/legal_parameters_dp_paternidade_v1.sql');
const MIGRACAO = path.join(PRISMA, 'migrations/20261220120000_legal_parameters_dp_paternidade/migration.sql');
const ler = (f: string) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const LINHAS = legalParamsSeedRows(CARGA);
const REGRAS_F2 = legalParamsSeedRows(LEGAL_PARAMS_SEED_FILE_DP_REGRAS);
const erroDeFormato = createFormatRegistry([...ACCOUNTING_BR_LEGAL_PARAMETER_FORMATS, ...DP_BR_LEGAL_PARAMETER_FORMATS]).formatError;

describe('DP-PATERNIDADE PR-1c — carga', () => {
  it('item 6 — a migração carrega o texto da carga e só insere', () => {
    const mig = ler(MIGRACAO);
    expect(mig).toContain(ler(CARGA).trimEnd());
    expect(mig.split('\n').filter((l) => l.trim() && !l.startsWith('--')).every((l) => l.startsWith('INSERT OR IGNORE INTO "legal_parameters" '))).toBe(true);
  });

  it('item 6 — contagem e hash da carga são os registrados no PR', () => {
    expect(LINHAS).toHaveLength(6);
    expect(createHash('sha256').update(ler(CARGA)).digest('hex')).toBe('de52642165e7f093e61bf977731ba214d9fda2f72d04f8094350eb6274b38007');
  });

  it('item 2 — valor, vigência e artigo de cada linha', () => {
    expect(LINHAS.map((l) => [l.chave, l.valorInt, l.vigenteDesde, l.vigenteAte, l.fonte])).toEqual([
      ['PATERNIDADE_DIAS', 10, '2027-01-01', '2027-12-31', 'Lei 15.371/2026 art. 11 I'],
      ['PATERNIDADE_DIAS', 15, '2028-01-01', '2028-12-31', 'Lei 15.371/2026 art. 11 II'],
      ['PATERNIDADE_ACRESCIMO_DEFICIENCIA_DIAS', 4, '2027-01-01', '2027-12-31', 'Lei 15.371/2026 art. 12'],
      ['PATERNIDADE_ACRESCIMO_DEFICIENCIA_DIAS', 5, '2028-01-01', '2028-12-31', 'Lei 15.371/2026 art. 12'],
      ['PATERNIDADE_EMPRESA_CIDADA_DIAS', 15, '2027-01-01', null, 'Lei 11.770/2008 art. 1º II (redação da Lei 15.371/2026 art. 10)'],
      ['PATERNIDADE_ESTABILIDADE_MESES', 1, '2027-01-01', null, 'Lei 15.371/2026 art. 4º'],
    ]);
  });

  it('item 2 — toda linha é PUBLISHED, com id único, no formato e com o SHA do texto no dossiê', () => {
    const dossie = JSON.parse(ler(path.resolve(PRISMA, '../../pesquisas-legais/dp-paternidade-2027/manifest.json')));
    const [doc] = dossie.documentos;
    expect(new Set(LINHAS.map((l) => l.id)).size).toBe(LINHAS.length);
    for (const l of LINHAS) {
      expect([l.status, l.fonteUrl, l.fonteSha256]).toEqual(['PUBLISHED', doc.url, doc.sha256]);
      expect(erroDeFormato({ ...l, tabela: l.tabela as never, valorJson: undefined })).toBeNull();
    }
  });
});

describe('DP-PATERNIDADE PR-1c — regrasPaternidade pela data do fato', () => {
  it.each([
    ['2027-01-01', 10, 4, 'dp-paternidade-dias-2027'],
    ['2027-12-31', 10, 4, 'dp-paternidade-dias-2027'],
    ['2028-01-01', 15, 5, 'dp-paternidade-dias-2028'],
    ['2028-12-31', 15, 5, 'dp-paternidade-dias-2028'],
  ])('R1, R2, R19 — fato em %s: %i dias, acréscimo de %i', (data, dias, acrescimo, linhaId) => {
    const r = regrasPaternidade(LINHAS, data);
    expect([r.dias.valor, r.dias.linhaId]).toEqual([dias, linhaId]);
    expect(r.acrescimoDeficienciaDias.valor).toBe(acrescimo);
    expect([r.empresaCidadaDias.valor, r.estabilidadeMeses.valor]).toEqual([15, 1]);
  });

  it.each(['2026-12-31', '2029-01-01'])('R1, R3 — fato em %s: parâmetro ausente, sem cair na vigência vizinha', (data) => {
    expect(() => regrasPaternidade(LINHAS, data)).toThrow(ParametroLegalAusenteError);
    for (const chave of ['PATERNIDADE_DIAS', 'PATERNIDADE_ACRESCIMO_DEFICIENCIA_DIAS'] as const) {
      expect(() => regraInt(LINHAS, chave, data)).toThrow(ParametroLegalAusenteError);
    }
  });

  it('item 5 — regrasFolha de 2026 é idêntica com e sem a carga, e não lê chave de paternidade', () => {
    const antes = regrasFolha(REGRAS_F2, '2026-03-15');
    expect(regrasFolha([...REGRAS_F2, ...LINHAS], '2026-03-15')).toEqual(antes);
    expect(JSON.stringify(regrasFolha([...REGRAS_F2, ...LINHAS], '2027-03-15'))).not.toContain('dp-paternidade-');
  });
});
