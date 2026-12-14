// Testes do pacote de skills do harness. Rodar: node --test harness.test.mjs   (dentro de harness-skills/)
// Tudo acontece em diretórios temporários: nunca toca o repositório onde o pacote está.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = path.dirname(fileURLToPath(import.meta.url));
const H = path.join(RAIZ, '_harness');
const BIN = path.join(H, 'bin');
const EXEMPLO = path.join(H, 'schema', 'exemplo-luminaris.harness.config.json');
const imp = (arq) => import(pathToFileURL(path.join(BIN, arq)).href);
const node = (args, cwd, env = {}) => spawnSync(process.execPath, args, { cwd, encoding: 'utf8', env: { ...process.env, ...env } });
const tmp = (p) => fs.mkdtempSync(path.join(os.tmpdir(), `hk-${p}-`));
const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8' }).trim();
const exemplo = () => JSON.parse(fs.readFileSync(EXEMPLO, 'utf8'));
const CI_VARS = { CI_SETUP_STEPS: '- run: echo setup', CI_SEGURANCA_STEPS: '- run: echo seg', CI_GITLAB_IMAGE_E_CACHE: 'image: node:20', CI_GITLAB_SEGURANCA: '# seg' };

function repoGit(dir) {
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.email', 't@t'); git(dir, 'config', 'user.name', 't'); git(dir, 'config', 'core.autocrlf', 'false');
  fs.writeFileSync(path.join(dir, 'package.json'), '{"name":"x"}\n');
  git(dir, 'add', '-A'); git(dir, 'commit', '-qm', 'chore: init');
}

/** Monta um projeto temporário com o pacote instalado e o config derivado, no nível pedido. */
async function projeto(nivel = 'N2', ajusta = (c) => c) {
  const dir = tmp('proj');
  repoGit(dir);
  const r = node([path.join(RAIZ, 'instalar.mjs'), '--alvo', dir, '--aplicar'], dir);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const { derivar } = await imp('validar-config.mjs');
  let c = exemplo();
  c.projeto.nome = 'Teste'; c.fluxo.nivel = nivel; c.qualidade.dor_corte = git(dir, 'rev-parse', 'HEAD');
  c = ajusta(c);
  c.variaveis = { ...derivar(c), ...CI_VARS };
  fs.writeFileSync(path.join(dir, 'harness.config.json'), JSON.stringify(c, null, 2));
  // passo 0 da orquestradora: só os gates do nível vão para scripts/
  const g = node([path.join(dir, '.claude/skills/_harness/bin/instalar-gates.mjs'), '--alvo', dir, '--aplicar'], dir);
  assert.equal(g.status, 0, g.stderr + g.stdout);
  return dir;
}
const renderiza = (dir, tpl, out, extra = []) => node([path.join(dir, '.claude/skills/_harness/bin/renderizar.mjs'), '--tpl', path.join(dir, '.claude/skills/_harness/templates', tpl), '--config', path.join(dir, 'harness.config.json'), '--out', path.join(dir, out), '--forcar', ...extra], dir);

// ───────────────────────────── config ─────────────────────────────
test('H-1: o config de exemplo é válido e a derivação produz as variáveis dos templates', async () => {
  const { validar, derivar } = await imp('validar-config.mjs');
  const schema = JSON.parse(fs.readFileSync(path.join(H, 'schema', 'harness.config.schema.json'), 'utf8'));
  assert.deepEqual(validar(exemplo(), schema), []);
  const v = derivar(exemplo());
  for (const k of ['PROJETO', 'BASE_BRANCH', 'TYPECHECK_CMD', 'CHECK_ARCH_CMD', 'DOR_MIN', 'MODELO_FORTE', 'LACUNAS_CMD', 'PERMISSION_MODE', 'CI_DOR_STEP']) assert.ok(v[k], `variável ${k} vazia`);
});

test('H-2: config inválido é recusado com o caminho do erro (criticidade fora do enum, seção ausente)', async () => {
  const { validar } = await imp('validar-config.mjs');
  const schema = JSON.parse(fs.readFileSync(path.join(H, 'schema', 'harness.config.schema.json'), 'utf8'));
  const a = exemplo(); a.risco.criticidade = 'enorme';
  assert.ok(validar(a, schema).some((e) => /criticidade/.test(e)));
  const b = exemplo(); delete b.risco;
  assert.ok(validar(b, schema).some((e) => /risco/.test(e)));
  const c = exemplo(); c.fluxo.nivel = 'N9';
  assert.ok(validar(c, schema).length > 0);
});

