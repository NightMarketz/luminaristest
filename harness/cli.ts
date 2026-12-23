import { readFileSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { type Ambiente, ambienteReal, origemTrocada } from './engine/ambiente.ts';
import { comTrava, idValido, lerEstado, listarEstados } from './engine/armazem.ts';
import { type Opcoes, OPCOES } from './engine/contexto.ts';
import { exigirOrigemPadrao, gravarEnvelope, montarEnvelope, remontarEnvelope } from './engine/envelope.ts';
import { ErroDoMotor, guarda, uso } from './engine/erros.ts';
import { arquivoDaWorktree } from './engine/lugar.ts';
import { acertarTrilha, gravarComTrilha } from './engine/registro.ts';
import { transicionar } from './engine/transicao.ts';
import { Estado } from './schemas/estado.ts';
import type { EstadoTarefa } from './schemas/estado-tarefa.ts';
import { Evento } from './schemas/evento.ts';
import { canonico } from './schemas/manifesto.ts';
import { ESQUEMAS } from './schemas/registro.ts';

/**
 * CLI do motor (BRIEF HARNESS §4.2). Saídas: 0 ok ou repetido, 1 infra, 2 uso errado, 3 guarda recusou, 4 limite.
 * Toda recusa imprime uma linha `RECUSA <motivo>` no stderr. Os caminhos são relativos à raiz da worktree.
 */
const USO = {
  estado: 'estado <task_id>',
  abrir: 'abrir <task_id> --spec <caminho> --autorizacao "<frase>"',
  transicao: 'transicao <task_id> <evento> [--saida <arq>] [--pr <n>] [--rotina <r>] [--sessao "<s>"] [--frase "<dono>"] [--motivo "<m>"] [--manifesto <arq>] [--release <tag>]',
  envelope: 'envelope <task_id> [--gravar | --spec <caminho> --base <sha>] (--gravar escreve .harness/entrada.json na worktree; --spec com --base remonta sem estado, para o gate de escopo)',
  listar: 'listar [--estado <E>]',
  validar: 'validar <arquivo> --schema <nome>',
} as const;
type Comando = keyof typeof USO;

interface Lidos { posicionais: string[]; flags: Record<string, string> }

/** `chaves` são as opções sem valor; presentes, entram em `flags` com texto vazio. */
function lerArgs(args: readonly string[], posicionais: number, flags: readonly string[] = [], chaves: readonly string[] = []): Lidos {
  const lidos: Lidos = { posicionais: [], flags: {} };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] as string;
    if (!arg.startsWith('--')) {
      lidos.posicionais.push(arg);
      continue;
    }
    const nome = arg.slice(2);
    const chave = chaves.includes(nome);
    if (!chave && !flags.includes(nome)) throw uso(`opção desconhecida ${arg}`);
    if (Object.hasOwn(lidos.flags, nome)) throw uso(`opção repetida ${arg}`);
    const valor = chave ? '' : args[++i];
    if (valor === undefined) throw uso(`falta o valor de ${arg}`);
    lidos.flags[nome] = valor;
  }
  if (lidos.posicionais.length !== posicionais) throw uso(`esperava ${posicionais} argumento(s), vieram ${lidos.posicionais.length}`);
  return lidos;
}

function exigida(lidos: Lidos, nome: string): string {
  const valor = lidos.flags[nome]?.trim();
  if (!valor) throw uso(`falta --${nome}`);
  return valor;
}

function tarefaDe(amb: Ambiente, args: readonly string[]): EstadoTarefa {
  const id = idValido(lerArgs(args, 1).posicionais[0] as string);
  const tarefa = lerEstado(amb.raiz, id);
  if (!tarefa) throw uso(`tarefa ${id} não existe`);
  return tarefa;
}

type Rodar = (args: readonly string[], amb: Ambiente) => void | Promise<void>;

const estado: Rodar = (args, amb) => amb.saida(JSON.stringify(tarefaDe(amb, args), null, 2));

