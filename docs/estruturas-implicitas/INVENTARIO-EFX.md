# Inventário de efeitos externos e grafo de eventos (descoberta)

> **Retrato de 10/11/2026 (commit `d3cf331e7`).** O estado atual de cada achado é o do [CORRECOES.md](CORRECOES.md); executar qualquer correção exige autorização própria do dono.

- **Tema:** D, efeitos externos e grafo de eventos. **Prefixo:** EFX.
- **Data:** 2026-11-10. **Commit analisado:** `d3cf331e7` (`git rev-parse --short HEAD`).
- **Forma-alvo** (bloco de tema D, copiada por inteiro): Gravar a intenção antes do efeito e marcar a conclusão depois; uma chave de
  idempotência por operação. Para eventos: um arquivo único que declara nome e payload de cada evento. Declarar eventos e tipar
  payloads é Representação. Toda mudança que altera quando ou quantas vezes um efeito externo acontece é D5: só recomendar.
- **Natureza:** somente leitura. Este arquivo é o único artefato. Nenhum código, teste, configuração ou dependência foi alterado.
- **Relação com os outros inventários:** as máquinas de estado dos fluxos daqui já estão em `INVENTARIO-SM.md` (SM-05 cobrança, SM-09
  DF-e, SM-10 fila de anexo, SM-11 inutilização, SM-12 órfã de contingência, SM-13 Reinf, SM-40 proposta do agente, SM-42 turno do
  teammate, SM-45 schedulers) e a idempotência fichada como invariante está em `INVENTARIO-INV.md` (INV-04, INV-18, INV-28, INV-29,
  INV-30, INV-39). As fichas abaixo citam o ID de lá e não refazem a máquina.

## Legenda e método

- `S/` = `server/src/`; `M/` = `my-app/`; `schema` = `server/prisma/schema.prisma`.
- **[OBS ✔] arquivo:linha**: a sessão principal leu a linha ao escrever este arquivo. **[OBS]** sem ✔: a linha veio da coleta por
  subagente (leitores só com `Read`/`Grep`/`Glob`, trecho literal copiado, sem classificar) e **não foi reaberta**. **[INF]**: inferido,
  com a base declarada.
- Cenários de corrida e de queda de processo são lidos em código parado. Quando a evidência é a ausência de proteção, e não a
  execução, o resultado está marcado [INF].
- "não localizado" = busca feita sem achado, com o padrão declarado. Ausência não prova inexistência fora do escopo varrido.
- Tipo, Classe, D e Score são da sessão principal. Score = Impacto × Risco ÷ Esforço (1 a 3 cada).
- **Regra do tema:** toda ação que muda quando ou quantas vezes um efeito externo acontece é D5 e fica só como recomendação. Por
  isso quase toda Correção daqui é D5, e as candidatas do item 3 do fechamento são declaração de evento, tipagem de payload e teste
  de caracterização.

---

# Parte A: provedor de pagamento (Mercado Pago)

Abreviações desta parte: `SVC` = `S/features/accounting/services/CollectionChargeService.ts`; `PROV` =
`S/features/accounting/collection/MercadoPagoCollectionProvider.ts`; `REPO` = `S/features/accounting/repositories/CollectionChargeRepository.ts`;
`REL` = `S/features/accounting/services/ReleaseReportService.ts`. Toda chamada HTTP desta parte passa por `outboundFetch`
(`S/lib/outboundHttp.ts:20-46`): uma tentativa, sem retry, timeout dado pelo chamador [OBS].

## EFX-01 Criar cobrança no provedor

- **Efeito e destino:** `POST /v1/orders` no Mercado Pago; nasce um boleto ou Pix pagável [OBS] `PROV:79`, `:181`.
- **Gatilhos:** (1) `POST /api/receivables/:receivableId/charges` → controller → `SVC.create` → `send` [OBS] `routes/collectionCharges.ts:22`,
  `SVC:193`; (2) reenvio pela varredura: `CollectionChargePollScheduler` → `pollPending` → `send` para `CREATING` com mais de 10 min
  [OBS ✔] `SVC:307-308`, `:287`.
- **Ordem em relação à gravação:** intenção antes, conclusão depois. A linha `CREATING` e a auditoria são gravadas em transação
  [OBS] `SVC:140-191`; a chamada sai **fora** de transação [OBS ✔] `SVC:402`; o resultado entra por CAS `CREATING → PENDING` em
  outra transação [OBS ✔] `SVC:424-445`. Sem efeito no razão nem no título [OBS] `SVC:96-97`.
- **Proteção contra duplicidade:** chave `X-Idempotency-Key = <id>:<attempt>` [OBS ✔] `SVC:403`; [OBS] `PROV:177`.
  `external_reference = id` [OBS ✔] `SVC:404`. Uma cobrança viva por título: índice único parcial que existe só na migração
  (INV-18) [OBS] migração `collection_charges_one_live_per_receivable`. O campo `attempt` (schema:3274) nunca é incrementado
  [OBS] (grep da coleta sem achado): toda reexecução usa a mesma chave.
- **Rastro:** auditoria `COLLECTION_CHARGE_CREATED`, `_STATUS_CHANGED`, `_FAILED` [OBS] `SVC:177`; [OBS ✔] `:417`, `:439`;
  log `integration.call`/`integration.failed` sem URL nem corpo [OBS] `outboundHttp.ts:31`, `:39`.

| Cenário | Resultado | Evidência |
|---|---|---|
| Retry após timeout | A linha fica `CREATING`, o usuário recebe 502; depois de 10 min a varredura reenvia com a **mesma** chave. Se a primeira chegou ao provedor, a deduplicação é dele | [OBS ✔] `SVC:422`, `:307-308`, `:403`; [INF] a deduplicação depende de o provedor ainda guardar a chave (Q-01) |
| Queda entre o efeito e a gravação | Igual ao anterior: `CREATING` sem `providerRef`, reenviada com a mesma chave | [INF] da leitura de `SVC:402-445`: nada é gravado entre a resposta e o CAS |
| Duas requisições simultâneas | A segunda criação perde no índice único (P2002 traduzido) e não chama o provedor | [OBS] `SVC:185-191`; [INF] corrida não executada |
| Reexecução do job | Reenvia só `CREATING` antiga, mesma chave; `CREATING` vencida vira `EXPIRED` sem chamar o provedor | [OBS ✔] `SVC:304-308` |
| Webhook em duplicidade | Não se aplica à criação (ver EFX-03) | — |

## EFX-02 Cancelar cobrança no provedor

- **Efeito e destino:** `POST /v1/orders/{id}/cancel` [OBS] `PROV:87`.
- **Gatilhos:** `POST /api/collection-charges/:id/cancel` → `SVC.cancel` [OBS ✔] `SVC:198`, `:212`. Único caminho.
- **Ordem em relação à gravação:** efeito **antes** de qualquer gravação. Antes da chamada só há leituras e a conferência
  `status === 'PENDING'` fora de transação [OBS ✔] `SVC:202-204`; depois, CAS `PENDING → CANCELLED` com `cancelledById` [OBS ✔] `SVC:223-234`.
- **Proteção contra duplicidade:** chave fixa `<id>:cancel` [OBS ✔] `SVC:212`; 409 do provedor vira reconsulta e aplica o estado real
  [OBS ✔] `SVC:214-218`.
- **Rastro:** auditoria `COLLECTION_CHARGE_CANCELLED` só quando o CAS desta requisição vence [OBS ✔] `SVC:235-240`.

| Cenário | Resultado | Evidência |
|---|---|---|
| Retry após timeout | 502 ao usuário, nada gravado; a repetição usa a mesma chave. Se o cancelamento chegou, a varredura acaba trazendo `CANCELLED` | [OBS ✔] `SVC:219`, `:313-314` |
| Queda entre o efeito e a gravação | Cancelada no provedor e `PENDING` aqui até a próxima varredura (15 min). A varredura grava `CANCELLED` pela função comum: **sem** `cancelledById` e com evento genérico `_STATUS_CHANGED` em vez de `_CANCELLED` | [INF] de `SVC:212-242` (nenhuma gravação antes da chamada) e `:313-314` (F-02.1) |
| Duas requisições simultâneas | As duas chamam o provedor com a mesma chave; uma vence o CAS e audita, a outra não audita | [INF] de `SVC:203` (conferência fora de tx) e `:224-235` (CAS) |
| Reexecução do job | O job não cancela; só reconsulta | [OBS ✔] `SVC:310-315` |
| Webhook em duplicidade | Não dispara cancelamento | — |

## EFX-03 Webhook de cobrança recebido

- **Efeito e destino:** entrada pública `POST /api/payment-collection/webhook/:provider/:accountId`; dispara uma reconsulta
  (`GET /v1/orders/{id}`) e a gravação do status. Não transiciona pelo corpo [OBS ✔] `SVC:249-250`, `:273-274`.
- **Gatilhos:** provedor → rota pública → `webhookReceived` [OBS] `routes/collectionCharges.ts:32`; [OBS ✔] `SVC:252`.
- **Ordem:** nenhuma gravação antes da reconsulta; depois, `applyProviderResult` relê o estado dentro da transação e grava por CAS
  [OBS] `SVC:465-503`.
- **Proteção contra duplicidade:** assinatura HMAC com janela de 15 dias [OBS] `PROV:90-120`; **sem** tabela nem chave de evento
  [OBS] (schema só tem `PaymentAccount` e `CollectionCharge`); a deduplicação é por estado (CAS com `status: from`) [OBS] `REPO:101-109`.
- **Rastro:** auditoria só quando o status muda [OBS] `SVC:495-501`; o recebimento do webhook em si não fica registrado.
  Falha na reconsulta: `logger.error` e resposta 200 [OBS ✔] `SVC:275-281`.

| Cenário | Resultado | Evidência |
|---|---|---|
| Retry após timeout (da reconsulta) | Erro engolido, 200 ao provedor; a varredura de 15 min reconsulta | [OBS ✔] `SVC:275-281`, `:313-314` |
| Queda entre o efeito e a gravação | A reconsulta é leitura; a varredura repete | [INF] |
| Duas requisições simultâneas | As duas reconsultam; a segunda transição perde o CAS e não audita | [OBS] `SVC:489-495`; [INF] corrida não executada |
| Reexecução do job | Mesmo caminho do webhook (`getCharge` + `applyProviderResult`) | [OBS ✔] `SVC:313-314` |
| Webhook em duplicidade | Segunda entrega: reconsulta e não muda nada (`to === from`) | [OBS] `SVC:485-487` |

- **Efeito em cadeia quando vira `PAID`:** nenhum. Não há recebimento, baixa do título, lançamento nem outra chamada externa
  [OBS] `SVC:96-97`; schema:3259-3260. A baixa vem depois, pela conciliação do extrato de liberações, com confirmação humana
  [OBS] `S/features/accounting/services/BankSettlementService.ts:272-314`.

## EFX-04 Relatório de liberações do provedor (pedido, download e importação)

- **Efeito e destino:** `POST /v1/account/release_report` (manda o provedor gerar um arquivo) [OBS] `PROV:124`; depois download e
  importação como extrato bancário [OBS] `REL:223`, `:249`.
- **Gatilhos:** só o `MpReleaseReportScheduler` (24 h) → `ReleaseReportService.fetchAll` [OBS] `S/jobs/MpReleaseReportScheduler.ts:38`;
  [OBS ✔] `S/server.ts:60`.
- **Ordem:** o pedido sai sem nenhuma gravação antes nem depois; a watermark só avança depois do import [OBS] `REL:219`, `:276`.
- **Proteção contra duplicidade:** o pedido não leva chave; a proteção é listar antes e só pedir se a faixa não aparece
  [OBS] `REL:214-218`. O 202 do pedido não é conferido [OBS] `PROV:162`. No import: `@@unique([userId, unitId, sha256])` do
  `BankStatement` e guarda de sobreposição dentro da transação [OBS] `REL:108`, `:128-154`.
