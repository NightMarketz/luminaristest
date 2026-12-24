/**
 * Porta de transporte (item 8). Só a `EmailDeliveryService` chama `send`; o adaptador do provedor entra no PR-2.
 *
 * `REFUSED` = o provedor respondeu que não, ou o pedido nem saiu: pode tentar de novo sem duplicar.
 * `NO_RESPONSE` = o pedido saiu e não houve resposta: não se sabe se chegou, então não se envia de novo.
 */
export interface MailMessage {
  to: string[];
  subject: string;
  text: string;
  html: string;
}

export type MailFailureType =
  | 'platform_mail_not_configured'
  | 'platform_mail_credential'
  | 'platform_quota_instance'
  | 'platform_quota_provider'
  | 'provider_rejected'
  | 'transient_lost'
  | 'recipient_invalid';

export type MailSendOutcome =
  | { ok: true; providerMessageId: string }
  // `reason` separa, no alerta, a cota do projeto no Google da caixa no teto.
  | { ok: false; kind: 'REFUSED'; failureType: MailFailureType; reason?: 'project_daily_limit' }
  | { ok: false; kind: 'NO_RESPONSE' };

export interface MailTransport {
  send(message: MailMessage): Promise<MailSendOutcome>;
}

/** Padrão sem as variáveis de ambiente do remetente: recusa tudo, nada sai da máquina. */
export class NullMailTransport implements MailTransport {
  public async send(): Promise<MailSendOutcome> {
    return { ok: false, kind: 'REFUSED', failureType: 'platform_mail_not_configured' };
  }
}
