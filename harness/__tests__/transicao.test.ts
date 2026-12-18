import assert from 'node:assert/strict';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { comTrava, gravarEstado, lerEstado } from '../engine/armazem.ts';
import { pastaDaTrilha } from '../engine/auditoria.ts';
import type { Opcoes } from '../engine/contexto.ts';
import { ErroDoMotor } from '../engine/erros.ts';
import { lerSpec } from '../engine/no.ts';
import { campoDoComando, linhaDaTrilha } from '../engine/registro.ts';
import { transicionar } from '../engine/transicao.ts';
import type { EstadoTarefa } from '../schemas/estado-tarefa.ts';
import type { Evento } from '../schemas/evento.ts';
import { BASE, SPEC, tarefa } from './ambiente-falso.ts';
import { CABECA, DESPACHO, E2E, LACUNA, LIBERA, mundo, NO } from './apoio.ts';
import { escrever } from './pastas.ts';

type Mundo = ReturnType<typeof mundo>;

/** A linha de uma transição de `t`, como o motor a grava, sem passar pela máquina. */
const linha = (m: Mundo, t: EstadoTarefa, evento: Evento, para: EstadoTarefa['estado'], opcoes: Opcoes = {}) =>
  linhaDaTrilha({ amb: m.amb, tarefa: t, evento, opcoes }, 'transicao', para);
const doMes = (m: Mundo): string => join(pastaDaTrilha(m.amb.raiz), `${m.amb.agora().toISOString().slice(0, 7)}.jsonl`);

test('opção que o evento não lê, ou que falta: saída 2 antes de abrir a tarefa', async () => {
  const m = mundo();
  const sai2 = (motivo: RegExp, evento: Evento, opcoes?: Opcoes) =>
    assert.throws(() => m.vai(evento, opcoes), (e) => (e as { codigo?: number }).codigo === 2 && motivo.test((e as Error).message));
  sai2(/não lê --frase/, 'ci_verde', { frase: 'x' });
  sai2(/não lê --saida/, 'revisao_reprova', { saida: '.harness/saida/1.json' });
  sai2(/exige --sessao/, 'despacho', { rotina: 'maestro' });
  sai2(/exige --motivo/, 'pr_fechado', { motivo: ' ' });
  sai2(/exige --frase/, 'dono_cancela', { sessao: 'dono' });
  await assert.rejects(m.vai('plano_aprovado'), /tarefa DEMO não existe/);
  m.semear({ estado: 'STATIC_GATES', pr: 7 });
  await m.recusa(2, /--pr pede um número/, 'ci_verde', { pr: '7a' });
  await m.recusa(3, /a tarefa é do PR 7, não do 8/, 'ci_verde', { pr: '8' });
  m.gh.falha = true; // evento fora de hora é recusado sem medir nada
  await m.recusa(3, /merge_observado não vale em STATIC_GATES/, 'merge_observado');
});

test('plano: BRIEF trocado depois de travado, fork pendente ou nó sem write_set não andam', async () => {
  const m = mundo();
  m.semear();
  await m.recusa(3, /sanitizador/, 'incidente_critico');
  await m.passa('SPEC_LOCKED', 'spec_entregue');
  const travado = lerSpec(m.amb.repo, SPEC)?.hash;
  escrever(m.amb.repo, SPEC, '# outro BRIEF\n');
  await m.recusa(3, /BRIEF mudou depois de travado/, 'spec_entregue');
  await m.recusa(3, /spec_hash diferente/, 'plano_aprovado');
  assert.equal(m.estado().spec_hash, travado);
  const comFork = mundo();
  comFork.semear();
  escrever(comFork.amb.repo, SPEC, '# BRIEF\n\nstatus: PENDENTE\n');
  await comFork.passa('SPEC_LOCKED', 'spec_entregue');
  await comFork.recusa(3, /fork com ratificação pendente/, 'plano_aprovado');
  const semWriteSet = mundo();
  escrever(semWriteSet.amb.repo, `docs/plano/nos/${NO}.md`, `---\nid: "${NO}"\nwrite_set: []\n---\n`);
  semWriteSet.semear();
  await semWriteSet.passa('SPEC_LOCKED', 'spec_entregue');
  await semWriteSet.recusa(3, /nó sem write_set/, 'plano_aprovado');
});

