import bcrypt from 'bcryptjs';
import { z } from 'zod';
import type { Prisma } from 'generated/prisma';
import type { UserContext } from '../../../types/UserContext';
import type { AccountingScope } from '../../accounting/public/accountingScope.types';
import { AppError, ConflictError, NotFoundError, ValidationError } from '../../../lib/errors';
import logger from '../../../lib/logger';
import type { RecoveryState } from '../dtos/SecondFactorDto';
import {
  ACCOUNT_SECURITY_UNIT_ID,
  MAX_PHONE_CHANGES_PER_DAY,
  MAX_PREVIOUS_PHONES,
  PHONE_CHANGE_DAY_MS,
  PREVIOUS_PHONE_WINDOW_MS,
  RECOVERY_PHONE_CHANGED,
  RECOVERY_PHONE_SET,
  RecoveryPhoneSchema,
  type IRecoveryContact,
} from '../models/RecoveryContact.model';
import type { IRecoveryContactRepository } from '../repositories/IRecoveryContactRepository';
import type { IUserRepository } from '../repositories/IUserRepository';

type Tx = Prisma.TransactionClient;

/** O que o serviço usa da trilha encadeada; a Factory injeta o `AuditService`. */
export interface IRecoveryAuditPort {
  append(
    tx: Tx,
    scope: AccountingScope,
    input: { actorUserId: string; eventType: string; targetType: string; targetId: string; payload: Record<string, unknown> },
  ): Promise<void>;
}

/** O que o serviço usa da porta de e-mail; quem atende é a `EmailDeliveryService`. */
export interface IRecoveryMailPort {
  enqueue(
    scope: { ownerUserId: string; requestedBy: string },
    request: {
      sender: 'PLATFORM';
      purpose: 'RECOVERY_PHONE_NOTICE';
      idempotencyKey: string;
      to: string[];
      templateKey: string;
      locale: 'pt' | 'en';
      vars: Record<string, string>;
      attachmentJobIds: string[];
    },
    tx: Tx,
  ): Promise<unknown>;
}

/**
 * Telefone de recuperação da conta (BRIEF BE-INCR-SEGUNDO-FATOR-LOGIN, item 3b). Age só sobre a própria conta: quem
 * confere senha ou código é o chamador, antes, na mesma transação — por isso `set` e `change` aceitam a `tx` dele e, com
 * ela, não abrem outra. Nenhuma mensagem de erro leva o número.
 *
 * Todo número gravado ou trocado enfileira o aviso ao titular na mesma transação (BE-INCR-RECUPERAR-SENHA, item 35), por
 * qualquer caminho de escrita: falhou um dos dois, nada fica.
 */
export class RecoveryContactService {
  constructor(
    private readonly repo: IRecoveryContactRepository,
    private readonly audit: IRecoveryAuditPort,
    private readonly mail: IRecoveryMailPort,
    private readonly users: Pick<IUserRepository, 'findAccountSecurity' | 'getPasswordHash'>,
  ) {}

  /** Estado da própria conta (item 33). Do número saem só os 4 últimos dígitos; o funcionário não informa telefone. */
  public async state(actor: UserContext): Promise<RecoveryState> {
    const nothing = { phoneRequired: false, phoneLast4: null, passwordRelease: null };
    if (actor.actorKind === 'MEMBER') return nothing;
    const contact = await this.repo.findByUserId(actor.userId);
    return contact ? { ...nothing, phoneLast4: contact.phone.slice(-4) } : { ...nothing, phoneRequired: true };
  }

  /**
   * Primeiro número de quem já tem conta (item 34): pede a senha atual. 400, não 401, porque a sessão vale; o limite de
   * senha errada é da rota.
   */
  public async registerFirst(actor: UserContext, phone: string, currentPassword: string): Promise<void> {
    const hash = await this.users.getPasswordHash(actor.userId);
    if (!hash || !(await bcrypt.compare(currentPassword, hash))) {
      throw new AppError('A senha atual está incorreta.', 400, 'CURRENT_PASSWORD_INVALID');
    }
    await this.set(actor.userId, phone);
  }

  /** Grava o primeiro número. */
  public async set(userId: string, phone: string, tx?: Tx): Promise<void> {
    const digits = this.parse(phone);
    await this.within(tx, async (t) => {
      const exists = await this.repo.touch(userId, t);
      await this.assertOwner(userId, t);
      if (exists) throw new ConflictError('Telefone de recuperação já cadastrado', 'PHONE_ALREADY_SET');
      await this.repo.create(userId, digits, t);
      await this.notify(t, userId, digits);
      await this.record(t, userId, RECOVERY_PHONE_SET);
    });
  }

