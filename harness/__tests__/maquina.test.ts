import assert from 'node:assert/strict';
import { test } from 'node:test';
import { avaliar, FINAIS, type Fatos, type IdLinha, NAO_FINAIS, repetida, type Saida, TRANSICOES } from '../engine/maquina.ts';
import limitesJson from '../limits.json' with { type: 'json' };
import { CodigoSaida } from '../schemas/codigo-saida.ts';
import type { Estado } from '../schemas/estado.ts';
import type { EstadoTarefa } from '../schemas/estado-tarefa.ts';
import type { Evento } from '../schemas/evento.ts';
import { Limites } from '../schemas/limites.ts';

const limites = Limites.parse(limitesJson);
const hash = 'a'.repeat(64);
const head = 'b'.repeat(40);

const tarefa = (estado: Estado, remendo: Partial<EstadoTarefa> = {}): EstadoTarefa => ({
  versao: 1, task_id: 'HARNESS', tipo: 'no', estado, spec_id: 'docs/x-brief.md', spec_hash: hash, autorizacao: 'executa',
  attempt: 1, rodada_revisao: 0, saidas: [], atualizado_em: '2026-12-03T12:00:00.000Z', ...remendo,
});
const fatos = (f: Omit<Fatos, 'limites'> = {}): Fatos => ({ limites, ...f });
const pr = (estado: 'OPEN' | 'CLOSED' | 'MERGED') => ({ numero: 7, estado, head });

type Aceita = [de: Estado, evento: Evento, fatos: Omit<Fatos, 'limites'>, para: Estado, remendo?: Partial<EstadoTarefa>];

/** Um caso que passa por linha da tabela. `Record<IdLinha, …>` obriga: linha nova sem caso não compila. */
const aceitas: Record<IdLinha, Aceita> = {
  spec: ['INTAKE', 'spec_entregue', { spec: { hash } }, 'SPEC_LOCKED'],
  incidente: ['INTAKE', 'incidente_critico', { incidente: { sanitizado: true, classe: 'vazamento_pii' } }, 'FAST_TRACK_HOTFIX'],
  plano: ['SPEC_LOCKED', 'plano_aprovado', { spec: { hash }, forkPendente: false, writeSet: ['harness/**'] }, 'PLAN_APPROVED'],
  despacho: ['PLAN_APPROVED', 'despacho', { sessoesHoje: 0 }, 'BUILDING'],
  'teto-caixa': ['PLAN_APPROVED', 'despacho', { sessoesHoje: 0, tetoDaCaixa: true }, 'CIRCUIT_BREAKER_TRIPPED'],
  'saida-pr': ['BUILDING', 'saida_lida', { codigo: 'SUCCESS', pr: pr('OPEN') }, 'STATIC_GATES'],
  'saida-refaz': ['BUILDING', 'saida_lida', { codigo: 'GATE_FAILED' }, 'BUILDING'],
  'ci-revisao': ['STATIC_GATES', 'ci_verde', { ci: 'verde', revisorObrigatorio: true }, 'RED_TEAM'],
  'ci-fila': ['STATIC_GATES', 'ci_verde', { ci: 'verde', revisorObrigatorio: false }, 'MERGE_QUEUE'],
  'ci-vermelho': ['STATIC_GATES', 'ci_vermelho', {}, 'BUILDING'],
  pass: ['RED_TEAM', 'revisao_pass', { pr: pr('OPEN'), revisao: { sha: head } }, 'MERGE_QUEUE'],
  reprova: ['RED_TEAM', 'revisao_reprova', {}, 'BUILDING'],
  'reprova-teto': ['RED_TEAM', 'revisao_reprova', {}, 'CIRCUIT_BREAKER_TRIPPED', { rodada_revisao: limites.rodadas_revisao - 1 }],
  merge: ['MERGE_QUEUE', 'merge_observado', { pr: pr('MERGED') }, 'E2E_LOCAL'],
  e2e: ['E2E_LOCAL', 'e2e_ok', { e2e: 'nao_aplicavel' }, 'EVIDENCE_READY'],
  pacote: ['EVIDENCE_READY', 'pacote_pronto', { pacote: { ok: true } }, 'HUMAN_SIGNOFF'],
  assinado: ['HUMAN_SIGNOFF', 'assinado', { assinatura: { ok: true } }, 'DONE'],
  ambiguidade: ['SPEC_LOCKED', 'ambiguidade', { codigo: 'BLOCKED_AMBIGUITY' }, 'BLOCKED_AMBIGUITY'],
  'spec-nova': ['BLOCKED_AMBIGUITY', 'spec_entregue', { spec: { hash: 'c'.repeat(64) } }, 'SPEC_LOCKED'],
  limite: ['BUILDING', 'limite', { codigo: 'NEEDS_HUMAN' }, 'CIRCUIT_BREAKER_TRIPPED'],
  'saida-infra': ['BUILDING', 'saida_lida', { codigo: 'INFRA_ERROR' }, 'BUILDING'],
  'e2e-falhou': ['E2E_LOCAL', 'e2e_falhou', { motivo: 'tela quebrada' }, 'CIRCUIT_BREAKER_TRIPPED'],
  'pr-fechado': ['MERGE_QUEUE', 'pr_fechado', { pr: pr('CLOSED'), motivo: 'fechado à mão' }, 'CIRCUIT_BREAKER_TRIPPED'],
  recusa: ['HUMAN_SIGNOFF', 'assinatura_recusada', { frase: 'não assino' }, 'CIRCUIT_BREAKER_TRIPPED'],
  libera: ['CIRCUIT_BREAKER_TRIPPED', 'dono_libera', { frase: 'pode refazer' }, 'PLAN_APPROVED'],
  cancela: ['BUILDING', 'dono_cancela', { frase: 'cancela' }, 'CANCELLED'],
};

