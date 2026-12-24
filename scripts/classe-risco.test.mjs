// node --test scripts/classe-risco.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { EVIDENCIA, classificar, bumpMajor, compararPackageJson, arquivoAusente, versaoDoSpec, VERMELHO, LOTE_DURO, LOTE_CONFERIDO } from './classe-risco.mjs';

const pj = (obj) => JSON.stringify(obj, null, 2);
// O #952: express 4→5 num PR de várias dependências, título sem versão.
const ANTES_952 = pj({ name: 'server', version: '1.0.0', dependencies: { express: '^4.18.2', zod: '^4.1.0' },
  devDependencies: { '@types/express': '^4.17.21' } });
const DEPOIS_952 = pj({ name: 'server', version: '1.0.0', dependencies: { express: '^5.3.0', zod: '^4.1.0' },
  devDependencies: { '@types/express': '^5.0.6' } });
const TITULO_952 = 'chore(deps): Bump express and @types/express in /server';
const um = (antes, depois, arquivo = 'package.json') => compararPackageJson(pj(antes), pj(depois), arquivo);

test('FE não fiscal, doc de nó e teste são verdes', () => {
  const r = classificar({ arquivos: ['my-app/features/crm/Kanban.tsx', 'docs/plano/nos/W3.md', 'server/src/features/crm/__tests__/x.test.ts'] });
  assert.equal(r.classe, 'verde');
  assert.deepEqual(r.motivos, []);
});

test('um arquivo contábil basta para o PR inteiro ser vermelho', () => {
  const r = classificar({ arquivos: ['my-app/features/crm/Kanban.tsx', 'server/src/features/accounting/services/ReinfService.ts'] });
  assert.equal(r.classe, 'vermelho');
  assert.match(r.motivos[0], /contábil/);
});

test('schema, auth, CLAUDE.md aninhado, cédula e gate são vermelhos', () => {
  for (const f of ['server/prisma/schema.prisma', 'server/src/middleware/auth.ts', 'my-app/CLAUDE.md',
    'docs/plano/decisoes/D-x.md', 'docs/plano/gates/H1.md', '.github/workflows/ci.yml']) {
    assert.equal(classificar({ arquivos: [f] }).classe, 'vermelho', f);
  }
});

test('fiscal fora de features/accounting é vermelho: os arquivos do #1017, #908 e #1012', () => {
  for (const f of ['server/src/controllers/spedController.ts',
    'server/src/controllers/__tests__/accountingContactController.integration.test.ts',
    'server/src/lib/mit.ts', 'server/src/lib/__tests__/mit.test.ts', 'server/src/lib/sped.ts',
    'server/src/lib/reinf/xsd/README.md', 'server/src/features/sales/models/fiscalGuard.ts',
    'server/src/jobs/AccountingSyncScheduler.ts', 'my-app/lib/services/accounting.service.ts',
    'scripts/classe-risco.mjs', 'scripts/paralelo.mjs']) {
    assert.equal(classificar({ arquivos: [f] }).classe, 'vermelho', f);
  }
});

test('scripts/lacunas* é vermelho com revisor: despacho e posse da caixa (dono, 02/12/2026)', () => {
  for (const f of ['scripts/lacunas.mjs', 'scripts/lacunas.test.mjs', 'scripts/lacunas-matriz.test.mjs']) {
    const r = classificar({ arquivos: [f] });
    assert.equal(r.classe, 'vermelho', f);
    assert.equal(r.revisor, true, f);
    assert.match(r.motivos[0], /caixa de lacunas/, f);
  }
  // vizinho que não é da caixa continua verde
  assert.equal(classificar({ arquivos: ['scripts/lacunas-nao-existe/x.mjs', 'scripts/outro.mjs'] }).classe, 'verde');
  // vermelho só de texto (.md) ao lado de lacunas.mjs: o revisor liga por causa do código
  const misto = classificar({ arquivos: ['docs/plano/gates/H1.md', 'scripts/lacunas.mjs'] });
  assert.equal(misto.classe, 'vermelho');
  assert.equal(misto.revisor, true);
  assert.equal(classificar({ arquivos: ['docs/plano/gates/H1.md'] }).revisor, false);
});

test('features/platform é vermelho com revisor: o que saiu de accounting/ não perde o revisor (PAIS-NA-BORDA F2)', () => {
  for (const f of ['server/src/features/platform/models/money.ts',
    'server/src/features/platform/models/__tests__/dates.test.ts',
    'server/src/features/platform/services/AuditService.ts']) {
    const r = classificar({ arquivos: [f] });
    assert.equal(r.classe, 'vermelho', f);
    assert.equal(r.revisor, true, f);
    assert.match(r.motivos[0], /primitiva de plataforma/, f);
  }
});

test('plugin de regra do DynamicTable é vermelho com revisor: a venda muda o que a ponte posta no razão (L-20261217-223428-6b29)', () => {
  // os cinco arquivos do #1680 e o teste do plugin: o PR saiu verde sem estas linhas
  for (const f of ['server/src/features/dynamicTables/rules/plugins/SalesPlugin.ts',
    'server/src/features/dynamicTables/rules/plugins/sales/discountGuard.ts',
    'server/src/features/dynamicTables/rules/plugins/sales/shared.ts',
    'server/src/features/dynamicTables/rules/plugins/sales/__tests__/saleStatusGuard.test.ts',
    'server/src/features/dynamicTables/rules/plugins/__tests__/GoalsPlugin.test.ts']) {
    const r = classificar({ arquivos: [f] });
    assert.equal(r.classe, 'vermelho', f);
    assert.equal(r.revisor, true, f);
    assert.match(r.motivos[0], /plugin de regra do DynamicTable/, f);
  }
  // vizinho do motor que não é plugin segue como estava
  assert.equal(classificar({ arquivos: ['server/src/features/dynamicTables/rules/RuleTypes.ts'] }).classe, 'verde');
});

test('vizinho não fiscal continua verde: controller, rota, lib e serviço FE de CRM', () => {
  const r = classificar({ arquivos: ['server/src/controllers/crmController.ts', 'server/src/routes/crm.ts',
    'server/src/lib/logger.ts', 'my-app/lib/services/crm.service.ts', 'server/src/routes/docs/accounting.sped.paths.ts'] });
  assert.equal(r.classe, 'verde', r.motivos.join('; '));
});

