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
    getTenantMembershipLinks: jest.fn().mockResolvedValue({ asMember: false, asTenant: false }),
    updateUser: jest.fn().mockImplementation(async (id: string) => ({
      id, name: 'n', username: 'alvo', email: 'alvo@test.co', role, locale: 'pt', currency: 'BRL', createdAt: new Date(), updatedAt: new Date(), tokenVersion: 7,
    })),
    runTransaction: jest.fn().mockImplementation(async (work: (tx: unknown) => unknown) => work({})),
  } as unknown as jest.Mocked<IUserRepository>;
  const devices = { revokeTrustedDevices: jest.fn() };
  const service = new UserService(repo, new UserPolicy(), {} as IChunkVectorRepository, undefined, devices);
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

describe('versão do token nas escritas e no login', () => {
  it('updateUserForSession devolve a versão que a própria escrita produziu; updateUser e as preferências não a expõem', async () => {
    const { repo, service, admin } = setup();
    const r = await service.updateUserForSession(ALVO, { password: 'Aa1-nova-senha' }, admin);
    expect(r.tokenVersion).toBe(7);
    expect(r.user).not.toHaveProperty('tokenVersion');
    expect(await service.updateUser(ALVO, { name: 'Outro' }, admin)).not.toHaveProperty('tokenVersion');
    expect(await service.updatePreferences(ALVO, { currency: 'USD' })).not.toHaveProperty('tokenVersion');
    expect(repo.updateUser).toHaveBeenCalledTimes(3);
  });

  it('authenticateForSession traz a versão da mesma leitura que conferiu a senha, e nem o perfil devolvido a expõe', async () => {
    const { repo, service } = setup();
    // hash de uma senha gerada aqui, sem valor fixo no repositório
    const bcrypt = await import('bcryptjs');
    const senha = `Aa1${Math.random().toString(36).slice(2, 10)}`;
    (repo.getUserByUsername as jest.Mock).mockResolvedValue({
      id: ALVO, name: 'n', username: 'alvo', email: 'alvo@test.co', password: await bcrypt.hash(senha, 4), role: Role.USER,
      locale: 'pt', currency: 'BRL', createdAt: new Date(), updatedAt: new Date(), tokenVersion: 5,
    });
    const r = await service.authenticateForSession('alvo', senha);
    expect(r.tokenVersion).toBe(5);
    expect(r.user).not.toHaveProperty('tokenVersion');
    expect(r.user).not.toHaveProperty('password');
    expect(await service.authenticate('alvo', senha)).not.toHaveProperty('tokenVersion');
    expect(repo.getUserByUsername).toHaveBeenCalledTimes(2); // sem consulta extra da versão
  });
});
