/**
 * BE-INCR-TEAMMATES PR-4, item 20 (PRE-ADR §5.1 iv): o turno não alcança lançamento contábil nem repositório de
 * domínio. Código de produção de `features/teammates` e `lib/llm`; efeito no domínio passa pela caixa de propostas.
 */
import { readdirSync, readFileSync } from 'fs';
import path from 'path';

const SRC = path.resolve(__dirname, '../../..');
const ROOTS = ['features/teammates', 'lib/llm'];

/** Do contábil entra só a trilha de auditoria. */
const ACCOUNTING_ALLOWED = new Set([
  'features/accounting/services/AuditService',
  'features/accounting/domain/audit/auditCanonical',
  'features/accounting/domain/audit/auditFreeTextMask',
  'features/accounting/public/accountingScope.types',
]);
/** Repositório de fora: só a caixa de propostas. */
const REPOSITORY_ALLOWED = new Set(['features/chat/repositories/IActionProposalRepository']);

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) return e.name === '__tests__' ? [] : sourceFiles(path.join(dir, e.name));
    return e.name.endsWith('.ts') ? [path.join(dir, e.name)] : [];
  });

const IMPORT = /(?:\bfrom\s+|\bimport\s*\(\s*|\brequire\s*\(\s*|^\s*import\s+)['"]([^'"]+)['"]/gm;

function violations(file: string): string[] {
  const text = readFileSync(file, 'utf8');
  const out: string[] = [];
  if (/\b(PostingService|postEntry)\b/.test(text.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''))) out.push('PostingService/postEntry');
  for (const [, spec] of text.matchAll(IMPORT)) {
    if (!spec.startsWith('.') && !spec.startsWith('@/')) continue;
    const target = path
      .relative(SRC, spec.startsWith('@/') ? path.join(SRC, spec.slice(2)) : path.resolve(path.dirname(file), spec))
      .replace(/\\/g, '/');
    if (target.startsWith('features/accounting/') && !ACCOUNTING_ALLOWED.has(target)) out.push(target);
    const foreign = !target.startsWith('features/teammates/');
    if (foreign && /\/repositories\//.test(target) && !REPOSITORY_ALLOWED.has(target)) out.push(target);
  }
  return out;
}

describe('cerca da fila (item 20)', () => {
  it.each(ROOTS)('%s não importa lançamento contábil nem repositório de domínio', (root) => {
    const files = sourceFiles(path.join(SRC, root));
    expect(files.length).toBeGreaterThan(0);
    const found = files.flatMap((f) => violations(f).map((v) => `${path.relative(SRC, f).replace(/\\/g, '/')} -> ${v}`));
    expect(found).toEqual([]);
  });
});