test('dependência: major é vermelho, minor/patch e grupo são verdes', () => {
  assert.ok(bumpMajor('chore(deps): Bump openai from 4.104.0 to 7.43.0 in /server'));
  assert.ok(!bumpMajor('chore(deps): Bump zod from 4.1.0 to 4.3.2 in /server'));
  assert.ok(!bumpMajor('chore(deps): Bump the server-minor-patch group in /server with 24 updates'));
  assert.equal(classificar({ arquivos: ['server/package.json'], titulo: 'Bump uuid from 11.1.0 to 14.0.3' }).classe, 'vermelho');
});

test('#952: major sem versão no título é vermelho pelo package.json da base × PR, com revisor', () => {
  assert.ok(!bumpMajor(TITULO_952)); // o título sozinho deixava passar
  assert.deepEqual(compararPackageJson(ANTES_952, DEPOIS_952, 'server/package.json'), {
    majors: ['express ^4.18.2 → ^5.3.0 (server/package.json)', '@types/express ^4.17.21 → ^5.0.6 (server/package.json)'],
    duvidas: [],
  });
  const r = classificar({ arquivos: ['package-lock.json', 'server/package.json'], titulo: TITULO_952,
    pacotes: [{ arquivo: 'server/package.json', antes: ANTES_952, depois: DEPOIS_952 }] });
  assert.equal(r.classe, 'vermelho');
  assert.equal(r.revisor, true);
});

test('grupo minor-patch continua verde; scripts, "version" e dependência nova ou retirada não contam', () => {
  const r = um(
    { version: '1.4.0', scripts: { build: 'tsc' }, dependencies: { zod: '^4.1.0', react: '~19.0.1', velho: '^1.0.0' } },
    { version: '2.0.0', scripts: { build: 'tsc && tsc-alias' }, dependencies: { zod: '^4.3.2', react: '~19.3.1', novo: '^9.0.0' } },
  );
  assert.deepEqual(r, { majors: [], duvidas: [] });
  const c = classificar({ arquivos: ['my-app/package.json', 'package-lock.json'],
    titulo: 'chore(deps): Bump the npm-minor-patch group with 6 updates',
    pacotes: [{ arquivo: 'my-app/package.json', antes: pj({ dependencies: { zod: '^4.1.0' } }),
      depois: pj({ dependencies: { zod: '^4.3.2' } }) }] });
  assert.equal(c.classe, 'verde', c.motivos.join('; '));
});

test('0.x: a minor conta como major; faixa e "||" usam a maior versão admitida', () => {
  assert.deepEqual(um({ dependencies: { x: '^0.3.1' } }, { dependencies: { x: '^0.4.0' } }).majors, ['x ^0.3.1 → ^0.4.0 (package.json)']);
  assert.equal(um({ dependencies: { w: '>=4.8.4 <6.1.0' } }, { dependencies: { w: '>=4.8.4 <7.1.0' } }).majors.length, 1);
  assert.equal(um({ dependencies: { e: '^8.0.0' } }, { dependencies: { e: '^8.0.0 || ^9.0.0' } }).majors.length, 1);
  assert.equal(um({ dependencies: { e: '^8.0.0' } }, { dependencies: { e: '^8.1.0 || ^8.2.0' } }).majors.length, 0);
  assert.equal(um({ dependencies: { a: 'npm:lodash-es@^4.17.0' } }, { dependencies: { a: 'npm:lodash-es@^5.0.0' } }).majors.length, 1);
});

// Rodando nos PRs reais (#1292, #943): "5.1.7" lido como 5.1 e 7 fazia patch virar major.
test('patch, versão exata e pré-release na mesma major não são major', () => {
  for (const [de, para] of [['^5.1.6', '^5.1.7'], ['5.1.7', '^5.1.6'], ['^6.1.18', '^6.1.22'], ['10.1.1', '10.2.0'],
    ['2.0.0-beta.1', '2.0.0'], ['^1.2.3+build.5', '^1.4.0']]) {
    assert.deepEqual(um({ dependencies: { p: de } }, { dependencies: { p: para } }), { majors: [], duvidas: [] }, `${de} → ${para}`);
  }
  assert.equal(um({ dependencies: { p: '1.9.9-rc.1' } }, { dependencies: { p: '2.0.0-rc.1' } }).majors.length, 1);
});

// Revisão do #1310, rodada 2 (A2): spec aberto para cima admite qualquer major futura.
test('spec sem teto (">=", ">", "|| >=") é dúvida → vermelho; faixa com teto continua lida', () => {
  for (const [de, para] of [['^4.0.0', '>=4.0.0'], ['^4.0.0', '>4.0.0'], ['^4.0.0', '^4.0.0 || >=4.2.0'], ['4.x', '4.x.x || >=4']]) {
    assert.equal(um({ dependencies: { p: de } }, { dependencies: { p: para } }).duvidas.length, 1, `${de} → ${para}`);
  }
  assert.deepEqual(um({ dependencies: { p: '>=4.8.4 <6.1.0' } }, { dependencies: { p: '>=4.9.0 <6.1.0' } }),
    { majors: [], duvidas: [] });
});

// Rodada 3 (A4): a mesma classe por outras formas — curinga, trecho vazio, hífen com curinga, teto curinga.
// O teto vem da gramática (interseção no trecho, união no "||"); conferido contra o semver real em 1898 specs.
test('sem teto por curinga, trecho vazio ou hífen é dúvida; o teto real vem da gramática', () => {
  for (const para of ['^4.0.0 || *', '^4.0.0 || x', '^4.0.0 ||', '4.0.0 - x', '4 - *', '>=4.0.0 <=x']) {
    assert.equal(um({ dependencies: { p: '^4.0.0' } }, { dependencies: { p: para } }).duvidas.length, 1, para);
  }
  const teto = (spec) => versaoDoSpec(spec);
  assert.deepEqual(teto('<6'), { major: 5, minor: null });
  assert.deepEqual(teto('<6.1.0'), { major: 6, minor: 0 });
  assert.deepEqual(teto('>=1 <2 || >=4 <5'), { major: 4, minor: null });
  assert.deepEqual(teto('1 <5'), { major: 1, minor: null }); // interseção: o "1" limita, não o "<5"
  assert.deepEqual(teto('1.2 - 2'), { major: 2, minor: null });
  assert.deepEqual(teto('^0.3.1'), { major: 0, minor: 3 });
  assert.deepEqual(teto('>= 1.2.3 < 3'), { major: 2, minor: null });
  assert.equal(teto('latest'), null);
});

