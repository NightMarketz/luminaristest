# BE-INCR-CONTRATOS-CARTAO — cartão recorrente do contrato pela assinatura do Mercado Pago (BRIEF 2 de 2, servidor e tela)

> **Verdade:** o desenho está completo e **sem fork novo**. No cartão, o ciclo do contrato nasce da **cobrança que o
> provedor gera**, lida por consulta; o aviso do provedor só acelera. Nenhum dado de cartão passa por tela ou servidor
> nosso. Pagamento aprovado não baixa título.
> **Risco:** a documentação pública do Mercado Pago não diz seis coisas que o código precisa saber (§3.2). Elas viram
> um roteiro em conta de teste, que é **gate humano** e vem antes do primeiro PR de código. Nada foi executado. A
> página de avisos diz que o painel **não** configura avisos para assinaturas, e a referência não lista o campo que
> faria isso por assinatura: por isso o desenho não depende de aviso.

Sessão de planejamento. Não traz código e não é `executa`. Lê-se depois do BRIEF 1,
[`BE-INCR-CONTRATOS-RECORRENTES-brief.md`](BE-INCR-CONTRATOS-RECORRENTES-brief.md); o que está lá não se repete.
Graus: **V** = li nesta sessão (código em `bc6b61ca0`; páginas do provedor em 22/12/2026) · **I** = inferido ·
**A** = assumido.

## Resumo para o dono

- **O que entrega:** o cliente autoriza o cartão na página do Mercado Pago, por QR no balcão ou por link no e-mail.
  Daí em diante o Mercado Pago cobra sozinho todo ciclo, e o sistema registra a venda, o título e a cobrança.
- **Quem manda na data:** o Mercado Pago. O sistema não adivinha a data; ele lê a cobrança que apareceu.
- **Cartão recusado:** o Mercado Pago tenta de novo por conta dele, **sem número nem prazo publicados**. O sistema não
  conta tentativa: mostra "em nova tentativa". Enquanto o provedor tenta, o sistema **não deixa** emitir boleto ou Pix
  do mesmo mês, para o cliente não pagar duas vezes.
- **O que não muda:** dinheiro aprovado no cartão não baixa o título sozinho; a baixa sai na conciliação.
- **O cliente precisa ter e-mail no cadastro:** o Mercado Pago exige.
- **Antes do código:** um teste de uma hora em conta de teste do Mercado Pago, feito por uma pessoa, com seis
  perguntas (§3.2).
- **Tamanho:** 4 PRs. O último liga a chave dos contratos.

## Contexto

| Campo | Conteúdo |
|---|---|
| Item a planejar | Nó [`CONTRATOS-RECORRENTES`](../plano/nos/CONTRATOS-RECORRENTES.md), incremento 3 do [`PRE-ADR-RECEITA-RECORRENTE`](../adr/PRE-ADR-RECEITA-RECORRENTE.md) §8 e a §3.9 |
| Autorização | Dono, chat, 22/12/2026, 8º questionário: "Já com cartão na 1ª entrega". O mesmo campo `autorizacao` do nó. **Cobre exatamente o item?** Sim: planejar. Não cobre código |
| Insumos lidos | PRE-ADR §3.9, §7, §8.2, §9; [`ADR-INCR-PAYMENT-PROVIDER-COLLECTION`](../adr/ADR-INCR-PAYMENT-PROVIDER-COLLECTION.md) PP-D4, PP-D5, §8.1; BRIEF 1; `BE-INCR-ESTORNO-PAGAMENTO-brief.md` §2.6 (em branch); o código do §1; as páginas do §3 |
| Nós vizinhos | Consome: BRIEF 1 (ciclo), [[F5]] (porta, cobrança, aviso), [[EMAIL-CONECTORES]] (link por e-mail), `ESTORNO-PAGAMENTO` (BRIEF em branch: contestação). É consumido por: nenhum |

## 1. O que foi medido no código

Caminhos a partir de `server/src/`.

| # | Fato | Onde | Grau |
|---|---|---|---|
| K1 | A porta de cobrança tem criar, consultar e cancelar cobrança, conferir aviso e relatório. Não tem assinatura | `features/accounting/ports/CollectionProviderPort.ts:97-109` | V |
| K2 | O adaptador usa a API de **ordens** (`/v1/orders`). A assinatura é outra família (`/preapproval`, `/authorized_payments`) | `features/accounting/adapters/collection/MercadoPagoCollectionProvider.ts:70-90` | V |
| K3 | O aviso é conferido pela assinatura do cabeçalho com `data.id`; falha responde 401 **sem escrita**; válido, o recurso é consultado de novo e o estado troca por condição. Aviso de ordem que não é nossa responde 200 | `MercadoPagoCollectionProvider.ts:94-124`; `features/accounting/services/CollectionChargeService.ts:272-303` | V |
| K4 | A URL do aviso leva o id da conta de pagamento e é cadastrada no painel da aplicação do salão | `ADR-INCR-PAYMENT-PROVIDER-COLLECTION.md:159-165` | V |
| K5 | `CollectionCharge.kind` é `BOLETO` ou `PIX`. A chave `(paymentAccountId, providerRef)` é única. `expiresAt` e `payerSnapshotJson` são obrigatórios | `features/accounting/models/CollectionCharge.model.ts:12`; `prisma/schema.prisma:3303-3345` | V |
| K6 | O job de consulta relê cobrança `PENDING` e `CREATING` chamando `getCharge` da API de ordens | `CollectionChargeService.ts:306-309`; `jobs/CollectionChargePollScheduler.ts:42` | V |
| K7 | Cobrança `PENDING` é "viva": o título não aceita outra enquanto ela existir | `prisma/migrations/20261011130000_collection_charge_one_live_per_receivable/migration.sql` | V |
| K8 | A credencial é do salão, cifrada, e só é aberta em memória no serviço | `CollectionProviderPort.ts:23-28`; `CollectionChargeService.ts:637-644` | V |

## 2. Desenho

### 2.1 Autorizar o cartão

1. O dono contrata com `collection = CARD`. O contrato nasce `AWAITING_CARD` e não fatura (BRIEF 1, §2.2). Cliente sem
   e-mail: 400 `CONTRACT_CARD_EMAIL_REQUIRED` (P-b).
