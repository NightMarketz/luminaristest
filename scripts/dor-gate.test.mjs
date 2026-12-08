// node --test scripts/dor-gate.test.mjs
// Casos G-1 a G-25 de docs/operating-manual/DOR-GATE-MECANICO-brief.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CORTE, TEMPLATE, avaliar, ehAlvo, placeholdersDoTemplate } from './dor-gate.mjs';

const SCRIPT = fileURLToPath(new URL('./dor-gate.mjs', import.meta.url));
const raizDe = (rel) => fileURLToPath(new URL(`../${rel}`, import.meta.url));
const TEXTO_TEMPLATE = fs.readFileSync(raizDe(TEMPLATE), 'utf8').replace(/\r\n/g, '\n');
const PLACEHOLDERS = placeholdersDoTemplate(TEXTO_TEMPLATE);

const GWT = [
  '1. **Dado** um pedido aberto, **quando** o usuário o fecha, **então** o status vira fechado — *Verificação:* `unit`',
  '2. **Dado** um pedido fechado, **quando** o usuário o reabre, **então** o status volta a aberto — *Verificação:* `unit`',
  '3. **Dado** um pedido de outro dono, **quando** o usuário o fecha, **então** recebe 403 — *Verificação:* `integration`',
];
const CHECKLIST = [
  '- [ ] A tela mostra o total do pedido — *Verificação:* `vitest`',
  '- [x] O campo vazio é recusado com mensagem — *Verificação:* `vitest`',
  '- [ ] O botão fica desabilitado durante o envio — *Verificação:* `vitest`',
];
// Linha sem marcador de lista: declara a camada e não conta como critério.
const SEM_NF = '**Não funcional:** não se aplica — só muda um rótulo';
const FORA = '- Relatórios antigos.';

function brief({ titulo = '## Critérios de aceite (DoR)', itens = GWT, nf = SEM_NF, fora = FORA } = {}) {
  const partes = ['# BRIEF — exemplo', '', titulo, ...itens, '', nf, ''];
  if (fora !== null) partes.push('## Fora de escopo', fora, '');
  return partes.join('\n');
}
const julgar = (texto) => avaliar(texto, PLACEHOLDERS);
const SEM_SECAO = '# BRIEF — exemplo\n\n## Contexto\nSem critérios.\n\n## Fora de escopo\n- Nada além disto.\n';

function passa(texto, criterios) {
  const r = julgar(texto);
  assert.deepEqual(r.motivos, []);
  assert.equal(r.ok, true);
  if (criterios !== undefined) assert.equal(r.criterios, criterios);
  return r;
}
function reprova(texto, motivo) {
  const r = julgar(texto);
  assert.equal(r.ok, false);
  if (motivo) assert.match(r.motivos.join('\n'), motivo);
  return r;
}

test('G-1: BRIEF sem a seção reprova (prova negativa)', () => {
  reprova(SEM_SECAO, /falta a seção `## Critérios de aceite \(DoR\)`/);
});

test('G-2: seção com 2 critérios reprova', () => {
  const r = reprova(brief({ itens: GWT.slice(0, 2) }), /2 critério\(s\) válido\(s\); o mínimo é 3/);
  assert.equal(r.criterios, 2);
});

test('G-3: 3 Dado / Quando / Então passam, nas quatro flexões de "Dado"', () => {
  passa(brief(), 3);
  const flexoes = ['Dada', 'Dados', 'Dadas'].map((d) => `- ${d} o caso, quando rodar, então passa`);
  passa(brief({ itens: flexoes }), 3);
});

test('G-4: 3 itens de checklist passam', () => {
  passa(brief({ itens: CHECKLIST }), 3);
});

test('G-5: mistura dos dois passa e o item não funcional conta', () => {
  passa(brief({ itens: [GWT[0], CHECKLIST[0]], nf: '- [ ] **Não funcional:** resposta ≤ 200 ms — *Verificação:* `unit`' }), 3);
});