- **Rastro:** o **pedido** não deixa rastro próprio (só `integration.call`); o import grava auditoria
  `PAYMENT_ACCOUNT_RELEASE_REPORT_IMPORTED` na transação [OBS] `REL:110-121`.

| Cenário | Resultado | Evidência |
|---|---|---|
| Retry após timeout | O ciclo do dia seguinte lista de novo; se o arquivo ainda não aparece, pede outra vez | [OBS] `REL:157-161`, `:214-218`; [INF] dois arquivos da mesma faixa no provedor (F-04.1) |
| Queda entre o efeito e a gravação | Pedido: igual ao anterior. Download + import: reimporta o mesmo arquivo e o `sha256` devolve o existente | [OBS] `REL:58-59` (comentário), `:276` |
| Duas requisições simultâneas | Sem rota HTTP; duas réplicas pediriam e importariam em paralelo; o import fecha no `sha256` | [INF] lock só por processo (SM-45) |
| Reexecução do job | Lista, acha o arquivo, baixa; import idempotente; watermark avança | [OBS] `REL:215-216`, `:276` |
| Webhook em duplicidade | Não se aplica | — |

# Parte B: transmissão e assinatura de documento fiscal

Abreviações: `EMI` = `S/features/accounting/dfe/sefaz/SefazNfeEmissor.ts`; `LIFE` = `S/features/accounting/services/FiscalDocumentLifecycleService.ts`;
`EMS` = `S/features/accounting/services/FiscalDocumentEmissionService.ts`; `ENV` = `S/features/accounting/services/dfeEnvio.ts`;
`NFCE` = `S/features/accounting/services/NfceContingenciaService.ts`; `VOID` = `S/features/accounting/services/FiscalNumberVoidService.ts`;
`PSC` = `S/features/accounting/services/PscCredentialService.ts`; `FREPO` = `S/features/accounting/repositories/FiscalDocumentRepository.ts`.

**Estado de ligação neste commit (vale para EFX-05 a EFX-08):** o adaptador `sefaz` só é montado quando existe um transporte do
assinador local [OBS ✔] `S/features/accounting/dfe/selectDfeEmissor.ts:69-75`; o transporte nasce `null` e só muda por
`ligarTransporteAssinadorLocal` [OBS ✔] `S/features/accounting/dfe/local/assinadorLocalRuntime.ts:9-17`, que não tem chamador fora de
teste [OBS] (grep da coleta; `new SefazSoapClient` também sem chamador). Portanto, em produção, a porta `sefaz` cai em
`DfeDisabledEmissor` e **nenhuma chamada à SEFAZ sai hoje**; os modos vivos são `manual` e `null` [OBS ✔] `selectDfeEmissor.ts:77`,
em que o efeito externo é feito por uma pessoa fora do sistema. As fichas abaixo descrevem o código como está escrito, para o dia em
que o transporte for ligado (AL-PR-3). Não localizados, e por isso não fichados: fila `DfeSignerTask` e rotas de tarefa do assinador
local, transmissão de EFD-Reinf (`ReinfTransmissorPort` sem implementação nem chamador, SM-13), adaptador HTTP da NFS-e nacional,
carta de correção (`capabilities.cce: false`).

## EFX-05 Autorizar NF-e / NFC-e na SEFAZ

- **Efeito e destino:** `NFeAutorizacao4` (lote síncrono) [OBS] `EMI:292`; chamado em [OBS ✔] `EMI:130` e, no reenvio com QR v2, `:144`.
- **Gatilhos:** (1) `POST /api/nfe/dfe/documents` → `EMS.emit` → `createAndSend` → `enviarTentativa` → `port.emitir` [OBS] `routes/dfe.ts:38`,
  `EMS:552`, `ENV:45`; (2) reenvio de `REJECTED`/`PENDING_SIGNATURE` (`LIFE.reenviar`, `enviarDeNovo`) [OBS] `LIFE:536-540`, `:605-617`;
  (3) gancho pós-autorização do PSC, que reenvia as `PENDING_SIGNATURE` da unidade (EFX-10) [OBS] `LIFE:550-568`; (4) job de contingência,
  que transmite as `CONTINGENCY` [OBS] `NFCE:236-244`.
- **Ordem em relação à gravação:** intenção antes, conclusão depois. Em uma transação: número reservado, documento `SENT`, tentativa
  com o `payloadJson` e auditoria `dfe.emitted` [OBS] `EMS:447-534`; `FREPO:207-225`, `:266-270`. A chamada sai depois do commit
  [OBS] `EMS:537` (comentário), `:552`. O resultado entra por `applyResult` com CAS (SM-09).
- **Proteção contra duplicidade:** um documento vivo por venda (INV-28) e número único na série (INV-29); chave de acesso determinística
  no payload gravado; resposta de duplicidade do fisco (cStat 204/539) vira consulta pela chave [OBS ✔] `EMI:148`. O `idLote` vem do
  relógio e de um contador de processo e não é gravado [OBS] `EMI:110`, `:330-334`.
- **Rastro:** tentativa (`FiscalDocumentAttempt`) com payload antes e resultado depois (INV-30); auditoria `dfe.emitted`, `dfe.rejected`;
  `integration.call` sem corpo [OBS] `FREPO:221`, `:249-253`.

| Cenário | Resultado | Evidência |
|---|---|---|
| Retry após timeout | NF-e: fica `SENT` com `errorsJson`, sem reenvio; o job consulta pela chave do payload da tentativa e autoriza, ou rejeita como "não recebida" depois de 5 consultas espaçadas. NFC-e: entra em contingência (novo número, a nota normal vira órfã que o job resolve) | [OBS ✔] `ENV:57-70`, `:80-81` (SM-09); [OBS ✔] `LIFE:268-279`, `:317-335`; [OBS] `LIFE:101-102`, `:147-159`; `NFCE:142-170` |
| Queda entre o efeito e a gravação | Igual ao timeout da NF-e: o documento já está `SENT` com o payload; o job consulta | [INF] de `EMS:534-552` (nada é gravado entre o envio e o `applyResult`) e [OBS ✔] `LIFE:270` |
| Duas requisições simultâneas | A segunda emissão da mesma venda perde na unicidade do documento (INV-28) antes de chamar o fisco | [OBS] schema:2410; [INF] corrida não executada |
| Reexecução do job | O poll só consulta, nunca reenvia; o tick de contingência reenvia a mesma chave e a duplicidade vira consulta | [OBS ✔] `LIFE:335`, `EMI:148`; [OBS] `NFCE:236-252` |
| Webhook em duplicidade | Inerte: nenhum adaptador declara webhook (EFX-11) | [OBS] `EMI:100`, `:284-286` |

- **Efeito em cadeia depois de `AUTHORIZED`:** na mesma transação, cancela a original em caso de substituição e cria a pendência de
  anexo (só em produção); fora dela, grava XML/PDF e a proveniência (EFX-12) [OBS] `LIFE:1469-1586`, `:1603-1615`.

## EFX-06 Cancelar NF-e / NFC-e (evento 110111)

- **Efeito e destino:** `NFeRecepcaoEvento4` com o evento de cancelamento [OBS ✔] `EMI:209`; antes, uma consulta para obter o protocolo
  [OBS ✔] `EMI:199` e uma assinatura no PSC [OBS ✔] `EMI:207`.
- **Gatilhos:** `POST /api/nfe/dfe/documents/:id/cancelar` → `LIFE.cancelar` → `port.cancelar` [OBS] `routes/dfe.ts:43`; [OBS ✔] `LIFE:752`, `:804`. Único caminho.
- **Ordem em relação à gravação:** efeito **antes** de qualquer gravação. Antes da chamada só há leituras e guardas (`status` autorizado,
  cancelamento em voo) [OBS ✔] `LIFE:760-801`; depois, `markCancelled` com CAS e auditoria `dfe.cancelled` [OBS ✔] `LIFE:857-861`.
  A marca de pedido em voo (`cancelRequestedAt`) só é gravada **depois** da resposta `PROCESSING`, e só para NFS-e [OBS ✔] `LIFE:844-852`.
- **Proteção contra duplicidade:** Id do evento determinístico (`ID110111<chave>01`) [OBS ✔] `EMI:201`; o fisco é quem recusa o segundo.
  O adaptador trata só 135/155 como cancelado e 501 como fora do prazo; **qualquer outro cStat vira `REJECTED`** [OBS ✔] `EMI:213-215`.
- **Rastro:** auditoria `dfe.cancelled` e os campos `cancelEvento`/`cancelMotivo` [OBS] `LIFE:883-902`. O retorno do adaptador traz só
  `status` e `errors`: o XML e o protocolo do evento não chegam ao serviço [OBS ✔] `EMI:213-215`.

| Cenário | Resultado | Evidência |
|---|---|---|
| Retry após timeout | A exceção sobe ao usuário e nada é gravado. Se o fisco registrou o evento, o documento segue `AUTHORIZED` aqui. A repetição manda o mesmo Id; a resposta de evento duplicado não é 135/155, então vira "Cancelamento rejeitado" e o documento continua `AUTHORIZED` | [OBS ✔] `LIFE:803-808`, `:831-837`; `EMI:213-215`; [INF] qual cStat o fisco devolve para evento repetido (Q-02) |
| Queda entre o efeito e a gravação | Igual: cancelado no fisco, `AUTHORIZED` aqui. Nenhum job relê documento `AUTHORIZED`: o poll lista só `SENT`/`PROCESSING` e a consulta manual devolve sem consultar | [OBS ✔] `LIFE:296-298`, `:318`; [INF] ausência de caminho de reconciliação (F-06.1) |
| Duas requisições simultâneas | As duas passam pelas guardas (leitura fora de transação) e as duas chamam o fisco; uma recebe 135 e grava, a outra recebe a recusa de duplicidade e devolve erro | [INF] de `LIFE:760-804` |
| Reexecução do job | Nenhum job cancela NF-e/NFC-e por 110111 | [OBS] `S/jobs/dfePollPending.job.ts:20-32` |
| Webhook em duplicidade | Inerte (EFX-11) | — |

## EFX-07 Cancelar por substituição (110112) e resolver NFC-e órfã

- **Efeito e destino:** `NFeRecepcaoEvento4` com o evento 110112 [OBS] `EMI:254`; no ramo "não consta", pedido de inutilização (EFX-08).
- **Gatilhos:** só o job: `DfePollScheduler` → `runDfePollPending` → `NfceContingenciaService.tick` → `resolverOrfa`
  [OBS] `S/jobs/dfePollPending.job.ts:26`; `NFCE:326-400`.
- **Ordem:** a órfã é gravada (`PENDING`) na transação que entra em contingência, antes de qualquer chamada [OBS] `NFCE:146-164`; cada
  tick consulta, age e grava o desfecho na órfã (SM-12) [OBS] `NFCE:339-382`.
- **Proteção contra duplicidade:** Id determinístico `ID110112<chave>01` [OBS] `EMI:244`; `@@unique([documentId, numero])` na órfã
  [OBS] schema:3866.
- **Rastro:** a linha `NfceContingenciaOrfa` (status, `tentativas`, `ultimoErro`) [OBS] schema:3850-3868.

