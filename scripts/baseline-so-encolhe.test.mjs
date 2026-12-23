// node --test scripts/baseline-so-encolhe.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALVOS, decidirAlvo, entradasPorRegra, regrasDaConfig, semComentarios } from './baseline-so-encolhe.mjs';

const SCRIPT = fileURLToPath(new URL('./baseline-so-encolhe.mjs', import.meta.url));
const RAIZ_REPO = path.resolve(path.dirname(SCRIPT), '..');

const aresta = (regra, from, to = 'lib/services/user.service.ts') => ({ type: 'dependency', from, to, rule: { severity: 'error', name: regra } });
const u10 = (from, to) => aresta('U10-view-via-hook', from, to);
const u2 = (from) => aresta('U2-lib-not-ui', from, 'features/b.ts');
const m1 = (from) => aresta('M1-cross-feature-via-public', from, 'features/y/service.ts');
const m1a = (from) => aresta('M1a-no-foreign-repository', from, 'features/y/repository.ts');
const lista = (...entradas) => JSON.stringify(entradas, null, 2);
const config = (...nomes) => `module.exports = { forbidden: [\n${nomes.map((n) => `  { name: '${n}', severity: 'error' },`).join('\n')}\n] };\n`;

const decidir = (o) => decidirAlvo({ nome: 'my-app', ...o });

test('config: lê o nome definido, ignora comentário e nome dentro de outro', () => {
  const texto = `// name: 'FANTASMA-1'\n/* name: 'FANTASMA-2' */\nmodule.exports = { forbidden: [\n  { name: 'M1a-no-foreign-repository', comment: "name: 'FANTASMA-3'" },\n  { name: \`M1-cross-feature-via-public\` },\n] };\n`;
  assert.deepEqual([...regrasDaConfig(texto)].sort(), ['M1-cross-feature-via-public', 'M1a-no-foreign-repository']);
  assert.equal(regrasDaConfig(texto).has('M1'), false);
  assert.equal(semComentarios("a // b\n'//c'").includes('b'), false);
  assert.equal(semComentarios("a // b\n'//c'").includes('//c'), true);
});

test('baseline: agrupa por regra; não-array e entrada sem regra são ilegíveis', () => {
  const mapa = entradasPorRegra(lista(u10('pages/a.tsx'), u10('pages/b.tsx'), u2('lib/a.ts')));
  assert.equal(mapa.get('U10-view-via-hook').length, 2);
  assert.equal(mapa.get('U2-lib-not-ui').length, 1);
  assert.throws(() => entradasPorRegra('{}'), /não é um array/);
  assert.throws(() => entradasPorRegra(JSON.stringify([{ from: 'a', to: 'b' }])), /sem o nome da regra/);
});

test('igual passa e encolheu passa', () => {
  const cfg = config('U10-view-via-hook', 'U2-lib-not-ui');
  const base = lista(u10('pages/a.tsx'), u10('pages/b.tsx'), u2('lib/a.ts'));
  const igual = decidir({ configBase: cfg, configAtual: cfg, baselineBase: base, baselineAtual: base });
  assert.equal(igual.ok, true);
  assert.match(igual.linhas.join('\n'), /U10-view-via-hook 2 \(base 2\)/);
  const menor = decidir({ configBase: cfg, configAtual: cfg, baselineBase: base, baselineAtual: lista(u10('pages/a.tsx'), u2('lib/a.ts')) });
  assert.equal(menor.ok, true);
});

test('regra que cresceu falha e nomeia só a aresta nova', () => {
  const cfg = config('U10-view-via-hook');
  const r = decidir({
    configBase: cfg,
    configAtual: cfg,
    baselineBase: lista(u10('pages/a.tsx')),
    baselineAtual: lista(u10('pages/a.tsx'), u10('features/x/components/Novo.tsx')),
  });
  assert.equal(r.ok, false);
  const texto = r.linhas.join('\n');
  assert.match(texto, /baseline da U10-view-via-hook cresceu: 1 na base → 2 aqui/);
  assert.match(texto, /\+ features\/x\/components\/Novo\.tsx → lib\/services\/user\.service\.ts/);
  assert.doesNotMatch(texto, /\+ pages\/a\.tsx/);
});

