// node --test scripts/lacunas-achado.test.mjs — tipo do achado (D-2026-11-27-MATRIZ-DE-ACHADOS), somado à matriz de 25/11.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { adicionar, atrasada, conferirTrecho, dividir, donoDoAchado, ladoDoDono, maisRestritivo, paradas, prioridade, reescrever, rotearLeituras, INDECIDIVEL, tipar, validarAchado } from './lacunas.mjs';

const nova = () => mkdtempSync(join(tmpdir(), 'lacunas-achado-'));
const eixos = { dominio: 'contabil', gravidade: 'G2', exposicao: 'E1', deteccao: 'ruidoso', certeza: 'verificado' };
const bug = { local: 'server/src/x.ts:10', classe: 'defeito', ...eixos, oQue: 'soma ignora sinal', evidencia: 'li x.ts:10', raiz: '' };

function repo() {
  const raiz = nova();
  mkdirSync(join(raiz, 'docs'), { recursive: true });
  writeFileSync(join(raiz, 'docs', 'brief.md'), 'Item 3: o saldo\nsoma o sinal da conta.\n');
  return raiz;
}

test('R1: trecho literal conferido; espaço colapsa, o resto não normaliza', () => {
  const raiz = repo();
  assert.equal(conferirTrecho('docs/brief.md:1', 'o saldo soma o sinal', raiz), true, 'quebra de linha vira espaço');
  assert.equal(conferirTrecho('docs/brief.md', 'o saldo soma o SINAL', raiz), false);
  assert.equal(conferirTrecho('docs/nao-existe.md', 'x', raiz), false, 'fonte inexistente reprova');
  assert.equal(conferirTrecho('https://planalto.gov.br/x', 'x', raiz), 'externo');
});

test('tabela 2: defeito, ausência e sem prova exigem fonte e trecho', () => {
  for (const tipo of ['defeito', 'ausencia', 'sem-prova']) {
    assert.throws(() => validarAchado({ tipo, prova: 'apontado' }), /exige --fonte e --trecho/);
  }
  assert.throws(() => validarAchado({ tipo: 'referencia-aberta', assunto: 'C1' }), /exige --pergunta/);
  assert.throws(() => validarAchado({ tipo: 'referencia-aberta', pergunta: 'A ou B?' }), /exige --assunto/);
  assert.doesNotThrow(() => validarAchado({ tipo: 'proposta', busca: 'decisoes/ adr/ brief' }));
});

test('R3: risco segurança não pode ser proposta', () => {
  assert.throws(() => validarAchado({ tipo: 'proposta', risco: 'seguranca', busca: 'decisoes/ adr/ brief' }), /R3/);
});

test('R4: na dúvida vence o mais restritivo', () => {
  assert.equal(maisRestritivo('proposta,defeito'), 'defeito');
  assert.equal(maisRestritivo(['sem-prova', 'referencia-aberta', 'ausencia']), 'referencia-aberta');
});

test('RF-02 + RF-05: defeito apontado, bloqueado pelo conserto, segue do implementador', () => {
  const a = validarAchado({ tipo: 'defeito', prova: 'apontado', fonte: 'docs/brief.md', trecho: 'o saldo',
    bloqueio: 'decisao:dono', dependeDe: 'L-20261128-0001-abcd' });
  assert.equal(a.dono, 'implementador', 'o conserto em aberto não leva o defeito à referência aberta');
  assert.equal(a.bloqueio, 'decisao:dono');
  assert.deepEqual(a.dependeDe, ['L-20261128-0001-abcd']);
});

test('RF-01: as linhas da base (rascunho) passam na R1 como trecho', () => {
  const raiz = join(import.meta.dirname, '..');
  const base = 'docs/operating-manual/BASE-DE-COMPORTAMENTO.md';
  assert.equal(conferirTrecho(base, 'Toda tela funciona a 375 px de largura e pode ser usada só pelo teclado.', raiz), true);
  assert.equal(conferirTrecho(base, 'Teste de CI é determinístico', raiz), true);
  assert.equal(conferirTrecho(base, 'Webhook e callback de terceiro só produzem efeito depois de conferir a assinatura', raiz), true, 'baseline de segurança (RF-15)');
});

