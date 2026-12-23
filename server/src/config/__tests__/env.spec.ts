/**
 * Unit tests for the environment schema (pure — no process.env side effects).
 *
 * Importing `../env` runs the loader + validates the real process.env once; under Jest, jest.setupEnv
 * sets DATABASE_URL/NODE_ENV=test, so that import-time validation passes. Here we exercise the pure
 * `buildEnvSchema` / `validateEnv` against controlled sources, including the production-only rule.
 */
import fs from 'fs';
import path from 'path';
import { allowedOrigin, buildEnvSchema, releaseTag, validateEnv, vectorDbPath } from '../env';

describe('buildEnvSchema', () => {
  it('accepts a minimal valid env (DATABASE_URL present)', () => {
    const r = buildEnvSchema('development').safeParse({ NODE_ENV: 'development', DATABASE_URL: 'file:./dev.db' });
    expect(r.success).toBe(true);
  });

  it('rejects a missing DATABASE_URL', () => {
    const r = buildEnvSchema('development').safeParse({ NODE_ENV: 'development' });
    expect(r.success).toBe(false);
  });

  it('coerces PORT to a number and rejects a non-positive one', () => {
    expect(buildEnvSchema('development').parse({ DATABASE_URL: 'x', PORT: '3000' }).PORT).toBe(3000);
    expect(buildEnvSchema('development').safeParse({ DATABASE_URL: 'x', PORT: '-1' }).success).toBe(false);
  });

  it('requires JWT_SECRET in production', () => {
    const base = { NODE_ENV: 'production', DATABASE_URL: 'postgres://x' };
    expect(buildEnvSchema('production').safeParse(base).success).toBe(false);
    expect(buildEnvSchema('production').safeParse({ ...base, JWT_SECRET: 's3cr3t' }).success).toBe(true);
  });

  it('does NOT require JWT_SECRET outside production', () => {
    expect(buildEnvSchema('development').safeParse({ DATABASE_URL: 'x' }).success).toBe(true);
    expect(buildEnvSchema('test').safeParse({ DATABASE_URL: 'x' }).success).toBe(true);
  });
});

describe('validateEnv', () => {
  it('returns the parsed env for a valid source', () => {
    const env = validateEnv({ NODE_ENV: 'test', DATABASE_URL: 'file:./t.db' } as NodeJS.ProcessEnv);
    expect(env.DATABASE_URL).toBe('file:./t.db');
  });

  it('throws a single aggregated error listing the offending key', () => {
    expect(() => validateEnv({ NODE_ENV: 'development' } as NodeJS.ProcessEnv)).toThrow(/DATABASE_URL/);
  });

  it('throws in production when JWT_SECRET is missing', () => {
    expect(() =>
      validateEnv({ NODE_ENV: 'production', DATABASE_URL: 'postgres://x' } as NodeJS.ProcessEnv),
    ).toThrow(/JWT_SECRET/);
  });
});

describe('server/.env.example', () => {
  it('não começa com BOM UTF-8 (EF BB BF): `set -a; . .env` apagaria em silêncio a 1ª linha, o DATABASE_URL (E9)', () => {
    const head = fs.readFileSync(path.resolve(__dirname, '../../../.env.example')).subarray(0, 3);
    expect([...head]).not.toEqual([0xef, 0xbb, 0xbf]);
  });
});

describe('leituras lazy usadas pelo app', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it('lê no momento da chamada e aplica os padrões', () => {
    delete process.env.ALLOWED_ORIGIN;
    delete process.env.APP_RELEASE;
    delete process.env.RELEASE_TAG;
    delete process.env.VECTOR_DB_PATH;
    expect([allowedOrigin(), releaseTag(), vectorDbPath()]).toEqual(['http://localhost:3000', 'dev', undefined]);

    process.env.ALLOWED_ORIGIN = 'https://app.exemplo';
    process.env.RELEASE_TAG = 'r1';
    process.env.VECTOR_DB_PATH = '/data/v.db';
    expect([allowedOrigin(), releaseTag(), vectorDbPath()]).toEqual(['https://app.exemplo', 'r1', '/data/v.db']);

    process.env.APP_RELEASE = 'r2';
    expect(releaseTag()).toBe('r2');
  });
});

describe('ALLOWED_ORIGIN na subida (FIX-AUTH-CONTA #19)', () => {
  const source = (value: string) => ({ NODE_ENV: 'test', DATABASE_URL: 'file:./x.db', ALLOWED_ORIGIN: value });

  it.each([
    'https://cliente.exemplo/',
    'https://cliente.exemplo/api',
    'https://cliente.exemplo:443',
    'cliente.exemplo',
    'localhost:3000',
    'https://a.exemplo,https://b.exemplo',
    '*',
  ])('%s: o servidor não sobe e a mensagem cita a variável', (value) => {
    expect(() => validateEnv(source(value))).toThrow(/ALLOWED_ORIGIN/);
  });

  it.each(['https://cliente.exemplo', 'http://localhost:3000', 'http://127.0.0.1:8080', ''])('%s: sobe', (value) => {
    expect(() => validateEnv(source(value))).not.toThrow();
  });
});