test('uma regra cresce enquanto outra encolhe: o total igual não salva (server)', () => {
  const cfg = config('M1-cross-feature-via-public', 'M1a-no-foreign-repository');
  const r = decidir({
    nome: 'server',
    configBase: cfg,
    configAtual: cfg,
    baselineBase: lista(m1('src/a.ts'), m1('src/b.ts'), m1a('src/c.ts')),
    baselineAtual: lista(m1('src/a.ts'), m1a('src/c.ts'), m1a('src/novo.ts')),
  });
  assert.equal(r.ok, false);
  const texto = r.linhas.join('\n');
  assert.match(texto, /server: .*baseline da M1a-no-foreign-repository cresceu: 1 na base → 2 aqui/);
  assert.match(texto, /\+ src\/novo\.ts/);
  assert.doesNotMatch(texto, /baseline da M1-cross-feature-via-public cresceu/);
});

test('regra definida na base com 0 entradas lá também não pode crescer', () => {
  const cfg = config('U10-view-via-hook', 'U2-lib-not-ui');
  const r = decidir({
    configBase: cfg,
    configAtual: cfg,
    baselineBase: lista(u10('pages/a.tsx')),
    baselineAtual: lista(u10('pages/a.tsx'), u2('lib/novo.ts')),
  });
  assert.equal(r.ok, false);
  assert.match(r.linhas.join('\n'), /baseline da U2-lib-not-ui cresceu: 0 na base → 1 aqui/);
});

test('base sem a regra na config é dispensa (o PR que cria a regra)', () => {
  const r = decidir({
    configBase: config('U2-lib-not-ui'),
    configAtual: config('U2-lib-not-ui', 'U10-view-via-hook'),
    baselineBase: lista(u2('lib/a.ts')),
    baselineAtual: lista(u2('lib/a.ts'), u10('pages/a.tsx')),
  });
  assert.equal(r.ok, true);
  assert.match(r.linhas.join('\n'), /dispensa: a base ainda não define a regra U10-view-via-hook/);
});

test('o nome na base só vale se for DEFINIDO: comentário ou nome dentro de outro não dispensa nem esconde', () => {
  // "M1" aparece dentro de "M1a" e em comentário na base, mas a regra M1 não está definida lá.
  const cfgBase = `// M1-cross-feature-via-public ainda não existe\nmodule.exports = { forbidden: [{ name: 'M1a-no-foreign-repository' }] };\n`;
  const cfgAtual = config('M1a-no-foreign-repository', 'M1-cross-feature-via-public');
  const dispensa = decidir({
    configBase: cfgBase,
    configAtual: cfgAtual,
    baselineBase: lista(m1a('src/a.ts')),
    baselineAtual: lista(m1a('src/a.ts'), m1('src/b.ts')),
  });
  assert.equal(dispensa.ok, true);
  assert.match(dispensa.linhas.join('\n'), /dispensa: a base ainda não define a regra M1-cross-feature-via-public/);

  // A M1a definida na base não pode ganhar dispensa só porque "M1a" tem a M1 como prefixo: cresce → falha.
  const cresce = decidir({
    configBase: config('M1-cross-feature-via-public', 'M1a-no-foreign-repository'),
    configAtual: cfgAtual,
    baselineBase: lista(m1('src/a.ts')),
    baselineAtual: lista(m1('src/a.ts'), m1a('src/b.ts')),
  });
  assert.equal(cresce.ok, false);
});

test('entrada de regra que não existe em config nenhuma falha', () => {
  const cfg = config('U2-lib-not-ui');
  const r = decidir({ configBase: cfg, configAtual: cfg, baselineBase: lista(u2('lib/a.ts')), baselineAtual: lista(u2('lib/a.ts'), u10('pages/a.tsx')) });
  assert.equal(r.ok, false);
  assert.match(r.linhas.join('\n'), /regra U10-view-via-hook .* não está definida na config/);
});

test('regra renomeada: o nome novo não ganha dispensa para mais do que a antiga tinha', () => {
  const base = lista(u10('pages/a.tsx'), u10('pages/b.tsx'));
  const renomeada = (entradas) =>
    decidir({
      configBase: config('U10-view-via-hook'),
      configAtual: config('U10-hook-na-borda'),
      baselineBase: base,
      baselineAtual: lista(...entradas.map((from) => aresta('U10-hook-na-borda', from))),
    });
  assert.equal(renomeada(['pages/a.tsx', 'pages/b.tsx']).ok, true);
  const cresceu = renomeada(['pages/a.tsx', 'pages/b.tsx', 'pages/c.tsx']);
  assert.equal(cresceu.ok, false);
  assert.match(cresceu.linhas.join('\n'), /Renomear ou dividir regra não é motivo para o baseline crescer/);
});

