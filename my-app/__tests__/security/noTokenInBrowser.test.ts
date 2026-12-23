import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

/**
 * Guarda de varredura (BE-INCR-FIX-AUTH-CONTA-19, item 13): o navegador não lê nem grava o token da sessão. Varre o
 * `my-app` fora de teste. As exceções são linhas exatas: a que apaga o cookie antigo depois do primeiro `/auth/me`
 * (item 11) e o import do chat, que lê um cookie de preferência.
 */
const ROOT = path.resolve(__dirname, '../..');
const SKIP_DIRS = new Set(['node_modules', '.next', '__tests__', '__mocks__', 'test-utils', 'coverage', 'public']);
const SOURCE = /\.(ts|tsx|js|jsx|mjs|cjs)$/;
const CLEANUP = { file: 'lib/context/AuthContext.tsx', line: "deleteCookie('auth_token', { path: '/' });" };
const CHAT_IMPORT = {
  file: 'components/widgets/generic-chat/components/GenericChatWidget.tsx',
  line: "import { getCookie, setCookie, deleteCookie } from 'cookies-next';",
};
const ALLOWED = [CLEANUP, CHAT_IMPORT];
/** Cookies de preferência, que não são sessão (T18). */
const NOT_SESSION = /getCookie\(\s*LAST_CHAT_COOKIE(_KEY)?\s*\)/g;

function sources(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return SKIP_DIRS.has(entry.name) ? [] : sources(full);
    return SOURCE.test(entry.name) && !/\.test\.|^vitest\./.test(entry.name) ? [full] : [];
  });
}

function scan(file: string, text: string): string[] {
  return text.split(/\r?\n/).flatMap((line, i) => {
    if (ALLOWED.some((ok) => ok.file === file && ok.line === line.trim())) return [];
    const hit = /auth_token|Bearer |getCookie\s*\(|import\s*\{[^}]*\bgetCookie\b[^}]*\}\s*from 'cookies-next'/.test(
      line.replace(NOT_SESSION, ''),
    );
    return hit ? [`${file}:${i + 1}: ${line.trim()}`] : [];
  });
}

const read = (file: string) => fs.readFileSync(path.join(ROOT, file), 'utf8');

function findings(): string[] {
  return sources(ROOT).flatMap((full) => {
    const file = path.relative(ROOT, full).split(path.sep).join('/');
    return scan(file, read(file));
  });
}

describe('o navegador não lê o token da sessão', () => {
  it('nenhum arquivo de my-app fora de teste lê, grava ou monta o token', () => {
    expect(findings()).toEqual([]);
  });

  it('a linha de limpeza do cookie antigo existe uma única vez', () => {
    expect(read(CLEANUP.file).split(CLEANUP.line).length - 1).toBe(1);
  });

  it.each([
    [CHAT_IMPORT.file, 'getCookie(LAST_CHAT_COOKIE)', "getCookie('auth_token')"],
    ['components/widgets/shared/hooks/useChatInstances.ts', 'getCookie(LAST_CHAT_COOKIE_KEY)', "'Bearer ' + getCookie('auth_token')"],
    ['components/widgets/shared/hooks/useChatInstances.ts', 'getCookie(LAST_CHAT_COOKIE_KEY)', 'getCookie(OUTRO_COOKIE)'],
  ])('os arquivos do chat também são varridos: %s com %s trocado por %s é acusado', (file, preferencia, troca) => {
    const text = read(file);
    expect(text).toContain(preferencia);
    expect(scan(file, text)).toEqual([]);
    expect(scan(file, text.replace(preferencia, troca))).toHaveLength(1);
  });
});