  /** Troca o número, guardando o anterior no histórico. */
  public async change(userId: string, phone: string, tx?: Tx): Promise<void> {
    const digits = this.parse(phone);
    await this.within(tx, async (t) => {
      const exists = await this.repo.touch(userId, t);
      await this.assertOwner(userId, t);
      const contact = exists ? await this.repo.findByUserId(userId, t) : null;
      if (!contact) throw new ConflictError('Não há telefone de recuperação para trocar', 'PHONE_NOT_SET');
      if (contact.phone === digits) throw new ConflictError('O telefone é o mesmo', 'PHONE_UNCHANGED');

      const now = new Date();
      // Depois do `touch`: duas trocas ao mesmo tempo não contam o mesmo estado.
      const since = new Date(now.getTime() - PHONE_CHANGE_DAY_MS);
      if ((await this.repo.countReplacedSince(userId, since, t)) >= MAX_PHONE_CHANGES_PER_DAY) {
        throw new AppError('Limite de trocas de telefone em 24 h atingido', 429, 'PHONE_CHANGE_LIMIT_DAY');
      }
      // Voltar a um número da lista é sempre aceito: ele sai dela e o atual entra no lugar.
      const previous = await this.listPrevious(userId, contact.phone, now, t);
      if (!previous.includes(digits) && previous.length >= MAX_PREVIOUS_PHONES) {
        throw new ConflictError('Limite de trocas de telefone atingido', 'PHONE_CHANGE_LIMIT');
      }

      await this.repo.addHistory(userId, contact.phone, now, t);
      await this.repo.updatePhone(userId, digits, t);
      await this.notify(t, userId, digits);
      await this.record(t, userId, RECOVERY_PHONE_CHANGED);
    });
  }

  /** Número inteiro: quem responde ao cliente mostra só os 4 últimos dígitos. */
  public read(userId: string, tx?: Tx): Promise<IRecoveryContact | null> {
    return this.repo.findByUserId(userId, tx);
  }

  /** Números que deixaram de valer nos últimos 30 dias, diferentes do atual e sem repetição. */
  public async previousPhones(userId: string, now: Date, tx?: Tx): Promise<string[]> {
    const contact = await this.repo.findByUserId(userId, tx);
    return contact ? this.listPrevious(userId, contact.phone, now, tx) : [];
  }

  /** Purga diária: apaga as linhas de histórico com mais de 30 dias. */
  public clearStalePreviousPhones(now: Date): Promise<number> {
    return this.repo.deleteReplacedBefore(new Date(now.getTime() - PREVIOUS_PHONE_WINDOW_MS));
  }

  /** Aviso ao titular, só com o final do número. Endereço que a porta recusaria não impede o registro. */
  private async notify(tx: Tx, userId: string, digits: string): Promise<void> {
    const account = await this.users.findAccountSecurity(userId, tx);
    if (!account || !z.string().email().safeParse(account.email).success) {
      logger.warn('[recovery-phone] conta sem e-mail válido: aviso não enfileirado', { userId });
      return;
    }
    await this.mail.enqueue(
      { ownerUserId: userId, requestedBy: userId },
      {
        sender: 'PLATFORM',
        purpose: 'RECOVERY_PHONE_NOTICE',
        idempotencyKey: `phone:${userId}:${new Date().toISOString()}`,
        to: [account.email],
        templateKey: 'recovery-phone-notice',
        locale: account.locale === 'pt' ? 'pt' : 'en',
        vars: { phoneLast4: digits.slice(-4) },
        attachmentJobIds: [],
      },
      tx,
    );
  }

  /** Trilha só com o id da conta (nunca o número). Só a conta dona chega aqui, então ela é o dono do escopo. */
  private record(tx: Tx, userId: string, eventType: string): Promise<void> {
    const scope: AccountingScope = {
      ownerUserId: userId,
      actorUserId: userId,
      unitId: ACCOUNT_SECURITY_UNIT_ID,
      ledgerCode: 'DEFAULT',
      baseCurrencyCode: 'BRL',
      timeZone: 'America/Sao_Paulo',
    };
    return this.audit.append(tx, scope, {
      actorUserId: userId,
      eventType,
      targetType: 'user',
      targetId: userId,
      payload: { userId },
    });
  }

  private async listPrevious(userId: string, current: string, now: Date, tx?: Tx): Promise<string[]> {
    const since = new Date(now.getTime() - PREVIOUS_PHONE_WINDOW_MS);
    return (await this.repo.findReplacedSince(userId, since, tx)).filter((p) => p !== current);
  }

  private within<T>(tx: Tx | undefined, fn: (t: Tx) => Promise<T>): Promise<T> {
    return tx ? fn(tx) : this.repo.runTransaction(fn);
  }

  private parse(phone: string): string {
    const parsed = RecoveryPhoneSchema.safeParse(phone);
    if (!parsed.success) {
      throw new ValidationError('Telefone inválido: informe 10 ou 11 dígitos com DDD', null, 'PHONE_INVALID');
    }
    return parsed.data;
  }

  /** O funcionário não informa telefone (escolha 18): quem o libera é o dono ou a Luminaris. */
  private async assertOwner(userId: string, tx: Tx): Promise<void> {
    const kind = await this.repo.findAccountKind(userId, tx);
    if (!kind) throw new NotFoundError('Conta não encontrada');
    if (kind === 'member') {
      throw new ValidationError('Conta de funcionário não tem telefone de recuperação', null, 'PHONE_NOT_ALLOWED');
    }
  }
}
