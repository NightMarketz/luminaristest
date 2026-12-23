// node --test scripts/lacunas.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import {
  adicionar, arquivoDe, arquivosDoPrPorGh, classificar, comTrava, validarDestrava, impressaoDe, carimboDaCaixa, carimbar, grupos, instalar, listar, marcarDreno, mudar, paradas, porArquivo, prDaLacuna, pulso, sincronizar, lote, pastaTurno,
  idLivre, integradosDosTitulos, triar, validarLocal,
  despachosDe, marcaDaPosse, posseDe, quemDaPosse, Recusa, soltar, tomar, validarPosse,
  IDADE_LOTE_D, LIMITE_LOTE, PRAZO_POSSE_H, TETO_DESPACHOS, TETO_SESSOES_DIA, sessoesDe,
  VERSAO,
} from './lacunas.mjs';

const base = { local: 'server/src/x.ts:10', classe: 'defeito', dominio: 'contabil', gravidade: 'G2', exposicao: 'E1', deteccao: 'ruidoso', certeza: 'verificado', oQue: 'soma ignora sinal', evidencia: 'li x.ts:10' };
const nova = () => mkdtempSync(join(tmpdir(), 'lacunas-'));
const script = fileURLToPath(new URL('./lacunas.mjs', import.meta.url));
const ADD = ['add', '--local', 'a.ts:1', '--classe', 'debito', '--dominio', 'engenharia', '--gravidade', 'G3', '--exposicao', 'E1', '--deteccao', 'ruidoso', '--certeza', 'inferido', '--o-que', 'x', '--evidencia', 'y'];
// Desde a v10 (M2) ninguém marca em-sessao com `mudar`: quem despacha toma a posse.
const despachar = (dir, id, agora = new Date(), sessao = 's') => tomar(id, { ferramenta: 'desktop', rotina: 'maestro', sessao }, dir, agora);

test('lacuna sem evidência não entra', () => {
  assert.throws(() => adicionar({ ...base, evidencia: '' }, nova()), /evidencia/);
});

test('classe fora da lista é recusada', () => {
  assert.throws(() => adicionar({ ...base, classe: 'melhoria' }, nova()), /classe inválida/);
});

test('mesma lacuna aberta não duplica; depois de resolvida, entra de novo', () => {
  const dir = nova();
  const a = adicionar(base, dir);
  assert.equal(adicionar(base, dir).id, a.id);
  assert.equal(listar(dir).length, 1);
  mudar(a.id, { estado: 'resolvida', destino: '#1300' }, dir);
  assert.notEqual(adicionar(base, dir).id, a.id);
});

test('--abertas esconde resolvida e descartada, mostra com-dono', () => {
  const dir = nova();
  const a = adicionar(base, dir);
  const b = adicionar({ ...base, local: 'y.ts:1' }, dir);
  const c = adicionar({ ...base, local: 'z.ts:1' }, dir);
  mudar(a.id, { estado: 'resolvida', destino: '#1' }, dir);
  mudar(b.id, { estado: 'descartada', destino: 'não reproduzido' }, dir);
  mudar(c.id, { estado: 'com-dono', destino: 'pergunta do dia' }, dir);
  assert.deepEqual(listar(dir, { abertas: true }).map((l) => l.id), [c.id]);
});

test('mudar exige destino', () => {
  const dir = nova();
  const a = adicionar(base, dir);
  assert.throws(() => mudar(a.id, { estado: 'descartada', destino: '' }, dir), /destino/);
});

test('geração conta a cadeia pelo pai', () => {
  const dir = nova();
  const a = adicionar(base, dir);
  const b = adicionar({ ...base, local: 'b.ts:1', pai: a.id }, dir);
  const c = adicionar({ ...base, local: 'c.ts:1', pai: b.id }, dir);
  assert.equal(c.geracao, 3);
});

test('CLI: add e list pela linha de comando', () => {
  const dir = nova();
  const env = { ...process.env, LUMINARIS_LACUNAS_DIR: dir, LACUNAS_TOOLS_DIR: nova() };
  const out = execFileSync('node', [script, ...ADD], { env, encoding: 'utf8' });
  assert.match(out, /na caixa: L-/);
  assert.match(execFileSync('node', [script, 'list', '--abertas'], { env, encoding: 'utf8' }), /debito P2 \(G3·E1·ruidoso·inferido·engenharia\) · a\.ts:1/);
});

