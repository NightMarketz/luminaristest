import { z } from 'zod';
import { ALERT_EVENTS, ALERT_SOURCES, type AlertSource } from '../lib/alertWebhook';
import { LOG_EVENTS } from '../lib/logEvents';
import rawAlertConfig from './alertRules.json';

/**
 * Catálogo declarativo de observabilidade (logs, métricas e regras de alerta) do backend
 * (GOV-AUDITORIA-LACUNAS Sprint 3 · ADR-OBSERVABILIDADE OBS-R11/R13).
 *
 * Fonte única estruturada que amarra:
 *   - sinks e retenção de logs (`errors-YYYY-MM-DD.ndjson` 14d · `accessLog` 190d);
 *   - métrica de portão HTTP (`http_request` → `http.request`);
 *   - todas as regras `(source, event)` emitidas via `alertWebhook.ts` e elegibilidade futura a auto-healing.
 */
export const AlertSeveritySchema = z.enum(['critical', 'high', 'warning']);

export const AlertRuleSchema = z
  .object({
    id: z.string().regex(/^ALT-\d{3}$/),
    source: z.enum(ALERT_SOURCES),
    event: z.enum(ALERT_EVENTS),
    catalogLogEvent: z.enum(LOG_EVENTS).nullable(),
    metricName: z
      .union([z.string().min(1), z.array(z.string().min(1)).min(1)])
      .nullable(),
    severity: AlertSeveritySchema,
    emitters: z.array(z.string().min(1)).min(1),
    trigger: z.string().min(1),
    expectedAction: z.string().min(1),
    autoHealEligible: z.boolean(),
  })
  .strict();

export const AlertObservabilityConfigSchema = z
  .object({
    version: z.string().min(1),
    loggingAndMetrics: z
      .object({
        errorLogSink: z
          .object({
            envVar: z.literal('LOG_ERROR_DIR'),
            defaultRelativeDir: z.string().min(1),
            filePattern: z.string().min(1),
            persistedLevels: z.array(z.enum(['warn', 'error'])).min(1),
            retentionDays: z.literal(14),
          })
          .strict(),
        accessLogSink: z
          .object({
            envVar: z.literal('LOG_ACCESS_DIR'),
            productionDir: z.string().min(1),
            retentionDays: z.literal(190),
          })
          .strict(),
        metrics: z
          .object({
            httpTimingMetricName: z.literal('http_request'),
            catalogGateEvent: z.enum(LOG_EVENTS),
            slowCallPersistedLevel: z.literal('warn'),
          })
          .strict(),
        alertSink: z
          .object({
            envVar: z.literal('ALERT_WEBHOOK_URL'),
            requiredInProductionCompose: z.literal(true),
            timeoutMs: z.number().int().positive(),
            deliveryFailureLogEvent: z.literal('alert.failed'),
          })
          .strict(),
      })
      .strict(),
    rules: z.array(AlertRuleSchema).min(1),
  })
  .strict();

export type AlertRule = z.infer<typeof AlertRuleSchema>;
export type AlertObservabilityConfig = z.infer<typeof AlertObservabilityConfigSchema>;

export const ALERT_OBSERVABILITY_CONFIG: AlertObservabilityConfig =
  AlertObservabilityConfigSchema.parse(rawAlertConfig);

export function getAlertRulesForSource(source: AlertSource): AlertRule[] {
  return ALERT_OBSERVABILITY_CONFIG.rules.filter((r) => r.source === source);
}
