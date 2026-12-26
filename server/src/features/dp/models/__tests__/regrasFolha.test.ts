/**
 * BE-INCR-DP-F2 PR-0R itens 65–67 — a carga `legal_parameters_dp_regras_v1.sql` (gerada por
 * pesquisas-legais/brief-pes4-f2/gerar_carga_regras.py), o formato das tabelas `FOLHA_REGRA` e `DP_CATEGORIA_ENCARGO` e o
 * leitor `regrasFolha`: linha ausente ⇒ `PARAMETRO_LEGAL_AUSENTE`, nunca valor padrão; a virada da EC 141/2026 é vigência.
 */
import { DP_LEGAL_TABLES } from '../legalTables';
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
import { LEGAL_PARAMS_SEED_FILE_DP_REGRAS, LEGAL_PARAMS_SEED_FILE_DP_REGRAS_V2, legalParamsSeedRows } from '@test/helpers/legalParams';
import { ParametroLegalAusenteError, type LinhaLegal } from '../../../legalParameters/models/legalParameter';
import { createFormatRegistry } from '../../../legalParameters/models/formatRegistry';
import { ACCOUNTING_BR_LEGAL_PARAMETER_FORMATS } from '../../../accounting/paises/br/legalParameters';
import { DP_BR_LEGAL_PARAMETER_FORMATS } from '../../paises/br/legalParameters';
import { CATEGORIAS_NUCLEO } from '../vinculo';
import type { Competencia } from '../competencia';
import { encargoDaCategoria, regrasFolha, regraInt, trechosJornada } from '../regrasFolha';

// PAIS-NA-BORDA-F3 item 8: a mesma regra de antes, agora declarada pela borda (contabilidade BR + DP BR).
const erroDeFormato = createFormatRegistry([...ACCOUNTING_BR_LEGAL_PARAMETER_FORMATS, ...DP_BR_LEGAL_PARAMETER_FORMATS]).formatError;

const norm = (s: string) => s.replace(/\r\n/g, '\n');
const LINHAS = legalParamsSeedRows(LEGAL_PARAMS_SEED_FILE_DP_REGRAS) as (LinhaLegal & { fonteSha256: string | null; fonteUrl: string | null })[];
/** O que vale na base: a v1 e a linha que substitui o divisor (D-2026-12-19-DP-DIVISOR-SEIS-DIAS). */
const VIGENTES = [...LINHAS, ...(legalParamsSeedRows(LEGAL_PARAMS_SEED_FILE_DP_REGRAS_V2) as typeof LINHAS)];
const json = (l: LinhaLegal) => (l.valorJson ? JSON.parse(l.valorJson) : undefined);
const v = <T>(r: { valor: T }) => r.valor;