2. **Intenção antes do efeito:** grava `ContractCardSubscription` em `CREATING`, com o nosso id.
3. Chama `POST /preapproval` com `status: pending`, sem cartão: motivo (nome do plano, até 60 caracteres), e-mail do
   cliente, valor, frequência, data de fim se houver, `external_reference` = o nosso id e `back_url` = a página pública
   "pode fechar esta janela". Recebe o id e o `init_point` (P-a). Grava `PENDING_AUTH` com os dois.
4. A tela mostra o **QR do `init_point`**, desenhado no navegador, e os botões "copiar link" e "enviar por e-mail"
   (`enqueue`, finalidade `CONTRACT_CARD_LINK`, chave `card-link:<subscriptionId>`).
5. O cliente autoriza na página do Mercado Pago. Pode seguir sem conta (P-g).
6. O sistema descobre por **consulta** (`GET /preapproval/{id}`): a tela pede "atualizar" (no máximo 1 consulta a cada
   10 segundos por assinatura) e o job consulta toda assinatura `PENDING_AUTH` a cada 10 minutos. `authorized`: a
   assinatura vira `AUTHORIZED` e o contrato `AWAITING_CARD → ACTIVE`, na mesma transação, por troca condicional.

| Se caiu depois de… | Estado | Quem retoma | O que refaz |
|---|---|---|---|
| passo 2 | `CREATING` sem `providerRef` | o job, depois de 10 min | chama de novo. Pode sobrar uma assinatura `pending` órfã no provedor: ela não cobra ninguém e o provedor a cancela em 3 meses (P-d). A busca por `external_reference` entra no roteiro (Q4) |
| passo 3 | `PENDING_AUTH` | a tela ou o job | consulta |
| cliente autorizou e o servidor caiu | `PENDING_AUTH`, provedor `authorized` | o job | ativa o contrato |

Link sem uso: o contrato fica `AWAITING_CARD`. Com 3 meses o provedor cancela (P-d); a assinatura vira `CANCELLED` e a
tela oferece gerar outro link.

### 2.2 A cobrança do provedor vira ciclo

No contrato `CARD` o job do BRIEF 1 **não cria ciclo pelo relógio**. A fonte é uma só: a lista de cobranças da
assinatura (`GET /authorized_payments/search?preapproval_id=`, P-e), lida a cada hora por assinatura `AUTHORIZED` ou
`PAUSED`, e na hora quando um aviso chegar (§2.6).

Para cada cobrança lida, `CardCycleService.applyProviderCharge`:

| Passo | O que faz | Pode recusar? |
|---|---|---|
| 1. Confere | a assinatura é nossa e viva; `debit_date` ≤ hoje (cobrança só agendada espera) | sim, sem efeito |
| 2. Acha ou cria o ciclo | por `providerChargeRef` (chave única). Não achou: se `debit_date` cai depois do fim do último ciclo, cria o ciclo `PENDING` com `periodStart = debit_date` e o preço do contrato; se cai **dentro** de um ciclo já existente, liga a cobrança a esse ciclo (nova tentativa com outro id, Q2) | colisão com ciclo de outro `providerChargeRef` no mesmo `periodStart`: pendência `CARD_CYCLE_COLLISION` |
| 3. Fatura | os passos 3 a 9 do BRIEF 1, §2.3 (`billCycle`) | os de lá |
| 4. Registra a cobrança | `CollectionCharge` do título do ciclo: `kind = CARD_SUBSCRIPTION`, `providerRef` = id da cobrança do provedor, estado pelo mapa do §2.3 | P2002 = já existe: troca o estado por condição |
| 5. Confere o valor | `transaction_amount` ≠ valor do ciclo: pendência `CARD_AMOUNT_MISMATCH`, com alerta. **Nada é ajustado** | — |

- **Queda em qualquer passo:** a próxima consulta relê a mesma cobrança e repete; cada passo tem a sua chave.
- **Duas consultas ao mesmo tempo** (job e aviso): a chave do ciclo e a da cobrança deixam um só criar.
- **Calendário que se afasta:** contrato `CARD` `ACTIVE` com `next_payment_date` do provedor vencido há mais de 2 dias
  e nenhuma cobrança nova: pendência `CARD_SCHEDULE_DRIFT`, com alerta. O sistema não cria ciclo por conta própria.
- **Atraso:** vale a regra do BRIEF 1. O provedor pode continuar a cobrar o mês seguinte com o anterior em aberto: a
  cobrança nova cria o ciclo novo (é dinheiro que pode entrar), e a pendência `CARD_CHARGE_WHILE_UNPAID` avisa.

### 2.3 Estados: o que lemos, não o que contamos

```ts
// puros, em models/, com teste de tabela
mapPreapprovalStatus(s): 'PENDING_AUTH' | 'AUTHORIZED' | 'PAUSED' | 'CANCELLED' | null   // null = desconhecido: não muda, loga
mapSubscriptionCharge(status, paymentStatus): CollectionChargeStatus | null
```

| Cobrança do provedor (P-f) | `payment.status` | Nosso estado | Efeito |
|---|---|---|---|
| `scheduled` | — | (não registra antes do dia) | — |
| `recycling` | qualquer | `PENDING` | "em nova tentativa"; o título segue aberto e **viva** (K7): boleto e Pix recusados |
| `processed` | `approved` | `PAID` | "Pagamento aprovado em ‹data›. A baixa ainda não ocorreu"; não baixa (PP-D5) |
| `processed` | `rejected`, `cancelled` ou ausente | `FAILED` | o título fica livre para boleto, Pix ou balcão |
| `processed` | `refunded` | `REFUNDED` | segue o `ESTORNO-PAGAMENTO` |
| `processed` | `in_mediation` | `PAID`, com o detalhe cru | disputa proposta (§2.5) |
| `processed` | `charged_back` | `CHARGED_BACK` | disputa proposta (§2.5) |
| `cancelled` | — | `CANCELLED` | título livre |
| par desconhecido | — | não muda | aviso no log e contagem no resumo do job |

`retry_attempt` é gravado em `attempt`, só para a tela. **Nenhuma regra lê o número.**

| Assinatura | Contrato |
|---|---|
| `authorized` | `ACTIVE` (ou `UNPAID`, pela regra do título) |
| `paused` (o provedor pausa quando a cobrança vence sem pagar, P-h) | não muda sozinho; a tela mostra "cartão pausado pelo provedor". O atraso do título leva a `UNPAID` |
| `cancelled`, sem pedido nosso | `UNPAID`, com o motivo "cartão desligado pelo provedor". **Não cancela o contrato** |
| `cancelled`, com `cancelRequestedAt` | conclui o cancelamento (§2.4) |

