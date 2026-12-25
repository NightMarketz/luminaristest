/** Gravação do upload: quem lê, lista ou reindexa no meio da escrita nunca vê o arquivo pela metade. */
let mockDuringWrite: (() => Promise<void>) | null = null;

jest.mock('fs/promises', () => {
  const real = jest.requireActual<typeof import('fs/promises')>('fs/promises');
  /** Grava a metade, roda a sonda, e só então grava o resto. */
  const inTwoHalves = async (write: (part: Uint8Array) => Promise<unknown>, data: Uint8Array) => {
    const half = Math.floor(data.length / 2);
    await write(data.subarray(0, half));
    await mockDuringWrite?.();
    await write(data.subarray(half));
  };
  return {
    ...real,
    writeFile: (file: string, data: Uint8Array) => inTwoHalves((part) => real.appendFile(file, part), data),
    open: async (...args: Parameters<typeof real.open>) => {
      const handle = await real.open(...args);
      const write = handle.writeFile.bind(handle);
      handle.writeFile = ((data: Uint8Array) => inTwoHalves((part) => write(part), data)) as typeof handle.writeFile;
      return handle;
    },
  };
});

import fs from 'fs';
import os from 'os';
import path from 'path';
import { DocumentFileStore } from '../documentFileStore';

const ID = 'cdocumento0000000000000001';
const BYTES = Buffer.from('texto inteiro do documento');

let dir: string;
let store: DocumentFileStore;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'doc-store-'));
  store = new DocumentFileStore(() => dir);
  mockDuringWrite = null;
});

afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

it('no meio da escrita o arquivo ainda não existe; no fim, está inteiro', async () => {
  let seen: unknown;
  mockDuringWrite = async () => {
    seen = { exists: await store.exists(ID), list: await store.list() };
  };
  await store.write(ID, BYTES);

  expect(seen).toEqual({ exists: false, list: [] });
  expect(await store.read(ID)).toEqual(BYTES);
  expect(fs.readdirSync(dir)).toEqual([ID]);
});

it('escrita interrompida por erro não deixa nada em disco', async () => {
  mockDuringWrite = async () => {
    throw new Error('disco cheio');
  };
  await expect(store.write(ID, BYTES)).rejects.toThrow('disco cheio');

  expect(fs.readdirSync(dir)).toEqual([]);
});

it('a sobra de um processo que caiu no meio sai depois do prazo; a recente e o resto ficam', async () => {
  const old = `${ID}.aaaaaaaaaaaa.tmp`;
  const recent = `${ID}.bbbbbbbbbbbb.tmp`;
  for (const name of [old, recent, 'leia-me.txt', ID]) fs.writeFileSync(path.join(dir, name), 'x');
  const past = new Date(Date.now() - 2 * 3_600_000);
  for (const name of [old, 'leia-me.txt', ID]) fs.utimesSync(path.join(dir, name), past, past);

  expect(await store.purgeTemporary(3_600_000)).toBe(1);
  expect(fs.readdirSync(dir).sort()).toEqual([recent, 'leia-me.txt', ID].sort());
});
