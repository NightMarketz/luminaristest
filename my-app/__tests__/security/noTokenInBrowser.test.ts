import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

/**
 * Guarda de varredura (BE-INCR-FIX-AUTH-CONTA-19, item 13): o navegador não lê nem grava o token da sessão. Varre o
 * `my-app` fora de teste. A única exceção é a linha que apaga o cookie antigo depois do primeiro `/auth/me` (item 11).
 */
const ROOT = path.resolve(__dirname, '../..');
const SKIP_DIRS = new Set(['node_modules', '.next', '__tests__', '__mocks__', 'test-utils', 'coverage', 'public']);
const SOURCE = /\.(ts|tsx|js|jsx|mjs|cjs)$/;
const CLEANUP = { file: 'lib/context/AuthContext.tsx', line: "deleteCookie('auth_token', { path: '/' });" };
/** Cookies de preferência, que não são sessão (T18). */
const NOT_SESSION = /getCookie\(\s*LAST_CHAT_COOKIE(_KEY)?\s*\)/g;

function sources(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return SKIP_DIRS.has(entry.name) ? [] : sources(full);
    return SOURCE.test(entry.name) && !/\.test\.|^vitest\./.test(entry.name) ? [full] : [];
  });
}

function findings(): string[] {
  return sources(ROOT).flatMap((full) => {
    const file = path.relative(ROOT, full).split(path.sep).join('/');
    return fs
      .readFileSync(full, 'utf8')
      .split(/\r?\n/)
      .flatMap((line, i) => {
        if (file === CLEANUP.file && line.trim() === CLEANUP.line) return [];
        const hit = /auth_token|Bearer |getCookie\s*\(|import\s*\{[^}]*\bgetCookie\b[^}]*\}\s*from 'cookies-next'/.test(
          line.replace(NOT_SESSION, ''),
        );
        const chatImport = /\bgetCookie\b/.test(line) && /LAST_CHAT_COOKIE/.test(fs.readFileSync(full, 'utf8'));
        return hit && !chatImport ? [`${file}:${i + 1}: ${line.trim()}`] : [];
      });
  });
}

describe('o navegador não lê o token da sessão', () => {
  it('nenhum arquivo de my-app fora de teste lê, grava ou monta o token', () => {
    expect(findings()).toEqual([]);
  });

  it('a linha de limpeza do cookie antigo existe uma única vez', () => {
    const text = fs.readFileSync(path.join(ROOT, CLEANUP.file), 'utf8');
    expect(text.split(CLEANUP.line).length - 1).toBe(1);
  });
});
