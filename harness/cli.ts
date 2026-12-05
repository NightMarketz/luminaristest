import { readFileSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { type Ambiente, ambienteReal, origemTrocada } from './engine/ambiente.ts';
import { comTrava, idValido, lerEstado, listarEstados } from './engine/armazem.ts';
import { exigirOrigemPadrao, gravarEnvelope, montarEnvelope, remontarEnvelope } from './engine/envelope.ts';
import { ErroDoMotor, guarda, uso } from './engine/erros.ts';
import { gravarComTrilha } from './engine/registro.ts';
import { DO_EVENTO, type Opcoes, OPCOES, transicionar } from './engine/transicao.ts';
import { Estado } from './schemas/estado.ts';
import type { EstadoTarefa } from './schemas/estado-tarefa.ts';
import { Evento } from './schemas/evento.ts';
import { canonico } from './schemas/manifesto.ts';
import { ESQUEMAS } from './schemas/registro.ts';

/**
 * CLI do motor (BRIEF HARNESS §4.2). Saídas: 0 ok (ou repetido), 1 infra, 2 uso errado, 3 guarda recusou, 4 limite.
 * Toda recusa imprime uma linha `RECUSA <motivo>` no stderr.
 */
export const USO = {
  estado: 'estado <task_id>',
  abrir: 'abrir <task_id> --spec <caminho> --autorizacao "<frase>"',
  transicao: 'transicao <task_id> <evento> [--saida <arq>] [--pr <n>] [--rotina <r>] [--sessao "<s>"] [--frase "<dono>"] [--motivo "<m>"] [--manifesto <arq>] [--release <tag>] (com --release, --manifesto é o do release)',
  envelope: 'envelope <task_id> [--gravar | --spec <caminho> --base <sha>] (--gravar escreve .harness/entrada.json na worktree; --spec com --base remonta sem estado, para o gate de escopo)',
  listar: 'listar [--estado <E>]',
  validar: 'validar <arquivo> --schema <nome>',
} as const;
type Comando = keyof typeof USO;

interface Lidos { posicionais: string[]; flags: Record<string, string> }

/** `chaves` são as opções sem valor; presentes, entram em `flags` com texto vazio. */
function lerArgs(args: readonly string[], posicionais: number, flags: readonly string[], chaves: readonly string[] = []): Lidos {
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
    if (nome in lidos.flags) throw uso(`opção repetida ${arg}`);
    const valor = chave ? '' : args[++i];
    if (valor === undefined) throw uso(`falta o valor de ${arg}`);
    lidos.flags[nome] = valor;
  }
  if (lidos.posicionais.length !== posicionais) throw uso(`esperava ${posicionais} argumento(s), vieram ${lidos.posicionais.length}`);
  return lidos;
}

const exigida = (lidos: Lidos, nome: string): string => {
  const valor = lidos.flags[nome]?.trim();
  if (!valor) throw uso(`falta --${nome}`);
  return valor;
};

type Rodar = (args: readonly string[], amb: Ambiente) => void | Promise<void>;

const estado: Rodar = (args, amb) => {
  const [id] = lerArgs(args, 1, []).posicionais as [string];
  const tarefa = lerEstado(amb.raiz, idValido(id));
  if (!tarefa) throw uso(`tarefa ${id} não existe`);
  amb.saida(JSON.stringify(tarefa, null, 2));
};

const abrir: Rodar = async (args, amb) => {
  const lidos = lerArgs(args, 1, ['spec', 'autorizacao']);
  const id = idValido(lidos.posicionais[0] as string);
  const spec = exigida(lidos, 'spec').replace(/\\/g, '/');
  const autorizacao = exigida(lidos, 'autorizacao');
  await comTrava(amb.raiz, [id], () => {
    const existente = lerEstado(amb.raiz, id);
    if (existente) {
      if (existente.spec_id !== spec) throw guarda(`${id} já existe com outro BRIEF (${existente.spec_id})`);
      amb.saida(`repetido: ${id} já está em ${existente.estado}; nada gravado`);
      return;
    }
    const agora = amb.agora().toISOString();
    const nova: EstadoTarefa = {
      versao: 1, task_id: id, tipo: id.startsWith('L-') ? 'lacuna' : 'no', estado: 'INTAKE', spec_id: spec, autorizacao,
      attempt: 0, rodada_revisao: 0, saidas: [], atualizado_em: agora,
    };
    gravarComTrilha(amb.raiz, nova, {
      versao: 1, ts: agora, ator: 'motor', tipo: 'acao', task_id: id, para: 'INTAKE',
      comando: canonico({ acao: 'abrir', spec }).slice(0, 500),
    });
    amb.saida(`${id}: aberta em INTAKE`);
  });
};

