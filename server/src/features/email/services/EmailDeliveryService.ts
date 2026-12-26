import type { EmailMessage, Prisma } from 'generated/prisma';
import { AppError } from '../../../lib/errors';
import logger, { type EventLogger } from '../../../lib/logger';
import { SendEmailRequestSchema, type SendEmailRequest, type SendEmailResult } from '../dtos/EmailDto';
import type {
  DeliveryOutcome,
  IEmailMessageRepository,
  NewEmailMessage,
} from '../repositories/IEmailMessageRepository';
import { renderEmail, type EmailBody } from '../domain/templates';
import type { MailFailureType, MailSendOutcome, MailTransport } from './MailTransport';

/** De quem é a mensagem e quem a pediu. A porta é de conta, não de unidade. */
export interface EmailScope {
  ownerUserId: string;
  requestedBy: string; // userId, "SYSTEM" ou "CLI"
}

export interface EmailDeliveryOptions {
  /** Falha que a equipe precisa ver. Recebe só o tipo e o id: nunca destinatário, assunto ou corpo. */
  alert?: (failureType: MailFailureType, messageId: string, reason?: string) => void;
  log?: EventLogger;
  now?: () => Date;
  /** Mensagens `PLATFORM` assumidas em 24 h móveis, e quantas delas o link de senha pode usar. */
  platformDailyCap?: number;
  resetDailyCap?: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** Espera depois de cada recusa clara; `MAX_ATTEMPTS` é o limite de envios de uma mensagem. */
const RETRY_WAIT_MINUTES = [1, 5, 30, 120];
const MAX_ATTEMPTS = 4;
const SENDING_LOST_AFTER_MS = 10 * 60_000;
const TRANSIENT_LOST_AFTER_MS = 2 * 60_000;
/** Mensagem da fila com o teto cheio: tenta de novo a cada hora, até 48 h depois de criada. */
const QUOTA_WAIT_MS = 60 * 60_000;
const QUOTA_GIVE_UP_AFTER_MS = 2 * DAY_MS;
/** Mensagens da fila por ciclo; o resto sai no ciclo seguinte. */
const DISPATCH_BATCH = 100;

const ALERTED: ReadonlySet<MailFailureType> = new Set([
  'platform_mail_not_configured',
  'platform_mail_credential',
  'platform_quota_instance',
  'platform_quota_provider',
]);

export class EmailDeliveryService {
  private readonly alert: (failureType: MailFailureType, messageId: string, reason?: string) => void;
  private readonly log: EventLogger;
  private readonly now: () => Date;
  private readonly platformDailyCap: number;
  private readonly resetDailyCap: number;

  public constructor(
    private readonly messages: IEmailMessageRepository,
    private readonly transport: MailTransport,
    options: EmailDeliveryOptions = {},
  ) {
    this.alert = options.alert ?? (() => undefined);
    this.log = options.log ?? logger;
    this.now = options.now ?? (() => new Date());
    this.platformDailyCap = options.platformDailyCap ?? 40;
    this.resetDailyCap = options.resetDailyCap ?? 30;
  }

  /**
   * Grava a mensagem com o corpo pronto; quem envia é o `dispatchDue`. Chave repetida não grava nada.
   * O link de senha não entra aqui: o corpo ficaria legível no banco até o envio.
   */
  public async enqueue(
    scope: EmailScope,
    request: SendEmailRequest,
    tx?: Prisma.TransactionClient,
  ): Promise<SendEmailResult> {
    if (request.purpose === 'PASSWORD_RESET') {
      throw new Error('Link de senha não pode ser gravado: use reserveTransient e sendNow.');
    }
    const { data, parsed } = this.accept(scope, request);
    const body = JSON.stringify(renderEmail(parsed.templateKey, parsed.locale, parsed.vars));
    return this.insert({ ...data, transient: false, body }, tx);
  }