test('gravação parada antes da trilha: o comando seguinte a termina antes de decidir, e repetir não conta de novo', async () => {
  const m = mundo();
  m.semear({ estado: 'PLAN_APPROVED' });
  const antes = m.estado();
  gravarEstado(m.amb.raiz, {
    ...antes, estado: 'BUILDING', attempt: 1, linha_pendente: linha(m, antes, 'despacho', 'BUILDING', DESPACHO),
  });
  assert.match(await m.vai('despacho', DESPACHO), /^repetido/);
  assert.equal(m.estado().attempt, 1);
  assert.equal(m.estado().linha_pendente, undefined);
  assert.deepEqual(m.trilha().map((l) => l.evento), ['spec_entregue', 'despacho']);
});

test('outra sessão retoma a mesma tentativa: conta no teto do dia, vira linha `acao` e não gasta tentativa', async () => {
  const m = mundo(LACUNA);
  m.semear({ estado: 'PLAN_APPROVED' });
  await m.passa('BUILDING', 'despacho', DESPACHO);
  assert.match(await m.vai('despacho', { ...DESPACHO, sessao: 's2' }), /retomada por outra sessão/);
  await m.repete('despacho', { ...DESPACHO, sessao: 's2' });
  assert.equal(m.estado().attempt, 1);
  assert.deepEqual(m.trilha().slice(1).map((l) => [l.tipo, campoDoComando(l, 'sessao')]), [['transicao', 's1'], ['acao', 's2']]);
  assert.equal(m.caixa.chamadas.filter((c) => c.startsWith('tomar')).length, 3, 'repetir confirma a posse na caixa');
  m.caixa.recusa = { comando: 'tomar', status: 3 };
  await m.recusa(3, /caixa tomar/, 'despacho', { ...DESPACHO, sessao: 's3' });
  m.caixa.sessoesHoje = 8;
  await m.recusa(4, /teto de 8 sessões/, 'despacho', { ...DESPACHO, sessao: 's3' });
});

test('sessão de mesmo nome em outra rotina, ou depois de o CI vermelho abrir a tentativa, também é sessão nova', async () => {
  const m = mundo();
  m.semear({ estado: 'PLAN_APPROVED', pr: 7 });
  await m.passa('BUILDING', 'despacho', DESPACHO);
  assert.match(await m.vai('despacho', { ...DESPACHO, rotina: 'outra' }), /retomada/);
  await m.passa('STATIC_GATES', 'saida_lida', m.envelope());
  await m.passa('BUILDING', 'ci_vermelho');
  assert.match(await m.vai('despacho', { ...DESPACHO, rotina: 'outra' }), /tentativa 2 retomada/);
});

test('sessão morta: gasta a tentativa quando a posse vence, e repetir não gasta outra', async () => {
  const m = mundo();
  m.semear({ estado: 'BUILDING', attempt: 1 });
  await m.recusa(3, /posse de 12 h ainda não venceu/, 'saida_lida');
  m.relogio.agora = new Date(m.relogio.agora.getTime() + 12 * 3_600_000);
  await m.passa('BUILDING', 'saida_lida');
  await m.repete('saida_lida');
  assert.equal(m.estado().attempt, 2);
});

test('linha `acao` cortada no meio: o comando de outra tarefa a completa, sem perder nem repetir', async () => {
  const m = mundo();
  m.semear({ task_id: 'OUTRA', estado: 'PLAN_APPROVED' });
  m.semear({ estado: 'PLAN_APPROVED' });
  await m.passa('BUILDING', 'despacho', DESPACHO);
  await m.vai('despacho', { ...DESPACHO, sessao: 's2' });
  const inteira = readFileSync(doMes(m), 'utf8');
  const acao = m.trilha().at(-1);
  assert.equal(acao?.tipo, 'acao');
  writeFileSync(doMes(m), inteira.slice(0, -40));
  gravarEstado(m.amb.raiz, { ...m.estado(), linha_pendente: acao });
  await transicionar(m.amb, 'OUTRA', 'dono_cancela', LIBERA);
  assert.ok(readFileSync(doMes(m), 'utf8').startsWith(inteira));
  assert.match(await m.vai('despacho', { ...DESPACHO, sessao: 's2' }), /^repetido/);
  assert.equal(m.trilha().filter((l) => l.tipo === 'acao' && l.evento === 'despacho').length, 1);
});

