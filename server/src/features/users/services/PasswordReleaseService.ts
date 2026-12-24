/**
 * Pedido de liberação da senha (BE-INCR-RECUPERAR-SENHA, itens 37 e 41 a 43): a vida do pedido para quem está na conta.
 * Abrir, emitir o link e cancelar pela equipe são do comando do PR-7b.
 */
import bcrypt from 'bcryptjs';
import type { PasswordReleaseRequest, Prisma } from 'generated/prisma';
import type { UserContext } from '../../../types/UserContext';
import { accountMark } from '../../../lib/authDigest';
import { AppError, ConflictError } from '../../../lib/errors';
import type { IPasswordReleaseRepository } from '../repositories/IPasswordReleaseRepository';
import type { IPasswordResetTokenRepository } from '../repositories/IPasswordResetTokenRepository';
import type { IUserRepository } from '../repositories/IUserRepository';
import type { RecoveryState } from '../dtos/SecondFactorDto';
import { accountSecurityScope, type AccountAuditPort } from './PasswordResetService';

/** Quem fechou o pedido pela conta: vai a `closedBy`, `closeReason` e à trilha. */
type AccountVia = 'SESSION' | 'LOGIN' | 'RESET';

export interface PasswordReleaseDeps {
  releases: IPasswordReleaseRepository;
  users: Pick<IUserRepository, 'findAccountSecurity' | 'getPasswordHash' | 'runTransaction'>;
  tokens: Pick<IPasswordResetTokenRepository, 'supersedeOpen'>;
  audit: AccountAuditPort;
  now?: () => Date;
}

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

  private record(
    tx: Prisma.TransactionClient,
    userId: string,
    eventType: string,
    payload: Record<string, string>,
  ): Promise<void> {
    return this.deps.audit.append(tx, accountSecurityScope(userId, userId), {
      actorUserId: userId,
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
