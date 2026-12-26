# Catálogo de Logs, Métricas e Alertas Operacionais — Luminaris

> Documento operacional canônico pareado com a configuração declarativa [`server/src/config/alertRules.json`](../../server/src/config/alertRules.json), tipada por [`server/src/config/alertRules.ts`](../../server/src/config/alertRules.ts) (sem validação em runtime: hoje só o teste de paridade o importa) e protegida contra drift por [`server/src/config/__tests__/alertRulesParity.test.ts`](../../server/src/config/__tests__/alertRulesParity.test.ts).
>
> Política arquitetural: [`docs/adr/ADR-OBSERVABILIDADE.md`](../adr/ADR-OBSERVABILIDADE.md) (`OBS-R1..R14`).

---

## 1. Sinks de Logs, Métricas e Canal de Alerta

| Camada | Configuração / Variável | Destino e Formato | Retenção / Orçamento | Referência no Código |
|---|---|---|---|---|
| **Log de erro operacional** | `LOG_ERROR_DIR` (opcional; padrão `server/logs`) | `errors-YYYY-MM-DD.ndjson` (persiste níveis `warn` e `error`, validados por `LogEntrySchema` com redação `OBS-R6/R7`) | **14 dias** onde o arquivo é gravado (expurgo automático na 1ª escrita do processo). No container de produção o arquivo ainda não é gravado: ver §1.1 | [`server/src/lib/logger.ts`](../../server/src/lib/logger.ts), [`server/src/lib/logEvents.ts`](../../server/src/lib/logEvents.ts) |
| **Registro de acesso (Marco Civil)** | `LOG_ACCESS_DIR` (`/app/logs/access` montado no volume `access_logs` do `docker-compose.yml`) | Arquivos diários NDJSON separados do log operacional (Lei 12.965/2014, art. 15) | **190 dias** (≥ 6 meses legais, com expurgo diário) | [`server/src/lib/accessLog.ts`](../../server/src/lib/accessLog.ts), [`docker-compose.yml`](../../docker-compose.yml) |
| **Métricas e latência** | `Metrics.startTimer` (`http_request` no middleware `httpTiming` e timers de exportação/vetor) | Linha estruturada `Metric: <metricName>` (`event: 'http.request'` no portão P1; `warn` quando `success=false` ou `duration > warnThresholdMs`, persistindo em disco) | Mesma retenção do sink NDJSON quando `warn` | [`server/src/lib/monitoring.ts`](../../server/src/lib/monitoring.ts) |
| **Webhook de alerta externo** | `ALERT_WEBHOOK_URL` (**obrigatória** no `docker-compose.yml` via `:?`; opcional em dev) | `POST` JSON (`AlertPayload`: `source`, `event`, `timestamp`, contexto sem PII) | Timeout **3.000 ms**; falha de entrega gera `warn` com `event: 'alert.failed'` logando apenas a `origin` da URL | [`server/src/lib/alertWebhook.ts`](../../server/src/lib/alertWebhook.ts) |

---

### 1.1 Onde rodar cada comando

A imagem de produção leva só o código compilado (`dist`), sem `src/`, `ts-node` nem `server/scripts/read-error-log.mjs`. Por isso o comando muda conforme o lugar:

| Para | No checkout (dev), pasta `server/` | Em produção, na pasta do compose |
| --- | --- | --- |
| Ler erros | `npm run logs:errors` | `docker compose logs --since 24h server` |
| Reconciliar contabilidade | `npm run accounting:reconcile` (exige `npm run build` antes) | `docker compose exec server node dist/jobs/accountingSyncReconcileCli.js` |
| Refazer o índice de documentos | `npm run rag:reindex` | `docker compose exec server node dist/jobs/ragReindexCli.js` |

**Arquivo de erros em produção:** o compose roda o server com `read_only: true` e não define `LOG_ERROR_DIR`. A escrita de `errors-YYYY-MM-DD.ndjson` em `/app/logs` falha em silêncio e sobra a saída do container, cuja retenção é a do driver de log do Docker, não os 14 dias. O arquivo só passa a valer em produção quando o compose definir `LOG_ERROR_DIR=/app/logs/errors` com volume próprio.

## 2. Regras de Disparo de Alerta (`AlertPayload`)

Toda adição de novo `source` em `ALERT_SOURCES` ([`server/src/lib/alertWebhook.ts`](../../server/src/lib/alertWebhook.ts)) **deve** ser registrada em [`server/src/config/alertRules.json`](../../server/src/config/alertRules.json) e na tabela abaixo na mesma mudança (gate `alertRulesParity.test.ts`).

