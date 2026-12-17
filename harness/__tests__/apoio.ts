/** Um mundo de mentira para as transições inteiras: plano, BRIEF, `gh`, caixa e relógio falsos; estado, trilha e fila de verdade. */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { executar } from '../cli.ts';
import { lerEstado } from '../engine/armazem.ts';
import { lerTrilha } from '../engine/auditoria.ts';
import type { Opcoes } from '../engine/contexto.ts';
import { ErroDoMotor } from '../engine/erros.ts';
import { acertarTrilha, gravarComTrilha, linhaDaTrilha } from '../engine/registro.ts';
import { transicionar } from '../engine/transicao.ts';
import type { EstadoTarefa } from '../schemas/estado-tarefa.ts';
import type { Evento } from '../schemas/evento.ts';
import type { OutputEnvelope } from '../schemas/output-envelope.ts';
import { ambienteFalso, BASE, ok, SPEC, tarefa } from './ambiente-falso.ts';
import { escrever } from './pastas.ts';

export const NO = 'DEMO';
export const LACUNA = 'L-20261203-120000-abcd';
export const CABECA = 'a'.repeat(40);
/** Os campos do Output Envelope que provam o E2E da cabeça do PR. */
export const E2E = { papel: 'testador-e2e', head_sha: CABECA, gates_locais: [{ nome: 'e2e', exit: 0 }] } satisfies Partial<OutputEnvelope>;
export const DESPACHO = { rotina: 'maestro', sessao: 's1' };
export const LIBERA = { frase: 'segue', sessao: 'dono' };

export function mundo(id: string = NO) {
  const gh = {
    chamadas: [] as string[][], estado: 'OPEN', checks: ['pass', 'skipping'], arquivos: ['app/demo.ts'], falha: false,
  };
  const classe = { revisor: false as unknown, status: 0 };
  const caixa = { chamadas: [] as string[], sessoesHoje: 0, posse: undefined as unknown, recusa: undefined as undefined | { comando: string; status: number } };
  const relogio = { agora: new Date('2026-12-03T15:00:00.000Z') };
  const amb = ambienteFalso({
    agora: () => relogio.agora,
    git: () => ok(`${BASE}\n`),
    gh: (args) => {
      gh.chamadas.push([...args]);
      if (gh.falha) return { status: 1, stdout: '', stderr: 'gh fora do ar' };
      if (args[1] === 'view') return ok(JSON.stringify({ state: gh.estado, headRefOid: CABECA }));
      if (args[1] === 'diff') return ok(gh.arquivos.map((a) => `diff --git a/${a} b/${a}\n+linha\n`).join(''));
      const verde = gh.checks.every((b) => b !== 'fail' && b !== 'pending');
      return { status: verde ? 0 : 8, stdout: JSON.stringify(gh.checks.map((bucket) => ({ bucket }))), stderr: '' };
    },
    classeRisco: () => ({ status: classe.status, stdout: JSON.stringify({ revisor: classe.revisor }), stderr: 'sem classe' }),
    caixa: (args) => {
      caixa.chamadas.push(args.join(' '));
      if (caixa.recusa?.comando === args[0]) return { status: caixa.recusa?.status ?? 1, stdout: '', stderr: 'RECUSA a caixa disse não' };
      if (args[0] === 'show') return ok(JSON.stringify({ id: args[1], no: NO, posse: caixa.posse }));
      return ok(args[0] === 'pulso' ? `SESSOES HOJE ${caixa.sessoesHoje}/8\n` : '');
    },
  });
  escrever(amb.repo, `docs/plano/nos/${NO}.md`, `---\nid: "${NO}"\nwrite_set: ["harness/**", "app/**"]\n---\n# ${NO}\n`);
  escrever(amb.repo, SPEC, '# BRIEF de mentira\n');

  const estado = (de = id) => lerEstado(amb.raiz, de) as EstadoTarefa;
  const trilha = () => lerTrilha(amb.raiz);
  const fila = () => (existsSync(amb.turno) ? readdirSync(amb.turno).map((n) => readFileSync(join(amb.turno, n), 'utf8')).join('') : '');
  /** Põe a tarefa num estado, com uma linha `acao` na trilha, que não conta como transição. */
  const semear = (muda: Partial<EstadoTarefa> = {}) => {
    const antes = acertarTrilha(amb.raiz, muda.task_id ?? id);
    const nova = { ...(antes ?? tarefa({ task_id: id, tipo: id.startsWith('L-') ? 'lacuna' : 'no', estado: 'INTAKE' })), ...muda };
    gravarComTrilha(amb.raiz, nova, linhaDaTrilha({ amb, tarefa: nova, evento: 'spec_entregue', opcoes: {} }, 'acao', nova.estado));
  };
  const envelope = (campos: Partial<OutputEnvelope> = {}): { saida: string } => {
    const caminho = `.harness/saida/${campos.attempt ?? 1}.json`;
    escrever(amb.repo, caminho, JSON.stringify({
      versao: 1, task_id: id, attempt: 1, papel: 'implementador', codigo_declarado: 'SUCCESS', branch: 'feat/x',
      arquivos_tocados: [], gates_locais: [], lacunas_registradas: [], resumo: 'r', ...campos,
    }));
    return { saida: caminho };
  };

  const vai = (evento: Evento, opcoes: Opcoes = {}): Promise<string> => transicionar(amb, id, evento, opcoes);
  const gravado = () => [estado(), trilha(), fila()];
  const passa = async (para: EstadoTarefa['estado'], evento: Evento, opcoes?: Opcoes): Promise<string> => {
    const dito = await vai(evento, opcoes);
    assert.equal(estado().estado, para, dito);
    return dito;
  };
  /** Recusa com o código e o motivo certos, sem gravar nada: sair 3 por outra guarda não prova o teste. */
  const recusa = async (codigo: number, motivo: RegExp, evento: Evento, opcoes?: Opcoes) => {
    const antes = gravado();
    await assert.rejects(vai(evento, opcoes), (e) => {
      assert.ok(e instanceof ErroDoMotor, String(e));
      assert.match(e.message, motivo);
      assert.equal(e.codigo, codigo, e.message);
      return true;
    });
    assert.deepEqual(gravado(), antes);
  };
  const repete = async (evento: Evento, opcoes?: Opcoes) => {
    const antes = gravado();
    assert.match(await vai(evento, opcoes), /^repetido/);
    assert.deepEqual(gravado(), antes);
  };
  /** O mesmo mundo pela CLI: o código de saída e o que foi impresso. */
  const rodar = async (...argv: string[]): Promise<{ codigo: number; saida: string; erro: string }> => {
    const [saida, erro]: [string[], string[]] = [[], []];
    const codigo = await executar(argv, { ...amb, saida: (l) => void saida.push(l), erro: (l) => void erro.push(l) });
    return { codigo, saida: saida.join('\n'), erro: erro.join('\n') };
  };
  return { amb, gh, classe, caixa, relogio, estado, trilha, fila, gravado, semear, envelope, vai, passa, recusa, repete, rodar };
}