test('RF-08: C4 reversível não é referência aberta; proposta irreversível passa pela revisão; decisor nomeado vence', () => {
  assert.throws(() => validarAchado({ tipo: 'referencia-aberta', assunto: 'C4', reversibilidade: 'D2', pergunta: 'A ou B?', busca: 'decisoes/ adr/ brief' }), /escolha/);
  assert.match(validarAchado({ tipo: 'referencia-aberta', assunto: 'C4', reversibilidade: 'D3', pergunta: 'A ou B?', busca: 'decisoes/ adr/ brief' }).dono, /^dono/);
  assert.match(donoDoAchado({ tipo: 'proposta', reversibilidade: 'D4' }), /^revisão adversária, depois PO/);
  assert.equal(donoDoAchado({ tipo: 'proposta', reversibilidade: 'D2' }), 'PO (dono)');
  const ra = { tipo: 'referencia-aberta', assunto: 'C3', pergunta: 'qual alíquota?', busca: 'decisoes/ adr/ brief' };
  assert.match(validarAchado({ ...ra, decisor: 'contador', decisorFonte: 'docs/brief.md', decisorTrecho: 'o contador valida a alíquota' }).dono, /^contador/);
  assert.throws(() => validarAchado({ ...ra, decisor: 'contador' }), /--decisor-trecho/, 'sem trecho o dono sai da tabela 3');
  assert.throws(() => validarAchado({ ...ra, decisor: 'contador', fonte: 'docs/brief.md', decisorTrecho: 'o saldo soma o sinal' }), /não nomeia/);
  assert.throws(() => validarAchado({ tipo: 'defeito', prova: 'apontado', fonte: 'x.md', trecho: 'y', decisor: 'contador', decisorTrecho: 'contador' }), /só vale na referência aberta/);
});

test('decisor: tipar confere o trecho pela R1 e recusa o que não está na fonte', () => {
  const raiz = repo(), dir = nova();
  writeFileSync(join(raiz, 'docs', 'fork.md'), 'F-1: quem decide é o contador do escritório.\n');
  const l = adicionar(bug, dir); const ra = { tipo: 'referencia-aberta', assunto: 'C3', pergunta: 'A ou B?', busca: 'decisoes/ adr/ brief', motivo: 'teste' };
  assert.throws(() => tipar(l.id, { ...ra, decisor: 'contador', decisorFonte: 'docs/fork.md', decisorTrecho: 'o contador manda' }, dir, new Date(), raiz), /R1/);
  const ok = tipar(l.id, { ...ra, decisor: 'contador', decisorFonte: 'docs/fork.md', decisorTrecho: 'quem decide é o contador' }, dir, new Date(), raiz);
  assert.equal(ok.achado.decisorRef.conferido, true);
  assert.match(ok.achado.dono, /^contador/);
});

test('regra 0: dividir cria as partes com o relógio do original e descarta o original apontando para elas', () => {
  const dir = nova(); const l = adicionar(bug, dir);
  assert.throws(() => dividir(l.id, [{ sufixo: 'a', oQue: 'x' }], { motivo: 'm' }, dir), /duas partes/);
  const [a, b] = dividir(l.id, [{ sufixo: 'a', oQue: 'soma os estabelecimentos' }, { sufixo: 'b', oQue: 'histórico pré-adoção' }], { motivo: 'dono 28/11' }, dir);
  assert.equal(a.id, `${l.id}.a`); assert.equal(b.pai, l.id); assert.equal(a.oQue, 'soma os estabelecimentos');
  assert.equal(a.criada, l.criada, 'dividir não reinicia o prazo'); assert.equal(a.gravidade, l.gravidade);
  const orig = JSON.parse(readFileSync(join(dir, `${l.id}.json`), 'utf8'));
  assert.equal(orig.estado, 'descartada'); assert.match(orig.destino, new RegExp(`${l.id}\\.a, ${l.id}\\.b`));
  assert.throws(() => dividir(l.id, [{ sufixo: 'a', oQue: 'x' }, { sufixo: 'b', oQue: 'y' }], { motivo: 'm' }, dir), /final/);
});

test('RISCO é enum: grafia com acento é recusada, não gravada como valor novo', () => {
  assert.throws(() => validarAchado({ tipo: 'proposta', risco: 'segurança', busca: 'decisoes/ adr/ brief' }), /--risco inválido/);
  assert.equal(validarAchado({ tipo: 'defeito', prova: 'apontado', risco: 'seguranca', fonte: 'x.md', trecho: 'y' }).risco, 'seguranca');
});

