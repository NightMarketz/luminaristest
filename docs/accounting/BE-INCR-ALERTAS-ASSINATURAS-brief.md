# BRIEF — relatório agendado por e-mail e alerta de indicador (ALERTAS-ASSINATURAS)

> **Verdade:** hoje não existe relatório agendado nem alerta: nenhuma tabela, nenhum job, nenhuma tela (PRE-ADR, E16,
> verificado). Este BRIEF cobre os incrementos 7 (assinatura de relatório) e 8 (alerta de indicador) do
> [`PRE-ADR-ENTREGA`](../adr/PRE-ADR-ENTREGA.md). Os incrementos 9 (prazo fiscal) e 10 (orçamento) **não cabem aqui**: falta
> o dado de que dependem.
> **Risco:** o sistema passa a mandar razão, balanço e lista de vencidos para fora, sozinho. Os três pontos que mais
> pesam: o mesmo relatório chegar duas vezes; o arquivo ir para quem já perdeu o acesso; e o envio parar sem ninguém
> ver. O alerta lê qualquer indicador do cadastro de indicadores, pela porta do BRIEF vizinho (F-AA-2, respondido).

```
RESUMO PARA O DONO
O QUE MUDA:     o dono agenda um relatório contábil (os 8 da exportação) para sair por e-mail todo dia, toda semana
                ou todo mês, em planilha, CSV ou PDF. E cria alertas: "avise quando os vencidos passarem de R$ X".
POR QUÊ:        1) é o que falta para o contador e o sócio receberem o número sem pedir; 2) Odoo e ERPNext têm;
                3) incrementos 7 e 8 do PRE-ADR-ENTREGA, que você aprovou em 22/12.
VALE PARA:      só o dono cria. Recebem só o dono, os funcionários com login e o contador cadastrado da unidade
                (sua decisão de 22/12). Não existe campo para digitar e-mail solto.
COMO FICA:      antes: nada sai sozinho.  depois: hora marcada -> o sistema gera o arquivo -> envia pela caixa do
                salão -> a tela mostra cada ocorrência (entregue, pulada, não enviada e por quê).
                Quem perde o acesso para de receber na ocorrência seguinte, sem ninguém editar a assinatura.
CUSTO E RISCO:  9 PRs, todos com revisão independente. 4 tabelas novas. Nenhuma biblioteca nova.
                O que pode dar errado: mês ainda aberto sai com aviso de "números podem mudar", não fica preso.
JÁ DECIDIDO:    F-EN-4 (a) quem recebe; F-EN-5 (a) sem fila externa; até 20 assinaturas e 20 alertas por conta;
                servidor parado envia só a ocorrência mais recente.
                Envio que falha 3 vezes seguidas: avisa e segue tentando, como o Odoo (F-AA-1).
                Funcionário pode ser destinatário, com aviso na tela. O alerta lê o cadastro de indicadores,
                os de fábrica e os que você montar (F-AA-2).
VOCÊ DECIDE:    nada neste BRIEF.
```

## Contexto

