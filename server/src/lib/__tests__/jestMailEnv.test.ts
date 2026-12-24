/**
 * O jest nunca fala com o Google (L-20261223-161220-208c): com `PLATFORM_MAIL_*` na máquina ou no `server/.env`, a
 * Factory montaria o transporte real. A preparação dos testes apaga as quatro antes de qualquer módulo carregar.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import dotenv from 'dotenv';
import { platformMailConfig } from '@/config/env';
import { createPlatformMailTransport } from '@/features/email/services/GmailApiTransport';
import { NullMailTransport } from '@/features/email/services/MailTransport';

const NOMES = ['PLATFORM_MAIL_CLIENT_ID', 'PLATFORM_MAIL_CLIENT_SECRET', 'PLATFORM_MAIL_REFRESH_TOKEN', 'PLATFORM_MAIL_FROM'];

it('variáveis da máquina e do .env não chegam à Factory: o transporte é o nulo', () => {
  const antes = { ...process.env };
  const arquivo = path.join(os.tmpdir(), `luminaris-mail-env-${process.pid}`);
  try {
    for (const nome of NOMES) process.env[nome] = 'valor-da-maquina';
    jest.isolateModules(() => require('@test/jest.setupEnv'));
    // Depois da preparação vem o dotenv do `config/env`, que só preenche o que não existe.
    fs.writeFileSync(arquivo, NOMES.map((nome) => `${nome}=valor-do-arquivo`).join('\n'));
    dotenv.config({ path: arquivo, quiet: true });

    expect(platformMailConfig()).toBeUndefined();
    expect(createPlatformMailTransport(platformMailConfig())).toBeInstanceOf(NullMailTransport);
  } finally {
    fs.rmSync(arquivo, { force: true });
    process.env = antes;
  }
});