test('G-6: 3 itens numerados sem Dado/quando/então reprovam', () => {
  const itens = ['1. A tela abre', '2. O total aparece', '3. Quando salvar, então avisa, dado que há rede'];
  assert.equal(reprova(brief({ itens }), /mínimo é 3/).criterios, 0);
});

test('G-7: 3 marcadores sem caixa reprovam', () => {
  const itens = ['- A tela abre', '- O total aparece', '* O botão desabilita'];
  assert.equal(reprova(brief({ itens }), /mínimo é 3/).criterios, 0);
});

test('G-8: bloco copiável do template real, sem preencher, reprova', () => {
  const bloco = TEXTO_TEMPLATE.match(/^```markdown\n([\s\S]*?)^```$/m)[1];
  const r = reprova(bloco);
  assert.equal(r.criterios, 0);
  assert.match(r.motivos.join('\n'), /Não funcional/);
  assert.match(r.motivos.join('\n'), /Fora de escopo/);
  // a lista vem do template: caixa de checklist não é placeholder
  assert.ok(PLACEHOLDERS.includes('[métrica]') && PLACEHOLDERS.includes('[motivo]'));
  assert.ok(!PLACEHOLDERS.includes('[ ]'));
  const semTexto = ['- [ ] ...', '- [ ] TBD — *Verificação:* `unit`', '- [ ] A definir.', '- [ ] TODO', '- [ ]'];
  assert.equal(reprova(brief({ itens: semTexto })).criterios, 0);
});

test('G-9: seção só dentro de bloco cercado ou comentário reprova', () => {
  reprova(`# BRIEF\n\n\`\`\`markdown\n${brief()}\n\`\`\`\n`, /falta a seção/);
  reprova(`# BRIEF\n\n<!--\n${brief()}\n-->\n`, /falta a seção/);
  // "<!--" citado em código não abre comentário e não engole o resto do arquivo
  passa(brief().replace('# BRIEF — exemplo', '# BRIEF — ignora `<!--` no texto'), 3);
});

test('G-10: critério quebrado em sublinhas conta', () => {
  const itens = [
    '1. **Dado** um pedido aberto,\n   **quando** o usuário o fecha,\n\n   **então** o status vira fechado',
    '- [ ]\n  A tela mostra o total',
    CHECKLIST[1],
  ];
  passa(brief({ itens }), 3);
});

test('G-11: título numerado, CRLF e acento decomposto passam', () => {
  const texto = brief({ titulo: '## 3. Critérios de aceite (DoR)' }).replace(/\n/g, '\r\n').normalize('NFD');
  passa(`﻿${texto}`, 3);
});

test('G-12: título ### ou com outro texto reprova', () => {
  reprova(brief({ titulo: '### Critérios de aceite (DoR)' }), /falta a seção/);
  reprova(brief({ titulo: '## Critérios de aceite' }), /falta a seção/);
  // a seção termina no próximo # ou ##
  reprova(brief({ itens: [GWT[0], '## Outra', GWT[1], GWT[2]] }), /mínimo é 3/);
});

test('G-13: não funcional sem número, com número, "não se aplica" com e sem motivo', () => {
  const com = (nf) => brief({ nf });
  reprova(com('- [ ] **Não funcional:** a tela é rápida — *Verificação:* caso 13'), /sem número/);
  reprova(com(''), /falta a linha `\*\*Não funcional:\*\*`/);
  passa(com('- [ ] **Não funcional:** resposta ≤ 200 ms — *Verificação:* `unit`'), 4);
  passa(com('**Não funcional:** não se aplica — só muda um rótulo'), 3);
  reprova(com('**Não funcional:** não se aplica'), /sem motivo/);
  reprova(com('**Não funcional:** não se aplica — TBD'), /sem motivo/);
  reprova(com('**Não funcional:** não se aplica — [motivo]'), /placeholder/);
  // com duas linhas, as duas precisam valer
  reprova(com('- [ ] **Não funcional:** resposta ≤ 200 ms\n- [ ] **Não funcional:** é seguro'), /sem número/);
});

