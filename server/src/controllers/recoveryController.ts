/**
 * Telefone de recuperação de quem já tem conta (BRIEF BE-INCR-RECUPERAR-SENHA, item 33). A conta é sempre a da
 * sessão: nada aqui lê id de corpo, query ou caminho. A troca do número mora em `secondFactorController`.
 */
import { handler } from '@/controllers/secondFactorController';
import { getFactory } from '@/lib/factory';

const service = () => getFactory().getRecoveryContactService();

export const getRecoveryState = handler((actor) => service().state(actor));