for (const { id } of TRANSICOES) {
  const [de, evento, f, para, remendo] = aceitas[id];
  test(`linha ${id}: ${de} + ${evento} → ${para}`, () => {
    const r = avaliar(tarefa(de, remendo), evento, fatos(f));
    assert.ok(r.ok, r.ok ? '' : r.motivo);
    assert.equal(r.linha.id, id);
    assert.equal(r.para, para);
  });
}

type Recusada = [nome: string, de: Estado, evento: Evento, fatos: Omit<Fatos, 'limites'>, saida: Saida, motivo: RegExp, remendo?: Partial<EstadoTarefa>];

const recusadas: Recusada[] = [
  ['autorização vazia', 'INTAKE', 'spec_entregue', { spec: { hash } }, 3, /ORCH-006/, { autorizacao: '  ' }],
  ['BRIEF ausente', 'INTAKE', 'spec_entregue', {}, 3, /não encontrado/],
  ['BRIEF ausente depois da ambiguidade', 'BLOCKED_AMBIGUITY', 'spec_entregue', {}, 3, /não encontrado/],
  ['BRIEF igual depois da ambiguidade', 'BLOCKED_AMBIGUITY', 'spec_entregue', { spec: { hash } }, 3, /não mudou/],
  ['incidente sem sanitizador', 'INTAKE', 'incidente_critico', { incidente: { sanitizado: false, classe: 'vazamento_pii' } }, 3, /sanitizador/],
  ['classe fora do H1', 'INTAKE', 'incidente_critico', { incidente: { sanitizado: true, classe: 'cosmetico' } }, 3, /H1/],
  ['hash diferente', 'SPEC_LOCKED', 'plano_aprovado', { spec: { hash: 'c'.repeat(64) }, forkPendente: false, writeSet: ['a'] }, 3, /spec_hash/],
  ['fork pendente', 'SPEC_LOCKED', 'plano_aprovado', { spec: { hash }, forkPendente: true, writeSet: ['a'] }, 3, /fork/],
  ['nó sem write_set', 'SPEC_LOCKED', 'plano_aprovado', { spec: { hash }, forkPendente: false, writeSet: [] }, 3, /write_set/],
  ['4ª tentativa', 'PLAN_APPROVED', 'despacho', { sessoesHoje: 0 }, 4, /teto/, { attempt: 3 }],
  ['teto de sessões do dia', 'PLAN_APPROVED', 'despacho', { sessoesHoje: 8 }, 4, /sessões no dia/],
  ['sessões não medidas', 'PLAN_APPROVED', 'despacho', {}, 3, /não medidas/],
  ['orçamento estourado', 'PLAN_APPROVED', 'despacho', { sessoesHoje: 0, orcamentoEstourado: true }, 4, /orçamento/],
  ['SUCCESS sem PR aberto', 'BUILDING', 'saida_lida', { codigo: 'SUCCESS' }, 3, /PR aberto/],
  ['refazer sem tentativa', 'BUILDING', 'saida_lida', { codigo: 'SCOPE_EXCEEDED' }, 4, /teto/, { attempt: 3 }],
  ['INFRA_ERROR sem tentativa', 'BUILDING', 'saida_lida', { codigo: 'INFRA_ERROR' }, 4, /teto/, { attempt: 3 }],
  ['saida_lida sem envelope', 'BUILDING', 'saida_lida', {}, 3, /sem Output Envelope/],
  ['NEEDS_HUMAN no saida_lida', 'BUILDING', 'saida_lida', { codigo: 'NEEDS_HUMAN' }, 3, /evento limite/],
  ['ambiguidade no saida_lida', 'BUILDING', 'saida_lida', { codigo: 'BLOCKED_AMBIGUITY' }, 3, /evento ambiguidade/],
  ['CI não verde', 'STATIC_GATES', 'ci_verde', { ci: 'nao_verde', revisorObrigatorio: false }, 3, /não está verde/],
  ['CI não verde com revisor obrigatório', 'STATIC_GATES', 'ci_verde', { ci: 'nao_verde', revisorObrigatorio: true }, 3, /não está verde/],
  ['PR sem classe medida', 'STATIC_GATES', 'ci_verde', { ci: 'verde' }, 3, /classe de risco/],
  ['CI vermelho sem tentativa', 'STATIC_GATES', 'ci_vermelho', {}, 4, /teto/, { attempt: 3 }],
  ['PASS em SHA velho', 'RED_TEAM', 'revisao_pass', { pr: pr('OPEN'), revisao: { sha: 'c'.repeat(40) } }, 3, /SHA de cabeça/],
  ['rodada de revisão além do teto', 'RED_TEAM', 'revisao_reprova', {}, 4, /rodada/, { rodada_revisao: limites.rodadas_revisao }],
  ['merge não observado', 'MERGE_QUEUE', 'merge_observado', { pr: pr('OPEN') }, 3, /MERGED/],
  ['PR ainda aberto no pr_fechado', 'MERGE_QUEUE', 'pr_fechado', { pr: pr('OPEN'), motivo: 'x' }, 3, /CLOSED/],
  ['pr_fechado sem motivo', 'MERGE_QUEUE', 'pr_fechado', { pr: pr('CLOSED') }, 3, /motivo/],
  ['E2E sem prova', 'E2E_LOCAL', 'e2e_ok', {}, 3, /E2E/],
  ['e2e_falhou sem motivo', 'E2E_LOCAL', 'e2e_falhou', { motivo: ' ' }, 3, /motivo/],
  ['manifesto que não confere', 'EVIDENCE_READY', 'pacote_pronto', { pacote: { ok: false, motivo: 'spec_hash do manifesto difere' } }, 3, /difere/],
  ['sem manifesto', 'EVIDENCE_READY', 'pacote_pronto', {}, 3, /manifesto/],
  ['sem assinatura', 'HUMAN_SIGNOFF', 'assinado', {}, 3, /assinatura/],
  ['assinatura que não confere', 'HUMAN_SIGNOFF', 'assinado', { assinatura: { ok: false, motivo: 'hash difere' } }, 3, /hash difere/],
  ['recusa sem frase', 'HUMAN_SIGNOFF', 'assinatura_recusada', {}, 3, /frase/],
  ['ambiguidade não declarada', 'BUILDING', 'ambiguidade', { codigo: 'SUCCESS' }, 3, /BLOCKED_AMBIGUITY/],
  ['limite sem limite', 'BUILDING', 'limite', {}, 3, /nenhum limite/],
  ['libera sem frase', 'CIRCUIT_BREAKER_TRIPPED', 'dono_libera', { frase: '' }, 3, /frase/],
  ['cancela sem frase', 'BUILDING', 'dono_cancela', {}, 3, /frase/],
  ['evento fora do estado', 'INTAKE', 'despacho', { sessoesHoje: 0 }, 3, /não vale em INTAKE/],
];