Com o contrato `UNPAID` e a cobrança ainda `recycling`, a tela diz: "O Mercado Pago ainda está tentando. Boleto e Pix
liberam quando a tentativa terminar." Pausar ou cancelar a assinatura **não** para a tentativa em curso (P-i).

### 2.4 Cancelar, trocar cartão, mudar preço e mudar a forma de cobrança

Em todos, a intenção é gravada antes da chamada ao provedor, e a consulta conclui o que ficou pela metade.

- **Cancelar o contrato:** grava `cancelRequestedAt`, motivo e modo; `PUT /preapproval/{id}` com `status: cancelled`
  (definitivo, P-j); depois o contrato vira `CANCELLED`. Provedor fora do ar: 502 `provider_unavailable`, o contrato
  segue vivo com o pedido gravado, e o job repete. Cobrança que ainda entrar (P-i) é do ciclo já faturado.
- **Trocar o cartão:** assinatura **nova** (link ou QR), com `replacesId`. Quando a nova fica `AUTHORIZED`, a antiga
  recebe `PUT cancelled`. Uma só assinatura viva por contrato: índice parcial. Enquanto houver cobrança `recycling` da
  antiga, a nova só começa no ciclo seguinte (`start_date`).
- **Reajuste:** a troca de preço nasce no BRIEF 1. Aqui: logo depois de registrar a última cobrança anterior a
  `effectiveFrom`, o job faz `PUT` com o valor novo e grava `providerSyncedAt`. Cobrança já gerada mantém o valor
  antigo (P-k): cai na pendência `CARD_AMOUNT_MISMATCH`, e uma pessoa decide. Assinatura pausada recusa o `PUT` (P-k):
  pendência `CARD_PRICE_SYNC_FAILED`.
- **`CARD → MANUAL`:** cancela a assinatura e, concluído, `collection = MANUAL` com `nextCycleStart` = fim do último
  ciclo + 1. **`MANUAL → CARD`:** cria a assinatura com `start_date = nextCycleStart`; autorizada, `collection = CARD`.

### 2.5 Contestação e reembolso

A cobrança já recebe `CHARGED_BACK` e `REFUNDED`. O efeito no título e no razão é do `ESTORNO-PAGAMENTO`. Este BRIEF
entrega o mapa puro `mapSubscriptionDispute(paymentStatus)` (`in_mediation` → aberta; `charged_back` → o provedor diz
perdida; `refunded` → reembolso) e chama a mesma função de disputa de lá (§2.6 dele, chave `(kind, providerRef)`). O
vocabulário é o de pagamentos, não o de ordens. Enquanto o `ESTORNO-PAGAMENTO` não estiver na `main`: só o estado e a
pendência `CARD_DISPUTE_NEEDS_REVIEW`. O que a contestação faz com a assinatura não está na documentação (Q5).

### 2.6 Aviso do provedor: acelera, não sustenta

A rota pública é a de hoje (K3, K4). Aviso válido cujo `data.id` não é ordem nossa: procura assinatura nossa com esse
id; não achou, consulta `GET /authorized_payments/{id}` e usa o `preapproval_id`; não é nosso, responde 200. O corpo
do aviso não muda estado (PP-D4): só escolhe qual consulta fazer. Aviso inválido responde 401, sem escrita, como hoje;
essa rota não tem sessão de usuário. Se os avisos de assinatura nunca chegarem (Q1), nada quebra: a consulta por hora
entrega tudo, com até 1 hora de atraso.

### 2.7 Dado de cartão e dado pessoal

- Número, validade, código de segurança e `card_token_id` **nunca** entram em rota, DTO, banco, log ou auditoria. Os
  DTOs deste BRIEF são `.strict()` e não têm esses campos. Guardamos só o id da assinatura, o `init_point` e o estado.
- Vai ao Mercado Pago: e-mail do cliente, nome do plano e valor. Base: execução do contrato (LGPD, art. 7º, V, citado
  no BRIEF da régua de cobrança; não reli a lei aqui).
- O `init_point` é segredo de quem paga: fica fora da auditoria e do log.

## 3. Mercado Pago: o que a documentação diz e o que não diz

### 3.1 Confirmado (páginas abertas nesta sessão, 22/12/2026)

Base dos endereços: `https://www.mercadopago.com.br/developers/pt/`.

