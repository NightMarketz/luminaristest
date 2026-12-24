/**
 * Pedido de liberação da senha (BE-INCR-RECUPERAR-SENHA, itens 37 a 43): a vida do pedido, para quem está na conta e para
 * a equipe. Não há rota de API para abrir nem emitir: o que é da equipe só o comando `resetPasswordCli` chama. Nenhum
 * caminho daqui pede, grava ou mostra senha.
 */
import bcrypt from 'bcryptjs';
import type { PasswordReleaseRequest, Prisma } from 'generated/prisma';
import type { UserContext } from '../../../types/UserContext';
import { accountMark, digest } from '../../../lib/authDigest';
import { AppError, ConflictError } from '../../../lib/errors';
import type { IPasswordReleaseRepository } from '../repositories/IPasswordReleaseRepository';
import type { IPasswordResetTokenRepository } from '../repositories/IPasswordResetTokenRepository';
import type { AccountSecurity, IUserRepository } from '../repositories/IUserRepository';
import type { RecoveryState } from '../dtos/SecondFactorDto';
import type { ResetDocumentType, ResetNotices } from '../models/SecondFactor.model';
import type { RecoveryContactService } from './RecoveryContactService';
import {
  accountSecurityScope,
  createResetLink,
  hasValidEmail,
  localeOf,
  mailDateTime,
  type AccountAuditPort,
  type AccountMail,
  type AccountMailPort,
  type MailBody,
} from './PasswordResetService';

/** Da abertura até poder emitir o link, e quanto o pedido vale depois disso. */
const WAIT_MS = 24 * 3_600_000;
const TTL_MS = 168 * 3_600_000;
const MAX_LINKS = 3;

/** Quem fechou o pedido pela conta: vai a `closedBy`, `closeReason` e à trilha. */
type AccountVia = 'SESSION' | 'LOGIN' | 'RESET';

export interface PasswordReleaseDeps {
  releases: IPasswordReleaseRepository;
  users: Pick<
    IUserRepository,
    'findAccountSecurity' | 'getPasswordHash' | 'getUserByEmail' | 'getAuthState' | 'runTransaction'
  >;
  contacts: Pick<RecoveryContactService, 'read' | 'previousPhones'>;
  mail: Pick<AccountMailPort, 'reserveTransient' | 'sendNow'> & {
    findByKey(ownerUserId: string, key: string): Promise<{ messageId: string; status: string; createdAt: Date } | null>;
  };
  renderEmail: (templateKey: string, locale: 'pt' | 'en', vars: Record<string, string>) => MailBody;
  tokens: Pick<IPasswordResetTokenRepository, 'create' | 'supersedeOpen'>;
  audit: AccountAuditPort;
  now?: () => Date;
}

export type TeamTarget =
  | { kind: 'not-found' }
  | { kind: 'member' }
  | ({ kind: 'owner'; userId: string; email: string } & ResetNotices);

export interface OpenReleaseInput {
  userId: string;
  operator: string;
  verifier: string;
  documentType: ResetDocumentType;
  /** Quantos números anteriores a equipe disse que avisou. */
  notified: number | undefined;
  /** A equipe avisou por outra caixa: abre mesmo que o aviso do sistema não saia. */
  emailDeclared: boolean;
  now: Date;
}

export type OpenReleaseResult =
  | { kind: 'not-found' }
  | { kind: 'already-open'; id: string; availableAt: Date }
  | ({ kind: 'notices-mismatch' } & ResetNotices)
  | { kind: 'notice-not-sent' }
  | { kind: 'opened'; id: string; availableAt: Date };

/** Por que a equipe não age sobre um pedido; nada é escrito. */
export type ReleaseRefusal = { kind: 'not-found' } | { kind: 'closed'; status: string } | { kind: 'expired' };

export type IssueLinkResult =
  | ReleaseRefusal
  | { kind: 'too-early'; availableAt: Date }
  | { kind: 'limit' }
  | { kind: 'account-changed' }
  | { kind: 'issued'; url: string; linksIssued: number; maxLinks: number };

/** Estados em que o pedido ainda está na vaga. */
const isOpen = (status: string) => status === 'PENDING' || status === 'RELEASED';

export class PasswordReleaseService {
  private readonly now: () => Date;

  constructor(private readonly deps: PasswordReleaseDeps) {
    this.now = deps.now ?? (() => new Date());
  }

  /** O que a própria conta vê (item 43): só as datas. Vencido ou com a marca trocada é como não haver. Não escreve. */
  public async openFor(userId: string): Promise<RecoveryState['passwordRelease']> {
    const open = await this.valid(userId, this.now());
    return open && { requestedAt: open.createdAt.toISOString(), availableAt: open.availableAt.toISOString() };
  }

