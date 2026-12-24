/**
 * BE-INCR-RECUPERAR-SENHA itens 17 e 24: link de troca de senha, marca da conta, trilha e purga. SQLite real.
 */
import { randomBytes } from 'crypto';
import type { Prisma } from 'generated/prisma';
import prisma from '@/lib/prisma';
import { pushTestSchema, resetDb, disconnectDb } from '@test/helpers';
import { accountMark, digest } from '@/lib/authDigest';
import { PAYLOAD_ALLOWLIST } from '@/features/accounting/domain/audit/auditCanonical';
import { purgeOldDeletedRecords } from '@/jobs/PurgeDeletedRecords';
import { PasswordResetTokenRepository } from '../repositories/PasswordResetTokenRepository';

const repo = () => new PasswordResetTokenRepository();
const NOW = new Date('2026-12-23T10:00:00.000Z');
const LATER = new Date('2026-12-23T11:00:00.000Z');
const newSecret = () => randomBytes(32).toString('base64url');

const newUser = (suffix = '1') =>
  prisma.user.create({ data: { username: `u${suffix}`, email: `u${suffix}@example.com`, password: 'hash-atual' } });

async function issue(userId: string, secret = newSecret(), expiresAt = LATER) {
  await repo().create({ userId, secret, origin: 'EMAIL', accountMark: 'marca', expiresAt });
  return secret;
}

/**
 * Faz toda leitura do link esperar as `n` chamadas terem lido. Quem decide o uso por uma leitura anterior passa a ter
 * `n` vencedores, sempre; quem decide na própria escrita não é afetado. Sem isto a corrida só aparece por sorte.
 */
function readsTogether(n: number): Prisma.TransactionClient {
  let reads = 0;
  let release = () => {};
  const all = new Promise<void>((resolve) => (release = resolve));
  const delegate = new Proxy(prisma.passwordResetToken, {
    get(target, prop) {
      const method = Reflect.get(target, prop);
      if (!String(prop).startsWith('find')) return method;
      return async (args: unknown) => {
        const row = await method.call(target, args);
        if (++reads >= n) release();
        await all;
        return row;
      };
    },
  });
  return { passwordResetToken: delegate } as unknown as Prisma.TransactionClient;
}

beforeAll(() => pushTestSchema());
beforeEach(() => resetDb());
afterAll(() => disconnectDb());

describe('o segredo do link', () => {
  it('não está em tabela nenhuma, nem na mensagem do erro de gravação', async () => {
    const user = await newUser();
    const secret = await issue(user.id);

    const tables = await prisma.$queryRaw<{ name: string }[]>`SELECT name FROM sqlite_master WHERE type = 'table'`;
    let rowsSeen = 0;
    for (const { name } of tables) {
      const rows = await prisma.$queryRawUnsafe<unknown[]>(`SELECT * FROM "${name}"`);
      rowsSeen += rows.length;
      expect(JSON.stringify(rows, (_k, v) => (typeof v === 'bigint' ? String(v) : v))).not.toContain(secret);
    }
    expect(rowsSeen).toBeGreaterThan(1);

    const error = await issue(user.id, secret).then(
      () => null,
      (e: Error) => e,
    );
    expect(error).toBeInstanceOf(Error);
    expect(error!.message).not.toContain(secret);
  });

  it('o resumo gravado é SHA-256 em hexadecimal, com chave: não é o SHA-256 puro do segredo', async () => {
    const user = await newUser();
    const secret = await issue(user.id);
    const { tokenHash } = await prisma.passwordResetToken.findFirstOrThrow();

    expect(tokenHash).toMatch(/^[0-9a-f]{64}$/);
    const { createHash } = await import('crypto');
    expect(tokenHash).not.toBe(createHash('sha256').update(secret).digest('hex'));
  });
});

