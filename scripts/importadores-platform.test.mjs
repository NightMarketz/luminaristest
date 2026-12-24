import assert from 'node:assert/strict';
import { test } from 'node:test';
import { forma, modulo, reescrever } from './importadores-platform.mjs';

const SERVICO = 'server/src/features/accounting/services/PostingService.ts';
const troca = (arquivo, texto) => reescrever(arquivo, texto).texto;

test('feature importa a porta; `lib/` importa `models/`; a factory conta como feature', () => {
  const de = (rel) => `import { scopeDay } from '${rel}/features/accounting/models/dates';`;
  assert.equal(troca(SERVICO, "import { scopeDay } from '../models/dates';"), "import { scopeDay } from '../../platform/public/dates';");
  assert.equal(troca('server/src/lib/receiptHtml.ts', de('..')), "import { scopeDay } from '../features/platform/models/dates';");
  assert.equal(troca('server/src/lib/factory.ts', de('..')), "import { scopeDay } from '../features/platform/public/dates';");
  assert.equal(troca('server/src/jobs/x.ts', de('..')), "import { scopeDay } from '../features/platform/public/dates';");
});

test('mantém o estilo do caminho (`@/`), as aspas e a quebra de linha do Windows', () => {
  const antes = 'import { MAX_CENTS } from "@/features/accounting/models/money";\r\nconst a = 1;\r\n';
  assert.equal(troca(SERVICO, antes), 'import { MAX_CENTS } from "@/features/platform/public/money";\r\nconst a = 1;\r\n');
});

test('divide o import do escopo: tipo, função que muda e nome que fica', () => {
  const antes = "import { AccountingScope, accountingScopeWhere, scopeCan as pode } from '../models/AccountingScope';";
  assert.equal(
    troca(SERVICO, antes),
    [
      "import type { AccountingScope } from '../../platform/public/accountingScope.types';",
      "import { accountingScopeWhere } from '../../platform/public/accountingScope';",
      "import { scopeCan as pode } from '../models/AccountingScope';",
    ].join('\n'),
  );
  const soFica = "import { scopeCan } from '../models/AccountingScope';";
  assert.equal(troca(SERVICO, soFica), soFica);
});

test('acompanha jest.mock, jest.requireActual, import() e o tipo import("…")', () => {
  const antes = [
    "jest.mock('../models/dates', () => ({ ...jest.requireActual('../models/dates') }));",
    "const m = await import('../models/resolveAccountingScopeInternal');",
    "type S = import('../models/AccountingScope').AccountingScope;",
  ].join('\n');
  assert.equal(
    troca(SERVICO, antes),
    [
      "jest.mock('../../platform/public/dates', () => ({ ...jest.requireActual('../../platform/public/dates') }));",
      "const m = await import('../../platform/public/resolveAccountingScopeInternal');",
      "type S = import('../../platform/public/accountingScope.types').AccountingScope;",
    ].join('\n'),
  );
});

test('rodar de novo não muda nada, e texto que só cita o caminho fica como está', () => {
  const novo = troca(SERVICO, "import { AuditService } from './AuditService';");
  assert.equal(troca(SERVICO, novo), novo);
  const citado = "// ver '../models/dates'\nconst p = '../models/dates';";
  assert.equal(troca(SERVICO, citado), citado);
});

test('para em vez de adivinhar: nome fora do mapa, módulo do escopo inteiro e serviço importado por `lib/`', () => {
  assert.throws(() => troca(SERVICO, "import { outro } from '../models/AccountingScope';"), /não está no mapa/);
  assert.throws(() => troca(SERVICO, "import * as E from '../models/AccountingScope';"), /inteiro/);
  assert.throws(() => troca('server/src/lib/x.ts', "import { AuditService } from '../features/accounting/services/AuditService';"), /X1/);
});

test('a forma não muda com a troca, e muda com nome trocado, código mexido ou módulo errado', () => {
  const antes = "import { AccountingScope, scopeCan } from '../models/AccountingScope';\nimport { scopeDay } from '../models/dates';\nexport const a = scopeDay;\n";
  const depois = troca(SERVICO, antes);
  assert.notEqual(depois, antes);
  assert.deepEqual(forma(SERVICO, depois), forma(SERVICO, antes));
  for (const adulterado of [
    depois.replace('scopeDay }', 'scopeToday as scopeDay }'),
    depois.replace('a = scopeDay', 'a = 1'),
    depois.replace('public/dates', 'public/money'),
    depois.replace('import { scopeCan }', 'import { scopeIsNotMember }'),
  ]) {
    assert.notEqual(adulterado, depois);
    assert.notDeepEqual(forma(SERVICO, adulterado), forma(SERVICO, antes));
  }
});

test('pacote não é módulo do repositório', () => {
  assert.equal(modulo(SERVICO, 'zod'), null);
  assert.equal(modulo(SERVICO, '../models/dates.js'), 'server/src/features/accounting/models/dates');
});