describe('DP-F2 PR-0R — carga legal_parameters_dp_regras_v1.sql', () => {
  it('a migração carrega o texto da carga e só insere', () => {
    const mig = norm(fs.readFileSync(path.resolve(__dirname, '../../../../../prisma/migrations/20261107120000_legal_parameters_dp_regras/migration.sql'), 'utf8'));
    expect(mig).toContain(norm(fs.readFileSync(LEGAL_PARAMS_SEED_FILE_DP_REGRAS, 'utf8')).trimEnd());
    expect(mig.split('\n').filter((l) => l.trim() && !l.startsWith('--')).every((l) => l.startsWith('INSERT OR IGNORE INTO "legal_parameters" '))).toBe(true);
  });

  it('contagem e hash da carga são os registrados no PR (mudar sem regerar pelo script quebra aqui)', () => {
    expect(LINHAS.filter((l) => l.tabela === 'FOLHA_REGRA')).toHaveLength(25);
    expect(LINHAS.filter((l) => l.tabela === 'DP_CATEGORIA_ENCARGO')).toHaveLength(4);
    expect(createHash('sha256').update(norm(fs.readFileSync(LEGAL_PARAMS_SEED_FILE_DP_REGRAS, 'utf8'))).digest('hex')).toBe('c90636306e0fef98bd4b541b6416d88382fad00c999c219986c932c459f00a72');
  });

  it('item 65 — toda linha é PUBLISHED, tem fonte e id único; só as duas decisões registradas ficam sem SHA de arquivo', () => {
    for (const l of LINHAS) expect([l.status, l.fonte.length > 0]).toEqual(['PUBLISHED', true]);
    expect(new Set(LINHAS.map((l) => l.id)).size).toBe(LINHAS.length);
    expect(LINHAS.filter((l) => l.fonteSha256 === null).map((l) => l.id).sort()).toEqual(['dp-regra-arredondamento-2026', 'dp-regra-divisor-2026']);
  });

  it('itens 65–66 — toda linha está no formato da tabela; as duas tabelas estão no catálogo do DP (DRAFT → PUBLISHED → REVOKED, item 75)', () => {
    const fora = LINHAS.map((l) => ({ id: l.id, erro: erroDeFormato({ ...l, tabela: l.tabela as never, valorJson: json(l) }) })).filter((x) => x.erro !== null);
    expect(fora).toEqual([]);
    expect(DP_LEGAL_TABLES).toEqual(expect.arrayContaining(['FOLHA_REGRA', 'DP_CATEGORIA_ENCARGO']));
  });

  it('formato recusa chave fora do catálogo, texto fora das formas do código e inteiro fora da faixa', () => {
    expect(erroDeFormato({ tabela: 'FOLHA_REGRA', chave: 'HE_ADICIONAL_INVENTADO', valorInt: 1 })).toMatch(/chave fora do catálogo/);
    expect(erroDeFormato({ tabela: 'FOLHA_REGRA', chave: 'SALARIO_HORA_DIVISOR', valorTexto: 'POR_220' })).toMatch(/SEMANA_SEIS_DIAS\|DIAS_DE_TRABALHO_DA_ESCALA/);
    expect(erroDeFormato({ tabela: 'FOLHA_REGRA', chave: 'REPOUSO_DIAS_MIN', valorInt: 8 })).toMatch(/0\.\.7/);
    expect(erroDeFormato({ tabela: 'FOLHA_REGRA', chave: 'HE_ADICIONAL_BP', valorTexto: '5000' })).toMatch(/valorInt/);
    expect(erroDeFormato({ tabela: 'DP_CATEGORIA_ENCARGO', chave: '101', valorJson: { inss: 'EMPREGADO', fgtsChave: 'FGTS_10', irrf: true } })).toMatch(/fgtsChave/);
  });
});

describe('D-2026-12-19-DP-DIVISOR-SEIS-DIAS — carga legal_parameters_dp_regras_v2.sql', () => {
  it('a migração carrega o texto da carga e só insere uma linha', () => {
    const mig = norm(fs.readFileSync(path.resolve(__dirname, '../../../../../prisma/migrations/20261224120000_legal_parameters_dp_divisor_seis_dias/migration.sql'), 'utf8'));
    const comandos = mig.split('\n').filter((l) => l.trim() && !l.startsWith('--'));
    expect(comandos).toEqual([norm(fs.readFileSync(LEGAL_PARAMS_SEED_FILE_DP_REGRAS_V2, 'utf8')).trimEnd()]);
    expect(comandos[0].startsWith('INSERT OR IGNORE INTO "legal_parameters" ')).toBe(true);
  });

  it('a linha nova substitui a da escala na mesma vigência, no formato da tabela, e diz que nenhum contador assinou', () => {
    const [nova, ...resto] = VIGENTES.slice(LINHAS.length);
    const antiga = LINHAS.find((l) => l.id === 'dp-regra-divisor-2026')!;
    expect(resto).toEqual([]);
    expect([nova.supersedesId, nova.status, nova.valorTexto]).toEqual([antiga.id, 'PUBLISHED', 'SEMANA_SEIS_DIAS']);
    expect([nova.chave, nova.vigenteDesde, nova.vigenteAte]).toEqual([antiga.chave, antiga.vigenteDesde, antiga.vigenteAte]);
    expect(nova.fonte).toContain('sem conferência assinada por contador');
    expect(erroDeFormato({ ...nova, tabela: nova.tabela as never, valorJson: undefined })).toBeNull();
  });
});