test('teto do dia: soma a caixa com os despachos de nó de hoje, desta rotina, inclusive o que ainda espera a trilha', async () => {
  const m = mundo();
  m.semear({ estado: 'PLAN_APPROVED' });
  const por = (t: EstadoTarefa, opcoes: Opcoes = DESPACHO) =>
    appendFileSync(doMes(m), `${JSON.stringify(linha(m, t, 'despacho', 'BUILDING', opcoes))}\n`);
  const hoje = m.relogio.agora;
  const outra = tarefa({ task_id: 'OUTRA' });
  por(outra, { ...DESPACHO, rotina: 'outra' }); // não conta: é de outra rotina
  por(tarefa({ task_id: LACUNA, tipo: 'lacuna' })); // não conta aqui: a caixa já contou
  m.relogio.agora = new Date(hoje.getTime() - 86_400_000);
  por(outra); // não conta: é de ontem
  m.relogio.agora = hoje;
  por(outra);
  const espera = linha(m, outra, 'despacho', 'BUILDING', { ...DESPACHO, sessao: 's9' });
  gravarEstado(m.amb.raiz, { ...outra, estado: 'BUILDING', linha_pendente: espera });
  m.caixa.sessoesHoje = 6;
  await m.recusa(4, /teto de 8 sessões/, 'despacho', DESPACHO);
  appendFileSync(doMes(m), `${JSON.stringify(espera)}\n`); // a mesma linha nos dois lugares é uma sessão só
  m.caixa.sessoesHoje = 5;
  await m.passa('BUILDING', 'despacho', DESPACHO);
  assert.deepEqual(lerEstado(m.amb.raiz, 'OUTRA')?.linha_pendente, espera, 'o estado de outra tarefa só é lido');
});

test('teto do dia: o `tomar` desta sessão, já contado pela caixa, não a barra; o de outra barra', async () => {
  const posse = { ferramenta: 't3', ...DESPACHO, modo: 'sessao', desde: '2026-12-03T14:00:00.000Z', ate: '2026-12-04T02:00:00.000Z' };
  for (const estado of ['PLAN_APPROVED', 'BUILDING'] as const) {
    for (const pr of [undefined, 7]) {
      const m = mundo(LACUNA);
      m.semear({ estado, attempt: 1, pr });
      const minha = { ...posse, modo: pr ? 'correcao' : 'sessao' };
      m.caixa.sessoesHoje = 8;
      for (const alheia of [
        undefined, { ...minha, sessao: 's2' }, { ...minha, rotina: 'outra' }, { ...minha, ferramenta: 'claude' },
        { ...minha, modo: pr ? 'sessao' : 'correcao' }, { ...minha, ate: m.relogio.agora.toISOString() }, { ...minha, ate: undefined },
        { ...minha, desde: '2026-12-02T12:00:00.000Z' }, // de ontem: o pulso de hoje não a contou
      ]) {
        m.caixa.posse = alheia;
        await m.recusa(4, /teto de 8 sessões/, 'despacho', DESPACHO);
      }
      m.caixa.posse = minha;
      m.caixa.sessoesHoje = 9; // as outras oito já enchem o dia
      await m.recusa(4, /teto de 8 sessões/, 'despacho', DESPACHO);
      m.caixa.sessoesHoje = 8;
      await m.passa('BUILDING', 'despacho', DESPACHO);
      await m.repete('despacho', DESPACHO);
      await m.recusa(4, /teto de 8 sessões/, 'despacho', { ...DESPACHO, sessao: 's9' });
    }
  }
});

test('a cabeça que o E2E tem de citar é a que merge_observado leu, e não a de antes', async () => {
  const m = mundo();
  m.semear({ estado: 'MERGE_QUEUE', attempt: 1, pr: 7, head_sha: BASE });
  m.gh.estado = 'MERGED';
  await m.passa('E2E_LOCAL', 'merge_observado');
  assert.equal(m.estado().head_sha, CABECA);
  await m.recusa(3, /não é da última versão do PR/, 'e2e_ok', m.envelope({ ...E2E, head_sha: BASE }));
  const lidas = m.gh.chamadas.length;
  await m.passa('EVIDENCE_READY', 'e2e_ok', m.envelope(E2E));
  assert.equal(m.gh.chamadas.length, lidas, 'o e2e_ok provado não lê o GitHub');
});