const transicao: Rodar = async (args, amb) => {
  const lidos = lerArgs(args, 2, OPCOES);
  const [id, nome] = lidos.posicionais as [string, string];
  const evento = Evento.safeParse(nome);
  if (!evento.success) throw uso(`evento desconhecido ${nome} (os aceitos: ${Object.keys(DO_EVENTO).join(', ')})`);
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
  const tarefa = lerEstado(amb.raiz, idValido(id));
  if (!tarefa) throw uso(`tarefa ${id} não existe`);
  const montado = await montarEnvelope(amb, tarefa);
  amb.saida(gravar ? `${id}: envelope gravado em ${await gravarEnvelope(amb, montado)}` : JSON.stringify(montado, null, 2));
};

const listar: Rodar = (args, amb) => {
  const filtro = lerArgs(args, 0, ['estado']).flags.estado;
  if (filtro !== undefined && !Estado.safeParse(filtro).success) throw uso(`estado desconhecido ${filtro}`);
  for (const t of listarEstados(amb.raiz)) {
    if (filtro === undefined || t.estado === filtro) amb.saida(`${t.task_id} ${t.estado} tentativa=${t.attempt} pr=${t.pr ?? '-'}`);
  }
};

const validar: Rodar = (args, amb) => {
  const lidos = lerArgs(args, 1, ['schema']);
  const nome = exigida(lidos, 'schema');
  const esquema = ESQUEMAS[nome];
  if (!esquema) throw uso(`esquema desconhecido ${nome} (os aceitos: ${Object.keys(ESQUEMAS).join(', ')})`);
  const arquivo = resolve(amb.repo, lidos.posicionais[0] as string);
  let texto: string;
  try {
    texto = readFileSync(arquivo, 'utf8');
  } catch (e) {
    // a tabela do BRIEF §4.2 só prevê 0 ou 3: arquivo que não se lê não passou na validação
    throw guarda(`não li ${arquivo}: ${(e as Error).message}`);
  }
  let bruto: unknown;
  try {
    bruto = JSON.parse(texto);
  } catch {
    throw guarda(`${arquivo} não é JSON`);
  }
  const lido = esquema.safeParse(bruto);
  if (!lido.success) {
    const falha = lido.error.issues[0];
    throw guarda(`${arquivo} fora do esquema ${nome}: ${falha?.path.join('.') || '(raiz)'}: ${falha?.message}`);
  }
  amb.saida(`ok: ${nome}`);
};

const COMANDOS: Readonly<Record<Comando, Rodar>> = { estado, abrir, transicao, envelope, listar, validar };

const eComando = (nome: string): nome is Comando => Object.hasOwn(COMANDOS, nome);

export function recusar(erro: unknown, comando: string | undefined, escrever: (linha: string) => void): number {
  const codigo = erro instanceof ErroDoMotor ? erro.codigo : 1;
  let motivo = (erro instanceof Error ? erro.message : String(erro)).replace(/\s+/g, ' ').trim();
  if (!(erro instanceof ErroDoMotor)) motivo = `infra: ${motivo}`;
  if (codigo === 2) {
    const linha = comando && eComando(comando) ? USO[comando] : `<${Object.keys(USO).join('|')}>`;
    motivo = `${motivo} — uso: tsx harness/cli.ts ${linha}`;
  }
  escrever(`RECUSA ${motivo}`);
  return codigo;
}

export async function executar(argv: readonly string[], amb: Ambiente): Promise<number> {
  const [nome, ...resto] = argv;
  try {
    if (nome === undefined || !eComando(nome)) throw uso(`comando desconhecido ${nome ?? '(nenhum)'}`);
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
  } catch (e) {
    process.exitCode = recusar(e, argv[0], (linha) => void process.stderr.write(`${linha}\n`));
  }
}