  /**
   * Mensagem cujo corpo não pode ser gravado (link de senha). Nasce na transação do dado que a motivou; o envio é
   * `sendNow`, depois do commit. Se o processo cair antes, o `dispatchDue` a fecha como `transient_lost`.
   */
  public async reserveTransient(
    scope: EmailScope,
    request: SendEmailRequest,
    tx: Prisma.TransactionClient,
  ): Promise<SendEmailResult> {
    const { data } = this.accept(scope, request);
    return this.insert({ ...data, transient: true, body: null }, tx);
  }

  /** Situação de uma mensagem pela chave, para quem precisa saber se o aviso saiu antes de gravar o que o motivou. */
  public async findByKey(
    ownerUserId: string,
    idempotencyKey: string,
  ): Promise<{ messageId: string; status: string; createdAt: Date } | null> {
    const found = await this.messages.findByKey(ownerUserId, idempotencyKey);
    return found && { messageId: found.id, status: found.status, createdAt: found.createdAt };
  }

  /** Uma tentativa, com o corpo só na memória. `DUPLICATE`: a linha não estava `QUEUED`, e nada foi enviado. */
  public async sendNow(messageId: string, body: EmailBody): Promise<SendEmailResult> {
    const message = await this.messages.findById(messageId);
    if (!message?.transient) throw new Error('sendNow só vale para mensagem transitória existente.');
    return this.deliver(message, body, this.now());
  }

  /** Ciclo do agendador: fecha o que se perdeu e envia a fila vencida. Pode rodar em paralelo consigo mesmo. */
  public async dispatchDue(now: Date): Promise<void> {
    const stale = await this.messages.markStaleSendingUncertain(new Date(now.getTime() - SENDING_LOST_AFTER_MS));
    for (const message of stale) this.record(message, { status: 'UNCERTAIN' });
    const lost = await this.messages.failLostTransient(new Date(now.getTime() - TRANSIENT_LOST_AFTER_MS));
    for (const message of lost) this.record(message, { status: 'FAILED', failureType: 'transient_lost' });
    const startedAt = this.now().getTime();
    for (const message of await this.messages.listDue(now, DISPATCH_BATCH)) {
      // Cada mensagem é assumida na hora dela: com a do início, um ciclo demorado faria outro dá-la por perdida em voo.
      const claimedAt = new Date(now.getTime() + this.now().getTime() - startedAt);
      // Fila: `body` é o `EmailBody` gravado pelo `enqueue`, apagado só ao sair de `QUEUED`.
      if (message.body) await this.deliver(message, JSON.parse(message.body) as EmailBody, claimedAt);
    }
  }

  /**
   * Único caminho até o transporte. A linha `SENDING` é gravada antes. Recusa clara de mensagem da fila volta a
   * `QUEUED` com espera; sem resposta é `UNCERTAIN` e não se envia de novo.
   */
  private async deliver(message: EmailMessage, body: EmailBody, now: Date): Promise<SendEmailResult> {
    const messageId = message.id;
    const claimed = await this.messages.claim(messageId, now, {
      since: new Date(now.getTime() - DAY_MS),
      platformCap: this.platformDailyCap,
      resetCap: this.resetDailyCap,
    });
    if (!claimed) {
      // Ainda `QUEUED` e vencida sem ter sido assumida: foi o teto. Senão, outro já cuidou dela. A transitória leva um
      // link que vence em 1 h e não espera; o aviso de segurança espera, para o teto cheio não calar o titular.
      const failureType = 'platform_quota_instance';
      const waits = !message.transient && now.getTime() - message.createdAt.getTime() < QUOTA_GIVE_UP_AFTER_MS;
      const closed = waits
        ? await this.messages.postponeIfDue(messageId, now, new Date(now.getTime() + QUOTA_WAIT_MS), failureType)
        : await this.messages.failIfDue(messageId, now, failureType);
      if (!closed) return { messageId, status: 'DUPLICATE' };
      const status = waits ? 'QUEUED' : 'FAILED';
      this.record(message, { status, failureType });
      this.alert(failureType, messageId);
      return { messageId, status };
    }

    let sent: MailSendOutcome;
    try {
      const { subject, text, html } = body;
      sent = await this.transport.send({ to: JSON.parse(message.recipients) as string[], subject, text, html });
    } catch {
      // O erro pode citar o destinatário: não é registrado nem repassado.
      sent = { ok: false, kind: 'NO_RESPONSE' };
    }

    // As tentativas vêm do banco: `message` pode ter sido lida antes de outro despacho.
    const attempts = (await this.messages.findById(messageId))?.attempts ?? MAX_ATTEMPTS;
    const outcome = this.outcomeOf(sent, message.transient, attempts, now);
    await this.messages.finish(messageId, outcome);
    this.record(message, outcome);
    if (!sent.ok && sent.kind === 'REFUSED' && ALERTED.has(sent.failureType)) {
      this.alert(sent.failureType, messageId, sent.reason);
    }
    return { messageId, status: outcome.status };
  }

