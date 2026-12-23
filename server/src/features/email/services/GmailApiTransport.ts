import { randomBytes } from 'crypto';
import type { MailMessage, MailSendOutcome, MailTransport } from './MailTransport';

export interface GmailApiConfig {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  from: string;
}

export interface GmailApiOptions {
  tokenUrl?: string;
  sendUrl?: string;
  timeoutMs?: number;
  fetch?: typeof fetch;
}

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SEND_URL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';
const TIMEOUT_MS = 10_000;
/** O acesso é renovado um minuto antes de vencer. */
const EXPIRY_MARGIN_S = 60;

const REJECTED: MailSendOutcome = { ok: false, kind: 'REFUSED', failureType: 'provider_rejected' };

type Access = { token: string } | { refused: MailSendOutcome };

/**
 * Remetente `PLATFORM` pela API do Gmail (itens 11 e 12), com `fetch` e sem biblioteca. Renova o acesso com a chave de
 * renovação e envia por `users.messages.send`, escopo `gmail.send`. A API não tem chave de idempotência: por isso
 * tudo o que deixa em dúvida se o pedido chegou é `NO_RESPONSE`. Nada daqui vai a log: erro pode citar o destinatário.
 */
export class GmailApiTransport implements MailTransport {
  private access: { token: string; validUntil: number } | null = null;

  public constructor(
    private readonly config: GmailApiConfig,
    private readonly options: GmailApiOptions = {},
  ) {}

  public async send(message: MailMessage): Promise<MailSendOutcome> {
    if ([this.config.from, ...message.to].some((address) => /[\r\n]/.test(address))) {
      return { ok: false, kind: 'REFUSED', failureType: 'recipient_invalid' };
    }
    const access = await this.accessToken();
    if ('refused' in access) return access.refused;

    let response: Response;
    try {
      response = await this.post(this.options.sendUrl ?? SEND_URL, {
        headers: { authorization: `Bearer ${access.token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ raw: Buffer.from(mimeMessage(this.config.from, message)).toString('base64url') }),
      });
    } catch {
      return { ok: false, kind: 'NO_RESPONSE' };
    }
    if (response.ok) {
      const sent = (await response.json().catch(() => ({}))) as { id?: string };
      return { ok: true, providerMessageId: sent.id ?? '' };
    }
    return REJECTED;
  }

  /** Falha aqui nunca é `NO_RESPONSE`: nenhuma mensagem saiu. */
  private async accessToken(): Promise<Access> {
    if (this.access && Date.now() < this.access.validUntil) return { token: this.access.token };
    this.access = null;
    try {
      const response = await this.post(this.options.tokenUrl ?? TOKEN_URL, {
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          client_id: this.config.clientId,
          client_secret: this.config.clientSecret,
          refresh_token: this.config.refreshToken,
        }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        access_token?: string;
        expires_in?: number;
        error?: string;
      };
      if (response.ok && body.access_token) {
        const validUntil = Date.now() + ((body.expires_in ?? 0) - EXPIRY_MARGIN_S) * 1000;
        this.access = { token: body.access_token, validUntil };
        return { token: body.access_token };
      }
      return { refused: REJECTED };
    } catch {
      return { refused: REJECTED };
    }
  }

  private post(url: string, init: RequestInit): Promise<Response> {
    return (this.options.fetch ?? fetch)(url, {
      ...init,
      method: 'POST',
      // Seguir um redirecionamento seria enviar de novo.
      redirect: 'manual',
      signal: AbortSignal.timeout(this.options.timeoutMs ?? TIMEOUT_MS),
    });
  }
}

/** Palavra codificada (RFC 2047) de até 75 caracteres, sem partir um caractere. */
function encodedSubject(subject: string): string {
  const words: string[] = [''];
  for (const char of subject) {
    if (Buffer.byteLength(words[words.length - 1] + char) > 45) words.push('');
    words[words.length - 1] += char;
  }
  return words.map((word) => `=?UTF-8?B?${Buffer.from(word).toString('base64')}?=`).join('\r\n ');
}

function mimeMessage(from: string, message: MailMessage): string {
  const boundary = `lum-${randomBytes(12).toString('hex')}`;
  const part = (type: string, content: string) =>
    [
      `--${boundary}`,
      `Content-Type: ${type}; charset=UTF-8`,
      'Content-Transfer-Encoding: base64',
      '',
      (Buffer.from(content).toString('base64').match(/.{1,76}/g) ?? []).join('\r\n'),
    ].join('\r\n');
  return [
    `From: ${from}`,
    `To: ${message.to.join(', ')}`,
    `Subject: ${encodedSubject(message.subject)}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    part('text/plain', message.text),
    part('text/html', message.html),
    `--${boundary}--`,
    '',
  ].join('\r\n');
}