test('tabela 3: dono derivado do tipo e do assunto, nunca escolhido', () => {
  assert.equal(donoDoAchado({ tipo: 'defeito' }), 'implementador');
  assert.equal(donoDoAchado({ tipo: 'sem-prova' }), 'agente de teste');
  assert.match(donoDoAchado({ tipo: 'referencia-aberta', assunto: 'C1' }), /^dono/);
  assert.match(donoDoAchado({ tipo: 'referencia-aberta', assunto: 'C5' }), /tela/);
  assert.match(donoDoAchado({ tipo: 'referencia-aberta', assunto: 'C4', reversibilidade: 'D2' }), /^agente/);
  assert.match(donoDoAchado({ tipo: 'referencia-aberta', assunto: 'C4', reversibilidade: 'D5' }), /revisão adversária/);
  assert.match(donoDoAchado({ tipo: 'referencia-aberta', assunto: 'C4', reversibilidade: 'D3' }), /^dono .*recomendação/, 'D3 = uma pergunta com recomendação');
  assert.match(donoDoAchado({ tipo: 'referencia-aberta', assunto: 'C4' }), /^dono/, 'sem reversibilidade não vira decisão do agente');
  assert.match(donoDoAchado({ tipo: 'referencia-aberta', assunto: 'C3' }), /norma/);
});

test('regra 0: não atômico exige a divisão escrita', () => {
  assert.throws(() => validarAchado({ tipo: 'proposta', atomica: 'nao', busca: 'decisoes/ adr/ brief' }), /--dividir/);
  assert.equal(validarAchado({ tipo: 'proposta', atomica: 'nao', dividir: 'a | b', busca: 'decisoes/ adr/ brief' }).atomica, false);
});

test('tipar não mexe em classe, eixos, historico nem classificacoes (relógios intactos)', () => {
  const dir = nova(); const raiz = repo();
  const agora = new Date('2026-11-20T12:00:00Z');
  const l = adicionar(bug, dir, agora);
  const antes = JSON.parse(readFileSync(join(dir, `${l.id}.json`), 'utf8'));
  const depois = tipar(l.id, { tipo: 'defeito', prova: 'apontado', fonte: 'docs/brief.md', trecho: 'soma o sinal da conta',
    motivo: 'P3 não' }, dir, new Date('2026-11-27T12:00:00Z'), raiz);
  assert.equal(depois.achado.referencia.conferido, true);
  assert.equal(depois.achado.dono, 'implementador');
  const { achado, tipagens, ...resto } = depois;
  assert.deepEqual(resto, antes, 'só as chaves novas mudam');
  assert.equal(tipagens.length, 1);
  assert.equal(prioridade(depois), prioridade(antes));
  const t = new Date('2026-11-28T12:00:00Z');
  assert.equal(atrasada(depois, t), atrasada(antes, t), 'prazo conta da classificação, não da tipagem');
  assert.equal(paradas(dir, { agora: t }).length, 1, 'parada conta do historico');
});

test('tipar com trecho ausente grava conferido false (R1 reprovado), sem recusar', () => {
  const dir = nova(); const raiz = repo();
  const l = adicionar(bug, dir);
  const d = tipar(l.id, { tipo: 'ausencia', prova: 'apontado', fonte: 'docs/brief.md', trecho: 'texto inventado', motivo: 'x' }, dir, new Date(), raiz);
  assert.equal(d.achado.referencia.conferido, false);
});