| Cenário | Resultado | Evidência |
|---|---|---|
| Retry após timeout | `tentativas+1`, a órfã vai ao fim da fila; o próximo tick reconsulta antes de agir | [OBS] `NFCE:340-343`, `:389-398` |
| Queda entre o efeito e a gravação | A órfã segue `PENDING`; o tick repete o evento com o mesmo Id; resposta diferente de `CANCELLED`/`PROCESSING` marca falha | [OBS] `NFCE:357-362`; [INF] mesma dúvida de Q-02 sobre o cStat do evento repetido |
| Duas requisições simultâneas | Sem rota; o lock do scheduler é por processo (SM-45) | [INF] |
| Reexecução do job | Rodízio sem teto de tentativas, com alerta de prazo | [OBS] `NFCE:297-319`; SM-12 |
| Webhook em duplicidade | Inerte | — |

## EFX-08 Inutilizar numeração

- **Efeito e destino:** `NFeInutilizacao4` [OBS] `EMI:277`.
- **Gatilhos:** (1) `POST /api/nfe/dfe/inutilizacoes` → `VOID.inutilizar` [OBS] `routes/dfe.ts:54`, `VOID:53`; (2) job de órfãs →
  `inutilizarOrfa` [OBS] `NFCE:367`.
- **Ordem:** intenção antes. O pedido `REQUESTED` é gravado em transação com a guarda de sobreposição [OBS] `VOID:105-127`; a chamada sai
  fora dela [OBS] `VOID:131-143`; o desfecho entra em outra transação com auditoria [OBS] `VOID:166-183`.
- **Proteção contra duplicidade:** Id determinístico pela faixa [OBS] `EMI:271`; faixa `REQUESTED` bloqueia novo pedido (SM-11).
- **Rastro:** linha `FiscalNumberVoid` (`nProt`, `errorsJson`); auditoria só no `HOMOLOGATED` [OBS] `VOID:173-181`.

| Cenário | Resultado | Evidência |
|---|---|---|
| Retry após timeout | Fica `REQUESTED` com `dfe_inutilizar_failed`; não há reconsulta nem novo envio, e a faixa fica bloqueada | [OBS] `VOID:153-159`; SM-11 [OBS ✔], F-11.1 da SM |
| Queda entre o efeito e a gravação | Igual: `REQUESTED` sem desfecho, sem leitor | [INF]; SM-11 |
| Duas requisições simultâneas | A segunda perde na guarda de sobreposição dentro da transação | [OBS] `VOID:119` |
| Reexecução do job | Para órfã, o tick chama `inutilizarOrfa` de novo enquanto a consulta disser "não consta" | [OBS] `NFCE:366-381` |
| Webhook em duplicidade | Inerte | — |

## EFX-09 Assinar hash no PSC (assinatura em nuvem)

- **Efeito e destino:** `POST oauth/signature` no PSC homologado; consome a cota de assinaturas do titular [OBS] `S/features/accounting/dfe/psc/PscAssinador.ts:46`.
- **Gatilhos:** de dentro do adaptador `sefaz`, uma chamada por assinatura: nota, evento de cancelamento, inutilização, QR off-line
  [OBS ✔] `EMI:121`, `:207`; [OBS] `EMI:252`, `:276`, `:325`. Como o adaptador não está ligado, este efeito também não sai hoje [INF] do bloco acima.
- **Ordem:** a assinatura acontece antes do envio ao fisco e nada é gravado entre os dois; o contador de consumo é gravado depois, em
  transação própria e sem gate [OBS] `S/features/accounting/services/DfeAssinaturaResolver.ts:52-68`; `PSC:251-258`.
- **Proteção contra duplicidade:** não há estado no PSC; a mesma nota reassinada dá a mesma assinatura [OBS] `EMI:58` (comentário), [OBS ✔] `:142`.
- **Rastro:** `registrarConsumo` (contador anual) e `integration.call`; o hash assinado não é registrado à parte.

| Cenário | Resultado | Evidência |
|---|---|---|
| Retry após timeout | `PSC_INDISPONIVEL`; sem retry no assinador; o fluxo que chamou falha antes de ir ao fisco | [OBS] `PscAssinador.ts:52-60` |
| Queda entre o efeito e a gravação | Assinatura feita e consumo não contado | [INF] de `DfeAssinaturaResolver.ts:58-66` (consumo gravado depois) (F-09.1) |
| Duas requisições simultâneas | Duas assinaturas, duas contagens | [INF] |
| Reexecução do job | Cada consulta que encontra a nota autorizada reassina para remontar o XML | [OBS ✔] `EMI:183` |
| Webhook em duplicidade | Não se aplica | — |

## EFX-10 Trocar o código OAuth por token no PSC, e o gancho que reenvia pendentes

- **Efeito e destino:** `POST oauth/token` (consome o código de autorização, de uso único) e `GET oauth/certificate-discovery`
  [OBS] `PSC:299`, `:320`. **Este efeito está ligado em produção** (não depende do adaptador `sefaz`).
- **Gatilhos:** redirecionamento do PSC → `callback` [OBS ✔] `PSC:138`.
- **Ordem:** intenção antes. A autorização é consumida por CAS antes da troca [OBS ✔] `PSC:147`; a troca e a descoberta saem fora de
  transação [OBS ✔] `PSC:168-169`; a credencial e o token cifrado são gravados depois, em uma transação com auditoria [OBS ✔] `PSC:172-192`.
- **Proteção contra duplicidade:** `state` assinado, `usedAt` e validade conferidos, consumo por CAS [OBS ✔] `PSC:141-149`.
- **Rastro:** auditoria `PSC_CREDENTIAL_AUTHORIZED` na transação [OBS ✔] `PSC:190`.
- **Cadeia:** depois do commit, `onAuthorized` reenvia ao fisco os documentos `PENDING_SIGNATURE` da unidade (EFX-05, gatilho 3). A falha
  do gancho vira `logger.warn` e a credencial fica [OBS ✔] `PSC:194-201`; [OBS] `LIFE:550-568`.

| Cenário | Resultado | Evidência |
|---|---|---|
| Retry após timeout | 502 ao usuário; a autorização já foi consumida, então é preciso autorizar de novo no PSC | [OBS ✔] `PSC:147`, `:168`; [OBS] `PSC:346-352` |
| Queda entre o efeito e a gravação | Token emitido pelo PSC e não guardado; a autorização local está consumida; nova autorização resolve | [INF] de `PSC:147-172` |
| Duas requisições simultâneas | A segunda perde o CAS de consumo e devolve 400 sem chamar o PSC | [OBS ✔] `PSC:147-149` |
| Reexecução do job | Não há job; não existe refresh de token (o token expira e pede nova autorização) | [OBS] `PSC:69-70` (comentário), `:235` |
| Webhook em duplicidade | O callback repetido cai no caso acima | [OBS ✔] `PSC:143` |

## EFX-11 Webhook de DF-e recebido

- **Efeito e destino:** entrada pública `POST /api/nfe/dfe/webhook/:partner`; dispararia uma consulta e `applyResult` [OBS] `routes/dfe.ts:58`; `LIFE:991-1019`.
- **Estado:** inerte. Nenhum adaptador declara `capabilities.webhook`; o `sefaz` devolve `{ok:false}`; a rota responde 401 sem escrita
  [OBS] `LIFE:996-1002`; `EMI:100`, `:284-286`.
- **Tabela de cenários:** não se aplica enquanto nenhum adaptador tiver webhook. Se um tiver: sem deduplicação de evento; a proteção
  seria a mesma do EFX-03 (consulta + CAS) [INF] de `LIFE:1003-1012`.

## EFX-12 Fila de anexo: XML e PDF autorizados gravados em disco, e a proveniência

- **Efeito e destino:** arquivo XML e PDF no armazenamento de anexos (EFX-18) e o documento de origem do lançamento-âncora.
- **Gatilhos:** (1) logo após a autorização, fora da transação [OBS] `LIFE:1603-1615`; (2) job: `drainPendingAttachmentsOnce`
  [OBS] `LIFE:1714-1747`; (3) backfill por reconsulta [OBS] `LIFE:1756-1808`.
- **Ordem:** intenção antes. A pendência, com os bytes, é criada na transação da autorização (só em produção) [OBS] `LIFE:1569-1586`;
  cada passo grava o arquivo e depois o id do passo na pendência [OBS ✔] `LIFE:1637-1657`.
- **Proteção contra duplicidade:** uma pendência por documento (`documentId @unique`) [OBS] schema:2424; passo só roda com o id nulo;
  o `upload` não deduplica [OBS ✔] `LIFE:1621-1623`.
- **Rastro:** a pendência (`attempts`, `lastError`, `nextAttemptAt`) e os ids dos anexos no documento (SM-10).

| Cenário | Resultado | Evidência |
|---|---|---|
| Retry após timeout | Backoff exponencial até 10 tentativas, depois `FAILED` com log | [OBS] `LIFE:1726-1736` |
| Queda entre o efeito e a gravação | Upload feito e id não gravado: o passo roda de novo e sobra um anexo duplicado, nunca uma perda. Janela declarada no comentário | [OBS ✔] `LIFE:1621-1623`, `:1638-1646` |
| Duas requisições simultâneas | O caminho inline e o job podem pegar a mesma pendência; nenhum CAS no passo | [INF] de `LIFE:1637` (leitura de `pending.xmlAttachmentId` sem releitura) |
| Reexecução do job | Idempotente por passo; `attachSourceDocument` é idempotente por `externalRef` | [OBS ✔] `LIFE:1660-1662` |
| Webhook em duplicidade | Não se aplica | — |

# Parte C: LLM, embeddings e ações do agente

Abreviações: `CHAT` = `S/features/chat/services/ChatService.ts`; `AGENT` = `S/features/chat/services/LuminarisAgentService.ts`;
`OAI` = `S/lib/openai/OpenAIService.ts`; `PIPE` = `S/features/documents/services/DocumentProcessingPipeline.ts`;
`DOC` = `S/features/documents/services/DocumentService.ts`; `RUN` = `S/features/teammates/services/TeammateRunner.ts`.

## EFX-13 Chamada a LLM do chat e da entrevista (OpenAI, chave da instância)

- **Efeito e destino:** `chat.completions` da OpenAI, pago por token, com a chave `OPENAI_API_KEY` do processo [OBS] `OAI:153`, `:191`, `:238`, `:274`.
- **Gatilhos:** (1) `POST /api/chat` → `CHAT.generateResponse`: laço do agente com até 5 voltas, reescrita de consulta e resposta RAG
  [OBS] `routes/chat.ts:22`; `CHAT:208-210`, `:157`, `:315`; (2) entrevista de onboarding e customização de campos
  [OBS] `S/features/interview/InterviewService/StageHandlers.ts:38`, `PresetMatcher.ts:31`, `ModuleSuggester.ts:72`,
  `CustomizationService/AIInteractions.ts:34`, `FieldCustomizationService/index.ts:74`.
- **Ordem em relação à gravação:** no chat, a mensagem do usuário é gravada antes de qualquer chamada e a resposta, com o uso de
  tokens, depois; nenhuma transação [OBS] `CHAT:112-114`, `:124-132`. Na entrevista, a única escrita é o estado da sessão, depois da
  chamada [OBS] `FieldCustomizationService/index.ts:74`, `:104`.
- **Proteção contra duplicidade:** chamadas idênticas simultâneas de `getChatCompletion` reaproveitam a promessa em voo (hash do
  pedido) [OBS] `OAI:186`, `:227-229`; limitadores de taxa nas rotas [OBS] `routes/chat.ts:22`, `routes/documents.ts:36-38`.
- **Rastro:** tokens e modelo na `ChatMessage` do assistente [OBS] `S/features/chatMessages/services/ChatMessageService.ts:131-135`.
  Entrevista: uso não registrado (não localizado).

