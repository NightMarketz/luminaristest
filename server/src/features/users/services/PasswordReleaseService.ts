/**
 * Pedido de liberação da senha (BE-INCR-RECUPERAR-SENHA, itens 37 e 41 a 43): a vida do pedido para quem está na conta.
 * Abrir, emitir o link e cancelar pela equipe são do comando do PR-7b.
 */
import type { PasswordReleaseRequest, Prisma } from 'generated/prisma';
import { accountMark } from '../../../lib/authDigest';
import type { IPasswordReleaseRepository } from '../repositories/IPasswordReleaseRepository';
import type { IUserRepository } from '../repositories/IUserRepository';
import type { RecoveryState } from '../dtos/SecondFactorDto';

export interface PasswordReleaseDeps {
  releases: IPasswordReleaseRepository;
  users: Pick<IUserRepository, 'findAccountSecurity'>;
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

  /** O pedido que ainda vale: na vaga, não vencido e com a marca da conta igual à da abertura (escolha 8). */
  private async valid(userId: string, now: Date, tx?: Prisma.TransactionClient): Promise<PasswordReleaseRequest | null> {
    const open = await this.deps.releases.findOpen(userId, tx);
    if (!open || open.expiresAt <= now) return null;
    const account = await this.deps.users.findAccountSecurity(userId, tx);
    return account && accountMark(account.password, account.email) === open.accountMark ? open : null;
  }
}