test('a caixa recusou: sai com o código dela e nada é gravado; gh ou classe de risco fora do ar é infra', async () => {
  const m = mundo(LACUNA);
  m.semear({ estado: 'PLAN_APPROVED' });
  for (const status of [3, 9]) {
    m.caixa.recusa = { comando: 'tomar', status };
    await m.recusa(status === 9 ? 1 : status, /caixa tomar: RECUSA a caixa disse não/, 'despacho', DESPACHO);
  }
  // o teto de 3 sessões (saída 4) é a exceção: a caixa já pôs a lacuna com o dono, e o motor para junto, com a recusa na trilha
  m.caixa.recusa = { comando: 'tomar', status: 4 };
  const trilhaAntes = m.trilha().length;
  await assert.rejects(m.vai('despacho', DESPACHO), (e) => e instanceof ErroDoMotor && e.codigo === 4 && /RECUSA a caixa/.test(e.message));
  assert.deepEqual([m.estado().estado, m.estado().attempt], ['CIRCUIT_BREAKER_TRIPPED', 0]);
  assert.equal(m.trilha().length, trilhaAntes + 1);
  assert.match(m.trilha().at(-1)?.comando ?? '', /RECUSA a caixa/);
  assert.match(m.fila(), /teto de 3 sessões da lacuna/);
  assert.ok(!m.caixa.chamadas.some((c) => c.startsWith('set ')), 'a caixa já pôs a lacuna com o dono: o motor não a muda de novo');
  m.caixa.recusa = undefined;
  m.semear({ estado: 'PLAN_APPROVED' });
  m.semear({ estado: 'RED_TEAM', rodada_revisao: 1, pr: 7 });
  m.caixa.recusa = { comando: 'set', status: 3 };
  await m.recusa(3, /caixa set/, 'revisao_reprova');
  m.semear({ estado: 'STATIC_GATES' });
  m.classe.revisor = 'sim';
  await m.recusa(1, /classe-risco pr 7/, 'ci_verde');
  m.gh.falha = true;
  await m.recusa(1, /gh fora do ar/, 'ci_verde');
});

test('ci_verde: pendente, vermelho ou sem nenhum check que passou não anda; o revisor obrigatório decide o destino', async () => {
  const m = mundo();
  m.semear({ estado: 'STATIC_GATES', pr: 7, attempt: 1 });
  for (const checks of [['pass', 'pending'], ['pass', 'fail'], ['skipping'], []]) {
    m.gh.checks = checks;
    await m.recusa(3, /CI do PR não está verde/, 'ci_verde');
  }
  m.gh.checks = ['pass'];
  await m.passa('MERGE_QUEUE', 'ci_verde');
  assert.equal(m.estado().head_sha, CABECA);
  m.semear({ estado: 'STATIC_GATES' });
  m.classe.revisor = true;
  await m.passa('RED_TEAM', 'ci_verde');
});

test('reprova no teto de rodadas para a tarefa, com o item do dono e a lacuna com-dono; antes do teto volta a BUILDING', async () => {
  const m = mundo(LACUNA);
  m.semear({ estado: 'RED_TEAM', attempt: 1, pr: 7 });
  await m.passa('BUILDING', 'revisao_reprova');
  assert.equal(m.fila(), '');
  m.semear({ estado: 'RED_TEAM' });
  await m.passa('CIRCUIT_BREAKER_TRIPPED', 'revisao_reprova');
  await m.repete('revisao_reprova');
  assert.equal(m.estado().rodada_revisao, 2);
  assert.match(m.fila(), /fila-produto-fiscal[\s\S]*Travou: revisao_reprova em RED_TEAM: repensar a abordagem; tentativa 1, rodada 2\n/);
  assert.deepEqual(m.caixa.chamadas, [
    `set ${LACUNA} --estado com-dono --destino revisao_reprova em RED_TEAM: repensar a abordagem; tentativa 1, rodada 2`,
  ]);
});