| Cenário | Resultado | Evidência |
|---|---|---|
| Retry após timeout | O SDK repete até 2 vezes (60 s cada); a chamada repetida é cobrada de novo; nenhum dado é escrito pela repetição, porque as ferramentas de escrita só criam proposta | [OBS] `OAI:160-161`; `AGENT:182-235` |
| Queda entre o efeito e a gravação | A mensagem do usuário fica gravada sem resposta; o uso das chamadas já feitas se perde | [OBS] `CHAT:113`, `:123-124` (comentário); (F-13.1) |
| Duas requisições simultâneas | Duas conversas idênticas: duas mensagens do usuário; a chamada simples é coalescida, a com ferramentas não | [OBS] `OAI:186`; [INF] `getChatCompletionWithToolsAndHistory` não passa pelo `RequestLock` (`OAI:267-274`) |
| Reexecução do job | Não há job | — |
| Webhook em duplicidade | Não se aplica | — |

## EFX-14 Embeddings e índice vetorial (processamento de documento, busca, reindexação)

- **Efeito e destino:** `embeddings.create` da OpenAI (pago) e escrita no arquivo de vetores (sqlite-vec), que não participa da
  transação do Prisma [OBS] `S/lib/vector/embedding.ts:74`, `:118-124`; `PIPE:131-133`.
- **Gatilhos:** (1) `POST /api/documents/upload` → linha `Document` `PROCESSING` → `setImmediate` → extração → trechos → embedding →
  vetores [OBS] `DOC:113-128`, `PIPE:88-146`; (2) cada busca gera o embedding da consulta [OBS] `S/features/documents/services/DocumentSearchService.ts:47`;
  (3) CLI `rag:reindex` [OBS] `S/jobs/ragReindexCli.ts:18-26`.
- **Ordem:** a linha do documento é gravada antes; o trabalho é um job **em memória** (`setImmediate`), com o arquivo só no buffer
  [OBS] `DOC:124-128`. No pipeline: apaga vetores e trechos antigos, cria os trechos um a um, chama o embedding, grava os vetores e
  carimba o trecho, sem transação entre os passos [OBS] `PIPE:89-134`.
- **Proteção contra duplicidade:** o reprocessamento apaga antes de recriar [OBS] `PIPE:89-90`; vetores por `upsert`.
- **Rastro:** `Document.status` e `processingError`; uso de tokens de embedding não é registrado (não localizado).

| Cenário | Resultado | Evidência |
|---|---|---|
| Retry após timeout | O SDK repete até 2 vezes (30 s); se falhar, os trechos já criados ficam gravados sem vetor e sem carimbo, e o documento vai para `ERROR` | [OBS] `embedding.ts:56-60`; `PIPE:122-129`, `:149-172` |
| Queda entre o efeito e a gravação | O job some com o processo; a linha fica `PROCESSING` e o watchdog a marca `FAILED` depois de 10 min. Não há reprocessamento: o buffer se perdeu | [OBS ✔] `S/server.ts:90-110`; [OBS] `DOC:124-128`; (F-14.1) |
| Duas requisições simultâneas | Dois uploads do mesmo arquivo viram dois documentos, cada um com seus embeddings | [INF] nenhum hash de conteúdo em `DOC:113-122` |
| Reexecução do job | Reindexação: embedding + `upsert` + carimbo, sem apagar; vetor órfão é varrido 1 vez por dia | [OBS] `S/features/documents/services/ChunkReindexService.ts:49-53`; `S/jobs/VecOrphanSweepScheduler.ts:13` |
| Webhook em duplicidade | Não se aplica | — |

## EFX-15 Execução de proposta do agente (escrita confirmada pelo usuário)

- **Efeito e destino:** escrita em tabela dinâmica (`createTableData` / `updateTableData`) pedida pelo agente e confirmada no chat.
  Não sai do processo; está fichada porque é o único ponto em que uma decisão do LLM vira dado [OBS ✔] `AGENT:258-281`.
- **Gatilhos:** confirmação no chat → `CHAT.buildResponse` → `executeProposal` [OBS] `CHAT:168-171`. As ferramentas do agente só
  **propõem** (`request_record_creation`, `request_record_update`); as demais leem [OBS] `AGENT:147-248`.
- **Ordem:** lê a proposta, escreve, invalida o cache (EFX-24) e só então apaga a proposta, em melhor esforço [OBS ✔] `AGENT:259-296`.
- **Proteção contra duplicidade:** nenhuma: sem CAS, sem conferir `status`, `expiresAt` ou `kind` (SM-40, F-40.2 da SM).
- **Rastro:** `logger.info` e o ledger de versões da tabela dinâmica; a proposta é apagada.
- **Cadeia:** a escrita passa pelos ganchos do motor (EFX-23), mas **não** pelas pontes venda → razão, que moram nos controllers
  (EFX-21, F-21.1) [OBS ✔] grep de chamadores das pontes: nenhum em `features/chat`.

| Cenário | Resultado | Evidência |
|---|---|---|
| Retry após timeout | Não há chamada externa; se o cliente repetir a confirmação depois de a escrita ter passado e antes de a proposta ser apagada, escreve de novo | [INF] de `AGENT:259-287` |
| Queda entre o efeito e a gravação | Escrita feita, proposta ainda `PENDING`: nova confirmação repete a escrita | [INF] de `AGENT:281-287` |
| Duas requisições simultâneas | As duas leem a proposta e as duas escrevem | [INF] ausência de CAS; já registrado como F-40.2 da SM |
| Reexecução do job | Só o reaper de propostas com mais de 24 h | [OBS ✔] `AGENT:291-292` |
| Webhook em duplicidade | Não se aplica | — |

## EFX-16 Turno do teammate (LLM com chave do cliente): escrito e não ligado

- **Efeito e destino:** chamada a Anthropic, OpenAI ou Gemini com a chave do cliente, com uma tentativa na reserva [OBS] `S/lib/llm/AnthropicLlmProvider.ts:49`;
  `S/features/teammates/services/TeammateLlmCaller.ts:63-71`.
- **Estado:** não ligado. `runTurn` não tem chamador, nenhum código cria `AgentTurn`, nenhum adaptador é instanciado e não há rota de
  turno [OBS ✔] grep de `new TeammateRunner(`, `.runTurn(`, `agentTurn.create` e `new *LlmProvider(` em `S/` fora de teste: sem achado.
  Cliente ou servidor MCP: não localizado; entradas `mcp:` são aceitas no cadastro e ignoradas na montagem das ferramentas
  [OBS] `S/features/teammates/services/TeammateService.ts:142`; `RUN:200-221` (F-16.1).
- **Como está escrito:** turno reclamado por CAS antes da chamada, desfecho gravado depois; ferramentas de escrita só propõem; até 5
  voltas (SM-42) [OBS] `RUN:101-102`, `:132-170`.
- **Tabela de cenários:** não se aplica enquanto não houver gatilho. Pelo código: turno `RUNNING` órfão depois de queda não é
  retomado (SM-42, F-42.1 da SM).


# Parte D: arquivos, alertas e jobs

## EFX-17 Alerta operacional (webhook de saída)

- **Efeito e destino:** `POST` em `ALERT_WEBHOOK_URL`; sem a variável, não faz nada [OBS ✔] `S/lib/alertWebhook.ts:35-51`.
- **Gatilhos:** resumo do reconcile com bloqueio ou falha; falha dos 7 schedulers; falha de geração de ECD, ECF (2 serviços) e
  exportação; exceção não capturada do processo [OBS ✔] grep de `sendAlertWebhook`: `S/jobs/*Scheduler.ts`, `accountingSyncReconcileCli.ts:44`,
  `SpedGenerationService.ts:269`, `SpedEcfGenerationService.ts:285`, `SpedEcfRealGenerationService.ts:555`, `DataExchangeExportService.ts:563`, `S/server.ts:179`.
- **Ordem:** sem relação com gravação; nunca aguardado, nunca lança [OBS ✔] `alertWebhook.ts:8-11`, `:31-33`.
- **Proteção contra duplicidade:** nenhuma; um alerta por ocorrência. No `DfePollScheduler` há um conjunto em memória de notas já
  alertadas no dia [OBS] `S/jobs/DfePollScheduler.ts:55`, `:114-121`.
- **Rastro:** só a falha é registrada (`alert.failed`); o envio com sucesso não deixa marca própria [OBS ✔] `alertWebhook.ts:52-73`.

| Cenário | Resultado | Evidência |
|---|---|---|
| Retry após timeout | Sem retry; 3 s e desiste com `logger.warn` | [OBS ✔] `alertWebhook.ts:15-16`, `:62` |
| Queda entre o efeito e a gravação | No `uncaughtException` o processo encerra sem esperar o POST; a linha do log é o registro que sobra | [OBS ✔] `S/server.ts:177-186` |
| Duas requisições simultâneas | Dois alertas | [INF] |
| Reexecução do job | Um alerta por ciclo com falha (a cada 5 min no reconcile, enquanto durar) | [OBS] `S/jobs/AccountingSyncScheduler.ts:128`, `:149` |
| Webhook em duplicidade | Não se aplica | — |

## EFX-18 Arquivo gravado no armazenamento de anexos

- **Efeito e destino:** `writeFile` direto em `ATTACHMENTS_DIR/<userId>/<tipo>/<id>/<aleatório>_<nome>`; sem arquivo temporário nem
  `rename`; a chave tem prefixo aleatório, então nunca sobrescreve e nunca deduplica [OBS] `S/lib/attachmentStorage.ts:50-70`.
- **Gatilhos e ordem** (todas as gravações de arquivo ficam fora de transação; coleta não reaberta):

| Chamador | Ordem | Se o banco falha depois do arquivo | Evidência |
|---|---|---|---|
| Anexo do CRM (`AttachmentService.upload`) | arquivo → linha, sem transação | sem `catch`: arquivo órfão | [OBS] `S/features/attachments/services/AttachmentService.ts:88`, `:96` |
| Anexo contábil (`DocumentAttachmentService.upload`) | arquivo → transação (linha + auditoria) | apaga o arquivo e relança | [OBS] `S/features/accounting/services/DocumentAttachmentService.ts:131`, `:140-180` |
| Documento de origem (`SourceDocumentUploadService`) | arquivo → transação | apaga e relança | [OBS] `SourceDocumentUploadService.ts:51-111` |
| Upload de importação | job → arquivo → transação | apaga; o job fica `VALIDATED` sem arquivo | [OBS] `DataExchangeImportService.ts:164-204` |
| ECD, ECF (2), exportação | job `PROCESSING` → arquivo → transação `EXPORTED` | job `FAILED`, apaga o arquivo, alerta (EFX-17) | [OBS] `SpedGenerationService.ts:198-346`; `SpedEcfGenerationService.ts:236-355`; `SpedEcfRealGenerationService.ts:507-623`; `DataExchangeExportService.ts:530-618` |
| EFD-Reinf (XML e CSV) | jobs → 2 arquivos → transação | jobs `FAILED`; **não** apaga os arquivos; **sem** alerta | [OBS] `ReinfService.ts:205-245`, `:278-282` |
| XML/PDF do DF-e | ver EFX-12 | | |

- **Proteção contra duplicidade:** `sha256` calculado e gravado na linha, sem `@@unique` (exceto o extrato bancário) [OBS] schema:903-923, :929-988.
- **Rastro:** a linha que aponta para a chave do arquivo; auditoria nos anexos contábeis e nos SPED.
- **Geração dos SPED é síncrona:** não há job de fundo; o status `PROCESSING` só existe durante a requisição [OBS] `SpedGenerationService.ts:349-352`.
- **Entrega ao contador não é efeito externo:** o servidor só registra `SENT`; quem envia é o operador, fora do sistema
  [OBS] `S/features/accounting/services/AccountingDeliveryService.ts:82-83`, `:261-262` (abaixo do piso).

