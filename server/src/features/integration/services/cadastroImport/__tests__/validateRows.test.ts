import { parseTypedTable, serializeTable } from '../../../../../lib/spreadsheet';
import { customerModule } from '../../../../dynamicTables/domain/presets/modules/people/CustomerModule';
import { productModule, productUnitModule } from '../../../../dynamicTables/domain/presets/modules/product/ProductModule';
import { serviceModule } from '../../../../dynamicTables/domain/presets/modules/service/ServiceModule';
import { ValidatedRowSchema, type CadastroImportKind, type CadastroImportMode } from '../contracts';
import { buildExistingIndex, buildUnitIndex, type ExistingRecord, type ExternalCodeEntry } from '../existingIndex';
import { validateRows } from '../validateRows';

const FIELDS = {
  IMPORT_CUSTOMERS: customerModule.schema.fields,
  IMPORT_PRODUCTS: productModule.schema.fields,
  IMPORT_SERVICES: serviceModule.schema.fields,
};
const units = buildUnitIndex([{ id: 'u1', data: { name: 'Matriz' } }, { id: 'u2', data: { name: 'Filial' } }]);

interface Options {
  records?: ExistingRecord[];
  codes?: ExternalCodeEntry[];
  mode?: CadastroImportMode;
  emailRequired?: boolean;
  /** Tabela instalada sem mínimo declarado nos campos numéricos. */
  withoutMinimum?: boolean;
}

const dropMinimum = <T extends { validation?: { minValue?: number } }>(f: T): T => ({ ...f, validation: { ...f.validation, minValue: undefined } });

/** `lines` em CSV com `;`; a primeira é o cabeçalho. */
async function run(kind: CadastroImportKind, lines: string[], opts: Options = {}) {
  const fields = FIELDS[kind].map((f) => (f.name === 'email' ? { ...f, required: opts.emailRequired ?? false } : f));
  const installed = <T extends (typeof fields)[number]>(list: T[]) => (opts.withoutMinimum ? list.map(dropMinimum) : list);
  const result = validateRows({
    kind,
    mode: opts.mode ?? 'CREATE_AND_UPDATE',
    table: await parseTypedTable(Buffer.from(lines.join('\n'), 'utf8'), 'csv'),
    fields: installed(fields),
    unitFields: installed(productUnitModule.schema.fields),
    existing: buildExistingIndex(opts.records ?? [], opts.codes ?? []),
    units,
    sessionUnitId: 'u1',
  });
  for (const row of result.rows) ValidatedRowSchema.parse(row);
  return result;
}
const codes = (row: { errors: Array<{ field: string; code: string }> }) => row.errors.map((e) => `${e.field}:${e.code}`);

const data = { name: 'Maria', taxId: '123.456.789-09', email: 'maria@x.com', phone: '(11) 98765-4321' };
const maria: ExistingRecord = { id: 'c1', data };
const joao: ExistingRecord = { id: 'c2', data: { name: 'João', email: 'joao@x.com' } };

