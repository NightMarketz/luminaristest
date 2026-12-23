import { request } from 'node:https';
import { logger } from '../../../../../lib/logger';
import { SEFAZ_CALL_TOTAL_MS } from '../../../../../lib/outboundHttp';
import { DfeTransporteError } from '../../../ports/DfeEmissorPort';
import type { SefazServico } from './sefazConfig';
import type { SefazTransporte } from './SefazTransporte';

/**
 * Cliente SOAP 1.2 dos webservices NF-e 4.00 — BE-INCR-NFCE-EMENDA-1 item E-4, sobre mTLS a partir do servidor. Envelope
 * com a área `nfeDadosMsg` no namespace do WSDL do serviço; o retorno é o conteúdo de `nfeResultMsg`. **Grau I:** o MOC
 * 7.0 VG (`TRANSCRICAO-MOC70-webservices-NFe-2026-10-29.md`, `[WS-SOAP]`) não traz o namespace `…/nfe/wsdl/<Servico>4` nem
 * o `nfeResultMsg` da versão 4.00 (só o envelope do `NfeRecepcao2` e a nota de que a 4.0 eliminou o `nfeCabecMsg`, p. 64);
 * os dois vêm dos WSDL publicados das autorizadoras e ficam aqui como constantes únicas, a conferir no runbook de
 * homologação (D5) contra o `?wsdl` real.
 *
 * X10a EMENDA-4 (AL-1, AL-2; F-AL-7 a; `ADR-INCR-DFE-EMISSAO-PARCEIRO` §14): é uma das implementações de
 * `SefazTransporte`. O transmissor com o e-CNPJ do Luminaris (`DFE_TRANSMISSOR_CERT`) saiu: em produção o mTLS sai do
 * caixa do cliente (`AssinadorLocalTransporte`); este cliente fica para o falso da SEFAZ nos testes. `envelopeSoap` e
 * `extrairResultado` são compartilhados com o transporte do assinador local.
 *
 * Falha de transporte (handshake, timeout, 5xx, corpo sem `nfeResultMsg`) ⇒ `SefazTransporteError` — quem chama decide
 * (o envio deixa o documento `SENT` e entra na recuperação, E-8). Nunca loga corpo, URL com query ou certificado (OBS-R7).
 */

export const SOAP12_NS = 'http://www.w3.org/2003/05/soap-envelope';
export const wsdlNs = (servico: SefazServico): string => `http://www.portalfiscal.inf.br/nfe/wsdl/${servico}`;

/** Certificado cliente do TLS mútuo (PKCS#12 — o `node:tls` aceita `pfx` direto) e a cadeia da SEFAZ. */
export interface TransporteTls {
  pfx: Buffer;
  passphrase: string;
  /** Cadeia ICP-Brasil (PEM) acrescentada às CAs do Node — a SEFAZ usa certificado ICP-Brasil no servidor. */
  ca?: string | Buffer;
}

/** X10a PR-9: subclasse do marcador da porta — a falha de transporte é a que liga a contingência automática (decisão 4). */
export class SefazTransporteError extends DfeTransporteError {
  constructor(
    public readonly code: 'sefaz_timeout' | 'sefaz_tls' | 'sefaz_http' | 'sefaz_resposta_ilegivel',
    message: string,
  ) {
    super(code, `${code}: ${message}`);
    this.name = 'SefazTransporteError';
  }
}

export interface SefazSoapOptions {
  transporte: TransporteTls;
  /** Inatividade da conexão/socket (reinicia a cada byte). */
  connectTimeoutMs?: number;
  /** Inatividade da resposta (reinicia a cada byte). */
  responseTimeoutMs?: number;
  /** Prazo TOTAL da chamada (conexão + resposta, sem reiniciar). Padrão `SEFAZ_CALL_TOTAL_MS` (30 s; dono, 24/11/2026). */
  totalTimeoutMs?: number;
}

export const envelopeSoap = (servico: SefazServico, xml: string): string =>
  `<?xml version="1.0" encoding="utf-8"?><soap12:Envelope xmlns:soap12="${SOAP12_NS}"><soap12:Body><nfeDadosMsg xmlns="${wsdlNs(servico)}">${xml}</nfeDadosMsg></soap12:Body></soap12:Envelope>`;

/** Conteúdo de `nfeResultMsg` (o XML de retorno do serviço), ou erro nomeado. */
export function extrairResultado(soap: string): string {
  const m = /<(?:\w+:)?nfeResultMsg\b[^>]*>([\s\S]*?)<\/(?:\w+:)?nfeResultMsg>/.exec(soap);
  if (!m) throw new SefazTransporteError('sefaz_resposta_ilegivel', 'resposta sem nfeResultMsg');
  return m[1].trim();
}