Nó: [[ALERTAS-ASSINATURAS]]. Fonte: `PRE-ADR-ENTREGA.md` §5, §6, §8, §11 (texto da `main`, commit `07ed0a027`, #1754).
Este BRIEF **usa, não redefine**, três vizinhos:

| Sigla aqui | BRIEF | O que é dele |
|---|---|---|
| `V-n`, `V-PR-n` | [`BE-INCR-RECUPERAR-SENHA`](BE-INCR-RECUPERAR-SENHA-brief.md) | a porta `EmailDeliveryService.enqueue(scope, pedido, tx?)`, `EmailMessage`, modelos de mensagem |
| `EC-n`, `EC-PR-n` | [`BE-INCR-EMAIL-CONECTORES`](BE-INCR-EMAIL-CONECTORES-brief.md) | a caixa do cliente (`TENANT`), anexo, tetos, fila de 72 h, bloqueio de endereço |
| `IC-n`, `IC-PR-n` | `BE-INCR-INDICADORES-CUSTOM-brief.md` (branch `dev/brief-indicadores`, ainda fora da `main`) | o cadastro de indicadores, a porta `IndicatorSource`, as unidades de medida, a porta `IndicatorUsagePort` |
| `X-n`, `X-PR-n` | `BE-INCR-EXPORT-RELATORIOS-brief.md` (branch `dev/brief-export-relatorios`, ainda fora da `main`) | os 8 relatórios, geração fora do pedido, fila de 1 + 4, `failureCode` |

Graus: **V** = li nesta sessão · **I** = inferido do que li · **A** = assumido, não lido. Itens daqui: `AA-n`.

### Contexto fixo (formulário da `sessao-planejamento`)

- **Item a planejar:** incrementos 7 e 8 do nó `ALERTAS-ASSINATURAS` (`docs/plano/nos/ALERTAS-ASSINATURAS.md`;
  `PRE-ADR-ENTREGA.md` §11, linhas "Assinatura de relatório" e "Alerta de indicador").
- **Autorização:** campo `autorizacao` do nó. Dono, chat, 22/12/2026: "Plano agora, código depois (Recomendado)" e
  "Usuários e o contador (Recomendado)" (F-EN-4), "Aceitar as 8 (Recomendado)", item 6 (F-EN-5)
  ([[D-2026-12-22-ENTREGA-FORKS]]). Cobre a nota e o BRIEF. **Não é `executa`.** Passo 1 do formulário: a autorização
  cobre o nó inteiro; este documento planeja **menos** (2 de 4 incrementos). A divergência é declarada: o corte está em
  "Fora de escopo" e no nó.
- **Insumos lidos:** a tabela abaixo; os três BRIEFs vizinhos; o PRE-ADR da `main`.
- **Base:** a branch nasce do BRIEF de e-mail, que ainda não está na `main`. O PR só abre depois dele.
- **Vizinhos:** [[EMAIL-CONECTORES]] e [[RECUPERAR-SENHA]] (envio), [[EXPORT-RELATORIOS]] (arquivo),
  [[USUARIOS-DO-TENANT]] (funcionário e gate).

### O que existe hoje (lido nesta sessão)

| # | Fato | Onde | Grau |
|---|---|---|---|
| H1 | Agendador interno: trava no processo, não roda em teste, falha vira `job.failed` e alerta. Nove ligados no início | `server/src/jobs/ProposalExpiryScheduler.ts:37-90`; `server/src/server.ts:59-67` | V |
| H2 | Funcionário é `TenantMembership`: `status` `ACTIVE` ou `REVOKED`, `unitIds` (lista; `null` = todas) | `server/prisma/schema.prisma:4322-4342` | V |
| H3 | Contador cadastrado é `AccountingContact`: por conta e unidade, com `email`, sem login, com `deletedAt`. O comentário proíbe nome e e-mail dele em auditoria | `schema.prisma:2807-2825` | V |
| H4 | O contador **com** login existe à parte (`AccountantAssignment.accountantUserId`) e aponta para um `AccountingContact` | `schema.prisma:3197-3206` | V |
| H5 | Fuso do escopo é constante `America/Sao_Paulo`. `scopeDay` e `scopeToday` leem o dia pelo fuso do escopo, não pelo do servidor | `accounting/models/AccountingScope.ts:26`; `accounting/models/dates.ts:70-91` | V |
| H6 | `resolveAccountingScopeInternal` monta o escopo para job e **não** confere a unidade. Quem confere é o `AccountingScopeResolver` (`assertUnit`) | `accounting/models/resolveAccountingScopeInternal.ts:11-25`; `accounting/services/AccountingScopeResolver.ts:39-57` | V |
| H7 | Dos 8 relatórios, 6 pedem **uma data** (`asOf`) e 2 pedem **janela**: balancete, BP e DRE usam `asOf`; razão usa janela; os 4 novos seguem o contrato do vizinho (diário: janela; fluxo de caixa, vencidos e caixa projetado: `asOf`) | `accounting/dtos/DataExchangeDto.ts:16-19,34,78,94,140`; contrato do `X-PR-4` | V / I |
| H8 | A exportação não olha se o mês está fechado. Duas buscas no serviço (`period.*status\|CLOSED` e `AccountingPeriod`): nenhuma ocorrência | `accounting/services/DataExchangeExportService.ts` | V |
| H9 | Estados do mês: `FUTURE`, `OPEN`, `SOFT_CLOSED`, `HARD_CLOSED`, uma linha por conta, unidade, ano e mês | `schema.prisma:593-616` | V |
| H10 | Indicador do `analytics`: a resposta é uma lista de pontos `{ name, value }`. `name` é texto de tela em português ("Receita Bruta", "Crescimento da Receita (%)"); `value` é número de ponto flutuante; não há chave nem unidade | `analytics/domain/core/ProcessorRegistry.ts:26-34`; `analytics/domain/kpis/revenue/RevenueKpiProcessor.ts:519-599` | V |
| H11 | O `analytics` lê a tabela dinâmica inteira a cada cálculo, não tem unidade, e usa o fuso do cabeçalho HTTP (`user.timeZone \|\| 'UTC'`): num job cai em UTC | `analytics/services/AnalyticsResolver.ts:299-337`; `server/src/types/UserContext.ts:37-38` | V |
| H12 | Vencidos e caixa projetado já são relatórios com rota e DTO próprios, por unidade | `server/src/routes/accounting.ts:271-272`; `accounting/dtos/aging.dto.ts:29-35`; `cashForecast.dto.ts:34-39` | V |
| H13 | Funcionário não alcança `accounting` nem `analytics`. Família nova nasce fechada e o teste de inventário cobra a entrada | `server/src/middleware/tenantMemberGate.ts:8-12,34,63,66` | V |
| H14 | `User.locale` (`en` ou `pt`) e `User.email` único | `schema.prisma:21,24` | V |
| H15 | A aba da tela contábil mora no endereço (`?tab=`); a de exportação é `importacao-exportacao` | `my-app/features/accounting/AccountingView.tsx:84,182` | V |
| H16 | Conversor exato de reais para centavos em `BigInt` | `server/src/lib/decimalMoney.ts:33` | V |

### Consulta aos ERPs (skill `consulta-odoo`, feita pela sessão)

**Dúvida:** (1) relatório de mês ainda aberto: envia ou segura? (2) destinatário que perdeu acesso segue recebendo?
(3) envio que falha várias vezes: desliga ou avisa? (4) como o alerta por limite volta a disparar?
**Fonte:** (1) e (2): decisão e comportamento nossos (§1 da skill), o ERP entra só como contexto. (3): Odoo.
(4): já decidido no PRE-ADR §5.3.
**Regra adotada:** (1) envia, porque a nossa exportação já entrega mês aberto (H8); o aviso no e-mail é acréscimo desta
sessão. (2) para de receber: segue de F-EN-4 (a).
(3) continua tentando a cada ciclo e não desliga; o selo na tela e o aviso à equipe são acréscimo desta sessão.
**Sem resposta:** nenhuma.
**Contexto (não é regra):** o ERPNext manda o relatório com o filtro de data do dia, sem olhar fecho; se o envio
falha, grava o erro e tenta de novo no ciclo seguinte, para sempre (`process_auto_email_report`). O Odoo manda o resumo
a cada usuário da lista e **reduz a frequência** quando ninguém da lista entra no sistema (`_check_daily_logs`).
**Opções configuráveis:** nenhuma encontrada para os quatro pontos.
**Onde vi:** `odoo/odoo@6dcca8d` (20.0), `addons/digest/models/digest.py:30,153-170,262-263,540-560`;
`frappe/frappe@1e59ebb` (version-16), `email/doctype/auto_email_report/auto_email_report.py:98-107,271-298,342-359`.
**Busca negativa:** só os dois arquivos acima, por `active|state|except|log_error|enabled`. **Configurações e
ligações varridas:** não varri. A parte (3) foi refeita pela sessão principal em
`odoo/odoo@6f8e8e4`: `digest.py:262-268` (`except MailDeliveryException`) e `:153-170` (a data só avança depois do envio);
`varrer` em `addons/digest/`: 23 arquivos, 97 ocorrências, nenhuma desliga por falha.
**Não olhei:** `mail_mail.py` (fila do Odoo), `notification.py` além dos nomes de método.
**No Luminaris:** "usuário do sistema" do Odoo é, aqui, dono ou funcionário com `TenantMembership` ativo (H2).

## Escolhas tomadas (rotina; a sessão decidiu e declara)

1. **Corte do nó em dois.** Aqui: assinatura e alerta de indicador. Prazo fiscal espera os prazos como dado (PRE-ADR
   E17; lacuna `L-20261121-184212-4fdb`, já aberta). Orçamento espera o nó `ORCAMENTO`. O tipo de alerta é lista fechada;
   `FISCAL_DEADLINE` e `BUDGET_OVERRUN` respondem `400` até existirem, para não haver parâmetro aceito e ignorado.
2. **Destinatário é referência, nunca e-mail digitado:** `OWNER`, `MEMBER` (id do `TenantMembership`) ou
   `ACCOUNTING_CONTACT` (id do contato). O endereço é lido na hora do envio. F-EN-4 (a) vale por construção.
3. **Quem pode receber é conferido duas vezes:** ao salvar e a cada ocorrência. Funcionário revogado ou sem a unidade,
   e contato arquivado, saem daquela ocorrência com o motivo gravado. A assinatura não é editada sozinha.
4. **Um e-mail por destinatário**, chave `sub:<assinatura>:<data>:<tipo>:<id>`. Assim um não vê o endereço do outro e
   o dono pode receber texto diferente. O PRE-ADR dá `sub:<id>:<occurrenceKey>`; o prefixo e a ordem ficam.
5. **Até 10 destinatários por assinatura e por alerta.** Pior dia: 20 × 10 + 20 × 10 = 400 mensagens, abaixo do teto
   de 500 da caixa (`EC`, escolha 10). Se bater, a porta segura a mensagem; não recusa.
6. **A ocorrência e o avanço de `nextRunAt` são uma transação só.** O PRE-ADR avança no fim (passo 5). Aqui o resto do
   trabalho mora na linha `SubscriptionRun`, e a varredura retoma por ela. Sem isso a assinatura seria relida a cada ciclo.
7. **No máximo uma ocorrência por assinatura por dia local.** Mudar a hora depois de o dia já ter rodado não gera outra.
8. **Uma geração de arquivo por vez para todas as assinaturas.** O agendador só pede o próximo arquivo quando o seu
   anterior terminou. As assinaturas ocupam 1 das 5 vagas de cada fila do vizinho; as outras 4 ficam para as pessoas.
   Fecha `L-20261222-173217-7d26`.
9. **Fila cheia (`409 EXPORT_QUEUE_FULL`) não é falha:** a ocorrência espera e tenta no ciclo seguinte, sem gastar
   tentativa. Passadas 6 horas sem conseguir gerar, vira "não enviada", com motivo.
10. **Ciclo de 60 s** (o PRE-ADR diz 5 minutos). Com 5 minutos e uma geração por vez, 20 assinaturas levariam mais de
    3 horas. Sem nada vencido, o ciclo faz no máximo 3 leituras.
11. **Servidor parado:** envia só a ocorrência mais recente; as outras viram um número (`missedCount`) nela. O PRE-ADR
    diz "registra as outras como puladas"; uma linha por ocorrência perdida seria a rajada que ele quer evitar.
12. **Período do relatório:** os 4 do PRE-ADR valem para os relatórios de janela. Para os 6 de data única (H7) entram
    `FIM_DO_MES_ANTERIOR`, `ONTEM` e `DIA_DO_ENVIO`. Regra de janela num relatório de data responde `400`.
13. **Dia do mês de 1 a 28.** Dia 29, 30 e 31 não existem em todo mês.
14. **Mês aberto envia, com aviso** no corpo do e-mail e na tela ("o período ainda não foi fechado; os números podem
    mudar"). Ver a consulta acima.
15. **Balanço inválido não sai:** o vizinho falha o job com `report_invalid` (`X`, escolha 14); a ocorrência fica "não
    enviada" com esse motivo.
16. **Caixa caída também não enfileira.** A porta aceita mensagem com a caixa `BROKEN` e a guarda por 72 h. Para dado
    contábil isso é ruim: sairia dias depois, para uma lista conferida dias antes. A ocorrência vira "não enviada:
    caixa caída". O PRE-ADR diz isso para "sem caixa ligada"; estendi.
17. **Quem perde o acesso com a mensagem ainda na fila:** o ciclo confere de novo e cancela a mensagem `QUEUED` daquele
    destinatário. Janela que sobra: até 60 s, mais um envio já em curso.
18. **O corpo do e-mail não traz número do relatório.** Traz relatório, unidade, período, data de geração e linhas.
    O número vai só no anexo.
19. **`sendOnlyIfData` olha as linhas do job.** Relatório que sempre tem linha de estrutura recusa a opção (AA-4).
20. **Alerta avalia uma vez por dia local, a partir das 06:00.** Dispara ao cruzar; a primeira avaliação já fora do
    limite também dispara, uma vez. Editar limite ou sentido rearma o alerta.
21. **Sem trilha para o que o sistema faz sozinho.** `SubscriptionRun` e `AlertEvent` são o histórico. A trilha
    (`AuditService`) registra o que uma pessoa fez: criar, editar, ligar, desligar, apagar. Sem e-mail em claro (H3).
22. **Textos da tela em `common.json`**, sem namespace novo, como o vizinho.
23. **Limite contado na mesma instrução que grava** (20 ativas): `INSERT … SELECT … WHERE (SELECT COUNT(*) …) < 20`.
    Vale ao criar e ao ligar.
24. **Contratos do alerta nascem no PR do alerta** (AA-PR-6), não no PR-0: importam a porta do vizinho (`IC-5`).
25. **O alerta guarda a unidade de medida do indicador** no momento em que é criado. O limite fica na escala dela
    (`IC`, escolha 7: dinheiro em centavos, percentual em centésimos de ponto, quantidade em milésimos). Se a leitura
    voltar com outra unidade, o alerta **não compara**: vai direto a "precisa de atenção", com motivo `unit_changed`.
    Comparar 1234 (12,34%) com um limite em centavos daria alerta falso.
26. **Sem dado não dispara.** Leitura com `empty: true` marca o dia como avaliado, não muda `lastState` e não conta
    como falha. Num alerta "abaixo de", um zero de tabela vazia dispararia à toa.
27. **O painel de indicadores como relatório agendado entra pelo `IC-PR-8`**, não aqui: o tipo
    `EXPORT_INDICATOR_PANEL` só existe depois dele, e ele depende do AA-PR-3. Lá entram a linha `AS_OF` na tabela de
    modos, o parâmetro `indicatorKeys` e a coluna. Até lá o tipo responde `400` (critério 41).

## Checklist numerado (um commit por item, id no título)

### AA-PR-0 — contrato da assinatura (só DTO e funções puras)

- **AA-1. `ReportSubscriptionDto.ts`:** entrada, resposta, ocorrência e destinatário (esboço abaixo), `.strict()`.
  Listas fechadas de estado, motivo e resultado por destinatário. Snapshot de DTO.
- **AA-2. `resolvePeriod(regra, modo, diaDaOcorrencia)`** → `{ periodStart, periodEnd }`, `{ asOf }` ou
  `{ emptyWindow: true }`. Só datas escritas (`AAAA-MM-DD`); nenhum `Date` em UTC no meio.
- **AA-3. `nextOccurrence(agenda, depoisDe, fuso)` e `latestOccurrence(agenda, ate, fuso)`:** calculam primeiro o dia
  local e depois o instante. Recebem o fuso por parâmetro (H5). Nada lê o fuso do processo.
- **AA-4. `REPORT_PERIOD_MODE`** (relatório → `WINDOW` ou `AS_OF`) e `ALWAYS_HAS_ROWS`. O implementador confere cada
  relatório com o banco vazio e põe em `ALWAYS_HAS_ROWS` os que gravam linhas mesmo assim; a evidência vai no PR.

### AA-PR-1 — dado e cadastro da assinatura (sem rota)

- **AA-5. Models `ReportSubscription` e `SubscriptionRun`** e migration aditiva. `ReportSubscription` tem
  soft-delete; `SubscriptionRun` não (o `@@unique` é a trava).
- **AA-6. Repositórios** com interface e Factory. Toda mudança de estado da ocorrência é `UPDATE` condicional
  (`WHERE id = ? AND status = ?`) que devolve "mudou ou não".
- **AA-7. `AlertsPolicy.canManage(scope)`:** só o dono da conta.
- **AA-8. `RecipientResolver.resolve(scope, refs)`** → por referência: `{ elegivel, endereco, idioma, motivo }`.
  `OWNER`: o dono. `MEMBER`: `ACTIVE` e com a unidade (H2). `ACCOUNTING_CONTACT`: da mesma conta e unidade, não
  arquivado (H3); idioma `pt`. Lê pelos repositórios que já existem, sem `prisma.*` no serviço.
- **AA-9. `ReportSubscriptionService`:** criar, editar (com `version`), ligar, desligar, apagar, listar, ler. Na
  ordem: permissão → unidade pelo `AccountingScopeResolver` (H6) → destinatários (AA-8; inelegível: `400
  recipient_not_allowed`) → o pedido de exportação montado para hoje passa no `ExportRequestSchema` do vizinho (o que ele
  recusa, a assinatura recusa: `400 subscription_report_invalid`) → limite (escolha 23). `nextRunAt` por AA-3.
  Desligar zera `nextRunAt`; ligar recalcula a partir de agora, sem recuperar o que passou.

### AA-PR-2 — gerar o arquivo (serviço, sem agendador ligado)

- **AA-10. `SubscriptionRunService.openDue(agora)`:** para cada assinatura ligada com `nextRunAt <= agora` (até 50
  por ciclo), numa transação: insere a ocorrência `PENDING` do dia mais recente (AA-3), com período congelado (AA-2),
  `missedCount`, `generationDeadlineAt = agora + 6 h` e `expiresAt = agora + 96 h`; avança `nextRunAt` com
  `WHERE nextRunAt = <valor lido>`. Chave repetida (P2002, e só ele): não insere e avança. Janela vazia:
  nasce `SKIPPED empty_window`.
- **AA-11. `startOne()`:** se **nenhuma** ocorrência está `GENERATING`, assume a `PENDING` mais antiga
  (`PENDING → GENERATING`) e chama `DataExchangeExportService.export` com o escopo do dono, conferido pelo resolver
  (H6). Grava `exportJobId`. Recusas, cada uma pelo erro próprio (nunca `catch` largo): fila cheia → volta a `PENDING`
  com `waitReason`, sem contar tentativa; unidade apagada → `NOT_SENT unit_unavailable`; permissão → `NOT_SENT
  permission_denied`; validação → `NOT_SENT export_failed`. Assinatura desligada ou apagada: `SKIPPED
  subscription_disabled`, sem gerar.
- **AA-12. `advanceGenerating()`:** lê o job. `EXPORTED` → `GENERATED`, copiando `sizeBytes` e linhas.
  `FAILED` com `server_restarted`, `stale_processing`, `timeout` ou `internal_error` → volta a `PENDING` e soma
  `genAttempts`; na 3ª, `NOT_SENT export_failed`. `FAILED` com `report_invalid`, `export_too_large` ou
  `export_too_large_for_pdf` → `NOT_SENT` com o mesmo motivo, na hora. `GENERATING` sem `exportJobId` há mais de 2
  minutos (caiu entre assumir e gravar) → volta a `PENDING` e soma tentativa.
- **AA-13. Fecho por prazo:** `PENDING` ou `GENERATING` depois de `generationDeadlineAt` → `NOT_SENT
  export_queue_timeout`.

### AA-PR-3 — entregar, fechar e ligar o agendador

- **AA-14. Leitura e cancelamento na porta** (acréscimo ao serviço do vizinho, sem mudar o contrato dele):
  `findByIds(scope, ids)` e `cancelQueued(scope, ids, motivo)` (`UPDATE … SET status='CANCELLED' WHERE status='QUEUED'`).
  Se o vizinho já trouxer equivalente, use o dele e apague este item.
- **AA-15. Modelos de mensagem** `report_subscription`, `report_subscription_too_large_owner`,
  `report_subscription_too_large_other`, em pt e en, com a linha de período aberto. Sem número do relatório.
- **AA-16. `deliver(run)`**, numa transação: `GENERATED → ENQUEUED` condicional; sem linhas e `sendOnlyIfData` →
  `SKIPPED no_data`; caixa sem ligação ou `BROKEN` → `NOT_SENT mailbox_not_connected` ou `mailbox_broken`; resolve os
  destinatários (AA-8); nenhum elegível → `NOT_SENT no_recipient`; marca `periodOpen` (H9: o mês da data final não
  está `SOFT_CLOSED` nem `HARD_CLOSED`); `enqueue(scope, pedido, tx)` por destinatário, com `REPORT_SUBSCRIPTION`,
  `TENANT` e a chave da escolha 4. Arquivo acima de 5 242 880 bytes: sem anexo; o dono recebe o modelo com o link
  `…/accounting?tab=importacao-exportacao` (H15), **mesmo que não esteja na lista**; os outros recebem o modelo sem
  link e ficam `SUMMARY_ONLY`.
- **AA-17. `closeEnqueued()`:** lê as mensagens (AA-14). Destinatário que deixou de ser elegível e ainda está
  `QUEUED`: cancela. Todas terminadas, ou passou `expiresAt`: fecha em `DELIVERED` (todas `SENT`), `PARTIAL` ou
  `NOT_SENT` (`mail_failed` ou `mail_expired`), gravando o resultado por destinatário. `GENERATED` depois de
  `expiresAt` → `NOT_SENT mail_expired`.
- **AA-18. Contagem de falhas**, na transação do fecho: `NOT_SENT` soma 1 em `consecutiveFailures` (uma instrução);
  `DELIVERED` e `PARTIAL` zeram e limpam `attentionSince`; `SKIPPED` não mexe. Depois,
  `UPDATE … SET attentionSince = agora WHERE consecutiveFailures >= 3 AND attentionSince IS NULL`. O alerta da equipe
  (fonte `report_subscription`, evento `three_failures`) sai no ciclo, para toda linha com `attentionSince` e sem
  `attentionAlertedAt`, que é gravado depois do envio.
- **AA-19. `ReportSubscriptionScheduler`** (molde H1), ciclo de 60 s, ligado em `server.ts`. Ordem do ciclo:
  AA-10 → AA-12 → AA-13 → AA-16 → AA-17 → AA-11. Eventos de log `subscription.run.*` em `logEvents.ts`, sem endereço.

### AA-PR-4 — rotas da assinatura

- **AA-20. Controller e rotas** `/api/alerts/subscriptions…` e `/api/alerts/recipients` (tabela no contrato). DTO na
  entrada e na saída. Erro de negócio é `400`, `404` ou `409`; nunca `401`.
- **AA-21. Gate:** `dono('alerts')` em `MEMBER_GATE_TABLE` (H13); o teste de inventário passa a exigir.
- **AA-22. OpenAPI:** `routes/docs/alerts.paths.ts`, registro em `docs.paths.ts`, contagem do guard (+9),
  `openapi.json` regenerado.
- **AA-23. Trilha:** `alerts.subscription.created`, `.updated`, `.enabled`, `.disabled`, `.deleted` em
  `auditCanonical.ts`, com id, relatório, formato, frequência e a contagem de destinatários por tipo.

### AA-PR-5 — tela de relatórios agendados

- **AA-24. Serviço da tela** `my-app/lib/services/alerts.service.ts`, tipado pelos DTOs.
- **AA-25. Página `/settings/alerts`** (`withAuth`), aba "Relatórios agendados": lista com relatório, unidade,
  frequência, próxima ocorrência, última ocorrência e selo "precisa de atenção". Quatro estados: vazio (com o botão
  de criar), carregando, erro com "tentar de novo", sem permissão (403 do gate: "só o dono da conta configura"). Item
  no menu do usuário, ao lado de "E-mail da empresa".
- **AA-26. Formulário** de criar e editar: unidade, relatório, formato, período (só as regras do modo do relatório),
  frequência, dia, hora, destinatários (lista de `GET /recipients`; ao marcar funcionário, o texto "esta pessoa não vê
  a contabilidade no sistema e vai receber o arquivo por e-mail"), "enviar só se houver dado" (desabilitado nos
  relatórios de `ALWAYS_HAS_ROWS`). Sem caixa ligada: aviso com link para `/settings/email`; salvar continua possível.
- **AA-27. Histórico da assinatura:** últimas 30 ocorrências, com estado, motivo em texto, período, "mês aberto",
  ocorrências puladas e o resultado por destinatário ("removido: perdeu o acesso", "arquivo grande: só o resumo").
- **AA-28. Textos** em `common.json`, pt e en: um por motivo e por resultado das listas fechadas, mais um genérico
  para código desconhecido.

### AA-PR-6 — alerta: dado, avaliação e disparo (depois do `IC-PR-1`)

- **AA-29. `DataAlertDto.ts`**, com snapshot. A porta `IndicatorSource` é a do vizinho (`IC-5`, `getIndicatorSource()`
  da fábrica, `IC-12`): este PR importa, não declara outra. O alerta aceita **qualquer** chave que `list(scope)`
  devolve, de fábrica (`fab.*`) ou do dono. Chave fora da lista: `400 alert_indicator_not_found`.
- **AA-30. Uso do indicador:** `DataAlertUsage` implementa o `IndicatorUsagePort` do vizinho (`IC-16`): devolve os
  alertas não apagados que usam a chave, lendo na transação recebida. O registro na fábrica entra aqui se o `IC-PR-2`
  já estiver na `main`; senão, no AA-PR-7, que passa a exigi-lo.
- **AA-31. Models `DataAlert` (soft-delete) e `AlertEvent` (`@@unique([alertId, firedKey])`)**, migration,
  repositórios, `DataAlertService` (CRUD com as regras de AA-9: permissão, unidade, destinatários, limite de 20). Ao criar e ao
  trocar de indicador, grava a `unit` lida de `list(scope)`; `thresholdMinor` é inteiro na escala dela.
- **AA-32. `evaluateDue(agora)`:** alertas ligados com `lastEvaluatedKey` menor que hoje, depois das 06:00 locais e de
  `nextEvalAfter`. Lê o valor **fora** da transação. Unidade diferente da gravada: escolha 25, sem comparar. `empty:
  true`: grava só `lastEvaluatedKey` e `lastEvalNote = empty` (escolha 26). Com valor, numa transação: `UPDATE DataAlert SET lastEvaluatedKey =
  hoje, lastState, lastValueMinor, evalFailures = 0 WHERE id = ? AND (lastEvaluatedKey IS NULL OR lastEvaluatedKey <
  hoje)`; mudou e cruzou para fora → insere `AlertEvent` (`kpi:<alerta>:<hoje>`) e enfileira um e-mail por destinatário
  elegível (`DATA_ALERT`, chave `kpi:<alerta>:<hoje>:<tipo>:<id>`). Sem caixa viva: o evento é gravado com
  `mailResult` e nada é enfileirado.
- **AA-33. Falha de leitura (`unavailable`, qualquer motivo do vizinho):** grava o motivo em `lastEvalNote`; não muda `lastState` nem `lastEvaluatedKey`; soma `evalFailures` e marca `nextEvalAfter
  = agora + 30 min`. Na 3ª seguida: `attentionSince` e um alerta da equipe, pelo molde de AA-18.
- **AA-34. Modelo de mensagem `data_alert`** (pt e en) e o passo `evaluateDue` no fim do ciclo de AA-19.

### AA-PR-7 — rotas do alerta

- **AA-35. Rotas** `/api/alerts/rules…` e `/api/alerts/indicators`, OpenAPI (+9) e trilha `alerts.rule.*` (5 eventos).
  A família já está no gate (AA-21).

### AA-PR-8 — tela de alertas

- **AA-36. Aba "Alertas"** em `/settings/alerts`: lista (indicador, sentido, limite **com a unidade**, valor de hoje, estado, "precisa
  de atenção"), formulário (o valor atual aparece ao escolher o indicador) e histórico de disparos, que funciona sem
  caixa ligada. Os mesmos quatro estados de AA-25. Textos em pt e en.

## Critérios de aceite (DoR)

**Caminho feliz e regras**

1. **Dado** uma assinatura diária de balancete em PDF às 07:00 para o dono e o contador, com a caixa ligada, **quando**
   o relógio chega a 07:00 no fuso do escopo e o agendador roda, **então** existe uma ocorrência com a data local do
   dia, um job `EXPORTED`, duas mensagens `REPORT_SUBSCRIPTION` com o anexo e `nextRunAt` é 07:00 do dia seguinte —
   *Verificação:* `integration` (`subscriptionRun.integration.test.ts`).
2. **Dado** a ocorrência do critério 1 já entregue, **quando** o agendador roda mais 10 vezes no mesmo dia, **então**
   continua existindo uma ocorrência, um job e duas mensagens — *Verificação:* `integration`.
3. **Dado** duas chamadas de `deliver` para a mesma ocorrência ao mesmo tempo, **quando** as duas terminam, **então**
   uma mudou a linha e enfileirou, a outra não fez nada, e há uma mensagem por destinatário — *Verificação:*
   `integration`.
4. **Dado** uma assinatura de DRE com a regra `FIM_DO_MES_ANTERIOR`, **quando** roda em 05/03/2027, **então** o job é
   pedido com `asOf = 2027-02-28` — *Verificação:* `unit` (`resolvePeriod`).
5. **Dado** uma assinatura de diário com `MES_ATUAL_ATE_ONTEM`, **quando** roda no dia 1º, **então** a ocorrência
   nasce `SKIPPED empty_window`, sem job e sem e-mail — *Verificação:* `unit` + `integration`.
6. **Dado** um alerta sobre `fab.receber_vencido`, "acima de R$ 1.000,00", com valor de ontem R$ 900,00, **quando** a avaliação
   de hoje lê R$ 1.200,00, **então** há um `AlertEvent`, uma mensagem `DATA_ALERT` por destinatário e `lastState` é
   `OUTSIDE`; **quando** amanhã lê R$ 1.500,00, **então** nada novo é gravado nem enviado — *Verificação:*
   `integration` (`dataAlert.integration.test.ts`).
7. **Dado** o alerta do critério 6 em `OUTSIDE`, **quando** o valor volta a R$ 800,00 e depois sobe a R$ 1.100,00,
   **então** há um segundo `AlertEvent`, com outra data — *Verificação:* `integration`.

**Bordas**

8. **Fila cheia.** **Dado** 6 assinaturas em PDF vencidas no mesmo minuto, **quando** o agendador roda até todas
   fecharem, **então** as 6 foram entregues **uma vez cada**, nunca houve mais de uma ocorrência `GENERATING` e
   nenhum pedido das assinaturas recebeu `409` — *Verificação:* `integration`, com o `ExportJobRunner` real (fecha
   `L-20261222-173217-7d26`).
9. **Fila cheia por pessoas.** **Dado** a fila de PDF com 1 gerando e 4 esperando, pedidos pela tela, **quando** o
   agendador tenta gerar uma ocorrência, **então** ela continua `PENDING` com `waitReason = export_queue_full`,
   `genAttempts` não muda, e no ciclo em que a fila tem vaga ela é gerada e entregue uma vez — *Verificação:*
   `integration`.
10. **Fila que nunca abre.** **Dado** uma ocorrência `PENDING` há mais de 6 horas, **quando** o agendador roda,
    **então** ela vira `NOT_SENT export_queue_timeout` e a tela mostra o motivo — *Verificação:* `integration`
    (relógio falso).
11. **Servidor reiniciado na geração.** **Dado** uma ocorrência `GENERATING` cujo job virou `FAILED
    server_restarted`, **quando** o agendador roda, **então** ela volta a `PENDING`, gera de novo e é entregue uma vez;
    na 3ª falha seguida vira `NOT_SENT export_failed` — *Verificação:* `integration`.
12. **Queda entre assumir e gravar o job.** **Dado** uma ocorrência `GENERATING` sem `exportJobId` há 3 minutos,
    **quando** o agendador roda, **então** ela volta a `PENDING` com `genAttempts` somado — *Verificação:* `unit`.
13. **Queda antes de enfileirar.** **Dado** uma ocorrência `GENERATED` e uma falha lançada no meio de `deliver`,
    **quando** o agendador roda de novo, **então** a ocorrência é entregue e existe uma mensagem por destinatário
    (a transação anterior não deixou nenhuma) — *Verificação:* `integration`.
14. **Perdeu o acesso.** **Dado** uma assinatura da unidade A para o funcionário F, **quando** o dono revoga F (ou
    tira a unidade A de F) e chega a ocorrência seguinte, **então** F não recebe, os outros recebem, o histórico mostra
    F como `DROPPED` com `member_revoked` (ou `member_lost_unit`) e a assinatura não foi alterada — *Verificação:*
    `integration`.
15. **Perdeu o acesso com a mensagem na fila.** **Dado** uma mensagem `QUEUED` para F, **quando** F é revogado e o
    agendador roda, **então** a mensagem de F está `CANCELLED` e as dos outros não mudaram — *Verificação:*
    `integration`.
16. **Contador sem login.** **Dado** um `AccountingContact` da unidade, sem usuário, **quando** é destinatário,
    **então** recebe o e-mail em `pt` com o anexo; **quando** o contato é arquivado, **então** a ocorrência seguinte o
    marca `DROPPED contact_archived` — *Verificação:* `integration`.
17. **Arquivo grande.** **Dado** um arquivo de 5 242 881 bytes e destinatários dono, funcionário e contador,
    **quando** a ocorrência é entregue, **então** nenhuma mensagem tem anexo, só a do dono traz link, e funcionário e
    contador ficam `SUMMARY_ONLY`; com o dono fora da lista, ele recebe o aviso assim mesmo — *Verificação:*
    `integration` + `unit` (modelos).
18. **Relatório vazio.** **Dado** um job com 0 linhas, **quando** `sendOnlyIfData` é verdadeiro, **então** a
    ocorrência vira `SKIPPED no_data`, sem e-mail, e `consecutiveFailures` não muda; **quando** é falso, **então** o
    e-mail sai com o arquivo — *Verificação:* `integration`.
19. **Opção que não se aplica.** **Dado** um relatório de `ALWAYS_HAS_ROWS`, **quando** o pedido traz
    `sendOnlyIfData: true`, **então** a resposta é `400` — *Verificação:* `unit` (DTO).
20. **Mês sem fechar.** **Dado** fevereiro em `OPEN`, **quando** sai o balancete de `FIM_DO_MES_ANTERIOR` em 05/03,
    **então** o e-mail sai, o corpo traz a linha de período aberto e a ocorrência grava `periodOpen = true`; com
    fevereiro `HARD_CLOSED`, a linha não aparece — *Verificação:* `integration` + `unit` (modelo).
21. **Três falhas seguidas.** **Dado** uma assinatura diária e a caixa desligada, **quando** três ocorrências seguidas
    fecham `NOT_SENT`, **então** `attentionSince` é gravado na terceira, **um** alerta da equipe é enviado e a tela
    mostra "precisa de atenção"; na quarta falha não há outro alerta; na primeira entrega o selo some —
    *Verificação:* `integration`.
22. **Fuso do servidor.** **Dado** a mesma assinatura e o mesmo instante, **quando** o teste roda com `TZ=UTC` e com
    `TZ=Asia/Tokyo`, **então** `nextRunAt` e `occurrenceKey` são iguais nos dois — *Verificação:* `unit`, dois
    processos.
23. **Relógio que volta.** **Dado** a ocorrência de hoje já criada, **quando** o relógio do servidor volta 2 horas e o
    agendador roda, **então** nenhuma ocorrência nova nasce e nenhum e-mail sai — *Verificação:* `integration`.
24. **Servidor parado 5 dias.** **Dado** uma assinatura diária e 5 ocorrências perdidas, **quando** o servidor volta,
    **então** nasce uma ocorrência, a do dia mais recente, com `missedCount = 4`, e sai um e-mail por destinatário —
    *Verificação:* `integration`.
25. **Hora editada no mesmo dia.** **Dado** a ocorrência de hoje entregue às 07:00, **quando** o dono muda a hora para
    18:00, **então** às 18:00 nada é enviado e `nextRunAt` é 18:00 de amanhã — *Verificação:* `integration`.
26. **Caixa caída.** **Dado** a caixa `BROKEN`, **quando** a ocorrência chega a `deliver`, **então** vira `NOT_SENT
    mailbox_broken` e nenhuma `EmailMessage` é criada — *Verificação:* `integration`.
27. **Limite, dois ao mesmo tempo.** **Dado** 19 assinaturas ativas, **quando** dois pedidos de criação chegam
    juntos, **então** um responde `201` e o outro `409 SUBSCRIPTION_LIMIT_REACHED`, e há 20 — *Verificação:*
    `integration`.
28. **Edição concorrente.** **Dado** dois `PUT` com a mesma `version`, **quando** os dois terminam, **então** um vale
    e o outro responde `409 SUBSCRIPTION_VERSION_CONFLICT` — *Verificação:* `integration`.
29. **Destinatário de fora.** **Dado** um `MEMBER` de outra conta, um contato de outra unidade ou um funcionário
    revogado, **quando** entra no pedido, **então** a resposta é `400 recipient_not_allowed` e nada é gravado; o DTO
    não aceita campo de e-mail — *Verificação:* `integration` + `unit`.
30. **Permissão.** **Dado** um funcionário, **quando** chama qualquer rota de `/api/alerts`, **então** recebe `403`
    do gate; **dado** o dono de outra conta, **quando** pede o id de uma assinatura alheia, **então** recebe `404` —
    *Verificação:* `integration` + inventário do gate.
31. **Assinatura desligada no meio.** **Dado** uma ocorrência `PENDING` e a assinatura desligada, **quando** o
    agendador roda, **então** ela vira `SKIPPED subscription_disabled`, sem job — *Verificação:* `integration`.
32. **Alerta sem caixa.** **Dado** a caixa desligada, **quando** o alerta cruza o limite, **então** o `AlertEvent`
    existe com `mailResult = mailbox_not_connected`, o histórico mostra e nenhuma mensagem é criada — *Verificação:*
    `integration`.
33. **Alerta que não consegue ler.** **Dado** a fonte respondendo `unavailable`, **quando** a avaliação roda,
    **então** `lastState` e `lastEvaluatedKey` não mudam e a próxima tentativa é em 30 minutos; na 3ª seguida há
    `attentionSince` e um alerta da equipe — *Verificação:* `integration`.
34. **Alerta avaliado por dois ciclos juntos.** **Dado** duas avaliações do mesmo alerta ao mesmo tempo, **quando**
    as duas terminam, **então** há um `AlertEvent` e uma mensagem por destinatário — *Verificação:* `integration`.
35. **Tipo ainda não entregue.** **Dado** `type: 'FISCAL_DEADLINE'` ou `'BUDGET_OVERRUN'`, **quando** o pedido chega,
    **então** a resposta é `400` — *Verificação:* `unit` (DTO).
36. **Indicador criado pelo dono.** **Dado** um indicador do dono em `PERCENT` e um alerta "abaixo de 30,00%"
    (`thresholdMinor = 3000`), **quando** a leitura de hoje devolve `2500n`, **então** há um `AlertEvent` com valor
    2500 e limite 3000, e o e-mail e a tela mostram "25,00%" — *Verificação:* `integration` + `vitest`.
37. **Indicador apagado com alerta ligado.** **Dado** um alerta não apagado sobre a chave K, **quando** o vizinho
    pergunta `usages(dono, K, tx)`, **então** recebe `[{ kind: 'alert', name }]` (o que faz o `DELETE` dele responder
    `409 INDICATOR_IN_USE`); com o alerta apagado, recebe lista vazia — *Verificação:* `integration`.
38. **Indicador que sumiu assim mesmo.** **Dado** a leitura devolvendo `unavailable: 'indicator_not_found'`,
    **quando** a avaliação roda 3 vezes, **então** nenhum `AlertEvent` nasce, o alerta tem `attentionSince` e a tela
    mostra "o indicador não existe mais" — *Verificação:* `integration`.
39. **Indicador que mudou de unidade.** **Dado** um alerta criado com `unit = MONEY`, **quando** a leitura devolve
    `unit: 'PERCENT'`, **então** nada é comparado, nenhum `AlertEvent` nasce, `lastState` não muda e o alerta vai a
    "precisa de atenção" com `unit_changed` na primeira leitura; salvar o alerta de novo grava a unidade nova e rearma —
    *Verificação:* `integration`.
40. **Indicador sem dado.** **Dado** um alerta "abaixo de R$ 500,00" em `INSIDE`, **quando** a leitura devolve
    `{ valueMinor: 0n, empty: true }`, **então** nenhum `AlertEvent` nasce, `lastState` segue `INSIDE`, `evalFailures`
    não muda, o dia fica avaliado e a tela mostra "sem dado hoje" — *Verificação:* `integration`.
41. **Painel de indicadores antes do `IC-PR-8`.** **Dado** `reportKind: 'EXPORT_INDICATOR_PANEL'`, **quando** o
    pedido de assinatura chega, **então** a resposta é `400` — *Verificação:* `unit` (DTO).

**Tela**

- [ ] As duas abas mostram vazio, carregando, erro com "tentar de novo" e sem permissão — *Verificação:* `vitest`
- [ ] Em 375 px, com o formulário aberto, `document.documentElement.scrollWidth <= 375` — *Verificação:* script
  Playwright contra o build de produção, saída JSON
- [ ] Só com teclado: Tab percorre lista e formulário na ordem visual, Enter salva, Esc fecha o formulário e devolve o
  foco ao botão que o abriu — *Verificação:* `vitest`
- [ ] Toda chave de texto nova existe em `pt` e em `en`; motivo desconhecido cai no texto genérico — *Verificação:*
  teste de paridade i18n que já existe + `vitest`
- [ ] O seletor de período só oferece as regras do modo do relatório escolhido — *Verificação:* `vitest`
- [ ] Sem caixa ligada, a tela mostra o aviso com link para `/settings/email` e deixa salvar — *Verificação:* `vitest`

- [ ] **Não funcional:** (a) 20 assinaturas em PDF vencidas no mesmo minuto ficam todas `ENQUEUED` em no máximo 60
  ciclos do agendador (60 minutos); (b) ciclo sem nada vencido faz no máximo 3 leituras no banco; (c) com 20
  assinaturas e 1 000 ocorrências, 20 chamadas seguidas de `GET /api/alerts/subscriptions`, p95 (19º valor) ≤ 500 ms,
  build de produção (destino §14) — *Verificação:* `integration` (contagem de ciclos e de consultas) e script de medição
  com JSON no PR

## Bordas, por contrato

| Borda | Cadastro (assinatura e alerta) | Ocorrência da assinatura | Avaliação do alerta |
|---|---|---|---|
| Dado antigo | não há; tabelas novas | job antigo sem `failureCode`: lido como falha que tenta de novo | não há |
| Repetição | 2º `enable` ou `disable`: `200`, sem mudança; 2º `DELETE`: `404` | chave única por (assinatura, dia); e-mail por chave | chave única por (alerta, dia) |
| Concorrência | `version`; limite na mesma instrução | todo passo é `UPDATE` condicional; resto de execução anterior é retomado pela linha | o `UPDATE` do dia decide quem dispara |
| Uso errado | campo desconhecido, regra fora do modo, dia fora de 1 a 28: `400`; id inexistente ou de outra conta: `404` | — | indicador fora da lista: `400` |
| Quem pode | só o dono (gate e policy) | o sistema, com o escopo do dono, unidade conferida | o sistema |
| Contagem | 20 ativas por conta, cada tipo; conta ligadas e não apagadas; libera ao desligar ou apagar. 10 destinatários | 3 tentativas de geração por ocorrência; 3 `NOT_SENT` seguidas para "atenção"; zera na primeira entrega | 3 falhas de leitura seguidas; zera na primeira leitura |
| Limite que recusa | todos recusam | 6 h para gerar e 96 h para o e-mail **fecham** a ocorrência; fila cheia **segura** | 06:00 e 30 min **seguram** |
| Efeito ao lado | trilha `alerts.*` | `SubscriptionRun`, `AccountingDataExchangeJob` e arquivo (do vizinho; aparece em "Exportações recentes" do dono), `EmailMessage`, alerta da equipe | `AlertEvent`, `EmailMessage`, alerta da equipe |
| Formato gravado | `recipients`: JSON `[{ kind, id }]`; `localTime`: `HH:mm` | `occurrenceKey`: `AAAA-MM-DD` local; datas do período como texto; chave `sub:<assinatura>:<dia>:<tipo>:<id>` | `firedKey`: `kpi:<alerta>:<dia>`; valor e limite em `BigInt` de centavos |

**Se cair entre os passos**

| Cai… | Fica | Quem retoma, e por que não envia duas vezes |
|---|---|---|
| ao abrir a ocorrência | nada (transação: linha e `nextRunAt` juntos) | o ciclo seguinte abre |
| depois de assumir, antes de pedir o arquivo | `GENERATING` sem job | AA-12, em 2 minutos, devolve a `PENDING` |
| depois de o job nascer, antes de gravar o id | `GENERATING` sem job, e um job órfão | AA-12 devolve a `PENDING` e gera outro; o órfão é um arquivo a mais na lista do dono, sem e-mail |
| durante a geração (servidor reinicia) | job `FAILED server_restarted` (`X-3.1`) | AA-12 tenta de novo, até 3 vezes |
| com o arquivo pronto, antes de enfileirar | `GENERATED` | AA-16 no ciclo seguinte; a transação anterior não deixou mensagem |
| no meio de enfileirar | nada (transação única: estado e todas as mensagens) | AA-16 de novo; se alguma chave já existisse, a porta responderia `DUPLICATE` |
| depois de enfileirar | `ENQUEUED` | a porta envia (do vizinho: `SENDING` preso vira `UNCERTAIN` e **não** é reenviado sozinho); AA-17 fecha em até 96 h |
| ao fechar | nada (transação: estado, contagem, atenção) | AA-17 no ciclo seguinte. O alerta da equipe sai depois do commit; se cair ali, o ciclo seguinte acha `attentionSince` sem `attentionAlertedAt` e envia (pode repetir o alerta à equipe, nunca ao cliente) |
| na avaliação do alerta, antes da transação | nada gravado | o ciclo seguinte lê de novo |

O passo que pode recusar vem antes: permissão, unidade e fila são conferidas antes de existir job; caixa e
destinatários, antes de existir mensagem.

## Contratos (esboço)

```prisma
model ReportSubscription { // AA-5
  id                  String    @id @default(cuid())
  userId              String    // dono dos dados da conta
  unitId              String
  name                String
  reportKind          String    // um dos 8 tipos de relatório do DataExchange
  format              String    // csv | xlsx | pdf
  agingKind           String?   // só EXPORT_AGING
  accountCode         String?   // só EXPORT_GENERAL_LEDGER
  periodRule          String
  frequency           String    // DAILY | WEEKLY | MONTHLY
  weekday             Int?      // 0 a 6, só WEEKLY
  monthDay            Int?      // 1 a 28, só MONTHLY
  localTime           String    // HH:mm, no fuso do escopo
  recipients          String    // JSON [{ kind, id }]
  sendOnlyIfData      Boolean   @default(false)
  enabled             Boolean   @default(true)
  nextRunAt           DateTime?
  consecutiveFailures Int       @default(0)
  attentionSince      DateTime?
  attentionAlertedAt  DateTime?
  version             Int       @default(0)
  createdById         String
  createdAt           DateTime  @default(now())
  updatedAt           DateTime  @updatedAt
  deletedAt           DateTime?
  @@index([enabled, nextRunAt])
  @@index([userId, unitId])
}
model SubscriptionRun { // AA-5; sem soft-delete
  id                   String    @id @default(cuid())
  subscriptionId       String
  userId               String
  unitId               String
  occurrenceKey        String    // AAAA-MM-DD local
  scheduledFor         DateTime
  status               String
  reason               String?
  waitReason           String?   // export_queue_full
  periodStart          String?
  periodEnd            String?
  asOf                 String?
  periodOpen           Boolean?
  missedCount          Int       @default(0)
  exportJobId          String?
  sizeBytes            Int?
  totalRows            Int?
  genAttempts          Int       @default(0)
  recipients           String?   // JSON [{ kind, id, result, reason, messageId }], gravado em AA-16 e AA-17
  generationDeadlineAt DateTime
  expiresAt            DateTime
  createdAt            DateTime  @default(now())
  updatedAt            DateTime  @updatedAt
  @@unique([subscriptionId, occurrenceKey])
  @@index([status, createdAt])
}
// AA-31. `indicatorKey` é a chave do cadastro do vizinho (`fab.receber_vencido`, `fab.pagar_vencido`,
// `fab.menor_saldo_previsto_30d` ou a de um indicador do dono). `unit` é a lida ao salvar (escolha 25).
model DataAlert {
  id String @id @default(cuid())
  userId String; unitId String; name String
  type String            // KPI_THRESHOLD
  indicatorKey String; unit String; comparator String  // ABOVE | BELOW
  thresholdMinor BigInt  // na escala da unidade: centavos, centésimos de ponto percentual, milésimos, inteiro
  recipients String; enabled Boolean @default(true)
  lastState String?      // INSIDE | OUTSIDE
  lastEvaluatedKey String?; lastValueMinor BigInt?; lastEvalNote String?  // empty | unit_changed | motivo do vizinho
  evalFailures Int @default(0); nextEvalAfter DateTime?; attentionSince DateTime?; attentionAlertedAt DateTime?
  version Int @default(0); createdById String
  createdAt DateTime @default(now()); updatedAt DateTime @updatedAt; deletedAt DateTime?
}
model AlertEvent { // sem soft-delete
  id String @id @default(cuid())
  alertId String; userId String; firedKey String
  valueMinor BigInt; thresholdMinor BigInt
  recipients String?; mailResult String?
  createdAt DateTime @default(now())
  @@unique([alertId, firedKey])
}
```

```ts
// ReportSubscriptionDto.ts (AA-1)
export const REPORT_PERIOD_MODE = {
  EXPORT_GENERAL_LEDGER: 'WINDOW', EXPORT_DAILY_JOURNAL: 'WINDOW',
  EXPORT_TRIAL_BALANCE: 'AS_OF', EXPORT_BALANCE_SHEET: 'AS_OF', EXPORT_INCOME_STATEMENT: 'AS_OF',
  EXPORT_CASH_FLOW: 'AS_OF', EXPORT_AGING: 'AS_OF', EXPORT_CASH_FORECAST: 'AS_OF',
} as const; // o `IC-PR-8` acrescenta EXPORT_INDICATOR_PANEL: 'AS_OF' e o parâmetro `indicatorKeys` (escolha 27)
export const WINDOW_RULES = ['MES_ANTERIOR', 'MES_ATUAL_ATE_ONTEM', 'ULTIMOS_7_DIAS', 'ANO_ATE_ONTEM'] as const;
export const AS_OF_RULES = ['FIM_DO_MES_ANTERIOR', 'ONTEM', 'DIA_DO_ENVIO'] as const;
export const RUN_STATUSES = ['PENDING', 'GENERATING', 'GENERATED', 'ENQUEUED',
  'DELIVERED', 'PARTIAL', 'NOT_SENT', 'SKIPPED'] as const;                       // os 4 últimos são finais
export const RUN_REASONS = ['no_data', 'empty_window', 'subscription_disabled',   // SKIPPED
  'export_queue_timeout', 'export_failed', 'report_invalid', 'export_too_large', 'export_too_large_for_pdf',
  'unit_unavailable', 'permission_denied', 'mailbox_not_connected', 'mailbox_broken', 'no_recipient',
  'mail_failed', 'mail_expired'] as const;                                        // NOT_SENT
export const RECIPIENT_RESULTS = ['ENQUEUED', 'SENT', 'FAILED', 'UNCERTAIN', 'CANCELLED', 'SUMMARY_ONLY', 'DROPPED'] as const;
export const DROP_REASONS = ['member_revoked', 'member_lost_unit', 'contact_archived'] as const;

const RecipientRef = z.object({
  kind: z.enum(['OWNER', 'MEMBER', 'ACCOUNTING_CONTACT']), id: z.string().min(1).max(40),
}).strict();
export const ReportSubscriptionInput = z.object({
  unitId: z.string().min(1), name: z.string().trim().min(1).max(80),
  reportKind: z.enum(Object.keys(REPORT_PERIOD_MODE) as [string, ...string[]]),
  format: z.enum(['csv', 'xlsx', 'pdf']),
  agingKind: z.enum(['payable', 'receivable']).optional(),      // obrigatório em EXPORT_AGING; 400 nos outros
  accountCode: z.string().max(40).optional(),                    // só EXPORT_GENERAL_LEDGER; 400 nos outros
  periodRule: z.enum([...WINDOW_RULES, ...AS_OF_RULES]),         // tem de ser do modo do relatório
  frequency: z.enum(['DAILY', 'WEEKLY', 'MONTHLY']),
  weekday: z.number().int().min(0).max(6).optional(),            // obrigatório só em WEEKLY
  monthDay: z.number().int().min(1).max(28).optional(),          // obrigatório só em MONTHLY
  localTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  recipients: z.array(RecipientRef).min(1).max(10),              // sem repetidos
  sendOnlyIfData: z.boolean(), enabled: z.boolean(),
}).strict();                                                     // + superRefine com as regras dos comentários
export const ReportSubscriptionUpdate = ReportSubscriptionInput.extend({ version: z.number().int().min(0) });
// PUT leva o corpo inteiro. Sem `.partial()`: ele reaplicaria padrão e apagaria campo.
// Resposta: os campos + id, nextRunAt, consecutiveFailures, attentionSince, version,
//   recipients: [{ kind, id, label, eligible, reason }], lastRun: { occurrenceKey, status, reason } | null
```

| Rota (`/api/alerts`) | Faz | Erros de negócio |
|---|---|---|
| `GET /subscriptions?unitId=` | lista | — |
| `POST /subscriptions` | cria (`201`) | `400 recipient_not_allowed`, `400 subscription_report_invalid`, `409 SUBSCRIPTION_LIMIT_REACHED` |
| `GET /subscriptions/:id` · `PUT` · `DELETE` | lê, edita, apaga | `404`; `409 SUBSCRIPTION_VERSION_CONFLICT` |
| `POST /subscriptions/:id/enable` · `/disable` | liga, desliga | `409 SUBSCRIPTION_LIMIT_REACHED` |
| `GET /subscriptions/:id/runs?limit=30` | histórico | `404` |
| `GET /recipients?unitId=` | quem pode receber: dono, funcionários ativos com a unidade, contatos da unidade | — |
| `GET /rules?unitId=` … (mesmo desenho, AA-35) · `GET /rules/:id/events` · `GET /indicators?unitId=` | alertas | `409 ALERT_LIMIT_REACHED`, `400 alert_type_not_available`, `400 alert_indicator_not_found` |

## Testes-guarda que falhariam hoje

Todos: não há tabela, serviço nem rota. Em `server/src/features/alerts/__tests__/`: `resolvePeriod.test.ts` (4, 5),
`occurrence.test.ts` (22), `reportSubscription.integration.test.ts` (27 a 29), `subscriptionRun.integration.test.ts`
(1 a 3, 8 a 13, 23 a 25, 31), `subscriptionDelivery.integration.test.ts` (14 a 18, 20, 21, 26),
`dataAlert.integration.test.ts` (6, 7, 32 a 34, 36 a 40), `alertsRoutes.acceptance.test.ts` (30). Em `my-app/__tests__/settings/`:
`alertsAssinaturas.test.tsx` e `alertsRegras.test.tsx`.

## Fases

| PR | Itens | Testa-se junto porque | A revisão deve provar | Handoff |
|---|---|---|---|---|
| AA-PR-0 | AA-1 a AA-4 | é só contrato e conta de data | critérios 4, 5, 19, 22; `npx jest src/features/alerts/__tests__/resolvePeriod.test.ts src/features/alerts/__tests__/occurrence.test.ts --selectProjects unit`; invariantes: nenhuma leitura do fuso do processo; nenhum `Date` no meio da conta de dia; nenhum model, rota ou serviço | fecha ao abrir o PR |
| AA-PR-1 | AA-5 a AA-9 | cadastro só se prova com o dado e com quem pode receber | critérios 27 a 29; `npx jest src/features/alerts/__tests__/reportSubscription.integration.test.ts --runInBand`; invariantes: nenhum campo de e-mail no DTO nem na tabela; limite na mesma instrução do `INSERT`; migration só cria tabela; sem rota | fecha ao abrir o PR |
| AA-PR-2 | AA-10 a AA-13 | abrir, gerar e retomar são a primeira metade da vida da ocorrência | critérios 2 (parte do job), 8 (até `GENERATED`), 9 a 12, 23 a 25, 31; `npx jest src/features/alerts/__tests__/subscriptionRun.integration.test.ts --runInBand`; invariantes: nunca duas ocorrências `GENERATING`; `409` não soma tentativa; todo `catch` é de erro nomeado; agendador **não** ligado | fecha ao abrir o PR |
| AA-PR-3 | AA-14 a AA-19 | entregar e fechar só se provam com a porta e com o agendador | critérios 1, 3, 8, 13 a 18, 20, 21, 26 e o não funcional (a) e (b); `npx jest src/features/alerts/__tests__/subscriptionDelivery.integration.test.ts src/jobs/__tests__/reportSubscriptionScheduler.test.ts --runInBand`; invariantes: estado e mensagens na mesma transação; nenhum envio com caixa `BROKEN`; destinatário resolvido na hora; todo estado não final tem prazo que o fecha; os critérios do vizinho seguem verdes | fecha ao abrir o PR |
| AA-PR-4 | AA-20 a AA-23 | rota, gate, OpenAPI e trilha entram juntos ou o inventário reprova | critério 30; `npx jest src/features/alerts/__tests__/alertsRoutes.acceptance.test.ts src/middleware/__tests__/tenantMemberGate.inventory.test.ts --runInBand`; invariantes: nenhuma rota aberta ao funcionário; id alheio: `404`; nenhum `401` de negócio; nenhum e-mail na trilha | fecha ao abrir o PR |
| AA-PR-5 | AA-24 a AA-28 | a tela consome o AA-PR-4 | os itens de tela e o não funcional (c); `npx vitest run __tests__/settings/alertsAssinaturas.test.tsx`, build de produção (`withAuth`) e o script de 375 px; paridade pt/en | fecha ao abrir o PR |
| AA-PR-6 | AA-29 a AA-34 | avaliar e disparar são um efeito só | critérios 6, 7, 32 a 40 (a tela do 36 e do 38 a 40 fica no AA-PR-8); nenhuma chave de indicador escrita no código do alerta; unidade diferente nunca é comparada; `empty` nunca dispara; `npx jest src/features/alerts/__tests__/dataAlert.integration.test.ts --runInBand`; invariantes: a leitura fica fora da transação; evento e mensagens dentro; valor e limite em `BigInt`; nenhuma conta com ponto flutuante | fecha ao abrir o PR |
| AA-PR-7 | AA-35 | rotas do alerta | critério 30 para `/rules`; mesmo comando do AA-PR-4 | fecha ao abrir o PR |
| AA-PR-8 | AA-36 | tela do alerta | itens de tela na aba "Alertas"; `npx vitest run __tests__/settings/alertsRegras.test.tsx` e build de produção | fecha ao abrir o PR |

O PRE-ADR estimou 4 PRs. São 9 porque o teto de 15 arquivos separa contrato, cadastro, geração, entrega, rota e tela.
Nenhuma peça sozinha quebra a `main`: até o AA-PR-4 não há rota, logo não há assinatura, e o agendador (ligado no
AA-PR-3) não acha o que fazer. Por isso **não há `integration/<nome>`**.

### Fichas prontas

Todas: **Destino** `main` · **Aprovação** revisor independente obrigatório (envia dado contábil para fora e decide
quem recebe; AA-PR-1 e AA-PR-6 trazem migration).

| PR | Branch | Sobreposição | Dependências | Tamanho | Depois de pronto | Se der errado |
|---|---|---|---|---|---|---|
| AA-PR-0 | `dev/alertas-contrato` | nenhuma (pasta nova) | `X-PR-4` na `main` (nomes dos tipos) | 7 arquivos, ~450 linhas | nada muda para quem usa | `git revert`; nada importa os arquivos |
| AA-PR-1 | `dev/alertas-cadastro` | conferir `schema.prisma`, `factory.ts` | AA-PR-0 | 13 arquivos, ~750 linhas | nada muda (sem rota) | `git revert`; tabelas ficam vazias |
| AA-PR-2 | `dev/alertas-geracao` | conferir `DataExchangeExportService` (`X-PR-2`, `X-PR-3`) | AA-PR-1; `X-PR-2` e `X-PR-3` na `main` | 8 arquivos, ~700 linhas | nada muda (agendador desligado) | `git revert` |
| AA-PR-3 | `dev/alertas-entrega` | conferir `EmailDeliveryService` e repositório (`V-PR-1`, `EC-PR-3`), `server.ts`, `alertWebhook.ts`, `logEvents.ts`, `factory.ts` | AA-PR-2; `EC-PR-3` na `main` | 15 arquivos, ~790 linhas | o agendador roda; sem rota, não há o que enviar | `git revert`; ocorrências abertas ficam paradas, sem envio |
| AA-PR-4 | `dev/alertas-rotas` | conferir `routes/index.ts`, `tenantMemberGate.ts`, `docs.paths.ts`, `auditCanonical.ts` | AA-PR-3; `EC-PR-6` na `main` | 10 arquivos, ~600 linhas (OpenAPI gerado não conta) | as rotas existem, sem tela | desligar as assinaturas pela API e `git revert` |
| AA-PR-5 | `dev/alertas-tela-assinaturas` | conferir `Navbar.tsx`, `common.json` (`EC-PR-7`, `EC-PR-8`) | AA-PR-4; `EC-PR-7` na `main` (menu) | 12 arquivos, ~780 linhas | o dono agenda relatórios | `git revert`; as assinaturas seguem rodando; desligar passa a ser pela API |
| AA-PR-6 | `dev/alertas-indicador` | conferir `schema.prisma`, `factory.ts`, `ReportSubscriptionScheduler.ts` | AA-PR-3; `IC-PR-1` na `main` | 14 arquivos, ~780 linhas | nada muda (sem rota) | `git revert`; tabelas ficam vazias |
| AA-PR-7 | `dev/alertas-rotas-regras` | conferir `routes/alerts.ts`, `docs/alerts.paths.ts`, `auditCanonical.ts` | AA-PR-6; `IC-PR-2` na `main` se o registro do AA-30 ficou para cá | 7 arquivos, ~450 linhas | as rotas existem, sem tela | desligar os alertas pela API e `git revert` |
| AA-PR-8 | `dev/alertas-tela-regras` | conferir `common.json`, a página do AA-PR-5 | AA-PR-7; AA-PR-5 | 8 arquivos, ~600 linhas | o dono cria alertas | `git revert`; os alertas seguem avaliando |

## Forks

| Fork | Pergunta | Opções e custo de cada uma | Recomendação | Fonte | Status |
|---|---|---|---|---|---|
| **F-AA-1** | O envio de uma assinatura falhou 3 vezes seguidas. O que o sistema faz? | **(a)** Continua tentando a cada ocorrência, mostra "precisa de atenção" na tela e avisa a equipe uma vez. Custo: o dono que não abre o sistema não fica sabendo; o servidor segue gerando arquivo que não sai. **(b)** Faz o mesmo e **desliga** a assinatura. Custo: depois de consertar a caixa, o dono precisa religar cada uma; se esquecer, o contador para de receber sem aviso. **(c)** Faz (a) e manda um e-mail ao dono pela caixa da Luminaris. Custo: gasta 1 das 40 mensagens do dia da instância; é a mesma pergunta do F-EC-1, ainda sem resposta; se a causa for a caixa do salão, já haveria o aviso de lá | **(a)**: é o menor comportamento, não desfaz configuração do dono e não depende do F-EC-1 | consulta aos ERPs acima (nenhum dos dois trata; o ERPNext tenta para sempre); `BE-INCR-EMAIL-CONECTORES-brief.md`, F-EC-1 | **RESPONDIDO — D-2026-12-03-ODOO: (a)**. O Odoo trata o caso no código: falhou o envio do resumo periódico, ele registra e deixa a data como estava, e o próximo ciclo tenta de novo; nunca desliga |
| **F-AA-2** | De onde vem o número do alerta de indicador? | **(a)** Do `analytics`, como o PRE-ADR diz. Custo: o ponto não tem chave nem unidade (H10): o alerta fica amarrado a um texto de tela ("Receita Bruta") e quebra se o texto mudar; o valor é ponto flutuante de tabela dinâmica; cada avaliação lê a tabela inteira (H11); não há unidade. **(b)** Do `analytics`, depois de dar chave e unidade a cada ponto. Custo: mexe em todos os processadores de indicador antes do primeiro alerta; é outra entrega (`L-20261222-175107-d613`). **(c)** De três números da contabilidade que já existem por unidade e em centavos: vencidos a receber, vencidos a pagar e menor saldo projetado em 30 dias (H12). Custo: só três indicadores no começo; receita, margem e os demais ficam para depois de (b) | **(c)** agora e (b) depois: número exato, por unidade, e é o que o dono de salão mais pergunta. Muda uma linha do PRE-ADR §5.3 ("indicador do `analytics`"), por isso é seu | H10, H11, H12; PRE-ADR §5.3 | **RESPONDIDO (dono, chat, 22/12/2026, 12º questionário):** "indicadores devem ser 100% custom, com preset de indicadores padrões para cada negócio". Nenhuma das três opções como escritas: o número vem de um cadastro de indicadores, com BRIEF próprio (`BE-INCR-INDICADORES-CUSTOM`). O alerta lê qualquer indicador dele |

Nenhum fork pendente. Os AA-PR-6, 7 e 8 esperam o `IC-PR-1`; os AA-PR-0 a 5 não dependem dele.

**Confirmado pelo dono depois da 1ª versão (22/12, 12º questionário, 2º bloco):** funcionário pode ser destinatário de
relatório contábil: "Sim, com aviso (Recomendado)" ("Só o dono agenda. Ao marcar o funcionário, a tela avisa que essa
pessoa não vê a contabilidade no sistema e vai receber o arquivo."). É o AA-26.

### Leituras desta sessão, adotadas por delegação do dono (22/12/2026: "Decide os outros por mim")

- "Contador cadastrado" (fala do dono) = `AccountingContact` da unidade (H3). O contador com login (H4) recebe pelo
  contato a que a atribuição dele aponta.
- A primeira avaliação de um alerta já fora do limite dispara (escolha 20). O PRE-ADR só fala em "cruzar".
- `MES_ATUAL_ATE_ONTEM` no dia 1º não envia (critério 5).

## Destino do dado que já existe e como reverter

Não há dado anterior: quatro tabelas novas, vazias. As migrations só criam tabela. Reverter: desligar as assinaturas e
os alertas pela API (ou `UPDATE … SET enabled = false`), `git revert` na ordem inversa dos PRs. As tabelas ficam, sem
leitor. `EmailMessage` e `AccountingDataExchangeJob` criados pelas ocorrências são dos vizinhos e seguem as regras deles.

## Pendente de validação externa

| Item | Por quê | Com quem |
|---|---|---|
| Prazo de guarda de `SubscriptionRun` e `AlertEvent` | Trazem quem recebeu o quê. O PRE-ADR §9 já pergunta o prazo do registro de envio; estas tabelas seguem a mesma resposta. Até lá, nada é apagado | advogado, junto com L-EMAIL-1 |

Nenhuma pesquisa legal nova nesta sessão: a base (necessidade e segurança, LGPD) é a do PRE-ADR §8, F-EN-4, já
ratificado. Nenhuma regra fiscal ou contábil entra no checklist; nada aqui escreve no razão.

## Insumos ausentes

- Quais relatórios gravam linhas com o banco vazio: não lido; vira o item AA-4, com evidência no PR.
- Nome do erro que `DataExchangeExportService.export` lança na fila cheia: o `X-PR-2` ainda não existe. O AA-11 captura
  pelo erro ou pelo `errorCode` próprio; se o vizinho lançar erro genérico, pare e devolva.
- Se a porta já tem leitura por ids e cancelamento: o `V-PR-1` ainda não existe (AA-14 decide na hora).
- Se um indicador do dono pode mudar de unidade ao ser editado: o BRIEF vizinho só fixa a unidade da chave publicada
  no kit (`IC`, linha do IC-PR-4). Por isso a escolha 25 não depende da resposta.
- Tempo real de uma geração de PDF: do `X-PR-5`. O número (a) do não funcional assume o teto de 60 s do vizinho.

## Achados fora de escopo

- `L-20261222-175107-d613` — o ponto de indicador do `analytics` não tem chave estável nem unidade (H10). Quem fecha é o `IC-PR-1` do BRIEF de indicadores.
- `L-20261121-184212-4fdb` (já aberta) — nenhum job agenda o ciclo fiscal nem o aviso de vencimento. É o incremento 9.
- `L-20261222-173217-7d26` (aberta pela revisão do #1754) — **fechada por este BRIEF**: escolhas 8 e 9, critérios 8 a 10.

## Fora de escopo

- Alerta de prazo fiscal (incremento 9) e de orçamento (incremento 10): BRIEF próprio quando o dado existir.
- "Enviar agora" de uma assinatura; relatório consolidado de várias unidades; relatórios do CRM.
- E-mail digitado à mão, sócio sem login, grupo de destinatários.
- Funcionário ou contador criando assinatura; abrir `/api/alerts` ao funcionário.
- Alerta dentro do sistema (sino, notificação na tela) e WhatsApp (é do BotAdmin).
- Apagar `SubscriptionRun` e `AlertEvent` antigos (espera o prazo de guarda).
- Cadastro, fontes, conjunto por negócio e tela de indicadores: BRIEF `BE-INCR-INDICADORES-CUSTOM`.
- O painel de indicadores como relatório agendado: `IC-PR-8`.

## Dependências de merge

- `BE-INCR-EMAIL-CONECTORES-brief.md` e `BE-INCR-EXPORT-RELATORIOS-brief.md` · antes · deste BRIEF: o PR daqui só abre
  com os dois na `main` (este cita itens deles).
- `X-PR-4` · antes · do AA-PR-0: os nomes dos 4 tipos novos. Se inverter, o `REPORT_PERIOD_MODE` cita tipo que o
  `ExportRequestSchema` recusa.
- `X-PR-2` e `X-PR-3` · antes · do AA-PR-2: sem geração fora do pedido não há `202`, `failureCode` nem `409` para tratar.
- `X-PR-5` a `X-PR-7` · antes ou depois: assinatura em PDF só é aceita quando o `ExportRequestSchema` aceitar `pdf`
  para aquele relatório (AA-9 valida por ele).
- `V-PR-1` e `EC-PR-3` · antes · do AA-PR-3: `enqueue` com `tx`, anexo e remetente `TENANT`.
- `EC-PR-6` · antes · do AA-PR-4: sem rota de e-mail não existe caixa ligada, e toda ocorrência fecharia "não enviada".
- `EC-PR-7` · antes · do AA-PR-5: menu e textos comuns.
- AA-PR-0 → 1 → 2 → 3 → 4 → 5 · nessa ordem. AA-PR-6 · depois · do AA-PR-3. AA-PR-7 → AA-PR-8.
- `IC-PR-1` · antes · do AA-PR-6: sem a porta viva o alerta não tem o que ler.
- `IC-PR-2` · antes · do registro do AA-30 (no AA-PR-6 ou no AA-PR-7): sem o registro, apagar indicador em uso não é
  barrado; a leitura cai em `indicator_not_found` e o alerta vai a "precisa de atenção" (critério 38).
- AA-PR-3 · antes · do `IC-PR-8`: ele edita `ReportSubscriptionDto.ts` e a tabela de modos (escolha 27).
- F-EX-1 do vizinho (apagar arquivo em 30 dias) · sem ordem: 30 dias é muito mais que as 96 h de uma ocorrência.

## Write-set

- **AA-PR-0:** `server/src/features/alerts/dtos/**`, `server/src/features/alerts/domain/**`,
  `server/src/features/alerts/__tests__/**`.
- **AA-PR-1:** `server/prisma/schema.prisma`, `server/prisma/migrations/**`, `server/src/features/alerts/**`,
  `server/src/lib/factory.ts`.
- **AA-PR-2:** `server/src/features/alerts/**`, `server/src/lib/factory.ts`.
- **AA-PR-3:** `server/src/features/alerts/**`, `server/src/features/email/services/EmailDeliveryService.ts`,
  `server/src/features/email/repositories/**`, `server/src/features/email/templates/**`,
  `server/src/jobs/ReportSubscriptionScheduler.ts`, `server/src/jobs/__tests__/**`, `server/src/server.ts`,
  `server/src/lib/alertWebhook.ts`, `server/src/lib/logEvents.ts`, `server/src/lib/factory.ts`.
- **AA-PR-4:** `server/src/controllers/alertsController.ts`, `server/src/routes/alerts.ts`,
  `server/src/routes/index.ts`, `server/src/routes/docs/alerts.paths.ts`, `server/src/routes/docs.paths.ts`,
  `server/src/middleware/tenantMemberGate.ts`, `server/src/middleware/__tests__/tenantMemberGate.*`,
  `server/src/features/accounting/domain/audit/auditCanonical.ts`, `server/src/features/alerts/__tests__/**`,
  `server/public/openapi.json`.
- **AA-PR-5:** `my-app/pages/settings/alerts/**`, `my-app/features/alerts/**`,
  `my-app/lib/services/alerts.service.ts`, `my-app/components/layout/Navbar.tsx`,
  `my-app/public/locales/*/common.json`, `my-app/__tests__/settings/**`.
- **AA-PR-6:** `server/prisma/schema.prisma`, `server/prisma/migrations/**`, `server/src/features/alerts/**`,
  `server/src/features/email/templates/**`, `server/src/jobs/ReportSubscriptionScheduler.ts`,
  `server/src/lib/factory.ts`.
- **AA-PR-7:** `server/src/controllers/alertsController.ts`, `server/src/routes/alerts.ts`,
  `server/src/routes/docs/alerts.paths.ts`, `server/src/features/accounting/domain/audit/auditCanonical.ts`,
  `server/src/features/alerts/__tests__/**`, `server/public/openapi.json`.
- **AA-PR-8:** `my-app/pages/settings/alerts/**`, `my-app/features/alerts/**`,
  `my-app/lib/services/alerts.service.ts`, `my-app/public/locales/*/common.json`, `my-app/__tests__/settings/**`.
- **Registros (PAR-001):** `server/prisma/schema.prisma`, `server/src/lib/factory.ts`, `server/src/routes/index.ts`,
  `server/src/routes/docs.paths.ts`, `server/src/middleware/tenantMemberGate.ts`,
  `server/src/features/accounting/domain/audit/auditCanonical.ts`, `server/src/server.ts`,
  `server/src/lib/alertWebhook.ts`, `server/src/lib/logEvents.ts`, `server/public/openapi.json`,
  `my-app/public/locales/*/common.json`.

## Caso adversarial e checagem (OPS-001)

- **Adversarial tentado:** o dono demite um funcionário que recebia a lista de vencidos toda segunda. Com e-mail
  gravado na assinatura, ele seguiria recebendo nome e dívida de cliente até alguém lembrar de editar. Aqui a
  assinatura guarda a referência, e a revogação tira o destinatário na ocorrência seguinte (critérios 14 e 15). O que
  sobra: um envio já em curso no minuto da revogação.
- **Os erros da revisão desta rodada, conferidos aqui.** Efeito em mais de um lugar: tabela "se cair entre os passos".
  Limite contado de forma atômica: escolha 23 e critério 27. Estado que vence e ninguém fecha: `PENDING` e
  `GENERATING` em 6 h (AA-13), `GENERATED` e `ENQUEUED` em 96 h (AA-17), `GENERATING` sem job em 2 min (AA-12); os
  dois prazos estão gravados na própria linha. Rota nova e funcionário: AA-21. Erro de negócio nunca `401`: AA-20.
  Fala que o dono não disse: seção "Leituras desta sessão".
- **Checagem que teria falhado:** o PRE-ADR trata "indicador do `analytics`" como pronto. A leitura de
  `ProcessorRegistry.ts:26-34` e de um processador mostrou que o ponto é texto de tela com número de ponto flutuante.
  Sem ela, o alerta nasceria amarrado a um rótulo.
- **Segunda busca antes de "não existe":** H8 (dois termos no serviço de exportação).

## Frase de `executa`

> executa o BRIEF `docs/accounting/BE-INCR-ALERTAS-ASSINATURAS-brief.md`, AA-PR-0 a AA-PR-5, na ordem das dependências
> de merge, depois dos PRs de exportação e de e-mail que ele cita estarem na `main`;
> AA-PR-6 a AA-PR-8 só depois do `IC-PR-1` do BRIEF de indicadores na `main`; revisão independente em todos.