| ID | `source` | `event` (webhook) | Log / Métrica associada | Severidade | O que dispara | Ação esperada (humana) | Auto-heal |
|---|---|---|---|---|---|---|---|
| `ALT-001` | `accounting_sync_reconcile` | `reconcile_summary` | `job.completed` (`warn`) / `cli_complete` | `high` | Passada de reconciliação encerra com `blocked > 0`, `failed > 0` ou `pendingWriteFailed > 0`. | Inspecionar logs de contexto, corrigir registro de origem e reconciliar (comando em §1.1; [runbook](../runbooks/accounting-sync-reconciliation.md)). | `false` |
| `ALT-002` | `accounting_sync_reconcile` | `job_failed` | `job.failed` (`error`) | `critical` | Exceção não tratada em `AccountingSyncScheduler.runOnce()`. | Ler os erros do server, validar saúde do SQLite (`/data/dev.db`) e reexecutar a reconciliação (comandos em §1.1). | `false` |
| `ALT-003` | `sped_ecd` | `generation_failed` | Métrica `sped_ecd_generation` (`warn`) | `high` | Falha ao gravar arquivo da SPED ECD em `ATTACHMENTS_DIR` (job vira `FAILED` e limpa `supersedesJobId`). | Verificar espaço/permissão no volume `attachments_data` e regerar a ECD da unidade. | `false` |
| `ALT-004` | `sped_ecf` | `generation_failed` | Métrica `sped_ecf_generation` / `sped_ecf_real_generation` (`warn`) | `high` | Falha ao gravar arquivo da SPED ECF (Presumido ou Real) em `ATTACHMENTS_DIR` (job vira `FAILED`). | Verificar volume `attachments_data` e reemitir a ECF correspondente (`kind`). | `false` |
| `ALT-005` | `data_exchange_export` | `generation_failed` | `job.completed` (`warn`) / Métrica `data_exchange_export` | `high` | Falha de escrita do pacote de exportação OU job órfão em `PROCESSING` varrido para `FAILED` (`reason: 'stale_processing'`). | Conferir storage de anexos e logs por `jobId`/`unitId`; solicitar nova exportação. | `false` |
| `ALT-006` | `dfe_poll` | `reconcile_summary` | `job.completed` (`warn`) | `high` | Desistência de consulta (`gaveUp > 0`), assinador local indisponível ≥ 1h, abandono definitivo ≥ 7d ou contingência NFC-e perto do prazo/vencida/órfã. | Verificar assinador local e portal SEFAZ/ADN para os `documentIds` informados (entrega confirmada antes de gravar marcador — lacuna 2374). | `false` |
| `ALT-007` | `dfe_poll` | `job_failed` | `job.failed` (`error`) | `critical` | Exceção no poll principal ou em fases pós-poll (`fasesFalharam`) do `DfePollScheduler`. | Inspecionar `job.failed` nos erros do server (§1.1) para a fase afetada e validar credenciais/banco. | `false` |
| `ALT-008` | `collection_charge_poll` | `reconcile_summary` | `job.completed` (`warn`) | `high` | Cobrança abandonada (`abandoned > 0`) após 4xx definitivo repetido do provedor de pagamento. | Conferir IDs abandonados no provedor (ex.: Mercado Pago) e reconciliar/reemitir cobrança. | `false` |
| `ALT-009` | `collection_charge_poll` | `job_failed` | `job.failed` (`error`) | `high` | Exceção não tratada em `CollectionChargePollScheduler.runOnce()`. | Verificar `integration.failed`, `PAYMENT_CREDENTIAL_KEYS` e disponibilidade do provedor. | `false` |
| `ALT-010` | `mp_release_report` | `job_failed` | `job.failed` (`error`) | `high` | Exceção na busca diária do relatório de liberações do Mercado Pago (`ReleaseReportService.fetchAll`). | Conferir credencial da `PaymentAccount` ativa e status da API do Mercado Pago. | `false` |
| `ALT-011` | `legal_params_recalc` | `job_failed` | `job.failed` (`error`) | `high` | Exceção ao processar `legal_parameter_recalc_jobs` pendentes após publicação/revogação de parâmetro legal. | Inspecionar fila `legal_parameter_recalc_jobs` e logs de erro para destravar o recálculo. | `false` |
| `ALT-012` | `ptax_rate` | `job_failed` | `job.failed` (`error`) | `warning` | Exceção na sincronização periódica de cotações PTAX com o BCB (`PtaxSyncService.syncClosings`). | Aguardar retry do próximo tick (30 min); se persistir em dia útil, checar acesso outbound à API do BCB. | `false` |
| `ALT-013` | `process` | `uncaught_exception` | `process.uncaught_exception` (`error`) | `critical` | Exceção não capturada no processo Node (`server.ts`), acionando `gracefulShutdown` com `exitCode = 1`. Promise rejeitada sem tratamento **não** alerta: só gera `process.unhandled_rejection` no log, e o processo continua. | Ler os erros do server (§1.1), confirmar restart do container e, se pós-deploy, avaliar rollback ao backup ([`RUNBOOK-M2-DEPLOY-SMOKE.md`](../accounting/RUNBOOK-M2-DEPLOY-SMOKE.md)). | `false` |
| `ALT-014` | `vec_orphan_sweep` | `job_failed` | `job.failed` (`error`) | `warning` | Exceção na limpeza diária de vetores órfãos em `vec0` (`VECTOR_DB_PATH`). | Verificar permissão/integridade de `/data/vectors.db`; se necessário, refazer o índice (comando em §1.1). | `false` |
| `ALT-015` | `purge_deleted_records` | `job_failed` | `job.failed` (`error`) | `high` | Falha isolada em um `step` da purga LGPD de registros soft-deleted/expirados. | Identificar o `step` no payload, corrigir bloqueio de storage/banco e aguardar o próximo ciclo. | `false` |
| `ALT-016` | `data_exchange_stale_sweep` | `job_failed` | `job.failed` (`error`) | `high` | Exceção na varredura periódica de jobs de exportação presos em `PROCESSING`. | Inspecionar `job.failed` da varredura e saúde do SQLite. | `false` |
| `ALT-017` | `subledger_redrive` | `blocked_permanent` | Persistido em `reconcile_pendings` (`alertedAt`) | `high` | Pendência determinística permanente em cancelamento/estorno de subrazão (1 alerta por captura). | Consultar pendência por `sourceType`/`sourceId`/`reasonCode`, resolver bloqueio contábil e reconciliar. | `false` |
| `ALT-018` | `proposal_expiry` | `job_failed` | `job.failed` (`error`) | `warning` | Exceção na passada que marca `EXPIRED` as propostas `PENDING` com prazo vencido. | Inspecionar `job.failed` da passada e saúde do SQLite. Proposta vencida não executa mesmo com o job parado (confirmar responde 409). | `false` |
| `ALT-019` | `teammate_turns` | `job_failed` | `job.failed` (`error`) | `warning` | Turno de teammate que falhou no worker depois da última tentativa; o turno fica `FAILED`. | Inspecionar `job.failed` de `teammate_turns` pelo `turnId`, o Redis (`REDIS_URL`) e o provedor de IA do cliente. | `false` |
| `ALT-020` | `document_processing` | `job_failed` | `job.failed` (`error`) | `warning` | Documento que falhou no worker depois da última tentativa; o documento em processamento fica `FAILED`. | Inspecionar `job.failed` de `document_processing` pelo `documentId`, o Redis (`REDIS_URL`), o diretório `DOCUMENTS_DIR` e o provedor de IA do cliente. | `false` |
| `ALT-021` | `document_maintenance` | `job_failed` | `job.failed` (`error`) | `warning` | Varredura de documentos falhou: arquivo sem job e documento esperando orçamento não voltaram à fila. | Inspecionar `job.failed` de `document_maintenance`, o Redis (`REDIS_URL`), o banco e `DOCUMENTS_DIR`. | `false` |
| `ALT-022` | `compliance_cycle` | `job_failed` | `job.failed` (`error`) | `high` | A passada inteira do calendário de obrigações falhou: nenhuma empresa foi atualizada. Falha de uma empresa só aparece em `job.completed`, no campo `failures`. | Inspecionar `job.failed` de `compliance_cycle` e a saúde do SQLite. A passada seguinte recomeça do estado gravado; até lá, prévias e avisos ficam como na última rodada. | `false` |
<<<<<<< ddb39f9a9d37a9c7a501d1847f499652232a6fa4
<<<<<<< b1084a01bcce408a5f8838cdb924aa606017162f
| `ALT-029` | `platform_mail` | `job_failed` | `job.failed` (`error`) | `high` | Exceção no ciclo que envia a fila de e-mail e fecha o que se perdeu. | Inspecionar `job.failed` de `email_delivery` e saúde do SQLite. A fila sai no ciclo seguinte; link de senha não enviado precisa ser pedido de novo. | `false` |
| `ALT-023` | `platform_mail` | `mail_credential` | Sem evento próprio | `critical` | O Google recusou o remetente: chave inválida (invalid_grant ou 401) ou app bloqueado pelo administrador do domínio (403 domainPolicy). Nenhum e-mail sai. | Se for domainPolicy, liberar o app no console do administrador do Google. Senão, gerar nova chave de renovação na caixa do remetente, atualizar PLATFORM_MAIL_REFRESH_TOKEN (e o par do cliente, se mudou) e recriar o contêiner. Link de senha não enviado precisa ser pedido de novo. | `false` |
| `ALT-024` | `platform_mail` | `mail_quota_instance` | Sem evento próprio | `warning` | Teto da instância atingido em 24 h (30 links de senha, 10 avisos de telefone, ou o total de PLATFORM_MAIL_DAILY_CAP). O link recusado não sai; o aviso de segurança espera até 48 h. | Conferir em email_messages se é pedido abusivo de link. O teto se libera sozinho pela janela de 24 h; subir PLATFORM_MAIL_DAILY_CAP só com decisão do dono. | `false` |
| `ALT-025` | `platform_mail` | `mail_quota_provider` | Sem evento próprio | `high` | O Google recusou por limite: caixa no teto (429), ritmo alto demais (403 rateLimitExceeded ou userRateLimitExceeded) ou cota do projeto (403 dailyLimitExceeded, motivo project_daily_limit no alerta). | Sem motivo no alerta: esperar a janela da caixa. Com project_daily_limit: rever a cota do projeto no console do Google. | `false` |
| `ALT-026` | `platform_mail` | `mail_not_configured` | Sem evento próprio | `high` | Há e-mail para enviar e faltam variáveis PLATFORM_MAIL_* na instância. | Definir PLATFORM_MAIL_CLIENT_ID, PLATFORM_MAIL_CLIENT_SECRET, PLATFORM_MAIL_REFRESH_TOKEN e PLATFORM_MAIL_FROM no .env da instância e recriar o contêiner. | `false` |
=======
| `ALT-030` | `cadastro_import_retention` | `job_failed` | `job.failed` (`error`) | `warning` | A limpeza da importação de cadastro falhou, inteira ou em algum job: arquivo ou dado pessoal da planilha pode ter passado do prazo (7 e 30 dias). | Inspecionar `job.failed` de `cadastro_import_retention` pelos `jobIds`, a permissão de `ATTACHMENTS_DIR` e o SQLite. O ciclo seguinte tenta de novo o que sobrou. | `false` |
>>>>>>> dev/recorte-planilha
=======
| `ALT-027` | `subledger_redrive` | `stuck_item_aged` | Persistido em `reconcile_pending_items` (`alertedAt`) | `high` | Pendência transitória da bandeja (subrazão, venda, CRM ou pacote) aberta há mais de 1 h (`SUBLEDGER_REDRIVE_ALERT_AGE_MS`): um alerta por motivo com os `sourceIds`; o mesmo item só repete 24 h depois. | Ler o motivo na bandeja; período fechado, reabrir ou decidir com o contador (o job retoma sozinho); erro isolado, corrigir a causa. | `false` |
| `ALT-028` | `subledger_redrive` | `job_failed` | `job.failed` (`error`) | `high` | Exceção na passada do re-drive do subrazão, inclusive uma das buscas que não rodou. | Inspecionar `job.failed` e `job.reconcile_item_failed` e a saúde do SQLite. Com o job parado, o preso só sai pelas rotas manuais. | `false` |
>>>>>>> dev/recorte-retomada

---

## 3. Preparação para Auto-healing (Pós-M2 / Onda 0)

Todas as regras nascem com `"autoHealEligible": false` em [`server/src/config/alertRules.json`](../../server/src/config/alertRules.json) enquanto o host VPS do gate M2 e o receptor externo da Onda 0 não estiverem provisionados. Quando habilitado após o M2, apenas regras marcadas explicitamente com `"autoHealEligible": true` poderão acionar diagnóstico ou reversão automática sob janela de confirmação e trava anti-loop.
