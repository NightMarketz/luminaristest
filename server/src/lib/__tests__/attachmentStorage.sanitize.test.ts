import os from 'node:os';
import path from 'node:path';
import { rm, readFile } from 'node:fs/promises';

// L35 (lote 4): a limpeza do nome de arquivo enviado não pode mudar de comportamento quando o arquivo deixa de ter
// byte nulo literal e passa a usar o escape. Este teste trava a saída real de saveFile para os casos de risco:
// byte nulo, "../", barra invertida e espaços. Foi escrito antes da mudança e tinha que passar igual antes e depois.
jest.mock('../../config/env', () => ({
  ATTACHMENTS_DIR: require('node:path').join(require('node:os').tmpdir(), 'lote4-attach-sanitize-test'),
}));

import { saveFile } from '../attachmentStorage';

const BASE = path.join(os.tmpdir(), 'lote4-attach-sanitize-test');

afterAll(async () => {
  await rm(BASE, { recursive: true, force: true });
});

async function nomeSalvo(originalName: string): Promise<string> {
  const { sanitizedName, storageKey } = await saveFile('user-1', 'deal', 'ent-1', originalName, Buffer.from('conteudo'));
  // O nome físico é "<rand8>_<sanitizado>": o conteúdo tem que sair intacto nesse arquivo.
  expect(await readFile(path.join(BASE, storageKey), 'utf8')).toBe('conteudo');
  return sanitizedName;
}

describe('saveFile — limpeza do nome (L35)', () => {
  it('nome comum: espaços viram underline', async () => {
    expect(await nomeSalvo('nota fiscal final.pdf')).toBe('nota_fiscal_final.pdf');
  });

  it('byte nulo é trocado por underline', async () => {
    expect(await nomeSalvo('ola\u0000mundo.pdf')).toBe('ola_mundo.pdf');
  });

  it('só byte nulo vira underline, não "file"', async () => {
    expect(await nomeSalvo('\u0000')).toBe('_');
  });

  it('"../" não sai do diretório: as barras viram underline', async () => {
    expect(await nomeSalvo('../../etc/passwd')).toBe('.._.._etc_passwd');
  });

  it('barra invertida e caracteres reservados viram underline', async () => {
    expect(await nomeSalvo('a\\b:c*d?e"f<g>h|i.txt')).toBe('a_b_c_d_e_f_g_h_i.txt');
  });

  it('nome vazio cai em "file"', async () => {
    expect(await nomeSalvo('')).toBe('file');
  });

  it('só espaços: vira um underline, como antes', async () => {
    expect(await nomeSalvo('   ')).toBe('_');
  });
});