// Revisão extra (A1): em 0.x, "qualquer minor" (minor null) é um teto mais alto que uma minor fixa.
test('0.x indo para qualquer minor é major', () => {
  for (const [de, para] of [['^0.3.1', '0.x'], ['^0.3.1', '^0'], ['^0.3.1', '<1'], ['^0.3.1', '~0'], ['^0.3.1', '0'],
    ['^0.3.1', '>=0.3 <1'], ['~0.3.1', '<1.0.0']]) {
    assert.equal(um({ dependencies: { p: de } }, { dependencies: { p: para } }).majors.length, 1, `${de} → ${para}`);
  }
  assert.deepEqual(um({ dependencies: { p: '^0.3.1' } }, { dependencies: { p: '^0.3.4' } }), { majors: [], duvidas: [] });
});

// Rodada 2 (A3): "No commit found for the ref" também é HTTP 404, mas não é arquivo ausente.
test('só "Not Found" é arquivo ausente; ref que não resolve é erro', () => {
  assert.ok(arquivoAusente('{"message":"Not Found"}gh: Not Found (HTTP 404)\n'));
  assert.ok(!arquivoAusente('gh: No commit found for the ref deadbeef (HTTP 404)\n'));
  assert.ok(!arquivoAusente('gh: Bad credentials (HTTP 401)'));
  assert.ok(!arquivoAusente(undefined));
});

// Revisão do #1310, rodada 1 (A1): spec trocado que a régua não lê não pode virar verde em silêncio.
test('spec trocado ilegível é dúvida → vermelho: "*", tag, alias, git, workspace', () => {
  for (const [de, para] of [['4.x', '*'], ['^4.0.0', 'latest'], ['^4.17.0', 'npm:lodash-es@^5.0.0'],
    ['github:a/b', 'github:a/c'], ['workspace:*', '^2.0.0']]) {
    const r = um({ dependencies: { p: de } }, { dependencies: { p: para } });
    if (de === '^4.17.0') assert.equal(r.majors.length, 1, `${de} → ${para}`); // alias legível: 4 → 5
    else assert.equal(r.duvidas.length, 1, `${de} → ${para}`);
    const c = classificar({ arquivos: ['package.json'], pacotes: [{ arquivo: 'package.json',
      antes: pj({ dependencies: { p: de } }), depois: pj({ dependencies: { p: para } }) }] });
    assert.equal(c.classe, 'vermelho', `${de} → ${para}`);
    assert.equal(c.revisor, true);
  }
});

test('dependência movida de seção é comparada; overrides contam; JSON ilegível é dúvida', () => {
  assert.equal(um({ devDependencies: { zod: '^3.22.0' } }, { dependencies: { zod: '^4.0.0' } }).majors.length, 1);
  assert.equal(um({ overrides: { semver: '^6.0.0' } }, { overrides: { semver: '^7.0.0' } }).majors.length, 1);
  assert.equal(um({ overrides: { a: { b: '^1.0.0' } } }, { overrides: { a: { b: '^2.0.0' } } }).duvidas.length, 1);
  assert.deepEqual(compararPackageJson('{ quebrado', pj({}), 'x/package.json').duvidas, ['x/package.json: JSON ilegível']);
  assert.deepEqual(compararPackageJson(null, pj({ dependencies: { a: '^9.0.0' } }), 'novo/package.json'),
    { majors: [], duvidas: [] }); // package.json novo: tudo é dependência nova
});

test('package.json do PR que não pôde ser lido é vermelho (em dúvida, vermelho); sem package.json não importa', () => {
  const r = classificar({ arquivos: ['server/package.json'], titulo: TITULO_952, pacotes: null });
  assert.equal(r.classe, 'vermelho');
  assert.equal(r.revisor, true);
  assert.equal(classificar({ arquivos: ['my-app/a.tsx'], pacotes: null }).classe, 'verde');
});

test('draft, "não mergear" no título e lista vazia são vermelhos', () => {
  assert.equal(classificar({ arquivos: ['my-app/a.tsx'], draft: true }).classe, 'vermelho');
  assert.equal(classificar({ arquivos: ['my-app/a.tsx'], titulo: 'fix(kanban): x — não mergear sem OK' }).classe, 'vermelho');
  assert.equal(classificar({ arquivos: [] }).classe, 'vermelho');
});

// D-2026-11-06-REVISAO-CONVERGENCIA: o revisor-independente é obrigatório só no vermelho de código.
test('vermelho só de texto da lista dura (.md: cédula, gate, CLAUDE.md, agente, skill) não exige revisor', () => {
  const r = classificar({ arquivos: ['docs/plano/decisoes/D-x.md', 'docs/plano/gates/H1.md', 'CLAUDE.md',
    '.claude/agents/revisor-independente.md', '.claude/skills/x/SKILL.md', 'docs/plano/nos/W3.md'] });
  assert.equal(r.classe, 'vermelho');
  assert.equal(r.revisor, false);
});

test('um arquivo vermelho de código basta para exigir revisor', () => {
  for (const f of ['server/src/features/accounting/services/ReinfService.ts', 'server/prisma/schema.prisma',
    '.github/workflows/ci.yml', '.claude/settings.json', 'scripts/classe-risco.mjs']) {
    const r = classificar({ arquivos: ['docs/plano/decisoes/D-x.md', f] });
    assert.equal(r.revisor, true, f);
  }
});

test('dependência major e lista vazia exigem revisor; verde e draft de texto não', () => {
  assert.equal(classificar({ arquivos: ['package.json'], titulo: 'Bump x from 4.1.0 to 7.0.0' }).revisor, true);
  assert.equal(classificar({ arquivos: [] }).revisor, true);
  assert.equal(classificar({ arquivos: ['my-app/features/crm/Kanban.tsx'] }).revisor, false);
  assert.equal(classificar({ arquivos: ['docs/plano/decisoes/D-x.md'], draft: true }).revisor, false);
});

