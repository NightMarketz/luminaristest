/**
 * resetPasswordCli — BE-INCR-RECUPERAR-SENHA PR-7b (itens 38 a 40): a equipe libera a troca de senha do DONO que perdeu
 * o acesso ao e-mail, com pedido e 24 h de espera. Não há rota de API para abrir nem emitir, e o comando nunca pede,
 * grava nem mostra senha.
 *
 * Saída: 0 feito ou nada a fazer · 1 conta ou pedido inexistente, ou a conta mudou depois da abertura · 2 faltou ou
 * sobrou argumento, ou os números mudaram · 3 o aviso não saiu · 4 ainda não passaram as 24 h · 5 conta de funcionário.
 * Telefone e e-mail só aparecem na leitura (`abrir` só com `--email`), que não escreve; quando os números mudam, o
 * `abrir` mostra a lista de telefones de novo.
 *
 * Run (servidor): node dist/jobs/resetPasswordCli.js abrir --email <conta>
 */
import { parseArgs, type ParseArgsConfig } from 'node:util';
import { z } from 'zod';
import { getFactory } from '../lib/factory';
import type { ReleaseRefusal } from '../features/users/services/PasswordReleaseService';
import { RESET_DOCUMENT_TYPES, ResetTeamTextSchema, type ResetNotices } from '../features/users/models/SecondFactor.model';

const USAGE = `uso: node dist/jobs/resetPasswordCli.js <comando> (--help mostra este texto)
  abrir --email <conta>
      só mostra para quem avisar; não escreve
  abrir --email <conta> --operador <quem roda> --conferente <quem fez o vídeo> --documento ${RESET_DOCUMENT_TYPES.join('|')}
        --video --cnpj-confere --avisei-telefone [--avisei-telefones-anteriores <quantos>] [--avisei-email]
      --avisei-email só quando o aviso do sistema não saiu e você avisou por outra caixa
  efetivar --pedido <id> --operador <quem roda>
      imprime um link de 1 hora, só depois das 24 h; até 3 por pedido, e o novo anula o anterior
  cancelar --pedido <id> --operador <quem roda> --motivo <texto curto>
      cancela o pedido e anula os links abertos da conta`;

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
  'avisei-email': declared.optional(),
  'avisei-telefone': declared,
  'avisei-telefones-anteriores': z.string().regex(/^\d{1,2}$/).transform(Number).optional(),
});

const ExecuteArgs = z.object({ pedido: z.string().min(1).max(40), operador: ResetTeamTextSchema });
const CancelArgs = ExecuteArgs.extend({ motivo: ResetTeamTextSchema });

type Values = Record<string, string | boolean | undefined>;

const CLOSED_AS: Record<string, string> = { USED: 'usado', CANCELLED: 'cancelado', EXPIRED: 'vencido' };

const service = () => getFactory().getPasswordReleaseService();
const flagsOf = (error: z.ZodError) => [...new Set(error.issues.map((i) => `--${i.path.join('.')}`))].join(', ');

function phones({ phone, previous }: ResetNotices): string {
  const old = previous.length ? previous.join(', ') : 'nenhum';
  return `telefone guardado: ${phone ?? 'nenhum'}\nnúmeros trocados nos últimos 30 dias (${previous.length}): ${old}`;
}

