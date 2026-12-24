/**
 * Troca de senha por link (BE-INCR-RECUPERAR-SENHA, itens 19 a 21).
 *
 * A trilha e a porta de e-mail são de outras features: entram pelas interfaces abaixo, compostas na Factory. O segredo do
 * link só existe na memória e no corpo do e-mail; o banco guarda o resumo dele (ver `PasswordResetTokenRepository`).
 */
import { randomBytes } from 'crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import type { Prisma } from 'generated/prisma';
import { AppError } from '../../../lib/errors';
import { accountMark, digest } from '../../../lib/authDigest';
import logger from '../../../lib/logger';
import { allowedOrigin } from '../../../config/env';
import type { AccountingScope } from '../../accounting/public/accountingScope.types';
import { resolveAccountingScopeInternal } from '../../platform/public/resolveAccountingScopeInternal';
import type { AccountSecurity, IUserRepository } from '../repositories/IUserRepository';
import type { IPasswordResetTokenRepository } from '../repositories/IPasswordResetTokenRepository';
import type { AuthThrottleService } from './AuthThrottleService';
import type { ISecondFactorRepository } from '../repositories/ISecondFactorRepository';
import { SecondFactorRepository } from '../repositories/SecondFactorRepository';

const LINK_TTL_MS = 3_600_000;
/** Pedidos por hora: por endereço de rede, por texto digitado e pela conta achada; e o teto da conta em 24 h. */
const PER_IP_HOUR = 10;
const PER_TEXT_HOUR = 3;
const PER_ACCOUNT_HOUR = 3;
const PER_ACCOUNT_DAY = 10;

interface MailScope {
  ownerUserId: string;
  requestedBy: string;
}
export interface AccountMail {
  sender: 'PLATFORM';
  purpose: 'PASSWORD_RESET' | 'PASSWORD_CHANGED_NOTICE' | 'PASSWORD_RELEASE_NOTICE';
  idempotencyKey: string;
  to: string[];
  templateKey: string;
  locale: 'pt' | 'en';
  vars: Record<string, string>;
  attachmentJobIds: string[];
}
export interface MailBody {
  subject: string;
  text: string;
  html: string;
}

/** O que o fluxo usa da porta de e-mail; quem atende é a `EmailDeliveryService`. */
export interface AccountMailPort {
  reserveTransient(scope: MailScope, request: AccountMail, tx: Prisma.TransactionClient): Promise<{ messageId: string }>;
  enqueue(scope: MailScope, request: AccountMail, tx: Prisma.TransactionClient): Promise<unknown>;
  sendNow(messageId: string, body: MailBody): Promise<unknown>;
}

/** O que o fluxo usa da trilha; quem atende é o `AuditService`. */
export interface AccountAuditPort {
  append(
    tx: Prisma.TransactionClient,
    scope: AccountingScope,
    input: {
      /** `null` com `actorType: 'SYSTEM'`: quem agiu foi a equipe, pelo comando. */
      actorUserId: string | null;
      actorType?: 'SYSTEM';
      eventType: string;
      targetType: string;
      targetId: string;
      payload: Record<string, string>;
    },
  ): Promise<void>;
}

/** O que o fluxo usa do pedido de liberação; quem atende é a `PasswordReleaseService`. */
export interface PasswordReleasePort {
  closeByLogin(tx: Prisma.TransactionClient, userId: string, now: Date): Promise<void>;
  closeByReset(tx: Prisma.TransactionClient, userId: string, origin: string, now: Date): Promise<void>;
}

export interface PasswordResetDeps {
  users: IUserRepository;
  tokens: IPasswordResetTokenRepository;
  throttle: AuthThrottleService;
  mail: AccountMailPort;
  audit: AccountAuditPort;
  releases: PasswordReleasePort;
  renderEmail: (templateKey: string, locale: 'pt' | 'en', vars: Record<string, string>) => MailBody;
  now?: () => Date;
  devices?: Pick<ISecondFactorRepository, 'revokeTrustedDevices'>;
}

/**
 * Cria um link de troca de senha: o segredo só sai daqui dentro do endereço, e o banco guarda o resumo. Quem chama
 * anula antes os links abertos, na mesma transação. O segredo vai no fragmento: não chega ao servidor nem ao registro
 * de acesso, e abrir a página não gasta o link.
 */