| # | Fato | Página |
|---|---|---|
| P-a | `POST /preapproval` com `status: pending` devolve o id e o `init_point`; o pagador escolhe o meio de pagamento no checkout do Mercado Pago | [`pending-payments`](https://www.mercadopago.com.br/developers/pt/docs/subscriptions/integration-configuration/subscription-no-associated-plan/pending-payments) |
| P-b | `payer_email` é obrigatório. `reason` (até 60 caracteres) e `back_url` são obrigatórios sem plano. `frequency_type` aceita `days` e `months` | [referência `create-preapproval`](https://www.mercadopago.com.br/developers/pt/reference/online-payments/subscriptions/create-preapproval/post) |
| P-c | `billing_day` vai de 1 a 28, só vale no mensal e não muda depois de criada | [`subscription-management`](https://www.mercadopago.com.br/developers/pt/docs/subscriptions/subscription-management) e a referência |
| P-d | Assinatura `pending` há mais de 3 meses é cancelada. Pausada por 90 dias é cancelada e não reativa. `start_date` até 2 anos à frente | `subscription-management` |
| P-e | `GET /authorized_payments/search` filtra por `preapproval_id`; `limit` de 1 a 15, padrão 12 | [referência `search-authorized-payments`](https://www.mercadopago.com.br/developers/pt/reference/online-payments/subscriptions/search-authorized-payments/get) |
| P-f | A cobrança tem `status` `scheduled`, `processed` ("cobrado ou que excedeu o número de tentativas"), `recycling` ("em tentativa de cobrança") ou `cancelled`; `debit_date`; `retry_attempt` ("quantidade de tentativas"); e `payment` com `id`, `status` e `status_detail` | [referência `get-authorized-payment`](https://www.mercadopago.com.br/developers/pt/reference/online-payments/subscriptions/get-authorized-payment/get) |
| P-g | O comprador pode "usar uma conta do Mercado Pago ou continuar sem conta". No Brasil, cartão de crédito; débito só na Argentina, no Chile, no México e no Peru | [`overview`](https://www.mercadopago.com.br/developers/pt/docs/subscriptions/overview) |
| P-h | "O Mercado Pago agenda e gera as cobranças." Recusado, "pode tentar novamente até o vencimento da cobrança"; "a quantidade e o intervalo das tentativas não são fixos". Vencida sem pagar, a assinatura **pode** ser pausada; vencidas seguidas **podem** levar ao cancelamento | [`authorized-payments`](https://www.mercadopago.com.br/developers/pt/docs/subscriptions/integration-configuration/subscription-no-associated-plan/authorized-payments); [`reasons-for-rejection`](https://www.mercadopago.com.br/developers/pt/docs/subscriptions/how-tos/improve-payment-approval/reasons-for-rejection) |
| P-i | Pausar "não cancela uma cobrança em andamento nem suas novas tentativas" | `subscription-management` |
| P-j | Cancelar é definitivo: `PUT` posterior responde 400 | `subscription-management` |
| P-k | O valor muda por `PUT`; vale para cobranças geradas depois; "uma cobrança já gerada mantém o valor anterior, inclusive nas novas tentativas". Assinatura pausada recusa a mudança (400) | `subscription-management` |
| P-l | Avisos: tópicos `subscription_preapproval`, `subscription_authorized_payment`, `subscription_preapproval_plan` e `payment`. Resposta em 22 segundos; reenvio a cada 15 minutos, sem máximo declarado | [`webhooks`](https://www.mercadopago.com.br/developers/pt/docs/subscriptions/additional-content/your-integrations/notifications/webhooks) |
| P-m | A configuração de avisos pelo painel "não está disponível para integrações com QR Code e nem Assinaturas"; a página manda usar a configuração na criação. **A referência de `POST /preapproval` não lista `notification_url`** | `webhooks`; referência `create-preapproval` |
| P-n | Cartão guardado exige "capturar novamente o código de segurança" a cada cobrança; o Mercado Pago não o guarda. Não serve para cobrar sozinho | [`save-cards`](https://www.mercadopago.com.br/developers/pt/docs/checkout-api-payments/how-tos/improve-payment-approval/save-cards) |

**Número de tentativas e prazo entre elas: nenhuma página lida dá.** A frase "4 tentativas em 10 dias", dita ao dono em
22/12, não tem fonte. As páginas foram lidas por extração de texto, não no navegador; as citações são curtas.

### 3.2 Não confirmado: roteiro em conta de teste (gate humano, antes do CC-PR-1)

Uma pessoa com a credencial de teste do salão roda e anota. Agente não roda (`RUNBOOK-FORMAT.md`).

| # | Pergunta | Por que importa | Se a resposta for ruim |
|---|---|---|---|
| Q1 | Os avisos de assinatura chegam na URL do painel? `notification_url` no corpo do `POST /preapproval` é aceito? | P-m | fica só a consulta por hora (o desenho já aguenta) |
| Q2 | A nova tentativa mantém o mesmo id de cobrança, com `retry_attempt` maior, ou cria outra? | passo 2 do §2.2 | o passo 2 já liga a cobrança de mesmo período ao ciclo existente |
| Q3 | Quanto tempo depois de autorizar sai a primeira cobrança? Com `start_date` ausente, é na hora? | a tela promete "aguardando a primeira cobrança" | a tela mostra a data que o provedor devolver em `next_payment_date` |
| Q4 | `POST /preapproval` aceita chave de idempotência? `GET /preapproval/search` filtra por `external_reference`? | queda no passo 2 do §2.1 | sobra assinatura `pending` órfã, inofensiva |
| Q5 | O que acontece com a assinatura depois de uma contestação? | §2.5 | a consulta lê o estado, qualquer que seja |
| Q6 | O `payer_email` obriga o cliente a entrar na conta daquele e-mail? Qual é a tarifa por cobrança? | P-b, P-g; custo do salão | a tela avisa o operador; a tarifa entra no texto de ajuda |

## 4. Lançamentos com número

O cartão recorrente **não tem lançamento próprio**. Ciclo de R$ 150,00 (BRIEF 1, §4):

| Momento | Lançamento | `1.1.2.03` | `1.1.2.02` |
|---|---|---|---|
| Cobrança do provedor lida | os do ciclo: `contract.cycle.billed` e `ar.receivable` | 150,00 | 0 |
| Cobrança `PAID` | **nenhum** (PP-D5) | 150,00 | 0 |
| Baixa pela conciliação, meio cartão | D `1.1.2.02` 150,00 / C `1.1.2.03` 150,00 | 0 | 150,00 |
| Repasse e tarifa | são do `CONC-ADQUIRENTE` | 0 | baixa lá |
| Recusada e paga por Pix | D `1.1.1.01` 150,00 / C `1.1.2.03` 150,00 | 0 | 0 |

## 5. Contratos (esboço)

```prisma
model ContractCardSubscription {
  id, userId, unitId, contractId, paymentAccountId
  providerRef    String?   // id do /preapproval
  initPoint      String?   // fora da auditoria e do log
  status         String    // CREATING | PENDING_AUTH | AUTHORIZED | PAUSED | CANCELLED | REPLACED
  providerStatus String?   // cru
  amountCents    BigInt    // o que o provedor tem gravado
  nextPaymentOn  String?   // do provedor
  replacesId     String?
  lastPolledAt   DateTime?; linkSentAt DateTime?
  createdById, createdAt, updatedAt
  @@unique([paymentAccountId, providerRef])
}  // índice parcial único (migração): contractId WHERE status IN ('CREATING','PENDING_AUTH','AUTHORIZED','PAUSED')
// CollectionCharge: kind ganha 'CARD_SUBSCRIPTION'. Para ele: expiresAt = debit_date; payerSnapshotJson = '{}'; attempt = retry_attempt
```

```ts
// CollectionProviderPort: capacidade e métodos novos (adaptador burro, devolve cru)
capabilities.cardSubscription: boolean
createSubscription(account, input: {
  externalReference: string; reason: string; payerEmail: string; amountCents: bigint;
  frequency: number; frequencyType: 'days' | 'months'; startDate?: string; endDate?: string; backUrl: string;
}): Promise<{ providerRef: string; providerStatus: string; initPoint: string }>
getSubscription(account, providerRef, context?): Promise<{ providerStatus: string; amountCents: bigint; nextPaymentDate: string | null }>
updateSubscription(account, providerRef, patch: { status?: 'cancelled'; amountCents?: bigint }): Promise<{ providerStatus: string }>
listSubscriptionCharges(account, providerRef, page: { offset: number; limit: number }): Promise<SubscriptionChargeResult[]>
getSubscriptionCharge(account, chargeRef, context?): Promise<SubscriptionChargeResult>
// SubscriptionChargeResult = { chargeRef, preapprovalRef, status, debitDate, amountCents, retryAttempt, payment: { id, status, statusDetail } | null }

const CardLinkSchema = z.object({ channel: z.enum(['QR', 'EMAIL']) }).strict();               // POST /api/contracts/:id/card/link
const CardLinkResponse = z.object({ status: z.string(), initPoint: z.string().url().nullable(), linkSentAt: z.string().nullable() }).strict();
// POST /api/contracts/:id/card/refresh → { subscriptionStatus, contractStatus, nextPaymentOn }
// POST /api/contracts/:id/card/replace → CardLinkResponse (assinatura nova)
// POST /api/contracts/:id/collection { collection: 'MANUAL' | 'CARD', chargeKind?, payer? }
```

| Borda | Resposta |
|---|---|
| Dado antigo | cobrança sem `kind` novo segue como hoje; contrato `MANUAL` não tem assinatura; ciclo sem `providerChargeRef` é do relógio |
| Repetição | pedir o link duas vezes devolve a mesma assinatura viva. E-mail: chave `card-link:<id>`. Cobrança do provedor: chave `(conta, providerRef)`. Ciclo: `providerChargeRef`. Aviso repetido: consulta de novo e troca por condição |
| Concorrência | dois "atualizar" ou job e aviso juntos: a ativação é troca condicional; um ativa, o outro lê `ACTIVE`. Duas assinaturas para o mesmo contrato: o índice parcial recusa a segunda (409 `CONTRACT_CARD_ALREADY_LINKED`). Cancelar × cobrança chegando: a cobrança é do ciclo já devido e é registrada |
| Uso errado | contrato `MANUAL` → 409 `CONTRACT_NOT_CARD`. Sem conta Mercado Pago ativa → 409 `PAYMENT_ACCOUNT_NOT_ACTIVE` (o erro de hoje). Cliente sem e-mail → 400. Cancelar cobrança de cartão pela rota de cobrança → 409 `CHARGE_KIND_NOT_CANCELLABLE`. Id inexistente ou de outro dono → 404. Provedor fora → 502 `provider_unavailable`. Nenhum erro de negócio responde 401 |
| Quem pode | só o dono. Rotas na família `contracts` (só dono). A rota de aviso é a pública de hoje. **Nada abre ao funcionário** |
| Contagem | "atualizar": 1 consulta a cada 10 s por assinatura (conta antes de chamar; recusada → 429). Job: 100 assinaturas por rodada, as de `lastPolledAt` mais antigo primeiro; páginas de 15 cobranças, até 4 páginas por assinatura |
| Limite que recusa × só impresso | os de cima recusam ou adiam. Divergência de valor e de calendário só avisam |
| Efeito ao lado | assinatura: `ContractCardService`. Ciclo: `billCycle` do BRIEF 1. Cobrança: `CollectionChargeService`. Disputa: `ESTORNO-PAGAMENTO`. E-mail: `enqueue` |
| Formato gravado | `external_reference` no provedor = id da nossa assinatura. `CollectionCharge.providerRef` = id da cobrança do provedor; `providerPaymentRef` = `payment.id` |

## 6. Checklist numerado (um commit por item, com o id no título)

**Pré-condição: roteiro da conta de teste (§3.2), com as seis respostas anotadas no nó.** Sem ele, o CC-PR-1 não abre.

**CC-PR-0 — contrato (nada muda para quem usa)**
- **CC-0.1** Migração aditiva: `ContractCardSubscription` e o índice parcial, com prólogo `IF NOT EXISTS`.
- **CC-0.2** `CollectionCharge.kind` ganha `CARD_SUBSCRIPTION`; varredura dos leitores de `kind` (DTO, visão, lista,
  cancelamento, job de consulta, telas do AR): cada um trata o tipo novo ou ganha teste. Lista no corpo do PR.
- **CC-0.3** Mapas puros `mapPreapprovalStatus`, `mapSubscriptionCharge` e `mapSubscriptionDispute`, com teste de tabela.
- **CC-0.4** A porta ganha `cardSubscription` e os cinco métodos; `NullCollectionProvider` responde "não suportado".
- **CC-0.5** DTOs `.strict()` do §5, snapshot de shape, e o teste "nenhum DTO aceita campo de cartão".

**CC-PR-1 — assinatura (depois do CC-PR-0, do roteiro e do PR-1 do BRIEF 1)**
- **CC-1.1** Adaptador: os cinco métodos em `/preapproval` e `/authorized_payments`, com a política de rede do
  adaptador de hoje e valor em texto sem float.
- **CC-1.2** `ContractCardService.requestLink`: passos 1 a 4 do §2.1.
- **CC-1.3** `refresh` e a ativação do contrato por troca condicional; o limite de 10 segundos contado antes.
- **CC-1.4** `ContractCardPollScheduler` (molde `CollectionChargePollScheduler`): assinaturas `CREATING` e
  `PENDING_AUTH` a cada 10 minutos; `AUTHORIZED` e `PAUSED` a cada hora.
- **CC-1.5** E-mail `CONTRACT_CARD_LINK` (finalidade nova, modelo em pt e en).
- **CC-1.6** Rotas do §5, doc, contagem do OpenAPI, auditoria sem `initPoint`.

**CC-PR-2 — cobrança do provedor (depois do CC-PR-1 e do PR-3 do BRIEF 1)**
- **CC-2.1** `CardCycleService.applyProviderCharge`, passos 1 a 5 do §2.2; o job do BRIEF 1 pula contrato `CARD`.
- **CC-2.2** O job de consulta de cobranças separa por `kind`: cartão usa `getSubscriptionCharge`.
- **CC-2.3** Estados da assinatura no contrato (§2.3) e as pendências `CARD_AMOUNT_MISMATCH`, `CARD_SCHEDULE_DRIFT`,
  `CARD_CYCLE_COLLISION` e `CARD_CHARGE_WHILE_UNPAID`.
- **CC-2.4** Cancelar, trocar cartão e mudar a forma de cobrança (§2.4), com a intenção gravada antes.
- **CC-2.5** Reajuste no provedor: `PUT` do valor e `providerSyncedAt`.
- **CC-2.6** Aviso: o caminho do §2.6 dentro de `webhookReceived`.
- **CC-2.7** Disputa: chamada à função do `ESTORNO-PAGAMENTO`, ou a pendência `CARD_DISPUTE_NEEDS_REVIEW`.

**CC-PR-3 — tela e chave (depois do CC-PR-2 e do PR-7 do BRIEF 1)**
- **CC-3.1** Contrato `CARD`: QR do link, copiar, enviar por e-mail, "atualizar", e os estados do §2.3 com texto.
- **CC-3.2** Página pública de retorno ("Pode fechar esta janela"), sem sessão e sem dado.
- **CC-3.3** Trocar cartão e mudar a forma de cobrança; cobrança de cartão nas telas de título, sem botão de cancelar.
- **CC-3.4** Textos pt e en; vazio, carregando, erro com "tentar de novo", sem permissão; 375 px e só teclado.
- **CC-3.5** Liga `CONTRACTS_RECURRING_ENABLED` no ambiente e registra no roteiro de deploy.

**Gates que o diff aciona:** os do BRIEF 1, mais o teste-guarda do índice "uma viva por título" (aplica a migração).

## 7. Testes-guarda que falhariam hoje

| Teste | Hoje | Depois |
|---|---|---|
| T-1 cobrança com `kind = CARD_SUBSCRIPTION` | o DTO recusa | grava e aparece na lista |
| T-2 mesma cobrança do provedor lida duas vezes | não existe | 1 ciclo, 1 `CollectionCharge` |
| T-3 cobrança `recycling` e pedido de Pix no mesmo título | não existe | 409 `CHARGE_LIVE_EXISTS` |
| T-4 corpo com `cardNumber` em qualquer rota de `contracts` | — | 400 (Zod `.strict()`) |

## Critérios de aceite (DoR)

Provedor falso nos testes (molde do F5). Contrato do plano de R$ 150,00 do BRIEF 1, mensal, `CARD`, cliente com e-mail.

1. **Dado** o contrato `AWAITING_CARD`, **quando** o dono pede o link, **então** existe 1 assinatura `PENDING_AUTH`
   com `initPoint`, o provedor recebeu `status: pending`, o e-mail do cliente e 150.00, e **nenhum** campo de cartão —
   *Verificação:* `*.integration.test.ts`
2. **Dado** a assinatura `PENDING_AUTH`, **quando** o provedor passa a responder `authorized` e a tela pede
   "atualizar", **então** a assinatura é `AUTHORIZED`, o contrato é `ACTIVE` e ainda não há ciclo —
   *Verificação:* `*.integration.test.ts`
3. **Dado** o contrato `ACTIVE`, **quando** a consulta lê uma cobrança `processed` com pagamento `approved`, de
   150.00, com `debit_date` hoje, **então** existem 1 ciclo `BILLED`, 1 venda, 1 título `OPEN` de 15.000 e 1
   cobrança `PAID` do tipo cartão; **nenhum recibo** foi criado — *Verificação:* `*.acceptance.test.ts`
4. **Dado** o critério 3, **quando** a mesma cobrança é lida de novo pelo job e por um aviso ao mesmo tempo,
   **então** continuam 1 ciclo, 1 venda, 1 título e 1 cobrança — *Verificação:* `*.integration.test.ts`
5. **Dado** uma cobrança `recycling`, **quando** é lida, **então** o ciclo é faturado, a cobrança é `PENDING`, o
   contrato segue `ACTIVE` na carência, e pedir Pix do título responde 409 `CHARGE_LIVE_EXISTS` —
   *Verificação:* `*.integration.test.ts`
6. **Dado** a cobrança do critério 5, **quando** passa a `processed` com pagamento `rejected`, **então** vira
   `FAILED`, o Pix do mesmo título é aceito e, vencida a carência, o contrato vira `UNPAID` — *Verificação:*
   `*.integration.test.ts`
7. **Dado** uma cobrança de 140.00 para um ciclo de 150,00, **quando** é lida, **então** o ciclo é de 15.000, a
   cobrança guarda 14.000 e nasce a pendência `CARD_AMOUNT_MISMATCH`; nada é ajustado — *Verificação:*
   `*.integration.test.ts`
8. **Dado** uma cobrança `scheduled` com `debit_date` amanhã, **quando** é lida, **então** nada é criado —
   *Verificação:* `*.integration.test.ts`
9. **Dado** a assinatura `cancelled` no provedor sem pedido nosso, **quando** a consulta roda, **então** o contrato é
   `UNPAID` com o motivo "cartão desligado pelo provedor", e não `CANCELLED` — *Verificação:* `*.integration.test.ts`
10. **Dado** o dono cancelando o contrato com o provedor fora do ar, **quando** a chamada falha, **então** a resposta
    é 502, o contrato segue `ACTIVE` com `cancelRequestedAt`, e a rodada seguinte do job conclui o cancelamento —
    *Verificação:* `*.integration.test.ts`
11. **Dado** uma queda depois de cada passo do §2.1 e do §2.2, **quando** o job roda, **então** o estado final é o do
    caminho sem queda, sem ciclo, cobrança ou assinatura viva em dobro — *Verificação:* `*.integration.test.ts`
12. **Dado** a troca de cartão, **quando** a assinatura nova é autorizada, **então** a antiga recebe `cancelled` e
    fica `REPLACED`; antes disso, a antiga continua viva — *Verificação:* `*.integration.test.ts`
13. **Dado** um reajuste com `effectiveFrom` em 01/03/2028, **quando** a cobrança de fevereiro é registrada,
    **então** o provedor recebe o `PUT` com o valor novo uma vez e `providerSyncedAt` é gravado —
    *Verificação:* `*.integration.test.ts`
14. **Dado** um aviso com assinatura do cabeçalho inválida, **quando** chega, **então** 401 e nenhuma escrita; válido
    e de recurso que não é nosso, 200 e nenhuma escrita — *Verificação:* `*.integration.test.ts`
15. **Dado** um cliente sem e-mail, **quando** o dono pede o link, **então** 400 `CONTRACT_CARD_EMAIL_REQUIRED` e
    nenhuma chamada ao provedor — *Verificação:* `*.integration.test.ts`
16. **Dado** um funcionário, ou um contrato de outra unidade, **quando** chama `POST /api/contracts/:id/card/link`,
    **então** 403 `MEMBER_ROUTE_NOT_ENABLED`, ou 404 — *Verificação:* `*.integration.test.ts`
17. **Dado** três "atualizar" em 5 segundos, **quando** chegam, **então** o provedor é consultado 1 vez e os outros
    dois recebem 429 — *Verificação:* `*.integration.test.ts`
18. **Dado** qualquer rota deste BRIEF, **quando** o corpo traz `cardNumber`, `cvv` ou `card_token_id`, **então** 400;
    e nenhuma linha de auditoria ou de log do fluxo contém o `initPoint` — *Verificação:* `*.integration.test.ts`
19. **Dado** uma cobrança `processed` com pagamento `charged_back`, **quando** é lida, **então** a cobrança é
    `CHARGED_BACK`, existe a disputa proposta (ou a pendência `CARD_DISPUTE_NEEDS_REVIEW`) e **nenhum** lançamento
    saiu deste BRIEF — *Verificação:* `*.integration.test.ts`

- [ ] A tela do contrato `CARD` mostra o QR, "copiar link", "enviar por e-mail" e "atualizar"; depois de autorizado,
  mostra "Cartão autorizado" e a data da próxima cobrança — *Verificação:* `vitest`
- [ ] Cada estado do §2.3 tem texto em pt e em en; "em nova tentativa" não mostra número de tentativas restantes —
  *Verificação:* `vitest`
- [ ] Nenhuma tela deste BRIEF tem campo de número, validade ou código de cartão — *Verificação:* `vitest`
- [ ] Carregando; erro com "tentar de novo"; sem permissão; provedor fora do ar com a frase do 502 —
  *Verificação:* `vitest`
- [ ] Tela do contrato `CARD` a 375 px, com o QR inteiro visível, e o percurso só com teclado — *Verificação:*
  `vitest` e roteiro de Playwright
- [ ] **Não funcional:** uma rodada do job consulta no máximo 100 assinaturas e, por assinatura, no máximo 4 páginas
  de 15 cobranças; a ativação aparece na tela em até 10 minutos sem ninguém clicar — *Verificação:*
  `*.integration.test.ts`

## Fora de escopo

- Formulário de cartão em tela nossa; cartão guardado; outro provedor de cartão.
- Baixar o título sozinho. Reembolsar pelo provedor a partir daqui (`ESTORNO-PAGAMENTO`).
- Contar ou prever tentativas. Mudar a data de cobrança de assinatura viva. Meio de pagamento secundário.
- Plano do Mercado Pago (`preapproval_plan`), teste grátis e cobrança proporcional do provedor.
- Tarifa e repasse do cartão (`CONC-ADQUIRENTE`). Abrir rota ao funcionário.

## 8. Fases: o que a revisão da noite deve conseguir provar

| Fase | Itens | Comportamento e comando | Invariantes | Handoff |
|---|---|---|---|---|
| **CC-PR-0** | CC-0.1 a 0.5 | mapas e DTOs: `npx jest src/features/accounting/models src/features/contracts/dtos --selectProjects unit` | boleto e Pix sem diff; nenhum campo de cartão em DTO | sessão curta |
| **CC-PR-1** | CC-1.1 a 1.6 | critérios 1, 2, 15 a 18: `npx jest src/features/contracts --selectProjects integration --runInBand` | intenção gravada antes da chamada; uma assinatura viva por contrato; `initPoint` fora da auditoria | **handoff depois do CC-1.3** |
| **CC-PR-2** | CC-2.1 a 2.7 | critérios 3 a 14 e 19 | 1 cobrança do provedor = no máximo 1 ciclo e 1 `CollectionCharge`; nenhum recibo criado por aviso ou consulta; nenhuma regra lê `retry_attempt`; contrato nunca cancelado por estado do provedor | **handoff depois do CC-2.3** |
| **CC-PR-3** | CC-3.1 a 3.5 | checklist de tela: `npx vitest run <pasta>`; build de produção | nenhum campo de cartão; página pública sem dado | sessão curta |

Todos saem da `main` e voltam para ela. Nenhum pede `integration/*`: a chave só liga no CC-3.5.

### Fichas

| Campo | CC-PR-0 | CC-PR-1 | CC-PR-2 | CC-PR-3 |
|---|---|---|---|---|
| Branch | `dev/cc-0-contrato` | `dev/cc-1-assinatura` | `dev/cc-2-cobranca` | `dev/cc-3-tela` |
| Destino | `main` | `main` | `main` | `main` |
| Sobreposição | `schema.prisma`, `CollectionCharge.model.ts`, `CollectionProviderPort.ts` (EP PR-0, RM) | `MercadoPagoCollectionProvider.ts`, `EmailDto.ts` (EC) | `CollectionChargeService.ts` (EP PR-1, PR-3 do BRIEF 1), job de consulta | telas do contrato (PR-7 do BRIEF 1) |
| Dependências | Emenda B na `main`; PR-0 do BRIEF 1 | CC-PR-0; **roteiro da conta de teste**; PR-1 do BRIEF 1; envio `TENANT` do e-mail | CC-PR-1; PR-2 e PR-3 do BRIEF 1; `ESTORNO-PAGAMENTO` PR-1 para o CC-2.7 (sem ele, a pendência) | CC-PR-2; PR-7 do BRIEF 1 |
| Tamanho | cerca de 11 arquivos, 500 linhas | cerca de 14 arquivos, 780 linhas | 15 arquivos, cerca de 800 linhas | cerca de 12 arquivos, 650 linhas |
| Aprovação | revisor (ADR e dinheiro) | revisor (dinheiro e dado pessoal) | revisor (dinheiro) | revisor (liga a chave) |
| Depois de pronto | migração; nada visível | link e ativação pela API, chave desligada | cartão completo pela API | **o salão passa a ver os contratos**; cadastrar os tópicos de aviso, se o Q1 disser que existem |
| Se der errado | `git revert`; tabela vazia | `git revert`; assinaturas `pending` no provedor morrem em 3 meses | desligar a chave; cancelar as assinaturas vivas no provedor (lista por `GET /api/contracts?status=ACTIVE`); `git revert` | desligar a chave |

## 9. Forks

**Nenhum fork novo.** O que era dúvida já estava decidido:

- Onde o cliente informa o cartão: na página do provedor (PRE-ADR §7, escolha 18).
- Baixa do pagamento aprovado: humana (resposta 20 do dono; PP-D5).
- Assinatura do provedor em vez de cartão guardado: é o único caminho na documentação (P-n).

Nada foi à `consulta-odoo`: estados e prazos aqui são do provedor, não regra de produto de ERP. O Odoo Community não
tem assinatura (BRIEF 1, §9.1); o gateway do ERPNext vive em `frappe/payments`, que não olhei.

## 10. Pendente de validação externa

Nenhuma pergunta a contador ou advogado nasce aqui. O arrependimento em contrato pago no cartão segue o BRIEF 1
(P-CR-1 e P-CR-2); o Decreto 7.962, art. 5º, § 3º, manda avisar a administradora na hora: a pendência
`CONTRACT_WITHDRAWAL_REFUND` do BRIEF 1 diz isso à pessoa.

## 11. Insumos ausentes, e o que não foi verificado

- As seis perguntas do §3.2. Nenhuma foi testada.
- **Não li** a página de `GET /preapproval/search` nem a de reembolso e contestação de pagamentos.
- **Não li** a LGPD nesta sessão; a base legal citada no §2.7 vem do BRIEF da régua de cobrança.
- **Não li** os leitores de `CollectionCharge.kind` um a um: o CC-0.2 faz a lista.
- Limite de chamadas por minuto da API de assinaturas: não achei em nenhuma página lida. O job vai a no máximo 100
  assinaturas por rodada por isso.

## 12. Escolhas tomadas (rotina; leitura da sessão, não fala do dono)

1. **O ciclo do contrato `CARD` nasce da cobrança do provedor, não do relógio.** O PRE-ADR §3.9 dizia que o job criava
   o ciclo na mesma data e a chave impedia dois. Com datas de fontes diferentes, um dia de diferença daria dois ciclos.
2. **A consulta sustenta; o aviso acelera** (P-m). Custo: até 1 hora entre a cobrança e o registro, se o aviso faltar.
3. Não enviamos `billing_day`: o provedor escolhe a data a partir da autorização, e nós lemos.
4. Cobrança `recycling` conta como viva e trava boleto e Pix do mesmo título. Custo: o salão espera o provedor
   desistir para cobrar por outro meio.
5. Assinatura cancelada pelo provedor não cancela o contrato (PRE-ADR §3.9).
6. Troca de cartão por assinatura nova (PRE-ADR §7, escolha 20), embora a API aceite trocar o cartão na mesma
   assinatura: essa troca pede `card_token_id`, que nasce em formulário nosso.
7. Valor divergente nunca é ajustado sozinho.
8. Consulta de 10 em 10 minutos para quem espera autorização, de hora em hora para quem já paga.

## 13. Dependências de merge

- Emenda B ao `ADR-INCR-PAYMENT-PROVIDER-COLLECTION` · já está neste PR de documento · sem ela o ADR diria que toda
  cobrança é manual e de ordens.
- Roteiro da conta de teste · antes do CC-PR-1 · sem ele o adaptador é escrito às cegas.
- PR-0, PR-1, PR-2, PR-3 e PR-7 do BRIEF 1 · antes do CC-PR-0, 1, 2, 2 e 3, nessa ordem · o cartão usa o ciclo.
- `ESTORNO-PAGAMENTO` PR-1 · sem ordem · se vier depois, o CC-2.7 fica na pendência e um commit troca pela chamada.
- CC-PR-0 → CC-PR-1 → CC-PR-2 → CC-PR-3. O CC-3.5 é o último commit de toda a entrega.

## 14. Write-set

| PR | Arquivos |
|---|---|
| CC-PR-0 | `server/prisma/migrations/**`, `server/src/features/accounting/models/CollectionCharge.model.ts`, `server/src/features/accounting/models/cardSubscription.ts`, `server/src/features/accounting/ports/CollectionProviderPort.ts`, `server/src/features/accounting/adapters/collection/NullCollectionProvider.ts`, `server/src/features/accounting/dtos/**`, `server/src/features/contracts/dtos/**` |
| CC-PR-1 | `server/src/features/accounting/adapters/collection/MercadoPagoCollectionProvider.ts`, `server/src/features/contracts/{repositories,services}/**`, `server/src/jobs/ContractCardPollScheduler.ts`, `server/src/controllers/contractsController.ts`, `server/src/routes/contracts.ts`, `server/src/routes/docs/**`, `server/src/features/email/**` |
| CC-PR-2 | `server/src/features/contracts/services/**`, `server/src/features/accounting/services/CollectionChargeService.ts`, `server/src/features/accounting/repositories/CollectionChargeRepository.ts`, `server/src/jobs/ContractCycleScheduler.ts` |
| CC-PR-3 | `my-app/features/contracts/**`, `my-app/pages/contract-card-return.tsx`, `my-app/public/locales/**/contracts.json`, `scripts/deploy/README.md` |

**Registros (PAR-001):** `server/prisma/schema.prisma`, `server/src/lib/factory.ts`, `server/src/server.ts` (o job),
`server/src/lib/errors.ts`.

## 15. Frase de `executa`

> "executa o BE-INCR-CONTRATOS-CARTAO, depois do roteiro da conta de teste. Sei que o Mercado Pago não publica quantas
> vezes tenta de novo, e que enquanto ele tenta o sistema não deixa cobrar o mesmo mês por boleto ou Pix."

## 16. OPS-001

1. **Responde ao objetivo sob a letra?** Sim: cartão recorrente na primeira entrega, sem dado de cartão conosco e sem
   baixa automática. O §2 não depende de nenhum número que o provedor não publica.
2. **Grau de cada afirmação:** tabela do §1 (código) e do §3.1 (página aberta e endereço); o §3.2 é o que não se sabe.
3. **Caso adversarial tentado:** job e provedor criando o ciclo "na mesma data". Fuso e `billing_day` até 28 dão datas
   diferentes, e a chave por data deixaria passar dois ciclos. Virou a escolha 1. Segundo caso: cartão em nova
   tentativa e o operador emite Pix; o cliente pagaria os dois. A cobrança `recycling` passou a contar como viva.
4. **Checagem que teria falhado:** abrir a página de avisos. O desenho anterior se apoiava nos tópicos de assinatura
   (PRE-ADR P9); a página diz que o painel não os configura para assinaturas (P-m).
5. **Verdade e risco nas duas primeiras linhas:** sim, no topo.

## Fontes

- Código: os arquivos e linhas do §1, lidos em `bc6b61ca0`.
- Mercado Pago: as páginas do §3.1, abertas em 22/12/2026 por extração de texto. Nenhum dado do projeto foi enviado.
- Dono: 8º questionário, 22/12/2026; resposta 20, de 10/09 (PP-D5).
