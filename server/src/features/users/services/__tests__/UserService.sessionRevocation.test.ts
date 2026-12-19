/**
 * A troca de senha ou de papel sobe a versão do token na MESMA escrita (uma chamada ao repositório), e só quando a senha
 * ou o papel mudam de fato. Com o repositório falso, a prova é o que vai na escrita — o caminho real fica no teste de integração.
 */
import { UserService } from '../UserService';
import { UserPolicy } from '../../policies/UserPolicy';
import { Role } from '../../models/User.model';
import type { IUserRepository } from '../../repositories/IUserRepository';
import type { IChunkVectorRepository } from '@/features/documents/repositories/IChunkVectorRepository';
import type { UserContext } from '@/lib/authUtils';

const ALVO = 'ckalvo000000000000000000';

function setup(role: Role = Role.USER) {
  const repo = {
    getUserById: jest.fn().mockResolvedValue({ id: ALVO, username: 'alvo', email: 'alvo@test.co', role }),
    getUserByUsername: jest.fn(),
    countByRole: jest.fn().mockResolvedValue(2),
    updateUser: jest.fn().mockImplementation(async (id: string) => ({
      id, name: 'n', username: 'alvo', email: 'alvo@test.co', role, locale: 'pt', currency: 'BRL', createdAt: new Date(), updatedAt: new Date(),
    })),
  } as unknown as jest.Mocked<IUserRepository>;
  const service = new UserService(repo, new UserPolicy(), {} as IChunkVectorRepository);
  const admin = { id: 'adm', userId: 'adm', username: 'adm', role: Role.ADMIN, userRole: Role.ADMIN, email: 'a@test.co', userEmail: 'a@test.co', name: 'adm' } as unknown as UserContext;
  return { repo, service, admin };
}

const gravado = (repo: jest.Mocked<IUserRepository>) => (repo.updateUser as jest.Mock).mock.calls.map((c) => c[1]);

describe('UserService.updateUser — sessões abertas', () => {
  it('senha nova: a versão sobe na mesma escrita da senha (uma só chamada ao repositório)', async () => {
    const { repo, service, admin } = setup();
    await service.updateUser(ALVO, { password: 'Aa1-nova-senha' }, admin);
    expect(repo.updateUser).toHaveBeenCalledTimes(1);
    expect(gravado(repo)[0]).toMatchObject({ tokenVersion: { increment: 1 } });
    expect(gravado(repo)[0].password).toEqual(expect.any(String));
  });

  it('papel que muda: a versão sobe na mesma escrita do papel', async () => {
    const { repo, service, admin } = setup(Role.USER);
    await service.updateUser(ALVO, { role: Role.ADMIN }, admin);
    expect(repo.updateUser).toHaveBeenCalledTimes(1);
    expect(gravado(repo)[0]).toMatchObject({ role: Role.ADMIN, tokenVersion: { increment: 1 } });
  });

  it.each([
    ['mesmo papel', { role: Role.USER }],
    ['só o nome', { name: 'Novo Nome' }],
    ['só o nome de usuário', { username: 'novo-login' }],
  ])('%s: a versão não sobe', async (_n, data) => {
    const { repo, service, admin } = setup(Role.USER);
    await service.updateUser(ALVO, data, admin);
    expect(gravado(repo)[0]).not.toHaveProperty('tokenVersion');
  });

  it('pedido recusado não grava nada (nem a versão)', async () => {
    const { repo, service } = setup();
    const outro = { id: 'x', userId: 'x', username: 'x', role: Role.USER, userRole: Role.USER, email: 'x@test.co', userEmail: 'x@test.co', name: 'x' } as unknown as UserContext;
    await expect(service.updateUser(ALVO, { password: 'Aa1-nova-senha' }, outro)).rejects.toThrow();
    expect(repo.updateUser).not.toHaveBeenCalled();
  });
});
