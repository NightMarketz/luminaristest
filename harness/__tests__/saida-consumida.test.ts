import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { OutputEnvelope } from '../schemas/output-envelope.ts';
import { SPEC } from './ambiente-falso.ts';
import { CABECA, mundo, NO } from './apoio.ts';
import { escrever } from './pastas.ts';

/**
 * Envelope já consumido não vale como prova nova, nem para outro evento nem para o mesmo num ciclo posterior; repeti-lo
 * só sai 0 no estado de destino (BRIEF §4.10, ADR §2.5). Aqui o ciclo inteiro anda pela CLI, com a trilha que ele deixa.
 */
type Entrega = () => string;

function cenario() {
  const m = mundo();
  /** Só há um arquivo por tentativa: cada uso regrava o conteúdo deste envelope e devolve o caminho. */
  const envelope = (resumo: string, campos: Partial<OutputEnvelope> = {}): Entrega => () => m.envelope({
    head_sha: CABECA, pr: 7, gates_locais: [{ nome: 'e2e', exit: 0 }], resumo, ...campos,
  }).saida;
  const ok = async (evento: string, ...resto: string[]): Promise<string> => {
    const r = await m.rodar('transicao', NO, evento, ...resto);
    assert.equal(r.codigo, 0, `${evento}: ${r.erro}`);
    return r.saida;
  };
  const entrega = async (evento: string, de: Entrega) => assert.doesNotMatch(await ok(evento, '--saida', de()), /^repetido/);
  /** Recusa pelo motivo certo: sair 3 por outra guarda não prova nada aqui. */
  const consumido = async (por: string, evento: string, de: Entrega) => {
    const antes = m.gravado();
    const r = await m.rodar('transicao', NO, evento, '--saida', de());
    assert.equal(r.codigo, 3, `${evento} aceitou o envelope: ${r.saida}`);
    assert.match(r.erro, new RegExp(`já foi consumido por ${por};`));
    assert.deepEqual(m.gravado(), antes);
  };
  const repetido = async (evento: string, de: Entrega) => {
    const antes = m.gravado();
    assert.match(await ok(evento, '--saida', de()), /^repetido/);
    assert.deepEqual(m.gravado(), antes);
  };
  const despacha = (sessao: string) => ok('despacho', '--rotina', 'maestro', '--sessao', sessao);
  const libera = () => ok('dono_libera', '--frase', 'segue', '--sessao', 'dono');
  const onde = () => [m.estado().estado, m.estado().attempt];
  return { m, envelope, ok, entrega, consumido, repetido, despacha, libera, onde };
}

const DUVIDA: Partial<OutputEnvelope> = {
  codigo_declarado: 'BLOCKED_AMBIGUITY', pr: undefined, bloqueio: { pergunta: 'qual?', opcoes: ['a', 'b'] },
};
const FALHA: Partial<OutputEnvelope> = { codigo_declarado: 'GATE_FAILED', pr: undefined };
const PEDE: Partial<OutputEnvelope> = { codigo_declarado: 'NEEDS_HUMAN', pr: undefined };

test('da construção ao E2E: o envelope do build não serve de revisão nem de E2E, e cada prova própria vale uma vez', async () => {
  const c = cenario();
  c.m.semear({ estado: 'BUILDING', attempt: 1 });
  // declara o papel da revisão: o que recusa aqui é o consumo, não o papel
  const impl = c.envelope('impl', { papel: 'revisor-independente' });
  await c.entrega('saida_lida', impl);
  c.m.classe.revisor = true;
  await c.ok('ci_verde');
  await c.consumido('saida_lida', 'revisao_pass', impl);
  const pass = c.envelope('revisao', { papel: 'revisor-independente' });
  await c.entrega('revisao_pass', pass);
  await c.repetido('revisao_pass', pass);
  c.m.gh.estado = 'MERGED';
  await c.ok('merge_observado');
  for (const [por, velho] of [['saida_lida', impl], ['revisao_pass', pass]] as const) await c.consumido(por, 'e2e_ok', velho);
  const prova = c.envelope('e2e', { papel: 'testador-e2e' });
  await c.entrega('e2e_ok', prova);
  await c.repetido('e2e_ok', prova);
  assert.deepEqual(c.onde(), ['EVIDENCE_READY', 1]);
  // hoje nenhuma linha da máquina volta a E2E_LOCAL com o PR já mergeado: o estado é semeado, com as `saidas`
  c.m.semear({ estado: 'E2E_LOCAL' });
  await c.consumido('e2e_ok', 'e2e_ok', prova);
});