test('regra zerada e renomeada: teto 0, entrada nova sob o nome novo falha (e sem entrada nova passa)', () => {
  // L2 tinha 0 entradas na base; a config renomeia para L2b. Uma entrada sob o nome novo não tem de onde sair.
  const l2 = (nome, from) => aresta(nome, from, 'features/x/repository.ts');
  const base = lista(u2('lib/a.ts'));
  const renomeada = (atual) =>
    decidir({
      configBase: config('U2-lib-not-ui', 'L2-controller-not-repository'),
      configAtual: config('U2-lib-not-ui', 'L2b-controller-not-repository'),
      baselineBase: base,
      baselineAtual: atual,
    });
  const plantada = renomeada(lista(u2('lib/a.ts'), l2('L2b-controller-not-repository', 'src/controllers/Plantado.ts')));
  assert.equal(plantada.ok, false);
  const texto = plantada.linhas.join('\n');
  assert.match(texto, /regra retirada da config \(L2-controller-not-repository: 0\) e regra nova com 1 entradas/);
  assert.match(texto, /só ganha a dispensa até 0/);
  // Renomear a regra zerada sem entrada nova continua passando.
  assert.equal(renomeada(base).ok, true);
});

test('retira uma regra sem relação e cria outra com mais entradas do que a retirada tinha: reprova (efeito declarado)', () => {
  const r = decidir({
    configBase: config('U2-lib-not-ui', 'U10-view-via-hook'),
    configAtual: config('U2-lib-not-ui', 'U20-regra-nova'),
    baselineBase: lista(u2('lib/a.ts'), u10('pages/a.tsx')),
    baselineAtual: lista(u2('lib/a.ts'), aresta('U20-regra-nova', 'pages/x.tsx'), aresta('U20-regra-nova', 'pages/y.tsx')),
  });
  assert.equal(r.ok, false);
  assert.match(r.linhas.join('\n'), /U10-view-via-hook: 1\) e regra nova com 2 entradas/);
});

test('base ilegível falha, não pula', () => {
  const cfg = config('U10-view-via-hook');
  const atual = lista(u10('pages/a.tsx'));
  assert.equal(decidir({ configBase: null, configAtual: cfg, baselineBase: null, baselineAtual: atual }).ok, false);
  assert.equal(decidir({ configBase: cfg, configAtual: cfg, baselineBase: null, baselineAtual: atual }).ok, false);
  assert.equal(decidir({ configBase: cfg, configAtual: cfg, baselineBase: 'não é json', baselineAtual: atual }).ok, false);
  assert.equal(decidir({ configBase: 'sem regra nenhuma', configAtual: cfg, baselineBase: lista(), baselineAtual: atual }).ok, false);
  assert.equal(decidir({ configBase: cfg, configAtual: 'sem regra nenhuma', baselineBase: lista(), baselineAtual: atual }).ok, false);
  assert.equal(decidir({ configBase: cfg, configAtual: null, baselineBase: lista(), baselineAtual: atual }).ok, false);
});

test('baseline do checkout ilegível falha', () => {
  const cfg = config('U10-view-via-hook');
  const r = decidir({ configBase: cfg, configAtual: cfg, baselineBase: lista(), baselineAtual: '[' });
  assert.equal(r.ok, false);
  assert.match(r.linhas.join('\n'), /baseline do checkout ilegível/);
});

test('configs e baselines reais: o parser acha as regras e toda regra do baseline está definida', () => {
  for (const alvo of ALVOS) {
    const regras = regrasDaConfig(fs.readFileSync(path.join(RAIZ_REPO, alvo.config), 'utf8'));
    assert.ok(regras.size >= 10, `${alvo.nome}: só ${regras.size} regras lidas`);
    const mapa = entradasPorRegra(fs.readFileSync(path.join(RAIZ_REPO, alvo.baseline), 'utf8'));
    for (const regra of mapa.keys()) assert.ok(regras.has(regra), `${alvo.nome}: ${regra} está no baseline e não na config`);
  }
});

// CLI num repositório de mentira: a base é um commit, o "PR" é o arquivo no disco.
function repo({ configs, bases }) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'baseline-so-encolhe-'));
  const git = (...args) => execFileSync('git', args, { cwd: raiz, stdio: 'pipe' });
  git('init', '-q');
  git('config', 'user.email', 'teste@example.invalid');
  git('config', 'user.name', 'teste');
  git('config', 'commit.gpgsign', 'false');
  for (const alvo of ALVOS) {
    fs.mkdirSync(path.join(raiz, alvo.nome));
    fs.writeFileSync(path.join(raiz, alvo.config), configs[alvo.nome]);
    fs.writeFileSync(path.join(raiz, alvo.baseline), lista(...bases[alvo.nome]));
  }
  git('add', '.');
  git('commit', '-q', '-m', 'base');
  const alvoDe = (nome) => ALVOS.find((a) => a.nome === nome);
  return {
    raiz,
    grava: (nome, ...entradas) => fs.writeFileSync(path.join(raiz, alvoDe(nome).baseline), lista(...entradas)),
    roda: (args = ['--base', 'HEAD'], cwd = raiz) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd, encoding: 'utf8' }),
    apaga: () => fs.rmSync(raiz, { recursive: true, force: true }),
  };
}

