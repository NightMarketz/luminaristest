import { handleApiError } from '@/lib/apiUtils';
import { CadastroImportError } from '@/lib/errors';
import type { Response } from 'express';
import {
  CadastroImportErrorSchema,
  CreateCadastroImportSchema,
  UndoCadastroImportSchema,
  ListCadastroImportRowsQuerySchema,
  ListCadastroImportJobsQuerySchema,
  decodeRowIssues,
  encodeRowIssues,
} from '../CadastroImportDto';

describe('IP-20: contrato da importação de cadastro', () => {
  it('envio: padrões; `force` é texto ("false" não vira true); chave desconhecida recusa', () => {
    expect(CreateCadastroImportSchema.parse({ kind: 'IMPORT_CUSTOMERS' })).toEqual({
      kind: 'IMPORT_CUSTOMERS',
      mode: 'CREATE_AND_UPDATE',
      force: 'false',
    });
    expect(CreateCadastroImportSchema.safeParse({ kind: 'IMPORT_JOURNAL_ENTRIES' }).success).toBe(false);
    expect(CreateCadastroImportSchema.safeParse({ kind: 'IMPORT_SERVICES', force: true }).success).toBe(false);
    expect(CreateCadastroImportSchema.safeParse({ kind: 'IMPORT_SERVICES', unitId: 'u' }).success).toBe(false);
  });

  it('EV-25: a data é obrigatória no estoque e recusada nos outros; data que não existe no calendário recusa', () => {
    const aceita = (corpo: object) => CreateCadastroImportSchema.safeParse(corpo).success;
    expect(aceita({ kind: 'IMPORT_STOCK', date: '2026-10-15' })).toBe(true);
    expect(aceita({ kind: 'IMPORT_STOCK' })).toBe(false);
    expect(aceita({ kind: 'IMPORT_STOCK', date: '2026-02-30' })).toBe(false);
    expect(aceita({ kind: 'IMPORT_PRODUCTS', date: '2026-10-15' })).toBe(false);
    expect(UndoCadastroImportSchema.parse({})).toEqual({});
    expect(UndoCadastroImportSchema.safeParse({ reversalDate: '2026-02-30' }).success).toBe(false);
    expect(UndoCadastroImportSchema.safeParse({ date: '2026-10-15' }).success).toBe(false);
  });

  it('paginação: linhas 100 (até 200), jobs até 50', () => {
    expect(ListCadastroImportRowsQuerySchema.parse({})).toEqual({ page: 1, limit: 100 });
    expect(ListCadastroImportRowsQuerySchema.safeParse({ limit: '201' }).success).toBe(false);
    expect(ListCadastroImportJobsQuerySchema.safeParse({ limit: '51' }).success).toBe(false);
  });

  it('erros e avisos da linha vão e voltam; a coluna guarda o primeiro código e campo', () => {
    const errors = [
      { field: 'cpf_cnpj', code: 'INVALID_TAX_ID', message: 'CPF ou CNPJ inválido.' },
      { field: 'uf', code: 'INVALID_UF', message: 'UF inválida.' },
    ];
    const warnings = [{ code: 'NAME_ALREADY_EXISTS', message: 'Já existe item com este nome.' }];
    const colunas = encodeRowIssues(errors, warnings);
    expect([colunas.errorCode, colunas.field]).toEqual(['INVALID_TAX_ID', 'cpf_cnpj']);
    expect(decodeRowIssues(colunas.errorMessage)).toEqual({ errors, warnings });
    expect(encodeRowIssues([])).toEqual({ errorCode: null, field: null, errorMessage: null });
    expect(decodeRowIssues(null)).toEqual({ errors: [], warnings: [] });
  });

  it.each([
    [409, { code: 'FILE_ALREADY_IMPORTED', details: { previousJobId: 'j', importedAt: '2026-12-24T00:00:00.000Z', remaining: 0 } }],
    [409, { code: 'JOB_BUSY', details: { jobId: 'j' } }],
    [409, { code: 'INVALID_STATE', details: { status: 'UNDONE' } }],
    [409, { code: 'PREVIEW_EXPIRED', details: { previewExpiresAt: '2027-01-23T00:00:00.000Z' } }],
    [400, { code: 'IMPORT_TOO_MANY_ROWS', details: { rows: 5001, max: 5000 } }],
  ])('%s: o cliente recebe code e details', (status, body) => {
    const parsed = CadastroImportErrorSchema.parse(body);
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    handleApiError(new CadastroImportError(parsed), res as unknown as Response);
    expect(res.status).toHaveBeenCalledWith(status);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ ...body, message: expect.any(String) }));
  });

  it('linhas demais: a mensagem diz o limite daquele tipo', () => {
    expect(new CadastroImportError({ code: 'IMPORT_TOO_MANY_ROWS', details: { rows: 501, max: 500 } }).message).toMatch(/o limite é 500\./);
  });
});