test('limite e ambiguidade: depois de dono_libera e despacho, o envelope de antes não volta', async () => {
  for (const [evento, campos, outro] of [['limite', PEDE, 'saida_lida'], ['ambiguidade', DUVIDA, 'limite']] as const) {
    const c = cenario();
    c.m.semear({ estado: 'BUILDING', attempt: 1 });
    const velho = c.envelope(evento, campos);
    await c.entrega(evento, velho);
    await c.repetido(evento, velho);
    if (evento === 'limite') await c.libera();
    else {
      escrever(c.m.amb.repo, SPEC, '# BRIEF com a resposta\n');
      await c.ok('spec_entregue');
      await c.consumido(evento, evento, velho); // já em SPEC_LOCKED, antes de qualquer despacho
      await c.ok('plano_aprovado');
    }
    await c.despacha('s2');
    for (const e of [evento, outro]) await c.consumido(evento, e, velho);
    assert.equal(c.m.estado().estado, 'BUILDING');
  }
});

test('falha declarada: só o envelope da última repete, e nenhum volta depois de dono_libera', async () => {
  const c = cenario();
  c.m.semear({ estado: 'BUILDING', attempt: 1 });
  const e1 = c.envelope('e1', FALHA);
  await c.entrega('saida_lida', e1);
  await c.repetido('saida_lida', e1);
  assert.deepEqual(c.onde(), ['BUILDING', 2]);
  const e2 = c.envelope('e2', { ...FALHA, attempt: 2 });
  await c.entrega('saida_lida', e2);
  await c.consumido('saida_lida', 'saida_lida', e1);
  await c.repetido('saida_lida', e2);
  await c.entrega('limite', c.envelope('pede', { ...PEDE, attempt: 3 }));
  await c.libera();
  await c.despacha('s2');
  for (const velho of [e1, e2]) await c.consumido('saida_lida', 'saida_lida', velho);
  assert.deepEqual(c.onde(), ['BUILDING', 1]);
});

test('a reprova volta a BUILDING na mesma tentativa: o envelope reprovado não serve outra vez, o da correção serve', async () => {
  const c = cenario();
  c.m.semear({ estado: 'BUILDING', attempt: 1 });
  const impl = c.envelope('impl');
  await c.entrega('saida_lida', impl);
  c.m.classe.revisor = true;
  await c.ok('ci_verde');
  await c.ok('revisao_reprova');
  await c.consumido('saida_lida', 'saida_lida', impl);
  assert.deepEqual(c.onde(), ['BUILDING', 1]);
  await c.entrega('saida_lida', c.envelope('correção'));
});

test('sessão morta depois de uma falha declarada: o envelope da falha não repete, nem com a posse vencida outra vez', async () => {
  const c = cenario();
  c.m.semear({ estado: 'BUILDING', attempt: 1 });
  const e1 = c.envelope('e1', FALHA);
  await c.entrega('saida_lida', e1);
  const vencePosse = () => { c.m.relogio.agora = new Date(c.m.relogio.agora.getTime() + 13 * 3_600_000); };
  vencePosse();
  await c.ok('saida_lida');
  assert.deepEqual(c.onde(), ['BUILDING', 3]);
  await c.consumido('saida_lida', 'saida_lida', e1);
  vencePosse();
  await c.consumido('saida_lida', 'saida_lida', e1);
});