| Cenário | Resultado | Evidência |
|---|---|---|
| Retry após timeout | Não há timeout de rede; falha de disco sobe como erro | [OBS] `attachmentStorage.ts:66-67` |
| Queda entre o efeito e a gravação | Arquivo em disco sem linha (órfão). Nos SPED, além disso, job preso em `PROCESSING`: nenhuma varredura o recupera | [INF] de a gravação do arquivo vir antes da transação; [OBS] grep da coleta por `stale`, `stuck`, `recover` sem achado para jobs de exportação (F-18.2) |
| Duas requisições simultâneas | Duas gerações do mesmo SPED criam dois jobs e dois arquivos | [INF] sem lock nem unicidade por tipo e período (F-18.3; INV-39) |
| Reexecução do job | Não há job | — |
| Webhook em duplicidade | Não se aplica | — |

## EFX-19 Apagar arquivo e purgar registros

- **Efeito e destino:** `unlink` no armazenamento e `deleteMany` definitivo (purga LGPD de 90 dias) [OBS] `attachmentStorage.ts:88-97`;
  `S/jobs/PurgeDeletedRecords.ts:111-149`.
- **Gatilhos:** (1) purga: 60 s depois do boot e a cada 24 h [OBS ✔] `S/server.ts:77-88`; (2) exclusão de usuário [OBS] `S/features/users/services/UserService.ts:310-317`;
  (3) reset do sistema do usuário [OBS] `S/features/onboarding/services/SystemProvisioningService.ts:163-168`.
- **Ordem:** purga de anexo do CRM: arquivo antes, linha depois, só para os que apagaram [OBS] `PurgeDeletedRecords.ts:134-147`.
  Exclusão de usuário e reset: banco antes, arquivo depois, falha vira `logger.warn` [OBS] `UserService.ts:313-317`.
- **Proteção contra duplicidade:** `unlink` ignora `ENOENT`; reexecutar é inofensivo [OBS] `attachmentStorage.ts:92-94`.
- **Rastro:** nenhum por arquivo; só log de falha. Anexo contábil nunca é purgado (classe `contabil-fiscal`) [OBS] `PurgeDeletedRecords.ts:49`.

| Cenário | Resultado | Evidência |
|---|---|---|
| Retry após timeout | Falha no arquivo: a linha fica para a próxima rodada | [OBS] `PurgeDeletedRecords.ts:141-147` |
| Queda entre o efeito e a gravação | Purga: arquivo apagado e linha viva; a próxima rodada apaga a linha. Exclusão de usuário: linhas apagadas e arquivos órfãos, sem nova tentativa | [INF] da ordem em `PurgeDeletedRecords.ts:134-147` e `UserService.ts:313-317` |
| Duas requisições simultâneas | Duas réplicas rodariam a purga em paralelo, sem dano | [INF] |
| Reexecução do job | Idempotente. Os 4 primeiros passos não têm `try`: se o primeiro lança, os outros não rodam nesse ciclo | [OBS] `PurgeDeletedRecords.ts:116-130` (F-19.1) |
| Webhook em duplicidade | Não se aplica | — |

## EFX-20 Agendadores: o que cada um dispara para fora

A máquina (lock por processo, teto de 1 réplica) está em SM-45. Aqui só o que sai do processo.

| Agendador | Intervalo | Efeito externo por ciclo | Ficha |
|---|---|---|---|
| `CollectionChargePollScheduler` | 15 min | reenvio de cobrança `CREATING`; reconsulta | EFX-01, EFX-03 |
| `MpReleaseReportScheduler` | 24 h | pedido e download de relatório | EFX-04 |
| `DfePollScheduler` | 2 min | consulta, transmissão de contingência, 110112, inutilização, anexos (não ligado: bloco da Parte B) | EFX-05, 07, 08, 12 |
| `AccountingSyncScheduler` | 5 min | nenhum externo; reemite os eventos `sale.*` (EFX-21) e alerta | EFX-17, EFX-21 |
| `LegalParamsRecalcScheduler` | 5 min + `kick` | nenhum externo; acordado por callback (EFX-25) | — |
| `PtaxRateScheduler` | 30 min | só leitura no BCB (abaixo do piso) | — |
| `VecOrphanSweepScheduler` | 24 h | apaga vetor sem trecho | EFX-14 |
| purga e watchdog de documento (`setInterval` em `server.ts`) | 24 h / 5 min | apaga arquivo; marca documento `FAILED` | EFX-19, EFX-14 |

- [OBS] intervalos: coletas A, B e D; [OBS ✔] `S/server.ts:58-63`, `:77-110`.
- `vecOrphanSweepScheduler` é iniciado e não é parado no encerramento [OBS ✔] `S/server.ts:63` contra `:128-133`. Sem efeito
  externo; contado abaixo do piso.
- **Tabela de cenários:** por efeito, nas fichas citadas. Reexecução do ciclo é segura em todos os casos lidos; duas réplicas não
  têm trava entre si (SM-45).


# Parte E: grafo de eventos internos

No servidor não há `EventEmitter` nem barramento de aplicação [OBS ✔] grep de `EventEmitter|.emit(|eventBus|publish(|subscribe(`
em `S/`: só eventos de stream, de requisição e de processo. Os eventos internos existem em quatro formas: um objeto de evento
tipado (EFX-21), chamadas diretas a uma ponte (EFX-22), ganchos de plugin (EFX-23) e callbacks ligados no boot (EFX-24, EFX-25).
No front há dois eventos de `window` (EFX-26, EFX-27).

## EFX-21 `AccountingEvent`: fatos de venda que viram lançamento

- **Nome e payload:** `sourceType` com 6 chaves `sale.*` (`finalized`, `cogs`, `returned`, `settled`, `package.sold`,
  `package.expired`); o tipo é um objeto único com campos opcionais por evento (`paymentMethod`, `revenueByNature`, `costCents`,
  `releasedCents`), e `sourceType` é `string` aberto desde o kit setorial [OBS ✔] `S/features/accounting/sync/AccountingSyncPort.ts:30-36`, `:49-92`.
  O comentário diz "Discriminated by `sourceType`", mas o tipo não é união discriminada [OBS ✔] `:45`, `:49`.

| Evento | Emissor ao vivo | Reemissor (reconcile, 5 min) | Evidência |
|---|---|---|---|
| `sale.finalized` | `maybeSyncSaleFinalized`, chamado por `dynamicTablesController` (criar e atualizar) e `dynamicTableVersionsController` | `reconcileSaleSales` | [OBS ✔] `S/controllers/dynamicTablesController.ts:130`, `:160`; grep `dynamicTableVersionsController.ts:87`; [OBS] job `:489` |
| `sale.cogs` | dentro de `maybeSyncSaleFinalized`, depois de `InventoryService.recordSaleCogs` | `reconcileSaleCogs` | [OBS] `S/features/accounting/sync/bridges/SaleSalesAccountingBridge.ts:107`, `:169-187`; job `:1117` |
| `sale.package.sold` | `maybeSyncSalePackageSold` (criar e atualizar), seguido do crédito de saldo do pacote | `reconcileSalePackageOrigin` | [OBS ✔] controller `:131`, `:161`; [OBS] `SalePackageSoldBridge.ts:89-107`; job `:1242` |
| `sale.settled` | `maybeSyncSaleSettled`: **só** na criação pelo controller e no `RegisterPaymentService` | `reconcileSaleSettlements` | [OBS ✔] controller `:132` (ausente em `:160-161`); grep `RegisterPaymentService.ts:81`, `:141`; [OBS] job `:856` |
| `sale.returned` e estornos de cancelamento | `maybeReverseSale`, chamado por `SalesCancellationService` | `reconcileSaleReturns`, `reconcileSaleCancellations` | [OBS ✔] grep `SalesCancellationService.ts:103`; [OBS] job `:626`, `:748` |
| `sale.package.expired` | **nenhum ao vivo**: só o job emite | `reconcilePackageExpiry` | [OBS ✔] grep de `buildSalePackageExpiredEvent`: só `S/jobs/accountingSyncReconcile.job.ts:82`; [OBS] `:1566` |

- **Ouvinte:** um só, `AccountingSyncService.sync`: valida o formato da chave, resolve o mapper por `unidade:evento` e chama
  `postEntry` com até 3 tentativas para erro transitório de banco [OBS ✔] `S/features/accounting/sync/AccountingSyncService.ts:134-169`.
  Idempotência inteira no `postEntry`, por `(userId, unitId, sourceType, sourceId)` (INV-04) [OBS ✔] `:57-60`.
- **Efeito externo dos ouvintes:** nenhum; só lançamento no razão e subrazões.
- **Dependência de ordem:** declarada por guarda: `sale.settled` exige o lançamento de abertura (`sale.finalized` ou
  `sale.package.sold`) e, sem ele, registra `blocked_missing_opening_entry` e sai [OBS] `SaleSettlementBridge.ts:94-106`. Na criação,
  a ordem das três chamadas está em comentário [OBS ✔] controller `:124-132`. No cancelamento, quatro estornos em sequência dentro
  de um único `try`: se o primeiro lança, os seguintes não rodam nessa chamada; o ramo `consumed` do pacote sai antes do estorno de
  `sale.package.sold` [OBS] `SaleReversalBridge.ts:78-131`, `:161-179` (F-21.4).
- **Quando o ouvinte falha:** a ponte não relança. Código da lista de pulo vira `logger.warn`; o resto, `logger.error` "left for
  reconciliation". A resposta HTTP não muda e a venda fica gravada [OBS] `SaleSalesAccountingBridge.ts:112-128`; [OBS ✔] lista em
  `AccountingSyncPort.ts:124-129` (F-21.3).
- **Emitido sem ouvinte / ouvido sem emissor:** evento sem mapper na unidade vira `NO_MAPPER_FOR_UNIT` ou `UNKNOWN_EVENT_KEY`,
  ambos pulados com pendência [OBS ✔] `AccountingSyncService.ts:138-144`. Caminhos de escrita que finalizam ou quitam uma venda
  **sem** emitir ao vivo: a confirmação de proposta do agente (EFX-15) e a atualização genérica que leva a venda a `Paid`
  [OBS ✔] `AGENT:267-281`; controller `:160-161`. O reconcile é a rede (F-21.1).

## EFX-22 Oportunidade ganha → contas a receber

- **Nome e payload:** sem nome de evento; é a chamada `bookWonOpportunity(scope, fact)` [OBS] `S/features/accounting/sync/bridges/CrmReceivableBridge.ts:90`.
- **Emissores:** `crmController` (ao vivo, dentro de `try`) e dois pontos do reconcile [OBS ✔] grep: `S/controllers/crmController.ts:135`;
  `S/jobs/accountingSyncReconcile.job.ts:2030`, `:2474`.
- **Ouvinte e o que faz:** cria um `Receivable` e converge gêmeos (cancela duplicados `OPEN`); não usa `sync` [OBS] `CrmReceivableBridge.ts:97-146`, `:160-176`.
- **Ordem e falha:** guardas em sequência (legado, duplicado, período aberto); o controller captura com a mesma lista de pulo
  [OBS] `:97-125`; `crmController.ts:136`.
- **Órfão:** `crm.opportunity.won` sobrevive só como constante de legado, sem emissor [OBS ✔] `AccountingSyncPort.ts:99-105`.

## EFX-23 Ganchos do motor de tabelas dinâmicas (`RulePlugin`)

- **Nome e payload:** 6 fases (`beforeCreate`, `afterCreate`, `beforeUpdate`, `afterUpdate`, `beforeDelete`, `afterDelete`) com um
  `RuleContext` (`table`, `operation`, `before`, `after`, `repository`) [OBS ✔] `S/features/dynamicTables/rules/RuleTypes.ts:4-26`.
