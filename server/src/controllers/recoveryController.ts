/**
 * Telefone de recuperação de quem já tem conta (BRIEF BE-INCR-RECUPERAR-SENHA, itens 33 e 34). A conta é sempre a da
 * sessão: nada aqui lê id de corpo, query ou caminho. A troca do número mora em `secondFactorController`.
 */
import { handler } from '@/controllers/secondFactorController';
import { getFactory } from '@/lib/factory';
import { RecoveryPhoneFirstSchema } from '@/features/users/dtos/SecondFactorDto';

const service = () => getFactory().getRecoveryContactService();

export const getRecoveryState = handler((actor) => service().state(actor));

export const setFirstRecoveryPhone = handler(async (actor, req) => {
  const { phone, currentPassword } = RecoveryPhoneFirstSchema.parse(req.body);
  await service().registerFirst(actor, phone, currentPassword);
});
