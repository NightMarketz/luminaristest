#!/usr/bin/env node
// Detecta stack, comandos, CI e docs existentes de um projeto. SÓ LÊ arquivos (e roda `git log`/`git branch`);
// nunca executa scripts do projeto. Cada achado leva `grau`: verificado (arquivo/linha lido) ou inferido.
// Uso: node detectar-stack.mjs [--raiz <dir>] [--profundidade 3]
// Saída: JSON em stdout. `perguntar` lista o que NÃO deu para detectar (a orquestradora pergunta só isso).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const IGNORA = new Set(['node_modules', '.git', '.venv', 'venv', 'dist', 'build', 'target', '.next', '__pycache__', '.idea', '.gradle', 'vendor', 'worktrees', '.turbo', 'coverage']);
const MANIFESTOS = new Set(['package.json', 'pyproject.toml', 'requirements.txt', 'go.mod', 'Cargo.toml', 'pom.xml', 'build.gradle', 'build.gradle.kts', 'composer.json', 'Gemfile', 'Dockerfile', 'Makefile', 'tsconfig.json', 'schema.prisma', 'alembic.ini', 'pnpm-workspace.yaml', 'turbo.json', 'nx.json', 'lerna.json']);

const ev = (nome, arquivo, grau = 'verificado') => ({ nome, arquivo, grau });

function varre(raiz, prof) {
  const achados = [];
  const anda = (dir, n) => {
    let itens;
    try { itens = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const it of itens) {
      const cheio = path.join(dir, it.name);
      const rel = path.relative(raiz, cheio).split(path.sep).join('/');
      if (it.isDirectory()) { if (!IGNORA.has(it.name) && n < prof) anda(cheio, n + 1); continue; }
      if (MANIFESTOS.has(it.name) || it.name.endsWith('.csproj') || it.name.endsWith('.sln') || /^docker-compose.*\.ya?ml$/.test(it.name) || it.name.endsWith('.tf')) achados.push(rel);
    }
  };
  anda(raiz, 0);
  return achados;
}

