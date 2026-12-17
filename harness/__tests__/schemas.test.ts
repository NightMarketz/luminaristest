// BRIEF HARNESS C-7: um caso válido e um inválido por borda dos contratos do §4. Cada borda é um par de remendos sobre
// o exemplo do contrato: o primeiro ainda passa, o segundo não. `undefined` tira o campo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { z } from 'zod';
import { CodigoSaida } from '../schemas/codigo-saida.ts';
import { Estado } from '../schemas/estado.ts';
import { EstadoTarefa } from '../schemas/estado-tarefa.ts';
import { Evento } from '../schemas/evento.ts';
import { InputEnvelope } from '../schemas/input-envelope.ts';
import { Limites } from '../schemas/limites.ts';
import { LinhaAuditoria } from '../schemas/linha-auditoria.ts';
import { hashDoManifestoDeRelease, ManifestoRelease } from '../schemas/manifesto-release.ts';
import { hashDoManifesto, Manifesto } from '../schemas/manifesto.ts';
import { OutputEnvelope } from '../schemas/output-envelope.ts';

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
const quando = '2026-12-03T12:00:00.000Z';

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

const saida = {
  versao: 1, task_id: 'HARNESS', attempt: 1, papel: 'implementador', codigo_declarado: 'SUCCESS', branch: 'feat/x',
  arquivos_tocados: [], gates_locais: [{ nome: 'tsc', exit: 0 }], lacunas_registradas: [], resumo: 'ok',
};
const bloqueio = { pergunta: 'qual?', opcoes: ['a', 'b'] };

contrato('OutputEnvelope', OutputEnvelope, saida, [
  ['BLOCKED_AMBIGUITY exige bloqueio', { codigo_declarado: 'BLOCKED_AMBIGUITY', bloqueio }, { codigo_declarado: 'BLOCKED_AMBIGUITY' }],
  ['bloqueio tem 2 opções ou mais', { bloqueio }, { bloqueio: { pergunta: 'qual?', opcoes: ['a'] } }],
  ['código declarado da lista', { codigo_declarado: 'GATE_FAILED' }, { codigo_declarado: 'FAIL' }],
  ['papel é um role do InputEnvelope', { papel: 'revisor-independente' }, { papel: 'revisor' }],
  ['papel é obrigatório', { papel: 'implementador' }, { papel: undefined }],
  ['head_sha, se vier, é sha1', { head_sha: sha1 }, { head_sha: 'HEAD' }],
  ['resumo até 2000', { resumo: 'x'.repeat(2000) }, { resumo: 'x'.repeat(2001) }],
  ['attempt começa em 1', { attempt: 1 }, { attempt: 0 }],
  ['campo a mais', {}, { aprovado: true }],
  ['campo a mais num gate', { gates_locais: [{ nome: 'e2e', exit: 0 }] }, { gates_locais: [{ nome: 'e2e', exit: 0, aviso: 'x' }] }],
  ['campo a mais no bloqueio', { bloqueio }, { bloqueio: { ...bloqueio, recomendada: 'a' } }],
]);

contrato('EstadoTarefa', EstadoTarefa, {
  versao: 1, task_id: 'HARNESS', tipo: 'no', estado: 'INTAKE', spec_id: 'docs/x-brief.md', autorizacao: 'dono: executa',
  attempt: 0, rodada_revisao: 0, saidas: [], atualizado_em: quando,
}, [
  ['attempt começa em 0', { attempt: 0 }, { attempt: -1 }],
  ['rodada_revisao começa em 0', { rodada_revisao: 0 }, { rodada_revisao: -1 }],
  ['tipo é lacuna ou nó', { tipo: 'lacuna' }, { tipo: 'pr' }],
  ['estado da lista', { estado: 'CANCELLED' }, { estado: 'PRONTO' }],
  ['autorizacao citada', { autorizacao: 'x' }, { autorizacao: '' }],
  ['saída lida guarda o código declarado', { saidas: [{ attempt: 1, evento: 'saida_lida', sha256, codigo_declarado: 'SUCCESS' }] }, { saidas: [{ attempt: 1, evento: 'saida_lida', sha256 }] }],
  ['saída lida guarda o evento que a consumiu', { saidas: [{ attempt: 1, evento: 'limite', sha256, codigo_declarado: 'SUCCESS' }] }, { saidas: [{ attempt: 1, sha256, codigo_declarado: 'SUCCESS' }] }],
  ['atualizado_em é instante ISO', { atualizado_em: quando }, { atualizado_em: '03/12/2026' }],
]);