describe('uso do link', () => {
  it('dois usos ao mesmo tempo: um só consegue', async () => {
    const user = await newUser();
    const secret = await issue(user.id);

    const tx = readsTogether(10);
    const results = await Promise.all(Array.from({ length: 10 }, () => repo().consume(secret, NOW, tx)));

    const won = results.filter((r) => r !== null);
    expect(won).toHaveLength(1);
    expect(won[0]).toMatchObject({ userId: user.id, origin: 'EMAIL', accountMark: 'marca', usedAt: NOW });
  });

  it('vencido, usado, anulado e inexistente são iguais para quem chama', async () => {
    const user = await newUser();
    const expired = await issue(user.id, newSecret(), NOW); // vence exatamente agora
    const used = await issue(user.id);
    await repo().consume(used, NOW);
    const superseded = await issue((await newUser('2')).id);
    await repo().supersedeOpen((await prisma.user.findUniqueOrThrow({ where: { username: 'u2' } })).id, NOW);

    for (const secret of [expired, used, superseded, newSecret()]) {
      await expect(repo().consume(secret, NOW)).resolves.toBeNull();
    }
  });

  it('anular alcança só os links abertos da própria conta', async () => {
    const [a, b] = [await newUser('1'), await newUser('2')];
    const usedA = await issue(a.id);
    await repo().consume(usedA, NOW);
    await issue(a.id);
    const openB = await issue(b.id);

    await expect(repo().supersedeOpen(a.id, NOW)).resolves.toBe(1);

    await expect(repo().consume(openB, NOW)).resolves.not.toBeNull();
  });

  it('respeita a transação de quem chama: desfeita, o link continua aberto', async () => {
    const user = await newUser();
    const secret = await issue(user.id);

    await expect(
      prisma.$transaction(async (tx) => {
        expect(await repo().consume(secret, NOW, tx)).not.toBeNull();
        throw new Error('desfaz');
      }),
    ).rejects.toThrow('desfaz');

    await expect(repo().consume(secret, NOW)).resolves.not.toBeNull();
  });

  it('apagar a conta apaga os links dela', async () => {
    const user = await newUser();
    await issue(user.id);

    await prisma.user.delete({ where: { id: user.id } });

    await expect(prisma.passwordResetToken.count()).resolves.toBe(0);
  });
});

describe('marca da conta', () => {
  const markOf = async (id: string) => {
    const { password, email } = await prisma.user.findUniqueOrThrow({ where: { id } });
    return accountMark(password, email);
  };

  it('não muda com nome, papel, idioma ou tokenVersion; muda com a senha e com o e-mail', async () => {
    const { id } = await newUser();
    const before = await markOf(id);

    await prisma.user.update({ where: { id }, data: { name: 'Outro', role: 'ADMIN', locale: 'pt', tokenVersion: 7 } });
    expect(await markOf(id)).toBe(before);

    await prisma.user.update({ where: { id }, data: { password: 'hash-novo' } });
    const afterPassword = await markOf(id);
    expect(afterPassword).not.toBe(before);

    await prisma.user.update({ where: { id }, data: { email: 'novo@example.com' } });
    expect(await markOf(id)).not.toBe(afterPassword);
  });

  it('não confunde onde a senha acaba e o e-mail começa; cada rótulo dá um resumo diferente', () => {
    expect(accountMark('ab', 'c@x.com')).not.toBe(accountMark('a', 'bc@x.com'));
    expect(digest('pwd:ip', '1.2.3.4')).not.toBe(digest('pwd:id', '1.2.3.4'));
  });
});

describe('trilha e purga', () => {
  it('os dois eventos só deixam passar userId e origin', () => {
    expect(PAYLOAD_ALLOWLIST['password.reset_requested']).toEqual(['userId', 'origin']);
    expect(PAYLOAD_ALLOWLIST['password.reset_completed']).toEqual(['userId', 'origin']);
  });

  it('a purga apaga o link vencido há mais de 24 h e deixa o mais novo', async () => {
    const user = await newUser();
    const hours = (n: number) => new Date(Date.now() - n * 3_600_000);
    await issue(user.id, newSecret(), hours(25));
    await issue(user.id, newSecret(), hours(23));

    await purgeOldDeletedRecords({ alert: () => {} });

    await expect(prisma.passwordResetToken.count()).resolves.toBe(1);
    await expect(prisma.passwordResetToken.findFirstOrThrow({ where: { expiresAt: { lt: hours(24) } } })).rejects.toThrow();
  });
});
