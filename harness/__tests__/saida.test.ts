import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import type { OutputEnvelope } from '../schemas/output-envelope.ts';
import { CABECA, escrever, mundo, NO } from './apoio.ts';

function preparado(muda: Parameters<ReturnType<typeof mundo>['semear']>[0] = { estado: 'BUILDING', attempt: 1 }) {
  const m = mundo();
  m.semear(muda);
  let n = 0;
  /** O arquivo que a sessão grava na worktree dela. */
  const envelope = (campos: Partial<OutputEnvelope> = {}) => {
    const attempt = campos.attempt ?? 1;
    const dado: OutputEnvelope = {
      versao: 1, task_id: NO, attempt, papel: 'implementador', codigo_declarado: 'SUCCESS', branch: 'feat/x',
      arquivos_tocados: [], gates_locais: [], lacunas_registradas: [], resumo: `r${n}`, ...campos,
    };
    return escrever(m.pasta, `sessao${n++}/.harness/saida/${attempt}.json`, JSON.stringify(dado));
  };
  const evento = (nome: string, ...resto: string[]) => m.rodar('transicao', NO, nome, ...resto);
  const passarHoras = (h: number) => void (m.relogio.agora = new Date(m.relogio.agora.getTime() + h * 3_600_000));
  const fila = () => readFileSync(join(m.amb.turno, 'dono-2026-12-03.md'), 'utf8');
  return { ...m, envelope, evento, passarHoras, fila };
}

test('SUCCESS com PR aberto vai a STATIC_GATES e o hash do envelope fica no estado', async () => {
  const m = preparado();
  const arquivo = m.envelope({ pr: 7 });
  const r = await m.evento('saida_lida', '--saida', arquivo);
  assert.equal(r.codigo, 0, r.erro);
  const t = m.estado();
  assert.deepEqual([t?.estado, t?.pr, t?.head_sha], ['STATIC_GATES', 7, CABECA]);
  const sha256 = createHash('sha256').update(readFileSync(arquivo)).digest('hex');
  assert.deepEqual(t?.saidas, [{ attempt: 1, evento: 'saida_lida', sha256, codigo_declarado: 'SUCCESS' }]);
  assert.match((await m.evento('saida_lida', '--saida', arquivo)).saida, /^repetido/);
  assert.equal(m.trilha().length, 1);
});

test('envelope de outra tentativa ou de outra tarefa, ilegível ou fora do esquema: saída 3 e nada gravado', async () => {
  const m = preparado({ estado: 'BUILDING', attempt: 2 });
  const casos: [string, RegExp][] = [
    [m.envelope({ attempt: 1, pr: 7 }), /é da tentativa 1, a tarefa está na 2/],
    [m.envelope({ attempt: 2, task_id: 'OUTRA', pr: 7 }), /é da tarefa OUTRA/],
    [escrever(m.pasta, 'ruim.json', '{'), /não é JSON/],
    [escrever(m.pasta, 'torto.json', '{"versao":1}'), /fora do esquema/],
    [join(m.pasta, 'nao-ha.json'), /não encontrado/],
    [m.envelope({ attempt: 2 }), /sem PR aberto/],
  ];
  for (const [arquivo, motivo] of casos) {
    const r = await m.evento('saida_lida', '--saida', arquivo);
    assert.equal(r.codigo, 3, arquivo);
    assert.match(r.erro, motivo);
  }
  assert.match((await m.evento('saida_lida', '--saida', m.envelope({ attempt: 2, pr: 7 }), '--pr', '8')).erro, /PRs diferentes/);
  m.gh.state = 'CLOSED';
  assert.equal((await m.evento('saida_lida', '--saida', m.envelope({ attempt: 2, pr: 7 }))).codigo, 3);
  assert.equal(m.trilha().length, 0);
});

test('falha declarada gasta tentativa uma vez por envelope e para no teto com saída 4', async () => {
  const m = preparado();
  const falha = m.envelope({ codigo_declarado: 'GATE_FAILED' });
  assert.equal((await m.evento('saida_lida', '--saida', falha)).codigo, 0);
  assert.match((await m.evento('saida_lida', '--saida', falha)).saida, /^repetido/);
  assert.deepEqual([m.estado()?.estado, m.estado()?.attempt, m.trilha().length], ['BUILDING', 2, 1]);
  m.semear({ estado: 'BUILDING', attempt: 3 });
  assert.equal((await m.evento('saida_lida', '--saida', m.envelope({ attempt: 3, codigo_declarado: 'NOT_REPRODUCED' }))).codigo, 4);
  const pede = await m.evento('saida_lida', '--saida', m.envelope({ attempt: 3, codigo_declarado: 'NEEDS_HUMAN' }));
  assert.match(pede.erro, /pede o evento limite/);
});