test('envelope trocado depois de consumido é recusado, e não vira repetição', async () => {
  const declara = { e2e_ok: E2E.gates_locais, limite: [], revisao_pass: [] };
  for (const [evento, estado, campos] of [
    ['limite', 'BUILDING', { codigo_declarado: 'NEEDS_HUMAN' }],
    ['revisao_pass', 'RED_TEAM', { papel: 'revisor-independente', head_sha: CABECA }],
    ['e2e_ok', 'E2E_LOCAL', E2E],
  ] as const) {
    const m = mundo();
    m.semear({ estado, attempt: 1, pr: 7, head_sha: CABECA });
    const tudo = { ...campos, gates_locais: declara[evento] };
    await m.vai(evento, m.envelope(tudo));
    await m.repete(evento, m.envelope(tudo));
    await m.repete(evento);
    await m.recusa(3, /mudou depois de consumido/, evento, m.envelope({ ...tudo, resumo: 'outro' }));
  }
});

test('falha declarada: o mesmo envelope repetido não gasta outra tentativa', async () => {
  const m = mundo();
  m.semear({ estado: 'BUILDING', attempt: 1 });
  const falha = m.envelope({ codigo_declarado: 'GATE_FAILED' });
  await m.passa('BUILDING', 'saida_lida', falha);
  await m.repete('saida_lida', falha);
  assert.equal(m.estado().attempt, 2);
});

test('limite já aplicado sem envelope: citar um de ciclo anterior, um nunca consumido ou um que não existe sai 3 (a513)', async () => {
  const m = mundo();
  m.semear({ estado: 'BUILDING', attempt: 1, rodada_revisao: 2 });
  const antigo = { codigo_declarado: 'NEEDS_HUMAN' } as const;
  await m.passa('CIRCUIT_BREAKER_TRIPPED', 'limite', m.envelope(antigo));
  await m.passa('PLAN_APPROVED', 'dono_libera', LIBERA);
  await m.passa('CIRCUIT_BREAKER_TRIPPED', 'limite', { motivo: 'de novo' });
  await m.recusa(3, /já foi consumido por limite/, 'limite', m.envelope(antigo));
  await m.recusa(3, /já foi aplicado sem este Output Envelope/, 'limite', m.envelope({ ...antigo, resumo: 'novo' }));
  await m.recusa(3, /Output Envelope não encontrado/, 'limite', { saida: '.harness/saida/9.json' });
});

test('e2e com um gate verde e outro vermelho é vermelho; e2e_falhou para com o motivo citado', async () => {
  const m = mundo();
  m.semear({ estado: 'E2E_LOCAL', attempt: 1, pr: 7 });
  for (const saidas of [[0, 1], [1, 0]]) {
    const misto = m.envelope({ ...E2E, gates_locais: saidas.map((exit) => ({ nome: 'e2e', exit })) });
    await m.recusa(3, /E2E vermelho/, 'e2e_ok', misto);
  }
  await m.passa('CIRCUIT_BREAKER_TRIPPED', 'e2e_falhou', { motivo: 'login quebrou' });
  assert.match(m.fila(), /Travou: e2e_falhou em E2E_LOCAL: login quebrou\n/);
});

