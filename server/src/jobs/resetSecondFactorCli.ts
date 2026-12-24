/**
 * resetSecondFactorCli — BE-INCR-SEGUNDO-FATOR-LOGIN PR-8 (itens 46 a 48): a equipe libera o segundo fator do DONO que
 * perdeu aparelho e frase, com pedido e 24 h de espera. Não há rota de API para abrir nem efetivar.
 *
 * Saída: 0 feito ou nada a fazer · 1 conta ou pedido inexistente · 2 faltou ou sobrou argumento, ou os números mudaram
 * · 4 ainda não passaram as 24 h · 5 conta de funcionário. Telefone e e-mail só aparecem na leitura (`abrir` só com
 * `--email`), que não escreve; quando os números mudam, o `abrir` mostra a lista de telefones de novo.
 *
 * Run:
 *   npm run second-factor:reset -- abrir --email <conta>
 */
import { parseArgs, type ParseArgsConfig } from 'node:util';
import { z } from 'zod';
import { getFactory } from '../lib/factory';
import {
  RESET_DOCUMENT_TYPES,
  ResetTeamTextSchema,
  type ResetNotices,
} from '../features/users/models/SecondFactor.model';
import type { ResetRefusal } from '../features/users/services/SecondFactorService';

const USAGE = `uso: npm run second-factor:reset -- <comando> (--help mostra este texto)
  abrir --email <conta>
      só mostra para quem avisar; não escreve
  abrir --email <conta> --operador <quem roda> --conferente <quem fez o vídeo> --documento ${RESET_DOCUMENT_TYPES.join('|')}
        --video --cnpj-confere --avisei-email --avisei-telefone [--avisei-telefones-anteriores <quantos>]
  efetivar --pedido <id> --operador <quem roda>      desliga o fator, só depois das 24 h
  cancelar --pedido <id> --operador <quem roda> --motivo <texto curto>`;

const text = { type: 'string' } as const;
const flag = { type: 'boolean' } as const;
const OPTIONS: Record<string, NonNullable<ParseArgsConfig['options']>> = {
  abrir: {
    email: text,
    operador: text,
    conferente: text,
    documento: text,
    video: flag,
    'cnpj-confere': flag,
    'avisei-email': flag,
    'avisei-telefone': flag,
    'avisei-telefones-anteriores': text,
  },
  efetivar: { pedido: text, operador: text },
  cancelar: { pedido: text, operador: text, motivo: text },
};

const declared = z.literal(true);
const OpenArgs = z.object({
  operador: ResetTeamTextSchema,
  conferente: ResetTeamTextSchema,
  documento: z.enum(RESET_DOCUMENT_TYPES),
  video: declared,
  'cnpj-confere': declared,
  'avisei-email': declared,
  'avisei-telefone': declared,
  'avisei-telefones-anteriores': z.string().regex(/^\d{1,2}$/).transform(Number).optional(),
});

const requestId = z.string().min(1).max(40);
const ExecuteArgs = z.object({ pedido: requestId, operador: ResetTeamTextSchema });
const CancelArgs = ExecuteArgs.extend({ motivo: ResetTeamTextSchema });

type Values = Record<string, string | boolean | undefined>;

const service = () => getFactory().getSecondFactorService();
const flagsOf = (error: z.ZodError) => [...new Set(error.issues.map((i) => `--${i.path.join('.')}`))].join(', ');

function phones({ phone, previous }: ResetNotices): string {
  const old = previous.length ? previous.join(', ') : 'nenhum';
  return `telefone guardado: ${phone ?? 'nenhum'}\nnúmeros trocados nos últimos 30 dias (${previous.length}): ${old}`;
}