for (const [nome, de, evento, f, saida, motivo, remendo] of recusadas) {
  test(`recusa: ${nome}`, () => {
    const r = avaliar(tarefa(de, remendo), evento, fatos(f));
    assert.ok(!r.ok);
    assert.equal(r.saida, saida);
    assert.match(r.motivo, motivo);
  });
}

// L-20261203-212230-56ff: a reprova da rodada = teto não volta a BUILDING (D-2026-11-06-REVISAO-CONVERGENCIA item 4).
test('reprova da rodada = teto vai direto ao disjuntor; as anteriores voltam a BUILDING', () => {
  for (const teto of [limites.rodadas_revisao, 3]) {
    const f: Fatos = { limites: { ...limites, rodadas_revisao: teto } };
    for (let rodada = 1; rodada <= teto; rodada++) {
      const r = avaliar(tarefa('RED_TEAM', { rodada_revisao: rodada - 1 }), 'revisao_reprova', f);
      assert.ok(r.ok, r.ok ? '' : r.motivo);
      assert.deepEqual([r.para, r.rodada_revisao], [rodada < teto ? 'BUILDING' : 'CIRCUIT_BREAKER_TRIPPED', rodada], `teto ${teto}, ${rodada}ª reprova`);
    }
  }
});

test('depois da reprova do teto não existe outra rodada que chegue a MERGE_QUEUE', () => {
  let atual = tarefa('RED_TEAM');
  // evento recusado não move a tarefa, como no motor
  const tenta = (evento: Evento, f: Omit<Fatos, 'limites'> = {}) => {
    const r = avaliar(atual, evento, fatos(f));
    if (r.ok) atual = { ...atual, estado: r.para, attempt: r.attempt, rodada_revisao: r.rodada_revisao };
  };
  for (let rodada = 1; rodada <= limites.rodadas_revisao; rodada++) {
    tenta('revisao_reprova');
    tenta('saida_lida', { codigo: 'SUCCESS', pr: pr('OPEN') });
    tenta('ci_verde', { ci: 'verde', revisorObrigatorio: true });
  }
  tenta('revisao_pass', { pr: pr('OPEN'), revisao: { sha: head } });
  assert.deepEqual([atual.estado, atual.rodada_revisao], ['CIRCUIT_BREAKER_TRIPPED', limites.rodadas_revisao]);
});

