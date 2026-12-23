import type { Prisma } from 'generated/prisma';
import { AppError } from '../../../lib/errors';
import { SendEmailRequestSchema, type SendEmailRequest, type SendEmailResult } from '../dtos/EmailDto';
import type { IEmailMessageRepository, NewEmailMessage } from '../repositories/IEmailMessageRepository';
import { renderEmail } from '../templates';
import type { MailTransport } from './MailTransport';

/** De quem é a mensagem e quem a pediu. A porta é de conta, não de unidade. */
export interface EmailScope {
  ownerUserId: string;
  requestedBy: string; // userId, "SYSTEM" ou "CLI"
}

export class EmailDeliveryService {
  public constructor(
    private readonly messages: IEmailMessageRepository,
    private readonly transport: MailTransport,
  ) {}

  /** Grava a mensagem com o corpo pronto; quem envia é o `dispatchDue`. Chave repetida não grava nada. */
  public async enqueue(
    scope: EmailScope,
    request: SendEmailRequest,
    tx?: Prisma.TransactionClient,
  ): Promise<SendEmailResult> {
    const { data, parsed } = this.accept(scope, request);
    const body = JSON.stringify(renderEmail(parsed.templateKey, parsed.locale, parsed.vars));
    return this.insert({ ...data, transient: false, body }, tx);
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