- **Emissor:** `DynamicTableService.runRules`, laço sequencial sem `try` [OBS ✔] `S/features/dynamicTables/services/DynamicTableService.ts:1038-1046`.
- **Ouvintes:** 10 plugins, na ordem de registro [OBS ✔] `S/features/dynamicTables/rules/RuleRegistry.ts:44-53`.

| Plugin | Tabela | Fases | O que grava em outras tabelas | Evidência |
|---|---|---|---|---|
| `SalesPlugin` | vendas, itens | todas | reserva e baixa de estoque, métricas do cliente, cancela agendamento ligado | [OBS] `plugins/SalesPlugin.ts:284-335`; `sales/stockSync.ts:97`, `:159`, `:251` |
| `StockMovementsApplyPlugin` | movimentações | só `before*` | **grava** o estoque em `productUnits` | [OBS ✔] `plugins/StockMovementsApplyPlugin.ts:86`, `:118`, `:133` |
| `LeadsPlugin` | leads, propostas, atividades | `before*`, `afterCreate`, `afterUpdate` | atividade, snapshot da proposta, último contato | [OBS] `plugins/LeadsPlugin.ts:194-211`, `:352-382` |
| `ProductAutoStockPlugin`, `UnitAutoStockPlugin` | produtos; unidades | `afterCreate` | cria linhas de estoque | [OBS] `:65`; `:61` |
| `LeadsSeedOnUnitPlugin` | unidades | `afterCreate` | cria funil e etapas | [OBS] `:27`, `:47` |
| `AppointmentsPlugin`, `EmployeesPlugin`, `GoalsPlugin`, `CommissionsPlugin` | — | só `before*` | validação (corpo do `CommissionsPlugin` não lido) | [OBS] coleta E |

- **Dependência de ordem:** as fases `before*` rodam **fora** da transação, com o repositório de validação; a gravação principal e as
  fases `after*` rodam dentro dela [OBS ✔] `DynamicTableService.ts:587`, `:602-603`, `:607-626`. Entre plugins da mesma tabela vale
  a ordem de registro (`UnitAutoStock` antes de `LeadsSeedOnUnit` em `units`); nada declara essa ordem como contrato.
- **Quando um ouvinte falha:** `after*` que lança desfaz a gravação principal; `before*` que lança impede a gravação
  [OBS ✔] `:605-606`, `:626`. Mas um `before*` que já **gravou** não é desfeito: o `StockMovementsApplyPlugin` altera o estoque
  "immediately before creating movement" e, se a criação falhar depois (regra avançada, unicidade, `afterCreate`), o estoque fica
  alterado sem a movimentação [OBS ✔] `StockMovementsApplyPlugin.ts:85-86`; [INF] da ordem em `DynamicTableService.ts:603-626` (F-23.1).
  `supports` que lança é tratado como "não se aplica", em silêncio [OBS ✔] `RuleRegistry.ts:29-35` (F-23.3).
- **Efeito externo dos ouvintes:** nenhum; nenhum plugin faz HTTP, LLM ou arquivo [OBS] grep da coleta em `rules/`.
- **Sem ouvinte / sem emissor:** as escritas dos plugins usam o repositório e não reemitem ganchos (não há cascata) [OBS] coleta E.

## EFX-24 `afterDataWrite` / `afterStructureWrite`: invalidação de cache depois de escrever

- **Nome e payload:** `afterDataWrite(ownerUserId)` e `afterStructureWrite(ownerUserId)` [OBS ✔] `S/features/integration/services/DynamicTableWriteEffects.ts:16-24`.
- **Emissores:** chamada manual depois da escrita, em 22 pontos de 10 arquivos: 3 controllers (8), `CrmPipelineService` (6),
  `PhysicalStockSync` (3), `RegisterPaymentService`, `SaleFiscalGuardService`, `SalesCancellationService`,
  `SystemProvisioningService`, `LuminarisAgentService` [OBS ✔] grep de `afterDataWrite(` com contagem por arquivo.
- **Ouvinte:** invalida o cache de KPI; na estrutura, também sincroniza o grafo de conhecimento, com falha capturada [OBS ✔] `:16-24`.
- **Ordem e falha:** síncrono e sem efeito externo. A dependência é do emissor: escrita que não chama deixa o KPI em cache velho;
  nada confere a lista de emissores [INF] (F-24.1).

## EFX-25 Callbacks ligados no boot: `aoEnfileirar` e `onAuthorized`

| Evento (sem nome próprio) | Emissor | Ouvinte | O que o ouvinte faz | Evidência |
|---|---|---|---|---|
| parâmetro legal publicado ou revogado | `LegalParameterService` (`this.aoEnfileirar()`) | `legalParamsRecalcScheduler.kick()`, ligado em `server.ts` | acorda o recálculo de apurações fora do ciclo | [OBS ✔] `S/features/legalParameters/services/LegalParameterService.ts:104`, `:115-117`, `:285`, `:309`; `S/server.ts:47` |
| credencial do PSC autorizada | `PscCredentialService.callback` (`this.onAuthorized(scope)`) | `enviarPendentesDaUnidade`, ligado na fábrica por `setOnAuthorized` | **reenvia ao fisco** os documentos `PENDING_SIGNATURE` (EFX-05) | [OBS ✔] `PSC:94-95`, `:194-201`; `S/lib/factory.ts:1711`; [OBS] `LIFE:550-568` |

- **Ordem e falha:** os dois rodam depois do commit do emissor. O `kick` é `setImmediate` em memória; se o processo cair, o ciclo de
  5 min pega a fila persistida [OBS] `S/jobs/LegalParamsRecalcScheduler.ts:73-81`. A falha do gancho do PSC vira `logger.warn`.
- **Sem ouvinte:** o padrão dos dois é função vazia; sem a ligação do boot, o evento some sem erro [OBS ✔] `LegalParameterService.ts:104`; `PSC:90`.

## EFX-26 `luminaris:session-expired` (front)

- **Nome e payload:** constante `SESSION_EXPIRED_EVENT`; `Event` sem payload [OBS ✔] `M/lib/api/sessionExpired.ts:6-9`.
- **Emissor:** `api-client`, em resposta 401 de chamada autenticada [OBS] `M/lib/api/api-client.ts:80`.
- **Ouvinte:** `AuthContext`: apaga o cookie e zera o usuário [OBS ✔] `M/lib/context/AuthContext.tsx:122-123`; [OBS] `:118-121`.
- **Ordem, falha, órfão:** um emissor, um ouvinte, nome em um arquivo só. Sem efeito externo. Nada a declarar.

## EFX-27 `app:notify` (front)

- **Nome e payload:** `CustomEvent('app:notify', { detail: { message, type, title? } })`; o nome é literal repetido no emissor e no
  ouvinte, e o tipo do `detail` só existe do lado do emissor [OBS ✔] `M/lib/notifications/notify.ts:23-24`; `M/lib/context/ToastContext.tsx:49`; [OBS] `notify.ts:11-15`.
- **Emissores:** a função `notify`, importada por 61 arquivos (contagem por grep, inclui testes) [OBS] coleta E.
- **Ouvinte:** `ToastContext` mostra o toast [OBS] `ToastContext.tsx:45-48`.
- **Falha e órfão:** sem `ToastProvider` montado o evento é descartado sem erro; o `console.log` de `notify.ts:22`, `:28` roda de
  qualquer forma [OBS] coleta E (F-27.1).

---

# Achados

Ordem: por ficha. Score = Impacto × Risco ÷ Esforço. "ZP" = a ação toca zona proibida do `CONTEXTO.md` e só anda com liberação do
dono para aquela execução. "Latente" = o código não está ligado em produção neste commit (bloco da Parte B, EFX-16). Linhas de
evidência sem ✔ nas fichas não foram reabertas pela sessão principal. Status inicial de todos: aberto. Os achados de declaração
(F-13.2, F-20.1, F-21.2, F-23.2, F-24.1, F-25.1, F-27.1) não têm tipo próprio na lista do tema e estão sob "dependência de ordem não
declarada", o mais próximo; a retipagem fica para a triagem.