const CONFIGS = { 'my-app': config('U10-view-via-hook', 'U2-lib-not-ui'), server: config('M1-cross-feature-via-public', 'M1a-no-foreign-repository') };

test('CLI: server crescendo → exit 1 nomeando a aresta; igual e menor → exit 0; vale de dentro de uma subpasta', () => {
  const r = repo({
    configs: CONFIGS,
    bases: { 'my-app': [u10('pages/a.tsx'), u2('lib/a.ts')], server: [m1('src/a.ts'), m1('src/b.ts'), m1a('src/c.ts')] },
  });
  try {
    assert.equal(r.roda().status, 0);
    r.grava('server', m1('src/a.ts'), m1('src/b.ts'), m1a('src/c.ts'), m1a('src/plantada.ts'));
    const cresceu = r.roda();
    assert.equal(cresceu.status, 1, cresceu.stdout + cresceu.stderr);
    assert.match(cresceu.stderr, /server: .*baseline da M1a-no-foreign-repository cresceu: 1 na base → 2 aqui/);
    assert.match(cresceu.stderr, /\+ src\/plantada\.ts/);
    assert.match(cresceu.stdout, /my-app: ok/);
    assert.equal(r.roda(['--base', 'HEAD'], path.join(r.raiz, 'server')).status, 1);

    // uma encolhe e outra cresce, total igual: falha
    r.grava('server', m1('src/a.ts'), m1a('src/c.ts'), m1a('src/plantada.ts'));
    assert.equal(r.roda().status, 1);

    r.grava('server', m1('src/a.ts'), m1('src/b.ts'), m1a('src/c.ts'));
    assert.equal(r.roda().status, 0);
    r.grava('server', m1('src/a.ts'));
    assert.equal(r.roda().status, 0);
  } finally {
    r.apaga();
  }
});

test('CLI: my-app crescendo → exit 1; --escopo isola um projeto', () => {
  const r = repo({
    configs: CONFIGS,
    bases: { 'my-app': [u10('pages/a.tsx')], server: [m1('src/a.ts')] },
  });
  try {
    r.grava('my-app', u10('pages/a.tsx'), u10('pages/c.tsx'));
    const todos = r.roda();
    assert.equal(todos.status, 1);
    assert.match(todos.stderr, /my-app: .*baseline da U10-view-via-hook cresceu: 1 na base → 2 aqui/);
    assert.equal(r.roda(['--base', 'HEAD', '--escopo', 'server']).status, 0);
    assert.equal(r.roda(['--base', 'HEAD', '--escopo', 'my-app']).status, 1);
    assert.equal(r.roda(['--base', 'HEAD', '--escopo', 'outro']).status, 2);
  } finally {
    r.apaga();
  }
});

test('CLI: base sem a regra → exit 0 com a dispensa impressa', () => {
  const r = repo({ configs: { ...CONFIGS, 'my-app': config('U2-lib-not-ui') }, bases: { 'my-app': [], server: [] } });
  try {
    fs.writeFileSync(path.join(r.raiz, ALVOS[0].config), config('U2-lib-not-ui', 'U10-view-via-hook'));
    r.grava('my-app', u10('pages/a.tsx'));
    const saida = r.roda();
    assert.equal(saida.status, 0, saida.stderr);
    assert.match(saida.stdout, /dispensa: a base ainda não define a regra U10-view-via-hook/);
  } finally {
    r.apaga();
  }
});

test('CLI: ref de base que não existe → exit 1; sem --base → exit 2', () => {
  const r = repo({ configs: CONFIGS, bases: { 'my-app': [u10('pages/a.tsx')], server: [m1('src/a.ts')] } });
  try {
    const semBase = r.roda(['--base', 'ref-que-nao-existe']);
    assert.equal(semBase.status, 1);
    assert.match(semBase.stderr, /não consegui ler a config na base/);
    assert.equal(r.roda([]).status, 2);
  } finally {
    r.apaga();
  }
});