test('G-14: sem "## Fora de escopo" ou com a seção vazia reprova', () => {
  reprova(brief({ fora: null }), /falta a seção `## Fora de escopo`/);
  reprova(brief({ fora: '' }), /sem item/);
  reprova(brief({ fora: 'Nada em especial.' }), /sem item/);
  reprova(brief({ fora: '- TBD' }), /sem item/);
});

test('G-15: dispensa com tipo e motivo passa; tipo fora da lista ou sem motivo reprova', () => {
  const com = (linha) => `# BRIEF\n\n${linha}\n`;
  for (const tipo of ['correcao', 'refatoracao', 'documental', 'bump']) {
    const r = passa(com(`DoR: dispensado — ${tipo} — o teste-guarda já está vermelho`));
    assert.deepEqual(r.dispensa, { tipo, motivo: 'o teste-guarda já está vermelho' });
  }
  for (const linha of ['DoR: dispensado — urgente — o cliente pediu', 'DoR: dispensado — bump', 'DoR: dispensado — bump — <motivo>']) {
    assert.equal(reprova(com(linha), /DoR: dispensado/).dispensa, null);
  }
  // linha malformada reprova mesmo com a seção completa
  reprova(`${brief()}\nDoR: dispensado — urgente — o cliente pediu\n`, /DoR: dispensado/);
});

test('G-16: quais nomes são alvo', () => {
  const casos = [
    ['docs/a/X-brief.md', true],
    ['docs/BRIEF-X.md', true],
    ['docs/a/X-brief-2026-01-01.md', true],
    ['docs/a/X-spec.md', true],
    ['docs/accounting/BRIEFS-WAVE1.md', true],
    ['docs/a/debrief.md', false],
    ['docs/plano/decisoes/D-2026-01-01-BRIEF-X.md', false],
    ['server/X-brief.md', false],
    ['docs/a/X-brief.txt', false],
    [TEMPLATE, false],
  ];
  for (const [caminho, alvo] of casos) assert.equal(ehAlvo(caminho), alvo, caminho);
});

// Repositório temporário com o template real e um BRIEF antigo sem seção, ambos no commit de corte.
function repo(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dor-gate-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
  git('init', '-q');
  git('config', 'user.email', 'teste@example.com');
  git('config', 'user.name', 'teste');
  git('config', 'core.autocrlf', 'false');
  git('config', 'commit.gpgsign', 'false');
  git('config', 'core.hooksPath', '.sem-hooks');
  const escrever = (rel, texto) => {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), texto);
  };
  const commit = () => {
    git('add', '-A');
    git('commit', '-q', '--allow-empty', '-m', 'x');
    return git('rev-parse', 'HEAD');
  };
  escrever(TEMPLATE, TEXTO_TEMPLATE);
  escrever(VELHO, SEM_SECAO);
  const corte = commit();
  const rodar = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd: dir, encoding: 'utf8' });
  const julgarPr = (base) => rodar('--base', base, '--corte', corte);
  return { dir, git, escrever, commit, corte, rodar, julgarPr };
}
const VELHO = 'docs/a/VELHO-brief.md';
const NOVO = 'docs/a/NOVO-brief.md';

test('G-17: PR cria BRIEF ruim → saída 1 com o caminho (prova negativa)', (t) => {
  const r = repo(t);
  r.escrever(NOVO, SEM_SECAO);
  r.commit();
  const saida = r.julgarPr(r.corte);
  assert.equal(saida.status, 1, saida.stderr);
  assert.match(saida.stdout, /^::error file=docs\/a\/NOVO-brief\.md::falta a seção/m);
});

test('G-18: o mesmo, depois de preencher a seção → saída 0 com a contagem', (t) => {
  const r = repo(t);
  r.escrever(NOVO, SEM_SECAO);
  r.commit();
  r.escrever(NOVO, brief());
  r.commit();
  const saida = r.julgarPr(r.corte);
  assert.equal(saida.status, 0, saida.stdout + saida.stderr);
  assert.match(saida.stdout, /docs\/a\/NOVO-brief\.md.*3 critério/);
  // --arquivo julga sem olhar alcance
  assert.equal(r.rodar('--arquivo', NOVO).status, 0);
  assert.equal(r.rodar('--arquivo', VELHO).status, 1);
});