async function abrir(values: Values, now: Date): Promise<number> {
  const email = values.email;
  if (typeof email !== 'string') return usageError('faltou --email');
  const target = await service().teamTarget(email, now);
  if (target.kind === 'not-found') return accountNotFound();
  if (target.kind === 'member') {
    console.error('Conta de funcionário: este comando libera só a conta dona dos dados.');
    return 5;
  }
  if (Object.keys(values).length === 1) {
    console.log(`Avise antes de abrir. Nada foi gravado.\ne-mail: ${target.email}\n${phones(target)}`);
    return 0;
  }

  const args = OpenArgs.safeParse(values);
  if (!args.success) return usageError(`faltou ou está inválido: ${flagsOf(args.error)}`);
  const result = await service().openByTeam({
    userId: target.userId,
    operator: args.data.operador,
    verifier: args.data.conferente,
    documentType: args.data.documento,
    notified: args.data['avisei-telefones-anteriores'],
    emailDeclared: args.data['avisei-email'] === true,
    now,
  });
  switch (result.kind) {
    case 'not-found':
      return accountNotFound();
    case 'notices-mismatch':
      console.error(
        `Os números a avisar não batem com o declarado. Nenhum pedido foi aberto.\n${phones(result)}\n` +
          `Avise todos e repita com --avisei-telefones-anteriores ${result.previous.length}.`,
      );
      return 2;
    case 'notice-not-sent':
      console.error(
        'O aviso por e-mail não saiu. Nenhum pedido foi aberto. Rode de novo, ou avise o titular por outra caixa e ' +
          'repita com --avisei-email.',
      );
      return 3;
    case 'already-open':
      console.log(`Já há o pedido ${result.id} aberto, liberado a partir de ${result.availableAt.toISOString()}.`);
      return 0;
    case 'opened':
      console.log(
        `Pedido ${result.id} aberto. O link pode ser emitido a partir de ${result.availableAt.toISOString()}. ` +
          'A senha da conta segue a mesma.',
      );
      return 0;
  }
}

function refused(result: ReleaseRefusal): number {
  switch (result.kind) {
    case 'not-found':
      console.error('erro: pedido não encontrado.');
      return 1;
    case 'expired':
      console.log('O pedido venceu, abra outro.');
      return 0;
    case 'closed':
      console.log(`O pedido já está ${CLOSED_AS[result.status] ?? 'fechado'}. Nada a fazer.`);
      return 0;
  }
}

async function efetivar(values: Values, now: Date): Promise<number> {
  const args = ExecuteArgs.safeParse(values);
  if (!args.success) return usageError(`faltou ou está inválido: ${flagsOf(args.error)}`);
  const result = await service().issueByTeam(args.data.pedido, args.data.operador, now);
  switch (result.kind) {
    case 'issued':
      console.log(
        `Link ${result.linksIssued} de ${result.maxLinks}, vale 1 hora e só aparece agora. Entregue só ao titular:\n` +
          result.url,
      );
      return 0;
    case 'too-early':
      console.error(`Ainda não passaram as 24 h: vale a partir de ${result.availableAt.toISOString()}. Nada mudou.`);
      return 4;
    case 'limit':
      console.log('Este pedido já emitiu o máximo de links. Nada mudou.');
      return 0;
    case 'account-changed':
      console.error('A senha ou o e-mail da conta mudaram depois da abertura: o pedido foi fechado, sem link.');
      return 1;
    default:
      return refused(result);
  }
}

async function cancelar(values: Values, now: Date): Promise<number> {
  const args = CancelArgs.safeParse(values);
  if (!args.success) return usageError(`faltou ou está inválido: ${flagsOf(args.error)}`);
  const { pedido, operador, motivo } = args.data;
  const result = await service().cancelByTeam(pedido, operador, motivo, now);
  if (result.kind !== 'done') return refused(result);
  console.log('Pedido cancelado e links abertos anulados. A senha da conta segue a mesma.');
  return 0;
}

function accountNotFound(): number {
  console.error('erro: conta não encontrada.');
  return 1;
}

function usageError(reason: string): number {
  console.error(`erro: ${reason}\n${USAGE}`);
  return 2;
}

const COMMANDS: Record<string, (values: Values, now: Date) => Promise<number>> = { abrir, efetivar, cancelar };

/** Roda o comando e devolve o código de saída. Nunca chama `process.exit` (testável); `now` é o relógio. */
export async function resetPasswordCli(argv: string[], now: Date = new Date()): Promise<number> {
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
  void resetPasswordCli(process.argv.slice(2)).then((code) => process.exit(code));
}