  /**
   * Cancela pela conta (item 41): só o pedido da própria conta, com a senha atual. 400 na senha errada, não 401, porque a
   * sessão vale. Junto morrem os links abertos, inclusive o que a equipe já tiver emitido por este pedido.
   */
  public async cancelByOwner(actor: UserContext, currentPassword: string): Promise<void> {
    const { users, tokens } = this.deps;
    const hash = await users.getPasswordHash(actor.userId);
    if (!hash || !(await bcrypt.compare(currentPassword, hash))) {
      throw new AppError('A senha atual está incorreta.', 400, 'CURRENT_PASSWORD_INVALID');
    }
    await users.runTransaction(async (tx) => {
      const now = this.now();
      await tokens.supersedeOpen(actor.userId, now, tx); // escreve antes de ler: toma o lock (corrida com o `confirm`)
      if (!(await this.valid(actor.userId, now, tx)) || !(await this.cancel(tx, actor.userId, 'SESSION', now))) {
        throw new ConflictError('Não há pedido de liberação aberto.', 'PASSWORD_RELEASE_NOT_FOUND');
      }
    });
  }

  /** Quem avisar, antes de abrir. Não escreve. */
  public async teamTarget(email: string, now: Date): Promise<TeamTarget> {
    const user = await this.deps.users.getUserByEmail(email);
    if (!user) return { kind: 'not-found' };
    if ((await this.deps.users.getAuthState(user.id))?.membership) return { kind: 'member' };
    return { kind: 'owner', userId: user.id, email: user.email, ...(await this.notices(user.id, now)) };
  }

  /**
   * Abre o pedido (item 38). A senha segue como está. O aviso ao titular sai ANTES de o pedido existir; o que puder
   * recusar (pedido já aberto, telefones que não batem) é conferido antes dele e de novo na transação que grava.
   */
  public async openByTeam(input: OpenReleaseInput): Promise<OpenReleaseResult> {
    const { userId, operator, verifier, documentType, emailDeclared, now } = input;
    const account = await this.deps.users.findAccountSecurity(userId);
    if (!account) return { kind: 'not-found' };
    const open = await this.valid(userId, now);
    if (open) return { kind: 'already-open', id: open.id, availableAt: open.availableAt };
    const seen = await this.notices(userId, now);
    if ((input.notified ?? 0) !== seen.previous.length) return { kind: 'notices-mismatch', ...seen };

    // O id vem da conta, da marca e de quantos pedidos ela já teve: enquanto o pedido não for gravado, rodar de novo cai
    // na mesma chave de aviso e não manda um segundo.
    const mark = accountMark(account.password, account.email);
    const made = await this.deps.releases.countByUser(userId);
    const id = `pwdr_${digest('password-release-id', `${userId}:${made}:${mark}`).slice(0, 24)}`;
    const availableAt = new Date(now.getTime() + WAIT_MS);
    const sent = await this.sendNotice(account, id, availableAt, now);
    if (!sent && !emailDeclared) return { kind: 'notice-not-sent' };

    return this.deps.users.runTransaction(async (tx): Promise<OpenReleaseResult> => {
      const { releases } = this.deps;
      await releases.lock({ userId }, tx); // dois `abrir` não leem a vaga livre ao mesmo tempo
      const current = await this.deps.users.findAccountSecurity(userId, tx);
      // Senha ou e-mail mudaram entre o aviso e a gravação: o aviso pode ter ido para o endereço antigo.
      if (!current || accountMark(current.password, current.email) !== mark) return { kind: 'notice-not-sent' };
      const held = await releases.findOpen(userId, tx);
      if (held && held.expiresAt > now && held.accountMark === mark) {
        return { kind: 'already-open', id: held.id, availableAt: held.availableAt };
      }
      const notices = await this.notices(userId, now, tx);
      if ((input.notified ?? 0) !== notices.previous.length) return { kind: 'notices-mismatch', ...notices };

      if (held) await this.closeStale(tx, held, operator, now);
      const checks = ['video', 'documento_com_foto', 'cnpj_confere'];
      if (sent) checks.push('aviso_email');
      if (emailDeclared) checks.push('aviso_email_equipe');
      checks.push('aviso_telefone');
      if (notices.previous.length) checks.push('aviso_telefones_anteriores');
      const created = await releases.create(
        {
          id,
          userId,
          requestedBy: operator,
          verifiedBy: verifier,
          documentType,
          checks: checks.join(','),
          accountMark: mark,
          createdAt: now,
          availableAt,
          expiresAt: new Date(availableAt.getTime() + TTL_MS),
        },
        tx,
      );
      const payload = { userId, requestId: id, operator, verifier, documentType, checks: created.checks };
      await this.record(tx, userId, 'password.release_requested', payload, 'TEAM');
      return { kind: 'opened', id, availableAt };
    });
  }

