import { CODIGOS_OBRIGACAO_REAL, CODIGOS_RECEITA, CODIGOS_VEDACAO_SIMPLES, type ItemCatalogo } from '../regimeElegibilidade';

/**
 * BE-INCR-EFICIENCIA-FISCAL-EMENDA-MONTADOR-UNICO item 2: um código por inciso da Res. CGSN 140 art. 15 (I–XXVII) e da
 * Lei 9.718 art. 14 (I–VII), nenhum repetido, todo código com base e descrição.
 */
const ROMANOS = [
  'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV',
  'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI', 'XXII', 'XXIII', 'XXIV', 'XXV', 'XXVI', 'XXVII',
];

describe('regimeElegibilidade (BR) — catálogo de vedações e obrigações (item 2)', () => {
  it('27 vedações ao Simples, uma por inciso do art. 15, em ordem', () => {
    expect(CODIGOS_VEDACAO_SIMPLES).toHaveLength(27);
    expect(CODIGOS_VEDACAO_SIMPLES.map((c) => c.inciso)).toEqual(ROMANOS);
    for (const c of CODIGOS_VEDACAO_SIMPLES) {
      expect(c.codigo.startsWith('VEDACAO_SIMPLES_')).toBe(true);
      expect(c.base).toContain(`Res. CGSN 140/2018 art. 15 ${c.inciso};`);
      expect(c.base).toMatch(/LC 123\/2006 art\. (3º|17)/);
    }
  });

  it('7 obrigações ao Real, uma por inciso do art. 14 da Lei 9.718, em ordem', () => {
    expect(CODIGOS_OBRIGACAO_REAL).toHaveLength(7);
    expect(CODIGOS_OBRIGACAO_REAL.map((c) => c.inciso)).toEqual(ROMANOS.slice(0, 7));
    for (const c of CODIGOS_OBRIGACAO_REAL) {
      expect(c.codigo.startsWith('OBRIGACAO_REAL_')).toBe(true);
      expect(c.base).toBe(`Lei 9.718/1998 art. 14 ${c.inciso}`);
    }
  });

  it('nenhum código repetido entre os três catálogos (27 + 7 + receita)', () => {
    const todos = [
      ...CODIGOS_VEDACAO_SIMPLES.map((c) => c.codigo),
      ...CODIGOS_OBRIGACAO_REAL.map((c) => c.codigo),
      ...CODIGOS_RECEITA,
    ];
    expect(new Set(todos).size).toBe(todos.length);
    expect(todos).toHaveLength(27 + 7 + CODIGOS_RECEITA.length);
  });

  it('todo código tem base e descrição não vazias', () => {
    for (const c of [...CODIGOS_VEDACAO_SIMPLES, ...CODIGOS_OBRIGACAO_REAL]) {
      expect(c.base.trim()).not.toBe('');
      expect(c.descricao.trim()).not.toBe('');
    }
  });

  it('conferência: receita no inciso I dos dois artigos; cadastro só nos deriváveis do §2 do BRIEF (II, IV–VI, XIII, XXIII)', () => {
    const porConferencia = (k: string) => CODIGOS_VEDACAO_SIMPLES.filter((c) => c.conferencia === k).map((c) => c.inciso);
    expect(porConferencia('RECEITA')).toEqual(['I']);
    expect(porConferencia('CADASTRO')).toEqual(['II', 'IV', 'V', 'VI', 'XIII', 'XXIII']);
    expect(CODIGOS_OBRIGACAO_REAL.filter((c) => c.conferencia !== 'DECLARACAO').map((c) => c.inciso)).toEqual(['I']);
  });

  it('vigência e exceções: só os incisos que a LC 214/2025 mudou e os que os §§ 1º a 3º ressalvam', () => {
    const itens: ReadonlyArray<ItemCatalogo<string>> = CODIGOS_VEDACAO_SIMPLES;
    const com = (k: 'redacaoAte2024' | 'divergencia2025' | 'excecao') => itens.filter((c) => c[k] !== undefined).map((c) => c.inciso);
    expect(com('redacaoAte2024')).toEqual(['VI', 'XIII', 'XXIII', 'XXVII']);
    expect(com('divergencia2025')).toEqual(['XXIII', 'XXVII']);
    expect(com('excecao')).toEqual(['V', 'VIII', 'XII', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI', 'XXII', 'XXIII']);
  });
});