const le = (raiz, rel) => { try { return fs.readFileSync(path.join(raiz, rel), 'utf8'); } catch { return ''; } };
const existe = (raiz, rel) => fs.existsSync(path.join(raiz, rel));
const git = (raiz, ...a) => { try { return execFileSync('git', a, { cwd: raiz, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; } };

const TABELAS = {
  node: {
    frameworks: { next: 'Next.js', react: 'React', vue: 'Vue', '@angular/core': 'Angular', svelte: 'Svelte', express: 'Express', fastify: 'Fastify', '@nestjs/core': 'NestJS', koa: 'Koa', hono: 'Hono', nuxt: 'Nuxt', 'react-native': 'React Native', electron: 'Electron' },
    orm: { prisma: 'Prisma', '@prisma/client': 'Prisma', typeorm: 'TypeORM', 'drizzle-orm': 'Drizzle', sequelize: 'Sequelize', mongoose: 'Mongoose', knex: 'Knex' },
    teste: { jest: 'Jest', vitest: 'Vitest', mocha: 'Mocha', '@playwright/test': 'Playwright', cypress: 'Cypress' },
    lint: { eslint: 'ESLint', prettier: 'Prettier', '@biomejs/biome': 'Biome' },
    tipos: { typescript: 'TypeScript' },
    arq: { 'dependency-cruiser': 'dependency-cruiser', madge: 'madge', 'eslint-plugin-boundaries': 'eslint-plugin-boundaries' },
    seguranca: { semgrep: 'Semgrep', snyk: 'Snyk', 'eslint-plugin-security': 'eslint-plugin-security' },
  },
  textos: [
    // [arquivo, palavra, categoria, rótulo]
    ['pyproject.toml|requirements.txt', 'django', 'frameworks', 'Django'], ['pyproject.toml|requirements.txt', 'fastapi', 'frameworks', 'FastAPI'],
    ['pyproject.toml|requirements.txt', 'flask', 'frameworks', 'Flask'], ['pyproject.toml|requirements.txt', 'sqlalchemy', 'orm', 'SQLAlchemy'],
    ['pyproject.toml|requirements.txt', 'alembic', 'orm', 'Alembic'], ['pyproject.toml|requirements.txt', 'pytest', 'testes', 'pytest'],
    ['pyproject.toml|requirements.txt', 'ruff', 'lint', 'Ruff'], ['pyproject.toml|requirements.txt', 'mypy', 'tipos', 'mypy'],
    ['pyproject.toml|requirements.txt', 'pyright', 'tipos', 'Pyright'], ['pyproject.toml|requirements.txt', 'import-linter', 'arquitetura', 'import-linter'],
    ['pyproject.toml|requirements.txt', 'bandit', 'seguranca', 'Bandit'],
    ['go.mod', 'gin-gonic', 'frameworks', 'Gin'], ['go.mod', 'labstack/echo', 'frameworks', 'Echo'], ['go.mod', 'gofiber', 'frameworks', 'Fiber'], ['go.mod', 'go-chi', 'frameworks', 'chi'], ['go.mod', 'gorm.io', 'orm', 'GORM'],
    ['Cargo.toml', 'axum', 'frameworks', 'Axum'], ['Cargo.toml', 'actix-web', 'frameworks', 'Actix'], ['Cargo.toml', 'rocket', 'frameworks', 'Rocket'], ['Cargo.toml', 'sqlx', 'orm', 'sqlx'], ['Cargo.toml', 'diesel', 'orm', 'Diesel'],
    ['pom.xml|build.gradle|build.gradle.kts', 'spring-boot', 'frameworks', 'Spring Boot'], ['pom.xml|build.gradle|build.gradle.kts', 'quarkus', 'frameworks', 'Quarkus'],
    ['pom.xml|build.gradle|build.gradle.kts', 'junit', 'testes', 'JUnit'], ['pom.xml|build.gradle|build.gradle.kts', 'archunit', 'arquitetura', 'ArchUnit'], ['pom.xml|build.gradle|build.gradle.kts', 'hibernate', 'orm', 'Hibernate'],
    ['composer.json', 'laravel/framework', 'frameworks', 'Laravel'], ['composer.json', 'symfony', 'frameworks', 'Symfony'], ['composer.json', 'phpunit', 'testes', 'PHPUnit'], ['composer.json', 'phpstan', 'tipos', 'PHPStan'], ['composer.json', 'deptrac', 'arquitetura', 'Deptrac'],
    ['Gemfile', 'rails', 'frameworks', 'Rails'], ['Gemfile', 'rspec', 'testes', 'RSpec'], ['Gemfile', 'rubocop', 'lint', 'RuboCop'],
  ],
};

export function detectar(raiz, prof = 3) {
  const R = {
    raiz, git: {}, linguagens: [], gerenciadores: [], frameworks: [], orm: [], testes: [], lint: [], tipos: [], arquitetura: [], seguranca: [],
    monorepo: { detectado: false, evidencias: [] }, comandos: {}, ci: { provider: null, arquivos: [] }, infra: [], docs_existentes: {}, perguntar: [], manifestos: [],
  };
  const manifestos = varre(raiz, prof);
  R.manifestos = manifestos;
  const tem = (base) => manifestos.filter((m) => m === base || m.endsWith(`/${base}`));
  const add = (cat, nome, arquivo, grau) => { if (!R[cat].some((x) => x.nome === nome)) R[cat].push(ev(nome, arquivo, grau)); };

  // Node / TypeScript
  for (const pj of tem('package.json')) {
    let j; try { j = JSON.parse(le(raiz, pj)); } catch { continue; }
    add('linguagens', 'JavaScript/Node', pj);
    const deps = { ...j.dependencies, ...j.devDependencies };
    for (const [cat, tab] of [['frameworks', TABELAS.node.frameworks], ['orm', TABELAS.node.orm], ['testes', TABELAS.node.teste], ['lint', TABELAS.node.lint], ['tipos', TABELAS.node.tipos], ['arquitetura', TABELAS.node.arq], ['seguranca', TABELAS.node.seguranca]]) {
      for (const [dep, rotulo] of Object.entries(tab)) if (dep in deps) add(cat, rotulo, pj);
    }
    if ('typescript' in deps) add('linguagens', 'TypeScript', pj);
    if (j.packageManager) add('gerenciadores', String(j.packageManager).split('@')[0], pj);
    if (j.workspaces) { R.monorepo.detectado = true; R.monorepo.evidencias.push(`${pj}: workspaces`); }
    const util = Object.entries(j.scripts ?? {}).filter(([k]) => /^(test|lint|format|build|typecheck|type-check|tsc|check|check:arch|test:.*|ci|dev|start)$/.test(k));
    if (util.length) R.comandos[pj] = Object.fromEntries(util);
  }
  for (const [lock, pm] of [['package-lock.json', 'npm'], ['pnpm-lock.yaml', 'pnpm'], ['yarn.lock', 'yarn'], ['bun.lockb', 'bun'], ['bun.lock', 'bun'], ['poetry.lock', 'poetry'], ['uv.lock', 'uv'], ['Pipfile.lock', 'pipenv'], ['Cargo.lock', 'cargo'], ['go.sum', 'go modules'], ['composer.lock', 'composer'], ['Gemfile.lock', 'bundler']]) {
    if (existe(raiz, lock)) add('gerenciadores', pm, lock);
  }
  for (const [arq, rotulo] of [['pnpm-workspace.yaml', 'pnpm workspaces'], ['turbo.json', 'Turborepo'], ['nx.json', 'Nx'], ['lerna.json', 'Lerna']]) {
    if (tem(arq).length) { R.monorepo.detectado = true; R.monorepo.evidencias.push(rotulo); }
  }
  if (tem('tsconfig.json').length) add('linguagens', 'TypeScript', tem('tsconfig.json')[0]);
  if (tem('schema.prisma').length) add('orm', 'Prisma', tem('schema.prisma')[0]);

  // Outras linguagens
  for (const [base, lang] of [['pyproject.toml', 'Python'], ['requirements.txt', 'Python'], ['go.mod', 'Go'], ['Cargo.toml', 'Rust'], ['pom.xml', 'Java'], ['build.gradle', 'Java/Kotlin'], ['build.gradle.kts', 'Java/Kotlin'], ['composer.json', 'PHP'], ['Gemfile', 'Ruby']]) {
    if (tem(base).length) add('linguagens', lang, tem(base)[0]);
  }
  if (manifestos.some((m) => m.endsWith('.csproj') || m.endsWith('.sln'))) {
    add('linguagens', 'C#/.NET', manifestos.find((m) => m.endsWith('.csproj') || m.endsWith('.sln')));
    const cs = manifestos.filter((m) => m.endsWith('.csproj')).map((m) => le(raiz, m)).join('\n');
    if (/Microsoft\.AspNetCore|Sdk="Microsoft\.NET\.Sdk\.Web"/.test(cs)) add('frameworks', 'ASP.NET', '*.csproj');
    if (/EntityFramework/.test(cs)) add('orm', 'Entity Framework', '*.csproj');
    if (/xunit/i.test(cs)) add('testes', 'xUnit', '*.csproj'); if (/NUnit/i.test(cs)) add('testes', 'NUnit', '*.csproj');
  }
  for (const [arqs, palavra, cat, rotulo] of TABELAS.textos) {
    for (const a of arqs.split('|')) for (const m of tem(a)) if (le(raiz, m).toLowerCase().includes(palavra)) add(cat, rotulo, m);
  }
  if (tem('pyproject.toml').length && /\[tool\.poetry\]/.test(le(raiz, tem('pyproject.toml')[0]))) add('gerenciadores', 'poetry', 'pyproject.toml');
  if (tem('Makefile').length) {
    const alvos = [...le(raiz, tem('Makefile')[0]).matchAll(/^([a-zA-Z][\w-]*):/gm)].map((m) => m[1]).filter((t) => /^(test|lint|build|check|format|typecheck)/.test(t));
    if (alvos.length) R.comandos[tem('Makefile')[0]] = Object.fromEntries(alvos.map((t) => [t, `make ${t}`]));
  }

  // CI/CD, infra, containers
  const gh = path.join(raiz, '.github', 'workflows');
  if (fs.existsSync(gh)) { R.ci.provider = 'github-actions'; R.ci.arquivos = fs.readdirSync(gh).filter((f) => /\.ya?ml$/.test(f)).map((f) => `.github/workflows/${f}`); }
  for (const [arq, prov] of [['.gitlab-ci.yml', 'gitlab-ci'], ['azure-pipelines.yml', 'azure-pipelines'], ['.circleci/config.yml', 'circleci'], ['Jenkinsfile', 'jenkins'], ['bitbucket-pipelines.yml', 'bitbucket-pipelines']]) {
    if (existe(raiz, arq)) { R.ci.provider ??= prov; R.ci.arquivos.push(arq); }
  }
  for (const m of manifestos) {
    if (m.endsWith('Dockerfile')) R.infra.push(ev('Docker', m));
    else if (/docker-compose/.test(m)) R.infra.push(ev('Docker Compose', m));
    else if (m.endsWith('.tf')) R.infra.push(ev('Terraform', m));
  }
  if (existe(raiz, '.github/dependabot.yml') || existe(raiz, 'renovate.json')) R.infra.push(ev('Atualização automática de dependências', '.github/dependabot.yml|renovate.json'));

  // Docs e convenções existentes
  const D = R.docs_existentes;
  for (const [chave, rel] of Object.entries({ claude_md: 'CLAUDE.md', agents_md: 'AGENTS.md', claude_dir: '.claude', settings: '.claude/settings.json', agents: '.claude/agents', skills: '.claude/skills', adr: 'docs/adr', plano: 'docs/plano', review_md: 'REVIEW.md', contributing: 'CONTRIBUTING.md', readme: 'README.md', editorconfig: '.editorconfig', pre_commit: '.pre-commit-config.yaml', husky: '.husky', codeowners: '.github/CODEOWNERS', pr_template: '.github/pull_request_template.md', harness_config: 'harness.config.json' })) D[chave] = existe(raiz, rel);
  D.commitlint = ['commitlint.config.js', 'commitlint.config.cjs', '.commitlintrc.json', '.commitlintrc.js'].some((f) => existe(raiz, f));
  if (D.claude_md) D.claude_md_linhas = le(raiz, 'CLAUDE.md').split('\n').length;

  // Git
  const dentro = git(raiz, 'rev-parse', '--is-inside-work-tree') === 'true';
  R.git.repositorio = dentro;
  if (dentro) {
    R.git.ramo_atual = git(raiz, 'branch', '--show-current');
    const head = git(raiz, 'symbolic-ref', '--short', 'refs/remotes/origin/HEAD').replace(/^origin\//, '');
    R.git.base_provavel = head || (git(raiz, 'rev-parse', '--verify', '-q', 'refs/heads/main') ? 'main' : git(raiz, 'rev-parse', '--verify', '-q', 'refs/heads/master') ? 'master' : '');
    R.git.base_grau = head ? 'verificado' : 'inferido';
    R.git.tem_remoto = git(raiz, 'remote') !== '';
    const assuntos = git(raiz, 'log', '-30', '--format=%s').split('\n').filter(Boolean);
    const conv = assuntos.filter((s) => /^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(\([^)]+\))?!?:\s/.test(s)).length;
    R.git.commits_amostra = assuntos.length;
    R.git.estilo_commit = assuntos.length >= 5 ? (conv / assuntos.length >= 0.6 ? 'conventional' : 'livre') : 'amostra pequena';
    R.git.contribuidores_90d = Number(git(raiz, 'shortlog', '-sn', '--since=90.days', 'HEAD').split('\n').filter(Boolean).length) || 0;
  }

  // O que NÃO deu para saber: a orquestradora pergunta só isso.
  const P = R.perguntar;
  if (!R.linguagens.length) P.push('linguagem_principal (projeto sem manifesto: greenfield?)');
  if (!R.gerenciadores.length && R.linguagens.length) P.push('gerenciador_de_pacotes');
  if (!R.testes.length) P.push('framework_de_teste');
  if (!Object.keys(R.comandos).length) P.push('comandos_de_typecheck_teste_lint_build');
  if (!R.ci.provider) P.push('provedor_de_ci (nenhum detectado)');
  if (!R.arquitetura.length) P.push('verificador_de_arquitetura (nenhuma ferramenta detectada)');
  if (!R.seguranca.length) P.push('ferramenta_de_sast_e_segredos');
  if (!R.git.base_provavel) P.push('branch_base');
  // Sempre perguntar (não é detectável): risco, oráculo, dono, irreversíveis, capacidade, fluxo desejado.
  P.push('risco_e_oraculo', 'dono_e_forks', 'capacidade_e_modelos', 'fluxo_de_merge_e_revisao');
  return R;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2);
  const o = (n, d) => { const i = a.indexOf(n); return i >= 0 ? a[i + 1] : d; };
  console.log(JSON.stringify(detectar(path.resolve(o('--raiz', process.cwd())), Number(o('--profundidade', 3))), null, 2));
}