describe('DP-F2 PR-0R item 67 — regrasFolha(fotografia, data)', () => {
  it('valores iniciais em 2026-03-15, cada um com a linha de onde veio', () => {
    const r = regrasFolha(LINHAS, '2026-03-15');
    expect({
      he: v(r.heAdicionalBp), heRepouso: v(r.heRepousoAdicionalBp),
      noturno: [v(r.noturno.adicionalBp), v(r.noturno.horaSegundos), v(r.noturno.inicioMin), v(r.noturno.fimMin)],
      afast: v(r.afastamentoDiasEmpresa), base: v(r.mensalistaBaseDias), semana: v(r.semanaDsrInicio),
      limite: v(r.jornadaLimiteSemanalMin), repouso: v(r.repousoDiasMin), divisor: v(r.salarioHoraDivisor),
      arrInss: v(r.arredondamentoInss), arr: v(r.arredondamento), sf: v(r.salarioFamiliaIdadeMax),
    }).toEqual({
      he: 5000, heRepouso: 10000, noturno: [2000, 3150, 1320, 300], afast: 15, base: 30, semana: 'SEG',
      limite: 2640, repouso: 1, divisor: 'SEMANA_SEIS_DIAS', arrInss: 'TRUNCAR_POR_FAIXA', arr: 'MEIO_PARA_CIMA_CENTAVO', sf: 14,
    });
    expect(r.heAdicionalBp.linhaId).toBe('dp-regra-he-adicional-1988');
    expect(Object.fromEntries(CATEGORIAS_NUCLEO.map((c) => [c, v(r.encargoPorCategoria[c])]))).toEqual({
      '101': { inss: 'EMPREGADO', fgtsChave: 'FGTS_BP', irrf: true },
      '103': { inss: 'EMPREGADO', fgtsChave: 'FGTS_APRENDIZ_BP', irrf: true },
      '901': { inss: 'NENHUM', fgtsChave: null, irrf: true },
      '723': { inss: 'CONTRIBUINTE_INDIVIDUAL', fgtsChave: null, irrf: true },
    });
  });

  it('EC 141/2026 é vigência, não data no código: 44 h → 42 h em 16/12/2026 → 40 h em 16/12/2027; 1 → 2 dias de repouso; divisor de seis dias antes e depois', () => {
    const em = (d: string) => {
      const r = regrasFolha(VIGENTES, d);
      return [v(r.jornadaLimiteSemanalMin), v(r.repousoDiasMin), v(r.salarioHoraDivisor)];
    };
    expect(em('2026-12-15')).toEqual([2640, 1, 'SEMANA_SEIS_DIAS']);
    expect(em('2026-12-16')).toEqual([2520, 2, 'SEMANA_SEIS_DIAS']);
    expect(em('2027-12-15')).toEqual([2520, 2, 'SEMANA_SEIS_DIAS']);
    expect(em('2027-12-16')).toEqual([2400, 2, 'SEMANA_SEIS_DIAS']);
    expect(regrasFolha(VIGENTES, '2026-12-16').salarioHoraDivisor.linhaId).toBe('dp-regra-divisor-2026-v2');
  });

  it('linha ausente ⇒ ParametroLegalAusenteError nomeando tabela, chave e data; nunca o valor de outra vigência', () => {
    const sem = LINHAS.filter((l) => l.id !== 'dp-regra-jornada-limite-2027');
    expect(() => regrasFolha(sem, '2028-01-01')).toThrow(ParametroLegalAusenteError);
    expect(() => regrasFolha(sem, '2028-01-01')).toThrow('Sem linha vigente de FOLHA_REGRA/JORNADA_LIMITE_SEMANAL_MIN em 2028-01-01');
    // Antes da 1ª vigência das decisões registradas (2026-01-01) o leitor não inventa arredondamento.
    expect(() => regrasFolha(LINHAS, '2025-12-31')).toThrow('FOLHA_REGRA/ARREDONDAMENTO_INSS em 2025-12-31');
  });

  it('item 66 — categoria sem linha ⇒ PARAMETRO_LEGAL_AUSENTE; texto fora das formas do código ⇒ ausente', () => {
    expect(() => encargoDaCategoria(LINHAS, '701', '2026-03-15')).toThrow('DP_CATEGORIA_ENCARGO/701 em 2026-03-15');
    const torta = LINHAS.map((l) => (l.chave === 'SALARIO_HORA_DIVISOR' ? { ...l, valorTexto: 'POR_220' } : l));
    expect(() => regrasFolha(torta, '2026-03-15')).toThrow('FOLHA_REGRA/SALARIO_HORA_DIVISOR');
  });

  it('linha DRAFT ou substituída não vale; a substituta PUBLISHED vale', () => {
    const base = LINHAS.find((l) => l.chave === 'HE_ADICIONAL_BP')!;
    const nova = { ...base, id: 'nova', valorInt: 6000, supersedesId: base.id };
    expect(v(regraInt([...LINHAS, { ...nova, status: 'DRAFT' }], 'HE_ADICIONAL_BP', '2026-03-15'))).toBe(5000);
    expect(v(regraInt([...LINHAS, nova], 'HE_ADICIONAL_BP', '2026-03-15'))).toBe(6000);
  });
});

