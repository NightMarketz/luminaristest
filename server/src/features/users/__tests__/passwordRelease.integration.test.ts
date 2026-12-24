/**
 * BE-INCR-RECUPERAR-SENHA PR-6 (itens 37 e 41 a 43; critérios 29, 35 e 36): o pedido de liberação da senha. Quem abre é o
 * comando do PR-7b; aqui o pedido nasce pelo repositório. App real sobre o banco de teste.
 */
import { readFileSync } from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { pushTestSchema, resetDb, disconnectDb, seedUser } from '@test/helpers';
import prisma from '@/lib/prisma';
import { accountMark } from '@/lib/authDigest';
import { PasswordReleaseRepository } from '../repositories/PasswordReleaseRepository';

const PASSWORD = 'SenhaAntiga1';
const HOUR = 3_600_000;
const releases = new PasswordReleaseRepository();

let seq = 0;
beforeAll(() => pushTestSchema(), 120000);
beforeEach(() => resetDb());
afterAll(() => disconnectDb());

async function account() {
  return seedUser({ username: `libera-${(seq += 1)}`, password: await bcrypt.hash(PASSWORD, 4) });
}

/** O pedido que o comando `abrir` vai gravar. `ageH` é há quantas horas ele foi aberto. */
async function openRelease(user: { id: string; password: string; email: string }, ageH = 0) {
  const createdAt = new Date(Date.now() - ageH * HOUR);
  const availableAt = new Date(createdAt.getTime() + 24 * HOUR);
  return prisma.$transaction((tx) =>
    releases.create(
      {
        userId: user.id,
        requestedBy: 'Operadora Um',
        verifiedBy: 'Conferente Dois',
        documentType: 'CNH',
        checks: 'video,documento_com_foto,cnpj_confere,aviso_email,aviso_telefone',
        accountMark: accountMark(user.password, user.email),
        createdAt,
        availableAt,
        expiresAt: new Date(availableAt.getTime() + 168 * HOUR),
      },
      tx,
    ),
  );
}

describe('37: a tabela do pedido', () => {
  it('não tem onde guardar número de documento, CNPJ, telefone, e-mail nem imagem', () => {
    const schema = readFileSync(path.resolve(__dirname, '../../../../prisma/schema.prisma'), 'utf8').replace(/\r\n/g, '\n');
    const model = /^model PasswordReleaseRequest \{\n([\s\S]*?)^\}/m.exec(schema)![1];
    const columns = model
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('//') && !l.startsWith('@@'))
      .map((l) => l.split(/\s+/)[0]);
    expect(columns.sort()).toEqual(
      [
        'accountMark', 'availableAt', 'checks', 'closeReason', 'closedAt', 'closedBy', 'createdAt', 'documentType',
        'expiresAt', 'id', 'linksIssued', 'requestedBy', 'slot', 'status', 'user', 'userId', 'verifiedBy',
      ],
    );
  });

  it('um pedido aberto por conta; apagar a conta leva o pedido', async () => {
    const ana = await account();
    const first = await openRelease(ana);

    expect([first.status, first.slot, first.linksIssued]).toEqual(['PENDING', 'open', 0]);
    await expect(openRelease(ana)).rejects.toMatchObject({ code: 'P2002' });

    await prisma.user.delete({ where: { id: ana.id } });
    expect(await prisma.passwordReleaseRequest.count()).toBe(0);
  });
});