test('G-19: BRIEF que existia no corte é editado → saída 0', (t) => {
  const r = repo(t);
  r.escrever(VELHO, `${SEM_SECAO}\nEmenda.\n`);
  r.commit();
  assert.equal(r.julgarPr(r.corte).status, 0);
});

test('G-20: BRIEF que existia no corte é renomeado → saída 0', (t) => {
  const r = repo(t);
  fs.mkdirSync(path.join(r.dir, 'docs/b'), { recursive: true });
  r.git('mv', VELHO, 'docs/b/VELHO-renomeado-brief.md');
  r.commit();
  const saida = r.julgarPr(r.corte);
  assert.equal(saida.status, 0, saida.stdout);
});

test('G-21: BRIEF ruim já na base, não tocado pelo PR → saída 0', (t) => {
  const r = repo(t);
  r.escrever(NOVO, SEM_SECAO);
  const base = r.commit();
  r.escrever('docs/a/outra-nota.md', 'x\n');
  r.commit();
  assert.equal(r.julgarPr(base).status, 0);
});

test('G-22: PR remove a seção de um BRIEF novo → saída 1', (t) => {
  const r = repo(t);
  r.escrever(NOVO, brief());
  const base = r.commit();
  r.escrever(NOVO, SEM_SECAO);
  r.commit();
  assert.equal(r.julgarPr(base).status, 1);
});

test('G-23: sem argumento, ref, corte, arquivo ou template ilegível → saída 2', (t) => {
  const r = repo(t);
  r.commit();
  const inexistente = '0'.repeat(40);
  assert.equal(r.rodar().status, 2);
  assert.equal(r.rodar('--base').status, 2);
  assert.equal(r.rodar('--base', 'nao-existe', '--corte', r.corte).status, 2);
  assert.equal(r.rodar('--base', r.corte, '--corte', inexistente).status, 2);
  assert.equal(r.rodar('--arquivo', 'docs/a/nao-existe-brief.md').status, 2);
  r.git('rm', '-q', TEMPLATE);
  r.commit();
  assert.equal(r.julgarPr(r.corte).status, 2);
});

test('G-24: PR sem nenhum alvo → saída 0', (t) => {
  const r = repo(t);
  r.escrever('src/a.js', 'export {};\n');
  r.escrever('docs/a/nota.md', 'x\n');
  r.commit();
  const saida = r.julgarPr(r.corte);
  assert.equal(saida.status, 0);
  assert.match(saida.stdout, /nada a julgar/);
});

test('G-25: ci.yml real roda o gate no check obrigatório, sem --corte', () => {
  const ci = fs.readFileSync(raizDe('.github/workflows/ci.yml'), 'utf8').replace(/\r\n/g, '\n');
  const inicio = ci.indexOf('\n  governance-presence:\n');
  assert.ok(inicio >= 0, 'job governance-presence ausente');
  const resto = ci.slice(inicio + 1);
  const fim = resto.slice(1).search(/^ {2}[A-Za-z0-9_-]+:$/m);
  const job = fim < 0 ? resto : resto.slice(0, fim + 1);
  assert.match(job, /name: Governance – OPS-001 layer present/);
  assert.match(job, /fetch-depth: 2/);
  assert.match(job, /- name: DoR em BRIEF novo\n +if: github\.event_name == 'pull_request' \|\| github\.event_name == 'merge_group'/);
  assert.match(job, /node scripts\/dor-gate\.mjs --base "\$\{BASE\}"/);
  assert.doesNotMatch(job, /--corte\b/);
  // o ramo merge_group não roda no CI do PR: a leitura da base tem de ser a mesma do job `changes`
  const baseRef = ci.match(/^ +(BASE_REF=\$\(node -p .+)$/m)[1];
  assert.ok(job.includes(baseRef), `esperado no passo: ${baseRef}`);
  assert.match(CORTE, /^[0-9a-f]{40}$/);
});