// MR-10 (F-MR-4 a): guarda de varredura. Todo arquivo de código versionado que é sensível (importa módulo de
// server/src/features/accounting/dfe/**, importa lib de assinatura ou tem nome de auth, token, pagamento, migração,
// assinatura, certificado, PSC ou Reinf) tem de casar uma linha da LOTE_DURO ou da LOTE_CONFERIDO. Arquivo novo e
// sensível sem linha reprova aqui: o autor decide se entra na lista dura ou na conferida, com o motivo lido.
// Medido em 02/12/2026 no escopo do BRIEF §4.3: 1990 arquivos de código (= BRIEF, 28/11; eram 1991 antes de o MR-4 apagar o
// `prova-runner.mjs`), 128 sensíveis (BRIEF: 131, que contava `import type` e `server/test/**`), 105 na LOTE_DURO (BRIEF:
// 92, antes das linhas do A2, do M1 e do `factory.ts`) e 23 só na LOTE_CONFERIDO; zero sem linha.
const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const CODIGO = /\.(ts|tsx|js|jsx|mjs|cjs|mts)$/;
const RAIZES = /^(server\/src|my-app|scripts)\//;
const NOME_SENSIVEL =/auth|jwt|token|login|signup|payment|charge|webhook|migrat|sign|cert|psc|reinf/i;
const IMPORTS = /(?:from\s+|import\s*\(\s*|require\s*\(\s*|import\s+)['"]([^'"]+)['"]/g;
const SO_TIPO = /\b(?:import|export)\s+type\b[^;]*?from\s+['"][^'"]+['"]/gs;
const LIB_ASSINATURA = /(?:dfeXmlSign|nfeSignature|nfseSignature)$/;

function codigoVersionado() {
  const todos = execFileSync('git', ['ls-files'], { cwd: RAIZ, encoding: 'utf8', maxBuffer: 1e8 }).split('\n').filter(Boolean);
  // Teste e a infraestrutura dele (server/test/**) não chegam ao ambiente de produção.
  // Escopo do BRIEF §4.3: server/src, my-app e scripts (não varre pesquisas-legais, docs nem .claude).
  return todos.filter((f) => RAIZES.test(f) && CODIGO.test(f) && !/__tests__|\.test\./.test(f) && !f.startsWith('server/test/'));
}

export function ehSensivel(arquivo, texto) {
  if (NOME_SENSIVEL.test(arquivo.split('/').pop())) return true;
  // `import type` não chama a porta de DF-e: some antes da leitura dos imports.
  for (const m of texto.replace(SO_TIPO, '').matchAll(IMPORTS)) {
    let alvo = m[1];
    if (LIB_ASSINATURA.test(alvo)) return true;
    if (alvo.startsWith('.')) alvo = path.posix.normalize(path.posix.join(path.posix.dirname(arquivo), alvo));
    if (/(^|\/)accounting\/((adapters\/)?dfe(\/|$)|ports\/(DfeEmissorPort|AssinadorRemotoPort)$|domain\/splitCents$)/.test(alvo)) return true;
  }
  return false;
}

test('MR-10: o detector de arquivo sensível vê nome, import relativo da pasta dfe e lib de assinatura', () => {
  assert.equal(ehSensivel('server/src/lib/x.ts', ''), false);
  assert.equal(ehSensivel('server/src/lib/jwtX.ts', ''), true);
  assert.equal(ehSensivel('server/src/features/accounting/services/A.ts', "import { x } from '../dfe/DfePort';"), true);
  assert.equal(ehSensivel('server/src/features/accounting/services/A.ts', "import { x } from '../adapters/dfe/y';"), true);
  assert.equal(ehSensivel('server/src/features/accounting/services/A.ts', "import { x } from '../ports/DfeEmissorPort';"), true);
  assert.equal(ehSensivel('server/src/lib/a.ts', "import { x } from '../features/accounting/dfe/Port';"), true);
  assert.equal(ehSensivel('server/src/lib/a.ts', "import { x } from './dfeXmlSign';"), true);
  assert.equal(ehSensivel('server/src/lib/a.ts', "const m = await import('./nfseSignature');"), true);
  assert.equal(ehSensivel('server/src/features/accounting/models/a.ts', "import type { K } from '../dfe/DfePort';"), false);
  assert.equal(ehSensivel('server/src/lib/a.ts', "import { x } from '../crm/Port';"), false);
});

test('MR-10: todo arquivo sensível versionado casa a LOTE_DURO ou a LOTE_CONFERIDO', () => {
  const semLinha = codigoVersionado().filter((f) => {
    if (LOTE_DURO.some((d) => d.re.test(f)) || LOTE_CONFERIDO.some((d) => d.re.test(f))) return false;
    return ehSensivel(f, fs.readFileSync(path.join(RAIZ, f), 'utf8'));
  });
  assert.deepEqual(semLinha, [], 'arquivo sensível sem linha: acrescente à LOTE_DURO (vai ao lote) ou à LOTE_CONFERIDO (com o motivo lido)');
});

test('MR-10: a LOTE_CONFERIDO só encolhe — entrada que não casa nenhum arquivo versionado reprova', () => {
  const todos = execFileSync('git', ['ls-files'], { cwd: RAIZ, encoding: 'utf8', maxBuffer: 1e8 }).split('\n').filter(Boolean);
  const orfas = LOTE_CONFERIDO.filter((c) => !todos.some((f) => c.re.test(f))).map((c) => c.glob);
  assert.deepEqual(orfas, []);
  for (const c of LOTE_CONFERIDO) assert.ok(c.motivo.trim().length > 10, `${c.glob}: falta o motivo lido`);
});

// ---- MR-11 (BRIEF §4.1, §6 fase 2): lote — o que entra no dono e o que entra com o PASS do revisor ----
const BASE_COD = 'server/src/features/accounting/services/AgingReportService.ts'; // vermelho de código fora da lista dura

// D-2026-11-10-METODO-FABLE-5-2: vermelho de código fora da lista dura entra com o PASS do revisor, sem o lote.
test('vermelho de código fora da lista dura não vai ao lote, mas exige revisor', () => {
  const r = classificar({ arquivos: [BASE_COD, 'docs/plano/nos/W3.md'] });
  assert.equal(r.classe, 'vermelho');
  assert.equal(r.revisor, true);
  assert.equal(r.lote, false);
  assert.deepEqual(r.motivosLote, []);
});

test('PR vermelho que toca a lista dura vai ao lote, mesmo quando o arquivo duro não é vermelho sozinho', () => {
  for (const f of ['server/prisma/migrations/20261110_x/migration.sql', 'server/src/middleware/auth.ts', 'server/src/routes/auth.ts',
    'my-app/lib/hoc/withAuth.tsx', 'server/src/features/users/policies/UserPolicy.ts', 'scripts/git-hooks/pre-push.sh',
    'scripts/merge-listener.mjs',
    'server/src/features/accounting/services/CollectionChargeService.ts', 'my-app/lib/services/paymentAccounts.service.ts',
    'server/src/features/accounting/collection/MercadoPagoCollectionProvider.ts', 'server/src/lib/mpReleaseReport.ts',
    'server/src/lib/alertWebhook.ts', 'server/src/features/accounting/dfe/sefaz/SefazTransporte.ts', 'server/src/lib/dfeXmlSign.ts',
    'server/src/features/accounting/services/DfeSignerService.ts', 'server/src/features/accounting/services/PscCredentialService.ts',
    'server/src/jobs/DfePollScheduler.ts', 'server/src/features/accounting/services/ReinfService.ts',
    'server/.dependency-cruiser-known-violations.json', 'server/eslint.config.mjs', '.github/workflows/ci.yml',
    '.claude/settings.json', 'scripts/classe-risco.mjs']) {
    const r = classificar({ arquivos: [BASE_COD, f] });
    assert.equal(r.lote, true, f);
    assert.match(r.motivosLote.join('\n'), /lista dura/, f);
  }
});

test('vermelho de texto, major, draft, "não mergear" e lista vazia ficam no lote', () => {
  assert.equal(classificar({ arquivos: ['docs/plano/decisoes/D-x.md'] }).lote, true);
  assert.equal(classificar({ arquivos: [BASE_COD, 'docs/plano/gates/H1.md'] }).lote, true);
  assert.equal(classificar({ arquivos: ['package.json'], titulo: 'Bump x from 4.1.0 to 7.0.0' }).lote, true);
  assert.equal(classificar({ arquivos: ['my-app/features/crm/Kanban.tsx'], draft: true }).lote, true);
  assert.equal(classificar({ arquivos: ['my-app/features/crm/Kanban.tsx'], titulo: 'wip (não mergear)' }).lote, true);
  assert.equal(classificar({ arquivos: [] }).lote, true);
});

test('11/12: a área do dono é vermelha por si, com revisor e lote', () => {
  for (const f of ['my-app/lib/hoc/withAuth.tsx', 'server/src/lib/alertWebhook.ts', 'server/src/lib/jwt.ts', 'my-app/pages/users/login.tsx',
    'server/src/features/sales/services/RegisterPaymentService.ts', 'my-app/eslint.gate.config.mjs']) {
    const r = classificar({ arquivos: [f] });
    assert.equal(r.classe, 'vermelho', f);
    assert.equal(r.revisor, true, f);
    assert.equal(r.lote, true, f);
  }
});

test('11/12: documento baixado em pesquisas-legais não vira área do dono pelo nome', () => {
  const r = classificar({ arquivos: ['pesquisas-legais/reinf-12001-isencao-12/docs/D01_Nota-20t-c3-a9cnica-20EFD-Reinf-202-2026-pdf.txt'] });
  assert.equal(r.classe, 'verde');
  assert.equal(r.lote, false);
});

// Achados da revisão de 11/11: entradas da lista dura que nenhum teste tocava e caminhos que escapavam dela.
test('lista dura: certificado e emissão fiscal, NFS-e, auth e as entradas restantes', () => {
  for (const f of ['server/src/features/accounting/services/FiscalCertificateService.ts',
    'server/src/features/accounting/services/FiscalDocumentEmissionService.ts', 'server/src/lib/nfseSignature.ts',
    'server/src/lib/nfse.ts', 'server/src/lib/jwt.ts', 'server/src/controllers/authController.ts',
    'server/src/controllers/authUtilityController.ts', 'server/src/lib/authUtils.ts', 'my-app/CLAUDE.md',
    'my-app/lib/context/AuthContext.tsx', 'server/src/routes/dfe.ts', 'server/src/routes/dfeAssinador.ts',
    'server/src/features/accounting/services/dfeEnvio.ts', 'server/src/features/accounting/services/PscProviderService.ts',
    'server/src/features/accounting/services/CompanySignerService.ts',
    'server/src/features/accounting/services/DfeAssinaturaResolver.ts', 'server/src/lib/reinf/x.xsd',
    'scripts/debt-ledger-check.mjs', 'scripts/paralelo.mjs', 'my-app/eslint.gate.config.mjs',
    'server/src/lib/nfeSignature.ts', 'my-app/features/accounting/components/dfe/EmitNfseButton.tsx',
    'my-app/lib/services/dfeAssinador.service.ts', 'my-app/features/accounting/lib/assinadorEstado.ts',
    'my-app/features/accounting/components/ChargeReceivableModal.tsx',
    'my-app/features/accounting/components/ReceivableChargesDrawer.tsx', 'server/src/jobs/migratePlano4NiveisCli.ts']) {
    const r = classificar({ arquivos: [BASE_COD, f] });
    assert.equal(r.lote, true, f);
    assert.match(r.motivosLote.join('\n'), /lista dura/, f);
  }
});

test('pasta de decisão do dono fica no lote com qualquer extensão', () => {
  for (const f of ['docs/plano/gates/X.json', 'docs/plano/decisoes/anexo.png', 'docs/plano/trilhos/t.yaml',
    'docs/plano/rejeitadas/r.txt']) {
    const r = classificar({ arquivos: [f] });
    assert.equal(r.classe, 'vermelho', f);
    assert.equal(r.lote, true, f);
  }
});

test('a linha impressa traz lote: sim ou lote: não, que é o que a maestro lê (prefixo "vermelho · revisor:" intacto)', () => {
  const run = (...a) => execFileSync(process.execPath, ['scripts/classe-risco.mjs', 'arquivos', ...a], { cwd: RAIZ, encoding: 'utf8' });
  assert.match(run(BASE_COD).split('\n')[0], /^vermelho · revisor: obrigatório · lote: não \(entra com revisor PASS\)$/);
  assert.match(run(BASE_COD, 'server/prisma/schema.prisma').split('\n')[0], /^vermelho · revisor: obrigatório · lote: sim$/);
  assert.match(run('docs/plano/decisoes/D-x.md').split('\n')[0], /^vermelho · revisor: não \(só texto\) · lote: sim$/);
  assert.equal(run('my-app/features/crm/Kanban.tsx').trim(), 'verde');
});

// F-MR-2 b: quem chama a porta de DF-e e quem guarda segredo fiscal (achado A2 do #1223).
test('A2: cancelar/reenviar DF-e, contingência da NFC-e, inutilização e CSC vão ao lote', () => {
  for (const f of ['server/src/features/accounting/services/FiscalDocumentLifecycleService.ts',
    'server/src/features/accounting/services/FiscalNumberVoidService.ts',
    'server/src/features/accounting/services/NfceContingenciaService.ts',
    'server/src/features/accounting/services/NfceCscService.ts']) {
    const r = classificar({ arquivos: [BASE_COD, f] });
    assert.equal(r.lote, true, f);
    assert.match(r.motivosLote.join('\n'), /F-MR-2 b/, f);
  }
});

// F-MR-3 b / M1: login, cadastro, cliente de auth, registro de pagamento e migração no deploy.
test('M1: login, cadastro, auth.service, registro de pagamento e script de migração vão ao lote', () => {
  for (const f of ['my-app/lib/services/auth.service.ts', 'my-app/pages/users/login.tsx', 'my-app/pages/users/signup.tsx',
    'server/src/features/sales/dtos/RegisterPaymentDto.ts', 'scripts/migrate-deploy.mjs', 'scripts/smoke-migration-gate.mjs']) {
    const r = classificar({ arquivos: [BASE_COD, f] });
    assert.equal(r.lote, true, f);
    assert.match(r.motivosLote.join('\n'), /lista dura/, f);
  }
});

// M2 / MR-9: todo motivo que não é "código vermelho fora da lista dura" vai ao lote — e o lote nunca fica vazio sem motivo.
test('M2: major, dependência ilegível e package.json não lido vão ao lote, sem depender da lista dura', () => {
  const major = classificar({ arquivos: [BASE_COD, 'package.json'], titulo: 'Bump x from 4.1.0 to 7.0.0' });
  assert.equal(major.lote, true);
  assert.match(major.motivosLote.join('\n'), /dependência major/);
  // #952: major lido do conteúdo dos package.json (título sem versão) também vai ao lote.
  const lido = classificar({ arquivos: [BASE_COD, 'server/package.json'], titulo: TITULO_952,
    pacotes: [{ arquivo: 'server/package.json', antes: ANTES_952, depois: DEPOIS_952 }] });
  assert.equal(lido.lote, true);
  assert.match(lido.motivosLote.join(' | '), /dependência major/);
  const ilegivel = classificar({ arquivos: [BASE_COD, 'server/package.json'],
    pacotes: [{ arquivo: 'server/package.json', antes: '{ não é json', depois: '{}' }] });
  assert.equal(ilegivel.lote, true);
  assert.match(ilegivel.motivosLote.join('\n'), /ilegível/);
  const nulo = classificar({ arquivos: [BASE_COD, 'server/package.json'], pacotes: null });
  assert.equal(nulo.lote, true);
  assert.match(nulo.motivosLote.join('\n'), /não pôde ser lido/);
});

// §4.1 sobre os arquivos reais do repositório, um por vez e em dupla com a base de código vermelho.
const duroDe = (f) => (EVIDENCIA.test(f) ? undefined : LOTE_DURO.find((d) => d.re.test(f)));
const TODOS = execFileSync('git', ['ls-files'], { cwd: RAIZ, encoding: 'utf8', maxBuffer: 1e8 }).split('\n').filter(Boolean);

test('§4.1: invariantes do contrato de saída valem para todo arquivo versionado', () => {
  const quebras = [];
  for (const f of TODOS) {
    for (const arquivos of [[f], [BASE_COD, f]]) {
      const r = classificar({ arquivos });
      const ok = (cond, msg) => { if (!cond) quebras.push(`${arquivos.join(' + ')}: ${msg}`); };
      if (r.classe === 'verde') ok(r.lote === false && r.motivosLote.length === 0, 'verde com lote');
      if (r.lote) ok(r.classe === 'vermelho' && r.motivosLote.length > 0, 'lote sem vermelho ou sem motivo');
      if (r.classe === 'vermelho' && !r.lote) {
        ok(r.revisor === true, 'vermelho fora do lote sem revisor');
        ok(r.motivos.every((m) => m.includes(' — ') && !/lista dura/.test(m)), 'motivo de não-lote que não é código vermelho');
        ok(arquivos.every((a) => !duroDe(a)), 'arquivo da lista dura fora do lote');
      }
    }
  }
  assert.deepEqual(quebras.slice(0, 10), []);
});

test('todo arquivo da lista dura é vermelho e vai ao lote; o revisor só cai no .md dela', () => {
  const quebras = [];
  for (const f of TODOS) {
    const hit = VERMELHO.find((v) => v.re.test(f));
    const r = classificar({ arquivos: [f] });
    const duro = duroDe(f);
    const esperado = hit ? [`${f} — ${hit.motivo}`] : duro ? [`${f} — área do dono: ${duro.motivo}`] : [];
    if (JSON.stringify(r.motivos) !== JSON.stringify(esperado)) quebras.push(`${f}: motivos ${JSON.stringify(r.motivos)}`);
    if (r.classe !== (hit || duro ? 'vermelho' : 'verde')) quebras.push(`${f}: classe ${r.classe}`);
    if (r.lote !== Boolean(duro)) quebras.push(`${f}: lote ${r.lote}`);
    if (r.revisor !== Boolean((hit || duro) && !(duro && /\.md$/i.test(f)))) quebras.push(`${f}: revisor ${r.revisor}`);
  }
  assert.deepEqual(quebras.slice(0, 10), []);
});

// HARNESS P0-3 (B1 de D-2026-12-02-LINHA-DETERMINISTICA): mexer nos workspaces do package.json da raiz é vermelho. A
// comparação de dependências não lê o campo, e o 3º workspace entrava verde. Só o package.json no PR: com um arquivo de
// harness/ junto, o P0-1 já deixaria o PR vermelho e o caso não provaria esta regra.
const RAIZ_PJ = { name: 'luminaris-monorepo', private: true, workspaces: ['server', 'my-app'], devDependencies: { turbo: '2.8.21' } };
const raizNoPr = (antes, depois, arquivo = 'package.json') => classificar({ arquivos: [arquivo],
  pacotes: [{ arquivo, antes: pj(antes), depois: pj(depois) }] });

test('P0-3: acrescentar, tirar ou trocar workspace no package.json da raiz é vermelho, com revisor e no lote', () => {
  for (const workspaces of [['server', 'my-app', 'harness'], ['server'], ['server', 'web'], undefined]) {
    const r = raizNoPr(RAIZ_PJ, { ...RAIZ_PJ, workspaces });
    assert.equal(r.classe, 'vermelho', String(workspaces));
    assert.equal(r.revisor, true, String(workspaces));
    assert.equal(r.lote, true, String(workspaces));
    assert.match(r.motivos.join('\n'), /^workspaces: /, String(workspaces));
    assert.match(r.motivosLote.join('\n'), /workspaces: /, String(workspaces));
  }
});

test('P0-3: package.json da raiz sem mexer nos workspaces continua verde; fora da raiz o campo não conta', () => {
  const semMexer = raizNoPr(RAIZ_PJ, { ...RAIZ_PJ, scripts: { typecheck: 'turbo run typecheck' }, devDependencies: { turbo: '2.9.0' } });
  assert.equal(semMexer.classe, 'verde', semMexer.motivos.join('; '));
  const aninhado = raizNoPr({ name: 'server' }, { name: 'server', workspaces: ['x'] }, 'server/package.json');
  assert.equal(aninhado.classe, 'verde', aninhado.motivos.join('; '));
});

// HARNESS P0-4: os caminhos dos itens P0-1 e P0-2, no modo arquivos. `harness/` ainda não existe: os globs são inertes
// até a fase C.
test('P0-1/P0-4: harness/** e t3.json são vermelho de código, com revisor; fora da lista dura não vão ao lote', () => {
  for (const f of ['harness/engine/maquina.ts', 'harness/package.json', 'harness/criticos.json', 'harness/detect/rotina.mjs', 't3.json']) {
    const r = classificar({ arquivos: [f] });
    assert.equal(r.classe, 'vermelho', f);
    assert.equal(r.revisor, true, f);
    assert.equal(r.lote, false, f);
  }
  // vizinho de nome parecido continua verde
  const r = classificar({ arquivos: ['my-app/features/harness/x.tsx', 'scripts/harness.mjs', 'server/t3.json'] });
  assert.equal(r.classe, 'verde', r.motivos.join('; '));
});

test('P0-2/P0-4: hooks, paths.json, limits.json e merge-queue* do motor são vermelhos e da lista dura', () => {
  for (const f of ['harness/hooks/pre-tool-use.mjs', 'harness/hooks/lib/segredo.ts', 'harness/paths.json',
    'harness/limits.json', 'harness/engine/merge-queue.ts', 'harness/engine/merge-queue.test.ts']) {
    const r = classificar({ arquivos: [f] });
    assert.equal(r.classe, 'vermelho', f);
    assert.equal(r.revisor, true, f);
    assert.equal(r.lote, true, f);
    assert.match(r.motivosLote.join('\n'), /lista dura/, f);
  }
});

// D-2026-12-11-FILA-E-FICHA-DE-PR §4: .md vermelho fora da lista dura entra com o PASS; o de .claude/** segue no lote.
test('P0-4: harness/README.md pede revisor e não vai ao lote; .md dentro de .claude/** vai, sem revisor', () => {
  const forma = ({ classe, revisor, lote }) => ({ classe, revisor, lote });
  const r = classificar({ arquivos: ['harness/README.md'] });
  assert.deepEqual(forma(r), { classe: 'vermelho', revisor: true, lote: false });
  assert.deepEqual(forma(classificar({ arquivos: ['.claude/skills/x/SKILL.md'] })), { classe: 'vermelho', revisor: false, lote: true });
});

// F-DOR-7 (a) (dono, 08/12/2026): afrouxar o gate do DoR não passa como verde; entra com o PASS do revisor.
test('F-DOR-7: scripts/dor-gate* é vermelho com revisor e fora da lista dura', () => {
  for (const f of ['scripts/dor-gate.mjs', 'scripts/dor-gate.test.mjs']) {
    const r = classificar({ arquivos: [f] });
    assert.deepEqual({ classe: r.classe, revisor: r.revisor, lote: r.lote }, { classe: 'vermelho', revisor: true, lote: false }, f);
  }
});

// #1559: o detector de escopo do CI e o listener de merge decidem o que entra sem o CI inteiro.
test('F3-1559: scripts/ci-escopo* é vermelho com revisor e fora da lista dura', () => {
  for (const f of ['scripts/ci-escopo.mjs', 'scripts/ci-escopo.test.mjs']) {
    const r = classificar({ arquivos: [f] });
    assert.deepEqual({ classe: r.classe, revisor: r.revisor, lote: r.lote }, { classe: 'vermelho', revisor: true, lote: false }, f);
  }
});

// D-2026-12-11-FILA-E-FICHA-DE-PR §4: saem do lote do dono, mas sozinhos nunca saem verdes.
test('11/12: factory, motor DynamicTable, contratos de API, ADR e lacunas entram só com o PASS do revisor', () => {
  for (const f of ['server/src/lib/factory.ts', 'server/src/features/dynamicTables/services/DynamicTableService.ts',
    'server/public/openapi.json', 'server/src/__tests__/dtoShapeSnapshot.test.ts', 'server/src/features/crm/dtos/__tests__/__dto-shapes__.json',
    'my-app/types/contracts/accounting/XDto.gen.ts', 'docs/adr/ADR-x.md', 'docs/adr/x.json', 'scripts/lacunas.mjs']) {
    const r = classificar({ arquivos: [f] });
    assert.deepEqual({ classe: r.classe, revisor: r.revisor, lote: r.lote }, { classe: 'vermelho', revisor: true, lote: false }, f);
  }
  // texto do dono ao lado de ADR: o PR inteiro vai ao lote
  assert.equal(classificar({ arquivos: ['docs/adr/ADR-x.md', 'docs/plano/decisoes/D-x.md'] }).lote, true);
  assert.equal(classificar({ arquivos: ['docs/plano/nos/W3.md'] }).classe, 'verde');
});

test('11/12: migração de banco com PASS continua no lote do dono', () => {
  const r = classificar({ arquivos: ['server/prisma/migrations/20261211_x/migration.sql', 'server/src/lib/factory.ts'] });
  assert.deepEqual({ classe: r.classe, revisor: r.revisor, lote: r.lote }, { classe: 'vermelho', revisor: true, lote: true });
});

// L-20261203-005804-141e (F3): configuração de gate, folha e policy fora do contábil saíam verdes — um PR que afrouxa o
// gate passa no próprio CI afrouxado e a maestro o mergeava sozinha.
test('L-141e: configuração de gate, folha (DP) e policies são vermelho de código, com revisor', () => {
  for (const f of ['server/eslint.config.mjs', 'server/jest.config.js', 'server/scripts/coverage-gate.js',
    'server/.dependency-cruiser-known-violations.json', 'scripts/baseline-so-encolhe.mjs', 'scripts/test-scope-guard.cjs',
    'my-app/vitest.config.ts', 'server/src/features/dp/services/DpVinculoService.ts',
    'server/src/features/dp/models/__tests__/ferias.test.ts', 'server/src/features/dp/policies/x.ts',
    'server/src/features/attachments/policies/AttachmentPolicy.ts',
    'server/src/features/users/policies/__tests__/UserPolicy.spec.ts']) {
    const r = classificar({ arquivos: [f] });
    assert.equal(r.classe, 'vermelho', f);
    assert.equal(r.revisor, true, f);
  }
  // vizinhos que a lacuna não cita continuam verdes
  const r = classificar({ arquivos: ['server/src/features/attachments/services/AttachmentService.ts',
    'server/src/features/dpx/y.ts', 'server/scripts/outro.js', 'scripts/test-scope-guard.test.mjs'] });
  assert.equal(r.classe, 'verde', r.motivos.join('; '));
});

// `gh` falso para o modo pr, carregado por --import no processo da CLI (não há gh de mentira no PATH: execFileSync não
// roda .cmd no Windows). O --jq é imitado só no que o caso precisa: sai o valor de cada campo que o filtro cita.
const GH_FALSO = `
import cp from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
const itens = JSON.parse(process.env.GH_FALSO_ITENS);
cp.execFileSync = (cmd, args) => {
  if (cmd !== 'gh') throw new Error('comando inesperado: ' + cmd);
  if (args[0] === 'pr') return JSON.stringify({ title: 'refactor: move', isDraft: false,
    baseRefOid: 'a'.repeat(40), headRefOid: 'b'.repeat(40), url: 'https://github.com/o/r/pull/9' });
  const i = args.indexOf('--jq');
  if (i < 0) return JSON.stringify(itens);
  const campos = ['filename', 'previous_filename'].filter((c) => args[i + 1].includes('.' + c));
  return itens.flatMap((item) => campos.map((c) => item[c]).filter(Boolean)).map((v) => v + String.fromCharCode(10)).join('');
};
syncBuiltinESMExports();
`;
const modoPr = (itens) => JSON.parse(execFileSync(process.execPath,
  ['--import', `data:text/javascript,${encodeURIComponent(GH_FALSO)}`, 'scripts/classe-risco.mjs', 'pr', '9', '--json'],
  { cwd: RAIZ, encoding: 'utf8', env: { ...process.env, GH_FALSO_ITENS: JSON.stringify(itens) } }));

test('L-71b2: no modo pr, renomear arquivo vermelho ou da lista dura para caminho verde não sai verde', () => {
  const comum = { filename: 'my-app/features/crm/Kanban.tsx', status: 'modified' };
  const fiscal = modoPr([comum, { filename: 'server/src/features/crm/Apuracao.ts', status: 'renamed',
    previous_filename: 'server/src/features/accounting/services/Apuracao.ts' }]);
  assert.equal(fiscal.classe, 'vermelho');
  assert.equal(fiscal.revisor, true);
  const duro = modoPr([comum, { filename: 'docs/arquivo/migration.sql', status: 'renamed',
    previous_filename: 'server/prisma/migrations/20261110_x/migration.sql' }]);
  assert.equal(duro.classe, 'vermelho');
  assert.equal(duro.lote, true);
});

test('L-2f73: afrouxar ou tirar check:arch, lint ou lint:gate de server/ ou my-app/package.json é vermelho, com revisor', () => {
  const gates = { lint: 'eslint src', 'check:arch': 'depcruise src', 'lint:gate': 'eslint . --config eslint.gate.config.mjs' };
  for (const arquivo of ['server/package.json', 'my-app/package.json']) {
    for (const nome of Object.keys(gates)) {
      for (const novo of ['echo ok', undefined]) {
        const r = classificar({ arquivos: [arquivo], pacotes: [{ arquivo, antes: pj({ scripts: gates }),
          depois: pj({ scripts: { ...gates, [nome]: novo } }) }] });
        assert.equal(r.classe, 'vermelho', `${arquivo} ${nome} → ${novo}`);
        assert.equal(r.revisor, true, `${arquivo} ${nome} → ${novo}`);
      }
    }
    // script que não é gate continua verde
    const r = classificar({ arquivos: [arquivo], pacotes: [{ arquivo, antes: pj({ scripts: gates }),
      depois: pj({ scripts: { ...gates, dev: 'next dev' } }) }] });
    assert.equal(r.classe, 'verde', r.motivos.join('; '));
  }
});

test('L-26af: os quatro tsconfig do typecheck são vermelho de código, com revisor', () => {
  for (const f of ['server/tsconfig.json', 'server/tsconfig.test.json', 'my-app/tsconfig.json', 'my-app/tsconfig.vitest.json']) {
    const r = classificar({ arquivos: [f] });
    assert.equal(r.classe, 'vermelho', f);
    assert.equal(r.revisor, true, f);
  }
});
