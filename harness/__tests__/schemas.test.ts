// BRIEF HARNESS C-7: um caso válido e um inválido por borda dos contratos do §4. Cada borda é um par de remendos sobre
// o exemplo do contrato: o primeiro ainda passa, o segundo não. `undefined` tira o campo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { z } from 'zod';
import { CodigoSaida } from '../schemas/codigo-saida.ts';
import { Estado } from '../schemas/estado.ts';
import { Evento } from '../schemas/evento.ts';
import { InputEnvelope } from '../schemas/input-envelope.ts';
import { Limites } from '../schemas/limites.ts';

type Remendo = Record<string, unknown>;
type Borda = [nome: string, passa: Remendo, recusa: Remendo];

function contrato(nome: string, esquema: z.ZodType, exemplo: Remendo, bordas: Borda[]): void {
  const todas: Borda[] = [['versao desconhecida', { versao: 1 }, { versao: 2 }], ...bordas];
  for (const [borda, passa, recusa] of todas) {
    test(`${nome}: ${borda}`, () => {
      const ok = esquema.safeParse({ ...exemplo, ...passa });
      assert.ok(ok.success, JSON.stringify(ok.error?.issues));
      assert.equal(esquema.safeParse({ ...exemplo, ...recusa }).success, false);
    });
  }
}

const sha1 = 'a'.repeat(40);
const sha256 = 'b'.repeat(64);

for (const [nome, esquema, passa, recusa] of [
  ['CodigoSaida', CodigoSaida, 'NOT_REPRODUCED', 'PASS'],
  ['Estado', Estado, 'FAST_TRACK_HOTFIX', 'PRONTO'],
  ['Evento', Evento, 'dono_cancela', 'deploy'],
] as const) {
  test(`${nome}: valor do contrato passa, valor de fora é recusado`, () => {
    assert.equal(esquema.safeParse(passa).success, true);
    assert.equal(esquema.safeParse(recusa).success, false);
  });
}

contrato('InputEnvelope', InputEnvelope, {
  versao: 1, task_id: 'HARNESS', spec_id: 'docs/x-brief.md', spec_hash: sha256, role: 'implementador', model: 'sonnet',
  attempt: 1, max_attempts: 3, base_sha: sha1, allowed_paths: ['harness/**'], forbidden_paths: [], token_budget: 1000,
  regras_jit: [], autorizacao: 'dono: executa', contexto: [],
}, [
  ['task_id é lacuna ou nó', { task_id: 'L-20261203-005804-141e' }, { task_id: 'harness' }],
  ['spec_hash é sha256', { spec_hash: '0'.repeat(64) }, { spec_hash: sha1 }],
  ['base_sha é sha1', { base_sha: '0'.repeat(40) }, { base_sha: 'abc123' }],
  ['papel da lista', { role: 'merge-resolver' }, { role: 'maestro' }],
  ['attempt começa em 1', { attempt: 1 }, { attempt: 0 }],
  ['max_attempts começa em 1', { max_attempts: 1 }, { max_attempts: 0 }],
  ['allowed_paths não é vazio', { allowed_paths: ['a'] }, { allowed_paths: [] }],
  ['token_budget positivo', { token_budget: 1 }, { token_budget: 0 }],
  ['autorizacao citada', { autorizacao: 'x' }, { autorizacao: '' }],
  ['faixa de contexto é par', { contexto: [{ caminho: 'a', faixas: [[1, 2]] }] }, { contexto: [{ caminho: 'a', faixas: [[1]] }] }],
]);

const limites = {
  versao: 1, posse_h: 12, despachos_max: 3, sessoes_dia: 8, rodadas_revisao: 2, vagas_pesadas: 2, builders_paralelos: 3,
  orcamento: { percentil: 90, fator: 1.5, janela_dias: 30 },
};
const orcamento = (remendo: Remendo): Remendo => ({ orcamento: { ...limites.orcamento, ...remendo } });

contrato('Limites', Limites, limites, [
  ...(['posse_h', 'despachos_max', 'sessoes_dia', 'rodadas_revisao', 'vagas_pesadas', 'builders_paralelos'] as const)
    .map((campo): Borda => [`${campo} é inteiro positivo`, { [campo]: 1 }, { [campo]: 0 }]),
  ['teto ausente não tem padrão', { posse_h: 12 }, { posse_h: undefined }],
  ['percentil de 1 a 100', orcamento({ percentil: 100 }), orcamento({ percentil: 101 })],
  ['fator positivo', orcamento({ fator: 0.5 }), orcamento({ fator: 0 })],
  ['janela em dias inteiros', orcamento({ janela_dias: 1 }), orcamento({ janela_dias: 1.5 })],
]);