describe('trechosJornada — o mês cortado onde o limite semanal ou o repouso mínimo muda (DSR fatiado, dono 24/12)', () => {
  const trechos = (competencia: string, foto: readonly LinhaLegal[] = VIGENTES) =>
    trechosJornada(foto, competencia as Competencia).map((t) => [t.inicio, t.fim, t.limiteSemanalMin.valor, t.repousoDiasMin.valor]);

  it('12/2026 sai em dois trechos, na data da linha da EC 141; os meses vizinhos saem inteiros', () => {
    expect(trechos('2026-11')).toEqual([['2026-11-01', '2026-11-30', 2640, 1]]);
    expect(trechos('2026-12')).toEqual([['2026-12-01', '2026-12-15', 2640, 1], ['2026-12-16', '2026-12-31', 2520, 2]]);
    expect(trechos('2027-01')).toEqual([['2027-01-01', '2027-01-31', 2520, 2]]);
  });

  it('o corte vem da linha: outra data corta noutro dia, e linha nova com o mesmo valor não corta', () => {
    const base = LINHAS.find((l) => l.chave === 'JORNADA_LIMITE_SEMANAL_MIN' && l.valorInt === 2640)!;
    const nova = (valorInt: number): LinhaLegal[] => [
      ...VIGENTES.map((l) => (l.id === base.id ? { ...l, vigenteAte: '2026-03-09' } : l)),
      { ...base, id: 'nova', vigenteDesde: '2026-03-10', valorInt },
    ];
    expect(trechos('2026-03', nova(2600))).toEqual([['2026-03-01', '2026-03-09', 2640, 1], ['2026-03-10', '2026-03-31', 2600, 1]]);
    expect(trechos('2026-03', nova(2640))).toEqual([['2026-03-01', '2026-03-31', 2640, 1]]);
  });

  it('linha ausente num trecho é ausência nomeada, nunca o valor do outro', () => {
    const sem = VIGENTES.filter((l) => !(l.chave === 'REPOUSO_DIAS_MIN' && l.valorInt === 1));
    expect(() => trechos('2026-12', sem)).toThrow('FOLHA_REGRA/REPOUSO_DIAS_MIN em 2026-12-15');
  });
});
