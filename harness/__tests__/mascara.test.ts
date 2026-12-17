// J3, L-20261216-153140-b321: nenhum texto livre chega ao disco com dado pessoal. Um teste por caminho, lendo o que foi gravado.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { gravarEstado, lerEstado } from '../engine/armazem.ts';
import { lerTrilha } from '../engine/auditoria.ts';
import { espelharNaCaixa } from '../engine/caixa.ts';
import type { Colhido, Opcoes } from '../engine/contexto.ts';
import { ErroDoMotor } from '../engine/erros.ts';
import { anotarNaFila, type ItemDaFila } from '../engine/fila.ts';
import { executor } from '../engine/processo.ts';
import { acertarTrilha, campoDoComando, gravarComTrilha, linhaDaTrilha } from '../engine/registro.ts';
import type { Estado } from '../schemas/estado.ts';
import { EstadoTarefa } from '../schemas/estado-tarefa.ts';
import type { Evento } from '../schemas/evento.ts';
import { ambienteFalso, tarefa } from './ambiente-falso.ts';
import { pastaNova } from './pastas.ts';

const CRU = 'Ana 529.982.247-25, 11222333000181, ana@exemplo.com, (11) 98765-4321';
const LIMPO = 'Ana [CPF], [CNPJ], [e-mail], [telefone]';
const DADO = /529\.982|11222333|ana@exemplo|98765-4321/;
/** O que o motor, a caixa ou uma pessoa relê depois: nada disto pode mudar. */
const IDS = 'PR #1653, L-20261124-193622-4901, 920c2e385, L-20261121-220641-5322, 1ca526c6622dc46fbbfbf12875bcbc6178e571bd, release-20261216-1530, '
  + `2026-12-16T15:00:00.000Z, 16/12/2026, B-3b, ${'1234567890'.repeat(6)}abcd`;

/** Todo arquivo de `pasta`, num texto só. */
const noDisco = (pasta: string): string =>
  readdirSync(pasta, { recursive: true, withFileTypes: true }).filter((e) => e.isFile())
    .map((e) => readFileSync(join(e.parentPath, e.name), 'utf8')).join('\n');

const doDono = (opcoes: Opcoes) =>
  linhaDaTrilha({ amb: ambienteFalso(), tarefa: tarefa(), evento: 'dono_cancela', opcoes }, 'transicao', 'CANCELLED');

test('trilha: frase e motivo saem mascarados, e os ids citados neles ficam', () => {
  const raiz = pastaNova();
  gravarComTrilha(raiz, tarefa({ estado: 'CANCELLED' }), doDono({ frase: `${CRU}; ${IDS}`, motivo: CRU }));
  const [linha] = lerTrilha(raiz);
  assert.equal(campoDoComando(linha, 'frase'), `${LIMPO}; ${IDS}`);
  assert.equal(campoDoComando(linha, 'motivo'), LIMPO);
  assert.doesNotMatch(noDisco(raiz), DADO);
});

test('trilha: documento colado em "nº", CPF com barra e dados unidos por ponto não ficam no arquivo', () => {
  const raiz = pastaNova();
  const frase = `CPF nº529.982.247-25, CNPJ nº11.222.333/0001-81, tel nº11987654321, 529.982.247/25, 11987654321.11912345678; ${IDS}`;
  gravarComTrilha(raiz, tarefa({ estado: 'CANCELLED' }), doDono({ frase }));
  assert.equal(campoDoComando(lerTrilha(raiz)[0], 'frase'),
    `CPF nº[CPF], CNPJ nº[CNPJ], tel nº[telefone], [CPF], [telefone].[telefone]; ${IDS}`);
  assert.doesNotMatch(noDisco(raiz), /529\.982|11\.222|11987654321|11912345678/);
});

test('trilha: a linha que espera dentro do estado também está mascarada, e entra na trilha uma vez só', () => {
  const raiz = pastaNova();
  gravarEstado(raiz, { ...tarefa(), linha_pendente: doDono({ frase: CRU }) });
  assert.match(noDisco(raiz), /\[CPF\]/);
  assert.doesNotMatch(noDisco(raiz), DADO);
  for (let vez = 0; vez < 2; vez++) acertarTrilha(raiz, 'DEMO');
  assert.deepEqual(lerTrilha(raiz).map((l) => campoDoComando(l, 'frase')), [LIMPO]);
});

test('trilha: os campos que o motor relê vão como vieram, mesmo com cara de telefone', () => {
  const sha256_assinado = '1234567890'.repeat(6) + '1234';
  const ids = { sessao: '11987654321', rotina: '2133445566', release: 'release-20261216-1530' };
  const ctx = { amb: ambienteFalso(), tarefa: tarefa(), evento: 'assinado' as const, opcoes: { ...ids, frase: '' } };
  const linha = linhaDaTrilha(ctx, 'transicao', 'DONE', { sha256_assinado });
  assert.deepEqual(JSON.parse(linha.comando as string), { ...ids, frase: '', sha256_assinado });
});