/** Prazo de CONEXÃO de uma chamada SOAP (socket `timeout` do `request`). Constante única; o total é `SEFAZ_CALL_TOTAL_MS`. */
export const SEFAZ_CONNECT_TIMEOUT_MS = 10_000;
/** INATIVIDADE da resposta (`res.setTimeout`: reinicia a cada dado) — conceito distinto do prazo TOTAL `SEFAZ_CALL_TOTAL_MS`. */
export const SEFAZ_RESPONSE_INACTIVITY_MS = 30_000;

export class SefazSoapClient implements SefazTransporte {
  constructor(private readonly opts: SefazSoapOptions) {}

  /** POST do envelope para `url`; devolve o XML de `nfeResultMsg`. Um agente por chamada (sem pool entre instâncias). */
  async call(url: string, servico: SefazServico, xml: string): Promise<string> {
    const body = envelopeSoap(servico, xml);
    const startedAt = Date.now();
    const { transporte, connectTimeoutMs = SEFAZ_CONNECT_TIMEOUT_MS, responseTimeoutMs = SEFAZ_RESPONSE_INACTIVITY_MS, totalTimeoutMs = SEFAZ_CALL_TOTAL_MS } = this.opts;
    let relogio: NodeJS.Timeout | undefined;
    let requisicaoEscrita = false; // `finish` do ClientRequest: o corpo foi entregue ao socket — a SEFAZ pode tê-lo recebido
    try {
      const resposta = await new Promise<{ status: number; body: string }>((resolve, reject) => {
        const req = request(
          url,
          {
            method: 'POST',
            pfx: transporte.pfx,
            passphrase: transporte.passphrase,
            ...(transporte.ca ? { ca: transporte.ca } : {}),
            minVersion: 'TLSv1.2',
            rejectUnauthorized: true,
            agent: false,
            headers: { 'Content-Type': `application/soap+xml; charset=utf-8; action="${wsdlNs(servico)}"`, 'Content-Length': Buffer.byteLength(body) },
            timeout: connectTimeoutMs,
          },
          (res) => {
            const chunks: Buffer[] = [];
            res.setTimeout(responseTimeoutMs, () => res.destroy(new SefazTransporteError('sefaz_timeout', 'resposta')));
            res.on('data', (c: Buffer) => chunks.push(c));
            res.on('end', () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString('utf8') }));
            res.on('error', reject);
          },
        );
        req.on('finish', () => {
          requisicaoEscrita = true;
        });
        req.on('timeout', () => req.destroy(new SefazTransporteError('sefaz_timeout', 'conexão')));
        req.on('error', reject);
        // Os dois timeouts acima são de INATIVIDADE (resposta em conta-gotas não os dispara): o prazo total corta de vez.
        relogio = setTimeout(() => {
          reject(new SefazTransporteError('sefaz_timeout', 'total'));
          req.destroy();
        }, totalTimeoutMs);
        req.end(body);
      });
      logger.event(resposta.status < 400 ? 'info' : 'warn', 'integration.call', 'outbound call', {
        integration: 'sefaz',
        method: 'POST',
        status: resposta.status,
        durationMs: Date.now() - startedAt,
      });
      // SOAP 1.2 devolve Fault com 500; sem nfeResultMsg o corpo não é resultado do serviço.
      if (resposta.status >= 500 && !/nfeResultMsg/.test(resposta.body)) throw new SefazTransporteError('sefaz_http', `HTTP ${resposta.status}`);
      return extrairResultado(resposta.body);
    } catch (error) {
      // O timeout é nosso (não vem do socket), mas também é chamada que falhou: tem de deixar a linha `integration.failed` (lacuna 364d).
      if (error instanceof SefazTransporteError && error.code !== 'sefaz_timeout') throw error;
      logger.event('warn', 'integration.failed', 'outbound call failed', {
        integration: 'sefaz',
        method: 'POST',
        durationMs: Date.now() - startedAt,
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      if (error instanceof SefazTransporteError) throw error;
      const code = (error as NodeJS.ErrnoException).code ?? '';
      const texto = code + String(error);
      // Conexão derrubada DEPOIS de a requisição ser escrita é tão ambígua quanto o timeout: a SEFAZ pode ter processado e a resposta
      // se perdeu (D-2026-12-23-NFCE-DEMORA-CONSULTA). Derrubada ANTES nada levou à SEFAZ, e falha de certificado nunca é ambígua.
      const derrubada = /ECONNRESET|EPIPE|socket hang up/i.test(texto);
      const falhaTls = /CERT|SSL|TLS|EPROTO/i.test(texto) || (derrubada && !requisicaoEscrita);
      throw new SefazTransporteError(falhaTls ? 'sefaz_tls' : derrubada ? 'sefaz_timeout' : 'sefaz_http', code || String(error));
    } finally {
      clearTimeout(relogio);
    }
  }
}