  /** Item 16: nunca destinatário, assunto nem corpo. `status` `QUEUED` = recusada, ainda vai tentar. */
  private record({ id, purpose }: { id: string; purpose: string }, outcome: { status: string; failureType?: string }): void {
    const fields = { messageId: id, purpose };
    if (outcome.status === 'SENT') return this.log.event('info', 'mail.sent', 'email delivery', fields);
    if (outcome.status === 'UNCERTAIN') return this.log.event('warn', 'mail.uncertain', 'email delivery', fields);
    const { failureType, status } = outcome;
    this.log.event('warn', 'mail.failed', 'email delivery', { ...fields, failureType, status });
  }

  private outcomeOf(sent: MailSendOutcome, transient: boolean, attempts: number, now: Date): DeliveryOutcome {
    if (sent.ok) return { status: 'SENT', providerMessageId: sent.providerMessageId };
    if (sent.kind === 'NO_RESPONSE') return { status: 'UNCERTAIN' };
    const { failureType } = sent;
    if (transient || attempts >= MAX_ATTEMPTS) return { status: 'FAILED', failureType };
    const nextAttemptAt = new Date(now.getTime() + RETRY_WAIT_MINUTES[attempts - 1] * 60_000);
    return { status: 'QUEUED', failureType, nextAttemptAt };
  }

  /** Só caminhos dos campos no erro: destinatário e variáveis nunca vão para a mensagem. */
  private accept(scope: EmailScope, request: SendEmailRequest) {
    const result = SendEmailRequestSchema.safeParse(request);
    if (!result.success) {
      throw new Error(`Pedido de e-mail inválido: ${result.error.issues.map((i) => i.path.join('.')).join(', ')}`);
    }
    const parsed = result.data;
    if (parsed.sender === 'TENANT') {
      throw new AppError('A caixa de e-mail da empresa não está ligada.', 400, 'tenant_mailbox_not_connected');
    }
    const data: Omit<NewEmailMessage, 'transient' | 'body'> = {
      userId: scope.ownerUserId,
      sender: parsed.sender,
      purpose: parsed.purpose,
      idempotencyKey: parsed.idempotencyKey,
      recipients: JSON.stringify(parsed.to),
      templateKey: parsed.templateKey,
      locale: parsed.locale,
      contactRefKind: parsed.contactRef?.kind ?? null,
      contactRefId: parsed.contactRef?.id ?? null,
      requestedBy: scope.requestedBy,
    };
    return { data, parsed };
  }

  private async insert(data: NewEmailMessage, tx?: Prisma.TransactionClient): Promise<SendEmailResult> {
    const created = await this.messages.create(data, tx);
    if (created) return { messageId: created.id, status: 'QUEUED' };
    const existing = await this.messages.findByKey(data.userId, data.idempotencyKey, tx);
    if (!existing) throw new Error('Mensagem com chave repetida não encontrada.');
    return { messageId: existing.id, status: 'DUPLICATE' };
  }
}