test('trilha: o limite de 500 é medido depois da máscara', () => {
  const longo = `${'a'.repeat(480)}@exemplo.com`;
  assert.equal(campoDoComando(doDono({ frase: longo, motivo: 'x'.repeat(300) }), 'frase'), '[e-mail]');
  assert.throws(() => doDono({ frase: 'a@b.co '.repeat(60) }), (e) => e instanceof ErroDoMotor && e.codigo === 3);
});

test('estado: a autorização citada sai mascarada; o resto do estado fica igual', () => {
  const raiz = pastaNova();
  const antes = EstadoTarefa.parse(tarefa({
    task_id: 'L-20261124-193622-4901', tipo: 'lacuna', pr: 1653, head_sha: '1'.repeat(40), spec_hash: '2133445566'.repeat(6) + 'abcd',
    release: 'release-20261216-1530', autorizacao: `${CRU}; ${IDS}`,
  }));
  gravarEstado(raiz, antes);
  assert.deepEqual(lerEstado(raiz, antes.task_id), { ...antes, autorizacao: `${LIMPO}; ${IDS}` });
  assert.doesNotMatch(noDisco(raiz), DADO);
});

test('fila do dono: pergunta, opções e o que destrava saem mascarados; o alvo fica, e repetir não duplica', () => {
  const turno = pastaNova();
  const item: ItemDaFila = {
    tipo: 'fork', alvo: 'L-20261124-193622-4901', fila: 'fila-produto-fiscal', travou: `${CRU}; ${IDS}`,
    opcoes: [`usar ${CRU}`, 'CPF 529.982.247\n-25'], destrava: CRU,
  };
  const agora = new Date(2026, 11, 16, 9, 5);
  const texto = readFileSync(anotarNaFila(turno, item, agora), 'utf8');
  for (const linha of [
    `- Travou: ${LIMPO}; ${IDS}`, `- Opção 1: usar ${LIMPO}`, '- Opção 2: CPF [CPF]', `- Destrava: ${LIMPO}`,
  ]) assert.ok(texto.includes(`${linha}\n`), linha);
  assert.match(texto, /^## fork · L-20261124-193622-4901 · /m);
  assert.doesNotMatch(noDisco(turno), DADO);
  anotarNaFila(turno, item, agora);
  assert.equal(noDisco(turno), texto);
});

// Contra a caixa de verdade, em pasta temporária: o que conta é o que ela gravou.
for (const [nome, evento, para, opcoes, colhido, motivo, destino] of [
  ['frase do cancelamento', 'dono_cancela', 'CANCELLED', { frase: `${CRU}; ${IDS}` }, { fatos: {} }, 'm', `${LIMPO}; ${IDS}`],
  ['motivo do cancelamento', 'dono_cancela', 'CANCELLED', {}, { fatos: {} }, CRU, LIMPO],
  ['motivo do disjuntor', 'limite', 'CIRCUIT_BREAKER_TRIPPED', {}, { fatos: {} }, CRU, LIMPO],
  ['pergunta da ambiguidade, quebrada no meio do CPF', 'ambiguidade', 'BLOCKED_AMBIGUITY', {},
    { fatos: {}, pergunta: 'é do 529.982.247\n-25?' }, 'm', 'fork: é do [CPF]?'],
] as [string, Evento, Estado, Opcoes, Colhido, string, string][]) {
  test(`caixa real: ${nome} sai sem dado pessoal`, () => {
    const pasta = pastaNova();
    const caixa = executor(process.execPath, [fileURLToPath(new URL('../../scripts/lacunas.mjs', import.meta.url))], pasta, {
      ...process.env, LUMINARIS_LACUNAS_DIR: join(pasta, 'lacunas'), LUMINARIS_TURNO_DIR: join(pasta, 'turno'),
      LACUNAS_TOOLS_DIR: join(pasta, 'tools'),
    });
    const add = caixa(['add', '--local', 'a.ts:1', '--classe', 'defeito', '--o-que', 'de mentira', '--evidencia', 'e',
      '--dominio', 'engenharia', '--gravidade', 'G4', '--exposicao', 'E4', '--deteccao', 'ruidoso', '--certeza', 'assumido']);
    const id = /L-\d{8}-\d{6}-[0-9a-f]{4}/.exec(add.stdout)?.[0] ?? assert.fail(add.stderr);
    const ctx = { amb: ambienteFalso({ caixa }), evento, opcoes, tarefa: tarefa({ task_id: id, tipo: 'lacuna' }) };
    espelharNaCaixa(ctx, para, colhido, motivo);
    assert.equal((JSON.parse(caixa(['show', id]).stdout) as { destino: string }).destino, destino);
    assert.doesNotMatch(noDisco(pasta), DADO);
  });
}