test('H-3: derivação: modo de permissão segue o risco; variável explícita vence a derivada', async () => {
  const { derivar } = await imp('validar-config.mjs');
  const alto = exemplo(); alto.risco.criticidade = 'regulada';
  assert.equal(derivar(alto).PERMISSION_MODE, 'default');
  const baixo = exemplo(); baixo.risco.criticidade = 'baixa';
  assert.equal(derivar(baixo).PERMISSION_MODE, 'acceptEdits');
  const n0 = exemplo(); n0.fluxo.nivel = 'N0';
  assert.match(derivar(n0).CI_DOR_STEP, /não instalado/);
  assert.match(derivar(exemplo()).CI_DOR_STEP, /dor-gate\.mjs --base origin\/\$\{\{ github\.base_ref \}\}/);
  // CLI: --derivar --escrever grava e variaveis explícitas persistem
  const d = tmp('der'); const f = path.join(d, 'c.json'); const c = exemplo(); c.variaveis = { PROJETO: 'Forçado' };
  fs.writeFileSync(f, JSON.stringify(c));
  assert.equal(node([path.join(BIN, 'validar-config.mjs'), '--config', f, '--derivar', '--escrever'], d).status, 0);
  assert.ok(JSON.parse(fs.readFileSync(f, 'utf8')).variaveis.LACUNAS_CMD);
});

// ───────────────────────────── renderizador ─────────────────────────────
test('H-4: renderizar falha duro em placeholder sem valor e lista o nome', () => {
  const d = tmp('rnd'); const tpl = path.join(d, 't.tpl'); const cfg = path.join(d, 'c.json');
  fs.writeFileSync(tpl, 'Olá {{NOME}} e {{OUTRO}}\n'); fs.writeFileSync(cfg, JSON.stringify({ variaveis: { NOME: 'x' } }));
  const r = node([path.join(BIN, 'renderizar.mjs'), '--tpl', tpl, '--config', cfg, '--out', path.join(d, 'o.txt')], d);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /OUTRO/);
  assert.equal(fs.existsSync(path.join(d, 'o.txt')), false, 'não pode escrever saída parcial');
});

test('H-5: renderizar preserva indentação de valor multilinha, ${{ }} do GitHub e recusa sobrescrever sem --forcar', () => {
  const d = tmp('rnd2'); const tpl = path.join(d, 't.tpl'); const cfg = path.join(d, 'c.json'); const out = path.join(d, 'o.yml');
  fs.writeFileSync(tpl, 'passos:\n    {{PASSOS}}\nrun: echo ${{ github.sha }}\n');
  fs.writeFileSync(cfg, JSON.stringify({ variaveis: { PASSOS: '- a: 1\n  b: 2\n- c' } }));
  assert.equal(node([path.join(BIN, 'renderizar.mjs'), '--tpl', tpl, '--config', cfg, '--out', out], d).status, 0);
  const t = fs.readFileSync(out, 'utf8');
  assert.match(t, /passos:\n {4}- a: 1\n {4} {2}b: 2\n {4}- c\n/);
  assert.match(t, /\$\{\{ github\.sha \}\}/);
  const de_novo = node([path.join(BIN, 'renderizar.mjs'), '--tpl', tpl, '--config', cfg, '--out', out], d);
  assert.equal(de_novo.status, 1);
  assert.match(de_novo.stderr, /--forcar/);
});

test('H-6: todos os templates renderizam sem placeholder residual (N0 e N3); só as 4 variáveis de CI dependem da skill', async () => {
  const { nomesDoTemplate } = await imp('renderizar.mjs');
  const { derivar } = await imp('validar-config.mjs');
  const andar = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? andar(path.join(d, e.name)) : [path.join(d, e.name)]));
  const tpls = andar(path.join(H, 'templates'));
  assert.ok(tpls.length >= 19, `templates: ${tpls.length}`);
  for (const nivel of ['N0', 'N3']) {
    const c = exemplo(); c.fluxo.nivel = nivel;
    const v = { ...derivar(c), ...CI_VARS };
    for (const f of tpls) {
      const faltam = nomesDoTemplate(fs.readFileSync(f, 'utf8')).filter((n) => v[n] === undefined || v[n] === '');
      assert.deepEqual(faltam, [], `${path.relative(H, f)} (${nivel}) sem valor para: ${faltam.join(', ')}`);
    }
  }
  // as 4 variáveis de CI NÃO são derivadas de propósito (a skill harness-ci-cd as preenche)
  const d = derivar(exemplo());
  for (const k of Object.keys(CI_VARS)) assert.equal(d[k], undefined, `${k} não deve ser derivada`);
});