export async function createResetLink(
  tokens: Pick<IPasswordResetTokenRepository, 'create'>,
  input: { userId: string; origin: 'EMAIL' | 'TEAM'; accountMark: string; now: Date },
  tx: Prisma.TransactionClient,
): Promise<{ id: string; url: string }> {
  const { now, ...data } = input;
  const secret = randomBytes(32).toString('base64url');
  const { id } = await tokens.create({ ...data, secret, expiresAt: new Date(now.getTime() + LINK_TTL_MS) }, tx);
  return { id, url: `${allowedOrigin()}/users/reset-password#t=${secret}` };
}

/** Cadeia da segurança da conta: a do dono dos dados (o funcionário entra na cadeia do tenant). */
export function accountSecurityScope(ownerUserId: string, actorUserId: string): AccountingScope {
  return { ...resolveAccountingScopeInternal({ userId: ownerUserId }, 'conta-seguranca'), actorUserId };
}

export const invalidLink = () => new AppError('O link de troca de senha não vale mais.', 400, 'password_reset_invalid');
const ownerOf = (account: AccountSecurity) => account.membership?.tenantUserId ?? account.id;
export const localeOf = (account: AccountSecurity): 'pt' | 'en' => (account.locale === 'pt' ? 'pt' : 'en');
/** O mesmo formato que a porta de e-mail aceita: endereço fora dele faria o envio estourar. */
export const hasValidEmail = (account: AccountSecurity) => z.string().email().safeParse(account.email).success;

/** Data e hora como vão escritas num e-mail da conta. */
export function mailDateTime(date: Date, locale: 'pt' | 'en', timeZone: string): string {
  return new Intl.DateTimeFormat(locale === 'pt' ? 'pt-BR' : 'en-US', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
    timeZoneName: 'short',
  }).format(date);
}

export class PasswordResetService {
  private readonly now: () => Date;
  private readonly devices: Pick<ISecondFactorRepository, 'revokeTrustedDevices'>;

  constructor(private readonly deps: PasswordResetDeps) {
    this.now = deps.now ?? (() => new Date());
    this.devices = deps.devices ?? new SecondFactorRepository();
  }

  /**
   * Soma os dois contadores de antes da resposta e devolve o resto do trabalho em `done`, que só começa na volta
   * seguinte do laço de eventos: quem responde primeiro responde antes de qualquer leitura de conta. Assim a resposta é
   * a mesma, e sai no mesmo tempo, exista a conta ou não.
   */
  public async request(loginId: string, ip: string): Promise<{ done: Promise<void> }> {
    const now = this.now();
    const ipAllowed = await this.deps.throttle.hit(`pwd:ip:${digest('throttle-ip', ip)}`, PER_IP_HOUR, now);
    const textAllowed = await this.deps.throttle.hit(`pwd:id:${digest('throttle-id', loginId)}`, PER_TEXT_HOUR, now);
    const allowed = ipAllowed && textAllowed;
    if (!allowed) logger.warn('[password-reset] limite antes da resposta', { ip: !ipAllowed, text: !textAllowed });

    const done = new Promise<void>((resolve) => setImmediate(resolve)).then(() =>
      allowed ? this.issueLink(loginId) : undefined,
    );
    return { done };
  }

