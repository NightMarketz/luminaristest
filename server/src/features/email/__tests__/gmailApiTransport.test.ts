/**
 * Remetente `PLATFORM` pelo Gmail (BE-INCR-RECUPERAR-SENHA, itens 11 e 12; critério 21).
 * O Google é um servidor HTTP falso em 127.0.0.1: nada sai da máquina, e as chaves são palavras sem valor.
 */
import http from 'http';
import type { AddressInfo } from 'net';
import { platformMailConfig, validateEnv } from '../../../config/env';
import type { AlertPayload } from '../../../lib/alertWebhook';
import { createPlatformMailAlert } from '../services/platformMailAlert';
import { createPlatformMailTransport, GmailApiTransport, type GmailApiOptions } from '../services/GmailApiTransport';
import { NullMailTransport, type MailMessage } from '../services/MailTransport';

const CONFIG = { clientId: 'cliente', clientSecret: 'segredo', refreshToken: 'renovacao', from: 'envios@example.com' };
const MESSAGE: MailMessage = {
  to: ['pessoa@example.com'],
  subject: 'Troca de senha — você pediu',
  text: 'Abra o link: https://app.example.com/users/reset-password#t=abc',
  html: '<p>Abra o link</p>',
};

interface Hit { path: string; headers: http.IncomingHttpHeaders; body: string }
type Reply = { status: number; body?: unknown; headers?: Record<string, string> } | 'hang' | 'drop';

let server: http.Server;
let base: string;
let hits: Hit[] = [];
let tokenReply: Reply;
let sendReply: Reply;

beforeAll(async () => {
  server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk: Buffer) => (body += chunk.toString('utf8')));
    req.on('end', () => {
      hits.push({ path: req.url ?? '', headers: req.headers, body });
      const reply = req.url === '/token' ? tokenReply : sendReply;
      if (reply === 'hang') return;
      if (reply === 'drop') {
        req.socket.destroy();
        return;
      }
      res.writeHead(reply.status, { 'content-type': 'application/json', ...reply.headers });
      res.end(JSON.stringify(reply.body ?? {}));
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  server.closeAllConnections();
  await new Promise((done) => server.close(done));
});

beforeEach(() => {
  hits = [];
  tokenReply = { status: 200, body: { access_token: 'acesso-1', expires_in: 3599, token_type: 'Bearer' } };
  sendReply = { status: 200, body: { id: 'gmail-1', threadId: 't-1' } };
});

function transport(options: GmailApiOptions = {}) {
  return new GmailApiTransport(CONFIG, { tokenUrl: `${base}/token`, sendUrl: `${base}/send`, ...options });
}
const sends = () => hits.filter((h) => h.path === '/send');
const tokens = () => hits.filter((h) => h.path === '/token');

/** Junta os pedaços de `=?UTF-8?B?…?=` e os corpos em base64 da mensagem RFC 2822. */
function decodeRaw(sendBody: string) {
  const raw = Buffer.from((JSON.parse(sendBody) as { raw: string }).raw, 'base64url').toString('utf8');
  const [head] = raw.split('\r\n\r\n');
  const subject = [...head.matchAll(/=\?UTF-8\?B\?([^?]*)\?=/g)].map((m) => Buffer.from(m[1], 'base64').toString('utf8')).join('');
  const parts = [...raw.matchAll(/Content-Type: (text\/\w+); charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n([A-Za-z0-9+/=\r\n]+)/g)]
    .map((m) => [m[1], Buffer.from(m[2], 'base64').toString('utf8')]);
  return { head, subject, parts: Object.fromEntries(parts) as Record<string, string> };
}