| ID | Tipo | Descrição | Evidência | Dimensão | Classe | D | I | R | E | Score | Ação recomendada | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| F-01.1 | retry inseguro | O reenvio da cobrança `CREATING` depende de a chave `<id>:<attempt>` ser a mesma do primeiro envio; `attempt` nunca muda e nada fixa isso | [OBS ✔] `SVC:403`, `:307-308`; [OBS] grep sem incremento | DX: quem mexer em `attempt` duplica boleto sem um teste avisar | Representação | D1 (só teste) | 2 | 1 | 1 | 2.00 | teste de caracterização: reenvio usa a mesma chave e o mesmo `external_reference`; se já existir, nenhuma | aberto |
| F-02.1 | efeito antes da gravação | Cancelamento de cobrança sai sem intenção gravada; em queda, a varredura grava `CANCELLED` sem `cancelledById` e sem o evento `_CANCELLED` | [OBS ✔] `SVC:202-242`; [INF] queda | UX: trilha não diz quem cancelou | Correção | D3 (grava intenção; ZP pagamento) | 1 | 1 | 2 | 0.50 | gravar quem pediu antes da chamada, ou aceitar e documentar | aberto |
| F-04.1 | efeito duplicável | Pedido do relatório de liberações sem chave e sem marca de "já pedido"; pode gerar dois arquivos da mesma faixa no provedor | [OBS] `REL:214-219`, `PROV:162`; [INF] | AX: não há como saber se o pedido de ontem foi aceito | Produto | D5 | 1 | 1 | 2 | 0.50 | nenhuma por ora: o import fecha por `sha256` | aberto |
| F-06.1 | retry inseguro | Cancelamento de NF-e/NFC-e: sem intenção gravada e sem reconciliação. Resposta perdida deixa o documento `AUTHORIZED` aqui e cancelado no fisco; a repetição vira "rejeitado" | [OBS ✔] `LIFE:760-808`, `:296-298`, `:318`; `EMI:213-215`; [INF] cStat do evento repetido (Q-02) | UX: nota cancelada no fisco aparece válida, com lançamento vivo | Correção | D5 (muda o que vai ao fisco e quando; ZP fiscal; latente) | 3 | 2 | 2 | 3.00 | gravar o pedido antes da chamada e reconciliar por consulta; tratar a resposta de evento já registrado como sucesso depois de confirmar na consulta | aberto |
| F-06.2 | efeito sem rastro | O XML e o protocolo do evento de cancelamento não chegam ao serviço; fica só a auditoria | [OBS ✔] `EMI:209-215`; [OBS] `LIFE:883-902` | AX: não há artefato do evento para conferir | Correção | D3 (campo ou anexo novo; ZP fiscal; latente) | 2 | 2 | 2 | 2.00 | devolver e guardar o retorno do evento, como o XML autorizado (Q-03 decide a obrigação) | aberto |
| F-08.1 | retry inseguro | Inutilização com resposta perdida fica `REQUESTED` para sempre e bloqueia a faixa | [OBS] `VOID:153-159`; SM-11 | UX: faixa presa sem ação possível | Correção | D5 (nova consulta ao fisco; ZP fiscal; latente) | 2 | 2 | 2 | 2.00 | nenhuma nova: é o F-11.1 da SM (Q-02 de lá) | aberto |
| F-09.1 | efeito sem rastro | Consumo de assinatura do PSC é contado depois da assinatura, em transação separada | [OBS] `DfeAssinaturaResolver.ts:58-66`; [INF] queda | UX: contador de cota abaixo do real | Correção | D3 (latente) | 1 | 1 | 2 | 0.50 | aceitar e documentar, ou contar antes | aberto |
| F-12.1 | efeito duplicável | Anexo XML/PDF duplicado se o processo cair entre o upload e a gravação do id | [OBS ✔] `LIFE:1621-1623`, `:1638-1646` | DX: janela conhecida | Produto | D2 | 1 | 1 | 1 | 1.00 | nenhuma: decisão registrada (F-PA-3) | aberto |
| F-13.1 | efeito sem rastro | Chamada paga a LLM sem registro quando falha no meio (chat) e sempre (entrevista, embeddings) | [OBS] `CHAT:113-132`; coleta C, tabela F | AX: custo de IA por cliente não fecha com a fatura | Correção | D3 (registro aditivo) | 2 | 2 | 2 | 2.00 | gravar o uso por chamada, não por resposta; incluir entrevista e embeddings | aberto |
| F-13.2 | dependência de ordem não declarada | Cinco fluxos chamam LLM com cliente, timeout, retry e registro de uso diferentes, sem um lugar que diga isso | [OBS] coleta C, tabela F | DX: cada fluxo novo escolhe por conta própria | Representação | D1 (doc) | 1 | 1 | 1 | 1.00 | tabela única dos fluxos de IA no ADR ou no cabeçalho do cliente | aberto |
| F-14.1 | cadeia de eventos que termina em efeito externo sem proteção | Upload → job em memória → embedding pago: a queda perde o job e o arquivo; o watchdog só marca `FAILED` | [OBS ✔] `server.ts:90-110`; [OBS] `DOC:124-128` | UX: documento falha sem motivo e precisa ser reenviado | Produto | D4 (guardar o arquivo é dado novo) | 2 | 1 | 3 | 0.67 | decidir se o upload guarda o arquivo para reprocessar | aberto |
| F-14.2 | efeito duplicável | Pipeline sem transação: embedding que falha deixa trechos sem vetor e sem carimbo | [OBS] `PIPE:97-129` | UX: busca não acha um documento "processado em parte" | Correção | D2 | 1 | 2 | 2 | 1.00 | conferir se a reindexação cobre trecho sem carimbo; se não, apagar os trechos na falha | aberto |
| F-15.1 | efeito duplicável | Proposta do agente executa duas vezes em confirmação dupla ou repetida | [OBS ✔] `AGENT:258-296` | UX: registro duplicado criado pela IA | Correção | D3 | 3 | 2 | 1 | 6.00 | nenhuma nova: é o F-40.2 da SM (Q-03 de lá). Não contar duas vezes | aberto |
| F-16.1 | evento órfão | Runner de teammate, adaptadores de LLM e entradas `mcp:` existem sem gatilho: ouvinte sem emissor | [OBS ✔] grep sem chamador | AX: o código sugere uma função que não roda | Produto | D1 | 1 | 1 | 1 | 1.00 | nenhuma: incremento em construção (PR-10); registrar no nó do plano | aberto |
| F-17.1 | ouvinte que falha em silêncio | Falha de geração da Reinf e do upload de importação não alerta; ECD, ECF e exportação alertam | [OBS ✔] grep de `sendAlertWebhook`; [OBS] `ReinfService.ts:233-245` | UX: o operador só descobre na tela | Correção | D5 (passa a emitir alerta) | 1 | 2 | 1 | 2.00 | alinhar com os outros geradores | aberto |
| F-18.1 | efeito antes da gravação | Arquivo gravado antes da linha, sem compensação, no anexo do CRM e na Reinf | [OBS] `AttachmentService.ts:88-96`; `ReinfService.ts:233-245` | DX: arquivo órfão em disco, invisível à purga | Correção | D2 (apaga o arquivo recém-gravado) | 1 | 2 | 1 | 2.00 | apagar no `catch`, como `DocumentAttachmentService` | aberto |
| F-18.2 | efeito sem rastro | Job de exportação preso em `PROCESSING` depois de queda, sem varredura; o arquivo pode existir sem a linha `EXPORTED` | [OBS] coleta D; [INF] queda | UX: job "processando" para sempre | Correção | D3 | 2 | 1 | 2 | 1.00 | marcar `FAILED` no boot o `PROCESSING` antigo (SM-18) | aberto |
| F-18.3 | efeito duplicável | Duas gerações simultâneas do mesmo SPED criam dois jobs e dois arquivos | [INF] sem lock nem unicidade | UX: dois arquivos do mesmo período | Correção | D3 | 1 | 1 | 2 | 0.50 | conferir com INV-39; se confirmado, gate por tipo e período | aberto |
| F-19.1 | dependência de ordem não declarada | Na purga, os 4 primeiros passos não isolam erro: a falha de um impede os demais por 24 h | [OBS] `PurgeDeletedRecords.ts:116-130` | DX: prazo da LGPD estoura sem alerta | Correção | D3 | 1 | 1 | 1 | 1.00 | isolar cada passo e alertar | aberto |
| F-20.1 | dependência de ordem não declarada | O que cada agendador dispara para fora só se descobre lendo 8 arquivos | [OBS ✔] `server.ts:58-63`, `:77-110` | AX: um agente não sabe o que um ciclo pode enviar | Representação | D1 (doc) | 1 | 1 | 1 | 1.00 | tabela da EFX-20 no cabeçalho de `server.ts` ou no ADR de observabilidade | aberto |
| F-21.1 | dependência de ordem não declarada | A emissão ao vivo dos eventos `sale.*` depende de qual controller ou serviço escreveu; a proposta do agente e a atualização que quita não emitem; `sale.package.expired` só nasce no job | [OBS ✔] controller `:130-132`, `:160-161`; `AGENT:267-281`; grep de chamadores | DX: caminho de escrita novo esquece a ponte e ninguém percebe | Representação | D1 (declaração + teste da lista) | 3 | 2 | 2 | 3.00 | declarar, ao lado dos builders, a matriz evento × emissor ao vivo × passe do reconcile, e um teste que fixa a lista de chamadores | aberto |
| F-21.2 | dependência de ordem não declarada | `AccountingEvent` é um tipo único com opcionais; o comentário promete união discriminada | [OBS ✔] `AccountingSyncPort.ts:45-92` | DX: o compilador aceita `sale.cogs` sem `costCents` | Representação | D2 (tipos; nenhum valor muda) | 2 | 2 | 2 | 2.00 | união discriminada para os 6 `sale.*` na saída dos builders, com a porta aberta a `string` | aberto |
| F-21.3 | ouvinte que falha em silêncio | Ponte que falha não muda a resposta: a venda volta 201 sem lançamento, e o sinal é log mais pendência | [OBS] `SaleSalesAccountingBridge.ts:112-128` | UX: o usuário não sabe que a contabilização ficou para depois | Produto | D3 | 1 | 1 | 1 | 1.00 | nenhuma: melhor esforço por desenho; decidir se a tela mostra a pendência | aberto |
| F-21.4 | dependência de ordem não declarada | Estorno do cancelamento: 4 passos em um `try`, com saída antecipada no ramo `consumed` | [OBS] `SaleReversalBridge.ts:78-131` | DX: a ordem só existe na sequência do código | Representação | D1 (só teste) | 2 | 2 | 2 | 2.00 | teste de caracterização da ordem e da interrupção | aberto |
| F-23.1 | efeito antes da gravação | `StockMovementsApplyPlugin` grava o estoque em gancho `before*`, fora da transação; se a movimentação não for criada, o estoque fica alterado. A INV-26 diz "dentro da tx do motor" | [OBS ✔] `StockMovementsApplyPlugin.ts:85-86`; `DynamicTableService.ts:587`, `:602-603`, `:626` | UX: saldo de estoque sem movimentação que o explique | Correção | D3 (ZP motor de plugins) | 2 | 2 | 2 | 2.00 | mover a gravação do estoque para a fase `after*`, como o `SalesPlugin` | aberto |
| F-23.2 | dependência de ordem não declarada | Contrato dos ganchos não está escrito: `before*` fora da transação, `after*` dentro, ordem igual à do registro | [OBS ✔] `RuleTypes.ts:17-26`; `RuleRegistry.ts:44-53` | DX: quem escreve plugin grava no `before*` sem saber | Representação | D1 (comentário + teste da ordem; ZP motor) | 2 | 1 | 1 | 2.00 | JSDoc em `RulePlugin` e teste que fixa a ordem de registro | aberto |
| F-23.3 | ouvinte que falha em silêncio | `supports` que lança vira "não se aplica", sem log | [OBS ✔] `RuleRegistry.ts:29-35` | DX: bug no `supports` desliga o plugin sem aviso | Correção | D3 (ZP motor) | 2 | 1 | 1 | 2.00 | logar a exceção | aberto |
| F-24.1 | dependência de ordem não declarada | `afterDataWrite` é chamado à mão em 22 pontos de 10 arquivos; escrita que esquece deixa o KPI velho | [OBS ✔] grep | DX: cada caminho de escrita novo precisa lembrar | Representação | D1 (teste da lista) | 1 | 2 | 2 | 1.00 | teste que fixa a lista de emissores | aberto |
| F-25.1 | dependência de ordem não declarada | Dois eventos por callback, sem nome, com padrão vazio: sem a ligação do boot somem em silêncio | [OBS ✔] `LegalParameterService.ts:104`; `PSC:90`; `server.ts:47` | AX: a cadeia "autorizou o PSC → reenvia ao fisco" não aparece em busca | Representação | D1 (declaração) | 1 | 1 | 1 | 1.00 | nomear e declarar junto dos demais eventos (F-21.1) | aberto |
| F-27.1 | dependência de ordem não declarada | `app:notify`: nome literal em dois arquivos e `detail` sem tipo no ouvinte | [OBS ✔] `notify.ts:24`; `ToastContext.tsx:49` | DX: renomear de um lado quebra o toast sem erro | Representação | D2 | 1 | 1 | 1 | 1.00 | constante e tipo do `detail` em um arquivo, como `sessionExpired.ts` | aberto |

**Totais:** 30 achados. Representação 10, Correção 15, Produto 5. Por tipo: efeito duplicável 5, efeito antes da gravação 3, efeito
sem rastro 4, retry inseguro 3, evento órfão 1, ouvinte que falha em silêncio 3, dependência de ordem não declarada 10, cadeia sem
proteção 1.

---

# Fechamento

## 1. Cobertura

**Método:** cinco coletas por subagente (pagamento, fiscal, IA, arquivos e jobs, eventos), cada uma devolvendo fatos com
`arquivo:linha`, sem classificar. A sessão principal reabriu as linhas marcadas ✔ (as que sustentam F-06.1, F-15.1, F-21.1, F-23.1,
F-23.3, o estado de ligação do adaptador `sefaz` e do teammate, e os fluxos de cobrança). **O resto das evidências é [OBS] de coleta
não reaberta.**

**Varrido (por coleta ou leitura direta):**
- `S/features/accounting/collection/**`, `CollectionChargeService`, `ReleaseReportService`, `PaymentAccountService` (só a busca por chamada externa), `S/lib/outboundHttp.ts`.
- `S/features/accounting/dfe/**`, `FiscalDocumentEmissionService`, `FiscalDocumentLifecycleService`, `dfeEnvio`, `NfceContingenciaService`, `FiscalNumberVoidService`, `PscCredentialService`, `DfeAssinaturaResolver`, `S/lib/reinf.ts`, `ReinfService`.
- `S/lib/llm/**`, `S/lib/openai/**`, `S/lib/embedding/**`, `S/lib/vector/embedding.ts`, `S/features/chat/services/**`, `S/features/teammates/services/**`, `S/features/interview/**` (só as chamadas de LLM), `S/features/documents/services/**`.
- `S/lib/attachmentStorage.ts` e todos os que o importam; `S/lib/alertWebhook.ts`; `AccountingDeliveryService`; `S/jobs/*Scheduler.ts`, `PurgeDeletedRecords.ts`, `dfePollPending.job.ts`; `S/server.ts`.
- `S/features/accounting/sync/**`, `S/controllers/dynamicTablesController.ts` (linhas 112-167), `S/features/dynamicTables/rules/**`, `DynamicTableService.ts` (só os pontos de `runRules`).
- `M/**`: só grep de eventos de `window` e canais (`dispatchEvent`, `CustomEvent`, `BroadcastChannel`, `postMessage`, `EventSource`, `WebSocket`).