test('H-7: workflow gerado é YAML válido com os 3 jobs; N0 não instala o passo do DoR', async () => {
  const dir = await projeto('N2');
  assert.equal(renderiza(dir, 'ci/github-actions.yml.tpl', '.github/workflows/ci.yml').status, 0);
  const ci = fs.readFileSync(path.join(dir, '.github/workflows/ci.yml'), 'utf8');
  for (const j of ['governance:', 'quality:', 'security:']) assert.ok(ci.includes(j), `job ${j} ausente`);
  assert.match(ci, /scripts\/dor-gate\.mjs --base origin\/\$\{\{ github\.base_ref \}\}/);
  assert.doesNotMatch(ci, /\{\{(?!\s*github)/, 'sobrou placeholder do kit');
  const py = spawnSync('python', ['-c', 'import yaml,sys;d=yaml.safe_load(open(sys.argv[1]));print(",".join(d["jobs"]))', path.join(dir, '.github/workflows/ci.yml')], { encoding: 'utf8' });
  if (py.status === 0) assert.equal(py.stdout.trim(), 'governance,quality,security'); // sem PyYAML, a checagem textual acima basta
  const n0 = await projeto('N0');
  assert.equal(renderiza(n0, 'ci/github-actions.yml.tpl', '.github/workflows/ci.yml').status, 0);
  assert.doesNotMatch(fs.readFileSync(path.join(n0, '.github/workflows/ci.yml'), 'utf8'), /scripts\/dor-gate/);
});

test('H-8: settings.json gerado protege o freio (agentes, config, gates, workflows, hooks) e nunca usa bypass', async () => {
  const dir = await projeto('N2');
  assert.equal(renderiza(dir, 'settings.json.tpl', '.claude/settings.json').status, 0);
  const s = JSON.parse(fs.readFileSync(path.join(dir, '.claude/settings.json'), 'utf8'));
  const deny = s.permissions.deny.join('\n');
  for (const alvo of ['.claude/settings.json', '.claude/agents/**', 'harness.config.json', 'scripts/dor-gate.mjs', 'scripts/lacunas.mjs', '.github/workflows/**', '.githooks/**', 'git push --force', 'git reset --hard', 'rm -rf']) assert.ok(deny.includes(alvo), `deny não cobre ${alvo}`);
  assert.notEqual(s.permissions.defaultMode, 'bypassPermissions');
});

// ───────────────────────────── descoberta ─────────────────────────────
test('H-9: detectar-stack lê Node/TS e Python sem executar nada e lista o que não se detecta', async () => {
  const { detectar } = await imp('detectar-stack.mjs');
  const n = tmp('det-node');
  fs.writeFileSync(path.join(n, 'package.json'), JSON.stringify({ name: 'a', scripts: { test: 'vitest run', build: 'tsc' }, dependencies: { express: '4', '@prisma/client': '5' }, devDependencies: { typescript: '5', vitest: '1' } }));
  fs.writeFileSync(path.join(n, 'package-lock.json'), '{}'); fs.writeFileSync(path.join(n, 'tsconfig.json'), '{}');
  const r = detectar(n, 3);
  const nomes = (k) => (r[k] ?? []).map((x) => x.nome);
  assert.ok(nomes('linguagens').includes('TypeScript'), JSON.stringify(r.linguagens));
  assert.ok(nomes('frameworks').includes('Express'));
  assert.ok(nomes('orm').includes('Prisma'));
  assert.ok(nomes('testes').includes('Vitest'));
  assert.ok(nomes('gerenciadores').includes('npm'));
  for (const bloco of ['risco_e_oraculo', 'dono_e_forks', 'capacidade_e_modelos', 'fluxo_de_merge_e_revisao']) assert.ok(JSON.stringify(r.perguntar).includes(bloco), `perguntar sem ${bloco}`);

  const p = tmp('det-py');
  fs.writeFileSync(path.join(p, 'pyproject.toml'), '[project]\nname="x"\ndependencies=["fastapi","sqlalchemy"]\n[tool.pytest.ini_options]\n');
  const rp = detectar(p, 3);
  assert.ok((rp.linguagens ?? []).some((x) => /python/i.test(x.nome)), JSON.stringify(rp.linguagens));
  const vazio = detectar(tmp('det-vazio'), 3);
  assert.equal((vazio.linguagens ?? []).length, 0);
  assert.ok(vazio.perguntar.length >= 4, 'diretório vazio deve perguntar tudo');
});

// Regressão: categoria inexistente nas tabelas ('teste', 'arq') derrubava o detector em Python/Java/PHP/Ruby.
// Cada fixture exercita as tabelas da linguagem; o que importa é não lançar e achar a linguagem.
test('H-9b: detectar-stack não quebra em nenhuma das 8 famílias de stack e acha test/arquitetura onde há', async () => {
  const { detectar } = await imp('detectar-stack.mjs');
  const fixtures = {
    Python: { 'requirements.txt': 'pytest\nimport-linter\nruff\nmypy\n', 'pyproject.toml': '[project]\nname="x"\n' },
    Go: { 'go.mod': 'module x\n\ngo 1.22\n\nrequire github.com/gofiber/fiber/v2 v2.0.0\n' },
    Rust: { 'Cargo.toml': '[package]\nname="x"\n[dependencies]\naxum="0.7"\nsqlx="0.7"\n' },
    Java: { 'pom.xml': '<project><dependencies><dependency>junit</dependency><dependency>archunit</dependency><dependency>hibernate</dependency></dependencies></project>' },
    '.NET': { 'x.csproj': '<Project Sdk="Microsoft.NET.Sdk.Web"><ItemGroup><PackageReference Include="xunit"/><PackageReference Include="Microsoft.EntityFrameworkCore"/></ItemGroup></Project>' },
    PHP: { 'composer.json': '{"require":{"symfony/console":"6"},"require-dev":{"phpunit/phpunit":"10","qossmic/deptrac":"1"}}' },
    Ruby: { Gemfile: "gem 'rails'\ngem 'rspec'\ngem 'rubocop'\n" },
  };
  for (const [familia, arquivos] of Object.entries(fixtures)) {
    const d = tmp('fx');
    for (const [nome, conteudo] of Object.entries(arquivos)) fs.writeFileSync(path.join(d, nome), conteudo);
    let r;
    assert.doesNotThrow(() => { r = detectar(d, 3); }, `${familia}: o detector lançou exceção`);
    assert.ok(r.linguagens.length >= 1, `${familia}: nenhuma linguagem detectada`);
  }
  const testes = (f) => { const d = tmp('fx2'); for (const [n, c] of Object.entries(fixtures[f])) fs.writeFileSync(path.join(d, n), c); return detectar(d, 3); };
  assert.ok(testes('Python').testes.some((x) => x.nome === 'pytest'));
  assert.ok(testes('Java').arquitetura.some((x) => x.nome === 'ArchUnit'));
  assert.ok(testes('PHP').arquitetura.some((x) => x.nome === 'Deptrac'));
  assert.ok(testes('Ruby').testes.some((x) => x.nome === 'RSpec'));
});

// ───────────────────────────── classe-risco ─────────────────────────────
test('H-10: classe-risco: vermelho/verde por glob, texto sem revisor, lote conforme o config', async () => {
  const { classificar, globParaRegex } = await import(pathToFileURL(path.join(RAIZ, 'gates', 'classe-risco.mjs')).href);
  const red = exemplo().red_paths;
  const k = (...a) => classificar(a, red);
  assert.match(JSON.stringify(k('README.md')), /verde/);
  assert.match(JSON.stringify(k('server/prisma/schema.prisma')), /vermelho/);
  const txt = JSON.stringify(k('docs/adr/0001-x.md'));
  assert.match(txt, /vermelho/); assert.match(txt, /só texto|texto/);
  assert.match(JSON.stringify(k('docs/adr/0001-x.md', 'server/src/features/accounting/a.ts')), /obrigat/);
  assert.ok(globParaRegex('server/**').test('server/a/b/c.ts'));
  assert.ok(!globParaRegex('server/*').test('server/a/b.ts'));
  // CLI
  const dir = tmp('cr'); fs.writeFileSync(path.join(dir, 'harness.config.json'), JSON.stringify(exemplo())); repoGit(dir);
  const cli = node([path.join(RAIZ, 'gates', 'classe-risco.mjs'), 'arquivos', 'server/prisma/schema.prisma'], dir);
  assert.equal(cli.status, 0, cli.stderr); assert.match(cli.stdout, /vermelho/);
  assert.equal(node([path.join(RAIZ, 'gates', 'classe-risco.mjs')], dir).status, 2, 'uso errado = 2');
});

// ───────────────────────────── instalação ─────────────────────────────
test('H-11: instalar simula por padrão, escreve com --aplicar, recusa conflito sem --forcar', () => {
  const dir = tmp('inst'); repoGit(dir);
  const sim = node([path.join(RAIZ, 'instalar.mjs'), '--alvo', dir], dir);
  assert.equal(sim.status, 0); assert.match(sim.stdout, /SIMULAÇÃO/);
  assert.equal(fs.existsSync(path.join(dir, '.claude')), false, 'simulação não pode escrever');
  assert.equal(node([path.join(RAIZ, 'instalar.mjs'), '--alvo', dir, '--aplicar'], dir).status, 0);
  for (const s of ['harness-orquestradora', 'harness-contexto', 'harness-governanca']) assert.ok(fs.existsSync(path.join(dir, '.claude/skills', s, 'SKILL.md')), s);
  // gates ficam embarcados em _harness/gates; NADA vai para scripts/ até o nível pedir (instalar-gates)
  for (const g of ['dor-gate.mjs', 'lacunas.mjs', 'classe-risco.mjs', 'heavy-slot.cjs']) assert.ok(fs.existsSync(path.join(dir, '.claude/skills/_harness/gates', g)), `embarcado: ${g}`);
  assert.equal(fs.existsSync(path.join(dir, 'scripts')), false, 'instalar não pode criar scripts/');
  const de_novo = node([path.join(RAIZ, 'instalar.mjs'), '--alvo', dir, '--aplicar'], dir);
  assert.equal(de_novo.status, 1, 'segunda aplicação deve acusar conflito');
  assert.equal(node([path.join(RAIZ, 'instalar.mjs'), '--alvo', dir, '--aplicar', '--forcar'], dir).status, 0);
  assert.equal(node([path.join(RAIZ, 'instalar.mjs')], dir).status, 2, 'sem --alvo/--global = uso errado');
});

test('H-11b: instalar-gates copia só os gates do nível, simula por padrão e recusa conflito', () => {
  const dir = tmp('ig'); repoGit(dir);
  assert.equal(node([path.join(RAIZ, 'instalar.mjs'), '--alvo', dir, '--aplicar'], dir).status, 0);
  const IG = path.join(dir, '.claude/skills/_harness/bin/instalar-gates.mjs');
  const lista = () => (fs.existsSync(path.join(dir, 'scripts')) ? fs.readdirSync(path.join(dir, 'scripts')).sort() : []);
  assert.match(node([IG, '--alvo', dir, '--nivel', 'N0'], dir).stdout, /nenhum gate/);
  assert.deepEqual(lista(), [], 'N0 não instala gate');
  const sim = node([IG, '--alvo', dir, '--nivel', 'N1'], dir);
  assert.match(sim.stdout, /SIMULAÇÃO/); assert.deepEqual(lista(), []);
  assert.equal(node([IG, '--alvo', dir, '--nivel', 'N1', '--aplicar'], dir).status, 0);
  assert.deepEqual(lista(), ['dor-gate.mjs', 'dor-gate.test.mjs', 'lacunas.mjs'], 'N1 = DoR + lacunas, sem classe-risco/heavy-slot');
  assert.equal(node([IG, '--alvo', dir, '--nivel', 'N1', '--aplicar'], dir).status, 1, 'conflito sem --forcar');
  assert.equal(node([IG, '--alvo', dir, '--nivel', 'N2', '--aplicar', '--forcar'], dir).status, 0);
  assert.ok(lista().includes('classe-risco.mjs') && lista().includes('heavy-slot.cjs'));
  assert.equal(node([IG, '--alvo', dir, '--nivel', 'N7'], dir).status, 2);
  // sem --nivel lê o config; config ilegível = 2
  fs.writeFileSync(path.join(dir, 'harness.config.json'), '{ruim');
  assert.equal(node([IG, '--alvo', dir], dir).status, 2);
});

// ───────────────────────────── auditoria ─────────────────────────────
test('H-12: auditar-harness: N2 completo passa; sabotagens são pegas (deny, agente sem model, doc fantasma, corte falso)', async () => {
  const dir = await projeto('N2');
  const P = (...a) => path.join(dir, ...a);
  for (const [tpl, out] of [['CLAUDE.md.tpl', 'CLAUDE.md'], ['settings.json.tpl', '.claude/settings.json'], ['ci/github-actions.yml.tpl', '.github/workflows/ci.yml'], ['DOR-TEMPLATE.md.tpl', 'docs/operating-manual/DOR-TEMPLATE.md']]) assert.equal(renderiza(dir, tpl, out).status, 0, tpl);
  for (const a of ['planejador', 'implementador', 'revisor-independente', 'classificador']) assert.equal(renderiza(dir, `agents/${a}.md.tpl`, `.claude/agents/${a}.md`).status, 0, a);
  const auditar = () => node([path.join(dir, '.claude/skills/_harness/bin/auditar-harness.mjs'), '--raiz', dir, '--json'], dir);
  let r = auditar();
  assert.equal(r.status, 1, 'sem o mapa regra→enforcement deve falhar');
  assert.deepEqual(JSON.parse(r.stdout).resultados.filter((x) => !x.ok).map((x) => x.id.split(' ')[0]), ['A08']);
  fs.writeFileSync(P('docs/operating-manual/MAPA-REGRA-ENFORCEMENT.md'), '# Mapa\n| regra | enforcement |\n|---|---|\n| typecheck | CI |\n');
  r = auditar(); assert.equal(r.status, 0, r.stdout);

  // sabotagem 1: sem deny de settings.json
  const s = JSON.parse(fs.readFileSync(P('.claude/settings.json'), 'utf8')); const bom = JSON.stringify(s);
  s.permissions.deny = []; fs.writeFileSync(P('.claude/settings.json'), JSON.stringify(s));
  r = auditar(); assert.equal(r.status, 1); assert.ok(JSON.parse(r.stdout).resultados.some((x) => !x.ok && /A03/.test(x.id)));
  fs.writeFileSync(P('.claude/settings.json'), bom);
  // sabotagem 2: agente sem model
  const rev = fs.readFileSync(P('.claude/agents/planejador.md'), 'utf8'); fs.writeFileSync(P('.claude/agents/planejador.md'), rev.replace(/^model:.*$/m, ''));
  r = auditar(); assert.ok(JSON.parse(r.stdout).resultados.some((x) => !x.ok && /A04/.test(x.id)));
  fs.writeFileSync(P('.claude/agents/planejador.md'), rev);
  // sabotagem 3: doc cita script inexistente
  fs.writeFileSync(P('docs/operating-manual/GUIA.md'), 'Rode scripts/fantasma.mjs antes de tudo.\n');
  r = auditar(); assert.ok(JSON.parse(r.stdout).resultados.some((x) => !x.ok && /A07/.test(x.id)));
  fs.rmSync(P('docs/operating-manual/GUIA.md'));
  // sabotagem 4: corte que não é commit deste repositório
  const cfg = JSON.parse(fs.readFileSync(P('harness.config.json'), 'utf8')); cfg.qualidade.dor_corte = 'a'.repeat(40);
  fs.writeFileSync(P('harness.config.json'), JSON.stringify(cfg));
  r = auditar(); assert.ok(JSON.parse(r.stdout).resultados.some((x) => !x.ok && /A06/.test(x.id)));
  // config ilegível = 2
  fs.writeFileSync(P('harness.config.json'), '{ruim');
  assert.equal(auditar().status, 2);
});

test('H-13: em N0 a auditoria não exige gates, agentes nem mapa', async () => {
  const dir = await projeto('N0');
  for (const [tpl, out] of [['CLAUDE.md.tpl', 'CLAUDE.md'], ['settings.json.tpl', '.claude/settings.json'], ['ci/github-actions.yml.tpl', '.github/workflows/ci.yml']]) assert.equal(renderiza(dir, tpl, out).status, 0, tpl);
  const r = node([path.join(dir, '.claude/skills/_harness/bin/auditar-harness.mjs'), '--raiz', dir, '--json'], dir);
  assert.equal(r.status, 0, r.stdout);
});

// ───────────────────────────── gates copiados, fora do Luminaris ─────────────────────────────
test('H-14: dor-gate: BRIEF vazio reprova (1), BRIEF completo passa (0), corte vem do config', async () => {
  const dir = await projeto('N2');
  assert.equal(renderiza(dir, 'DOR-TEMPLATE.md.tpl', 'docs/operating-manual/DOR-TEMPLATE.md').status, 0);
  fs.mkdirSync(path.join(dir, 'docs/plano'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'docs/plano/BRIEF-vazio.md'), '## Contexto\nAlgo.\n');
  const ruim = node([path.join(dir, 'scripts/dor-gate.mjs'), '--arquivo', 'docs/plano/BRIEF-vazio.md'], dir);
  assert.equal(ruim.status, 1, ruim.stdout + ruim.stderr);
  fs.writeFileSync(path.join(dir, 'docs/plano/BRIEF-ok.md'), [
    '## Contexto', 'Exportar CSV.', '', '## Critérios de aceite (DoR)',
    '1. **Dado** um mês com 3 lançamentos, **quando** pede o CSV, **então** o arquivo tem cabeçalho e 3 linhas — *Verificação:* integration',
    '2. **Dado** um mês vazio, **quando** pede o CSV, **então** recebe só o cabeçalho e status 200 — *Verificação:* unit',
    '3. **Dado** um usuário sem permissão, **quando** pede o CSV, **então** recebe 403 sem gerar arquivo — *Verificação:* integration',
    '- [ ] **Não funcional:** p95 ≤ 2 s para 10000 linhas, medido no teste de carga — *Verificação:* e2e', '',
    '## Fora de escopo', '- PDF.', '',
  ].join('\n'));
  const bom = node([path.join(dir, 'scripts/dor-gate.mjs'), '--arquivo', 'docs/plano/BRIEF-ok.md'], dir);
  assert.equal(bom.status, 0, bom.stdout + bom.stderr);
  assert.equal(node([path.join(dir, 'scripts/dor-gate.mjs'), '--imprime-corte'], dir).stdout.trim(), git(dir, 'rev-parse', 'HEAD'));
  // HARNESS_DOR_CORTE sobrepõe o config
  assert.equal(node([path.join(dir, 'scripts/dor-gate.mjs'), '--imprime-corte'], dir, { HARNESS_DOR_CORTE: 'b'.repeat(40) }).stdout.trim(), 'b'.repeat(40));
  // alvo = .md sob docs/ com brief|spec como palavra no nome (o filtro vale no modo --base; --arquivo avalia o que receber)
  const { ehAlvo } = await import(pathToFileURL(path.join(dir, 'scripts/dor-gate.mjs')).href);
  assert.equal(ehAlvo('docs/plano/BRIEF-ok.md'), true);
  assert.equal(ehAlvo('docs/specs/spec-exportacao.md'), true);
  assert.equal(ehAlvo('docs/plano/notas.md'), false);
  assert.equal(ehAlvo('docs/plano/decisoes/brief-x.md'), false);
  assert.equal(ehAlvo('src/brief.md'), false);
});

test('H-15: lacunas: matriz obrigatória, domínio vem do config, prioridade derivada, dados fora do versionamento', async () => {
  const dir = await projeto('N2', (c) => { c.fluxo.lacunas.dominios = ['clinico', 'operacao', 'engenharia']; c.fluxo.lacunas.dominio_critico = 'clinico'; return c; });
  const L = (...a) => node([path.join(dir, 'scripts/lacunas.mjs'), ...a], dir);
  const base = ['--local', 'src/a.ts:1', '--classe', 'defeito', '--o-que', 'x', '--evidencia', 'log', '--dominio', 'clinico', '--gravidade', 'G1', '--exposicao', 'E1', '--deteccao', 'ruidoso', '--certeza', 'verificado'];
  const ok = L('add', ...base); assert.equal(ok.status, 0, ok.stderr + ok.stdout);
  assert.match(ok.stdout, /L-\d{8}-/);
  assert.match(L('list').stdout, /P0/, 'G1 + E1 deve derivar P0');
  const semEvid = L('add', ...base.filter((x, i, a) => x !== '--evidencia' && a[i - 1] !== '--evidencia'));
  assert.notEqual(semEvid.status, 0); assert.match(semEvid.stderr + semEvid.stdout, /evid/i);
  const dominioDoLuminaris = L('add', ...base.map((x) => (x === 'clinico' ? 'fiscal' : x)));
  assert.notEqual(dominioDoLuminaris.status, 0, 'domínio padrão do Luminaris não pode vazar quando o config define os seus');
  // G1 longe do dano (E4) cai para P1
  // (local diferente: o script funde registros do mesmo arquivo:linha em vez de criar outro)
  const e4 = L('add', ...base.map((x) => (x === 'E1' ? 'E4' : x === 'x' ? 'y' : x === 'src/a.ts:1' ? 'src/b.ts:2' : x))); assert.equal(e4.status, 0, e4.stderr);
  assert.match(L('list').stdout, /P1/);
  assert.equal(L('pulso').status, 0);
  assert.equal(git(dir, 'status', '--porcelain').split('\n').filter((l) => /lacunas/.test(l) && !/scripts\/lacunas\.mjs/.test(l)).length, 0, 'dados da fila não podem aparecer no git status');
  const comum = path.resolve(dir, git(dir, 'rev-parse', '--git-common-dir'));
  assert.ok(fs.readdirSync(path.join(comum, 'lacunas')).length >= 2);
});

test('H-16: suítes dos gates originais passam no projeto instalado (dor-gate 25 casos, heavy-slot)', async () => {
  const dir = await projeto('N2');
  assert.equal(renderiza(dir, 'DOR-TEMPLATE.md.tpl', 'docs/operating-manual/DOR-TEMPLATE.md').status, 0);
  for (const t of ['dor-gate.test.mjs', 'heavy-slot.test.mjs']) {
    const r = node(['--test', path.join(dir, 'scripts', t)], dir);
    assert.equal(r.status, 0, `${t}:\n${r.stdout.slice(-1500)}`);
  }
});

test('H-16b: heavy-slot usa capacidade.vagas_pesadas do config como padrão; a variável de ambiente vence', async () => {
  const dir = await projeto('N2', (c) => { c.capacidade.vagas_pesadas = 1; return c; });
  const travas = tmp('travas');
  const status = (env = {}) => node([path.join(dir, 'scripts/heavy-slot.cjs'), 'status'], dir, { LUMINARIS_HEAVY_SLOTS_DIR: travas, ...env }).stdout;
  assert.match(status(), /0\/1 vagas/);
  assert.match(status({ LUMINARIS_HEAVY_SLOTS: '3' }), /0\/3 vagas/);
  // propagação do exit code do comando pesado (nunca mascarado)
  const r = node([path.join(dir, 'scripts/heavy-slot.cjs'), 'run', '--', process.execPath, '-e', 'process.exit(7)'], dir, { LUMINARIS_HEAVY_SLOTS_DIR: travas });
  assert.equal(r.status, 7);
});

// ───────────────────────────── coerência das skills ─────────────────────────────
const SKILLS = fs.readdirSync(path.join(RAIZ, 'skills'));
test('H-17: 13 skills, cada uma com frontmatter coerente, triggers, verificação e seção Lacunas', () => {
  assert.equal(SKILLS.length, 13, `esperado 12 skills de camada + orquestradora, achei ${SKILLS.length}`);
  for (const nome of SKILLS) {
    const t = fs.readFileSync(path.join(RAIZ, 'skills', nome, 'SKILL.md'), 'utf8');
    const fm = t.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '';
    assert.equal(fm.match(/^name:\s*(\S+)/m)?.[1], nome, `${nome}: name ≠ pasta`);
    const desc = fm.match(/^description:\s*(.+)$/m)?.[1] ?? '';
    assert.ok(desc.length > 120 && /Triggers/.test(desc), `${nome}: description sem triggers`);
    assert.ok(/^## Verifica/m.test(t) || nome === 'harness-orquestradora', `${nome}: sem seção Verificação`);
    assert.ok(/^## Lacunas/m.test(t), `${nome}: sem seção Lacunas`);
    assert.ok(!/\{\{[A-Z]/.test(t.replace(/`[^`]*`/g, '')), `${nome}: placeholder solto no texto`);
  }
});

test('H-18: a orquestradora despacha só skills que existem; toda skill de camada é despachada por ela', () => {
  const orq = fs.readFileSync(path.join(RAIZ, 'skills/harness-orquestradora/SKILL.md'), 'utf8');
  const citadas = new Set([...orq.matchAll(/`(harness-[a-z-]+)`/g)].map((m) => m[1]));
  for (const c of citadas) if (c !== 'harness-orquestradora') assert.ok(SKILLS.includes(c), `orquestradora cita ${c}, que não existe`);
  for (const s of SKILLS) if (s !== 'harness-orquestradora' && s !== 'harness-descoberta') assert.ok(citadas.has(s), `${s} não é despachada pela orquestradora`);
  assert.ok(citadas.has('harness-descoberta') || /detectar-stack/.test(orq));
});

test('H-19: nenhuma skill cita template, script ou binário inexistente (a "cerca" aplicada ao próprio pacote)', () => {
  const GERADOS = new Set(['worktree-deps.mjs', 'ambiente-ok.mjs', 'auditar-harness.mjs']); // criados no projeto por skills, não embarcados
  const andar = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? andar(path.join(d, e.name)) : [path.join(d, e.name)]));
  const tpls = new Set(andar(path.join(H, 'templates')).map((f) => path.relative(path.join(H, 'templates'), f).replace(/\\/g, '/')));
  const gates = new Set(fs.readdirSync(path.join(RAIZ, 'gates')));
  const bins = new Set(fs.readdirSync(BIN));
  const refs = new Set(fs.readdirSync(path.join(H, 'references')));
  const problemas = [];
  const arquivos = [...SKILLS.map((s) => path.join(RAIZ, 'skills', s, 'SKILL.md')), ...fs.readdirSync(path.join(H, 'references')).filter((f) => f.endsWith('.md')).map((f) => path.join(H, 'references', f))];
  for (const f of arquivos) {
    const t = fs.readFileSync(f, 'utf8'); const nome = path.relative(RAIZ, f);
    for (const m of t.matchAll(/([A-Za-z0-9_./-]+\.tpl)\b/g)) { const rel = m[1].replace(/^.*templates\//, ''); if (!tpls.has(rel)) problemas.push(`${nome} → template ${m[1]}`); }
    for (const m of t.matchAll(/\bscripts\/([A-Za-z0-9_.-]+\.(?:mjs|cjs))\b/g)) if (!gates.has(m[1]) && !GERADOS.has(m[1])) problemas.push(`${nome} → scripts/${m[1]}`);
    for (const m of t.matchAll(/<H>\/bin\/([A-Za-z0-9_.-]+\.mjs)/g)) if (!bins.has(m[1])) problemas.push(`${nome} → <H>/bin/${m[1]}`);
    for (const m of t.matchAll(/<H>\/references\/([A-Za-z0-9_.-]+\.md)/g)) if (!refs.has(m[1])) problemas.push(`${nome} → <H>/references/${m[1]}`);
  }
  assert.deepEqual(problemas, []);
});

test('H-20: o kit de docs embarcado em references/kit é idêntico ao dos docs-fonte', () => {
  const fonte = path.join(RAIZ, '..'); const copia = path.join(H, 'references', 'kit');
  const docs = fs.readdirSync(fonte).filter((f) => /^0\d-.*\.md$/.test(f));
  assert.ok(docs.length >= 7);
  for (const d of docs) assert.equal(fs.readFileSync(path.join(copia, d), 'utf8'), fs.readFileSync(path.join(fonte, d), 'utf8'), `${d} desatualizado em references/kit (rode a cópia de novo)`);
});