test('ambiguidade leva a pergunta à fila e à caixa', async () => {
  const m = mundo(LACUNA);
  m.semear({ estado: 'BUILDING', attempt: 1 });
  const bloqueio = { pergunta: 'qual conta?', opcoes: ['ativo', 'passivo'] };
  await m.passa('BLOCKED_AMBIGUITY', 'ambiguidade', m.envelope({ codigo_declarado: 'BLOCKED_AMBIGUITY', bloqueio }));
  assert.match(m.fila(), /## fork · [\s\S]*qual conta\?\n- Opção 1: ativo\n- Opção 2: passivo\n/);
  assert.deepEqual(m.caixa.chamadas, [`set ${LACUNA} --estado com-dono --destino fork: qual conta?`]);
});

test('dado pessoal no motivo sai mascarado da fila, da trilha e da caixa, colado em "nº" ou com barra', async () => {
  const m = mundo(LACUNA);
  m.semear({ estado: 'E2E_LOCAL', attempt: 1, pr: 7 });
  await m.passa('CIRCUIT_BREAKER_TRIPPED', 'e2e_falhou', { motivo: 'CPF nº529.982.247-25 e 529.982.247/25 no PR #7' });
  for (const texto of [m.fila(), JSON.stringify(m.trilha()), m.caixa.chamadas.join('\n')]) {
    assert.match(texto, /CPF nº\[CPF\] e \[CPF\] no PR #7/);
    assert.doesNotMatch(texto, /529\.982/);
  }
});

test('dono_libera: solta o PR fechado ou mergeado, guarda o aberto, e com o gh fora do ar não decide; a tentativa volta a zero', async () => {
  for (const [estado, pr] of [['CLOSED', undefined], ['OPEN', 7], ['MERGED', undefined]] as const) {
    const m = mundo();
    m.semear({ estado: 'CIRCUIT_BREAKER_TRIPPED', attempt: 3, pr: 7, head_sha: CABECA });
    m.gh.falha = true;
    await m.recusa(1, /gh fora do ar/, 'dono_libera', LIBERA);
    Object.assign(m.gh, { falha: false, estado });
    await m.passa('PLAN_APPROVED', 'dono_libera', LIBERA);
    assert.deepEqual([m.estado().attempt, m.estado().pr, m.estado().head_sha], [0, pr, pr && CABECA]);
    assert.deepEqual([m.trilha().at(-1)?.ator, campoDoComando(m.trilha().at(-1), 'frase')], ['dono', 'segue']);
  }
});

test('PR fechado sem merge para a fila de merge; PR aberto não; cancelar descarta a lacuna com a frase do dono', async () => {
  const m = mundo(LACUNA);
  m.semear({ estado: 'MERGE_QUEUE', attempt: 1, pr: 7 });
  await m.recusa(3, /não está CLOSED/, 'pr_fechado', { motivo: 'sobreposto' });
  await m.recusa(3, /não está MERGED/, 'merge_observado');
  m.gh.estado = 'CLOSED';
  await m.passa('CIRCUIT_BREAKER_TRIPPED', 'pr_fechado', { motivo: 'sobreposto' });
  await m.passa('CANCELLED', 'dono_cancela', { frase: '-- não precisa mais', sessao: 'dono' });
  await m.recusa(3, /não vale em CANCELLED/, 'dono_libera', LIBERA);
  assert.equal(m.caixa.chamadas.at(-1), `set ${LACUNA} --estado descartada --destino · -- não precisa mais`);
});

test('a última linha da tarefa é dela e é transição: a de outra tarefa e a `acao` não mudam a decisão', async () => {
  const m = mundo();
  m.semear({ estado: 'RED_TEAM', attempt: 1, pr: 7 });
  await m.passa('BUILDING', 'revisao_reprova');
  appendFileSync(doMes(m), `${JSON.stringify(linha(m, tarefa({ task_id: 'OUTRA' }), 'despacho', 'BUILDING'))}\n`);
  await m.repete('revisao_reprova');
  await m.vai('despacho', DESPACHO);
  await m.repete('revisao_reprova');
});

test('assinado sem --release: linha `acao` não conta como entrada nem como saída do fast-track', async () => {
  const m = mundo();
  m.semear({ estado: 'FAST_TRACK_HOTFIX' });
  m.semear({ estado: 'HUMAN_SIGNOFF' });
  await m.recusa(3, /use --release/, 'assinado');
  appendFileSync(doMes(m), `${JSON.stringify(linha(m, m.estado(), 'incidente_critico', 'FAST_TRACK_HOTFIX'))}\n`);
  m.semear({ estado: 'PLAN_APPROVED' });
  m.semear({ estado: 'HUMAN_SIGNOFF' });
  await m.recusa(3, /manifesto não encontrado/, 'assinado');
});

test('trava de outra execução: saída 1, nada gravado', async () => {
  const m = mundo();
  m.semear({ estado: 'PLAN_APPROVED' });
  await comTrava(m.amb.raiz, ['DEMO'], () => m.recusa(1, /travada por outra execução/, 'despacho', DESPACHO));
});