contrato('LinhaAuditoria', LinhaAuditoria, { versao: 1, ts: quando, ator: 'motor', tipo: 'transicao' }, [
  ['ator da lista', { ator: 'dono' }, { ator: 'agente' }],
  ['tipo da lista', { tipo: 'acao' }, { tipo: 'nota' }],
  ['comando até 500', { comando: 'x'.repeat(500) }, { comando: 'x'.repeat(501) }],
  ['de/para são estados', { de: 'INTAKE', para: 'SPEC_LOCKED', evento: 'spec_entregue' }, { de: 'INICIO' }],
  ['evento da lista', { evento: 'despacho' }, { evento: 'deploy' }],
  ['ts é instante ISO', { ts: quando }, { ts: 'ontem' }],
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

const arquivo = { caminho: 'e2e/trace.zip', sha256, bytes: 0 };
const assinatura = { quem: 'dono', quando, sha256_manifesto: sha256, frase: 'assino' };

const manifesto = {
  versao: 1, task_id: 'HARNESS', spec_id: 'docs/x-brief.md', spec_hash: sha256, pr: 1, merge_sha: sha1,
  arquivos: [arquivo], gerado_em: quando,
};

contrato('Manifesto', Manifesto, manifesto, [
  ['assinatura só depois de assinado, e do dono', { assinatura }, { assinatura: { ...assinatura, quem: 'motor' } }],
  ['assinatura cita a frase', { assinatura: undefined }, { assinatura: { ...assinatura, frase: '' } }],
  ['release só existe depois de assinado; quando existe, segue o formato', { release: undefined }, { release: 'v1' }],
  ['merge_sha é sha1', { merge_sha: '0'.repeat(40) }, { merge_sha: sha256 }],
  ['caminho relativo à pasta de evidência', { arquivos: [{ ...arquivo, caminho: 'a..b/c' }] }, { arquivos: [{ ...arquivo, caminho: '../fora' }] }],
  ['caminho sem `..` depois de quebra de linha', { arquivos: [{ ...arquivo, caminho: 'a\nb/c' }] }, { arquivos: [{ ...arquivo, caminho: 'a\nb/../../fora' }] }],
  ['caminho sem raiz', { arquivos: [arquivo] }, { arquivos: [{ ...arquivo, caminho: '/etc/x' }] }],
  ['caminho sem letra de unidade', { arquivos: [arquivo] }, { arquivos: [{ ...arquivo, caminho: 'C:/x' }] }],
  ['hash de arquivo é sha256', { arquivos: [arquivo] }, { arquivos: [{ ...arquivo, sha256: sha1 }] }],
  ['bytes não negativo', { arquivos: [arquivo] }, { arquivos: [{ ...arquivo, bytes: -1 }] }],
]);

const noRelease = { task_id: 'HARNESS', sha256_manifesto: sha256 };

contrato('ManifestoRelease', ManifestoRelease, { versao: 1, release: 'release-20261203-1200', tarefas: [noRelease], gerado_em: quando }, [
  ['nome no formato', { release: 'release-20261231-2359' }, { release: 'v1' }],
  ['nome obrigatório', { release: 'release-20261203-1200' }, { release: undefined }],
  ['ao menos uma tarefa', { tarefas: [noRelease] }, { tarefas: [] }],
  ['tarefa não se repete', { tarefas: [noRelease, { ...noRelease, task_id: 'OUTRA' }] }, { tarefas: [noRelease, noRelease] }],
  ['tarefa traz o hash do manifesto dela', { tarefas: [noRelease] }, { tarefas: [{ task_id: 'HARNESS' }] }],
  ['assinatura do dono', { assinatura }, { assinatura: { ...assinatura, quem: 'motor' } }],
]);

test('hash do manifesto da tarefa: gravar release e assinatura depois não o muda', () => {
  const antes = hashDoManifesto(manifesto);
  assert.equal(hashDoManifesto({ ...manifesto, release: 'release-20261203-1200', assinatura }), antes);
});

test('hash do manifesto da tarefa: todo outro campo entra, inclusive um estranho ao schema', () => {
  const antes = hashDoManifesto(manifesto);
  const outros: Remendo[] = [
    { versao: 2 }, { task_id: 'OUTRA' }, { spec_id: 'docs/y-brief.md' }, { spec_hash: 'c'.repeat(64) }, { pr: 2 },
    { merge_sha: 'd'.repeat(40) }, { arquivos: [] }, { arquivos: [{ ...arquivo, bytes: 1 }] },
    { gerado_em: '2026-12-04T12:00:00.000Z' }, { extra: true },
  ];
  for (const remendo of outros) assert.notEqual(hashDoManifesto({ ...manifesto, ...remendo }), antes, JSON.stringify(remendo));
});

test('hash do manifesto da tarefa: a ordem das chaves não conta', () => {
  assert.equal(hashDoManifesto(Object.fromEntries(Object.entries(manifesto).reverse())), hashDoManifesto(manifesto));
});

test('hash do manifesto de release: o nome entra, a assinatura não', () => {
  const pacote = { versao: 1, release: 'release-20261203-1200', tarefas: [noRelease], gerado_em: quando };
  assert.equal(hashDoManifestoDeRelease({ ...pacote, assinatura }), hashDoManifestoDeRelease(pacote));
  assert.notEqual(hashDoManifestoDeRelease({ ...pacote, release: 'release-20261204-1200' }), hashDoManifestoDeRelease(pacote));
});