describe('renovar o acesso e enviar (item 11)', () => {
  it('troca a chave de renovação e envia a mensagem RFC 2822 em base64url', async () => {
    await expect(transport().send(MESSAGE)).resolves.toEqual({ ok: true, providerMessageId: 'gmail-1' });

    expect(tokens()[0].headers['content-type']).toContain('application/x-www-form-urlencoded');
    expect(Object.fromEntries(new URLSearchParams(tokens()[0].body))).toEqual({
      grant_type: 'refresh_token', client_id: 'cliente', client_secret: 'segredo', refresh_token: 'renovacao',
    });
    expect(sends()[0].headers.authorization).toBe('Bearer acesso-1');
    const mail = decodeRaw(sends()[0].body);
    expect(mail.head).toContain('From: envios@example.com');
    expect(mail.head).toContain('To: pessoa@example.com');
    expect(mail.head).toContain('MIME-Version: 1.0');
    expect(mail.subject).toBe(MESSAGE.subject);
    expect(mail.parts).toEqual({ 'text/plain': MESSAGE.text, 'text/html': MESSAGE.html });
  });

  it('assunto longo com acento sai em palavras codificadas de até 75 caracteres e volta igual', async () => {
    const subject = 'Sua senha foi alterada — não foi você? Peça a liberação já'.repeat(2);
    await transport().send({ ...MESSAGE, subject });
    const mail = decodeRaw(sends()[0].body);
    expect(mail.subject).toBe(subject);
    for (const word of mail.head.match(/=\?UTF-8\?B\?[^?]*\?=/g) ?? []) expect(word.length).toBeLessThanOrEqual(75);
  });

  it('o acesso renovado vale para o envio seguinte; perto de vencer é renovado de novo', async () => {
    const t = transport();
    await t.send(MESSAGE);
    await t.send(MESSAGE);
    expect(tokens()).toHaveLength(1);

    hits = [];
    tokenReply = { status: 200, body: { access_token: 'curto', expires_in: 30 } };
    const short = transport();
    await short.send(MESSAGE);
    await short.send(MESSAGE);
    expect(tokens()).toHaveLength(2);
  });

  it('sem endereços trocados, chama os dois endereços oficiais do Google', async () => {
    const urls: string[] = [];
    const spy = jest.fn(async (url: unknown) => {
      urls.push(String(url));
      return new Response(JSON.stringify({ access_token: 'a', expires_in: 3599, id: 'x' }), { status: 200 });
    });
    await new GmailApiTransport(CONFIG, { fetch: spy as unknown as typeof fetch }).send(MESSAGE);
    expect(urls).toEqual([
      'https://oauth2.googleapis.com/token',
      'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
    ]);
  });

  it('endereço com quebra de linha não vira cabeçalho: recipient_invalid, nada enviado', async () => {
    const outcome = await transport().send({ ...MESSAGE, to: ['a@example.com\r\nBcc: b@example.com'] });
    expect(outcome).toEqual({ ok: false, kind: 'REFUSED', failureType: 'recipient_invalid' });
    expect(hits).toHaveLength(0);
  });
});

const refused = (failureType: string, reason?: string) =>
  ({ ok: false, kind: 'REFUSED', failureType, ...(reason ? { reason } : {}) });
const NO_RESPONSE = { ok: false, kind: 'NO_RESPONSE' };
const googleError = (status: number, reason: string) => ({ status, body: { error: { code: status, errors: [{ reason }] } } });

describe('classificação da resposta do envio (item 12)', () => {
  it.each([
    ['401', { status: 401 }, refused('platform_mail_credential')],
    ['429', googleError(429, 'rateLimitExceeded'), refused('platform_quota_provider')],
    ['403 dailyLimitExceeded', googleError(403, 'dailyLimitExceeded'), refused('platform_quota_provider', 'project_daily_limit')],
    ['403 rateLimitExceeded', googleError(403, 'rateLimitExceeded'), refused('platform_quota_provider')],
    ['403 userRateLimitExceeded', googleError(403, 'userRateLimitExceeded'), refused('platform_quota_provider')],
    ['403 domainPolicy', googleError(403, 'domainPolicy'), refused('platform_mail_credential')],
    ['403 de outro motivo', googleError(403, 'forbidden'), refused('provider_rejected')],
    ['403 sem corpo', { status: 403 }, refused('provider_rejected')],
    ['400', googleError(400, 'invalidArgument'), refused('provider_rejected')],
    ['500', { status: 500 }, NO_RESPONSE],
    ['503', { status: 503 }, NO_RESPONSE],
    ['307 (não é seguido: seguiria reenviando)', { status: 307, headers: { location: '/send' } }, NO_RESPONSE],
    ['conexão derrubada depois de o pedido chegar', 'drop' as const, NO_RESPONSE],
  ])('%s', async (_name, reply, expected) => {
    sendReply = reply;
    await expect(transport().send(MESSAGE)).resolves.toEqual(expected);
    expect(sends()).toHaveLength(1);
  });

  it('prazo esgotado esperando a resposta: sem resposta', async () => {
    sendReply = 'hang';
    await expect(transport({ timeoutMs: 200 }).send(MESSAGE)).resolves.toEqual(NO_RESPONSE);
    expect(sends()).toHaveLength(1);
  });

  it('conexão recusada no envio (o pedido não saiu): recusa clara', async () => {
    const closed = http.createServer();
    await new Promise<void>((done) => closed.listen(0, '127.0.0.1', done));
    const port = (closed.address() as AddressInfo).port;
    await new Promise((done) => closed.close(done));

    const outcome = await transport({ sendUrl: `http://127.0.0.1:${port}/send` }).send(MESSAGE);
    expect(outcome).toEqual(refused('provider_rejected'));
  });

  it('401 no envio descarta o acesso guardado: a tentativa seguinte renova', async () => {
    const t = transport();
    sendReply = { status: 401 };
    await t.send(MESSAGE);
    sendReply = { status: 200, body: { id: 'gmail-2' } };
    await t.send(MESSAGE);
    expect(tokens()).toHaveLength(2);
  });
});

