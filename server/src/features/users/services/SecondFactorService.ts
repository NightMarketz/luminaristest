import { randomBytes, randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { Prisma } from 'generated/prisma';
import { AppError, ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../lib/errors';
import { logger } from '../../../lib/logger';
import { drawPositions, generatePhrase, hashPhrase, normalizePhrase } from '../../../lib/recoveryPhrase';
import { loadKeyring, open, seal, type Keyring } from '../../../lib/secretBox';
import { generateSecret, matchCounter, otpauthUri } from '../../../lib/totp';
import type { SecondFactorChallenge } from '../../../lib/jwt';
import type { UserContext } from '../../../types/UserContext';
import type { AccountingScope } from '../../accounting/public/accountingScope.types';
import { resolveAccountingScopeInternal } from '../../platform/public/resolveAccountingScopeInternal';
import { ACCOUNT_SECURITY_UNIT_ID } from '../models/RecoveryContact.model';
import {
  ATTEMPT_WINDOW_MS,
  AUTH_TOTP_KEYRING,
  ConfirmWordsSchema,
  MAX_ATTEMPTS,
  PENDING_TTL_MS,
  RESET_TTL_MS,
  RESET_WAIT_MS,
  SECOND_FACTOR_DEVICE_REMEMBERED,
  SECOND_FACTOR_DEVICE_REVOKED,
  SECOND_FACTOR_DISABLED,
  SECOND_FACTOR_ENABLED,
  SECOND_FACTOR_PHRASE_CHANGED,
  SECOND_FACTOR_PHRASE_USED,
  SECOND_FACTOR_RESET,
  SECOND_FACTOR_RESET_CANCELLED,
  SECOND_FACTOR_RESET_EXPIRED,
  SECOND_FACTOR_RESET_REQUESTED,
  SecondFactorLockedError,
  TOTP_ISSUER,
  TotpCodeSchema,
  TRUSTED_DEVICE_TTL_MS,
  deviceKeyHash,
  trustedDeviceLabel,
  type ConfirmWords,
  type IResetRequest,
  type IUserSecondFactor,
  type PendingRecovery,
  type PhraseOnce,
  type ResetDocumentType,
  type ResetNotices,
  type SecondFactorLogin,
  type SecondFactorSetup,
  type SecondFactorStatus,
  type TrustedDeviceView,
} from '../models/SecondFactor.model';
import type { IUserPolicy } from '../policies/IUserPolicy';
import type { ISecondFactorRepository } from '../repositories/ISecondFactorRepository';
import type { Role } from '../public/user.types';
import type { IUserRepository } from '../repositories/IUserRepository';
import type { RecoveryContactService } from './RecoveryContactService';

type Tx = Prisma.TransactionClient;
/** Como o `IRecoveryAuditPort`, mais o ator `SYSTEM` (sem usuário) dos comandos da equipe. */
type AuditPort = {
  append(
    tx: Tx,
    scope: AccountingScope,
    input: {
      actorUserId: string | null;
      actorType: 'USER' | 'SYSTEM';
      eventType: string;
      targetType: string;
      targetId: string;
      payload: Record<string, unknown>;
    },
  ): Promise<void>;
};

export type ResetTarget = { kind: 'not-found' } | { kind: 'member' } | ({ kind: 'owner'; userId: string; email: string } & ResetNotices);
export type OpenResetResult =
  | { kind: 'no-factor' }
  | { kind: 'opened' | 'already-open'; id: string; availableAt: Date }
  | ({ kind: 'notices-mismatch' } & ResetNotices);

const phraseAad = (factorId: string) => `${factorId}:frase`;
const fail = (code: string, message: string) => new AppError(message, 400, code);
const invalidCode = () => fail('SECOND_FACTOR_INVALID', 'Código inválido.');
const challengeExpired = () =>
  new AppError('O login expirou: entre de novo com a senha.', 401, 'SECOND_FACTOR_CHALLENGE_EXPIRED');
const notEnabled = () => new ConflictError('O segundo fator não está ligado.', 'SECOND_FACTOR_NOT_ENABLED');
const alreadyEnabled = () => new ConflictError('O segundo fator já está ligado.', 'SECOND_FACTOR_ALREADY_ENABLED');
const setupExpired = () => new ConflictError('O cadastro expirou: comece de novo.', 'SECOND_FACTOR_SETUP_EXPIRED');
const phraseExpired = () => new ConflictError('A frase nova expirou: gere outra.', 'RECOVERY_PHRASE_EXPIRED');

/** Por que um pedido não mudou: já saiu de `PENDING`, ainda espera ou venceu. */
export type ResetRefusal =
  | { kind: 'not-found' | 'expired' }
  | { kind: 'closed'; status: string }
  | { kind: 'too-early'; availableAt: Date };

/**
 * Ciclo de vida do segundo fator (BRIEF itens 7 a 12). Age só sobre a conta de quem chama.
 *
 * Contagem (item 9): `countAttempt` é uma escrita própria, fora da transação do efeito e antes de qualquer conferência,
 * para a tentativa errada continuar contada depois do rollback. O acerto zera a conta.
 */
export class SecondFactorService {
  constructor(
    private readonly repo: ISecondFactorRepository,
    private readonly users: IUserRepository,
    private readonly policy: IUserPolicy,
    private readonly recoveryContact: RecoveryContactService,
    private readonly audit: AuditPort,
  ) {}

  /** A conta pede o segundo passo no login? Lido depois da senha certa. */
  public async isEnabled(userId: string): Promise<boolean> {
    return Boolean((await this.repo.findActive(userId))?.enabledAt);
  }

  /**
   * Grava o aparelho e devolve a chave do cookie (item 35). Fica fora da transação do login, que já valeu: falhou,
   * volta `null` e a sessão sai sem o aparelho lembrado. A versão do token é relida depois da escrita; se a senha
   * trocou ou o fator caiu no meio, o aparelho não nasce.
   */
  public async rememberDevice(userId: string, tokenVersion: number, userAgent: string | undefined): Promise<string | null> {
    const key = randomBytes(32).toString('base64url');
    try {
      const tenantUserId = (await this.users.getAuthState(userId))?.membership?.tenantUserId ?? userId;
      await this.repo.runTransaction(async (tx) => {
        const device = await this.repo.createTrustedDevice(
          {
            userId,
            keyHash: deviceKeyHash(key),
            label: trustedDeviceLabel(userAgent),
            expiresAt: new Date(Date.now() + TRUSTED_DEVICE_TTL_MS),
          },
          tx,
        );
        if ((await this.users.getTokenVersion(userId, tx)) !== tokenVersion) throw challengeExpired();
        const payload = { userId, deviceId: device.id };
        await this.record(tx, { userId, tenantUserId }, SECOND_FACTOR_DEVICE_REMEMBERED, payload);
      });
      return key;
    } catch (error) {
      // Só o nome do erro: a mensagem do Prisma repete os dados da escrita.
      logger.warn('[second-factor] o aparelho não ficou lembrado', { userId, error: (error as Error).name });
      return null;
    }
  }

  /** O aparelho desta conta dispensa o código (item 36)? Lido depois da senha certa, nunca no lugar dela. */
  public async isTrustedDevice(userId: string, key: string | undefined): Promise<boolean> {
    return Boolean(key && (await this.repo.findTrustedDevice(userId, deviceKeyHash(key), new Date())));
  }

  /** Os aparelhos da própria conta (item 37). `currentKey` só marca o atual; nem ela nem o resumo saem. */
  public async listDevices(actor: UserContext, currentKey: string | undefined): Promise<TrustedDeviceView[]> {
    this.authorize(actor);
    const currentHash = currentKey ? deviceKeyHash(currentKey) : undefined;
    return (await this.repo.listTrustedDevices(actor.userId, new Date())).map((d) => ({
      id: d.id,
      label: d.label,
      createdAt: d.createdAt.toISOString(),
      expiresAt: d.expiresAt.toISOString(),
      current: d.keyHash === currentHash,
    }));
  }

  /** Revoga um. Id de outra conta, já revogado ou vencido: 404. Devolve se era o aparelho deste pedido. */
  public async revokeDevice(actor: UserContext, deviceId: string, currentKey: string | undefined): Promise<boolean> {
    this.authorize(actor);
    const now = new Date();
    const current = currentKey ? await this.repo.findTrustedDevice(actor.userId, deviceKeyHash(currentKey), now) : null;
    await this.repo.runTransaction(async (tx) => {
      if (!(await this.repo.revokeTrustedDevice(actor.userId, deviceId, now, tx))) {
        throw new NotFoundError('Aparelho não encontrado.');
      }
      await this.record(tx, actor, SECOND_FACTOR_DEVICE_REVOKED, { userId: actor.userId, deviceId });
    });
    return current?.id === deviceId;
  }

  public async revokeAllDevices(actor: UserContext): Promise<void> {
    this.authorize(actor);
    await this.repo.runTransaction(async (tx) => {
      await this.repo.revokeTrustedDevices(actor.userId, new Date(), tx);
      await this.record(tx, actor, SECOND_FACTOR_DEVICE_REVOKED);
    });
  }

  /** Passo 2 com o código do aplicativo (item 22). */
  public loginWithCode(challenge: SecondFactorChallenge | null, code: string): Promise<SecondFactorLogin> {
    return this.atLogin(() => this.checkLoginCode(challenge, code));
  }

  private async checkLoginCode(challenge: SecondFactorChallenge | null, code: string): Promise<SecondFactorLogin> {
    const { login, row, tenantUserId } = await this.challenged(challenge);
    const keyring = this.keyring(); // sem chave: 503 antes de contar a tentativa
    await this.countAttempt(row.id);
    const counter = this.matchCode(row, code, keyring);
    await this.repo.runTransaction(async (tx) => {
      await this.consume(row.id, counter, tx);
      await this.closeOpenReset(tx, { userId: login.user.id, tenantUserId }, login.user.id, 'LOGIN');
    });
    return login;
  }

  /**
   * Passo 2 com a frase (item 23): desliga o fator e sobe a versão do token. Não depende da chave. A versão gravada tem
   * de ser a seguinte à do desafio: outro valor é senha trocada ou logout no meio, e nada é gravado.
   */
  public loginWithPhrase(challenge: SecondFactorChallenge | null, phrase: string): Promise<SecondFactorLogin> {
    return this.atLogin(() => this.checkLoginPhrase(challenge, phrase));
  }

  private async checkLoginPhrase(challenge: SecondFactorChallenge | null, phrase: string): Promise<SecondFactorLogin> {
    const { login, row, tenantUserId } = await this.challenged(challenge);
    await this.countAttempt(row.id);
    const words = normalizePhrase(phrase);
    if (!words) throw invalidCode();
    const userId = login.user.id;

    const tokenVersion = await this.repo.runTransaction(async (tx) => {
      if (!(await this.repo.softDeleteEnabled(row.id, new Date(), tx, hashPhrase(words)))) throw invalidCode();
      const version = await this.users.incrementTokenVersion(userId, tx);
      if (version !== login.tokenVersion + 1) throw challengeExpired();
      await this.repo.revokeTrustedDevices(userId, new Date(), tx);
      await this.record(tx, { userId, tenantUserId }, SECOND_FACTOR_PHRASE_USED);
      await this.closeOpenReset(tx, { userId, tenantUserId }, userId, 'LOGIN');
      return version;
    });
    return { ...login, tokenVersion };
  }

  /**
   * A Luminaris desliga o fator de um funcionário ativo (item 25) e derruba as sessões dele. A senha é a de quem
   * libera; o limite de senha errada é da rota.
   */
  public async resetByAdmin(actor: UserContext, targetUserId: string, currentPassword: string): Promise<void> {
    if (!this.policy.canResetAnySecondFactor(actor)) {
      throw new ForbiddenError('You are not authorized to reset a second factor');
    }
    await this.checkPassword(actor, currentPassword);
    const target = await this.users.getUserById(targetUserId);
    if (!target) throw new NotFoundError('User not found');
    const { membership, allowed } = await this.resetRule(actor, targetUserId, target.role);
    if (!allowed) {
      throw new ConflictError(
        'Esta conta só pode ser liberada pelo pedido com espera.',
        'SECOND_FACTOR_RESET_NEEDS_REQUEST',
      );
    }
    const row = await this.repo.findActive(targetUserId);
    if (!row?.enabledAt) throw notEnabled();

    await this.repo.runTransaction(async (tx) => {
      if (!(await this.repo.softDeleteEnabled(row.id, new Date(), tx))) throw notEnabled();
      await this.users.incrementTokenVersion(targetUserId, tx);
      await this.repo.revokeTrustedDevices(targetUserId, new Date(), tx);
      // A trilha é a do dono dos dados (escolha 12): o dono do salão vê o que aconteceu com a equipe dele.
      await this.record(tx, { userId: actor.userId, tenantUserId: membership!.tenantUserId }, SECOND_FACTOR_RESET, {
        userId: targetUserId,
        via: 'ADMIN',
      });
      const scope = { userId: actor.userId, tenantUserId: membership!.tenantUserId };
      await this.closeOpenReset(tx, scope, targetUserId, 'DISABLED');
    });
  }

  /** Item 31: a tela pergunta antes de mostrar a ação. `undefined` para quem não libera ninguém. */
  public async resetAllowedFor(actor: UserContext | null, targetUserId: string, targetRole: string): Promise<boolean | undefined> {
    if (!actor || !this.policy.canResetAnySecondFactor(actor)) return undefined;
    return (await this.resetRule(actor, targetUserId, targetRole)).allowed;
  }

  /** A regra única de quem a Luminaris libera: a mesma para mostrar a ação e para fazê-la. */
  private async resetRule(actor: UserContext, targetUserId: string, targetRole: string) {
    const membership = (await this.users.getAuthState(targetUserId))?.membership ?? null;
    return { membership, allowed: this.policy.canResetSecondFactor(actor, targetUserId, targetRole, membership) };
  }

  /** Leitura do comando `abrir` (item 46): quem é a conta e quais números avisar. Não escreve. */
  public async resetTarget(email: string, now: Date): Promise<ResetTarget> {
    const user = await this.users.getUserByEmail(email);
    if (!user) return { kind: 'not-found' };
    if ((await this.users.getAuthState(user.id))?.membership) return { kind: 'member' };
    return { kind: 'owner', userId: user.id, email: user.email, ...(await this.resetNotices(user.id, now)) };
  }

  /**
   * Abre o pedido de liberação (item 46). O fator segue ligado. `notified` é quantos números anteriores a equipe disse
   * que avisou: tem de bater com a lista no momento da escrita. Pedido vencido sai da vaga na mesma transação.
   */
  public openReset(input: {
    userId: string;
    operator: string;
    verifier: string;
    documentType: ResetDocumentType;
    notified: number | undefined;
    now: Date;
  }): Promise<OpenResetResult> {
    const { userId, operator, verifier, documentType, now } = input;
    return this.repo.runTransaction(async (tx): Promise<OpenResetResult> => {
      await this.repo.touchActive(userId, tx); // toma o lock: dois `abrir` não leem a vaga livre ao mesmo tempo
      if (!(await this.repo.findActive(userId, tx))?.enabledAt) return { kind: 'no-factor' };
      const open = await this.repo.findOpenReset(userId, tx);
      if (open && open.expiresAt > now) return { kind: 'already-open', id: open.id, availableAt: open.availableAt };

      const notices = await this.resetNotices(userId, now, tx);
      if ((input.notified ?? 0) !== notices.previous.length) return { kind: 'notices-mismatch', ...notices };

      const owner = { userId, tenantUserId: userId };
      if (open && (await this.repo.expireReset(open.id, operator, now, tx))) {
        await this.record(tx, owner, SECOND_FACTOR_RESET_EXPIRED, { userId, requestId: open.id }, 'SYSTEM');
      }
      const checks = ['video', 'documento_com_foto', 'cnpj_confere', 'aviso_email', 'aviso_telefone'];
      if (notices.previous.length) checks.push('aviso_telefones_anteriores');
      const availableAt = new Date(now.getTime() + RESET_WAIT_MS);
      const created = await this.repo.createReset(
        {
          userId,
          requestedBy: operator,
          verifiedBy: verifier,
          documentType,
          checks: checks.join(','),
          createdAt: now,
          availableAt,
          expiresAt: new Date(availableAt.getTime() + RESET_TTL_MS),
        },
        tx,
      );
      const payload = { userId, requestId: created.id, operator, verifier, documentType, checks: created.checks };
      await this.record(tx, owner, SECOND_FACTOR_RESET_REQUESTED, payload, 'SYSTEM');
      return { kind: 'opened', id: created.id, availableAt };
    });
  }

  /**
   * Efetiva o pedido (item 47). O `UPDATE` condicional decide: sem a linha, nada é escrito. Com ela, na mesma
   * transação desliga o fator, sobe a versão do token e grava a trilha.
   */
  public executeReset(requestId: string, operator: string, now: Date): Promise<ResetRefusal | { kind: 'done' }> {
    return this.repo.runTransaction(async (tx) => {
      const won = await this.repo.executeReset(requestId, operator, now, tx);
      const request = await this.repo.findResetById(requestId, tx);
      if (!won || !request) return this.refusal(request, now);
      const { userId } = request;
      const factor = await this.repo.findActive(userId, tx);
      if (factor?.enabledAt) await this.repo.softDeleteEnabled(factor.id, now, tx);
      await this.users.incrementTokenVersion(userId, tx);
      await this.repo.revokeTrustedDevices(userId, now, tx);
      const payload = { userId, via: 'CLI', operator, requestId };
      await this.record(tx, { userId, tenantUserId: userId }, SECOND_FACTOR_RESET, payload, 'SYSTEM');
      return { kind: 'done' as const };
    });
  }

  /** Cancelamento pela equipe (item 48). O motivo fica no pedido, não na trilha. */
  public cancelResetByTeam(
    requestId: string,
    operator: string,
    reason: string,
    now: Date,
  ): Promise<ResetRefusal | { kind: 'done' }> {
    return this.repo.runTransaction(async (tx) => {
      const won = await this.repo.cancelReset(requestId, { closedBy: operator, closeReason: reason }, now, tx);
      const request = await this.repo.findResetById(requestId, tx);
      if (!won || !request) return this.refusal(request, now);
      const { userId } = request;
      const payload = { userId, via: 'CLI', operator, requestId };
      await this.record(tx, { userId, tenantUserId: userId }, SECOND_FACTOR_RESET_CANCELLED, payload, 'SYSTEM');
      return { kind: 'done' as const };
    });
  }

  /** Cancelamento por quem está na conta (item 49): só o pedido da própria conta, com a senha atual. */
  public async cancelResetByOwner(actor: UserContext, currentPassword: string): Promise<void> {
    this.authorize(actor);
    await this.checkPassword(actor, currentPassword);
    await this.repo.runTransaction(async (tx) => {
      await this.repo.touchActive(actor.userId, tx); // toma o lock antes de ler o pedido (corrida com `efetivar`)
      if (!(await this.closeOpenReset(tx, actor, actor.userId, 'SESSION'))) {
        throw new ConflictError('Não há pedido de liberação aberto.', 'SECOND_FACTOR_RESET_REQUEST_NOT_FOUND');
      }
    });
  }

  /**
   * Fecha o pedido aberto e não vencido de `accountId`, com a trilha, na transação de quem chama. Vale para quem cancela
   * pela conta, entra com código ou frase, ou desliga o fator por outro caminho: um pedido antigo nunca desliga um fator
   * ligado depois (item 50). `scope` é o dono da trilha; `userId` dele é quem age.
   */
  private async closeOpenReset(
    tx: Tx,
    scope: { userId: string; tenantUserId: string },
    accountId: string,
    via: 'SESSION' | 'LOGIN' | 'DISABLED',
  ): Promise<boolean> {
    const open = await this.repo.findOpenReset(accountId, tx);
    const by = { closedBy: scope.userId, closeReason: via };
    if (!open || !(await this.repo.cancelReset(open.id, by, new Date(), tx))) return false;
    const payload = { userId: accountId, requestId: open.id, via };
    await this.record(tx, scope, SECOND_FACTOR_RESET_CANCELLED, payload);
    return true;
  }

  public async start(actor: UserContext, currentPassword: string, phone?: string): Promise<SecondFactorSetup> {
    this.authorize(actor);
    const keyring = this.keyring(); // antes de qualquer escrita: sem chave, nada é gravado
    await this.checkPassword(actor, currentPassword);
    const isMember = actor.actorKind === 'MEMBER';
    if (isMember && phone !== undefined) {
      throw fail('PHONE_NOT_ALLOWED', 'Conta de funcionário não tem telefone de recuperação.');
    }

    const secret = generateSecret();
    const words = generatePhrase();
    const positions = drawPositions();

    await this.repo.runTransaction(async (tx) => {
      await this.repo.touchActive(actor.userId, tx);
      const row = await this.repo.findActive(actor.userId, tx);
      if (row?.enabledAt) throw alreadyEnabled();

      if (!isMember) {
        const stored = await this.recoveryContact.read(actor.userId, tx);
        if (phone !== undefined) await this.recoveryContact.set(actor.userId, phone, tx);
        else if (!stored) throw fail('PHONE_REQUIRED', 'Informe o telefone de recuperação.');
      }

      const id = row?.id ?? randomUUID();
      const sealed = seal(secret, id, keyring);
      const data = {
        secret: new Uint8Array(sealed.blob),
        keyVersion: sealed.keyVersion,
        ...this.pending(id, words, positions, keyring),
      };
      if (!row) await this.repo.createPending({ id, userId: actor.userId, ...data }, tx);
      else if (!(await this.repo.replacePending(id, data, tx))) throw alreadyEnabled();
    });

    return {
      secret,
      otpauthUri: otpauthUri(TOTP_ISSUER, actor.username, secret),
      recoveryPhrase: words,
      confirmPositions: positions,
    };
  }

  /** Liga o fator. Devolve a versão nova do token para a rota reemitir a sessão deste aparelho. */
  public async confirm(
    actor: UserContext,
    code: string,
    words: ConfirmWords,
  ): Promise<{ enabledAt: string; tokenVersion: number }> {
    this.authorize(actor);
    this.parseCode(code);
    this.parseWords(words);
    const keyring = this.keyring();

    const row = await this.repo.findActive(actor.userId);
    if (row?.enabledAt) throw alreadyEnabled();
    if (!row || !(await this.hasFreshPhrase(row))) throw setupExpired();
    if (actor.actorKind === 'OWNER' && !(await this.recoveryContact.read(actor.userId))) {
      throw new ConflictError('Não há telefone de recuperação cadastrado.', 'PHONE_NOT_SET');
    }

    await this.countAttempt(row.id);
    const pendingHash = this.checkWords(row, words, keyring);
    const counter = this.matchCode(row, code, keyring);
    const now = new Date();

    const tokenVersion = await this.repo.runTransaction(async (tx) => {
      if (!(await this.repo.enable(row.id, { pendingHash, counter, now }, tx))) throw setupExpired();
      await this.repo.resetAttempts(row.id, tx);
      const version = await this.users.incrementTokenVersion(actor.userId, tx);
      await this.record(tx, actor, SECOND_FACTOR_ENABLED);
      return version;
    });
    return { enabledAt: now.toISOString(), tokenVersion };
  }

  /** Desliga: segredo e resumo apagados, outras sessões caem. O telefone de recuperação fica (escolha 18). */
  public async disable(actor: UserContext, currentPassword: string): Promise<{ tokenVersion: number }> {
    this.authorize(actor);
    await this.checkPassword(actor, currentPassword);
    const row = await this.enabledRow(actor);

    const tokenVersion = await this.repo.runTransaction(async (tx) => {
      if (!(await this.repo.softDeleteEnabled(row.id, new Date(), tx))) throw notEnabled();
      const version = await this.users.incrementTokenVersion(actor.userId, tx);
      await this.repo.revokeTrustedDevices(actor.userId, new Date(), tx);
      await this.record(tx, actor, SECOND_FACTOR_DISABLED);
      await this.closeOpenReset(tx, actor, actor.userId, 'DISABLED');
      return version;
    });
    return { tokenVersion };
  }

  /** Frase nova pendente; a antiga segue valendo até `confirmPhraseChange`. */
  public async startPhraseChange(actor: UserContext, currentPassword: string, code: string): Promise<PhraseOnce> {
    this.authorize(actor);
    this.parseCode(code);
    const keyring = this.keyring();
    const row = await this.enabledRow(actor);

    await this.countAttempt(row.id);
    await this.checkPassword(actor, currentPassword);
    const counter = this.matchCode(row, code, keyring);
    const words = generatePhrase();
    const positions = drawPositions();

    await this.repo.runTransaction(async (tx) => {
      await this.consume(row.id, counter, tx);
      if (!(await this.repo.setPendingRecovery(row.id, this.pending(row.id, words, positions, keyring), tx))) {
        throw notEnabled();
      }
    });
    return { recoveryPhrase: words, confirmPositions: positions };
  }

  public async confirmPhraseChange(actor: UserContext, words: ConfirmWords): Promise<void> {
    this.authorize(actor);
    this.parseWords(words);
    const keyring = this.keyring();
    const row = await this.enabledRow(actor);
    if (!(await this.hasFreshPhrase(row))) throw phraseExpired();

    await this.countAttempt(row.id);
    const pendingHash = this.checkWords(row, words, keyring);

    await this.repo.runTransaction(async (tx) => {
      if (!(await this.repo.promotePendingRecovery(row.id, pendingHash, new Date(), tx))) throw phraseExpired();
      await this.repo.resetAttempts(row.id, tx);
      await this.record(tx, actor, SECOND_FACTOR_PHRASE_CHANGED);
    });
  }

  /** `proof` é o código quando o fator está ligado e a senha atual quando não está (item 11a). */
  public async changePhone(actor: UserContext, phone: string, proof: string): Promise<void> {
    this.authorize(actor);
    const row = await this.repo.findActive(actor.userId);

    if (!row?.enabledAt) {
      await this.checkPassword(actor, proof);
      await this.recoveryContact.change(actor.userId, phone);
      return;
    }

    this.parseCode(proof);
    const keyring = this.keyring();
    await this.countAttempt(row.id);
    const counter = this.matchCode(row, proof, keyring);
    try {
      await this.repo.runTransaction(async (tx) => {
        await this.consume(row.id, counter, tx);
        await this.recoveryContact.change(actor.userId, phone, tx);
      });
    } catch (error) {
      // O código estava certo e não foi gasto (rollback); a recusa é do número, então a contagem zera.
      if (error instanceof AppError && error.errorCode.startsWith('PHONE_')) await this.repo.resetAttempts(row.id);
      throw error;
    }
  }

  /** Nunca devolve segredo nem frase. */
  public async status(actor: UserContext): Promise<SecondFactorStatus> {
    this.authorize(actor);
    const row = await this.repo.findActive(actor.userId);
    const enabled = Boolean(row?.enabledAt);
    const pending = row ? await this.hasFreshPhrase(row) : false;
    const contact = actor.actorKind === 'OWNER' ? await this.recoveryContact.read(actor.userId) : null;
    const reset = await this.repo.findOpenReset(actor.userId);
    const open = reset && reset.expiresAt > new Date() ? reset : null;
    return {
      enabled,
      enabledAt: row?.enabledAt?.toISOString() ?? null,
      recoveryPhraseCreatedAt: row?.recoveryCreatedAt?.toISOString() ?? null,
      setupPending: !enabled && pending,
      phoneLast4: contact ? contact.phone.slice(-4) : null,
      resetRequest: open && { requestedAt: open.createdAt.toISOString(), availableAt: open.availableAt.toISOString() },
    };
  }

  /**
   * Conta uma conferência de código ou de frase ANTES de conferir (item 9). Duas escritas condicionais atômicas: uma
   * rajada em paralelo nunca confere mais que `MAX_ATTEMPTS`. Refazer o `start` não zera: a linha é a mesma.
   */
  public async countAttempt(factorId: string): Promise<void> {
    const now = new Date();
    const cutoff = new Date(now.getTime() - ATTEMPT_WINDOW_MS);
    if (await this.repo.restartAttemptWindow(factorId, now, cutoff)) return;
    if (await this.repo.addAttempt(factorId, MAX_ATTEMPTS)) return;
    const since = await this.repo.findFailedSince(factorId);
    // Sem janela viva não é bloqueio: a linha saiu por baixo (frase usada ou fator desligado em outro pedido).
    if (!since) throw invalidCode();
    const left = since.getTime() + ATTEMPT_WINDOW_MS - now.getTime();
    throw new SecondFactorLockedError(Math.max(1, Math.ceil(left / 1000)));
  }

  /**
   * O desafio só vale enquanto a conta é a mesma do passo da senha: existe, com a mesma versão do token (senha, papel,
   * logout e liberação sobem a versão), não é funcionário desligado e ainda tem o fator ligado.
   */
  private async challenged(
    challenge: SecondFactorChallenge | null,
  ): Promise<{ login: SecondFactorLogin; row: IUserSecondFactor; tenantUserId: string }> {
    if (!challenge) throw challengeExpired();
    const state = await this.users.getAuthState(challenge.userId);
    const revoked = state?.membership && state.membership.status !== 'ACTIVE';
    if (!state || state.tokenVersion !== challenge.tokenVersion || revoked) throw challengeExpired();
    const row = await this.repo.findActive(challenge.userId);
    const user = await this.users.getUserById(challenge.userId);
    if (!row?.enabledAt || !user) throw challengeExpired();
    return {
      login: {
        user: { ...user, name: user.name ?? '', role: user.role as Role },
        tokenVersion: challenge.tokenVersion,
        rememberMe: challenge.rememberMe,
      },
      row,
      tenantUserId: state.membership?.tenantUserId ?? challenge.userId,
    };
  }

  /** No passo do login não há sessão (escolha 14): código ou frase errados são 401 e o bloqueio é 429 (item 24). */
  private async atLogin<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (error instanceof SecondFactorLockedError) throw new SecondFactorLockedError(error.retryAfterSeconds, 429);
      if (error instanceof AppError && error.errorCode === 'SECOND_FACTOR_INVALID') {
        throw new AppError(error.message, 401, error.errorCode);
      }
      throw error;
    }
  }

  private authorize(actor: UserContext): void {
    if (!this.policy.canManageOwnSecondFactor(actor, actor?.userId)) {
      throw new ForbiddenError('You are not authorized to manage this second factor');
    }
  }

  private keyring(): Keyring {
    return loadKeyring(process.env, AUTH_TOTP_KEYRING);
  }

  /** 400, não 401: a sessão é válida (escolha 14). O limite de senha errada é da rota (escolha 15 b). */
  private async checkPassword(actor: UserContext, password: string): Promise<void> {
    const hash = await this.users.getPasswordHash(actor.userId);
    if (!hash || !password || !(await bcrypt.compare(password, hash))) {
      throw fail('CURRENT_PASSWORD_INVALID', 'A senha atual está incorreta.');
    }
  }

  private parseCode(code: string): void {
    if (!TotpCodeSchema.safeParse(code).success) throw invalidCode();
  }

  private parseWords(words: ConfirmWords): void {
    if (!ConfirmWordsSchema.safeParse(words).success) {
      throw new ValidationError('Informe as 3 palavras pedidas.', null);
    }
  }

  private async enabledRow(actor: UserContext): Promise<IUserSecondFactor> {
    const row = await this.repo.findActive(actor.userId);
    if (!row?.enabledAt) throw notEnabled();
    return row;
  }

  private refusal(request: IResetRequest | null, now: Date): ResetRefusal {
    if (!request) return { kind: 'not-found' };
    if (request.status !== 'PENDING' && request.status !== 'EXPIRED') return { kind: 'closed', status: request.status };
    if (request.status === 'EXPIRED' || request.expiresAt <= now) return { kind: 'expired' };
    return { kind: 'too-early', availableAt: request.availableAt };
  }

  private async resetNotices(userId: string, now: Date, tx?: Tx): Promise<ResetNotices> {
    const contact = await this.recoveryContact.read(userId, tx);
    return { phone: contact?.phone ?? null, previous: await this.recoveryContact.previousPhones(userId, now, tx) };
  }

  /** A frase pendente vale 900 s; vencida, a cifra é apagada assim que alguém passa por aqui. */
  private async hasFreshPhrase(row: IUserSecondFactor): Promise<boolean> {
    if (!row.pendingRecoveryAt || !row.pendingRecoveryHash) return false;
    if (Date.now() - row.pendingRecoveryAt.getTime() <= PENDING_TTL_MS) return true;
    await this.repo.clearPendingRecovery(row.id, row.pendingRecoveryHash);
    return false;
  }

  private pending(factorId: string, words: string[], positions: number[], keyring: Keyring): PendingRecovery {
    const sealed = seal(words.join(' '), phraseAad(factorId), keyring);
    return {
      pendingRecovery: new Uint8Array(sealed.blob),
      pendingRecoveryKeyVersion: sealed.keyVersion,
      pendingRecoveryHash: hashPhrase(words),
      pendingPositions: positions.join(','),
      pendingRecoveryAt: new Date(),
    };
  }

  /** Confere as 3 posições pedidas; devolve o resumo da frase conferida. */
  private checkWords(row: IUserSecondFactor, words: ConfirmWords, keyring: Keyring): string {
    const phrase = open(row.pendingRecovery!, phraseAad(row.id), row.pendingRecoveryKeyVersion!, keyring).split(' ');
    const asked = row.pendingPositions!.split(',').map(Number);
    const given = new Map(words.map((w) => [w.position, w.word.normalize('NFKD').replace(/\p{M}/gu, '').trim().toLowerCase()]));
    if (given.size !== asked.length || !asked.every((p) => given.get(p) === phrase[p - 1])) {
      throw fail('RECOVERY_PHRASE_MISMATCH', 'As palavras não conferem com a frase.');
    }
    return row.pendingRecoveryHash!;
  }

  /** Só confere; quem grava o contador aceito é `consumeCounter`, dentro da transação do efeito. */
  private matchCode(row: IUserSecondFactor, code: string, keyring: Keyring): number {
    const counter = matchCounter(open(row.secret, row.id, row.keyVersion, keyring), code, new Date());
    if (counter === null || (row.lastCounter !== null && counter <= row.lastCounter)) throw invalidCode();
    return counter;
  }

  private async consume(factorId: string, counter: number, tx: Tx): Promise<void> {
    if (!(await this.repo.consumeCounter(factorId, counter, tx))) throw invalidCode();
    await this.repo.resetAttempts(factorId, tx);
  }

  /** Trilha só com o id da conta afetada (e a via, se outro agiu sobre ela), no escopo do dono dos dados (escolha 12). */
  private record(
    tx: Tx,
    actor: Pick<UserContext, 'userId' | 'tenantUserId'>,
    eventType: string,
    target: { userId: string } & Record<string, unknown> = { userId: actor.userId },
    actorType: 'USER' | 'SYSTEM' = 'USER',
  ): Promise<void> {
    const scope: AccountingScope = {
      ...resolveAccountingScopeInternal({ userId: actor.tenantUserId }, ACCOUNT_SECURITY_UNIT_ID),
      actorUserId: actor.userId,
    };
    return this.audit.append(tx, scope, {
      actorUserId: actorType === 'SYSTEM' ? null : actor.userId,
      actorType,
      eventType,
      targetType: 'user',
      targetId: target.userId,
      payload: { ...target },
    });
  }
}