  /**
   * Troca a senha numa transação só: gasta o link, confere a marca, grava, enfileira o aviso e escreve a trilha. O que
   * falhar desfaz tudo, inclusive o uso do link. Não abre sessão; a subida do `tokenVersion` derruba as que existem.
   */
  public async confirm(token: string, newPassword: string): Promise<void> {
    const { users, tokens, mail, audit } = this.deps;
    const passwordHash = await bcrypt.hash(newPassword, 10);
    const now = this.now();

    await users.runTransaction(async (tx) => {
      const link = await tokens.consume(token, now, tx);
      if (!link) throw invalidLink();
      const account = await users.findAccountSecurity(link.userId, tx);
      if (!account || accountMark(account.password, account.email) !== link.accountMark) throw invalidLink();
      if (!(await users.replacePasswordIfUnchanged(account.id, account, passwordHash, tx))) throw invalidLink();
      await this.deps.releases.closeByReset(tx, account.id, link.origin, now);
      await this.devices.revokeTrustedDevices(account.id, now, tx);

      const owner = ownerOf(account);
      // Link da equipe pode ser de conta cujo e-mail não recebe: a troca vale, sem aviso.
      if (hasValidEmail(account)) {
        await mail.enqueue({ ownerUserId: owner, requestedBy: 'SYSTEM' }, this.changedNotice(account, link.id, now), tx);
      }
      await audit.append(tx, accountSecurityScope(owner, account.id), {
        actorUserId: account.id,
        eventType: 'password.reset_completed',
        targetType: 'User',
        targetId: account.id,
        payload: { userId: account.id, origin: link.origin },
      });
    });
  }

  /**
   * Sessão emitida por senha: os links ainda abertos deixam de valer (item 21) e o pedido de liberação é cancelado
   * (item 42), numa transação só.
   */
  public async closeOnPasswordSession(userId: string): Promise<void> {
    const now = this.now();
    await this.deps.users.runTransaction(async (tx) => {
      await this.deps.tokens.supersedeOpen(userId, now, tx);
      await this.deps.releases.closeByLogin(tx, userId, now);
    });
  }

  private changedNotice(account: AccountSecurity, linkId: string, changedAt: Date): AccountMail {
    const locale = localeOf(account);
    return {
      sender: 'PLATFORM',
      purpose: 'PASSWORD_CHANGED_NOTICE',
      idempotencyKey: `pwd-changed:${linkId}`,
      to: [account.email],
      templateKey: 'password-changed-notice',
      locale,
      vars: { changedAt: mailDateTime(changedAt, locale, accountSecurityScope(ownerOf(account), account.id).timeZone) },
      attachmentJobIds: [],
    };
  }

  private async issueLink(loginId: string): Promise<void> {
    const { users, tokens, throttle, mail, audit, renderEmail } = this.deps;
    const found = (await users.getUserByUsername(loginId)) ?? (await users.getUserByEmail(loginId));
    if (!found) return;

    const now = this.now();
    const key = `pwd:user:${found.id}`;
    const withinHour = await throttle.hit(key, PER_ACCOUNT_HOUR, now);
    const inDay = await throttle.countLastDay(key, now);
    if (!withinHour || inDay > PER_ACCOUNT_DAY) {
      logger.warn('[password-reset] limite da conta', { userId: found.id });
      return;
    }

    const account = await users.findAccountSecurity(found.id);
    if (!account || account.membership?.status === 'REVOKED') return;
    if (!hasValidEmail(account)) {
      logger.warn('[password-reset] conta sem e-mail válido', { userId: account.id });
      return;
    }

    const owner = ownerOf(account);
    const { messageId, url } = await users.runTransaction(async (tx) => {
      await tokens.supersedeOpen(account.id, now, tx);
      const mark = accountMark(account.password, account.email);
      const link = await createResetLink(tokens, { userId: account.id, origin: 'EMAIL', accountMark: mark, now }, tx);
      const message = await mail.reserveTransient(
        { ownerUserId: owner, requestedBy: 'SYSTEM' },
        this.linkMail(account, link.id, link.url),
        tx,
      );
      await audit.append(tx, accountSecurityScope(owner, account.id), {
        actorUserId: account.id,
        eventType: 'password.reset_requested',
        targetType: 'User',
        targetId: account.id,
        payload: { userId: account.id, origin: 'EMAIL' },
      });
      return { messageId: message.messageId, url: link.url };
    });

    const { templateKey, locale, vars } = this.linkMail(account, messageId, url);
    await mail.sendNow(messageId, renderEmail(templateKey, locale, vars));
  }

  private linkMail(account: AccountSecurity, linkId: string, url: string): AccountMail {
    return {
      sender: 'PLATFORM',
      purpose: 'PASSWORD_RESET',
      idempotencyKey: `pwd:${linkId}`,
      to: [account.email],
      templateKey: 'password-reset',
      locale: localeOf(account),
      vars: { link: url },
      attachmentJobIds: [],
    };
  }
}
