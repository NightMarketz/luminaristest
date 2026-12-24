import type { MailFailureType } from './MailTransport';
import { sendAlertWebhook, type AlertEvent, type AlertPayload } from '../../../lib/alertWebhook';

/** Alerta da equipe do remetente da plataforma (item 15). Só o tipo, o motivo e o id da mensagem saem daqui. */
const EVENTS: Partial<Record<MailFailureType, AlertEvent>> = {
  platform_mail_credential: 'mail_credential',
  platform_quota_instance: 'mail_quota_instance',
  platform_quota_provider: 'mail_quota_provider',
  platform_mail_not_configured: 'mail_not_configured',
};
const WINDOW_MS = 60 * 60_000;

export interface PlatformMailAlertDeps {
  send?: (payload: AlertPayload) => void;
  now?: () => Date;
}

/** No máximo um alerta por tipo (e motivo) por hora, neste processo. */
export function createPlatformMailAlert({ send = sendAlertWebhook, now = () => new Date() }: PlatformMailAlertDeps = {}) {
  const sentAt = new Map<string, number>();
  return (failureType: MailFailureType, messageId: string, reason?: string): void => {
    const event = EVENTS[failureType];
    if (!event) return;
    const at = now();
    const key = `${event}:${reason ?? ''}`;
    if (at.getTime() - (sentAt.get(key) ?? -WINDOW_MS) < WINDOW_MS) return;
    sentAt.set(key, at.getTime());
    send({ source: 'platform_mail', event, failureType, messageId, ...(reason ? { reason } : {}), timestamp: at.toISOString() });
  };
}