test('sessão morta sem envelope consome a tentativa quando a posse vence, uma vez só', async () => {
  const m = preparado();
  m.passarHoras(11);
  assert.match((await m.evento('saida_lida')).erro, /posse de 12 h ainda não venceu/);
  m.passarHoras(1);
  assert.equal((await m.evento('saida_lida')).codigo, 0);
  assert.match((await m.evento('saida_lida')).saida, /^repetido/);
  assert.deepEqual([m.estado()?.attempt, m.trilha().length], [2, 1]);
  assert.match(m.trilha()[0]?.comando ?? '', /"sem_envelope":true/);
  m.passarHoras(12);
  assert.equal((await m.evento('saida_lida')).codigo, 0);
  assert.equal(m.estado()?.attempt, 3);
  m.passarHoras(12);
  assert.equal((await m.evento('saida_lida')).codigo, 4);
});

test('ambiguidade declarada trava a tarefa e leva a pergunta à fila do dono', async () => {
  const m = preparado({ estado: 'SPEC_LOCKED' });
  assert.equal((await m.evento('ambiguidade')).codigo, 3);
  const arquivo = m.envelope({ codigo_declarado: 'BLOCKED_AMBIGUITY', bloqueio: { pergunta: 'qual regime?', opcoes: ['real', 'presumido'] } });
  assert.equal((await m.evento('ambiguidade', '--saida', arquivo)).codigo, 0);
  assert.equal(m.estado()?.estado, 'BLOCKED_AMBIGUITY');
  assert.match(m.fila(), /## fork · DEMO · [\s\S]*qual regime\?\n- Opção 1: real\n- Opção 2: presumido/);
  assert.match((await m.evento('ambiguidade', '--saida', arquivo)).saida, /^repetido/);
});

test('NEEDS_HUMAN no envelope abre o disjuntor; SUCCESS não', async () => {
  const m = preparado();
  assert.equal((await m.evento('limite', '--saida', m.envelope())).codigo, 3);
  assert.equal((await m.evento('limite', '--saida', m.envelope({ codigo_declarado: 'NEEDS_HUMAN' }))).codigo, 0);
  assert.equal(m.estado()?.estado, 'CIRCUIT_BREAKER_TRIPPED');
  assert.match(m.fila(), /limite em BUILDING: NEEDS_HUMAN, tentativa 1/);
});

test('revisao_pass só vale com PASS no SHA de cabeça do PR', async () => {
  const m = preparado({ estado: 'RED_TEAM', attempt: 1, pr: 7 });
  const revisao = (campos: Partial<OutputEnvelope>) => m.envelope({ papel: 'revisor-independente', ...campos });
  for (const campos of [{}, { head_sha: 'c'.repeat(40) }, { head_sha: CABECA, codigo_declarado: 'GATE_FAILED' as const }]) {
    assert.equal((await m.evento('revisao_pass', '--saida', revisao(campos))).codigo, 3);
  }
  assert.equal((await m.evento('revisao_pass')).codigo, 3);
  assert.equal((await m.evento('revisao_pass', '--saida', revisao({ head_sha: CABECA }))).codigo, 0);
  assert.equal(m.estado()?.estado, 'MERGE_QUEUE');
});

test('revisao_pass só aceita o envelope que declara papel revisor-independente', async () => {
  const m = preparado({ estado: 'RED_TEAM', attempt: 1, pr: 7 });
  // envelope nunca consumido, com SUCCESS no SHA de cabeça: só o papel o separa do PASS
  const r = await m.evento('revisao_pass', '--saida', m.envelope({ head_sha: CABECA }));
  assert.equal(r.codigo, 3, r.saida);
  assert.match(r.erro, /só aceita o Output Envelope de revisor-independente; este declara implementador/);
  assert.equal(m.estado()?.estado, 'RED_TEAM');
  assert.equal(m.trilha().length, 0);
});

test('e2e_ok pede prova quando o diff tem runtime e grava nao_aplicavel quando não tem', async () => {
  const m = preparado({ estado: 'E2E_LOCAL', attempt: 1, pr: 7 });
  assert.match((await m.evento('e2e_ok')).erro, /superfície de runtime/);
  const vermelho = m.envelope({ gates_locais: [{ nome: 'e2e', exit: 1 }] });
  assert.match((await m.evento('e2e_ok', '--saida', vermelho)).erro, /e2e_falhou/);
  m.gh.arquivos = ['docs/a.md', 'server/src/app.ts'];
  assert.equal((await m.evento('e2e_ok')).codigo, 3);
  assert.equal((await m.evento('e2e_ok', '--saida', m.envelope({ gates_locais: [{ nome: 'e2e', exit: 0 }] }))).codigo, 0);
  assert.match(m.trilha()[0]?.comando ?? '', /"e2e":"verde"/);
  m.semear({ estado: 'E2E_LOCAL', attempt: 1, pr: 7 });
  m.gh.arquivos = ['docs/a.md', 'harness/cli.ts', 'scripts/x.mjs'];
  assert.equal((await m.evento('e2e_ok')).codigo, 0);
  assert.match(m.trilha()[1]?.comando ?? '', /"e2e":"nao_aplicavel"/);
  assert.equal(m.estado()?.estado, 'EVIDENCE_READY');
});