test('cada um dos 9 códigos do C2 tem ao menos uma linha', () => {
  const tratados = new Set(TRANSICOES.flatMap((l): readonly CodigoSaida[] => ('codigos' in l ? l.codigos : [])));
  assert.equal(CodigoSaida.options.length, 9);
  assert.deepEqual(CodigoSaida.options.filter((c) => !tratados.has(c)), []);
});

test('limite: cada condição da linha basta sozinha', () => {
  const casos: [Omit<Fatos, 'limites'>, Partial<EstadoTarefa>][] = [
    [{}, { attempt: 3 }], [{}, { rodada_revisao: limites.rodadas_revisao }], [{ orcamentoEstourado: true }, {}],
    [{ codigo: 'LOOP_DETECTED' }, {}], [{ codigo: 'BUDGET_EXCEEDED' }, {}], [{ codigo: 'NEEDS_HUMAN' }, {}],
  ];
  for (const [f, remendo] of casos) assert.ok(avaliar(tarefa('BUILDING', remendo), 'limite', fatos(f)).ok, JSON.stringify([f, remendo]));
});

test('estado final não aceita limite nem cancelamento', () => {
  for (const estado of FINAIS) {
    assert.equal(avaliar(tarefa(estado), 'limite', fatos({ codigo: 'NEEDS_HUMAN' })).ok, false);
    assert.equal(avaliar(tarefa(estado), 'dono_cancela', fatos({ frase: 'x' })).ok, false);
  }
  for (const estado of NAO_FINAIS) assert.ok(avaliar(tarefa(estado), 'dono_cancela', fatos({ frase: 'x' })).ok, estado);
});

