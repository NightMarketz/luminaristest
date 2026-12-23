import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { loadKeyring } from '@/lib/secretBox';
import { DFE_CERT_KEYRING } from '../../../models/FiscalCertificate.model';
import { selectDfeEmissor } from '../selectDfeEmissor';

/** EMISSAO-NATIVA-A1 EN-13: o bloco comentado do `.env.example`, descomentado, liga a NFC-e; faltando uma variável, o motivo a nomeia. */
function doExemplo(): NodeJS.ProcessEnv {
  const texto = readFileSync(path.resolve(__dirname, '../../../../../../.env.example'), 'utf8');
  const pares = [...texto.matchAll(/^# (DFE_[A-Z0-9_]+)=(.*?)\r?$/gm)].map((m) => [m[1], m[2]] as const);
  const env = Object.fromEntries(pares);
  env.DFE_CERT_KEYS = env.DFE_CERT_KEYS?.replace('<base64 de 32 bytes>', randomBytes(32).toString('base64'));
  return env as NodeJS.ProcessEnv;
}
const sem = (nome: string): NodeJS.ProcessEnv => {
  const env = doExemplo();
  expect(env).toHaveProperty(nome);
  delete env[nome];
  return env;
};

describe('.env.example: NFC-e nativa (EN-13)', () => {
  it('com o bloco do exemplo a porta da NFC-e sobe em homologação com o assinador a1, e o chaveiro abre', () => {
    const env = doExemplo();
    expect(selectDfeEmissor(env, 'NFCE')).toMatchObject({ enabled: true, ambiente: 'homologacao', assinador: 'a1' });
    expect(() => loadKeyring(env, DFE_CERT_KEYRING)).not.toThrow();
  });

  it.each([
    ['DFE_PARTNER_NFCE', /DFE_PARTNER/],
    ['DFE_PARTNER_ENV_NFCE', /DFE_PARTNER_ENV/],
    ['DFE_ASSINADOR_NFCE', /DFE_ASSINADOR/],
  ])('sem %s a porta fica desabilitada com o motivo nomeado', (nome, motivo) => {
    expect(selectDfeEmissor(sem(nome), 'NFCE')).toMatchObject({ enabled: false, reason: expect.stringMatching(motivo) });
  });

  it.each(['DFE_CERT_KEYS', 'DFE_CERT_KEY_ACTIVE'])('sem %s o chaveiro recusa com 503 e nomeia a variável', (nome) => {
    expect(() => loadKeyring(sem(nome), DFE_CERT_KEYRING)).toThrow(expect.objectContaining({ statusCode: 503, message: expect.stringContaining(nome) }));
  });

  it('em producao, o exemplo sem a referência do parecer deixa a porta fechada; com ela, abre', () => {
    const env: NodeJS.ProcessEnv = { ...doExemplo(), DFE_PARTNER_ENV_NFCE: 'producao' };
    expect(env.DFE_A1_GUARDA_PARECER_REF).toBe('');
    expect(selectDfeEmissor(env, 'NFCE')).toMatchObject({ enabled: false, reason: expect.stringContaining('DFE_A1_GUARDA_PARECER_REF') });
    expect(selectDfeEmissor({ ...env, DFE_A1_GUARDA_PARECER_REF: 'PARECER-DE-TESTE' }, 'NFCE').enabled).toBe(true);
  });
});
