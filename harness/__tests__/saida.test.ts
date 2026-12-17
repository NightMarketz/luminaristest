import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs, { linkSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { dirname, join } from 'node:path';
import { mock, test } from 'node:test';
import { lerEstado } from '../engine/armazem.ts';
import { lerTrilha, ultimaLinha } from '../engine/auditoria.ts';
import { type Colhido, lerLimites, type Opcoes } from '../engine/contexto.ts';
import { ErroDoMotor } from '../engine/erros.ts';
import { avaliar, repetida } from '../engine/maquina.ts';
import { acertarTrilha, gravarComTrilha, linhaDaTrilha } from '../engine/registro.ts';
import { ambiguidade, type ContextoDaSaida, e2eOk, entregue, limite, mortaJaContada, revisaoPass, saidaLida } from '../engine/saida.ts';
import { EstadoTarefa } from '../schemas/estado-tarefa.ts';
import type { Evento } from '../schemas/evento.ts';
import type { OutputEnvelope } from '../schemas/output-envelope.ts';
import { ambienteFalso, ok, tarefa } from './ambiente-falso.ts';
import { CABECA, E2E } from './apoio.ts';
import { escrever } from './pastas.ts';

const COLETORES: Partial<Record<Evento, (ctx: ContextoDaSaida) => Colhido>> = {
  saida_lida: saidaLida, ambiguidade, limite, revisao_pass: revisaoPass, e2e_ok: e2eOk,
};
const bloqueio = { pergunta: 'qual regime?', opcoes: ['real', 'presumido'] };

/** Os módulos na ordem em que a `transicao` (B-3b) vai chamá-los, com estado e trilha de verdade em pasta temporária. */
function cenario(muda: Partial<EstadoTarefa> = { estado: 'BUILDING', attempt: 1 }) {
  let agora = new Date('2026-12-03T15:00:00.000Z');
  const github = { estado: 'OPEN', arquivos: ['server/src/app.ts'], renomeado: undefined as string | undefined, lidos: 0 };
  const amb = ambienteFalso({
    agora: () => agora,
    gh: (args) => {
      github.lidos++;
      return ok(args[1] === 'diff'
        ? github.arquivos.map((a) => `diff --git a/${a} b/${github.renomeado ?? a}`).join('\n')
        : JSON.stringify({ state: github.estado, headRefOid: CABECA }));
    },
  });
  const estado = () => lerEstado(amb.raiz, 'DEMO') as EstadoTarefa;
  const semear = (t: EstadoTarefa) => gravarComTrilha(amb.raiz, t, linhaDaTrilha({ amb, tarefa: t, evento: 'despacho', opcoes: {} }, 'acao', t.estado));
  semear(tarefa(muda));
  const dado = (campos: Record<string, unknown> = {}) => JSON.stringify({
    versao: 1, task_id: 'DEMO', attempt: 1, papel: 'implementador', codigo_declarado: 'SUCCESS', branch: 'feat/x',
    arquivos_tocados: [], gates_locais: [], lacunas_registradas: [], resumo: 'r', ...campos,
  });
  const gravar = (conteudo: string, attempt = 1) => {
    escrever(amb.repo, `.harness/saida/${attempt}.json`, conteudo);
    return `.harness/saida/${attempt}.json`;
  };
  const envelope = (campos: Partial<OutputEnvelope> = {}) => gravar(dado(campos), campos.attempt ?? 1);
  const contexto = (evento: Evento, opcoes: Opcoes): ContextoDaSaida => ({
    amb, tarefa: acertarTrilha(amb.raiz, 'DEMO') as EstadoTarefa, evento, opcoes, limites: lerLimites(),
  });

  /** Leva a tarefa a outro estado sem envelope, como fariam `ci_verde`, `dono_libera` e os outros eventos. */
  const andar = (evento: Evento, campos: Partial<EstadoTarefa>) => {
    const ctx = contexto(evento, {});
    const nova = { ...ctx.tarefa, ...campos };
    gravarComTrilha(amb.raiz, nova, linhaDaTrilha(ctx, 'transicao', nova.estado));
  };
  const aplicar = (evento: Evento, saida?: string, opcoes: Opcoes = {}): 'repetido' | Colhido => {
    const ctx = contexto(evento, { ...opcoes, ...(saida !== undefined && { saida }) });
    const ultima = ultimaLinha(amb.raiz, 'DEMO', (l) => l.tipo === 'transicao');
    const lida = entregue(ctx, ultima);
    if (repetida(ctx.tarefa, evento, ultima, lida?.sha256) || (!lida && mortaJaContada(ctx))) return 'repetido';
    const colhido = COLETORES[evento]!({ ...ctx, saida: lida });
    const v = avaliar(ctx.tarefa, evento, { ...colhido.fatos, limites: ctx.limites });
    if (!v.ok) throw new ErroDoMotor(v.saida, v.motivo);
    const nova = EstadoTarefa.parse({
      ...ctx.tarefa, ...colhido.muda, estado: v.para, attempt: v.attempt, rodada_revisao: v.rodada_revisao, atualizado_em: agora.toISOString(),
    });
    gravarComTrilha(amb.raiz, nova, linhaDaTrilha(ctx, 'transicao', v.para, colhido.marca));
    return colhido;
  };
  const trilha = () => lerTrilha(amb.raiz);
  /** Recusa com o código e o motivo certos, sem gravar nada. */
  const recusa = (codigo: number, motivo: RegExp, evento: Evento, saida?: string, opcoes?: Opcoes) => {
    const antes = [estado(), trilha().length];
    assert.throws(() => aplicar(evento, saida, opcoes), (e) => {
      assert.ok(e instanceof ErroDoMotor, String(e));
      assert.match(e.message, motivo);
      assert.equal(e.codigo, codigo, e.message);
      return true;
    });
    assert.deepEqual([estado(), trilha().length], antes);
  };
  const repete = (evento: Evento, saida?: string) => {
    const antes = [estado(), trilha().length];
    assert.equal(aplicar(evento, saida), 'repetido');
    assert.deepEqual([estado(), trilha().length], antes);
  };
  const passarHoras = (h: number) => void (agora = new Date(agora.getTime() + h * 3_600_000));
  return { amb, github, estado, trilha, dado, gravar, envelope, andar, aplicar, recusa, repete, passarHoras };
}

test('SUCCESS com PR aberto vai a STATIC_GATES; o hash dos bytes fica no estado e repetir não conta de novo', () => {
  const c = cenario();
  const arquivo = c.envelope({ pr: 7 });
  c.aplicar('saida_lida', arquivo);
  const t = c.estado();
  assert.deepEqual([t.estado, t.attempt, t.pr, t.head_sha], ['STATIC_GATES', 1, 7, CABECA]);
  const sha256 = createHash('sha256').update(readFileSync(join(c.amb.repo, arquivo))).digest('hex');
  assert.deepEqual(t.saidas, [{ attempt: 1, evento: 'saida_lida', sha256, codigo_declarado: 'SUCCESS' }]);
  c.repete('saida_lida', arquivo);
});

test('envelope de outra tarefa ou de outra tentativa: saída 3', () => {
  const c = cenario({ estado: 'BUILDING', attempt: 2 });
  c.recusa(3, /é da tarefa OUTRA/, 'saida_lida', c.envelope({ attempt: 2, task_id: 'OUTRA', pr: 7 }));
  for (const evento of ['saida_lida', 'limite', 'ambiguidade'] as const) {
    c.recusa(3, /é da tentativa 1, a tarefa está na 2/, evento, c.envelope({ attempt: 1, pr: 7, codigo_declarado: 'NEEDS_HUMAN' }));
    c.recusa(3, /é da tentativa 3, a tarefa está na 2/, evento, c.envelope({ attempt: 3, pr: 7, codigo_declarado: 'NEEDS_HUMAN' }));
  }
  // o nome do arquivo diz a tentativa certa e o conteúdo, outra
  c.recusa(3, /2\.json declara a tentativa 1/, 'saida_lida', c.gravar(c.dado({ attempt: 1, pr: 7 }), 2));
});

test('arquivo ausente, vazio, ilegível ou fora do esquema: saída 3', () => {
  const c = cenario();
  const lugar = '.harness/saida/1.json';
  c.recusa(3, /não encontrado/, 'saida_lida', lugar);
  const semResumo = JSON.parse(c.dado()) as Record<string, unknown>;
  delete semResumo.resumo;
  const casos: [string, RegExp][] = [
    ['', /está vazio/], ['\uFEFF \n', /está vazio/], ['{', /não é JSON/], ['null', /fora do esquema/], ['[]', /fora do esquema/],
    [JSON.stringify(semResumo), /fora do esquema: resumo/],
    [c.dado({ aprovado: true }), /fora do esquema: \(raiz\): .*aprovado/],
    [c.dado({ gates_locais: [{ nome: 'e2e', exit: 0, aviso: 'x' }] }), /fora do esquema: gates_locais\.0: .*aviso/],
    [c.dado({ bloqueio: { ...bloqueio, recomendada: 'real' } }), /fora do esquema: bloqueio: .*recomendada/],
    [c.dado({ versao: 0 }), /fora do esquema: versao/],
    [c.dado({ versao: '2' }), /fora do esquema: versao/],
    [c.dado({ codigo_declarado: 'BLOCKED_AMBIGUITY' }), /exige bloqueio/],
  ];
  for (const [conteudo, motivo] of casos) c.recusa(3, motivo, 'saida_lida', c.gravar(conteudo));
  writeFileSync(join(c.amb.repo, lugar), Buffer.from(`\uFEFF${c.dado({ pr: 7 })}`, 'utf16le')); // `>` do PowerShell 5.1
  c.recusa(3, /não é UTF-8/, 'saida_lida', lugar);
  assert.equal(c.github.lidos, 0);
});

test('versao maior que a do leitor é saída 1, mesmo com o resto do arquivo diferente', () => {
  const c = cenario();
  c.recusa(1, /versao 2 .* maior que a deste motor/, 'saida_lida', c.gravar(c.dado({ versao: 2, pr: 7 })));
  c.recusa(1, /versao 9 /, 'saida_lida', c.gravar('{"versao":9}'));
});

test('o BOM do PowerShell não impede a leitura', () => {
  const c = cenario();
  c.aplicar('saida_lida', c.gravar(`\uFEFF${c.dado({ pr: 7 })}`));
  assert.equal(c.estado().estado, 'STATIC_GATES');
});

test('caminho fora de .harness/saida não é lido, mesmo com um envelope válido lá', () => {
  const c = cenario();
  const bom = c.dado({ pr: 7 });
  const dentro = join(c.amb.repo, c.gravar(bom));
  const fora = escrever(dirname(c.amb.repo), 'outra/.harness/saida/1.json', bom);
  escrever(c.amb.repo, '1.json', bom);
  escrever(c.amb.repo, '.harness/saida/sub/1.json', bom);
  escrever(c.amb.repo, '.harness/saida/rascunho.json', bom);
  const pedidos = [
    fora, dentro, '../outra/.harness/saida/1.json', '.harness/saida/../../1.json', '.harness/saida/../saida/1.json', '1.json',
    '.harness/saida/sub/1.json', '.harness/saida/rascunho.json', '.harness/saida/01.json', '.harness/saida/1.json:x', '.harness/saida/', '',
  ];
  for (const pedido of pedidos) c.recusa(3, /só aceita \.harness\/saida/, 'saida_lida', pedido);
  for (const pedido of ['.harness\\saida\\1.json', './.harness/saida/1.json']) {
    const certo = cenario();
    certo.gravar(bom);
    certo.aplicar('saida_lida', pedido);
    assert.equal(certo.estado().estado, 'STATIC_GATES');
  }
});

test('link na pasta .harness, na pasta saida ou no arquivo não é lido', () => {
  const montar: Record<string, (repo: string, alvo: string) => void> = {
    '.harness': (repo, alvo) => symlinkSync(join(alvo, '.harness'), join(repo, '.harness'), 'junction'),
    saida: (repo, alvo) => {
      mkdirSync(join(repo, '.harness'), { recursive: true });
      symlinkSync(join(alvo, '.harness', 'saida'), join(repo, '.harness', 'saida'), 'junction');
    },
    fisico: (repo, alvo) => {
      mkdirSync(join(repo, '.harness', 'saida'), { recursive: true });
      linkSync(join(alvo, '.harness', 'saida', '1.json'), join(repo, '.harness', 'saida', '1.json'));
    },
    // No Windows o link de arquivo pede privilégio; a junção no lugar do arquivo passa pela mesma recusa.
    arquivo: (repo, alvo) => {
      mkdirSync(join(repo, '.harness', 'saida'), { recursive: true });
      const [origem, tipo] = process.platform === 'win32' ? [alvo, 'junction' as const] : [join(alvo, '.harness/saida/1.json'), 'file' as const];
      symlinkSync(origem, join(repo, '.harness', 'saida', '1.json'), tipo);
    },
  };
  for (const [nome, ligar] of Object.entries(montar)) {
    const c = cenario();
    const alvo = join(dirname(c.amb.repo), 'fora');
    escrever(alvo, '.harness/saida/1.json', c.dado({ pr: 7 }));
    mkdirSync(c.amb.repo, { recursive: true });
    ligar(c.amb.repo, alvo);
    c.recusa(3, nome === 'fisico' ? /é um link físico/ : /é um link;/, 'saida_lida', '.harness/saida/1.json');
  }
  const pasta = cenario();
  mkdirSync(join(pasta.amb.repo, '.harness/saida/1.json'), { recursive: true });
  pasta.recusa(3, /não é um arquivo/, 'saida_lida', '.harness/saida/1.json');
});

test('falha declarada gasta tentativa uma vez por envelope e para no teto com saída 4', () => {
  const c = cenario();
  const falha = c.envelope({ codigo_declarado: 'GATE_FAILED' });
  c.aplicar('saida_lida', falha);
  c.repete('saida_lida', falha);
  assert.deepEqual([c.estado().estado, c.estado().attempt], ['BUILDING', 2]);
  const segunda = c.envelope({ attempt: 2, codigo_declarado: 'GATE_FAILED' });
  c.aplicar('saida_lida', segunda);
  c.recusa(3, /já foi consumido por saida_lida/, 'saida_lida', falha); // só o último repete
  c.repete('saida_lida', segunda);
  c.recusa(4, /passa do teto/, 'saida_lida', c.envelope({ attempt: 3, codigo_declarado: 'NOT_REPRODUCED' }));
  c.recusa(3, /pede o evento limite/, 'saida_lida', c.envelope({ attempt: 3, codigo_declarado: 'NEEDS_HUMAN' }));
});

test('conteúdo trocado depois de consumido é percebido pelo sha256, em todo evento que lê envelope', () => {
  const casos: [Evento, Partial<EstadoTarefa>, Partial<OutputEnvelope>][] = [
    ['saida_lida', { estado: 'BUILDING', attempt: 1 }, { pr: 7 }],
    ['saida_lida', { estado: 'BUILDING', attempt: 1 }, { codigo_declarado: 'GATE_FAILED' }],
    ['limite', { estado: 'BUILDING', attempt: 1 }, { codigo_declarado: 'NEEDS_HUMAN' }],
    ['ambiguidade', { estado: 'BUILDING', attempt: 1 }, { codigo_declarado: 'BLOCKED_AMBIGUITY', bloqueio }],
    ['revisao_pass', { estado: 'RED_TEAM', attempt: 1, pr: 7 }, { papel: 'revisor-independente', head_sha: CABECA }],
    ['e2e_ok', { estado: 'E2E_LOCAL', attempt: 1, pr: 7, head_sha: CABECA }, E2E],
  ];
  for (const [evento, muda, campos] of casos) {
    const c = cenario(muda);
    c.aplicar(evento, c.envelope(campos));
    c.recusa(3, /tentativa 1 mudou depois de consumido/, evento, c.envelope({ ...campos, resumo: 'trocado' }));
    c.repete(evento, c.envelope(campos)); // o conteúdo de antes continua sendo repetição
  }
});

test('envelope nunca consumido não passa por repetição de uma transição que não o usou', () => {
  const c = cenario({ estado: 'E2E_LOCAL', attempt: 1, pr: 7 });
  c.github.arquivos = ['docs/a.md'];
  c.aplicar('e2e_ok');
  c.recusa(3, /já foi aplicado sem este Output Envelope/, 'e2e_ok', c.envelope({ gates_locais: [{ nome: 'e2e', exit: 1 }] }));
  c.repete('e2e_ok');
});

test('envelope já consumido não é prova nova: nem para outro evento, nem para o mesmo num ciclo posterior', () => {
  const impl: Partial<OutputEnvelope> = { papel: 'revisor-independente', head_sha: CABECA, pr: 7, gates_locais: [{ nome: 'e2e', exit: 0 }] };
  const c = cenario();
  const arquivo = c.envelope(impl);
  c.aplicar('saida_lida', arquivo);
  for (const [evento, estado] of [['revisao_pass', 'RED_TEAM'], ['e2e_ok', 'E2E_LOCAL'], ['limite', 'RED_TEAM']] as const) {
    c.andar('ci_verde', { estado });
    c.recusa(3, /já foi consumido por saida_lida/, evento, arquivo);
  }
  // a reprova volta a BUILDING na mesma tentativa: o envelope antigo não vale, e o da correção vale
  c.andar('revisao_reprova', { estado: 'BUILDING', rodada_revisao: 1 });
  c.recusa(3, /já foi consumido por saida_lida/, 'saida_lida', arquivo);
  c.aplicar('saida_lida', c.envelope({ ...impl, resumo: 'correção' }));
  assert.deepEqual([c.estado().estado, c.estado().saidas.length], ['STATIC_GATES', 2]);

  const l = cenario();
  const pede = l.envelope({ codigo_declarado: 'NEEDS_HUMAN' });
  l.aplicar('limite', pede);
  l.andar('dono_libera', { estado: 'PLAN_APPROVED', attempt: 0 });
  l.andar('despacho', { estado: 'BUILDING', attempt: 1 });
  l.recusa(3, /já foi consumido por limite/, 'limite', pede);
});

test('sessão morta sem envelope consome a tentativa quando a posse vence, uma vez só', () => {
  const c = cenario();
  c.passarHoras(11);
  c.recusa(3, /posse de 12 h ainda não venceu/, 'saida_lida');
  c.passarHoras(1);
  c.aplicar('saida_lida');
  c.repete('saida_lida');
  assert.equal(c.estado().attempt, 2);
  assert.match(c.trilha().at(-1)?.comando ?? '', /"sem_envelope":true/);
  c.recusa(3, /é da tentativa 1, a tarefa está na 2/, 'saida_lida', c.envelope({ pr: 7 })); // chegou tarde
  c.passarHoras(12);
  c.aplicar('saida_lida');
  c.passarHoras(12);
  c.recusa(4, /passa do teto/, 'saida_lida');
});

test('depois da sessão morta, o envelope da falha anterior não repete', () => {
  const c = cenario();
  const falha = c.envelope({ codigo_declarado: 'GATE_FAILED' });
  c.aplicar('saida_lida', falha);
  c.passarHoras(13);
  c.aplicar('saida_lida');
  c.recusa(3, /já foi consumido por saida_lida/, 'saida_lida', falha);
});

test('ambiguidade leva a pergunta à fila em que a resposta não pode ser delegada', () => {
  const c = cenario({ estado: 'SPEC_LOCKED' });
  c.recusa(3, /sem envelope declarando/, 'ambiguidade');
  const colhido = c.aplicar('ambiguidade', c.envelope({ codigo_declarado: 'BLOCKED_AMBIGUITY', bloqueio }));
  assert.ok(colhido !== 'repetido');
  assert.equal(c.estado().estado, 'BLOCKED_AMBIGUITY');
  assert.equal(colhido.pergunta, bloqueio.pergunta);
  assert.deepEqual([colhido.fila?.tipo, colhido.fila?.alvo, colhido.fila?.fila, colhido.fila?.opcoes], ['fork', 'DEMO', 'fila-produto-fiscal', bloqueio.opcoes]);
  assert.match(colhido.fila?.travou ?? '', /em SPEC_LOCKED .*qual regime\?/);
});

test('NEEDS_HUMAN abre o disjuntor; SUCCESS não', () => {
  const c = cenario();
  c.recusa(3, /nenhum limite atingido/, 'limite', c.envelope());
  c.aplicar('limite', c.envelope({ codigo_declarado: 'NEEDS_HUMAN' }));
  assert.equal(c.estado().estado, 'CIRCUIT_BREAKER_TRIPPED');
});

test('PR: sem PR aberto, citações diferentes ou número inválido não viram sucesso', () => {
  const c = cenario();
  c.recusa(3, /sem PR aberto/, 'saida_lida', c.envelope());
  c.recusa(3, /PRs diferentes/, 'saida_lida', c.envelope({ pr: 7 }), { pr: '8' });
  c.recusa(2, /--pr pede um número/, 'saida_lida', c.envelope({ pr: 7 }), { pr: 'abc' });
  c.recusa(3, /cita o PR -1/, 'saida_lida', c.envelope({ pr: -1 }));
  c.github.estado = 'CLOSED';
  c.recusa(3, /sem PR aberto/, 'saida_lida', c.envelope({ pr: 7 }));
  // a falha gasta a tentativa, mas o PR fechado não entra no estado
  c.aplicar('saida_lida', c.envelope({ pr: 7, codigo_declarado: 'GATE_FAILED' }));
  assert.deepEqual([c.estado().attempt, c.estado().pr, c.estado().head_sha], [2, undefined, undefined]);
});

test('revisao_pass só vale com PASS do revisor no SHA de cabeça do PR', () => {
  const c = cenario({ estado: 'RED_TEAM', attempt: 1, pr: 7 });
  const papel = 'revisor-independente' as const;
  for (const campos of [{}, { head_sha: 'c'.repeat(40) }, { head_sha: CABECA, codigo_declarado: 'GATE_FAILED' as const }]) {
    c.recusa(3, /sem PASS da revisão/, 'revisao_pass', c.envelope({ papel, ...campos }));
  }
  c.recusa(3, /sem PASS da revisão/, 'revisao_pass');
  c.recusa(3, /este declara implementador/, 'revisao_pass', c.envelope({ head_sha: CABECA }));
  c.aplicar('revisao_pass', c.envelope({ papel, head_sha: CABECA }));
  assert.equal(c.estado().estado, 'MERGE_QUEUE');
});

test('e2e_ok pede prova quando o diff tem runtime e grava nao_aplicavel quando não tem', () => {
  const c = cenario({ estado: 'E2E_LOCAL', attempt: 1, pr: 7, head_sha: CABECA });
  c.recusa(3, /superfície de runtime/, 'e2e_ok');
  c.recusa(3, /e2e_falhou/, 'e2e_ok', c.envelope({ ...E2E, gates_locais: [{ nome: 'e2e', exit: 1 }] }));
  c.recusa(3, /PRs diferentes/, 'e2e_ok', c.envelope({ ...E2E, pr: 8 }));
  for (const papel of ['implementador', 'revisor-independente'] as const) {
    c.recusa(3, new RegExp(`só aceita o Output Envelope de testador-e2e; este declara ${papel}`), 'e2e_ok', c.envelope({ ...E2E, papel }));
  }
  c.recusa(3, /última versão do PR: o envelope traz b{40}, a tarefa tem a{40}/, 'e2e_ok', c.envelope({ ...E2E, head_sha: 'b'.repeat(40) }));
  c.recusa(3, /última versão do PR: o envelope traz nenhum head_sha/, 'e2e_ok', c.envelope({ ...E2E, head_sha: undefined }));
  c.aplicar('e2e_ok', c.envelope(E2E));
  assert.match(c.trilha().at(-1)?.comando ?? '', /"e2e":"verde"/);

  const d = cenario({ estado: 'E2E_LOCAL', attempt: 1, pr: 7 });
  d.github.arquivos = ['docs/a.md', 'harness/cli.ts'];
  d.recusa(3, /só aceita Output Envelope SUCCESS; este declara GATE_FAILED/, 'e2e_ok', d.envelope({ ...E2E, codigo_declarado: 'GATE_FAILED' }));
  d.recusa(3, /a tarefa tem nenhum/, 'e2e_ok', d.envelope({ ...E2E, head_sha: undefined }));
  d.github.arquivos = [];
  d.recusa(3, /superfície de runtime/, 'e2e_ok'); // diff que não se lê conta como runtime
  Object.assign(d.github, { arquivos: ['server/src/app.ts'], renomeado: 'docs/app.ts' });
  d.recusa(3, /superfície de runtime/, 'e2e_ok'); // a origem do renome conta
  Object.assign(d.github, { arquivos: ['docs/a.md', 'harness/cli.ts'], renomeado: undefined });
  d.aplicar('e2e_ok');
  assert.match(d.trilha().at(-1)?.comando ?? '', /"e2e":"nao_aplicavel"/);
});

/** A gravação para em `funcao`, como num disco cheio. */
function parando(funcao: 'renameSync' | 'appendFileSync', fazer: () => unknown): void {
  mock.method(fs, funcao, () => { throw Object.assign(new Error('ENOSPC: disco cheio'), { code: 'ENOSPC' }); });
  syncBuiltinESMExports();
  try {
    assert.throws(fazer, (e) => e instanceof ErroDoMotor && e.codigo === 1);
  } finally {
    mock.restoreAll();
    syncBuiltinESMExports();
  }
}

test('gravação que parou antes do estado não faz o envelope antigo passar por repetição', () => {
  const c = cenario();
  const antigo = c.envelope({ pr: 7 });
  c.aplicar('saida_lida', antigo);
  c.andar('ci_vermelho', { estado: 'BUILDING', attempt: 2 });
  const novo = c.envelope({ attempt: 2, codigo_declarado: 'GATE_FAILED' });
  parando('renameSync', () => c.aplicar('saida_lida', novo));
  c.recusa(3, /já foi consumido/, 'saida_lida', antigo);
  c.aplicar('saida_lida', novo);
  assert.deepEqual([c.estado().estado, c.estado().attempt], ['BUILDING', 3]);
});

test('gravação que parou na trilha: repetir o envelope completa a linha e não gasta outra tentativa', () => {
  const c = cenario();
  const envelope = c.envelope({ codigo_declarado: 'GATE_FAILED' });
  parando('appendFileSync', () => c.aplicar('saida_lida', envelope));
  assert.equal(c.aplicar('saida_lida', envelope), 'repetido');
  c.repete('saida_lida', envelope);
  assert.deepEqual([c.estado().attempt, c.trilha().filter((l) => l.evento === 'saida_lida').length], [2, 1]);
});