test('cópia global, rodada de uma worktree que não tem o script, grava na caixa do .git principal', () => {
  // espaço e acento no caminho: a cópia não pode sair calada sem rodar
  const tools = mkdtempSync(join(tmpdir(), 'lacunas cópia-'));
  const copia = instalar(tools);
  const repo = nova();
  const git = (...a) => execFileSync('git', a, { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  git('init', '-q');
  git('-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', 'commit', '-q', '--allow-empty', '-m', 'raiz');
  const wt = join(nova(), 'wt');
  git('worktree', 'add', '-q', wt);
  // sem LUMINARIS_LACUNAS_DIR: a pasta sai do git, como numa sessão de verdade
  const env = { ...process.env, LACUNAS_TOOLS_DIR: tools };
  delete env.LUMINARIS_LACUNAS_DIR;
  const r = spawnSync('node', [copia, ...ADD], { cwd: wt, env, encoding: 'utf8' });
  assert.match(r.stdout, /na caixa: L-/);
  assert.equal(r.status, 0);
  // os avisos do add (arquivo ausente, sem --como-provar) são esperados; erro ou aviso de versão não
  assert.doesNotMatch(r.stderr, /Error|cópia global/);
  assert.equal(readdirSync(join(repo, '.git', 'lacunas')).length, 1);
});

test('instalar não rebaixa uma cópia global mais nova', () => {
  const tools = nova();
  writeFileSync(join(tools, 'lacunas.mjs'), `export const VERSAO = ${VERSAO + 1};
`);
  assert.throws(() => instalar(tools), /mais nova/);
});

test('CLI: avisa quando a cópia global é mais velha que o script do repo, sem falhar', () => {
  const tools = nova();
  writeFileSync(join(tools, 'lacunas.mjs'), `export const VERSAO = ${VERSAO - 1};
`);
  const env = { ...process.env, LUMINARIS_LACUNAS_DIR: nova(), LACUNAS_TOOLS_DIR: tools };
  const r = spawnSync('node', [script, 'list'], { env, encoding: 'utf8' });
  assert.equal(r.status, 0);
  assert.match(r.stderr, /lacunas\.mjs instalar/);
});

test('set --pr grava o número do PR e em-pr sem PR é recusado', () => {
  const dir = nova();
  const a = adicionar(base, dir);
  assert.throws(() => mudar(a.id, { estado: 'em-pr', destino: 'sessão x' }, dir), /em-pr exige --pr/);
  assert.throws(() => mudar(a.id, { estado: 'em-pr', destino: 'x', pr: 'abc' }, dir), /--pr inválido/);
  const l = mudar(a.id, { estado: 'em-pr', destino: 'PR aberto', pr: '#1297' }, dir);
  assert.equal(l.pr, '1297');
  assert.equal(listar(dir)[0].pr, '1297');
  assert.equal(mudar(a.id, { estado: 'resolvida', destino: 'merge' }, dir).pr, '1297');
});

test('--local fora do repositório é recusado', () => {
  assert.throws(() => adicionar({ ...base, local: '../outra-worktree/x.md' }, nova()), /fora do repositório/);
  assert.throws(() => validarLocal('C:/outro/repo/x.ts:1', 'C:/meu/repo'), /fora do repositório/);
  assert.doesNotThrow(() => validarLocal('C:/meu/repo/x.ts:1', 'C:/meu/repo'));
  assert.doesNotThrow(() => validarLocal('server/src/x.ts:1', 'C:/meu/repo'));
});

test('paradas com --dias N: aberta antiga entra; recém-criada e recém-movida não', () => {
  const dir = nova();
  const velha = adicionar(base, dir, new Date('2026-11-10T12:00:00Z'));
  adicionar({ ...base, local: 'nova.ts:1' }, dir, new Date('2026-11-20T12:00:00Z'));
  const emPr = adicionar({ ...base, local: 'pr.ts:1' }, dir, new Date('2026-11-10T12:00:00Z'));
  mudar(emPr.id, { estado: 'em-pr', destino: 'x', pr: '1' }, dir);
  const ps = paradas(dir, { dias: 3, agora: new Date('2026-11-21T12:00:00Z') });
  assert.deepEqual(ps.map((l) => l.id), [velha.id]);
  assert.equal(ps[0].idadeDias, 11);
});

test('triar manda fork, gate e geração > 2 ao dono (§8b da MATRIZ); defeito fica; --simular não grava', () => {
  const dir = nova();
  const d = adicionar(base, dir);
  const f = adicionar({ ...base, local: 'f.ts:1', classe: 'fork', gravidade: undefined, impacto: 'G3' }, dir);
  const g = adicionar({ ...base, local: 'g.ts:1', classe: 'gate', gravidade: undefined, impacto: 'G2', destrava: 'contador' }, dir);
  const p1 = adicionar({ ...base, local: 'p1.ts:1' }, dir);
  const p2 = adicionar({ ...base, local: 'p2.ts:1', pai: p1.id }, dir);
  const p3 = adicionar({ ...base, local: 'p3.ts:1', pai: p2.id }, dir);
  const p4 = adicionar({ ...base, local: 'p4.ts:1', pai: p3.id }, dir);
  assert.deepEqual(triar(dir, { simular: true }).map((x) => x.id).sort(), [f.id, g.id, p3.id, p4.id].sort());
  assert.ok(listar(dir).every((l) => l.estado === 'aberta'));
  triar(dir);
  const est = Object.fromEntries(listar(dir).map((l) => [l.id, l.estado]));
  assert.equal(est[d.id], 'aberta');
  assert.equal(est[f.id], 'com-dono');
  assert.equal(est[g.id], 'com-dono');
  assert.equal(est[p3.id], 'com-dono');
  assert.equal(est[p4.id], 'com-dono');
  assert.deepEqual(triar(dir), []);
});

test('arquivoDe tira linha, função e comentário, e preserva a letra do drive', () => {
  assert.equal(arquivoDe('server/src/x.ts:10'), 'server/src/x.ts');
  assert.equal(arquivoDe('a/sim.html:regimes()'), 'a/sim.html');
  assert.equal(arquivoDe('a/D11.txt:Anexo XX 3ª/4ª faixa'), 'a/D11.txt');
  assert.equal(arquivoDe('a/sim.html (cenario, repSem; aba 4)'), 'a/sim.html');
  assert.equal(arquivoDe('docs/x.md'), 'docs/x.md');
  assert.equal(arquivoDe('C:\\r\\x.ts:3'), 'C:/r/x.ts');
});

test('add não bloqueia por arquivo ausente, vizinha no mesmo arquivo ou falta de --como-provar: só avisa', () => {
  const dir = nova();
  const raiz = nova();
  writeFileSync(join(raiz, 'existe.ts'), '');
  const a = adicionar({ ...base, local: 'existe.ts:1', comoProvar: 'npx jest x', raiz }, dir);
  assert.deepEqual(a.avisos, []);
  assert.equal(a.arquivoForaDaCheckout, undefined);
  const b = adicionar({ ...base, local: 'existe.ts:9', raiz }, dir);
  assert.ok(b.avisos.some((x) => x.includes(a.id)), 'avisa a vizinha no mesmo arquivo');
  assert.ok(b.avisos.some((x) => /como-provar/.test(x)));
  const abs = adicionar({ ...base, local: `${raiz.replace(/\\/g, '/')}/existe.ts:5`, classe: 'spec', gravidade: undefined, impacto: 'G3', raiz }, dir);
  assert.equal(abs.arquivoForaDaCheckout, undefined, 'absoluto dentro da raiz não é "fora da checkout"');
  const c = adicionar({ ...base, local: 'sumiu.ts:1', comoProvar: 'x', raiz }, dir);
  assert.equal(c.arquivoForaDaCheckout, true);
  assert.ok(c.avisos.some((x) => /não existe nesta checkout/.test(x)));
  assert.equal(listar(dir).length, 4);
});

test('paradas mede o tempo no estado atual, por estado', () => {
  const dir = nova();
  const t0 = new Date('2026-11-01T12:00:00Z');
  const velhaReaberta = adicionar(base, dir, t0);
  mudar(velhaReaberta.id, { estado: 'em-pr', destino: 'x', pr: '1' }, dir, new Date('2026-11-02T12:00:00Z'));
  mudar(velhaReaberta.id, { estado: 'aberta', destino: 'PR fechado' }, dir, new Date('2026-11-20T12:00:00Z'));
  const sessaoMorta = adicionar({ ...base, local: 's.ts:1' }, dir, t0);
  despachar(dir, sessaoMorta.id, new Date('2026-11-18T12:00:00Z'), 'sessão y');
  const donoMudo = adicionar({ ...base, local: 'd.ts:1', classe: 'fork', gravidade: undefined, impacto: 'G3' }, dir, t0);
  mudar(donoMudo.id, { estado: 'com-dono', destino: 'pergunta' }, dir, new Date('2026-11-17T12:00:00Z'));
  const agora = new Date('2026-11-21T12:00:00Z');
  const ids = paradas(dir, { agora }).map((l) => l.id).sort();
  // reaberta há 1 dia não é parada (pela criação teria 20); em-sessao há 3 d (limite 2) e com-dono há 4 d (limite 3) são
  assert.deepEqual(ids, [sessaoMorta.id, donoMudo.id].sort());
});

test('porArquivo agrupa as não finais pelo arquivo', () => {
  const dir = nova();
  adicionar({ ...base, local: 'P.ts:1' }, dir);
  adicionar({ ...base, local: 'P.ts:200', classe: 'debito', gravidade: 'G3' }, dir);
  const r = adicionar({ ...base, local: 'Q.ts:1' }, dir);
  mudar(r.id, { estado: 'resolvida', destino: 'x' }, dir);
  const g = porArquivo(dir);
  assert.equal(g.length, 1);
  assert.equal(g[0][0], 'P.ts');
  assert.equal(g[0][1].length, 2);
});

test('sincronizar: mergeado que toca resolve; mergeado sem tocar só avisa; fechado reabre; em-sessao com PR aberto sobe', () => {
  const dir = nova();
  const toca = adicionar({ ...base, local: 'a.ts:1' }, dir);
  mudar(toca.id, { estado: 'em-pr', destino: 'x', pr: '10' }, dir);
  const naoToca = adicionar({ ...base, local: 'b.ts:1' }, dir);
  mudar(naoToca.id, { estado: 'em-pr', destino: 'x', pr: '11' }, dir);
  const fechado = adicionar({ ...base, local: 'c.ts:1' }, dir);
  mudar(fechado.id, { estado: 'em-pr', destino: 'x', pr: '12' }, dir);
  const sessao = adicionar({ ...base, local: 'd.ts:1' }, dir);
  despachar(dir, sessao.id, undefined, 'sessão z');
  mudar(sessao.id, { estado: 'em-sessao', destino: 'sessão z', pr: '13', sessao: 'sessão z' }, dir);
  const semPr = adicionar({ ...base, local: 'e.ts:1' }, dir);
  despachar(dir, semPr.id, undefined, 'sessão w');
  const prs = new Map([
    ['10', { state: 'MERGED', mergedAt: '2026-11-20T10:00:00Z' }], ['11', { state: 'MERGED', mergedAt: '2026-11-20' }],
    ['12', { state: 'CLOSED' }], ['13', { state: 'OPEN' }],
  ]);
  const arquivosDoPr = (n) => ({ 10: ['a.ts', 'z.ts'], 11: ['outro.ts'] })[n] ?? [];
  const sim = sincronizar(dir, { prs, arquivosDoPr, simular: true });
  assert.deepEqual(sim.resolvidas, [toca.id]);
  assert.ok(listar(dir).every((l) => l.estado !== 'resolvida'), 'simulação não grava');
  const r = sincronizar(dir, { prs, arquivosDoPr });
  assert.deepEqual(r.conferir.map((c) => c.id), [naoToca.id]);
  assert.deepEqual(r.reabertas, [fechado.id]);
  assert.deepEqual(r.promovidas, [sessao.id]);
  assert.deepEqual(r.semPr, [semPr.id]);
  const est = Object.fromEntries(listar(dir).map((l) => [l.id, l.estado]));
  assert.equal(est[toca.id], 'resolvida');
  assert.equal(est[naoToca.id], 'em-pr');
  assert.equal(est[fechado.id], 'aberta');
  assert.equal(est[sessao.id], 'em-pr');
});

test('prDaLacuna lê o PR do destino antigo só se o PR existir', () => {
  const prs = new Map([['1240', { state: 'MERGED' }]]);
  assert.equal(prDaLacuna({ pr: '', destino: 'PR #1240 (localização; dono: Sim)' }, prs), '1240');
  assert.equal(prDaLacuna({ pr: '', destino: 'ver #99 e #1240' }, prs), '1240');
  assert.equal(prDaLacuna({ pr: '', destino: 'item #7 do BRIEF' }, prs), '');
  assert.equal(prDaLacuna({ pr: '55', destino: '#1240' }, prs), '55');
});

test('pulso conta os estados e os dias desde o último despacho a em-sessao', () => {
  const dir = nova();
  assert.equal(pulso(dir).diasSemDespacho, null);
  const a = adicionar(base, dir, new Date('2026-11-10T12:00:00Z'));
  despachar(dir, a.id, new Date('2026-11-15T12:00:00Z'));
  adicionar({ ...base, local: 'n.ts:1' }, dir, new Date('2026-11-20T12:00:00Z'));
  const p = pulso(dir, new Date('2026-11-21T12:00:00Z'));
  assert.equal(p.diasSemDespacho, 6);
  assert.deepEqual(p.conta, { 'em-sessao': 1, aberta: 1 });
});

test('dreno: pede cartão com aberta e sem despacho há 1 dia; a marca segura por 1 dia', () => {
  const dir = nova();
  const a = adicionar(base, dir, new Date('2026-11-10T12:00:00Z'));
  assert.equal(pulso(dir, new Date('2026-11-21T12:00:00Z')).precisaDreno, true, 'nunca houve despacho');
  marcarDreno(dir, new Date('2026-11-21T08:00:00Z'));
  assert.equal(pulso(dir, new Date('2026-11-21T12:00:00Z')).precisaDreno, false, 'cartão proposto há 4 h');
  assert.equal(pulso(dir, new Date('2026-11-22T09:00:00Z')).precisaDreno, true, 'marca venceu');
  despachar(dir, a.id, new Date('2026-11-22T10:00:00Z'));
  adicionar({ ...base, local: 'n.ts:1' }, dir, new Date('2026-11-22T10:00:00Z'));
  assert.equal(pulso(dir, new Date('2026-11-22T12:00:00Z')).precisaDreno, false, 'despacho de hoje');
  assert.equal(listar(dir).length, 2, 'a marca não vira lacuna');
});

test('fork respondido volta à fila com a classe que a resposta definiu', () => {
  const dir = nova();
  const f = adicionar({ ...base, classe: 'fork', gravidade: undefined, impacto: 'G3' }, dir);
  triar(dir);
  assert.throws(() => mudar(f.id, { estado: 'aberta', destino: 'x', classe: 'melhoria' }, dir), /classe inválida/);
  const l = mudar(f.id, { estado: 'aberta', destino: 'dono, 21/11: opção (a)', classe: 'defeito' }, dir);
  assert.equal(l.classe, 'defeito');
  assert.deepEqual(triar(dir), [], 'não volta ao dono');
});

test('grupos liga por arquivo e por rodada, transitivamente; isolada fica fora', () => {
  const dir = nova();
  const a = adicionar({ ...base, local: 'P.ts:1' }, dir);
  const b = adicionar({ ...base, local: 'P.ts:90', classe: 'debito', gravidade: 'G3', rodada: 'fe-13-11' }, dir);
  const c = adicionar({ ...base, local: 'Q.tsx:4', rodada: 'fe-13-11' }, dir);
  adicionar({ ...base, local: 'sozinha.ts:1' }, dir);
  const gs = grupos(dir);
  assert.equal(gs.length, 1);
  assert.deepEqual(gs[0].membros.map((l) => l.id).sort(), [a.id, b.id, c.id].sort());
  assert.deepEqual(gs[0].arquivos, ['P.ts', 'Q.tsx']);
  assert.deepEqual(gs[0].rodadas, ['fe-13-11']);
  assert.equal(c.rodada, 'fe-13-11');
});

// L-…-d68b: gravar o destino de uma lacuna parada não pode zerar o relógio de `list --paradas`.
test('set no mesmo estado regrava o destino sem zerar o relógio das paradas nem contar como despacho', () => {
  const dir = nova();
  const velha = adicionar(base, dir, new Date('2026-11-10T12:00:00Z'));
  const agora = new Date('2026-11-21T12:00:00Z');
  mudar(velha.id, { estado: 'aberta', destino: 'grupo X → próximo maestro' }, dir, new Date('2026-11-20T12:00:00Z'));
  assert.equal(listar(dir)[0].destino, 'grupo X → próximo maestro');
  assert.deepEqual(paradas(dir, { agora }).map((l) => l.id), [velha.id], 'continua parada há 11 dias');
  assert.equal(paradas(dir, { agora })[0].idadeDias, 11);
  // em-sessao regravada no mesmo estado também não vira "despacho de hoje" no pulso
  const s = adicionar({ ...base, local: 's.ts:1' }, dir, new Date('2026-11-10T12:00:00Z'));
  despachar(dir, s.id, new Date('2026-11-10T13:00:00Z'), 'sessão a');
  mudar(s.id, { estado: 'em-sessao', destino: 'sessão a (nota)', sessao: 'sessão a' }, dir, new Date('2026-11-10T14:00:00Z'));
  assert.equal(pulso(dir, agora).ultimoDespacho, '2026-11-10T13:00:00.000Z');
  // mudar a classe é transição de verdade: zera o relógio
  mudar(velha.id, { estado: 'aberta', destino: 'fork respondido', classe: 'debito' }, dir, new Date('2026-11-21T11:00:00Z'));
  assert.deepEqual(paradas(dir, { agora }).map((l) => l.id).filter((id) => id === velha.id), []);
});

// L-…-a82c: a `aberta` que já traz o campo `pr` de um PR mergeado também resolve (ou sai em `conferir`).
test('sincronizar olha a aberta com campo pr: PR mergeado vai a conferir (nunca resolve sozinho), PR fechado não mexe', () => {
  const dir = nova();
  const toca = adicionar({ ...base, local: 'a.ts:1', pr: '20' }, dir);
  const naoToca = adicionar({ ...base, local: 'b.ts:1', pr: '21' }, dir);
  const fechado = adicionar({ ...base, local: 'c.ts:1', pr: '22' }, dir);
  const semPr = adicionar({ ...base, local: 'd.ts:1' }, dir);
  const prs = new Map([['20', { state: 'MERGED', mergedAt: '2026-11-21T10:00:00Z' }], ['21', { state: 'MERGED' }], ['22', { state: 'CLOSED' }]]);
  const arquivosDoPr = (n) => ({ 20: ['a.ts'], 21: ['x.ts'] })[n] ?? [];
  const r = sincronizar(dir, { prs, arquivosDoPr });
  assert.deepEqual(r.resolvidas, [], 'o pr de uma aberta pode ser o PR onde o achado nasceu: não resolve sozinha');
  assert.deepEqual(r.conferir.map((c) => c.id).sort(), [toca.id, naoToca.id].sort());
  assert.deepEqual(r.reabertas, []);
  assert.deepEqual(r.semPr, [], 'aberta sem PR é o normal, não é pendência');
  const est = Object.fromEntries(listar(dir).map((l) => [l.id, l.estado]));
  assert.equal(est[toca.id], 'aberta');
  assert.equal(est[naoToca.id], 'aberta');
  assert.equal(est[fechado.id], 'aberta');
  assert.equal(est[semPr.id], 'aberta');
});

// L-…-cbc8 e L-…-2969: PR de ramo fechado sem merge cujo conteúdo entrou pela integração não reabre a lacuna.
test('PR fechado que um commit de integração da main cita conta como integrado, não como fechado sem merge', () => {
  const dir = nova();
  const integra = adicionar({ ...base, local: 'a.ts:1' }, dir);
  mudar(integra.id, { estado: 'em-pr', destino: 'x', pr: '30' }, dir);
  const abandonado = adicionar({ ...base, local: 'b.ts:1' }, dir);
  mudar(abandonado.id, { estado: 'em-pr', destino: 'x', pr: '31' }, dir);
  const prs = new Map([['30', { state: 'CLOSED' }], ['31', { state: 'CLOSED' }]]);
  const integrados = integradosDosTitulos([
    'integração: Onda 4 e DFe denegado (#30, #1351) (#1378)', 'fix: coisa (#31)', 'docs: integração do manual (#32)',
  ]);
  assert.deepEqual([...integrados].sort(), ['1351', '1378', '30'], 'só título que COMEÇA por integração conta');
  const r = sincronizar(dir, { prs, arquivosDoPr: () => ['a.ts'], integrados });
  assert.deepEqual(r.resolvidas, [integra.id]);
  assert.deepEqual(r.reabertas, [abandonado.id]);
  assert.match(listar(dir).find((l) => l.id === integra.id).destino, /integrado na main/);
});

// L-…-42c9: sufixo aleatório repetido no mesmo segundo não pode derrubar o add (EEXIST).
test('idLivre sorteia de novo quando o nome já existe na pasta', () => {
  const dir = nova();
  writeFileSync(join(dir, 'L-20261125-120000-aaaa.json'), '{}');
  const sorteios = ['aaaa', 'aaaa', 'bbbb'];
  assert.equal(idLivre(dir, '20261125-120000', () => sorteios.shift()), 'L-20261125-120000-bbbb');
  assert.throws(() => idLivre(dir, '20261125-120000', () => 'aaaa'), /sem id livre/);
});

// ── D-2026-12-02-LINHA-CUSTO-TRAVA-LOTE · mecânica M1..M7 (BRIEF docs/operating-manual/LINHA-CUSTO-TRAVA-LOTE-brief.md) ──
// Relógio fixo no meio do dia: os testes de "hoje" e de prazo não dependem do fuso da máquina nem do CI.
const T0 = new Date('2026-12-02T15:00:00Z');
const horas = (h, de = T0) => new Date(+de + h * 3_600_000);
const registro = (dir, id) => JSON.parse(readFileSync(join(dir, `${id}.json`), 'utf8'));
const regravar = (dir, l) => writeFileSync(join(dir, `${l.id}.json`), JSON.stringify(l, null, 2));
const posseValida = { ferramenta: 't3', rotina: 'linha', sessao: 'sessão A', desde: T0.toISOString(), ate: horas(PRAZO_POSSE_H).toISOString(), modo: 'sessao' };

test('M1 contrato: validarPosse aceita a Posse do BRIEF §4 e recusa cada campo fora dele', () => {
  assert.deepEqual(validarPosse({ ...posseValida, extra: 1 }), posseValida, 'campo a mais não passa adiante');
  assert.deepEqual(validarPosse({ ...posseValida, ferramenta: 'desktop', modo: 'correcao' }), { ...posseValida, ferramenta: 'desktop', modo: 'correcao' });
  const ruins = [['ferramenta', 'cursor'], ['rotina', ''], ['rotina', 'a/b'], ['rotina', 'a:b'], ['sessao', '  '], ['sessao', 7],
    ['desde', 'ontem'], ['ate', 'amanhã'], ['ate', T0.toISOString()], ['modo', 'leitura']];
  for (const [campo, valor] of ruins) assert.throws(() => validarPosse({ ...posseValida, [campo]: valor }), /posse inválida/, `${campo}=${valor}`);
  assert.throws(() => validarPosse(null), /posse inválida/);
  assert.equal(quemDaPosse(posseValida), 't3/linha: sessão A');
  assert.equal(marcaDaPosse(posseValida), `t3/linha: sessão A · desde ${T0.toISOString()}`);
  assert.equal(marcaDaPosse({ ...posseValida, modo: 'correcao' }), `t3/linha: correção sessão A · desde ${T0.toISOString()}`);
  // os números do dono (D-2026-12-02): mudar um deles é decisão, não refatoração
  assert.deepEqual([TETO_DESPACHOS, PRAZO_POSSE_H, TETO_SESSOES_DIA, LIMITE_LOTE, IDADE_LOTE_D], [3, 12, 8, 5, 2]);
});

test('M1 compatibilidade: registro sem posse lê; a marca posta por cópia antiga vale como posse implícita de 12 h', () => {
  const dir = nova();
  const l = adicionar(base, dir, horas(-48));
  assert.equal(l.posse, undefined);
  assert.equal(posseDe(l, dir, T0), null, 'aberta não tem posse');
  // `set --estado em-sessao` de cópia antiga: sem trava e sem campo
  const reg = registro(dir, l.id);
  reg.estado = 'em-sessao'; reg.destino = 'sessão do maestro';
  reg.historico.push({ em: T0.toISOString(), estado: 'em-sessao', destino: 'sessão do maestro' });
  let p = posseDe(reg, dir, horas(1));
  assert.deepEqual([p.implicita, p.viva, p.modo, p.desde, p.ate, p.sessao], [true, true, 'sessao', T0.toISOString(), horas(12).toISOString(), 'sessão do maestro']);
  assert.equal(posseDe(reg, dir, horas(12.5)).viva, false, 'passou de 12 h');
  // a marca da ponte (OPS-007 item 8 de 02/12) diz quem é
  reg.destino = `desktop/linha: sessão B · desde ${T0.toISOString()}`;
  assert.equal(quemDaPosse(posseDe(reg, dir, horas(1))), 'desktop/linha: sessão B');
  // correção sobre PR que já existe: a marca fica em em-pr e traz a própria data
  reg.estado = 'em-pr'; reg.pr = '10'; reg.destino = `t3/linha: correção sessão C · desde ${T0.toISOString()}`;
  p = posseDe(reg, dir, horas(1));
  assert.deepEqual([p.modo, p.viva, quemDaPosse(p)], ['correcao', true, 't3/linha: sessão C']);
  assert.equal(posseDe(reg, dir, horas(13)).viva, false);
  reg.destino = 'PR #10 aberto (sincronizar)';
  assert.equal(posseDe(reg, dir, horas(1)), null, 'em-pr sem marca de correção não tem posse');
});

test('M1: a trava <id>.<n>.posse é a autoridade, o registro confirma, e trava sem confirmação é órfã', () => {
  const dir = nova();
  const l = adicionar(base, dir, horas(-48));
  writeFileSync(join(dir, `${l.id}.1.posse`), JSON.stringify(posseValida));
  // o `tomar` criou a trava e ainda não gravou o registro: vale durante a carência
  assert.equal(posseDe(registro(dir, l.id), dir, horas(0.005)).viva, true);
  assert.equal(posseDe(registro(dir, l.id), dir, horas(0.1)), null, 'passou a carência e o registro não confirmou: órfã');
  const reg = { ...registro(dir, l.id), estado: 'em-sessao', posse: posseValida };
  const p = posseDe(reg, dir, horas(5));
  assert.deepEqual([p.viva, p.n, p.implicita, p.sessao], [true, 1, undefined, 'sessão A']);
  assert.equal(posseDe(reg, dir, horas(12.5)).viva, false);
  // cópia antiga devolveu a lacuna a `aberta` e deixou trava e campo: o registro já viu a trava, não é tomada em curso
  assert.equal(posseDe({ ...reg, estado: 'aberta' }, dir, horas(0.005)), null);
  // a trava de maior número manda
  writeFileSync(join(dir, `${l.id}.2.posse`), JSON.stringify({ ...posseValida, sessao: 'sessão Z', desde: horas(1).toISOString(), ate: horas(13).toISOString() }));
  assert.equal(posseDe({ ...reg, posse: { ...posseValida, desde: horas(1).toISOString() } }, dir, horas(2)).sessao, 'sessão Z');
  // versão antiga e nova do `listar` só leem `.json`: trava e temporário de gravação não viram lacuna
  writeFileSync(join(dir, `${l.id}.json.tmp-1-abc`), '{');
  assert.deepEqual(listar(dir).map((x) => x.id), [l.id]);
});

test('M1: mudar grava por arquivo temporário + rename e não deixa resto na pasta', () => {
  const dir = nova();
  const l = adicionar(base, dir);
  mudar(l.id, { estado: 'com-dono', destino: 'pergunta' }, dir);
  assert.deepEqual(readdirSync(dir), [`${l.id}.json`]);
  assert.equal(registro(dir, l.id).estado, 'com-dono');
});

// ── M2: tomar / soltar ──
// Versão publicada fixa em 0: sem isso o CLI lê origin/main e, com a v17 já na main, `tomar` grava o carimbo
// `_versao` na caixa — o teste passava no PR (main na v16) e quebrou depois do merge. Carimbo tem teste próprio (1e2c).
const envDe = (dir) => ({ ...process.env, LUMINARIS_LACUNAS_DIR: dir, LACUNAS_TOOLS_DIR: nova(), LACUNAS_VERSAO_PUBLICADA: '0' });
const cli = (dir, ...args) => spawnSync('node', [script, ...args], { env: envDe(dir), encoding: 'utf8' });
const linhaT3 = (sessao, extra = {}) => ({ ferramenta: 't3', rotina: 'linha', sessao, ...extra });
const recusa = (codigo, re) => (e) => e instanceof Recusa && e.codigo === codigo && re.test(e.message);

test('M2 contrato (BRIEF §4): tomar sai com 0 e a linha da posse; posse viva de outro sai com 3 e diz de quem é; soltar sai com 0', () => {
  const dir = nova();
  const l = adicionar(base, dir);
  const a = cli(dir, 'tomar', l.id, '--ferramenta', 't3', '--rotina', 'linha', '--sessao', 'sessão A');
  assert.equal(a.status, 0, a.stderr);
  const reg = registro(dir, l.id);
  assert.equal(a.stdout.trim(), `posse: ${l.id} · t3/linha: sessão A até ${reg.posse.ate}`);
  assert.deepEqual(validarPosse(reg.posse), reg.posse, 'o registro guarda a Posse do contrato, sem campo a mais');
  assert.equal(+new Date(reg.posse.ate) - +new Date(reg.posse.desde), PRAZO_POSSE_H * 3_600_000);
  assert.deepEqual([reg.estado, reg.destino], ['em-sessao', `t3/linha: sessão A · desde ${reg.posse.desde}`]);
  const b = cli(dir, 'tomar', l.id, '--ferramenta', 'desktop', '--rotina', 'maestro', '--sessao', 'sessão B');
  assert.equal(b.status, 3);
  assert.equal(b.stderr.trim(), `RECUSADO posse viva: t3/linha: sessão A desde ${reg.posse.desde}`);
  assert.equal(b.stdout, '');
  assert.deepEqual(registro(dir, l.id), reg, 'a recusa não grava nada');
  const s = cli(dir, 'soltar', l.id);
  assert.equal(s.status, 0, s.stderr);
  assert.equal(s.stdout.trim(), `solta: ${l.id} · t3/linha: sessão A desde ${reg.posse.desde}`);
  const solto = registro(dir, l.id);
  assert.deepEqual([solto.estado, solto.posse, readdirSync(dir)], ['aberta', undefined, [`${l.id}.json`]]);
  const s2 = cli(dir, 'soltar', l.id);
  assert.deepEqual([s2.status, s2.stdout.trim()], [0, `sem posse: ${l.id}`], 'soltar sem posse também sai com 0');
  // uso errado não é recusa de posse: sai com 2 (sem id) ou 1 (campo inválido), nunca com 3 nem 4
  assert.equal(cli(dir, 'tomar').status, 2);
  assert.equal(cli(dir, 'soltar').status, 2);
  assert.equal(cli(dir, 'tomar', l.id, '--ferramenta', 'cursor', '--rotina', 'linha', '--sessao', 'x').status, 1);
  assert.equal(cli(dir, 'tomar', l.id, '--ferramenta', 't3', '--rotina', 'linha').status, 1, 'sem --sessao');
  assert.equal(registro(dir, l.id).estado, 'aberta');
});

// Corrida de verdade: 8 processos carregam o script, esperam o mesmo instante do relógio (largada) e só então tomam, em
// ordem, as mesmas 6 lacunas. Sem a largada os processos não se sobrepõem (o Node leva dezenas de ms para subir, e a
// janela entre ler o registro e criar a trava é de menos de 1 ms): o teste passava até com a trava desligada.
const CORREDOR = `
const [url, dir, i, largada, ...ids] = process.argv.slice(1);
const m = await import(url);
while (Date.now() < Number(largada)) { /* espera a largada */ }
const r = {};
for (const id of ids) {
  try { m.tomar(id, { ferramenta: i % 2 ? 't3' : 'desktop', rotina: 'linha', sessao: 'sessão ' + i }, dir); r[id] = 0; }
  catch (e) { r[id] = e.codigo ?? ('erro: ' + e.message); }
}
console.log(JSON.stringify(r));
`;

test('M2 corrida: 8 processos tomam as mesmas lacunas no mesmo instante — em cada uma, um ganha e os outros saem com 3', async () => {
  const dir = nova();
  const ids = Array.from({ length: 6 }, (_, k) => adicionar({ ...base, local: `c${k}.ts:1` }, dir).id);
  const N = 8;
  const largada = Date.now() + 2500;
  const url = new URL('./lacunas.mjs', import.meta.url).href;
  const rs = await Promise.all(Array.from({ length: N }, (_, i) => new Promise((resolve) => {
    const p = spawn('node', ['--input-type=module', '-e', CORREDOR, url, dir, String(i), String(largada), ...ids], { env: envDe(dir) });
    let out = ''; let err = '';
    p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { err += d; });
    p.on('close', (status) => resolve({ i, status, out, err }));
  })));
  for (const r of rs) assert.equal(r.status, 0, `corredor ${r.i}: ${r.err}`);
  const porCorredor = rs.map((r) => JSON.parse(r.out));
  for (const id of ids) {
    const codigos = porCorredor.map((r) => r[id]);
    const ganhou = codigos.flatMap((c, i) => (c === 0 ? [i] : []));
    assert.equal(ganhou.length, 1, `${id}: ${JSON.stringify(codigos)}`);
    assert.deepEqual(codigos.filter((c) => c !== 0), Array(N - 1).fill(3), `${id}: ${JSON.stringify(codigos)}`);
    const reg = registro(dir, id);
    assert.equal(reg.posse.sessao, `sessão ${ganhou[0]}`, 'a posse gravada é a de quem ganhou');
    assert.equal(reg.historico.filter((h) => h.estado === 'em-sessao').length, 1, 'uma só entrada em-sessao');
    assert.equal(despachosDe(reg), 1);
    assert.deepEqual(readdirSync(dir).filter((n) => n.startsWith(id)).sort(), [`${id}.1.posse`, `${id}.json`]);
  }
});

// A janela da corrida (L-20261203-061619-e661), sem depender de escalonamento: o `tomar` fixa `agora` quando começa, e
// o vizinho que chamou 1 ms depois cria a trava antes dele. A trava do vizinho tem `desde` no futuro do meu `agora` e
// ainda não está no registro: é tomada em andamento, não sobra.
test('M2 corrida (guarda determinística): trava de tomada em andamento com desde à frente do meu relógio recusa com 3', () => {
  const dir = nova();
  const l = adicionar(base, dir, horas(-48));
  const vizinho = { ...posseValida, sessao: 'sessão vizinha', desde: new Date(+T0 + 2).toISOString(), ate: horas(PRAZO_POSSE_H, new Date(+T0 + 2)).toISOString() };
  writeFileSync(join(dir, `${l.id}.1.posse`), JSON.stringify(vizinho));
  assert.throws(() => tomar(l.id, linhaT3('sessão B'), dir, T0), recusa(3, /^RECUSADO posse viva: t3\/linha: sessão vizinha desde /));
  assert.deepEqual(readdirSync(dir).sort(), [`${l.id}.1.posse`, `${l.id}.json`], 'a recusa não cria trava nem apaga a do vizinho');
  assert.equal(registro(dir, l.id).estado, 'aberta');
});

test('M2: trava que sobrou (tomar que morreu no meio, ou cópia antiga que moveu a lacuna) não prende a lacuna', () => {
  const dir = nova();
  // resto de um `tomar` que morreu entre criar a trava e gravar o registro, há mais de 2 minutos
  const l = adicionar(base, dir, horas(-48));
  writeFileSync(join(dir, `${l.id}.4.posse`), JSON.stringify({ ...posseValida, desde: horas(-0.04).toISOString(), ate: horas(11.96).toISOString() }));
  assert.equal(tomar(l.id, linhaT3('sessão nova'), dir, T0).posse.sessao, 'sessão nova');
  assert.deepEqual(readdirSync(dir).sort(), [`${l.id}.5.posse`, `${l.id}.json`], 'a trava nova leva o número seguinte e a velha sai');
  // dentro da carência a mesma sobra vale como tomada em andamento: recusa com 3
  const m = adicionar({ ...base, local: 'm.ts:1' }, dir, horas(-48));
  writeFileSync(join(dir, `${m.id}.1.posse`), JSON.stringify({ ...posseValida, sessao: 'sessão em curso', desde: horas(-0.005).toISOString(), ate: horas(11.995).toISOString() }));
  assert.throws(() => tomar(m.id, linhaT3('sessão nova'), dir, T0), recusa(3, /^RECUSADO posse viva: t3\/linha: sessão em curso desde /));
  // cópia antiga (v9) devolveu a lacuna a `aberta` sem apagar trava nem campo: o tomar seguinte ganha
  const v = adicionar({ ...base, local: 'v.ts:1' }, dir, horas(-48));
  tomar(v.id, linhaT3('sessão 1'), dir, horas(-3));
  const rv = registro(dir, v.id);
  rv.estado = 'aberta'; rv.destino = 'PR fechado';
  rv.historico.push({ em: horas(-2).toISOString(), estado: 'aberta', destino: 'PR fechado' });
  regravar(dir, rv);
  assert.equal(posseDe(registro(dir, v.id), dir, T0), null);
  assert.equal(tomar(v.id, linhaT3('sessão 2'), dir, T0).posse.sessao, 'sessão 2');
  assert.equal(despachosDe(registro(dir, v.id)), 2);
  assert.deepEqual(readdirSync(dir).filter((n) => n.startsWith(v.id)).sort(), [`${v.id}.2.posse`, `${v.id}.json`]);
  // cópia antiga que despachou de novo por cima (set --estado em-sessao da v9): vale a marca nova, não a trava velha
  const w = adicionar({ ...base, local: 'w.ts:1' }, dir, horas(-48));
  tomar(w.id, linhaT3('sessão 1'), dir, horas(-20));
  const rw = registro(dir, w.id);
  rw.historico.push({ em: horas(-19).toISOString(), estado: 'aberta', destino: 'voltou' }, { em: horas(-1).toISOString(), estado: 'em-sessao', destino: 'sessão da v9' });
  rw.destino = 'sessão da v9';
  regravar(dir, rw);
  const pw = posseDe(registro(dir, w.id), dir, T0);
  assert.deepEqual([pw.implicita, pw.viva, pw.sessao, pw.desde], [true, true, 'sessão da v9', horas(-1).toISOString()]);
  assert.throws(() => tomar(w.id, linhaT3('sessão 3'), dir, T0), recusa(3, /^RECUSADO posse viva: \?\/\?: sessão da v9 desde /));
});

test('M2: tomar de novo pela mesma sessão não conta outro despacho; set --estado em-sessao só com a posse própria', () => {
  const dir = nova();
  const l = adicionar(base, dir, horas(-48));
  assert.throws(() => mudar(l.id, { estado: 'em-sessao', destino: 'sessão x' }, dir, T0),
    /RECUSADO: em-sessao só com posse própria \(a lacuna está sem posse viva\).*lacunas\.mjs tomar /);
  assert.equal(registro(dir, l.id).estado, 'aberta');
  const a = tomar(l.id, linhaT3('sessão A'), dir, T0);
  const b = tomar(l.id, linhaT3('sessão A'), dir, horas(1));
  assert.deepEqual([b.repetida, b.posse], [true, a.posse]);
  assert.equal(despachosDe(registro(dir, l.id)), 1);
  // outra sessão, ou sem --sessao: recusado, e a mensagem diz de quem é a posse
  for (const sessao of [undefined, 'sessão B']) {
    assert.throws(() => mudar(l.id, { estado: 'em-sessao', destino: 'nota', sessao }, dir, horas(1)),
      /RECUSADO: em-sessao só com posse própria \(a posse é de t3\/linha: sessão A desde /);
  }
  const m = mudar(l.id, { estado: 'em-sessao', destino: 'sessão A (nota)', sessao: 'sessão A' }, dir, horas(2));
  assert.deepEqual([m.destino, m.historico.at(-1).semTransicao, m.posse], ['sessão A (nota)', true, a.posse]);
  assert.equal(posseDe(registro(dir, l.id), dir, horas(2)).sessao, 'sessão A', 'regravar o destino não tira a posse');
  assert.equal(despachosDe(registro(dir, l.id)), 1);
  // posse vencida não autoriza o set
  assert.throws(() => mudar(l.id, { estado: 'em-sessao', destino: 'nota', sessao: 'sessão A' }, dir, horas(13)), /sem posse viva/);
  // sair do estado encerra a posse e limpa a trava
  mudar(l.id, { estado: 'em-pr', destino: 'PR #9', pr: '9' }, dir, horas(3));
  assert.deepEqual([registro(dir, l.id).posse, readdirSync(dir)], [undefined, [`${l.id}.json`]]);
  // CLI: a recusa do set sai com 1 (não é o 3 do tomar) e aponta o comando que o substitui
  const n = adicionar({ ...base, local: 'n.ts:1' }, dir);
  const r = cli(dir, 'set', n.id, '--estado', 'em-sessao', '--destino', 'sessão do maestro');
  assert.equal(r.status, 1);
  assert.match(r.stderr, /RECUSADO: em-sessao só com posse própria.*tomar .* --ferramenta <desktop\|t3> --rotina <rotina> --sessao/);
  assert.equal(cli(dir, 'tomar', n.id, '--ferramenta', 'desktop', '--rotina', 'maestro', '--sessao', 'sessão do maestro').status, 0);
  const r2 = cli(dir, 'set', n.id, '--estado', 'em-sessao', '--destino', 'sessão do maestro (nota)', '--sessao', 'sessão do maestro');
  assert.equal(r2.status, 0, r2.stderr);
});

test('M2: modos — sessão só sobre aberta (ou em-sessao vencida); --correcao só sobre em-pr; soltar devolve conforme o modo', () => {
  const dir = nova();
  const l = adicionar(base, dir, horas(-48));
  assert.throws(() => tomar(l.id, linhaT3('c', { correcao: true }), dir, T0), /--correcao só sobre em-pr/);
  mudar(l.id, { estado: 'em-pr', destino: 'PR #7 aberto', pr: '7' }, dir, horas(-24));
  assert.throws(() => tomar(l.id, linhaT3('s'), dir, T0), /sessão nova só sobre aberta/);
  const { l: reg, posse } = tomar(l.id, linhaT3('rodada 2', { correcao: true }), dir, T0);
  assert.deepEqual([reg.estado, reg.pr, posse.modo, reg.destino], ['em-pr', '7', 'correcao', `t3/linha: correção rodada 2 · desde ${T0.toISOString()}`]);
  assert.equal(reg.historico.at(-1).semTransicao, true, 'a lacuna não mudou de estado: o relógio das paradas não zera');
  assert.equal(despachosDe(reg), 1, 'a correção conta como despacho (D-2026-12-02 §1.4)');
  assert.throws(() => tomar(l.id, { ferramenta: 'desktop', rotina: 'maestro', sessao: 'outra', correcao: true }, dir, horas(1)), recusa(3, /t3\/linha: rodada 2 desde/));
  const s = soltar(l.id, dir, horas(2));
  assert.deepEqual([s.l.estado, s.l.posse, s.solta.sessao, s.l.historico.at(-1).semTransicao], ['em-pr', undefined, 'rodada 2', true]);
  assert.match(s.l.destino, /^posse solta \(correção\): t3\/linha: rodada 2 desde /);
  assert.equal(despachosDe(s.l), 1, 'soltar não conta nem desconta');
  assert.equal(soltar(l.id, dir, horas(2)).solta, null);
  // estado final: não se toma
  mudar(l.id, { estado: 'resolvida', destino: 'PR #7 mergeado' }, dir, horas(3));
  assert.throws(() => tomar(l.id, linhaT3('s'), dir, horas(4)), /a lacuna está resolvida/);
  // posse implícita (marca de cópia antiga) recusa o tomar de outro e também se solta: a lacuna volta a aberta
  const v = adicionar({ ...base, local: 'v.ts:1' }, dir, horas(-48));
  const rv = registro(dir, v.id);
  rv.estado = 'em-sessao'; rv.destino = 'sessão do maestro';
  rv.historico.push({ em: horas(-1).toISOString(), estado: 'em-sessao', destino: 'sessão do maestro' });
  regravar(dir, rv);
  assert.throws(() => tomar(v.id, linhaT3('s'), dir, T0), recusa(3, /^RECUSADO posse viva: \?\/\?: sessão do maestro desde /));
  assert.equal(soltar(v.id, dir, T0).l.estado, 'aberta');
  // …e em-sessao vencida é retomada pelo tomar, passando por aberta no histórico (a retomada é outro despacho)
  regravar(dir, rv);
  const r2 = tomar(v.id, linhaT3('retomada'), dir, horas(12)).l;
  assert.deepEqual(r2.historico.slice(-2).map((h) => [h.estado, !!h.semTransicao]), [['aberta', false], ['em-sessao', false]]);
  assert.match(r2.historico.at(-2).destino, /^posse vencida: \?\/\?: sessão do maestro desde .* \(retomada no tomar\)$/);
  assert.equal(despachosDe(r2), 2);
});

// ── M3: posse vencida volta à fila pelo sincronizar (D-2026-12-02 §2.4) ──────────────────────────────────────────────
const SEM_PR = { prs: new Map(), arquivosDoPr: () => [] };
const travasDe = (dir, id) => readdirSync(dir).filter((n) => n.startsWith(`${id}.`) && n.endsWith('.posse'));

test('M3 posse vencida: em-sessao sem PR volta a aberta depois de 12 h; antes fica; a devolução não conta nem desconta despacho', () => {
  const dir = nova();
  const a = adicionar({ ...base, local: 'a.ts:1' }, dir, horas(-48));
  tomar(a.id, linhaT3('sessão A'), dir, T0);
  // dentro do prazo: fica com quem tomou
  assert.deepEqual(sincronizar(dir, { ...SEM_PR, agora: horas(PRAZO_POSSE_H - 1) }).devolvidas, []);
  assert.equal(registro(dir, a.id).estado, 'em-sessao');
  // vencida, em simulação: lista e não grava
  const sim = sincronizar(dir, { ...SEM_PR, simular: true, agora: horas(PRAZO_POSSE_H + 1) });
  assert.deepEqual(sim.devolvidas, [{ id: a.id, modo: 'sessao', quem: 't3/linha: sessão A', desde: T0.toISOString() }]);
  assert.deepEqual([registro(dir, a.id).estado, travasDe(dir, a.id).length], ['em-sessao', 1], 'simulação não grava nem apaga a trava');
  // vencida: volta a aberta, com o motivo no histórico, sem posse e sem trava
  const r = sincronizar(dir, { ...SEM_PR, agora: horas(PRAZO_POSSE_H + 1) });
  assert.deepEqual(r.devolvidas.map((d) => d.id), [a.id]);
  const reg = registro(dir, a.id);
  assert.deepEqual([reg.estado, reg.posse, travasDe(dir, a.id)], ['aberta', undefined, []]);
  assert.equal(reg.destino, `posse vencida: t3/linha: sessão A desde ${T0.toISOString()} (sincronizar)`);
  assert.deepEqual([reg.historico.at(-1).estado, reg.historico.at(-1).destino, !!reg.historico.at(-1).semTransicao], ['aberta', reg.destino, false]);
  assert.equal(despachosDe(reg), 1, 'a tentativa continua contando: a devolução não mexe em despachos');
  // não devolve duas vezes, e a lacuna se toma de novo (2º despacho)
  assert.deepEqual(sincronizar(dir, { ...SEM_PR, agora: horas(PRAZO_POSSE_H + 2) }).devolvidas, []);
  assert.equal(despachosDe(tomar(a.id, linhaT3('sessão B'), dir, horas(PRAZO_POSSE_H + 2)).l), 2);
});

test('M3: marca de correção vencida sai da em-pr (que segue em-pr); em-sessao que ganhou PR sobe em vez de voltar; marca de cópia antiga vence igual', () => {
  const dir = nova();
  // correção tomada pelo comando, PR segue aberto
  const c = adicionar({ ...base, local: 'c.ts:1' }, dir, horas(-72));
  mudar(c.id, { estado: 'em-pr', destino: 'PR #20 aberto', pr: '20' }, dir, horas(-48));
  tomar(c.id, linhaT3('rodada 2', { correcao: true }), dir, T0);
  // correção marcada por cópia antiga (set --estado em-pr --destino "<marca>")
  const v = adicionar({ ...base, local: 'v.ts:1' }, dir, horas(-72));
  mudar(v.id, { estado: 'em-pr', destino: 'PR #21 aberto', pr: '21' }, dir, horas(-48));
  mudar(v.id, { estado: 'em-pr', destino: `desktop/maestro: correção rodada 1 · desde ${T0.toISOString()}` }, dir, T0);
  // em-sessao vencida, mas o PR dela está aberto: sobe a em-pr, não volta à fila
  const s = adicionar({ ...base, local: 's.ts:1' }, dir, horas(-72));
  tomar(s.id, linhaT3('sessão S'), dir, T0);
  mudar(s.id, { estado: 'em-sessao', destino: 'sessão S', pr: '22', sessao: 'sessão S' }, dir, horas(1));
  // em-sessao marcada por cópia antiga, sem ferramenta nem rotina no destino
  const m = adicionar({ ...base, local: 'm.ts:1' }, dir, horas(-72));
  const rm = registro(dir, m.id);
  rm.estado = 'em-sessao'; rm.destino = 'sessão do maestro';
  rm.historico.push({ em: T0.toISOString(), estado: 'em-sessao', destino: 'sessão do maestro' });
  regravar(dir, rm);
  // aberta e com-dono não entram
  const ab = adicionar({ ...base, local: 'ab.ts:1' }, dir, horas(-72));
  const prs = new Map([['20', { state: 'OPEN' }], ['21', { state: 'OPEN' }], ['22', { state: 'OPEN' }]]);
  const r = sincronizar(dir, { prs, arquivosDoPr: () => [], agora: horas(PRAZO_POSSE_H + 1) });
  assert.deepEqual(r.promovidas, [s.id]);
  assert.deepEqual(r.devolvidas.map((d) => [d.id, d.modo, d.quem]).sort(), [
    [c.id, 'correcao', 't3/linha: rodada 2'], [m.id, 'sessao', '?/?: sessão do maestro'], [v.id, 'correcao', 'desktop/maestro: rodada 1'],
  ].sort());
  const [rc, rv, rs, rm2, rab] = [c, v, s, m, ab].map((x) => registro(dir, x.id));
  assert.deepEqual([rc.estado, rc.pr, rc.posse, rc.historico.at(-1).semTransicao, travasDe(dir, c.id)], ['em-pr', '20', undefined, true, []]);
  assert.equal(rc.destino, `posse vencida (correção): t3/linha: rodada 2 desde ${T0.toISOString()} (sincronizar)`);
  assert.deepEqual([rv.estado, rv.pr], ['em-pr', '21']);
  assert.match(rv.destino, /^posse vencida \(correção\): desktop\/maestro: rodada 1 desde .* \(sincronizar\)$/);
  assert.deepEqual([rs.estado, rs.pr, rs.posse], ['em-pr', '22', undefined]);
  assert.deepEqual([rm2.estado, rab.estado], ['aberta', 'aberta']);
  assert.deepEqual([c, v, s, m].map((x) => despachosDe(registro(dir, x.id))), [1, 1, 1, 1]);
  // depois da devolução, a correção se toma de novo e a rodada seguinte não acha nada vencido
  tomar(c.id, linhaT3('rodada 3', { correcao: true }), dir, horas(PRAZO_POSSE_H + 2));
  assert.deepEqual(sincronizar(dir, { prs, arquivosDoPr: () => [], agora: horas(PRAZO_POSSE_H + 3) }).devolvidas, []);
});

test('M3: trava que sobrou sem dono sai depois de 12 h; a recente e a da posse viva ficam', () => {
  const dir = nova();
  const viva = adicionar({ ...base, local: 'a.ts:1' }, dir);
  tomar(viva.id, linhaT3('sessão viva'), dir);
  const orfa = adicionar({ ...base, local: 'b.ts:1' }, dir);
  const velha = join(dir, `${orfa.id}.1.posse`);
  const recente = join(dir, `${orfa.id}.2.posse`);
  writeFileSync(velha, JSON.stringify({ ...posseValida, desde: horas(-30, new Date()).toISOString(), ate: horas(-18, new Date()).toISOString() }));
  writeFileSync(recente, '{');
  const ontem = horas(-13, new Date());
  utimesSync(velha, ontem, ontem);
  sincronizar(dir, { ...SEM_PR, simular: true });
  assert.equal(existsSync(velha), true, 'simulação não apaga');
  sincronizar(dir, SEM_PR);
  assert.deepEqual([existsSync(velha), existsSync(recente), travasDe(dir, viva.id).length], [false, true, 1]);
  assert.equal(registro(dir, orfa.id).estado, 'aberta');
});

// ── M4: contador de despachos, teto de tentativas e sessões do dia (D-2026-12-02 §1) ─────────────────────────────────
// toma e solta `vezes` vezes, uma hora depois da outra: cada tomada é um despacho, e a lacuna termina `aberta`
const gastar = (dir, id, vezes, de = T0) => {
  for (let i = 0; i < vezes; i++) { tomar(id, linhaT3(`tentativa ${i + 1}`), dir, horas(i, de)); soltar(id, dir, horas(i + 0.5, de)); }
};

test('M4 contrato (BRIEF §4): o 4º tomar sai com 4, manda a lacuna a com-dono e não abre sessão; show e list --json trazem despachos', () => {
  const dir = nova();
  const l = adicionar(base, dir, horas(-48));
  const nunca = adicionar({ ...base, local: 'n.ts:1' }, dir, horas(-48));
  gastar(dir, l.id, TETO_DESPACHOS);
  assert.deepEqual([registro(dir, l.id).estado, registro(dir, l.id).despachos, despachosDe(registro(dir, l.id))], ['aberta', 3, 3]);
  const quarto = cli(dir, 'tomar', l.id, '--ferramenta', 't3', '--rotina', 'linha', '--sessao', 'tentativa 4');
  assert.deepEqual([quarto.status, quarto.stdout, quarto.stderr.trim()], [4, '', `RECUSADO teto de tentativas (3): ${l.id} → com-dono`]);
  const reg = registro(dir, l.id);
  assert.deepEqual([reg.estado, reg.despachos, reg.posse, travasDe(dir, l.id)], ['com-dono', 3, undefined, []]);
  assert.match(reg.destino, /^teto de tentativas \(3\): 3 despachos/);
  assert.deepEqual([reg.historico.at(-1).estado, reg.historico.at(-1).destino], ['com-dono', reg.destino]);
  // pedir de novo: mesmo código, nada gravado (com ou sem --correcao)
  const quinto = cli(dir, 'tomar', l.id, '--ferramenta', 'desktop', '--rotina', 'maestro', '--sessao', 'x', '--correcao');
  assert.deepEqual([quinto.status, quinto.stderr.trim()], [4, `RECUSADO teto de tentativas (3): ${l.id} → com-dono`]);
  assert.equal(registro(dir, l.id).historico.length, reg.historico.length);
  // com-dono por outro motivo não é teto: sai com 1
  mudar(nunca.id, { estado: 'com-dono', destino: 'fork: pergunta do dia' }, dir, T0);
  assert.equal(cli(dir, 'tomar', nunca.id, '--ferramenta', 't3', '--rotina', 'linha', '--sessao', 's').status, 1);
  // o contador sai no show e no list --json, também em quem nunca foi despachada
  assert.equal(JSON.parse(cli(dir, 'show', l.id).stdout).despachos, 3);
  assert.deepEqual(Object.fromEntries(JSON.parse(cli(dir, 'list', '--json').stdout).map((x) => [x.id, x.despachos])), { [l.id]: 3, [nunca.id]: 0 });
});

test('M4: só o tomar conta — soltar, devolução e set não mexem; a correção conta no despachos e fica fora do teto da lacuna; o dono devolve e a conta de 3 recomeça', () => {
  const dir = nova();
  const l = adicionar(base, dir, horas(-72));
  // 1 despacho a sessão + 3 rodadas de correção: 4 despachos, 1 a sessão (dono, 04/12, pergunta 7 da D-2026-12-03)
  tomar(l.id, linhaT3('sessão 1'), dir, horas(-70));
  mudar(l.id, { estado: 'em-pr', destino: 'PR #30 aberto', pr: '30' }, dir, horas(-69));
  tomar(l.id, linhaT3('rodada 1', { correcao: true }), dir, horas(-60));
  sincronizar(dir, { prs: new Map([['30', { state: 'OPEN' }]]), arquivosDoPr: () => [], agora: horas(-45) });   // posse vencida
  assert.deepEqual([registro(dir, l.id).despachos, registro(dir, l.id).posse], [2, undefined], 'a devolução não conta nem desconta');
  tomar(l.id, linhaT3('rodada 2', { correcao: true }), dir, horas(-44));
  mudar(l.id, { estado: 'em-pr', destino: 'nota no destino', pr: '30' }, dir, horas(-43));
  soltar(l.id, dir, horas(-42));
  // a 3ª correção não manda a lacuna ao dono: o teto dela é o do PR, que a rotina conta
  const { l: r3 } = tomar(l.id, linhaT3('rodada 3', { correcao: true }), dir, horas(-41));
  assert.deepEqual([r3.estado, r3.despachos, sessoesDe(r3)], ['em-pr', 4, 1]);
  soltar(l.id, dir, horas(-40));
  // o PR fecha sem merge e a lacuna volta à fila: mais 2 sessões cabem; a 4ª sessão vai ao dono com o PR no registro
  mudar(l.id, { estado: 'aberta', destino: 'PR #30 fechado sem merge' }, dir, horas(-39));
  gastar(dir, l.id, 2, horas(-38));
  assert.deepEqual([registro(dir, l.id).despachos, sessoesDe(registro(dir, l.id))], [6, 3]);
  assert.throws(() => tomar(l.id, linhaT3('sessão 4'), dir, horas(-30)), recusa(4, new RegExp(`^RECUSADO teto de tentativas \\(3\\): ${l.id} → com-dono$`)));
  assert.deepEqual([registro(dir, l.id).estado, registro(dir, l.id).pr, registro(dir, l.id).tetoBase], ['com-dono', '30', 6]);
  assert.match(registro(dir, l.id).destino, /^teto de tentativas \(3\): 3 despachos a sessão/);
  // o PR #30 fechou sem merge: o sincronizar não tira a lacuna do dono (só o merge na main a resolve, L-…-cc5b)
  const s = sincronizar(dir, { prs: new Map([['30', { state: 'CLOSED' }]]), arquivosDoPr: () => ['server/src/x.ts'], agora: horas(-15) });
  assert.deepEqual([s.resolvidas, s.devolvidas, registro(dir, l.id).estado], [[], [], 'com-dono']);
  // o dono devolve à fila: a base (6 despachos, 3 deles correções) vale 3 sessões; mais 3 sessões, e a 4ª para de novo
  mudar(l.id, { estado: 'aberta', destino: 'dono: replanejada, pode tentar de novo' }, dir, horas(-14));
  gastar(dir, l.id, TETO_DESPACHOS, horas(-13));
  assert.equal(registro(dir, l.id).despachos, 9);
  assert.throws(() => tomar(l.id, linhaT3('sétima sessão'), dir, T0), recusa(4, /teto de tentativas/));
  assert.deepEqual([registro(dir, l.id).estado, registro(dir, l.id).tetoBase], ['com-dono', 9]);
});

test('127f: soltar com identidade só solta a posse da própria sessão; a de outra fica, com saída 0 e a razão dita', () => {
  const dir = nova();
  const l = adicionar(base, dir, horas(-48));
  const tomada = cli(dir, 'tomar', l.id, '--ferramenta', 't3', '--rotina', 'linha', '--sessao', 's1');
  assert.equal(tomada.status, 0, tomada.stderr);
  const de = (rotina, sessao, ferramenta = 't3') => ['--ferramenta', ferramenta, '--rotina', rotina, '--sessao', sessao];
  // outra sessão, outra rotina, outra ferramenta: nenhuma solta; sessão com espaços nas pontas é a mesma
  for (const quem of [de('linha', 's2'), de('outra', 's1'), de('linha', 's1', 'desktop')]) {
    const r = cli(dir, 'soltar', l.id, ...quem);
    assert.deepEqual([r.status, /^não solta: .* · a posse é de /.test(r.stdout)], [0, true], r.stdout + r.stderr);
    assert.deepEqual([registro(dir, l.id).estado, registro(dir, l.id).posse?.sessao], ['em-sessao', 's1']);
  }
  // identidade parcial é erro de uso, e nada muda
  const parcial = cli(dir, 'soltar', l.id, '--rotina', 'linha');
  assert.notEqual(parcial.status, 0);
  assert.equal(registro(dir, l.id).estado, 'em-sessao');
  // a própria sessão solta
  const propria = cli(dir, 'soltar', l.id, ...de('linha', ' s1 '));
  assert.deepEqual([propria.status, propria.stdout.startsWith('solta: ')], [0, true], propria.stdout + propria.stderr);
  assert.deepEqual([registro(dir, l.id).estado, registro(dir, l.id).posse], ['aberta', undefined]);
  // sem posse: segue dizendo, com ou sem identidade
  assert.match(cli(dir, 'soltar', l.id, ...de('linha', 's1')).stdout, /^sem posse: /);
  assert.match(cli(dir, 'soltar', l.id).stdout, /^sem posse: /);
  // sem identidade solta qualquer posse: o uso do dono ou do maestro, a mão
  assert.equal(cli(dir, 'tomar', l.id, ...de('outra', 'x')).status, 0);
  assert.match(cli(dir, 'soltar', l.id).stdout, /^solta: /);
});

test('f02f: o ok do dono recomeça a conta de 3 também quando a ida ao dono não foi pelo teto', () => {
  const dir = nova();
  const l = adicionar(base, dir, horas(-72));
  gastar(dir, l.id, TETO_DESPACHOS, horas(-60));
  // a parada veio do motor (limite, fork, triagem): a lacuna foi a com-dono sem passar pelo teto da caixa
  mudar(l.id, { estado: 'com-dono', destino: 'tentativa 3 de 3 no motor' }, dir, horas(-50));
  assert.equal(registro(dir, l.id).tetoBase, undefined);
  // o ok do dono: a conta recomeça, e a 4ª sessão (a primeira depois do ok) cabe
  mudar(l.id, { estado: 'aberta', destino: 'dono: pode refazer' }, dir, horas(-49));
  assert.deepEqual([registro(dir, l.id).despachos, registro(dir, l.id).tetoBase], [3, 3]);
  gastar(dir, l.id, TETO_DESPACHOS, horas(-40));
  assert.equal(registro(dir, l.id).despachos, 6);
  assert.throws(() => tomar(l.id, linhaT3('sessão 7'), dir, T0), recusa(4, /teto de tentativas/));
  // o ok que reabre como em-pr também recomeça
  mudar(l.id, { estado: 'em-pr', destino: 'dono: segue no PR', pr: '40' }, dir, horas(-5));
  assert.equal(registro(dir, l.id).tetoBase, 6);
  // um com-dono que vai e volta sem ter passado de 3 não perde o que já gastou antes da última ida
  const dir2 = nova();
  const k = adicionar(base, dir2, horas(-72));
  gastar(dir2, k.id, 2, horas(-60));
  mudar(k.id, { estado: 'com-dono', destino: 'fork: pergunta' }, dir2, horas(-50));
  mudar(k.id, { estado: 'aberta', destino: 'dono: respondido' }, dir2, horas(-49));
  gastar(dir2, k.id, TETO_DESPACHOS, horas(-40));
  assert.equal(registro(dir2, k.id).despachos, 5);
  assert.throws(() => tomar(k.id, linhaT3('sessão 4'), dir2, T0), recusa(4, /teto de tentativas/));
});

test('f02f/M2: ida ao dono fora do teto, depois de uma ida pelo teto e de correções, e devolução: a base é a da última ida', () => {
  const dir = nova();
  const l = adicionar(base, dir, horas(-200));
  // 1ª ida: pelo teto (3 sessões, a 4ª para). O dono devolve.
  gastar(dir, l.id, TETO_DESPACHOS, horas(-190));
  assert.throws(() => tomar(l.id, linhaT3('sessão 4'), dir, horas(-180)), recusa(4, /teto de tentativas/));
  mudar(l.id, { estado: 'aberta', destino: 'dono: pode tentar de novo' }, dir, horas(-170));
  // uma sessão, o PR, duas rodadas de correção (contam no teto do PR, não no da lacuna)
  tomar(l.id, linhaT3('sessão 5'), dir, horas(-160));
  mudar(l.id, { estado: 'em-pr', destino: 'PR #50 aberto', pr: '50' }, dir, horas(-159));
  for (const [k, h] of [[1, -150], [2, -140]]) { tomar(l.id, linhaT3(`rodada ${k}`, { correcao: true }), dir, horas(h)); soltar(l.id, dir, horas(h + 1)); }
  assert.deepEqual([registro(dir, l.id).despachos, sessoesDe(registro(dir, l.id))], [6, 4]);
  // 2ª ida: fora do teto (fork do motor). O dono devolve: a conta recomeça aqui, com as correções já descontadas
  mudar(l.id, { estado: 'com-dono', destino: 'fork: pergunta ao dono' }, dir, horas(-130));
  mudar(l.id, { estado: 'aberta', destino: 'dono: respondido' }, dir, horas(-120));
  assert.equal(registro(dir, l.id).tetoBase, 6);
  gastar(dir, l.id, TETO_DESPACHOS, horas(-110));
  assert.equal(registro(dir, l.id).despachos, 9);
  assert.throws(() => tomar(l.id, linhaT3('sessão 9'), dir, T0), recusa(4, /teto de tentativas/));
  assert.deepEqual([registro(dir, l.id).estado, registro(dir, l.id).tetoBase], ['com-dono', 9]);
});

test('M4: correção sobre lacuna que já gastou as 3 sessões não vai ao dono — o teto da correção é o do PR', () => {
  const dir = nova();
  const l = adicionar(base, dir, horas(-72));
  gastar(dir, l.id, 2, horas(-60));
  tomar(l.id, linhaT3('sessão 3'), dir, horas(-50));
  mudar(l.id, { estado: 'em-pr', destino: 'PR #31 aberto', pr: '31' }, dir, horas(-49));
  for (const [k, h] of [[1, -40], [2, -30], [3, -20], [4, -10]]) {
    const { l: r } = tomar(l.id, linhaT3(`rodada ${k}`, { correcao: true }), dir, horas(h));
    assert.deepEqual([r.estado, sessoesDe(r)], ['em-pr', 3]);
    soltar(l.id, dir, horas(h + 1));
  }
  assert.equal(registro(dir, l.id).despachos, 7);
});

test('M4: sessão cujo nome começa por "correção " é despacho a sessão — o que faz a correção é o estado em-pr, não o texto', () => {
  const dir = nova();
  const l = adicionar(base, dir, horas(-72));
  const abrir = (i, h) => tomar(l.id, linhaT3(`correção ${l.id} tentativa ${i}`), dir, horas(h));
  for (const [i, h] of [[1, -60], [2, -58], [3, -56]]) { abrir(i, h); soltar(l.id, dir, horas(h + 1)); }
  assert.equal(sessoesDe(registro(dir, l.id)), 3);
  assert.throws(() => abrir(4, -54), recusa(4, /teto de tentativas/));
  assert.deepEqual([registro(dir, l.id).estado, registro(dir, l.id).tetoBase], ['com-dono', 3]);
  // a base do teto lê o mesmo predicado: devolvida pelo dono, cabem 3 sessões e a 4ª para de novo
  mudar(l.id, { estado: 'aberta', destino: 'dono: pode tentar de novo' }, dir, horas(-52));
  for (const [i, h] of [[5, -50], [6, -48], [7, -46]]) { abrir(i, h); soltar(l.id, dir, horas(h + 1)); }
  assert.throws(() => abrir(8, -44), recusa(4, /teto de tentativas/));
  // regravar o destino da própria posse com o texto da marca não é outro despacho nem derruba a posse
  const v = adicionar({ ...base, local: 'v.ts:1' }, dir, horas(-72));
  const { posse } = tomar(v.id, linhaT3('correção X'), dir, horas(-2));
  mudar(v.id, { estado: 'em-sessao', destino: 't3/linha: correção X · rodando', sessao: 'correção X' }, dir, horas(-1));
  assert.equal(despachosDe(registro(dir, v.id)), 1);
  assert.equal(posseDe(registro(dir, v.id), dir, T0)?.desde, posse.desde);
});

test('M4 compatibilidade: sem o campo, despachos vem do histórico; despacho de cópia antiga (que não mexe no campo) também conta', () => {
  const dir = nova();
  const l = adicionar(base, dir, horas(-72));
  const reg = registro(dir, l.id);
  assert.deepEqual([reg.despachos, despachosDe(reg)], [undefined, 0]);
  // duas idas a em-sessao gravadas por cópia antiga (sem campo `despachos`), a lacuna de volta em aberta
  for (const h of [-60, -40]) {
    reg.historico.push({ em: horas(h).toISOString(), estado: 'em-sessao', destino: 'sessão do maestro' });
    reg.historico.push({ em: horas(h + 1).toISOString(), estado: 'aberta', destino: 'PR fechado sem merge' });
  }
  regravar(dir, reg);
  assert.equal(despachosDe(registro(dir, l.id)), 2);
  assert.equal(tomar(l.id, linhaT3('terceira'), dir, horas(-30)).l.despachos, 3, 'o campo nasce do histórico + 1');
  soltar(l.id, dir, horas(-29));
  assert.throws(() => tomar(l.id, linhaT3('quarta'), dir, horas(-28)), recusa(4, /teto/));
  // campo atrás do histórico (cópia antiga despachou depois do tomar): vale o maior
  const v = adicionar({ ...base, local: 'v.ts:1' }, dir, horas(-72));
  tomar(v.id, linhaT3('s1'), dir, horas(-60));
  const rv = registro(dir, v.id);
  rv.historico.push({ em: horas(-50).toISOString(), estado: 'aberta', destino: 'voltou' });
  rv.historico.push({ em: horas(-49).toISOString(), estado: 'em-sessao', destino: 'sessão v9' });
  regravar(dir, rv);
  assert.deepEqual([registro(dir, v.id).despachos, despachosDe(registro(dir, v.id))], [1, 2]);
});

test('M4 pulso --rotina: SESSOES HOJE conta os despachos do dia da rotina nas duas ferramentas, e a devolução não desconta', () => {
  const dir = nova();
  // horas locais do mesmo dia, para a conta não depender do fuso de quem roda
  const dia = (h, m = 0, d = 2) => new Date(2026, 11, d, h, m, 0);
  const ids = Array.from({ length: 6 }, (_, k) => adicionar({ ...base, local: `p${k}.ts:1` }, dir, dia(8, 0, 1)).id);
  tomar(ids[0], linhaT3('a'), dir, dia(0, 30));
  tomar(ids[1], linhaT3('b'), dir, dia(0, 31));
  tomar(ids[2], { ferramenta: 'desktop', rotina: 'linha', sessao: 'c' }, dir, dia(0, 32));
  tomar(ids[3], { ferramenta: 'desktop', rotina: 'maestro', sessao: 'd' }, dir, dia(0, 33));
  tomar(ids[4], linhaT3('ontem'), dir, dia(23, 0, 1));
  // correção de hoje sobre PR que já existe também é sessão aberta
  mudar(ids[5], { estado: 'em-pr', destino: 'PR #40 aberto', pr: '40' }, dir, dia(9, 0, 1));
  tomar(ids[5], linhaT3('rodada 1', { correcao: true }), dir, dia(0, 34));
  assert.equal(pulso(dir, dia(1, 0)).sessoesHoje, null, 'sem --rotina não há conta');
  assert.deepEqual(['linha', 'maestro', 'integrador'].map((rotina) => pulso(dir, dia(1, 0), { rotina }).sessoesHoje), [4, 1, 0]);
  // 12 h depois as posses venceram e voltam à fila: a conta do dia segue a mesma
  const r = sincronizar(dir, { prs: new Map([['40', { state: 'OPEN' }]]), arquivosDoPr: () => [], agora: dia(13, 0) });
  assert.equal(r.devolvidas.length, 6);
  assert.deepEqual(['linha', 'maestro'].map((rotina) => pulso(dir, dia(13, 0), { rotina }).sessoesHoje), [4, 1]);
  assert.deepEqual(ids.map((id) => despachosDe(registro(dir, id))), [1, 1, 1, 1, 1, 1]);
  assert.equal(pulso(dir, dia(1, 0, 3), { rotina: 'linha' }).sessoesHoje, 0, 'no dia seguinte a conta recomeça');
  // CLI: a linha sai só com --rotina, no formato do BRIEF §4
  const d2 = nova();
  for (const k of [1, 2]) {
    const id = /na caixa: (L-\S+)/.exec(cli(d2, ...ADD, '--local', `q${k}.ts:1`).stdout)[1];
    assert.equal(cli(d2, 'tomar', id, '--ferramenta', 't3', '--rotina', 'linha', '--sessao', `s${k}`).status, 0);
  }
  assert.match(cli(d2, 'pulso', '--rotina', 'linha').stdout, /^SESSOES HOJE 2\/8$/m);
  assert.match(cli(d2, 'pulso', '--rotina', 'maestro').stdout, /^SESSOES HOJE 0\/8$/m);
  assert.doesNotMatch(cli(d2, 'pulso').stdout, /SESSOES HOJE/);
  assert.equal(cli(d2, 'pulso', '--rotina').status, 1);
});

// ── M5: fila do lote no pulso (D-2026-12-02 §3) ──────────────────────────────────────────────────────────────────────
// escreve um arquivo da fila do dono no formato da skill fila-do-dono e devolve a pasta
const fila = (dir, nome, cabs) => {
  const t = join(dir, 'turno');
  mkdirSync(t, { recursive: true });
  writeFileSync(join(t, nome), `# Fila do dono\r\n\r\n${cabs.map((c) => `## ${c}\r\n- contexto: x\r\n- recomendada: y\r\n`).join('\r\n')}`);
  return t;
};
const item = (alvo, quando = 'em 19:13', tipo = 'aprovar-merge') => `${tipo} · ${alvo} · título do PR · aberto por estado-do-pr ${quando} · grau verificado`;
const resumo = (r) => [r.n, r.dias, r.soDrena];

test('M5 lote: conta os aprovar-merge abertos, acha o mais velho e só drena com mais de 5 itens ou mais velho há mais de 2 dias', () => {
  const D = (d, h = 12, m = 0) => new Date(2026, 11, d, h, m);   // hora local, como a fila escreve
  const dir = nova();
  assert.deepEqual(lote(join(dir, 'turno'), D(2)), { n: 0, limite: 5, maisVelho: null, dias: 0, soDrena: false, itens: [] }, 'sem pasta: fila vazia');
  const t = fila(dir, 'dono-2026-12-01.md', [
    item('#1'), item('#2'), item('#3', 'em 02:57 de 02/12'),
    item('#9', 'em 08:00', 'fork'), item('L-20261201-000000-aaaa', 'em 07:00', 'outro'),
    'RESOLVIDO 2026-12-01 · aprovar-merge · #7 · já entrou · aberto por estado-do-pr em 10:00 · grau verificado',
  ]);
  writeFileSync(join(t, 'maestro-2026-12-01.md'), `## ${item('#50')}\n`);   // outro arquivo da pasta não é a fila do dono
  let r = lote(t, D(2));
  assert.deepEqual(resumo(r), [3, 0, false]);
  assert.deepEqual(r.itens.map((i) => [i.alvo, i.desde, i.arquivo]), [
    ['#1', D(1, 19, 13).toISOString(), 'dono-2026-12-01.md'], ['#2', D(1, 19, 13).toISOString(), 'dono-2026-12-01.md'],
    ['#3', D(2, 2, 57).toISOString(), 'dono-2026-12-01.md'],
  ]);
  assert.equal(r.maisVelho, D(1, 19, 13).toISOString());
  // 5 abertos ainda despacha; o mesmo alvo em dois arquivos conta uma vez, pelo mais velho; o 6º vira só drena
  fila(dir, 'dono-2026-12-02.md', [item('#4', 'em 09:00'), item('#5', 'em 09:00'), item('#1', 'em 09:30')]);
  r = lote(t, D(2));
  assert.deepEqual([...resumo(r), r.itens.find((i) => i.alvo === '#1').arquivo], [5, 0, false, 'dono-2026-12-01.md']);
  fila(dir, 'dono-2026-12-02.md', [item('#4', 'em 09:00'), item('#5', 'em 09:00'), item('#1', 'em 09:30'), item('#6', 'em 10:00')]);
  assert.deepEqual(resumo(lote(t, D(2))), [6, 0, true]);
  // idade: 2 dias exatos ainda despacha; passou de 2 dias, só drena, mesmo com 1 item
  const d2 = nova();
  const t2 = fila(d2, 'dono-2026-12-01.md', [item('#1')]);
  assert.deepEqual(resumo(lote(t2, D(3, 19, 13))), [1, 2, false]);
  assert.deepEqual(resumo(lote(t2, D(3, 19, 14))), [1, 2, true]);
  assert.deepEqual(resumo(lote(t2, D(5))), [1, 3, true]);
  // RESOLVIDO escrito em arquivo posterior fecha o item aberto no anterior
  fila(d2, 'dono-2026-12-03.md', ['RESOLVIDO 2026-12-03 · aprovar-merge · #1 · mergeado · aberto por estado-do-pr em 20:00 · grau verificado']);
  assert.deepEqual(resumo(lote(t2, D(5))), [0, 0, false]);
  // "de 01/01" num arquivo de 31/12 é do ano seguinte
  const d3 = nova();
  const t3 = fila(d3, 'dono-2026-12-31.md', [item('#8', 'em 01:00 de 01/01')]);
  assert.equal(lote(t3, new Date(2027, 0, 1, 2, 0)).itens[0].desde, new Date(2027, 0, 1, 1, 0).toISOString());
  // a pasta: ao lado da caixa do repositório; dentro da caixa quando ela foi trocada (teste), para não ler a fila real
  assert.equal(pastaTurno(join(dir, '.git', 'lacunas')), join(dir, '.git', 'turno'));
  assert.equal(pastaTurno(dir), join(dir, 'turno'));
  assert.deepEqual(resumo(pulso(dir, D(2)).lote), [6, 0, true], 'o pulso traz a fila da caixa que ele lê');
});

test('M5 CLI (BRIEF §4): pulso acrescenta a linha LOTE, sempre, depois da linha da caixa; SESSOES HOJE vem depois dela', () => {
  const dir = nova();
  const linhas = (...args) => cli(dir, 'pulso', ...args).stdout.trim().split(/\r?\n/);
  assert.match(linhas()[0], /^caixa principal: /);
  assert.deepEqual(linhas().slice(1), ['LOTE 0/5 · mais velho 0 d · ABERTO']);
  const hoje = new Date();
  const nome = (d) => `dono-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.md`;
  fila(dir, nome(hoje), Array.from({ length: 6 }, (_, k) => item(`#${k + 1}`, 'em 00:00')));
  assert.deepEqual(linhas('--rotina', 'linha').slice(1), ['LOTE 6/5 · mais velho 0 d · SO-DRENA', 'SESSOES HOJE 0/8']);
  // um item só, aberto há 3 dias: a idade sozinha manda drenar
  const d2 = nova();
  const tresDias = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - 3);
  const t2 = fila(d2, nome(tresDias), [item('#1', 'em 00:00')]);
  assert.deepEqual(cli(d2, 'pulso').stdout.trim().split(/\r?\n/).slice(1), ['LOTE 1/5 · mais velho 3 d · SO-DRENA']);
  // $LUMINARIS_TURNO_DIR troca a pasta
  const r = spawnSync('node', [script, 'pulso'], { env: { ...envDe(dir), LUMINARIS_TURNO_DIR: t2 }, encoding: 'utf8' });
  assert.match(r.stdout, /^LOTE 1\/5 · mais velho 3 d · SO-DRENA$/m);
});

// ── M7: cópia velha não toma nem muda estado (BRIEF LINHA-CUSTO-TRAVA-LOTE §3) ───────────────────────────────────────
test('M7 CLI: script atrás da cópia global recusa tomar e set (sai com 1, nada gravado); ler, add e soltar seguem; cópia atrás segue só aviso', () => {
  const dir = nova();
  const tools = nova();
  const global = join(tools, 'lacunas.mjs');
  const rodar = (...args) => spawnSync('node', [script, ...args], { env: { ...process.env, LUMINARIS_LACUNAS_DIR: dir, LACUNAS_TOOLS_DIR: tools }, encoding: 'utf8' });
  const TOMAR = ['--ferramenta', 't3', '--rotina', 'linha', '--sessao', 's1'];
  // sem cópia global: tudo roda
  const id = /na caixa: (L-\S+)/.exec(rodar(...ADD, '--local', 'm7.ts:1').stdout)[1];
  const outra = /na caixa: (L-\S+)/.exec(rodar(...ADD, '--local', 'm7b.ts:1').stdout)[1];
  assert.equal(rodar('tomar', outra, ...TOMAR).status, 0);
  // cópia global uma versão à frente: este script é a cópia velha
  writeFileSync(global, `export const VERSAO = ${VERSAO + 1};\n`);
  const antes = readFileSync(join(dir, `${id}.json`), 'utf8');
  const t = rodar('tomar', id, ...TOMAR);
  assert.deepEqual([t.status, t.stdout], [1, '']);
  assert.match(t.stderr, new RegExp(`^RECUSADO cópia velha: este script está na v${VERSAO} e a cópia global \\(.*lacunas\\.mjs\\) na v${VERSAO + 1} — \`tomar\` só roda na versão mais nova`));
  const s = rodar('set', id, '--estado', 'com-dono', '--destino', 'x');
  assert.deepEqual([s.status, s.stdout], [1, '']);
  assert.match(s.stderr, /^RECUSADO cópia velha: .* `set` só roda na versão mais nova/);
  assert.equal(readFileSync(join(dir, `${id}.json`), 'utf8'), antes, 'a recusa não grava');
  assert.deepEqual(travasDe(dir, id), [], 'nem cria trava');
  // o que não disputa posse nem muda estado por conta própria segue rodando
  for (const args of [['list'], ['show', id], ['pulso'], ['soltar', outra], [...ADD, '--local', 'm7c.ts:1']]) {
    assert.equal(rodar(...args).status, 0, args[0]);
  }
  assert.equal(registro(dir, outra).estado, 'aberta');
  // mesma versão, ou cópia global atrás (o aviso de antes): não recusa
  for (const [v, aviso] of [[VERSAO, false], [VERSAO - 1, true]]) {
    writeFileSync(global, `export const VERSAO = ${v};\n`);
    const r = rodar('tomar', id, ...TOMAR);
    assert.equal(r.status, 0, `v${v}`);
    assert.equal(/lacunas\.mjs instalar/.test(r.stderr), aviso);
    assert.equal(rodar('soltar', id).status, 0);
  }
  // a cópia global rodando ela mesma nunca se recusa
  const copia = instalar(tools);
  const g = spawnSync('node', [copia, 'tomar', id, ...TOMAR], { env: { ...process.env, LUMINARIS_LACUNAS_DIR: dir, LACUNAS_TOOLS_DIR: tools }, encoding: 'utf8' });
  assert.deepEqual([g.status, g.stderr], [0, '']);
});

// ── Grupo lacunas.mjs, dreno de 12/12 (BRIEF docs/operating-manual/LACUNAS-MJS-GRUPO-12-12-brief.md) ─────────────────

test('aa18: gh pr diff com HTTP 406 (PR > 300 arquivos) cai na API de arquivos paginada; outro erro sobe', () => {
  const chamadas = [];
  const erro406 = Object.assign(new Error('Command failed: gh pr diff 1384 --name-only'),
    { stderr: 'could not find pull request diff: HTTP 406: Sorry, the diff exceeded the maximum number of files (300).' });
  const gh = (args) => {
    chamadas.push(args.join(' '));
    if (args[0] === 'pr') throw erro406;
    return 'server/a.ts\nscripts/lacunas.mjs\n';
  };
  assert.deepEqual(arquivosDoPrPorGh('1384', gh), ['server/a.ts', 'scripts/lacunas.mjs']);
  assert.deepEqual(chamadas, ['pr diff 1384 --name-only', 'api --paginate repos/{owner}/{repo}/pulls/1384/files --jq .[].filename']);
  // PR pequeno: só o diff, sem a API
  assert.deepEqual(arquivosDoPrPorGh('7', () => 'a.ts\r\nb.ts\r\n'), ['a.ts', 'b.ts']);
  // erro que não é o 406 continua derrubando o comando (ruidoso)
  const outro = () => { throw Object.assign(new Error('gh: HTTP 401: Bad credentials'), { stderr: 'HTTP 401' }); };
  assert.throws(() => arquivosDoPrPorGh('8', outro), /401/);
});

test('1471: PR mergeado em integration/* não resolve até chegar à main; em-sessao sobe a em-pr; chegada pela ancestralidade ou pela citação resolve', () => {
  const dir = nova();
  const a = adicionar({ ...base, local: 'a.ts:1' }, dir);
  const b = adicionar({ ...base, local: 'b.ts:1' }, dir);
  const c = adicionar({ ...base, local: 'c.ts:1' }, dir);
  mudar(a.id, { estado: 'em-pr', destino: 'PR #1515', pr: '1515' }, dir);
  despachar(dir, b.id);
  mudar(b.id, { estado: 'em-sessao', destino: 'regrava', pr: '1516', sessao: 's' }, dir);
  mudar(c.id, { estado: 'em-pr', destino: 'PR #1517', pr: '1517' }, dir);
  const nasc = adicionar({ ...base, local: 'n.ts:1', pr: '1515' }, dir);   // aberta com o pr de nascença: fica de fora
  const ramo = (n) => ({ state: 'MERGED', mergedAt: '2026-12-03', baseRefName: 'integration/harness', mergeCommit: { oid: `sha${n}` } });
  const prs = new Map([['1515', ramo(1515)], ['1516', ramo(1516)], ['1517', ramo(1517)]]);
  const arquivosDoPr = () => ['a.ts', 'b.ts', 'c.ts'];
  const r = sincronizar(dir, { prs, arquivosDoPr });
  assert.deepEqual(r.resolvidas, []);
  assert.deepEqual(r.foraDaMain.map((x) => [x.id, x.pr, x.base]).sort(), [[a.id, '1515', 'integration/harness'], [b.id, '1516', 'integration/harness'], [c.id, '1517', 'integration/harness']].sort());
  assert.deepEqual([registro(dir, a.id).estado, registro(dir, b.id).estado, registro(dir, c.id).estado], ['em-pr', 'em-pr', 'em-pr']);
  assert.match(registro(dir, b.id).destino, /^PR #1516 mergeado em integration\/harness, fora da main/);
  // a integração chega: 1515 por ancestralidade do merge, 1517 pela citação no commit de integração; 1516 continua fora
  const r2 = sincronizar(dir, { prs, arquivosDoPr, integrados: new Set(['1517']), chegouNaMain: (n) => n === '1515' });
  assert.deepEqual(r2.resolvidas.sort(), [a.id, c.id].sort());
  assert.match(registro(dir, a.id).destino, /^PR #1515 mergeado em integration\/harness e já na main em 2026-12-03/);
  assert.deepEqual(r2.foraDaMain.map((x) => x.id), [b.id]);
  assert.equal(registro(dir, nasc.id).estado, 'aberta');
  assert.ok(r2.conferir.some((x) => x.id === nasc.id), 'chegou à main: a aberta vai a conferir, como antes');
  // base = principal (ou lista sem baseRefName): resolve como antes
  const r3 = sincronizar(dir, { prs: new Map([['1516', { state: 'MERGED', mergedAt: '2026-12-04', baseRefName: 'master' }]]), arquivosDoPr, principal: 'master' });
  assert.deepEqual(r3.resolvidas, [b.id]);
});

test('cc5b: com-dono com PR de correção resolve quando o PR mergeia na main; com pr só de nascença, aberto, fechado ou em branch longa, nada muda', () => {
  const dir = nova();
  const a = adicionar({ ...base, local: 'a.ts:1' }, dir);
  const b = adicionar({ ...base, local: 'b.ts:1', pr: '40' }, dir);   // pr de nascença
  const c = adicionar({ ...base, local: 'c.ts:1' }, dir);
  for (const [l, pr] of [[a, '30'], [c, '31']]) {
    mudar(l.id, { estado: 'em-pr', destino: `PR #${pr}`, pr }, dir);
    mudar(l.id, { estado: 'com-dono', destino: 'teto de tentativas (3): 3 despachos a sessão sem fechar a lacuna' }, dir);
  }
  mudar(b.id, { estado: 'com-dono', destino: 'fork: pergunta única do dia' }, dir);
  const arquivosDoPr = () => ['a.ts', 'b.ts', 'c.ts'];
  for (const st of [{ state: 'OPEN' }, { state: 'CLOSED' }, { state: 'MERGED', baseRefName: 'integration/x' }]) {
    const r = sincronizar(dir, { prs: new Map([['30', st], ['31', st], ['40', st]]), arquivosDoPr });
    assert.deepEqual([r.resolvidas, r.reabertas, r.conferir], [[], [], []], JSON.stringify(st));
    assert.deepEqual([a, b, c].map((l) => registro(dir, l.id).estado), ['com-dono', 'com-dono', 'com-dono']);
  }
  const m = { state: 'MERGED', mergedAt: new Date(Date.now() + 1000).toISOString(), baseRefName: 'main' };   // depois da ida ao dono
  const r = sincronizar(dir, { prs: new Map([['30', m], ['31', m], ['40', m]]), arquivosDoPr: (n) => (n === '31' ? ['outro.ts'] : arquivosDoPr()) });
  assert.deepEqual(r.resolvidas, [a.id]);
  assert.deepEqual(r.conferir.map((x) => x.id), [c.id], 'mergeado sem tocar o arquivo: conferir');
  assert.deepEqual([a, b, c].map((l) => registro(dir, l.id).estado), ['resolvida', 'com-dono', 'com-dono']);
});

test('8fb0: com-dono que foi ao dono depois do merge espera a resposta; a que já esperava resolve, mesmo com o destino regravado', () => {
  const dir = nova();
  const as = (h) => new Date(`2026-12-17T${h}:00.000Z`);
  const m = { state: 'MERGED', mergedAt: '2026-12-17T12:00:00Z', baseRefName: 'main' };
  const [antes, depois] = ['a.ts:1', 'b.ts:1'].map((local) => adicionar({ ...base, local }, dir));
  for (const l of [antes, depois]) mudar(l.id, { estado: 'em-pr', destino: 'PR #30', pr: '30' }, dir, as('10:00'));
  mudar(antes.id, { estado: 'com-dono', destino: 'teto' }, dir, as('11:00'));
  mudar(antes.id, { estado: 'com-dono', destino: 'teto, com contexto' }, dir, as('13:00'));
  mudar(depois.id, { estado: 'com-dono', destino: 'E2E vermelho' }, dir, as('13:00'));
  const r = sincronizar(dir, { prs: new Map([['30', m]]), arquivosDoPr: () => ['a.ts', 'b.ts'], agora: as('14:00') });
  assert.deepEqual([r.resolvidas, r.conferir], [[antes.id], []]);
  assert.equal(registro(dir, depois.id).estado, 'com-dono');
});

test('8fb0: set aberta --sem-pr tira o PR antigo do registro e o guarda no histórico; fora de aberta, ou com --pr, é erro', () => {
  const dir = nova();
  const l = adicionar(base, dir);
  mudar(l.id, { estado: 'em-pr', destino: 'PR #30', pr: '30' }, dir);
  assert.throws(() => mudar(l.id, { estado: 'em-pr', destino: 'x', semPr: true }, dir), /--sem-pr só vale/);
  assert.throws(() => mudar(l.id, { estado: 'aberta', destino: 'x', pr: '31', semPr: true }, dir), /--sem-pr só vale/);
  assert.equal(registro(dir, l.id).pr, '30');
  mudar(l.id, { estado: 'aberta', destino: 'correção nova', semPr: true }, dir);
  const lida = registro(dir, l.id);
  assert.deepEqual([lida.estado, lida.pr, lida.historico.at(-2).pr, lida.historico.at(-1).pr], ['aberta', '', '30', undefined]);
});

test('8d63: mudar e classificar em dois processos na mesma lacuna não perdem escrita; trava velha não prende; a trava sai no fim', async () => {
  const dir = nova();
  const l = adicionar(base, dir);
  const N = 15;
  const lib = new URL('./lacunas.mjs', import.meta.url).href;
  const corpo = (acao) => `import { mudar, classificar } from ${JSON.stringify(lib)};
    const dir = ${JSON.stringify(dir)}, id = ${JSON.stringify(l.id)};
    for (let i = 0; i < ${N}; i++) ${acao}`;
  const rodar = (codigo) => new Promise((ok, falha) => {
    const p = spawn(process.execPath, ['--input-type=module', '-e', codigo], { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    p.stderr.on('data', (d) => { err += d; });
    p.on('exit', (c) => (c === 0 ? ok() : falha(new Error(`saiu com ${c}: ${err}`))));
  });
  await Promise.all([
    rodar(corpo("mudar(id, { estado: 'aberta', destino: 'destino ' + i }, dir);")),
    rodar(corpo("classificar(id, { motivo: 'motivo ' + i, exposicao: i % 2 ? 'E1' : 'E2' }, dir);")),
  ]);
  const r = registro(dir, l.id);
  assert.equal(r.historico.length, 1 + N, 'toda entrada do mudar ficou');
  assert.equal(r.classificacoes.length, N, 'toda classificação ficou');
  assert.deepEqual(readdirSync(dir).filter((n) => n.endsWith('.trava')), [], 'nenhuma trava sobrou');
  // trava de processo que morreu (mais velha que o limite) sai; trava viva de outro faz esperar e, no fim, falhar
  const trava = join(dir, `${l.id}.trava`);
  writeFileSync(trava, 'morto');
  const velho = new Date(Date.now() - 60_000);
  utimesSync(trava, velho, velho);
  assert.equal(mudar(l.id, { estado: 'aberta', destino: 'depois da trava velha' }, dir).destino, 'depois da trava velha');
  writeFileSync(trava, 'vivo');
  assert.throws(() => comTrava(dir, l.id, () => 1, { esperaMs: 50 }), /trava do registro .* ocupada/);
  assert.equal(comTrava(dir, l.id, () => comTrava(dir, l.id, () => 'reentrante'), { velhaMs: 0 }), 'reentrante');
});

test('dff4: classe gate exige --destrava humano ou externo; gate automático é recusado; triar leva o texto ao destino', () => {
  const dir = nova();
  const gate = { ...base, classe: 'gate', gravidade: undefined, impacto: 'G2' };
  assert.throws(() => adicionar({ ...gate, local: 'g1.ts:1' }, dir), /classe gate exige --destrava/);
  for (const auto of ['CI', 'teste core-boundary.test.ts', 'check:arch do #1380', 'vitest de data', 'tsc']) {
    assert.throws(() => adicionar({ ...gate, local: 'g1.ts:1', destrava: auto }, dir), /gate automático/, auto);
  }
  assert.equal(listar(dir).length, 0, 'nada entrou');
  const g = adicionar({ ...gate, local: 'g1.ts:1', destrava: 'contador: parecer do Anexo III' }, dir);
  assert.equal(g.destrava, 'contador: parecer do Anexo III');
  // set --classe gate pede o mesmo; fork respondido que vira gate leva o destrava
  const f = adicionar({ ...base, local: 'f.ts:1', classe: 'fork', gravidade: undefined, impacto: 'G3' }, dir);
  assert.throws(() => mudar(f.id, { estado: 'aberta', destino: 'dono: é gate', classe: 'gate' }, dir), /--destrava/);
  assert.equal(mudar(f.id, { estado: 'aberta', destino: 'dono: é gate', classe: 'gate', destrava: 'SEFAZ homologação' }, dir).destrava, 'SEFAZ homologação');
  const t = Object.fromEntries(triar(dir).map((x) => [x.id, x.destino]));
  assert.match(t[g.id], /^gate humano ou dado externo \(contador: parecer do Anexo III\)/);
  assert.match(t[f.id], /\(SEFAZ homologação\)/);
  // gate legado (sem o campo) segue ao dono, com o aviso
  const legado = adicionar({ ...gate, local: 'leg.ts:1', destrava: 'x' }, dir);
  const reg = registro(dir, legado.id); delete reg.destrava;
  writeFileSync(join(dir, `${legado.id}.json`), JSON.stringify(reg));
  assert.match(triar(dir).find((x) => x.id === legado.id).destino, /sem --destrava: confira se não é gate automático/);
  // A1: set de lacuna que JÁ é gate também valida e grava --destrava (o legado ganha o campo; "CI" é recusado)
  assert.throws(() => mudar(legado.id, { estado: 'aberta', destino: 'dono: confere', classe: 'gate', destrava: 'CI' }, dir), /gate automático/);
  assert.throws(() => mudar(legado.id, { estado: 'aberta', destino: 'dono: confere', classe: 'gate' }, dir), /--destrava/);
  assert.equal(registro(dir, legado.id).destrava, undefined, 'recusa não grava');
  assert.equal(mudar(legado.id, { estado: 'aberta', destino: 'dono: confere', classe: 'gate', destrava: 'contador' }, dir).destrava, 'contador');
  assert.equal(registro(dir, legado.id).destrava, 'contador', 'gravado em disco');
  assert.equal(mudar(legado.id, { estado: 'aberta', destino: 'dono: confere de novo', destrava: 'RFB: parecer' }, dir).destrava, 'RFB: parecer', 'sem --classe, em lacuna gate');
  // --destrava em lacuna que não é gate é erro, não parâmetro ignorado
  const naoGate = adicionar({ ...base, local: 'ng.ts:1' }, dir);
  assert.throws(() => mudar(naoGate.id, { estado: 'aberta', destino: 'x', destrava: 'contador' }, dir), /--destrava só vale para classe gate/);
  assert.equal(validarDestrava('  dono: assinatura do runbook B-4 '), 'dono: assinatura do runbook B-4');
});

test('23fa: cópia global na mesma VERSAO e com conteúdo diferente avisa (sem falhar); cópia igual não; o limits.json entra na impressão', () => {
  const dir = nova();
  const tools = nova();
  const env = { ...process.env, LUMINARIS_LACUNAS_DIR: dir, LACUNAS_TOOLS_DIR: tools };
  const list = () => spawnSync('node', [script, 'list'], { env, encoding: 'utf8' });
  instalar(tools);
  assert.deepEqual([list().status, list().stderr], [0, ''], 'cópia igual: sem aviso');
  writeFileSync(join(tools, 'lacunas.mjs'), `${readFileSync(script, 'utf8')}\n// teto mudado sem subir VERSAO\n`);
  const r = list();
  assert.equal(r.status, 0);
  assert.match(r.stderr, new RegExp(`mesma v${VERSAO} com conteúdo diferente`));
  // CRLF × LF não é diferença
  writeFileSync(join(tools, 'lacunas.mjs'), readFileSync(script, 'utf8').replace(/\r?\n/g, '\r\n'));
  assert.equal(list().stderr, '');
  // limits.json: no repositório, ../harness/limits.json; na cópia, ao lado
  const repo = nova();
  mkdirSync(join(repo, 'scripts')); mkdirSync(join(repo, 'harness'));
  writeFileSync(join(repo, 'scripts', 'lacunas.mjs'), 'export const VERSAO = 1;\n');
  const sem = impressaoDe(join(repo, 'scripts', 'lacunas.mjs'));
  writeFileSync(join(repo, 'harness', 'limits.json'), '{"despachos_max":3}');
  const com3 = impressaoDe(join(repo, 'scripts', 'lacunas.mjs'));
  writeFileSync(join(repo, 'harness', 'limits.json'), '{"despachos_max":4}');
  const com4 = impressaoDe(join(repo, 'scripts', 'lacunas.mjs'));
  assert.equal(new Set([sem, com3, com4]).size, 3);
  const copia = nova();
  writeFileSync(join(copia, 'lacunas.mjs'), 'export const VERSAO = 1;\n');
  writeFileSync(join(copia, 'limits.json'), '{"despachos_max":3}');
  assert.equal(impressaoDe(join(copia, 'lacunas.mjs')), com3, 'cópia com o mesmo limits.json tem a mesma impressão');
});

test('1e2c: carimbo da caixa — script atrás dele não toma nem muda estado; só versão publicada carimba; ler e add seguem', () => {
  const dir = nova();
  const tools = nova();
  const id = adicionar(base, dir).id;
  const rodar = (publicada, ...args) => spawnSync('node', [script, ...args], { encoding: 'utf8',
    env: { ...process.env, LUMINARIS_LACUNAS_DIR: dir, LACUNAS_TOOLS_DIR: tools, LACUNAS_VERSAO_PUBLICADA: String(publicada) } });
  const TOMAR = ['--ferramenta', 'desktop', '--rotina', 'maestro', '--sessao', 's'];
  // branch à frente da main: roda, mas não carimba
  assert.equal(rodar(VERSAO - 1, 'set', id, '--estado', 'aberta', '--destino', 'nota').status, 0);
  assert.equal(carimboDaCaixa(dir), 0);
  // versão publicada: carimba
  assert.equal(rodar(VERSAO, 'tomar', id, ...TOMAR).status, 0);
  assert.equal(carimboDaCaixa(dir), VERSAO);
  assert.equal(rodar(VERSAO, 'soltar', id).status, 0);
  // caixa já escrita por uma versão mais nova: tomar e set recusam sem gravar; o resto segue
  writeFileSync(join(dir, '_versao'), String(VERSAO + 1));
  const antes = readFileSync(join(dir, `${id}.json`), 'utf8');
  for (const args of [['tomar', id, ...TOMAR], ['set', id, '--estado', 'com-dono', '--destino', 'x']]) {
    const r = rodar(VERSAO + 1, ...args);
    assert.deepEqual([r.status, r.stdout], [1, ''], args[0]);
    assert.match(r.stderr, new RegExp(`^RECUSADO cópia velha: a caixa .* já foi escrita pela v${VERSAO + 1} e este script está na v${VERSAO} — \`${args[0]}\``));
  }
  assert.equal(readFileSync(join(dir, `${id}.json`), 'utf8'), antes, 'a recusa não grava');
  for (const args of [['list'], ['show', id], ['pulso'], [...ADD, '--local', 'c1e2c.ts:1']]) assert.equal(rodar(VERSAO + 1, ...args).status, 0, args[0]);
  // o carimbo nunca desce
  assert.equal(carimbar(dir, VERSAO), false);
  assert.equal(carimboDaCaixa(dir), VERSAO + 1);
  // carimbo ilegível conta como ausente
  writeFileSync(join(dir, '_versao'), 'lixo');
  assert.equal(carimboDaCaixa(dir), 0);
});

// C-9 (BRIEF HARNESS): os três tetos vêm de harness/limits.json. Cópia do script numa árvore temporária.
function arvoreComLimites(limites) {
  const raiz = nova();
  mkdirSync(join(raiz, 'scripts'));
  const copia = join(raiz, 'scripts', 'lacunas.mjs');
  writeFileSync(copia, readFileSync(script));
  if (limites !== null) {
    mkdirSync(join(raiz, 'harness'));
    writeFileSync(join(raiz, 'harness', 'limits.json'), limites);
  }
  return copia;
}

test('C-9: limits.json alterado muda o teto de despachos, o prazo da posse e o teto de sessões', async () => {
  const copia = arvoreComLimites('{"versao":1,"posse_h":5,"despachos_max":1,"sessoes_dia":2}');
  const alterada = await import(pathToFileURL(copia).href);
  assert.deepEqual([alterada.TETO_DESPACHOS, alterada.PRAZO_POSSE_H, alterada.TETO_SESSOES_DIA], [1, 5, 2]);
});

test('C-9: limits.json ausente ou inválido falha fechado com 1, sem gravar na caixa', () => {
  for (const limites of [null, '{"versao":1,"posse_h":12,"despachos_max":3}', '{"versao":2,"posse_h":12,"despachos_max":3,"sessoes_dia":8}', 'não é json']) {
    const caixa = nova();
    const env = { ...process.env, LUMINARIS_LACUNAS_DIR: caixa, LACUNAS_TOOLS_DIR: nova() };
    const r = spawnSync('node', [arvoreComLimites(limites), ...ADD], { env, encoding: 'utf8' });
    assert.equal(r.status, 1, `${limites}: ${r.stdout}${r.stderr}`);
    assert.match(r.stderr, /^limites (ausentes ou ilegíveis|inválidos) /);
    assert.doesNotMatch(r.stderr, /\n\s+at /, 'mensagem, não pilha');
    assert.equal(readdirSync(caixa).length, 0);
  }
});

test('C-9: instalar leva o limits.json para o lado da cópia global, e a cópia sem ele falha fechado', () => {
  const tools = nova();
  const copia = instalar(tools);
  assert.equal(
    readFileSync(join(tools, 'limits.json'), 'utf8'),
    readFileSync(fileURLToPath(new URL('../harness/limits.json', import.meta.url)), 'utf8'),
  );
  const list = () => spawnSync('node', [copia, 'list'], {
    cwd: nova(), env: { ...process.env, LUMINARIS_LACUNAS_DIR: nova(), LACUNAS_TOOLS_DIR: tools }, encoding: 'utf8' });
  assert.equal(list().status, 0, 'fora do repositório, a cópia usa o limits.json ao lado');
  rmSync(join(tools, 'limits.json'));
  assert.equal(list().status, 1);
});