  /**
   * Emite o link de 1 hora (item 39), até 3 por pedido. O `UPDATE` condicional decide: sem a linha, nada é escrito. Com
   * ela, na mesma transação anula os links abertos, grava o novo e a trilha. O endereço só existe no retorno.
   */
  public issueByTeam(requestId: string, operator: string, now: Date): Promise<IssueLinkResult> {
    const { releases, tokens, users } = this.deps;
    return users.runTransaction(async (tx): Promise<IssueLinkResult> => {
      await releases.lock({ id: requestId }, tx); // duas emissões não leem o mesmo contador
      const request = await releases.findById(requestId, tx);
      if (!request) return { kind: 'not-found' };
      if (!isOpen(request.status)) return { kind: 'closed', status: request.status };
      if (request.expiresAt <= now) return { kind: 'expired' };

      const { userId } = request;
      const account = await users.findAccountSecurity(userId, tx);
      if (!account || accountMark(account.password, account.email) !== request.accountMark) {
        await this.closeStale(tx, request, operator, now);
        return { kind: 'account-changed' };
      }
      if (!(await releases.takeLink(requestId, MAX_LINKS, now, tx))) {
        return request.availableAt > now ? { kind: 'too-early', availableAt: request.availableAt } : { kind: 'limit' };
      }
      await tokens.supersedeOpen(userId, now, tx);
      const link = await createResetLink(tokens, { userId, origin: 'TEAM', accountMark: request.accountMark, now }, tx);
      await this.record(tx, userId, 'password.release_link_issued', { userId, requestId, operator }, 'TEAM');
      return { kind: 'issued', url: link.url, linksIssued: request.linksIssued + 1, maxLinks: MAX_LINKS };
    });
  }

  /**
   * Cancela pela equipe (item 40). Na mesma transação morrem os links abertos da conta: o que o pedido já emitiu não
   * pode valer depois de cancelado. O motivo fica no pedido, não na trilha. Pedido vencido não muda de estado, mas o
   * link emitido no fim do prazo ainda vale por até 1 hora: esse também é anulado.
   */
  public cancelByTeam(
    requestId: string,
    operator: string,
    reason: string,
    now: Date,
  ): Promise<ReleaseRefusal | { kind: 'done' }> {
    const { releases, tokens, users } = this.deps;
    return users.runTransaction(async (tx): Promise<ReleaseRefusal | { kind: 'done' }> => {
      await releases.lock({ id: requestId }, tx);
      const request = await releases.findById(requestId, tx);
      if (!request) return { kind: 'not-found' };
      if (!isOpen(request.status)) return { kind: 'closed', status: request.status };

      const { userId } = request;
      await tokens.supersedeOpen(userId, now, tx);
      if (!(await releases.cancel(requestId, operator, now, tx, reason))) return { kind: 'expired' };
      const payload = { userId, requestId, via: 'CLI', operator };
      await this.record(tx, userId, 'password.release_cancelled', payload, 'TEAM');
      return { kind: 'done' };
    });
  }

  /** Sessão emitida por senha (item 42): quem sabe a senha e entrou desfaz o pedido, na transação de quem emite. */
  public async closeByLogin(tx: Prisma.TransactionClient, userId: string, now: Date): Promise<void> {
    await this.cancel(tx, userId, 'LOGIN', now);
  }

  /**
   * Senha trocada por link (item 42), na transação do `confirm`. Link da equipe é o pedido sendo usado; qualquer outro
   * o cancela. A marca não entra na conta: a senha acabou de mudar.
   */
  public async closeByReset(tx: Prisma.TransactionClient, userId: string, origin: string, now: Date): Promise<void> {
    if (origin !== 'TEAM') {
      await this.cancel(tx, userId, 'RESET', now);
      return;
    }
    const open = await this.deps.releases.findOpen(userId, tx);
    if (open && (await this.deps.releases.markUsed(open.id, now, tx))) {
      await this.record(tx, userId, 'password.release_used', { userId, requestId: open.id });
    }
  }

