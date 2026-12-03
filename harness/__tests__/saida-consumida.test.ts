import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CABECA, escrever, mundo, NO, SPEC } from './apoio.ts';

/**
 * Achado A1 da revisão do PR #1515: envelope já consumido por um evento não vale como prova nova em outro. Um guarda
 * por consumidor de `--saida`; repetir o mesmo evento com o mesmo envelope continua saindo 0 (BRIEF §4.10).
 */
function cenario() {
  const m = mundo();
  const envelope = (nome: string, campos: Record<string, unknown> = {}) => escrever(m.pasta, `${nome}/.harness/saida/1.json`, JSON.stringify({
    versao: 1, task_id: NO, attempt: 1, papel: 'implementador', codigo_declarado: 'SUCCESS', branch: 'feat/x', head_sha: CABECA, pr: 7,
    arquivos_tocados: [], gates_locais: [{ nome: 'e2e', exit: 0 }], lacunas_registradas: [], resumo: nome, ...campos,
  }));
  const t = (evento: string, ...resto: string[]) => m.rodar('transicao', NO, evento, ...resto);
  const ok = async (evento: string, ...resto: string[]) => {
    const r = await t(evento, ...resto);
    assert.equal(r.codigo, 0, `${evento}: ${r.erro}`);
    return r;
  };
  /** Recusa pelo motivo certo: sair 3 por outra guarda não prova nada aqui. */
  const consumido = async (de: string, evento: string, arquivo: string) => {
    const antes = m.trilha().length;
    const r = await t(evento, '--saida', arquivo);
    assert.equal(r.codigo, 3, `${evento} aceitou o envelope: ${r.saida}`);
    assert.match(r.erro, new RegExp(`já foi consumido por ${de}`));
    assert.equal(m.trilha().length, antes);
  };
  const repetido = async (evento: string, arquivo: string) => {
    const antes = m.trilha().length;
    assert.match((await ok(evento, '--saida', arquivo)).saida, /^repetido/);
    assert.equal(m.trilha().length, antes);
  };
  const despacha = (sessao: string) => ok('despacho', '--rotina', 'maestro', '--sessao', sessao);
  return { m, envelope, t, ok, consumido, repetido, despacha };
}

test('revisao_pass recusa o envelope que o implementador já gastou em saida_lida', async () => {
  const c = cenario();
  c.m.semear({ estado: 'BUILDING', attempt: 1 });
  // declara o papel da revisão: o guarda aqui é o do envelope consumido, não o do papel
  const impl = c.envelope('impl', { papel: 'revisor-independente' });
  await c.ok('saida_lida', '--saida', impl);
  c.m.classe.revisor = true;
  await c.ok('ci_verde');
  await c.consumido('saida_lida', 'revisao_pass', impl);
  assert.equal(c.m.estado()?.estado, 'RED_TEAM');
  // o PASS da própria revisão vale, e repeti-lo sai 0
  const pass = c.envelope('revisao', { papel: 'revisor-independente' });
  await c.ok('revisao_pass', '--saida', pass);
  await c.repetido('revisao_pass', pass);
});

test('e2e_ok recusa o envelope do build como E2E verde', async () => {
  const c = cenario();
  c.m.semear({ estado: 'BUILDING', attempt: 1 });
  const impl = c.envelope('impl');
  await c.ok('saida_lida', '--saida', impl);
  await c.ok('ci_verde');
  c.m.gh.state = 'MERGED';
  await c.ok('merge_observado');
  await c.consumido('saida_lida', 'e2e_ok', impl); // diff com server/src/app.ts (runtime)
  const prova = c.envelope('e2e');
  await c.ok('e2e_ok', '--saida', prova);
  await c.repetido('e2e_ok', prova);
});

test('ambiguidade recusa o envelope que limite consumiu; o próprio limite repetido sai 0', async () => {
  const c = cenario();
  c.m.semear({ estado: 'BUILDING', attempt: 1, rodada_revisao: 3 });
  const duvida = c.envelope('duvida', {
    codigo_declarado: 'BLOCKED_AMBIGUITY', pr: undefined, bloqueio: { pergunta: 'qual?', opcoes: ['a', 'b'] },
  });
  await c.ok('limite', '--saida', duvida);
  await c.repetido('limite', duvida);
  await c.ok('dono_libera', '--frase', 'segue', '--sessao', 'dono');
  await c.despacha('s2');
  await c.consumido('limite', 'ambiguidade', duvida);
});

test('limite recusa o envelope que saida_lida consumiu', async () => {
  const c = cenario();
  c.m.semear({ estado: 'BUILDING', attempt: 1, rodada_revisao: 3 });
  const impl = c.envelope('impl');
  await c.ok('saida_lida', '--saida', impl);
  await c.consumido('saida_lida', 'limite', impl);
});

test('saida_lida recusa o envelope que ambiguidade consumiu; a ambiguidade repetida sai 0', async () => {
  const c = cenario();
  c.m.semear({ estado: 'INTAKE' });
  await c.ok('spec_entregue');
  await c.ok('plano_aprovado');
  await c.despacha('s1');
  const duvida = c.envelope('duvida', {
    codigo_declarado: 'BLOCKED_AMBIGUITY', pr: undefined, bloqueio: { pergunta: 'qual?', opcoes: ['a', 'b'] },
  });
  await c.ok('ambiguidade', '--saida', duvida);
  await c.repetido('ambiguidade', duvida);
  escrever(c.m.repo, SPEC, '# BRIEF com a resposta\n');
  await c.ok('spec_entregue');
  await c.ok('plano_aprovado');
  await c.despacha('s2');
  await c.consumido('ambiguidade', 'saida_lida', duvida);
});

test('saida_lida repetida com o mesmo envelope sai 0 sem gastar outra tentativa', async () => {
  const c = cenario();
  c.m.semear({ estado: 'BUILDING', attempt: 1 });
  const falha = c.envelope('falha', { codigo_declarado: 'GATE_FAILED', pr: undefined });
  await c.ok('saida_lida', '--saida', falha);
  await c.repetido('saida_lida', falha);
  assert.equal(c.m.estado()?.attempt, 2);
});
