import { ValidationError } from '../../../../lib/errors';
import type { CadastroImportKind } from './contracts';

/**
 * As colunas de cada planilha, num lugar só: o modelo para baixar, a validação e a tela partem daqui
 * (BE-INCR-IMPORTACAO-PLANILHA §4). Coluna ou tipo novo entra nesta lista.
 */
export type ColumnType =
  | 'code' | 'text' | 'email' | 'taxId' | 'phone' | 'cep' | 'uf' | 'money' | 'integer' | 'usage' | 'yesNo' | 'unit' | 'barcode';

export interface CadastroColumn {
  /** Nome em português: o do modelo e o das mensagens de erro. */
  name: string;
  /** Apelido aceito em inglês. */
  en: string;
  type: ColumnType;
  /** Obrigatória na planilha (`*` no modelo). */
  required?: true;
  /** Campo da tabela. Sem ele, a coluna não grava (código externo, unidade do preço). */
  field?: string;
  /** O campo é da linha `productUnits` da unidade, não da tabela do tipo. */
  perUnit?: true;
  example: string;
}

const code: CadastroColumn = { name: 'codigo', en: 'code', type: 'code', example: 'A-001' };
const unit: CadastroColumn = { name: 'unidade', en: 'unit', type: 'unit', example: '' };
const active: CadastroColumn = { name: 'ativo', en: 'active', type: 'yesNo', field: 'isActive', example: 'sim' };
const text = (name: string, en: string, field: string, example: string): CadastroColumn => ({
  name, en, type: 'text', field, example,
});
const nome = (example: string): CadastroColumn => ({ ...text('nome', 'name', 'name', example), required: true });

export const CADASTRO_COLUMNS: Record<CadastroImportKind, readonly CadastroColumn[]> = {
  IMPORT_CUSTOMERS: [
    code,
    nome('Maria da Silva'),
    { name: 'cpf_cnpj', en: 'tax_id', type: 'taxId', field: 'taxId', example: '123.456.789-09' },
    { name: 'email', en: 'email', type: 'email', field: 'email', example: 'maria@exemplo.com.br' },
    { name: 'telefone', en: 'phone', type: 'phone', field: 'phone', example: '(11) 98765-4321' },
    text('inscricao_estadual', 'state_registration', 'stateRegistration', ''),
    { name: 'cep', en: 'zip_code', type: 'cep', field: 'zipCode', example: '01001-000' },
    text('rua', 'street', 'street', 'Praça da Sé'),
    text('numero', 'number', 'addressNumber', '100'),
    text('complemento', 'complement', 'addressComplement', 'sala 2'),
    text('bairro', 'neighborhood', 'neighborhood', 'Sé'),
    text('cidade', 'city', 'city', 'São Paulo'),
    { name: 'uf', en: 'state', type: 'uf', field: 'state', example: 'SP' },
    { ...unit, field: 'mainUnitId' },
  ],
  IMPORT_PRODUCTS: [
    code,
    nome('Shampoo 300 ml'),
    text('marca', 'brand', 'brand', 'Marca'),
    text('sku', 'sku', 'sku', 'SH-300'),
    text('categoria', 'category', 'category', 'Cabelo'),
    { name: 'uso', en: 'usage', type: 'usage', field: 'usageType', example: 'venda' },
    { name: 'preco_venda', en: 'sale_price', type: 'money', field: 'salePrice', perUnit: true, example: '49,90' },
    { name: 'codigo_barras', en: 'barcode', type: 'barcode', field: 'barcode', example: '7891000315507' },
    text('unidade_medida', 'unit_of_measure', 'unitOfMeasure', 'UN'),
    { name: 'estoque_minimo', en: 'minimum_stock', type: 'integer', field: 'reorderPoint', perUnit: true, example: '5' },
    active,
    unit,
  ],
  IMPORT_SERVICES: [
    code,
    nome('Corte feminino'),
    { ...text('categoria', 'category', 'category', 'Cabelo'), required: true },
    { name: 'preco', en: 'price', type: 'money', field: 'price', required: true, example: '80,00' },
    { name: 'duracao_min', en: 'duration_min', type: 'integer', field: 'duration', required: true, example: '45' },
    active,
  ],
  IMPORT_STOCK: [
    { name: 'sku_ou_codigo', en: 'sku_or_code', type: 'text', required: true, example: 'SH-300' },
    { name: 'quantidade', en: 'quantity', type: 'integer', required: true, example: '10' },
    { name: 'custo_unitario', en: 'unit_cost', type: 'money', required: true, example: '12,50' },
  ],
};

/** Sem diferenciar maiúscula, acento nem espaço nas pontas. */
export const foldText = (value: string): string =>
  value.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export interface HeaderMap {
  /** Posição no arquivo de cada coluna reconhecida. */
  columns: Array<{ column: CadastroColumn; index: number }>;
  /** Cabeçalhos que ninguém reconhece: ignorados, com aviso. */
  ignored: string[];
}

/** Lê o cabeçalho. Falta de obrigatória ou coluna repetida é erro do arquivo (400), antes de qualquer linha. */
export function mapHeaders(kind: CadastroImportKind, headers: string[]): HeaderMap {
  const byName = new Map<string, CadastroColumn>();
  for (const column of CADASTRO_COLUMNS[kind]) {
    byName.set(column.name, column);
    byName.set(column.en, column);
  }

  const columns: HeaderMap['columns'] = [];
  const ignored: string[] = [];
  const seen = new Set<string>();
  headers.forEach((header, index) => {
    // `*` no fim é a marca de obrigatória do modelo.
    const key = foldText(header).replace(/\s*\*+$/, '');
    if (key === '') return;
    const column = byName.get(key);
    if (!column) {
      ignored.push(header);
      return;
    }
    if (seen.has(column.name)) {
      throw new ValidationError(`A coluna "${column.name}" aparece mais de uma vez no arquivo.`);
    }
    seen.add(column.name);
    columns.push({ column, index });
  });

  const missing = CADASTRO_COLUMNS[kind].filter((c) => c.required && !seen.has(c.name)).map((c) => `"${c.name}"`);
  if (missing.length > 0) {
    throw new ValidationError(`Falta a coluna obrigatória ${missing.join(', ')} no arquivo.`);
  }
  return { columns, ignored };
}

/** A linha é a de exemplo do modelo, sem mudança: cada coluna com o valor do modelo, e as sem exemplo vazias. */
export function isExampleRow(kind: CadastroImportKind, headers: HeaderMap, cells: readonly string[]): boolean {
  const texts = new Map(headers.columns.map(({ column, index }) => [column.name, cells[index]]));
  return CADASTRO_COLUMNS[kind].every((column) => (texts.get(column.name) ?? '') === column.example);
}