  /**
   * Cancela o pedido aberto e não vencido da conta, com a trilha, na transação de quem chama. Só há pedido de conta dona
   * dos dados (o comando recusa funcionário), então a cadeia da trilha é a dela.
   */
  private async cancel(tx: Prisma.TransactionClient, userId: string, via: AccountVia, now: Date): Promise<boolean> {
    const open = await this.deps.releases.findOpen(userId, tx);
    if (!open || !(await this.deps.releases.cancel(open.id, via, now, tx))) return false;
    await this.record(tx, userId, 'password.release_cancelled', { userId, requestId: open.id, via });
    return true;
  }

  /** Tira da vaga o pedido que já não vale: vencido (`EXPIRED`) ou com a marca da conta trocada (`ACCOUNT_CHANGED`). */
  private async closeStale(
    tx: Prisma.TransactionClient,
    held: PasswordReleaseRequest,
    operator: string,
    now: Date,
  ): Promise<void> {
    const { id: requestId, userId } = held;
    if (await this.deps.releases.expire(requestId, operator, now, tx)) {
      await this.record(tx, userId, 'password.release_expired', { userId, requestId }, 'TEAM');
    } else if (await this.deps.releases.cancel(requestId, 'ACCOUNT_CHANGED', now, tx)) {
      const payload = { userId, requestId, via: 'ACCOUNT_CHANGED', operator };
      await this.record(tx, userId, 'password.release_cancelled', payload, 'TEAM');
    }
  }

  private async notices(userId: string, now: Date, tx?: Prisma.TransactionClient): Promise<ResetNotices> {
    const contact = await this.deps.contacts.read(userId, tx);
    return { phone: contact?.phone ?? null, previous: await this.deps.contacts.previousPhones(userId, now, tx) };
  }

  /**
   * Devolve se o titular foi avisado. Aviso enviado há menos que a espera vale; o que falhou, ficou sem resposta ou é
   * antigo (a data que ele anuncia já passou) abre uma tentativa com chave própria; o que ainda está na vez de sair é
   * assumido por `sendNow`, que só um processo ganha.
   */
  private async sendNotice(account: AccountSecurity, requestId: string, availableAt: Date, now: Date): Promise<boolean> {
    if (!hasValidEmail(account)) return false;
    const { mail, renderEmail, users } = this.deps;
    const base = `pwd-release:${requestId}:aberto`;
    let attempt = 1;
    let key = base;
    let prior = await mail.findByKey(account.id, key);
    while (prior && prior.status !== 'QUEUED') {
      if (prior.status === 'SENDING') return false;
      if (prior.status === 'SENT' && now.getTime() - prior.createdAt.getTime() < WAIT_MS) return true;
      key = `${base}:${(attempt += 1)}`;
      prior = await mail.findByKey(account.id, key);
    }

    const locale = localeOf(account);
    const notice: AccountMail = {
      sender: 'PLATFORM',
      purpose: 'PASSWORD_RELEASE_NOTICE',
      idempotencyKey: key,
      to: [account.email],
      templateKey: 'password-release-notice',
      locale,
      vars: { availableAt: mailDateTime(availableAt, locale, accountSecurityScope(account.id, account.id).timeZone) },
      attachmentJobIds: [],
    };
    const scope = { ownerUserId: account.id, requestedBy: 'CLI' };
    const { messageId } = await users.runTransaction((tx) => mail.reserveTransient(scope, notice, tx));
    const body = renderEmail(notice.templateKey, locale, notice.vars);
    const result = (await mail.sendNow(messageId, body)) as { status: string };
    return result.status === 'SENT';
  }

  /** `by`: quem agiu foi a própria conta ou, pelo comando, a equipe (sem usuário do sistema a apontar). */
  private record(
    tx: Prisma.TransactionClient,
    userId: string,
    eventType: string,
    payload: Record<string, string>,
    by: 'ACCOUNT' | 'TEAM' = 'ACCOUNT',
  ): Promise<void> {
    return this.deps.audit.append(tx, accountSecurityScope(userId, userId), {
      ...(by === 'TEAM' ? { actorUserId: null, actorType: 'SYSTEM' as const } : { actorUserId: userId }),
      eventType,
      targetType: 'User',
      targetId: userId,
      payload,
    });
  }

  /** O pedido que ainda vale: na vaga, não vencido e com a marca da conta igual à da abertura (escolha 8). */
  private async valid(userId: string, now: Date, tx?: Prisma.TransactionClient): Promise<PasswordReleaseRequest | null> {
    const open = await this.deps.releases.findOpen(userId, tx);
    if (!open || open.expiresAt <= now) return null;
    const account = await this.deps.users.findAccountSecurity(userId, tx);
    return account && accountMark(account.password, account.email) === open.accountMark ? open : null;
  }
}
