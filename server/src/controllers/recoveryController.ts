/**
 * Telefone de recuperação de quem já tem conta (BRIEF BE-INCR-RECUPERAR-SENHA, itens 33 e 34). A conta é sempre a da
 * sessão: nada aqui lê id de corpo, query ou caminho. A troca do número mora em `secondFactorController`.
 */
import { handler } from '@/controllers/secondFactorController';
import { getFactory } from '@/lib/factory';
import { RecoveryPhoneFirstSchema } from '@/features/users/dtos/SecondFactorDto';
import { PasswordReleaseCancelSchema } from '@/features/users/dtos/PasswordResetDto';

const service = () => getFactory().getRecoveryContactService();

const releases = () => getFactory().getPasswordReleaseService();

/** O pedido de liberação da senha é de outro serviço: a resposta é montada aqui (RECUPERAR-SENHA, item 43). */
export const getRecoveryState = handler(async (actor) => ({
  ...(await service().state(actor)),
  passwordRelease: await releases().openFor(actor.userId),
}));

export const setFirstRecoveryPhone = handler(async (actor, req) => {
  const { phone, currentPassword } = RecoveryPhoneFirstSchema.parse(req.body);
  await service().registerFirst(actor, phone, currentPassword);
});

export const cancelPasswordRelease = handler(async (actor, req) => {
  const { currentPassword } = PasswordReleaseCancelSchema.parse(req.body);
  await releases().cancelByOwner(actor, currentPassword);
});