describe('validar e prever a ação (IP-9, IP-10)', () => {
  it('cria com os valores no formato da tela e a unidade da sessão', async () => {
    const { rows } = await run('IMPORT_CUSTOMERS', [
      'codigo;nome;cpf_cnpj;email;telefone;cep;uf;unidade',
      'A1;Ana;12345678909;ANA@x.com;11987654321;01001000;sp;',
      'A2;Bia;;;;;;Filial',
    ]);
    expect(rows[0]).toMatchObject({ rowNumber: 2, status: 'VALID', action: 'CREATE', externalCode: 'A1', unitId: 'u1' });
    expect(rows[0].data).toEqual({
      name: 'Ana', taxId: '123.456.789-09', email: 'ana@x.com', phone: '(11) 98765-4321', zipCode: '01001-000',
      state: 'SP', mainUnitId: 'u1',
    });
    expect(rows[1].data).toEqual({ name: 'Bia', mainUnitId: 'u2' });
  });

  it('critérios 3 e 9: CPF só em dígitos acha o mesmo cliente; vazio e mesmo valor não entram na gravação', async () => {
    const lines = ['nome;cpf_cnpj;telefone;email', 'Maria S.;12345678909;;MARIA@x.com'];
    const { rows } = await run('IMPORT_CUSTOMERS', lines, { records: [maria] });
    expect(rows[0]).toMatchObject({ action: 'UPDATE', targetId: 'c1', data: { name: 'Maria S.' } });
    expect(Object.keys(rows[0].data)).toEqual(['name']);
  });

  it('critério 12: CNPJ alfanumérico casa só o mesmo; o outro com os mesmos dígitos cria; DV errado é INVALID', async () => {
    const records = [{ id: 'c1', data: { name: 'Empresa', taxId: '12.ABC.345/01DE-35' } }];
    const lines = ['Empresa;12abc34501de35', 'Outra;12.AAA.345/01FA-35', 'Errada;12.ABC.345/01DE-36'];
    const { rows } = await run('IMPORT_CUSTOMERS', ['nome;cpf_cnpj', ...lines], { records });
    expect(rows.map((r) => [r.action, r.targetId])).toEqual([['UPDATE', 'c1'], ['CREATE', null], [null, null]]);
    expect(rows[0].data).not.toHaveProperty('taxId');
    expect(rows[1].data.taxId).toBe('12.AAA.345/01FA-35');
    expect(codes(rows[2])).toEqual(['cpf_cnpj:INVALID_VALUE']);
  });

  it('erro de fórmula não vira nome nem código', async () => {
    const { rows } = await run('IMPORT_PRODUCTS', ['codigo;nome;sku', '#N/A;#REF!;S1']);
    expect(codes(rows[0])).toEqual(['codigo:FORMULA_ERROR', 'nome:FORMULA_ERROR']);
  });

  it('CREATE_ONLY: o existente vira SKIP', async () => {
    const lines = ['nome;email', 'Maria;maria@x.com', 'Nova;n@x.com'];
    const { rows } = await run('IMPORT_CUSTOMERS', lines, { records: [maria], mode: 'CREATE_ONLY' });
    expect(rows.map((r) => r.action)).toEqual(['SKIP', 'CREATE']);
  });

  it('chaves que apontam para cadastros diferentes: INVALID', async () => {
    const lines = ['nome;cpf_cnpj;email', 'X;12345678909;joao@x.com'];
    const { rows } = await run('IMPORT_CUSTOMERS', lines, { records: [maria, joao] });
    expect(rows[0]).toMatchObject({ status: 'INVALID', action: null, targetId: null });
    expect(codes(rows[0])).toEqual(['email:KEY_CONFLICT']);
  });

  it('o mesmo valor em dois cadastros vivos não é escolhido no palpite', async () => {
    const records = [maria, { id: 'c9', data: { name: 'Outra', taxId: '12345678909' } }];
    const { rows } = await run('IMPORT_CUSTOMERS', ['nome;cpf_cnpj', 'X;12345678909'], { records });
    expect(codes(rows[0])).toEqual(['cpf_cnpj:AMBIGUOUS_KEY']);
  });

  it('código externo vale o mais novo e só se o registro está vivo', async () => {
    const entries = ['apagado', 'c2', 'c1'].map((targetId) => ({ externalCode: 'A', targetId }));
    const { rows } = await run('IMPORT_CUSTOMERS', ['codigo;nome', 'A;João', 'B;Novo'], { records: [maria, joao], codes: entries });
    expect(rows.map((r) => [r.action, r.targetId])).toEqual([['UPDATE', 'c2'], ['CREATE', null]]);
  });

  it('repetição no arquivo por QUALQUER chave; linha inválida não ocupa a chave', async () => {
    const { rows } = await run('IMPORT_CUSTOMERS', [
      'codigo;nome;cpf_cnpj;email',
      'A;Um;;um@x.com',
      'B;Dois;;um@x.com',
      'C;Ruim;123;tres@x.com',
      'C;Três;;tres@x.com',
      'A;Quatro;;quatro@x.com',
    ]);
    expect(rows.map((r) => r.status)).toEqual(['VALID', 'INVALID', 'INVALID', 'VALID', 'INVALID']);
    const message = 'A coluna "email" repete o valor da linha 2.';
    expect(rows[1].errors[0]).toEqual({ field: 'email', code: 'DUPLICATE_IN_FILE', message });
    expect(codes(rows[4])).toEqual(['codigo:DUPLICATE_IN_FILE']);
  });

  it('nome nunca é chave: só avisa quando a linha não tem chave nenhuma', async () => {
    const { rows } = await run('IMPORT_CUSTOMERS', ['nome;email', 'maria;', 'Maria;outra@x.com'], { records: [maria] });
    const seen = rows.map((r) => [r.action, r.warnings.map((w) => w.code)]);
    expect(seen).toEqual([['CREATE', ['NAME_ALREADY_EXISTS']], ['CREATE', []]]);
  });

  it('critério 11: tabela instalada que ainda exige e-mail recusa o novo sem e-mail, mas não o existente', async () => {
    const lines = ['nome;cpf_cnpj', 'Sem;', 'Maria;123.456.789-09'];
    const { rows } = await run('IMPORT_CUSTOMERS', lines, { records: [maria], emailRequired: true });
    const message = 'O cadastro de clientes desta conta exige e-mail.';
    expect(rows[0].errors).toEqual([{ field: 'email', code: 'REQUIRED', message }]);
    expect(rows[1]).toMatchObject({ status: 'VALID', action: 'UPDATE' });
  });

  it('critério 6: sku repetido e preço "abc"; o preço vai para a unidade', async () => {
    const lines = ['A;S1;1.234,56;', 'B;S2;10;Filial', 'C;S1;5;', 'D;S4;abc;', 'E;;;Nenhuma', 'F;S6;-1;'];
    const { rows } = await run('IMPORT_PRODUCTS', ['nome;sku;preco_venda;unidade', ...lines]);
    expect(rows.map((r) => r.status)).toEqual(['VALID', 'VALID', 'INVALID', 'INVALID', 'INVALID', 'INVALID']);
    expect(rows[0]).toMatchObject({ unitId: 'u1', unitData: { salePrice: 1234.56 }, data: { sku: 'S1', usageType: 'Sale' } });
    expect(rows[1].unitId).toBe('u2');
    expect(codes(rows[2])).toEqual(['sku:DUPLICATE_IN_FILE']);
    expect(codes(rows[3])).toEqual(['preco_venda:INVALID_VALUE']);
    expect(rows[4].errors[0].message).toBe('A coluna "unidade" não serve: unidade não encontrada ("Nenhuma").');
    expect(rows[5].errors[0].message).toBe('A coluna "preco_venda" não pode ser menor que 0.');
  });

  it('atualização de produto sem a coluna uso não volta o uso para venda', async () => {
    const records = [{ id: 'p1', data: { name: 'A', sku: 'S1', usageType: 'Internal Use' } }];
    const { rows } = await run('IMPORT_PRODUCTS', ['nome;sku', 'A;S1'], { records });
    expect(rows[0]).toMatchObject({ action: 'UPDATE', data: { name: 'A', sku: 'S1' } });
    expect(rows[0].data).not.toHaveProperty('usageType');
  });

  describe('colunas novas de produto (CP-26)', () => {
    const HEAD = 'nome;sku;codigo_barras;unidade_medida;estoque_minimo;ativo';

    it('cada coluna vai para o seu campo; o mínimo é da unidade; ativo vazio é sim só ao criar', async () => {
      const records = [{ id: 'p1', data: { name: 'Velho', sku: 'V', isActive: false } }];
      const lines = ['A;S1;789 1000 315507;CX;3;não', 'B;S2;;;;', 'Velho;V;;;;'];
      const { rows, warnings } = await run('IMPORT_PRODUCTS', [HEAD, ...lines], { records });
      expect(warnings).toEqual([]);
      expect(rows[0]).toMatchObject({ status: 'VALID', action: 'CREATE', unitData: { reorderPoint: 3 } });
      expect(rows[0].data).toEqual({
        name: 'A', sku: 'S1', barcode: '7891000315507', unitOfMeasure: 'CX', isActive: false, usageType: 'Sale',
      });
      expect(rows[1].data).toEqual({ name: 'B', sku: 'S2', isActive: true, usageType: 'Sale' });
      expect(rows[1].unitData).toEqual({});
      expect(rows[2]).toMatchObject({ action: 'UPDATE', data: { name: 'Velho', sku: 'V' } });
      expect(rows[2].data).not.toHaveProperty('isActive');
    });

    it('dígito errado, unidade longa, mínimo quebrado ou negativo: INVALID com a coluna', async () => {
      const lines = ['A;;7891000315508;;;', 'B;;12345;;;', 'C;;;CAIXOTE;;', 'D;;;;2,5;', 'E;;;;-1;', 'F;;;;;talvez'];
      const { rows } = await run('IMPORT_PRODUCTS', [HEAD, ...lines]);
      expect(rows.map((r) => codes(r).join())).toEqual([
        'codigo_barras:INVALID_VALUE', 'codigo_barras:INVALID_VALUE', 'unidade_medida:INVALID_VALUE',
        'estoque_minimo:INVALID_VALUE', 'estoque_minimo:INVALID_VALUE', 'ativo:INVALID_VALUE',
      ]);
    });

    it('código de barras repetido no arquivo ou de outro produto é INVALID; o do próprio produto passa e não é chave', async () => {
      const records = [
        { id: 'p1', data: { name: 'Meu', sku: 'M', barcode: '7891000315507' } },
        { id: 'p2', data: { name: 'Outro', sku: 'O', barcode: '96385074' } },
      ];
      const lines = [
        'Meu;M;7891000315507;;;', 'Novo;N;7891000315507;;;', 'Sem chave;;96385074;;;',
        'X;X;036000291452;;;', 'Y;Y;036000291452;;;', 'Z;Z;4006381333931;KILOGRAMA;;', 'W;W;4006381333931;;;',
      ];
      const { rows } = await run('IMPORT_PRODUCTS', [HEAD, ...lines], { records });
      expect(rows[0]).toMatchObject({ status: 'VALID', action: 'UPDATE', targetId: 'p1' });
      expect(codes(rows[1])).toEqual(['codigo_barras:DUPLICATE_IN_FILE', 'codigo_barras:DUPLICATE_VALUE']);
      expect(codes(rows[2])).toEqual(['codigo_barras:DUPLICATE_VALUE']);
      expect(rows[3].status).toBe('VALID');
      expect(rows[4].errors).toEqual([
        { field: 'codigo_barras', code: 'DUPLICATE_IN_FILE', message: 'A coluna "codigo_barras" repete o valor da linha 5.' },
      ]);
      // Linha inválida não ocupa o código.
      expect([rows[5].status, rows[6].status]).toEqual(['INVALID', 'VALID']);
    });

    it('conta sem os campos novos: a coluna é ignorada com aviso e o padrão não entra', async () => {
      const old = ['barcode', 'unitOfMeasure', 'isActive'];
      const result = validateRows({
        kind: 'IMPORT_PRODUCTS',
        mode: 'CREATE_AND_UPDATE',
        table: await parseTypedTable(Buffer.from(`${HEAD}\nA;S1;7891000315507;UN;3;sim`, 'utf8'), 'csv'),
        fields: productModule.schema.fields.filter((f) => !old.includes(f.name)),
        unitFields: productUnitModule.schema.fields.filter((f) => f.name !== 'reorderPoint'),
        existing: buildExistingIndex([]),
        units,
        sessionUnitId: 'u1',
      });
      expect(result.warnings.map((w) => w.code)).toEqual(Array(4).fill('COLUMN_NOT_IN_TABLE'));
      expect(result.rows[0]).toMatchObject({ status: 'VALID', unitData: {} });
      expect(result.rows[0].data).toEqual({ name: 'A', sku: 'S1', usageType: 'Sale' });
    });
  });

  it('critério 10: serviço sem categoria ou duração é INVALID; ativo vazio é sim só ao criar', async () => {
    const lines = ['A;Corte;;80;45;', 'B;Escova;Cabelo;80;;', 'C;Mão;Unha;30;30;', 'D;Pé;Unha;30;0;não', 'E;Velho;Unha;30;30;'];
    const { rows } = await run('IMPORT_SERVICES', ['codigo;nome;categoria;preco;duracao_min;ativo', ...lines], {
      records: [{ id: 's1', data: { name: 'Velho' } }], codes: [{ externalCode: 'E', targetId: 's1' }],
    });
    expect(codes(rows[0])).toEqual(['categoria:REQUIRED']);
    expect(codes(rows[1])).toEqual(['duracao_min:REQUIRED']);
    expect(rows[2].data).toEqual({ name: 'Mão', category: 'Unha', price: 30, duration: 30, isActive: true });
    expect(rows[3].errors[0].message).toBe('A coluna "duracao_min" não pode ser menor que 1.');
    expect(rows[4].data).not.toHaveProperty('isActive');
  });

  it('coluna desconhecida avisa; arquivo só com cabeçalho é 400', async () => {
    const { warnings } = await run('IMPORT_CUSTOMERS', ['nome;apelido', 'Ana;aninha']);
    expect(warnings).toEqual([{ code: 'UNKNOWN_COLUMN', message: 'A coluna "apelido" não é reconhecida e foi ignorada.' }]);
    await expect(run('IMPORT_CUSTOMERS', ['nome;email'])).rejects.toThrow('nenhuma linha além do cabeçalho');
  });

  it('achado só pelo e-mail com outro CPF é INVALID (mãe e filha com o mesmo e-mail)', async () => {
    const lines = ['Filha;529.982.247-25;maria@x.com', 'Maria;;maria@x.com'];
    const { rows } = await run('IMPORT_CUSTOMERS', ['nome;cpf_cnpj;email', ...lines], { records: [maria] });
    const message = 'O e-mail é de um cadastro com outro CPF ou CNPJ.';
    expect(rows[0].errors).toEqual([{ field: 'cpf_cnpj', code: 'KEY_CONFLICT', message }]);
    expect(rows[1]).toMatchObject({ status: 'VALID', action: 'UPDATE', targetId: 'c1' });
  });

  it('achado pelo código: trocar o CPF é correção e vale, com aviso', async () => {
    const opts = { records: [maria], codes: [{ externalCode: 'A', targetId: 'c1' }] };
    const { rows } = await run('IMPORT_CUSTOMERS', ['codigo;nome;cpf_cnpj;email', 'A;Maria;52998224725;maria@x.com'], opts);
    expect(rows[0]).toMatchObject({ action: 'UPDATE', targetId: 'c1', data: { taxId: '529.982.247-25' } });
    expect(rows[0].warnings.map((w) => w.code)).toEqual(['TAX_ID_CHANGED']);
  });

  it('duas linhas que acham o mesmo cadastro por chaves diferentes: a segunda é INVALID', async () => {
    const opts = { records: [maria], codes: [{ externalCode: 'A', targetId: 'c1' }] };
    const lines = ['A;Um;', ';Dois;12345678909', ';Três;12345678909'];
    const { rows } = await run('IMPORT_CUSTOMERS', ['codigo;nome;cpf_cnpj', ...lines], opts);
    expect(rows.map((r) => r.status)).toEqual(['VALID', 'INVALID', 'INVALID']);
    const message = 'A coluna "cpf_cnpj" aponta para o mesmo cadastro da linha 2.';
    expect(rows[1].errors).toEqual([{ field: 'cpf_cnpj', code: 'DUPLICATE_IN_FILE', message }]);
  });

  it('zeros que o Excel comeu: 8 a 10 vira CPF, 12 ou 13 vira CNPJ, com aviso; 7 é erro', async () => {
    const lines = ['A;12345601', 'B;123456797', 'C;1234567890', 'D;122233000167', 'E;1234567', 'F;12345678909'];
    const { rows } = await run('IMPORT_CUSTOMERS', ['nome;cpf_cnpj', ...lines]);
    expect(rows.map((r) => r.data.taxId)).toEqual([
      '000.123.456-01', '001.234.567-97', '012.345.678-90', '00.122.233/0001-67', undefined, '123.456.789-09',
    ]);
    expect(rows.map((r) => r.warnings.map((w) => w.message))).toEqual([
      ...Array(3).fill(['Completamos com zeros à esquerda: confira o CPF']),
      ['Completamos com zeros à esquerda: confira o CNPJ'], [], [],
    ]);
    expect(codes(rows[4])).toEqual(['cpf_cnpj:INVALID_VALUE']);
  });

  it('telefone com 55 na frente perde o 55, e comparar ignora o 55 dos dois lados', async () => {
    const lines = ['A;5511987654321;', 'B;+55 (11) 3333-4444;', 'Maria;5511987654321;maria@x.com'];
    const { rows } = await run('IMPORT_CUSTOMERS', ['nome;telefone;email', ...lines], { records: [maria] });
    expect(rows.map((r) => r.data.phone)).toEqual(['(11) 98765-4321', '(11) 3333-4444', undefined]);
    const stored = { id: 'c3', data: { name: 'Z', email: 'z@x.com', phone: '+55 11 98765-4321' } };
    const again = await run('IMPORT_CUSTOMERS', ['nome;telefone;email', 'Z;11987654321;z@x.com'], { records: [stored] });
    expect(again.rows[0].data).not.toHaveProperty('phone');
  });

  it('valor negativo é INVALID, declare a tabela um mínimo ou não', async () => {
    for (const withoutMinimum of [false, true]) {
      const product = await run('IMPORT_PRODUCTS', ['nome;preco_venda', 'A;-10', 'B;0'], { withoutMinimum });
      const service = await run('IMPORT_SERVICES', ['nome;categoria;preco;duracao_min', 'Corte;Cabelo;50;-5'], { withoutMinimum });
      expect(product.rows.map((r) => r.status)).toEqual(['INVALID', 'VALID']);
      expect(codes(product.rows[0])).toEqual([expect.stringContaining('preco_venda:')]);
      expect(service.rows[0].status).toBe('INVALID');
      expect(codes(service.rows[0])).toEqual([expect.stringContaining('duracao_min:')]);
    }
  });

  it('mais de 2 casas decimais tem mensagem própria', async () => {
    const lines = ['A;1,005', 'B;R$ 1.234,567', 'C;1.2345', 'D;abc'];
    const { rows } = await run('IMPORT_PRODUCTS', ['nome;preco_venda', ...lines]);
    const specific = 'A coluna "preco_venda" tem mais de 2 casas decimais; arredonde na planilha.';
    expect(rows.slice(0, 3).map((r) => r.errors[0].message)).toEqual([specific, specific, specific]);
    expect(rows[3].errors[0].message).toContain('não tem um valor em reais');
  });

  it('o arquivo de erros corrigido volta igual: o apóstrofo de proteção sai na leitura', async () => {
    const original = { headers: ['nome', 'sku', 'codigo'], rows: [['-Kit', '=A1', '@9'], ["'aspas", "O'Neil", '+1']] };
    const file = await serializeTable(original, 'csv', { excelBr: true });
    const { rows } = await run('IMPORT_PRODUCTS', file.toString('utf8').split('\r\n'));
    expect(rows.map((r) => [r.data.name, r.data.sku, r.externalCode])).toEqual([
      ['-Kit', '=A1', '@9'], ["'aspas", "O'Neil", '+1'],
    ]);
  });
});