**Não varrido, ou varrido só em parte, e por quê (orçamento de contexto):**
- `S/jobs/accountingSyncReconcile.job.ts` (2.690 linhas): lido só por grep. A coluna "reemissor" da EFX-21 vem de nomes de função, não da leitura dos passes.
- `S/jobs/*Cli.ts` (13 CLIs, entre eles `rekeyLegacyUnitCli`, `migratePlano4NiveisCli`, `installSectorKitCli`, `upgradeSectorKitsCli`): não lidos. Podem ter efeito irreversível em dado.
- `S/features/crm/**` (`CrmPipelineService` e a conversão de lead), `S/features/sales/**` além dos pontos de chamada das pontes, `S/features/packages/**` (aceite e PDF), `S/features/onboarding/**` além do `deleteFile`, `S/features/sectorKits/**`, `S/features/accountingBinding/**`, `S/features/legalParameters/**` além do callback, `TaxAssessmentRecalcService.processarPendentes`.
- Corpos não lidos e citados nas fichas: `pollEventosOnce`, `reinfBatchController`, `CommissionsPlugin`, `sales/commissions`, `dynamicTableVersionsController` (linha 87), o callback `afterCreateInTx` do `ReleaseReportService`, `KnowledgeGraphService.syncGraph`, `GeminiLlmProvider`, `S/lib/monitoring.ts`, `S/lib/pdf.ts`.
- Middlewares de limite de custo (`openAiCostLimiter`): definição não localizada.
- `M/**`: nenhuma leitura de tela. Duplo envio de formulário (dois POST por duplo clique) e repetição automática de chamada no cliente não foram examinados. É a maior lacuna para o cenário "duas requisições simultâneas", que aqui foi lido só no servidor.
- `S/prisma/schema.prisma`: só as linhas citadas pelas coletas.
- Nenhum cenário foi executado. Corrida e queda são [INF] sempre que a evidência é ausência de proteção.

## 2. Abaixo do piso

- **Leitura em API de terceiro, sem efeito lá:** `S/features/accounting` 5 (`getCharge`, `listReleaseReports`, `downloadReleaseReport`, `NFeConsultaProtocolo4`, `certificate-discovery` do PSC); `S/features/fx` 1 (PTAX do BCB). **Total 6.**
- **Geração em memória sem publicar:** `S/features/accounting` 1 (DANFE em PDF); `S/features/packages` 1 (PDF do aceite). **Total 2.**
- **Registro sem saída:** `AccountingDeliveryService` (marca `SENT`; o envio é do operador). **Total 1.**
- **Log em disco:** `S/lib` 2 (`accessLog`, `logger`, NDJSON diário).
- **Eventos de processo e de stream** (emissor e ouvinte são o runtime): `S/server.ts` 4; `S/middleware` 2; `S/controllers` 3; `SefazSoapClient` 1. **Total 10.**
- **Timers sem efeito externo:** `vecOrphanSweepScheduler` sem `stop` no encerramento; watchdog de documento. **Total 2.**
- **Eventos DOM nativos no front** (`keydown`, `mousemove`, `visibilitychange`, `online`): não contados por arquivo.
- **E-mail, SMS, WhatsApp, push:** não localizado em `S/` nem em `server/package.json` (padrão na coleta D). Zero efeitos.

## 3. As 10 ações de maior score com Classe = Representação e D ≤ D2

Ordem: Score; no empate, Impacto maior, depois Esforço menor, depois ID.

| # | ID | Ação | Score | D |
|---|---|---|---|---|
| 1 | F-21.1 | declarar a matriz evento `sale.*` × emissor ao vivo × passe do reconcile, com teste que fixa a lista de chamadores das pontes | 3.00 | D1 |
| 2 | F-01.1 | teste de caracterização: o reenvio da cobrança usa a mesma chave de idempotência | 2.00 | D1 |
| 3 | F-23.2 | escrever o contrato dos ganchos (`before*` fora da transação, `after*` dentro, ordem de registro) e fixar a ordem em teste. Zona proibida (motor) | 2.00 | D1 |
| 4 | F-21.2 | união discriminada para os 6 eventos `sale.*` na saída dos builders | 2.00 | D2 |
| 5 | F-21.4 | teste de caracterização da ordem dos 4 estornos do cancelamento | 2.00 | D1 |
| 6 | F-13.2 | tabela única dos fluxos de IA (cliente, timeout, retry, onde o uso é gravado) | 1.00 | D1 |
| 7 | F-20.1 | tabela do que cada agendador dispara para fora | 1.00 | D1 |
| 8 | F-25.1 | nomear e declarar os dois eventos por callback | 1.00 | D1 |
| 9 | F-27.1 | constante e tipo do `detail` de `app:notify` em um arquivo | 1.00 | D2 |
| 10 | F-24.1 | teste que fixa a lista de emissores de `afterDataWrite` | 1.00 | D1 |

São exatamente os 10 achados de Representação. F-21.1 e F-25.1 cabem no mesmo arquivo de declaração, mas pela regra de um PR por
ficha ficam separados.

## 4. Achados de Classe = Correção, por score

Mesma ordem de desempate. Nenhum entra em implementação sem aprovação um a um; cada um segue por `sessao-instrumentacao` e
`sessao-correcao`. Os de D5 ficam só como recomendação, pela regra do tema.

| # | ID | Defeito | Ação recomendada | Score | D | Depende de |
|---|---|---|---|---|---|---|
| 1 | F-15.1 | proposta do agente executa duas vezes | nenhuma nova: F-40.2 da SM | 6.00 | D3 | Q-03 da SM |
| 2 | F-06.1 | cancelamento de NF-e/NFC-e sem intenção gravada e sem reconciliação | gravar o pedido antes e reconciliar por consulta | 3.00 | D5 | Q-02; latente |
| 3 | F-23.3 | `supports` que lança desliga o plugin em silêncio | logar a exceção | 2.00 | D3 | zona proibida |
| 4 | F-06.2 | retorno do evento de cancelamento não é guardado | devolver e guardar o XML e o protocolo | 2.00 | D3 | Q-03; latente |
| 5 | F-08.1 | inutilização presa em `REQUESTED` | nenhuma nova: F-11.1 da SM | 2.00 | D5 | Q-02 da SM; latente |
| 6 | F-13.1 | chamada paga a LLM sem registro de uso | gravar o uso por chamada | 2.00 | D3 | nada |
| 7 | F-23.1 | estoque gravado em gancho `before*`, fora da transação | mover para `after*` | 2.00 | D3 | Q-05; zona proibida |
| 8 | F-17.1 | Reinf e upload de importação falham sem alerta | alinhar com os outros geradores | 2.00 | D5 | nada |
| 9 | F-18.1 | arquivo órfão no anexo do CRM e na Reinf | apagar no `catch` | 2.00 | D2 | nada |
| 10 | F-18.2 | job de exportação preso em `PROCESSING` | marcar `FAILED` no boot | 1.00 | D3 | nada |
| 11 | F-19.1 | passo da purga que falha bloqueia os outros | isolar e alertar | 1.00 | D3 | nada |
| 12 | F-14.2 | trechos sem vetor depois de falha do embedding | conferir a reindexação; senão, apagar na falha | 1.00 | D2 | nada |
| 13 | F-02.1 | cancelamento de cobrança perde o autor em queda | gravar quem pediu antes da chamada | 0.50 | D3 | zona proibida |
| 14 | F-09.1 | consumo do PSC contado depois | aceitar e documentar | 0.50 | D3 | latente |
| 15 | F-18.3 | geração simultânea do mesmo SPED | conferir com INV-39 | 0.50 | D3 | nada |

F-13.1, F-18.1, F-18.2, F-19.1, F-14.2, F-09.1 e F-18.3 vêm de linhas de coleta que a sessão principal não reabriu. Todo efeito de
queda ou de corrida citado é [INF].

## 5. Questões abertas

**Q-01: por quanto tempo o provedor guarda a chave de idempotência (F-01.1, EFX-01).**
- Dúvida: o reenvio da `CREATING` acontece até o vencimento da cobrança; se o provedor esquecer a chave antes disso, o reenvio cria uma segunda ordem.
- Alternativas: (a) confirmar a retenção na documentação do provedor e limitar a janela de reenvio a ela; (b) antes de reenviar, buscar a ordem por `external_reference`; (c) nada.
- Recomendação: (a), com (b) se a retenção for menor que o vencimento. Custo de (b): uma chamada a mais por reenvio (D5).
- Bloqueado: nada; só a nota de risco da EFX-01.

**Q-02: o que o fisco devolve para um evento de cancelamento repetido, e como o sistema deve ler isso (F-06.1, EFX-07).**
- Dúvida: o adaptador trata como rejeição todo cStat que não seja 135, 155 ou 501. Não foi conferido qual código vem para evento já registrado. Conferência na triagem, por `docs/operating-manual/VERIFICACAO-LEGAL.md`.
- Alternativas: (a) gravar o pedido antes da chamada e, na dúvida, consultar a nota e aplicar o estado real; (b) tratar o código de duplicidade como "já cancelado"; (c) deixar como está até o transporte ser ligado.
- Recomendação: (a), porque não depende de adivinhar código. Custo: uma marca de pedido em voo para NF-e/NFC-e (a de NFS-e já existe) e uma consulta a mais; D5 e zona proibida.
- Bloqueado: F-06.1.

**Q-03: guardar o retorno do evento de cancelamento é obrigação? (F-06.2).**
- Dúvida de domínio regulado: pertence à descoberta do tema G. Aqui só se registra que o artefato não é guardado.
- Alternativas: (a) guardar como anexo do documento; (b) só o protocolo em coluna; (c) nada.
- Recomendação: (a), pela simetria com o XML autorizado. Custo: schema aditivo (zona proibida).
- Bloqueado: F-06.2.

**Q-04: depender do reconcile para contabilizar venda finalizada fora do controller é intencional? (F-21.1).**
- Dúvida: a proposta do agente e a atualização genérica que quita a venda não emitem ao vivo; o lançamento sai em até 5 min pelo job.
- Alternativas: (a) intencional: só declarar e testar a lista; (b) a confirmação da proposta passa a chamar as pontes; (c) mover a emissão para um serviço de escrita de venda único.
- Recomendação: (a) agora (é o F-21.1, Representação); (b) vira achado de Correção se o dono quiser. Custo de (b): muda quando o lançamento nasce (D3).
- Bloqueado: nada.

**Q-05: gancho `before*` pode gravar? (F-23.1, F-23.2).**
- Alternativas: (a) não: `before*` só valida, e a gravação do estoque vai para `after*`; (b) sim, e a fase `before*` passa a rodar dentro da transação; (c) manter e documentar o risco.
- Recomendação: (a). Custo: tocar um plugin e o contrato do motor (zona proibida); o comentário de `DynamicTableService.ts:602` explica por que `before*` está fora ("avoid long locks"), o que pesa contra (b).
- Bloqueado: F-23.1 e o texto do F-23.2. A INV-26 precisa de correção de uma frase ("dentro da tx do motor").

**Q-06: escrita interna feita pelo agente conta como efeito externo neste tema?**
- A EFX-15 não sai do processo. Foi fichada porque o pedido listou as ferramentas do agente. Alternativas: (a) manter; (b) tirar e deixar só na SM-40.
- Recomendação: (a). Bloqueado: nada.