/** O BRIEF não troca depois de aberto: caminho que outra worktree não acharia é recusado aqui, e não em `spec_entregue`. */
function specPedida(amb: Ambiente, lidos: Lidos): { spec: string; comando: string } {
  const spec = exigida(lidos, 'spec').replace(/\\/g, '/').replace(/^\.\//, '');
  const comando = canonico({ acao: 'abrir', spec });
  // Antes de tocar o disco: no Linux, nome de mais de 255 bytes já falha na leitura, e a recusa sairia como infra.
  if (comando.length > 500) throw guarda(`caminho do BRIEF longo demais para a trilha (${comando.length} de 500)`);
  arquivoDaWorktree(amb.repo, spec, 'o BRIEF');
  return { spec, comando };
}

const abrir: Rodar = async (args, amb) => {
  const lidos = lerArgs(args, 1, ['spec', 'autorizacao']);
  const id = idValido(lidos.posicionais[0] as string);
  const autorizacao = exigida(lidos, 'autorizacao');
  const { spec, comando } = specPedida(amb, lidos);
  await comTrava(amb.raiz, [id], () => {
    const existente = acertarTrilha(amb.raiz, id); // a abertura interrompida termina antes de responder "repetido"
    if (existente) {
      if (existente.spec_id !== spec) throw guarda(`${id} já existe com outro BRIEF (${existente.spec_id})`);
      amb.saida(`repetido: ${id} já está em ${existente.estado}; nada gravado`);
      return;
    }
    const agora = amb.agora().toISOString();
    gravarComTrilha(amb.raiz, {
      versao: 1, task_id: id, tipo: id.startsWith('L-') ? 'lacuna' : 'no', estado: 'INTAKE', spec_id: spec, autorizacao,
      attempt: 0, rodada_revisao: 0, saidas: [], atualizado_em: agora,
    }, { versao: 1, ts: agora, ator: 'motor', tipo: 'acao', task_id: id, para: 'INTAKE', comando });
    amb.saida(`${id}: aberta em INTAKE`);
  });
};

const transicao: Rodar = async (args, amb) => {
  const lidos = lerArgs(args, 2, OPCOES);
  const [id, nome] = lidos.posicionais as [string, string];
  const evento = Evento.safeParse(nome);
  if (!evento.success) throw uso(`evento desconhecido ${nome} (os aceitos: ${Evento.options.join(', ')})`);
  amb.saida(await transicionar(amb, idValido(id), evento.data, lidos.flags as Opcoes));
};

const envelope: Rodar = async (args, amb) => {
  const lidos = lerArgs(args, 1, ['spec', 'base'], ['gravar']);
  const id = lidos.posicionais[0] as string;
  const gravar = 'gravar' in lidos.flags;
  const remontar = 'spec' in lidos.flags || 'base' in lidos.flags;
  if (gravar && remontar) throw uso('--gravar grava o envelope montado do estado da tarefa: não combina com --spec nem --base');
  if (remontar) {
    const [spec, base] = [exigida(lidos, 'spec'), exigida(lidos, 'base')];
    amb.saida(JSON.stringify(await remontarEnvelope(amb, id, spec.replace(/\\/g, '/'), base), null, 2));
    return;
  }
  const montado = await montarEnvelope(amb, tarefaDe(amb, [id]));
  amb.saida(gravar ? `${id}: envelope gravado em ${await gravarEnvelope(amb, montado)}` : JSON.stringify(montado, null, 2));
};

const listar: Rodar = (args, amb) => {
  const filtro = lerArgs(args, 0, ['estado']).flags.estado;
  if (filtro !== undefined && !Estado.safeParse(filtro).success) throw uso(`estado desconhecido ${filtro}`);
  for (const t of listarEstados(amb.raiz)) {
    if (filtro === undefined || t.estado === filtro) amb.saida(`${t.task_id} ${t.estado} tentativa=${t.attempt} pr=${t.pr ?? '-'}`);
  }
};

/** O §4.2 só prevê 0 ou 3: arquivo que não se lê ou não é JSON não passou na validação. */
function lerJson(arquivo: string): unknown {
  try {
    return JSON.parse(readFileSync(arquivo, 'utf8').replace(/^\uFEFF/, '')); // o BOM do PowerShell
  } catch (e) {
    throw guarda(e instanceof SyntaxError ? `${arquivo} não é JSON` : `não li ${arquivo}: ${(e as Error).message}`);
  }
}

const validar: Rodar = (args, amb) => {
  const lidos = lerArgs(args, 1, ['schema']);
  const nome = exigida(lidos, 'schema');
  const esquema = Object.hasOwn(ESQUEMAS, nome) ? ESQUEMAS[nome] : undefined;
  if (!esquema) throw uso(`esquema desconhecido ${nome} (os aceitos: ${Object.keys(ESQUEMAS).join(', ')})`);
  const arquivo = resolve(amb.repo, lidos.posicionais[0] as string);
  const lido = esquema.safeParse(lerJson(arquivo));
  if (!lido.success) {
    const falha = lido.error.issues[0];
    throw guarda(`${arquivo} fora do esquema ${nome}: ${falha?.path.join('.') || '(raiz)'}: ${falha?.message}`);
  }
  amb.saida(`ok: ${nome}`);
};

const COMANDOS: Readonly<Record<Comando, Rodar>> = { estado, abrir, transicao, envelope, listar, validar };
const eComando = (nome: string | undefined): nome is Comando => nome !== undefined && Object.hasOwn(COMANDOS, nome);

function recusar(erro: unknown, comando: string | undefined, escrever: (linha: string) => void): number {
  const doMotor = erro instanceof ErroDoMotor;
  const codigo = doMotor ? erro.codigo : 1;
  const motivo = `${doMotor ? '' : 'infra: '}${erro instanceof Error ? erro.message : String(erro)}`;
  const ajuda = codigo === 2 ? ` — uso: tsx harness/cli.ts ${eComando(comando) ? USO[comando] : `<${Object.keys(USO).join('|')}>`}` : '';
  escrever(`RECUSA ${motivo}${ajuda}`.replace(/\s+/g, ' ').trim());
  return codigo;
}

export async function executar(argv: readonly string[], amb: Ambiente): Promise<number> {
  const [nome, ...resto] = argv;
  try {
    if (!eComando(nome)) throw uso(`comando desconhecido ${nome ?? '(nenhum)'}`);
    await COMANDOS[nome](resto, amb);
    return 0;
  } catch (e) {
    return recusar(e, nome, amb.erro);
  }
}

const chamado = process.argv[1];
if (chamado && import.meta.url === pathToFileURL(realpathSync(chamado)).href) {
  const argv = process.argv.slice(2);
  try {
    // Antes de ler o ambiente: com `GIT_DIR` apontando para o nada, `ambienteReal` já cairia em infra (1), não em guarda (3).
    if (argv[0] === 'envelope' && argv.includes('--gravar')) exigirOrigemPadrao(origemTrocada(process.env));
    process.exitCode = await executar(argv, ambienteReal(process.cwd(), process.env));
  } catch (e) { // fora de um repositório git não há ambiente
    process.exitCode = recusar(e, argv[0], (linha) => void process.stderr.write(`${linha}\n`));
  }
}
