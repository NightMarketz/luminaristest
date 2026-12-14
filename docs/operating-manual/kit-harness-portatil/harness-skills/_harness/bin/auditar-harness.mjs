#!/usr/bin/env node
// Audita o harness INSTALADO num projeto contra o harness.config.json. É o gate de governança (camada L15):
// cada checagem é binária e diz o arquivo. Uso: node auditar-harness.mjs [--raiz <dir>] [--json]
// Saída: 0 = tudo OK · 1 = ao menos uma FALHA · 2 = config ausente/ilegível.
// Inclui a checagem que o BRIEF "cerca de execução" do Luminaris mostrou ser necessária: doc que cita script que não existe.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { validar } from './validar-config.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const ORDEM = { N0: 0, N1: 1, N2: 2, N3: 3 };

export function auditar(raiz) {
  const r = [];
  const ok = (id, detalhe) => r.push({ id, ok: true, detalhe });
  const falha = (id, detalhe) => r.push({ id, ok: false, detalhe });
  const existe = (rel) => fs.existsSync(path.join(raiz, rel));
  const le = (rel) => { try { return fs.readFileSync(path.join(raiz, rel), 'utf8'); } catch { return ''; } };

  let cfg;
  try { cfg = JSON.parse(le('harness.config.json')); } catch { return null; }
  const schema = JSON.parse(fs.readFileSync(path.join(AQUI, '..', 'schema', 'harness.config.schema.json'), 'utf8'));
  const erros = validar(cfg, schema);
  erros.length ? falha('A01 config válida', erros.slice(0, 5).join(' | ')) : ok('A01 config válida', 'harness.config.json');
  const nivel = ORDEM[cfg.fluxo?.nivel] ?? 0;

  // A02 — arquivo sempre-ativo dentro do teto
  if (!existe('CLAUDE.md')) falha('A02 CLAUDE.md ≤ teto', 'CLAUDE.md ausente');
  else {
    const n = le('CLAUDE.md').split('\n').length; const teto = cfg.convencoes?.limite_raiz_linhas ?? 120;
    n <= teto ? ok('A02 CLAUDE.md ≤ teto', `${n}/${teto} linhas`) : falha('A02 CLAUDE.md ≤ teto', `${n} linhas > ${teto}`);
  }

  // A03 — cerca de permissões: o agente não edita o próprio freio
  const st = le('.claude/settings.json');
  try {
    const s = JSON.parse(st);
    const deny = s.permissions?.deny ?? [];
    deny.some((d) => /settings\.json/.test(d)) ? ok('A03 deny cobre settings.json', `${deny.length} regras deny`) : falha('A03 deny cobre settings.json', 'nenhuma regra deny menciona settings.json');
    s.permissions?.defaultMode ? ok('A03b defaultMode definido', s.permissions.defaultMode) : falha('A03b defaultMode definido', 'ausente');
    if (s.permissions?.defaultMode === 'bypassPermissions') falha('A03c sem bypassPermissions', 'defaultMode = bypassPermissions desliga a cerca');
    if (nivel >= 1) { const sem = ['.claude/agents', 'harness.config.json', '.github/workflows'].filter((p) => !deny.some((d) => d.includes(p))); sem.length ? falha('A03d deny cobre o freio (N1+)', 'sem deny para: ' + sem.join(', ')) : ok('A03d deny cobre o freio (N1+)', 'agents, config e workflows protegidos'); }
  } catch { falha('A03 deny cobre settings.json', '.claude/settings.json ausente ou inválido'); }

  // A04 — agentes: modelo por papel (N1+)
  if (nivel >= 1) {
    const dir = path.join(raiz, '.claude', 'agents');
    const agentes = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.md')) : [];
    for (const papel of ['planejador', 'implementador', 'revisor-independente', 'classificador']) {
      const f = `${papel}.md`;
      if (!agentes.includes(f)) { falha(`A04 agente ${papel}`, 'arquivo ausente'); continue; }
      const fm = le(`.claude/agents/${f}`).match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '';
      /^model:\s*\S+/m.test(fm) ? ok(`A04 agente ${papel}`, 'tem model:') : falha(`A04 agente ${papel}`, 'sem model: no frontmatter');
      if (papel === 'revisor-independente' && !/^tools:\s*\S+/m.test(fm)) falha('A04b revisor com tools mínimas', 'sem tools: (revisor deve ser só leitura + Bash)');
    }
  }

  // A05 — gates instalados conforme o nível
  const exigidos = { 1: ['scripts/dor-gate.mjs', 'scripts/lacunas.mjs', 'docs/operating-manual/DOR-TEMPLATE.md'], 2: ['scripts/classe-risco.mjs', 'scripts/heavy-slot.cjs'] };
  for (const [n, arqs] of Object.entries(exigidos)) if (nivel >= Number(n)) for (const a of arqs) existe(a) ? ok(`A05 gate ${a}`, `nível ${cfg.fluxo.nivel}`) : falha(`A05 gate ${a}`, `exigido pelo nível ${cfg.fluxo.nivel}`);

  // A06 — corte do DoR é um commit real
  if (nivel >= 1) {
    const corte = cfg.qualidade?.dor_corte;
    if (!corte) falha('A06 dor_corte', 'qualidade.dor_corte não definido: o dor-gate sairá com 2');
    else {
      try { execFileSync('git', ['cat-file', '-e', `${corte}^{commit}`], { cwd: raiz, stdio: 'ignore' }); ok('A06 dor_corte', corte.slice(0, 12)); } catch { falha('A06 dor_corte', `commit ${corte.slice(0, 12)} não existe neste repositório`); }
    }
  }

  // A07 — doc que cita script que não existe (lição da "cerca de execução")
  const docs = ['CLAUDE.md', ...(existe('docs/operating-manual') ? fs.readdirSync(path.join(raiz, 'docs/operating-manual')).filter((f) => f.endsWith('.md')).map((f) => `docs/operating-manual/${f}`) : [])];
  const fantasmas = new Set();
  for (const d of docs) for (const m of le(d).matchAll(/\bscripts\/([A-Za-z0-9_.-]+\.(?:mjs|cjs|js|sh|py))\b/g)) if (!existe(`scripts/${m[1]}`)) fantasmas.add(`${d} → scripts/${m[1]}`);
  fantasmas.size ? falha('A07 doc não cita script inexistente', [...fantasmas].slice(0, 6).join(' | ')) : ok('A07 doc não cita script inexistente', `${docs.length} docs varridos`);

  // A08 — mapa regra → enforcement (N1+)
  if (nivel >= 1) existe('docs/operating-manual/MAPA-REGRA-ENFORCEMENT.md') ? ok('A08 mapa regra→enforcement', 'presente') : falha('A08 mapa regra→enforcement', 'docs/operating-manual/MAPA-REGRA-ENFORCEMENT.md ausente (toda regra precisa de enforcement e gap declarado)');

  // A09 — CI contém os checks que a proteção de branch exige
  const cis = cfg.ci_cd?.branch_protection?.checks_obrigatorios ?? [];
  const wf = existe('.github/workflows') ? fs.readdirSync(path.join(raiz, '.github/workflows')).map((f) => le(`.github/workflows/${f}`)).join('\n') : le('.gitlab-ci.yml');
  if (cis.length && wf) { const sem = cis.filter((c) => !wf.includes(c)); sem.length ? falha('A09 checks obrigatórios existem no CI', `ausentes: ${sem.join(', ')}`) : ok('A09 checks obrigatórios existem no CI', cis.join(', ')); }

  return { nivel: cfg.fluxo?.nivel, resultados: r };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2);
  const i = a.indexOf('--raiz');
  const raiz = path.resolve(i >= 0 ? a[i + 1] : process.cwd());
  const out = auditar(raiz);
  if (!out) { console.error('harness.config.json ausente ou ilegível'); process.exit(2); }
  if (a.includes('--json')) console.log(JSON.stringify(out, null, 2));
  else { console.log(`nível ${out.nivel}`); for (const x of out.resultados) console.log(`${x.ok ? 'OK   ' : 'FALHA'} ${x.id} — ${x.detalhe}`); }
  process.exit(out.resultados.some((x) => !x.ok) ? 1 : 0);
}