describe('renovação que falha: nada é enviado, e a recusa é clara', () => {
  it.each([
    ['invalid_grant', { status: 400, body: { error: 'invalid_grant' } }, 'platform_mail_credential'],
    ['401 invalid_client', { status: 401, body: { error: 'invalid_client' } }, 'platform_mail_credential'],
    ['429', { status: 429 }, 'platform_quota_provider'],
    ['outro 400', { status: 400, body: { error: 'invalid_request' } }, 'provider_rejected'],
    ['500', { status: 500 }, 'provider_rejected'],
    ['200 sem access_token', { status: 200, body: {} }, 'provider_rejected'],
    ['conexão derrubada', 'drop' as const, 'provider_rejected'],
    ['prazo esgotado', 'hang' as const, 'provider_rejected'],
  ])('%s', async (_name, reply, failureType) => {
    tokenReply = reply;
    await expect(transport({ timeoutMs: 200 }).send(MESSAGE)).resolves.toEqual(refused(failureType));
    expect(sends()).toHaveLength(0);
  });
});

describe('ambiente do remetente (item 13)', () => {
  const FULL = {
    PLATFORM_MAIL_CLIENT_ID: 'cliente', PLATFORM_MAIL_CLIENT_SECRET: 'segredo',
    PLATFORM_MAIL_REFRESH_TOKEN: 'renovacao', PLATFORM_MAIL_FROM: 'envios@example.com',
  };

  it('as quatro variáveis: remetente Gmail', () => {
    expect(platformMailConfig(FULL)).toEqual(CONFIG);
    expect(createPlatformMailTransport(platformMailConfig(FULL))).toBeInstanceOf(GmailApiTransport);
  });

  it.each(Object.keys(FULL))('sem %s (ou vazia): transporte nulo', (key) => {
    for (const value of [undefined, '']) {
      const transport = createPlatformMailTransport(platformMailConfig({ ...FULL, [key]: value }));
      expect(transport).toBeInstanceOf(NullMailTransport);
    }
  });

  it('o servidor sobe sem nenhuma delas, e o teto padrão é 40, também com a variável vazia do compose', () => {
    const base = { NODE_ENV: 'development', DATABASE_URL: 'file:./x.db' };
    expect(validateEnv(base).PLATFORM_MAIL_DAILY_CAP).toBe(40);
    expect(validateEnv({ ...base, PLATFORM_MAIL_DAILY_CAP: '' }).PLATFORM_MAIL_DAILY_CAP).toBe(40);
    expect(validateEnv({ ...base, PLATFORM_MAIL_DAILY_CAP: '25' }).PLATFORM_MAIL_DAILY_CAP).toBe(25);
    for (const bad of ['0', '-1', 'quarenta']) {
      expect(() => validateEnv({ ...base, PLATFORM_MAIL_DAILY_CAP: bad })).toThrow('PLATFORM_MAIL_DAILY_CAP');
    }
  });
});

describe('alerta da equipe (item 15)', () => {
  const HOUR = 3_600_000;
  function alerter() {
    const sent: AlertPayload[] = [];
    let now = Date.parse('2026-12-23T12:00:00Z');
    const alert = createPlatformMailAlert({ send: (p) => sent.push(p), now: () => new Date(now) });
    return { alert, sent, advance: (ms: number) => (now += ms) };
  }

  it.each([
    ['platform_mail_credential', 'mail_credential'],
    ['platform_quota_instance', 'mail_quota_instance'],
    ['platform_quota_provider', 'mail_quota_provider'],
    ['platform_mail_not_configured', 'mail_not_configured'],
  ] as const)('%s vira o evento %s, da fonte platform_mail, só com tipo e id', (failureType, event) => {
    const { alert, sent } = alerter();
    alert(failureType, 'msg-1');
    expect(sent).toEqual([
      { source: 'platform_mail', event, failureType, messageId: 'msg-1', timestamp: '2026-12-23T12:00:00.000Z' },
    ]);
  });

  it('um por tipo por hora; o motivo da cota do projeto conta à parte e vai no alerta', () => {
    const { alert, sent, advance } = alerter();
    alert('platform_quota_provider', 'a');
    alert('platform_quota_provider', 'b');
    alert('platform_quota_provider', 'c', 'project_daily_limit');
    alert('platform_mail_credential', 'd');
    expect(sent.map((p) => p.messageId)).toEqual(['a', 'c', 'd']);
    expect(sent[1]).toMatchObject({ event: 'mail_quota_provider', reason: 'project_daily_limit' });

    advance(HOUR - 1);
    alert('platform_quota_provider', 'e');
    expect(sent).toHaveLength(3);
    advance(1);
    alert('platform_quota_provider', 'f');
    expect(sent.map((p) => p.messageId)).toEqual(['a', 'c', 'd', 'f']);
  });

  it('recusa que não é da caixa nem da configuração não alerta', () => {
    const { alert, sent } = alerter();
    alert('provider_rejected', 'a');
    alert('recipient_invalid', 'b');
    alert('transient_lost', 'c');
    expect(sent).toEqual([]);
  });
});