test('contadores: o que cada transição gasta', () => {
  const conta = (de: Estado, evento: Evento, f: Omit<Fatos, 'limites'>) => {
    const r = avaliar(tarefa(de, { attempt: 1, rodada_revisao: 1 }), evento, fatos(f));
    assert.ok(r.ok);
    return [r.attempt, r.rodada_revisao];
  };
  assert.deepEqual(conta('PLAN_APPROVED', 'despacho', { sessoesHoje: 0 }), [2, 1]);
  assert.deepEqual(conta('BUILDING', 'saida_lida', { codigo: 'INFRA_ERROR' }), [2, 1]);
  assert.deepEqual(conta('BUILDING', 'saida_lida', { codigo: 'SUCCESS', pr: pr('OPEN') }), [1, 1]);
  assert.deepEqual(conta('STATIC_GATES', 'ci_vermelho', {}), [2, 1]);
  assert.deepEqual(conta('RED_TEAM', 'revisao_reprova', {}), [1, 2]);
  assert.deepEqual(conta('CIRCUIT_BREAKER_TRIPPED', 'dono_libera', { frase: 'x' }), [0, 1]);
});

test('teto da caixa: o despacho recusado pela caixa para o motor sem gastar tentativa', () => {
  for (const de of ['PLAN_APPROVED', 'FAST_TRACK_HOTFIX', 'BUILDING'] as const) {
    const r = avaliar(tarefa(de), 'despacho', fatos({ sessoesHoje: 0, tetoDaCaixa: true }));
    assert.ok(r.ok, r.ok ? '' : r.motivo);
    assert.equal(r.linha.id, 'teto-caixa');
    assert.equal(r.para, 'CIRCUIT_BREAKER_TRIPPED');
    assert.equal(r.attempt, 1, `${de}: a parada não gasta tentativa`);
  }
  // sem o fato, o despacho segue pela linha comum
  const comum = avaliar(tarefa('PLAN_APPROVED'), 'despacho', fatos({ sessoesHoje: 0, tetoDaCaixa: false }));
  assert.ok(comum.ok);
  assert.equal(comum.linha.id, 'despacho');
});

test('repetida: o despacho nunca é repetição (a parada pelo teto não vira "repetido")', () => {
  assert.equal(repetida(tarefa('CIRCUIT_BREAKER_TRIPPED'), 'despacho', { evento: 'despacho', para: 'CIRCUIT_BREAKER_TRIPPED' }), false);
  assert.equal(repetida(tarefa('BUILDING'), 'despacho', { evento: 'despacho', para: 'BUILDING' }), false);
});

test('repetida: mesmo evento já no destino', () => {
  assert.equal(repetida(tarefa('SPEC_LOCKED'), 'spec_entregue', { evento: 'spec_entregue', para: 'SPEC_LOCKED' }), true);
  // chegou ao estado por outro evento: não é repetição, é evento inválido
  assert.equal(repetida(tarefa('SPEC_LOCKED'), 'spec_entregue', { evento: 'plano_aprovado', para: 'SPEC_LOCKED' }), false);
  assert.equal(repetida(tarefa('SPEC_LOCKED'), 'spec_entregue', undefined), false);
  // há linha para (estado, evento): é evento novo
  assert.equal(repetida(tarefa('BUILDING'), 'saida_lida', { evento: 'saida_lida', para: 'BUILDING' }, hash), false);
});

test('repetida: o mesmo Output Envelope não conta de novo', () => {
  const lida = tarefa('BUILDING', { saidas: [{ attempt: 1, evento: 'saida_lida', sha256: hash, codigo_declarado: 'GATE_FAILED' }] });
  const ultima = { evento: 'saida_lida', para: 'BUILDING' } as const;
  assert.equal(repetida(lida, 'saida_lida', ultima, hash), true);
  assert.equal(repetida(lida, 'saida_lida', ultima, 'c'.repeat(64)), false);
  // fora do mesmo destino o envelope consumido não é repetição (A4): outra transição depois, estado outro, sem trilha
  assert.equal(repetida(lida, 'saida_lida', { evento: 'ci_vermelho', para: 'BUILDING' }, hash), false);
  assert.equal(repetida(lida, 'saida_lida', { evento: 'saida_lida', para: 'STATIC_GATES' }, hash), false);
  assert.equal(repetida(lida, 'saida_lida', undefined, hash), false);
  // o envelope é de quem o consumiu: para outro evento não há repetição
  assert.equal(repetida(lida, 'limite', { evento: 'limite', para: 'BUILDING' }, hash), false);
});