async function abrir(values: Values, now: Date): Promise<number> {
  const email = values.email;
  if (typeof email !== 'string') return usageError('faltou --email');
  const target = await service().resetTarget(email, now);
  if (target.kind === 'not-found') {
    console.error('erro: conta não encontrada.');
    return 1;
  }
  if (target.kind === 'member') {
    console.error('Conta de funcionário: libere pelo dono ou pela Luminaris.');
    return 5;
  }
  if (Object.keys(values).length === 1) {
    console.log(`Avise antes de abrir. Nada foi gravado.\ne-mail: ${target.email}\n${phones(target)}`);
    return 0;
  }

  const args = OpenArgs.safeParse(values);
  if (!args.success) return usageError(`faltou ou está inválido: ${flagsOf(args.error)}`);
  const result = await service().openReset({
    userId: target.userId,
    operator: args.data.operador,
    verifier: args.data.conferente,
    documentType: args.data.documento,
    notified: args.data['avisei-telefones-anteriores'],
    now,
  });
  switch (result.kind) {
    case 'notices-mismatch':
      console.error(
        `Os números a avisar não batem com o declarado. Nada foi gravado.\n${phones(result)}\n` +
          `Avise todos e repita com --avisei-telefones-anteriores ${result.previous.length}.`,
      );
      return 2;
    case 'no-factor':
      console.log('A conta não tem segundo fator ligado. Nada a fazer.');
      return 0;
    case 'already-open':
      console.log(`Já há o pedido ${result.id} aberto, liberado a partir de ${result.availableAt.toISOString()}.`);
      return 0;
    default:
      console.log(
        `Pedido ${result.id} aberto. Pode ser efetivado a partir de ${result.availableAt.toISOString()}. ` +
          'O segundo fator segue ligado.',
      );
      return 0;
  }
}

function refused(result: ResetRefusal): number {
  switch (result.kind) {
    case 'not-found':
      console.error('erro: pedido não encontrado.');
      return 1;
    case 'too-early':
      console.error(`Ainda não passaram as 24 h: vale a partir de ${result.availableAt.toISOString()}. Nada mudou.`);
      return 4;
    case 'expired':
      console.log('O pedido venceu, abra outro. Nada mudou.');
      return 0;
    case 'closed':
      console.log(`O pedido já está ${result.status === 'EXECUTED' ? 'efetivado' : 'cancelado'}. Nada a fazer.`);
      return 0;
  }
}

async function efetivar(values: Values, now: Date): Promise<number> {
  const args = ExecuteArgs.safeParse(values);
  if (!args.success) return usageError(`faltou ou está inválido: ${flagsOf(args.error)}`);
  const result = await service().executeReset(args.data.pedido, args.data.operador, now);
  if (result.kind !== 'done') return refused(result);
  console.log('Segundo fator desligado e sessões da conta encerradas.');
  return 0;
}

async function cancelar(values: Values, now: Date): Promise<number> {
  const args = CancelArgs.safeParse(values);
  if (!args.success) return usageError(`faltou ou está inválido: ${flagsOf(args.error)}`);
  const { pedido, operador, motivo } = args.data;
  const result = await service().cancelResetByTeam(pedido, operador, motivo, now);
  if (result.kind !== 'done') return refused(result);
  console.log('Pedido cancelado. O segundo fator segue ligado.');
  return 0;
}

function usageError(reason: string): number {
  console.error(`erro: ${reason}\n${USAGE}`);
  return 2;
}

const COMMANDS: Record<string, (values: Values, now: Date) => Promise<number>> = { abrir, efetivar, cancelar };

/** Roda o comando e devolve o código de saída. Nunca chama `process.exit` (testável); `now` é o relógio. */
export async function resetSecondFactorCli(argv: string[], now: Date = new Date()): Promise<number> {
  const [command, ...rest] = argv;
  if (argv.includes('--help')) {
    console.log(USAGE);
    return 0;
  }
  if (!command || !Object.hasOwn(COMMANDS, command)) return usageError('comando desconhecido');
  let values: Values;
  try {
    values = parseArgs({ args: rest, options: OPTIONS[command], strict: true, allowPositionals: false }).values as Values;
  } catch {
    return usageError('argumento desconhecido ou sem valor'); // sem ecoar o que foi digitado
  }
  return COMMANDS[command](values, now);
}

if (require.main === module) {
  void resetSecondFactorCli(process.argv.slice(2)).then((code) => process.exit(code));
}
