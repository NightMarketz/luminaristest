// node --test scripts/lacunas-achado.test.mjs — tipo do achado (D-2026-11-27-MATRIZ-DE-ACHADOS), somado à matriz de 25/11.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { adicionar, atrasada, conferirTrecho, dividir, donoDoAchado, maisRestritivo, paradas, prioridade, tipar, validarAchado } from './lacunas.mjs';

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
  assert.throws(() => validarAchado({ tipo: 'referencia-aberta', prova: 'apontado', assunto: 'C1' }), /exige --pergunta/);
  assert.throws(() => validarAchado({ tipo: 'referencia-aberta', prova: 'apontado', pergunta: 'A ou B?' }), /exige --assunto/);
  assert.doesNotThrow(() => validarAchado({ tipo: 'proposta', prova: 'apontado' }));
});

test('R3: risco segurança não pode ser proposta', () => {
  assert.throws(() => validarAchado({ tipo: 'proposta', prova: 'apontado', risco: 'seguranca' }), /R3/);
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
  assert.throws(() => validarAchado({ tipo: 'referencia-aberta', prova: 'apontado', assunto: 'C4', reversibilidade: 'D2', pergunta: 'A ou B?' }), /escolha/);
  assert.match(validarAchado({ tipo: 'referencia-aberta', prova: 'apontado', assunto: 'C4', reversibilidade: 'D3', pergunta: 'A ou B?' }).dono, /^dono/);
  assert.match(donoDoAchado({ tipo: 'proposta', reversibilidade: 'D4' }), /^revisão adversária, depois PO/);
  assert.equal(donoDoAchado({ tipo: 'proposta', reversibilidade: 'D2' }), 'PO (dono)');
  const ra = { tipo: 'referencia-aberta', prova: 'apontado', assunto: 'C3', pergunta: 'qual alíquota?' };
  assert.match(validarAchado({ ...ra, decisor: 'contador', decisorFonte: 'docs/brief.md', decisorTrecho: 'o contador valida a alíquota' }).dono, /^contador/);
  assert.throws(() => validarAchado({ ...ra, decisor: 'contador' }), /--decisor-trecho/, 'sem trecho o dono sai da tabela 3');
  assert.throws(() => validarAchado({ ...ra, decisor: 'contador', fonte: 'docs/brief.md', decisorTrecho: 'o saldo soma o sinal' }), /não nomeia/);
  assert.throws(() => validarAchado({ tipo: 'defeito', prova: 'apontado', fonte: 'x.md', trecho: 'y', decisor: 'contador', decisorTrecho: 'contador' }), /só vale na referência aberta/);
});

test('decisor: tipar confere o trecho pela R1 e recusa o que não está na fonte', () => {
  const raiz = repo(), dir = nova();
  writeFileSync(join(raiz, 'docs', 'fork.md'), 'F-1: quem decide é o contador do escritório.\n');
  const l = adicionar(bug, dir); const ra = { tipo: 'referencia-aberta', prova: 'apontado', assunto: 'C3', pergunta: 'A ou B?', motivo: 'teste' };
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
  assert.throws(() => validarAchado({ tipo: 'proposta', prova: 'apontado', risco: 'segurança' }), /--risco inválido/);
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
  assert.throws(() => validarAchado({ tipo: 'proposta', prova: 'apontado', atomica: 'nao' }), /--dividir/);
  assert.equal(validarAchado({ tipo: 'proposta', prova: 'apontado', atomica: 'nao', dividir: 'a | b' }).atomica, false);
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