test('R1 com ref: lê a referência da branch com git show', () => {
  const raiz = repo();
  const g = (...a) => spawnSync('git', ['-C', raiz, ...a], { encoding: 'utf8' });
  g('init', '-q'); g('-c', 'user.email=t@t', '-c', 'user.name=t', 'add', '.');
  g('-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'x'); g('branch', 'outra');
  writeFileSync(join(raiz, 'docs', 'brief.md'), 'mudou na checkout\n');
  assert.equal(conferirTrecho('docs/brief.md', 'soma o sinal da conta', raiz, 'outra'), true);
  assert.equal(conferirTrecho('docs/brief.md', 'soma o sinal da conta', raiz), false);
  assert.equal(conferirTrecho('docs/brief.md', 'x', raiz, 'nao-existe'), false);
});

// ── Onda 2 (§1b, dono 28/11, questionário sobre os quatro grupos da medição 2) ──────────────────────────────────
test('RF-09: entrega:<nó|PR> é bloqueio válido e não muda tipo nem dono', () => {
  const a = validarAchado({ tipo: 'defeito', prova: 'apontado', fonte: 'x.md', trecho: 'y', bloqueio: 'entrega:#1450' });
  assert.equal(a.bloqueio, 'entrega:#1450'); assert.equal(a.dono, 'implementador');
  assert.equal(validarAchado({ tipo: 'ausencia', prova: 'apontado', fonte: 'x.md', trecho: 'y', bloqueio: 'entrega:F3' }).dono, 'implementador');
  assert.throws(() => validarAchado({ tipo: 'defeito', prova: 'apontado', fonte: 'x.md', trecho: 'y', bloqueio: 'entrega:' }), /--bloqueio inválido/);
  assert.throws(() => validarAchado({ tipo: 'defeito', prova: 'apontado', fonte: 'x.md', trecho: 'y', bloqueio: 'espera:F3' }), /entrega:<nó\|PR>/);
});

test('RF-09: sem prova com insumo externo vai ao runbook, não ao agente de teste', () => {
  const base = { tipo: 'sem-prova', prova: 'apontado', fonte: 'x.md', trecho: 'y' };
  assert.match(validarAchado({ ...base, bloqueio: 'insumo:PVA' }).dono, /^runbook/);
  assert.equal(validarAchado({ ...base, bloqueio: 'entrega:F5' }).dono, 'agente de teste', 'violação que nasce com a fatia (RF-06 adiantado)');
  assert.equal(validarAchado(base).dono, 'agente de teste');
});

test('R2 + RF-12 adiantado: suspeita vai à investigação antes de qualquer dono', () => {
  for (const tipo of ['defeito', 'ausencia', 'sem-prova']) {
    assert.match(validarAchado({ tipo, prova: 'suspeita', fonte: 'x.md', trecho: 'y' }).dono, /^investigação/);
  }
  // Onda 2d: proposta e referência aberta não levam prova; a suspeita não as desvia da tabela 3 nem do PO.
  assert.throws(() => validarAchado({ tipo: 'proposta', prova: 'suspeita', busca: 'decisoes/' }), /não leva --prova/);
  assert.throws(() => validarAchado({ tipo: 'referencia-aberta', prova: 'suspeita', assunto: 'C1', pergunta: 'A ou B?', busca: 'decisoes/' }), /não leva --prova/);
  assert.equal(donoDoAchado({ tipo: 'proposta', prova: 'suspeita' }), 'PO (dono)', 'achado gravado antes da v14 com prova segue o PO');
  assert.match(donoDoAchado({ tipo: 'referencia-aberta', prova: 'suspeita', assunto: 'C1' }), /^dono/);
  assert.equal(donoDoAchado({ tipo: 'verificado', prova: 'suspeita' }), '—');
});

test('busca antes do não na P1: sem trecho, escolha, proposta e aberta dizem onde procuraram', () => {
  for (const c of [{ tipo: 'escolha' }, { tipo: 'proposta' }, { tipo: 'referencia-aberta', assunto: 'C1', pergunta: 'A ou B?' }]) {
    assert.throws(() => validarAchado(c), /--busca/, c.tipo);
    assert.throws(() => validarAchado({ ...c, busca: '  ' }), /--busca/, `${c.tipo}: busca vazia`);
    assert.equal(validarAchado({ ...c, busca: '4521 em decisoes/ e adr/' }).busca, '4521 em decisoes/ e adr/');
  }
  assert.equal(validarAchado({ tipo: 'proposta', fonte: 'x.md', trecho: 'y' }).busca, undefined, 'com trecho a P1 foi sim');
  assert.doesNotThrow(() => validarAchado({ tipo: 'referencia-aberta', assunto: 'C1', fonte: 'x.md', trecho: 'a contra b' }));
});

test('RF-11 (alternativa do dono): fonte fora do repositório só sustenta prova suspeita', () => {
  const dir = nova(), raiz = repo(); const l = adicionar(bug, dir);
  const c = { tipo: 'defeito', fonte: 'https://www.planalto.gov.br/lc123.htm', trecho: 'art. 18', motivo: 'x' };
  assert.throws(() => tipar(l.id, { ...c, prova: 'apontado' }, dir, new Date(), raiz), /fontes-oficiais/);
  const s = tipar(l.id, { ...c, prova: 'suspeita' }, dir, new Date(), raiz);
  assert.equal(s.achado.referencia.conferido, 'externo'); assert.match(s.achado.dono, /^investigação/);
  mkdirSync(join(raiz, 'docs', 'accounting', 'fontes-oficiais'), { recursive: true });
  writeFileSync(join(raiz, 'docs', 'accounting', 'fontes-oficiais', 'LC-123.txt'), 'Art. 18. O valor devido mensalmente\n');
  manifesto(raiz, ['| `LC-123.txt` | LC 123/2006 | `lc-123-2006` | 2026-10-07 |']);
  const ok = tipar(l.id, { ...c, fonte: 'docs/accounting/fontes-oficiais/LC-123.txt', trecho: 'O valor devido mensalmente', prova: 'apontado' }, dir, new Date(), raiz);
  assert.equal(ok.achado.referencia.conferido, true); assert.equal(ok.achado.dono, 'implementador');
  assert.equal(ok.achado.referencia.nivel, 'norma', 'fonte em fontes-oficiais/ é norma sem precisar declarar');
});

function manifesto(raiz, linhas) {
  const pasta = join(raiz, 'docs', 'accounting', 'fontes-oficiais');
  mkdirSync(pasta, { recursive: true });
  writeFileSync(join(pasta, 'MANIFEST.md'), ['# Fontes oficiais', '', '## Texto versionado nesta pasta', '',
    '| arquivo | o que é | fonte | data |', '|---|---|---|---|', ...linhas, '', '## URLs de origem', '', '| `fora.txt` | x | y | 2026-01-01 |', ''].join('\n'));
}

test('onda 2b: norma só sustenta prova lida salva em fontes-oficiais/ e listada no MANIFEST', () => {
  const dir = nova(), raiz = repo(); const l = adicionar(bug, dir);
  const pasta = join(raiz, 'docs', 'accounting', 'fontes-oficiais');
  mkdirSync(pasta, { recursive: true });
  for (const n of ['LISTADA.txt', 'SEM-DATA.txt', 'fora.txt', 'SOLTA.txt']) writeFileSync(join(pasta, n), 'Art. 1º O imposto incide\n');
  manifesto(raiz, ['| `LISTADA.txt` | lei | `lei-x` | 2026-10-07 |', '| `SEM-DATA.txt` | lei | `lei-y` | ontem |']);
  mkdirSync(join(raiz, 'pesquisas-legais', 'dossie'), { recursive: true });
  writeFileSync(join(raiz, 'pesquisas-legais', 'dossie', 'D01.md'), 'Art. 1º O imposto incide\n');
  writeFileSync(join(raiz, 'docs', 'BRIEF.md'), 'Pela lei: Art. 1º O imposto incide\n');
  const c = (fonte, extra = {}) => ({ tipo: 'defeito', prova: 'apontado', assunto: 'C3', fonte, trecho: 'O imposto incide', motivo: 'x', ...extra });
  const F = 'docs/accounting/fontes-oficiais/';
  assert.equal(tipar(l.id, c(F + 'LISTADA.txt'), dir, new Date(), raiz).achado.dono, 'implementador');
  for (const n of ['SEM-DATA.txt', 'fora.txt', 'SOLTA.txt']) {
    assert.throws(() => tipar(l.id, c(F + n), dir, new Date(), raiz), /MANIFEST/, `${n}: sem linha válida na tabela`);
  }
  assert.throws(() => tipar(l.id, c('pesquisas-legais/dossie/D01.md'), dir, new Date(), raiz), /MANIFEST/, 'dossiê é norma por construção');
  assert.throws(() => tipar(l.id, c('pesquisas-legais/dossie/D01.md', { nivel: 'nota' }), dir, new Date(), raiz), /--nivel norma/);
  assert.throws(() => tipar(l.id, c('docs/BRIEF.md', { nivel: 'norma' }), dir, new Date(), raiz), /MANIFEST/, 'norma citada por BRIEF');
  const s = tipar(l.id, c('docs/BRIEF.md', { nivel: 'norma', prova: 'suspeita' }), dir, new Date(), raiz);
  assert.match(s.achado.dono, /^investigação/);
  assert.throws(() => tipar(l.id, { tipo: 'verificado', assunto: 'C3', fonte: 'docs/BRIEF.md', trecho: 'O imposto incide', nivel: 'norma', motivo: 'x' }, dir, new Date(), raiz), /verificado contra norma/);
  assert.equal(tipar(l.id, c('docs/BRIEF.md', { nivel: 'brief' }), dir, new Date(), raiz).achado.referencia.nivel, 'brief', 'o BRIEF como decisão (não como cópia da lei) segue valendo');
});

test('onda 2c: BLOQUEIO com até dois valores de tipos diferentes; insumo em qualquer posição vai ao runbook', () => {
  const base = { tipo: 'sem-prova', prova: 'apontado', fonte: 'x.md', trecho: 'y' };
  assert.equal(validarAchado({ ...base, bloqueio: 'entrega:#1443,decisao:dono' }).bloqueio, 'entrega:#1443,decisao:dono');
  assert.match(validarAchado({ ...base, bloqueio: 'entrega:F3, insumo:contrato, sandbox do MP' }).dono, /^runbook/, 'vírgula dentro do insumo não parte');
  assert.equal(validarAchado({ ...base, bloqueio: 'entrega:F3' }).dono, 'agente de teste');
  for (const b of ['entrega:F3,entrega:F4', 'entrega:F3,decisao:dono,achado:L-1', 'entrega:F3,', 'nenhum,entrega:F3']) {
    assert.throws(() => validarAchado({ ...base, bloqueio: b }), /--bloqueio inválido/, b);
  }
});

test('onda 2c: --ref-codigo separa o ref do código do ref do trecho; a R1 lê o trecho só pelo --ref', () => {
  const dir = nova(), raiz = repo(); const l = adicionar(bug, dir);
  const t = tipar(l.id, { tipo: 'verificado', fonte: 'docs/brief.md', trecho: 'o saldo soma o sinal', refCodigo: 'origin/pr-1410', bloqueio: 'entrega:#1410', motivo: 'x' }, dir, new Date(), raiz);
  assert.equal(t.achado.referencia.conferido, true, 'trecho da checkout conferido sem o ref do código');
  assert.equal(t.achado.refCodigo, 'origin/pr-1410'); assert.equal(t.achado.dono, '—');
  assert.throws(() => validarAchado({ tipo: 'defeito', prova: 'apontado', fonte: 'x.md', trecho: 'y', refCodigo: ' ' }), /--ref-codigo/);
});

test('onda 2b: C3 com trecho declara --nivel; nível inválido ou sem trecho é recusado', () => {
  const base = { tipo: 'defeito', prova: 'apontado', fonte: 'x.md', trecho: 'y' };
  assert.throws(() => validarAchado({ ...base, assunto: 'C3' }), /--nivel/);
  assert.equal(validarAchado({ ...base, assunto: 'C3', nivel: 'adr' }).referencia.nivel, 'adr');
  assert.doesNotThrow(() => validarAchado({ ...base, assunto: 'C1' }), 'fora do C3 o nível é opcional');
  assert.throws(() => validarAchado({ ...base, nivel: 'lei' }), /--nivel inválido/);
  assert.throws(() => validarAchado({ tipo: 'proposta', busca: 'decisoes/', nivel: 'norma' }), /exige --fonte e --trecho/);
});

test('RF-10 parcial adiantado: reescrever guarda o texto antigo e o que saiu, sem transição nem prazo novo', () => {
  const dir = nova(); const agora = new Date('2026-11-20T12:00:00Z');
  const l = adicionar(bug, dir, agora);
  const t = new Date('2026-11-28T12:00:00Z');
  const antesParadas = paradas(dir, { agora: t }).length;
  assert.throws(() => reescrever(l.id, { oQue: 'sobra' }, dir), /--resolvido/);
  assert.throws(() => reescrever(l.id, { resolvido: 'PR #1' }, dir), /--o-que/);
  const r = reescrever(l.id, { oQue: 'falta o roteiro do VENDA-PACOTE', resolvido: 'IMOBILIZADO reescrito na main (abc123)' }, dir, t);
  assert.equal(r.oQue, 'falta o roteiro do VENDA-PACOTE'); assert.equal(r.id, l.id); assert.equal(r.criada, l.criada);
  const h = r.historico.at(-1);
  assert.equal(h.semTransicao, true); assert.equal(h.reescrita.antes, 'soma ignora sinal'); assert.match(h.reescrita.resolvido, /IMOBILIZADO/);
  assert.equal(paradas(dir, { agora: t }).length, antesParadas, 'o relógio da parada não reinicia');
  assert.equal(atrasada(r, t), atrasada(l, t));
  assert.equal(antesParadas, 1, 'a lacuna de 20/11 está parada antes e depois');
});

test('onda 2d: prova só nos tipos que leem código; norma não salva não é trecho de referência aberta, proposta nem escolha', () => {
  for (const c of [{ tipo: 'proposta', busca: 'decisoes/' }, { tipo: 'escolha', busca: 'decisoes/' }, { tipo: 'referencia-aberta', assunto: 'C1', pergunta: 'A ou B?', busca: 'decisoes/' }]) {
    for (const prova of ['apontado', 'reproduzido', 'suspeita']) assert.throws(() => validarAchado({ ...c, prova }), /não leva --prova/, `${c.tipo}/${prova}`);
    const a = validarAchado({ ...c, prova: '' });
    assert.equal(a.prova, undefined, `${c.tipo}: campo vazio do lote conta como ausente`);
  }
  for (const tipo of ['defeito', 'ausencia', 'sem-prova']) assert.throws(() => validarAchado({ tipo, fonte: 'x.md', trecho: 'y' }), /--prova/, tipo);
  assert.equal(validarAchado({ tipo: 'verificado', fonte: 'x.md', trecho: 'y' }).prova, undefined, 'verificado segue com prova opcional');
  const dir = nova(), raiz = repo(); const l = adicionar(bug, dir);
  writeFileSync(join(raiz, 'docs', 'BRIEF.md'), 'Pela lei: Art. 1º O imposto incide\n');
  manifesto(raiz, []);
  const ra = { tipo: 'referencia-aberta', assunto: 'C3', fonte: 'docs/BRIEF.md', trecho: 'O imposto incide', nivel: 'norma', motivo: 'x' };
  assert.throws(() => tipar(l.id, ra, dir, new Date(), raiz), /não é trecho de referencia-aberta.*--pergunta/);
  assert.throws(() => tipar(l.id, { tipo: 'proposta', fonte: 'https://www.planalto.gov.br/l6404.htm', trecho: 'art. 187', motivo: 'x' }, dir, new Date(), raiz), /tipe sem trecho/);
  const sem = tipar(l.id, { tipo: 'referencia-aberta', assunto: 'C3', pergunta: 'a lei manda a linha?', busca: 'decisoes/ adr/', motivo: 'x' }, dir, new Date(), raiz);
  assert.match(sem.achado.dono, /^agente \(parecer/, 'sem trecho, o dono sai da tabela 3');
  assert.equal(tipar(l.id, { ...ra, nivel: 'brief' }, dir, new Date(), raiz).achado.dono.startsWith('agente (parecer'), true, 'o BRIEF como decisão segue valendo');
});

test('onda 2e: todo dono tem lado; três discordando vão ao lado da maioria', () => {
  const casos = [
    [{ tipo: 'defeito', prova: 'suspeita' }, 'agente'], [{ tipo: 'defeito', prova: 'apontado' }, 'agente'],
    [{ tipo: 'sem-prova', prova: 'apontado', bloqueio: 'insumo:PVA' }, 'agente'], [{ tipo: 'sem-prova', prova: 'apontado', bloqueio: 'nenhum' }, 'agente'],
    [{ tipo: 'proposta', reversibilidade: 'D4' }, 'dono'], [{ tipo: 'proposta' }, 'dono'], [{ tipo: 'escolha' }, 'agente'],
    [{ tipo: 'verificado' }, 'agente'], [{ tipo: 'triagem' }, 'dono'],
    [{ tipo: 'referencia-aberta', decisor: 'contador' }, 'dono'], [{ tipo: 'referencia-aberta', assunto: 'C3' }, 'agente'],
    [{ tipo: 'referencia-aberta', assunto: 'C5' }, 'dono'], [{ tipo: 'referencia-aberta', assunto: 'C4', reversibilidade: 'D1' }, 'agente'],
    [{ tipo: 'referencia-aberta', assunto: 'C4', reversibilidade: 'D5' }, 'agente'], [{ tipo: 'referencia-aberta', assunto: 'C4' }, 'dono'],
    [{ tipo: 'referencia-aberta', assunto: 'C1' }, 'dono'], [{ tipo: 'proposta', reversibilidade: 'D5', planejador: { no: 'EFD-REINF' } }, 'agente'],
  ];
  for (const [a, lado] of casos) assert.equal(ladoDoDono(donoDoAchado(a)), lado, JSON.stringify(a));
  assert.equal(ladoDoDono('recusado'), 'agente');
  assert.throws(() => ladoDoDono('alguém novo'), /sem lado conhecido/, 'retorno novo sem lado é erro, não palpite');
  const imp = 'implementador', teste = 'agente de teste', po = 'PO (dono)', tela = 'dono (pergunta com a tela)';
  assert.deepEqual(rotearLeituras([po, po]), { dono: po, via: 'dupla' });
  assert.equal(rotearLeituras([po, imp]).dono, null, 'sem C, o desempate fica pendente');
  assert.deepEqual(rotearLeituras([po, imp, imp]), { dono: imp, via: 'desempate' });
  assert.match(rotearLeituras([po, imp, teste]).dono, /^investigação .*maioria no lado agente/, '2 do lado agente → investigação');
  assert.match(rotearLeituras([imp, teste, 'recusado']).dono, /^investigação/, '3 do lado agente → investigação');
  assert.match(rotearLeituras([po, tela, imp]).dono, /^dono .*maioria no lado dono/, 'ao dono só com 2 do lado dono');
  assert.equal(ladoDoDono(rotearLeituras([po, imp, teste]).dono), 'agente');
  assert.equal(ladoDoDono(rotearLeituras([po, tela, imp]).dono), 'dono');
});

test('onda 2e: bug visível é defeito sem linha da base, com --visivel e --busca; a prova segue', () => {
  assert.throws(() => validarAchado({ tipo: 'defeito', prova: 'apontado' }), /--visivel e --busca/);
  assert.throws(() => validarAchado({ tipo: 'defeito', prova: 'apontado', visivel: 'campo marca não encontrado' }), /exige --busca/);
  assert.throws(() => validarAchado({ tipo: 'defeito', visivel: 'x', busca: 'decisoes/' }), /--prova/, 'a prova segue exigida');
  for (const tipo of ['ausencia', 'sem-prova', 'proposta']) {
    assert.throws(() => validarAchado({ tipo, ...(tipo === 'proposta' ? {} : { prova: 'apontado' }), visivel: 'x', busca: 'decisoes/' }), /só vale em defeito/, tipo);
  }
  assert.throws(() => validarAchado({ tipo: 'defeito', prova: 'apontado', visivel: true, busca: 'b' }), /o que o usuário vê/);
  const a = validarAchado({ tipo: 'defeito', prova: 'apontado', visivel: 'o campo limpa o valor enquanto o catálogo carrega', busca: 'BC-10 BC-11 decisoes/' });
  assert.equal(a.dono, 'implementador'); assert.equal(a.referencia, undefined); assert.match(a.busca, /BC-10/);
  const dir = nova(), raiz = repo(); const l = adicionar(bug, dir);
  const t = tipar(l.id, { tipo: 'defeito', prova: 'apontado', visivel: 'botão excluir leva a 409', busca: 'BC-10', motivo: 'x' }, dir, new Date(), raiz);
  assert.equal(t.achado.visivel, 'botão excluir leva a 409');
  const com = validarAchado({ tipo: 'defeito', prova: 'apontado', fonte: 'docs/brief.md', trecho: 'o saldo' });
  assert.equal(com.busca, undefined, 'com trecho, nada muda');
});

test('onda 2e: decisão mandada a um nó vai ao planejador do nó, com a decisão-base conferida', () => {
  const base = { tipo: 'proposta', busca: 'decisoes/ adr/', noPlanejador: 'EFD-REINF', noPlanejadorFonte: 'docs/brief.md', noPlanejadorTrecho: 'o saldo soma o sinal' };
  assert.match(validarAchado(base).dono, /^planejador do nó EFD-REINF/);
  assert.match(validarAchado({ ...base, reversibilidade: 'D5' }).dono, /^planejador do nó/, 'vence o RF-08 da proposta D4/D5');
  assert.match(validarAchado({ ...base, tipo: 'referencia-aberta', assunto: 'C3', pergunta: 'canal muda valor fiscal?' }).dono, /^planejador do nó/);
  assert.throws(() => validarAchado({ ...base, noPlanejadorTrecho: undefined }), /--no-planejador-trecho/);
  assert.throws(() => validarAchado({ ...base, noPlanejador: true }), /exige o nó/);
  assert.throws(() => validarAchado({ ...base, tipo: 'escolha' }), /só vale em proposta ou referência aberta/);
  assert.throws(() => validarAchado({ ...base, tipo: 'referencia-aberta', assunto: 'C1', pergunta: 'p', decisor: 'contador', decisorTrecho: 'o contador', decisorFonte: 'x.md' }), /não se somam/);
  const dir = nova(), raiz = repo(); const l = adicionar(bug, dir);
  const ok = tipar(l.id, { ...base, motivo: 'x' }, dir, new Date(), raiz);
  assert.equal(ok.achado.planejador.conferido, true); assert.equal(ladoDoDono(ok.achado.dono), 'agente');
  assert.throws(() => tipar(l.id, { ...base, noPlanejadorTrecho: 'texto que não está lá', motivo: 'x' }, dir, new Date(), raiz), /não conferido/);
});

test('onda 2e: leitura sem dono (tipo inválido) é indecidível, lado dono (§1d); C ausente fica pendente', () => {
  assert.equal(donoDoAchado({ tipo: 'outro' }), null);
  assert.equal(ladoDoDono(null), 'dono'); assert.equal(ladoDoDono(INDECIDIVEL), 'dono');
  assert.deepEqual(rotearLeituras([null, null]), { dono: INDECIDIVEL, via: 'dupla' }, 'dois nulos não viram dono null');
  assert.deepEqual(rotearLeituras([null, 'implementador', null]), { dono: INDECIDIVEL, via: 'desempate' });
  assert.match(rotearLeituras([null, 'implementador', 'agente de teste']).dono, /^investigação/, 'um nulo e dois agentes: maioria agente');
  assert.match(rotearLeituras([null, 'PO (dono)', 'implementador']).dono, /^dono .*maioria no lado dono/);
  assert.equal(rotearLeituras(['PO (dono)', 'implementador', undefined]).dono, null, 'C ainda não leu');
});
