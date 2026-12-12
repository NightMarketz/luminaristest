/**
 * Gate de paridade anti-drift do catálogo de alertas (GOV-AUDITORIA-LACUNAS Sprint 3 · OBS-R11):
 * carrega os artefatos reais do disco (`alertWebhook.ts`, `alertRules.json`, `alertRules.ts`,
 * `logEvents.ts` e `docs/observability/ALERTAS.md`) e garante que:
 *   1. toda `source` de `ALERT_SOURCES` possui ao menos uma regra declarada em `alertRules.json`;
 *   2. todo `event` de `ALERT_EVENTS` está coberto pelo catálogo declarativo;
 *   3. não há IDs nem pares `(source, event)` duplicados em `alertRules.json`;
 *   4. todo caminho em `emitters` existe fisicamente no repositório;
 *   5. toda regra `(id, source, event)` de `alertRules.json` está documentada em `docs/observability/ALERTAS.md`;
 *   6. todo `metricName` existe como `startTimer` num emissor da regra e aparece no documento.
 */
import fs from 'fs';
import path from 'path';
import { ALERT_EVENTS, ALERT_SOURCES } from '../../lib/alertWebhook';
import { LOG_EVENTS } from '../../lib/logEvents';
import {
  ALERT_OBSERVABILITY_CONFIG,
  AlertObservabilityConfigSchema,
  getAlertRulesForSource,
} from '../alertRules';

const REPO_ROOT = path.resolve(__dirname, '../../../..');
const ALERTAS_DOC_PATH = path.join(REPO_ROOT, 'docs/observability/ALERTAS.md');
const RAW_JSON_PATH = path.resolve(__dirname, '../alertRules.json');

describe('catálogo declarativo de alertas e observabilidade (paridade código ↔ JSON ↔ doc)', () => {
  const rawJson = JSON.parse(fs.readFileSync(RAW_JSON_PATH, 'utf8')) as unknown;
  const docText = fs.readFileSync(ALERTAS_DOC_PATH, 'utf8');

  it('alertRules.json valida estritamente contra AlertObservabilityConfigSchema e referencia LOG_EVENTS reais', () => {
    const parsed = AlertObservabilityConfigSchema.parse(rawJson);
    expect(parsed.rules.length).toBeGreaterThanOrEqual(ALERT_SOURCES.length);
    expect(LOG_EVENTS).toContain(parsed.loggingAndMetrics.metrics.catalogGateEvent);
    expect(LOG_EVENTS).toContain(parsed.loggingAndMetrics.alertSink.deliveryFailureLogEvent);

    for (const rule of parsed.rules) {
      if (rule.catalogLogEvent !== null) {
        expect(LOG_EVENTS).toContain(rule.catalogLogEvent);
      }
    }
  });

  it('toda source de ALERT_SOURCES e todo event de ALERT_EVENTS possuem regra declarada sem duplicatas', () => {
    // As asserções comparam listas para a falha NOMEAR o que está faltando ou repetido.
    const { rules } = ALERT_OBSERVABILITY_CONFIG;
    const repeated = (values: string[]) => values.filter((v, i) => values.indexOf(v) !== i);

    expect(repeated(rules.map((r) => r.id))).toEqual([]);
    expect(repeated(rules.map((r) => `${r.source}::${r.event}`))).toEqual([]);

    const missingEmitters = rules
      .flatMap((r) => r.emitters)
      .filter((emitter) => !fs.existsSync(path.join(REPO_ROOT, emitter)));
    expect(missingEmitters).toEqual([]);

    const sourcesWithoutRule = ALERT_SOURCES.filter(
      (source) => getAlertRulesForSource(source).length === 0,
    );
    expect(sourcesWithoutRule).toEqual([]);

    const coveredEvents = new Set(rules.map((r) => r.event));
    expect(ALERT_EVENTS.filter((ev) => !coveredEvents.has(ev))).toEqual([]);
  });

  it('todo metricName é um timer que um emissor da própria regra abre, e aparece no doc', () => {
    const metrics = ALERT_OBSERVABILITY_CONFIG.rules.flatMap((rule) =>
      [rule.metricName ?? []].flat().map((name) => ({ rule, name })),
    );
    expect(metrics.length).toBeGreaterThan(0);

    const notInCode = metrics
      .filter(({ rule, name }) =>
        rule.emitters.every(
          (emitter) =>
            !fs.readFileSync(path.join(REPO_ROOT, emitter), 'utf8').includes(`startTimer('${name}'`),
        ),
      )
      .map(({ rule, name }) => `${rule.id}: ${name}`);
    expect(notInCode).toEqual([]);

    const notInDoc = metrics
      .filter(({ name }) => !docText.includes(`\`${name}\``))
      .map(({ rule, name }) => `${rule.id}: ${name}`);
    expect(notInDoc).toEqual([]);
  });

  it('docs/observability/ALERTAS.md documenta exatamente todas as regras (id, source, event) do catálogo JSON', () => {
    // Asserção positiva prévia: o documento real foi carregado e contém a seção de regras.
    expect(docText).toContain('## 2. Regras de Disparo de Alerta');

    const docRuleRows = docText
      .split(/\r?\n/)
      .filter((line) => /^\|\s*`ALT-\d{3}`\s*\|/.test(line))
      .map((line) => {
        const cols = line
          .split('|')
          .slice(1, -1)
          .map((c) => c.trim().replace(/^`|`$/g, ''));
        return { id: cols[0], source: cols[1], event: cols[2] };
      });

    expect(docRuleRows).toEqual(
      ALERT_OBSERVABILITY_CONFIG.rules.map((r) => ({
        id: r.id,
        source: r.source,
        event: r.event,
      })),
    );
  });
});
