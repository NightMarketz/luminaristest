/**
 * Telefone de recuperação da conta (BRIEF BE-INCR-SEGUNDO-FATOR-LOGIN, PR-1b; escolha 18).
 *
 * Dado pessoal de finalidade única: avisar o titular de um pedido de liberação. Fica FORA de log, de mensagem de erro,
 * de trilha e de toda resposta que devolve o usuário — por isso mora em tabela própria e não no `User`.
 */
import { z } from 'zod';
import { normalizePhone, PHONE_RE } from '../../../lib/phone';

/** Número trocado há menos que isto ainda é avisado: é a vida máxima de uma sessão (`jwt.ts`). */
export const PREVIOUS_PHONE_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
/** Máximo de números anteriores diferentes: cabe num aviso feito à mão. */
export const MAX_PREVIOUS_PHONES = 5;
/**
 * Trocas por conta em 24 h móveis (BE-INCR-RECUPERAR-SENHA, item 35): cada troca enfileira um e-mail e o teto é da
 * instância. Voltar a um número da lista também é troca; o primeiro registro não é.
 */
export const MAX_PHONE_CHANGES_PER_DAY = 3;
export const PHONE_CHANGE_DAY_MS = 24 * 60 * 60 * 1000;

/** Unidade fixa da trilha de segurança da conta (escolha 12). */
export const ACCOUNT_SECURITY_UNIT_ID = 'conta-seguranca';
export const RECOVERY_PHONE_SET = 'recovery_phone.set';
export const RECOVERY_PHONE_CHANGED = 'recovery_phone.changed';

/** Entrada aceita com máscara; sai só com dígitos. */
export const RecoveryPhoneSchema = z
  .string()
  .max(32)
  .transform((v) => normalizePhone(v.trim()))
  .refine((v) => PHONE_RE.test(v), 'telefone deve ter 10 ou 11 dígitos com DDD');

export interface IRecoveryContact {
  userId: string;
  phone: string;
  createdAt: Date;
  updatedAt: Date;
}
