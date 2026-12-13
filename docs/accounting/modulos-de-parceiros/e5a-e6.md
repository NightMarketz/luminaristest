### E5a — Porta de entrada do programa (candidatura, triagem, certificação, kit)

52. `POST /api/public/partner-applications` (sem login: entra em `publicApiRoutes` de `middleware/auth.ts:39`; CORS
    desta rota só para a origem da landing, `PARTNER_LANDING_ORIGIN`): candidatura PJ com CNPJ (dígito válido), regime
    `SIMPLES|PRESUMIDO|REAL` (MEI não é opção, F-MP-7 b), razão social, contato (nome, e-mail, telefone — pessoais),
    portfólio/GitHub, stack, setor, ideia do 1º módulo e aceite da política de privacidade. Antiabuso: campo isca, 5
    envios por hora por IP, 1 candidatura aberta por CNPJ. Grava `PartnerApplication` `RECEIVED` (F-MP-20). A landing
    (repo separado) só chama este contrato.
53. Espelho no CRM da plataforma (dogfood): o serviço de `partners` cria um lead na tabela `leads` (`LeadsModule`, core)
    do tenant da plataforma (`PLATFORM_TENANT_USER_ID`) pela porta pública do motor, com `origin` SYSTEM, e guarda
    `crmLeadId`. Espelho de mão única (F-MP-20 a): cada mudança de estado da candidatura atualiza o estágio do lead;
    editar o lead não muda a candidatura; anonimizar o candidato anonimiza o lead. Falha do espelho não falha a candidatura: `PartnerApplicationMirrorScheduler` refaz a cada 5 min, até 12
    tentativas, e depois mostra alerta no painel. Integração no nível de serviço, nunca no motor (Contrato §2.1).
54. Abertura por flag `PARTNER_APPLICATIONS_MODE` (`closed` padrão, `invite`, `public`): `closed` → 403
    `APPLICATIONS_CLOSED`; `invite` exige `inviteCode` do piloto (`PartnerPilotInvite`, uso único). Piloto de 3–5
    devs/agências convidados depois do E5: no máximo `PARTNER_PILOT_MAX` = 5 aceites; o 6º → 409 `PILOT_FULL`. Passar a
    `public` é decisão do dono depois do piloto (o gargalo é a revisão humana).
55. Triagem (`PLATFORM_ADMIN`, fila em `pages/platform/partners`): `ACCEPT` exige o checklist inteiro (CNPJ ativo e não
    MEI — conferido à mão pelo admin com os comprovantes da Receita anexados, F-MP-19 a; reconferência anual —, portfólio, ideia que não duplica módulo do catálogo) e a proposta
    comercial do 1º módulo (preço e percentual, F-MP-13); `REJECT` exige nota. O aceite gera `PartnerInvite` (token com
    hash, 14 dias, uso único); o link aparece para o admin enviar, enquanto não houver canal de e-mail
    (`L-20261212-150532-4a9e`).
56. Adesão: o convidado abre o link, entra ou cria o login, aceita o termo de parceria e o termo de dado pessoal
    (MP-12) — `PartnerTermsAcceptance` por tipo e versão, com hash do documento — e vira `PartnerDeveloper` `PENDING`
    (item 41) com os dados da candidatura. Sem os dois aceites não há kit.
57. Acesso ao sandbox por concessão revogável (`PartnerSandboxGrant`, F-MP-21 c): emitida depois dos termos; cria o
    tenant de sandbox do parceiro e um token de sandbox (só o hash no banco; o segredo aparece uma vez); revogada quando
    o parceiro passa 6 meses sem módulo `LISTED` e sem submissão (relógio do F-MP-8) ou é desligado do programa; a
    suspensão do F-MP-22 **mantém** o sandbox, para o conserto. Revogar
    desliga o token na hora (próxima chamada → 401) e congela o tenant de sandbox; não há canal externo nem confirmação
    manual. O kit público não é revogado: o que se corta é o sandbox e a submissão.
58. Certificação por prova prática: o kit traz o exercício (`partner-kit/certification/`, módulo pequeno; testes de
    contrato do exercício ficam no servidor). A entrega vai pela **mesma esteira do E5** (item 42) com `purpose:
    CERTIFICATION` (nunca listada nem instalável): checagens automáticas → revisão curta → `CertificationAttempt`
    `PASSED` grava `certifiedAt`, `apiMajorCertified` e `ACTIVE`. Tentativas (F-MP-23 a'): `CHECKS_FAILED` não conta
    (teto antiabuso de 10 por dia → 429); `FAILED` na revisão humana conta: a 3ª em 30 dias → 409
    `CERTIFICATION_COOLDOWN` até a mais antiga sair da janela; a 4ª no total encerra a candidatura (`CLOSED`), com
    nova candidatura aceita só 6 meses depois.
59. Recertificação e suspensão: `/v1` sobe de versão maior → parceiro com `apiMajorCertified` menor fica
    `RECERT_REQUIRED` (submissão nova → 409 `RECERTIFICATION_REQUIRED`; módulos no ar seguem); módulo do parceiro posto
    `OFFLINE` pelo autoheal 2 vezes em 90 dias → `SUSPENDED` (F-MP-22 c + correção): módulos do parceiro saem do
    catálogo para novos assinantes (instalação nova → 409 `PARTNER_SUSPENDED`), assinantes atuais seguem, repasse segue;
    submissão só de versão patch de módulo já `LIVE`/`OFFLINE` (`purpose: FIX`, revisão prioritária; módulo novo → 409
    `PARTNER_SUSPENDED`); sandbox segue para o conserto. A suspensão cai sozinha quando a correção fica 30 dias `LIVE`
    sem `ModuleHealthAlert`; nova queda nesse prazo reinicia a contagem.
60. FE: triagem, convites do piloto e alertas do espelho em `pages/platform/partners` (`PLATFORM_ADMIN`); portal do
    parceiro em `pages/partners/onboarding` (convite, termos, estado do sandbox, certificação); i18n pt/en.

### E6 — Adicional na fatura e repasse

46. `SubscriptionItem` `ADDON` por instalação (`@@unique([moduleInstallationId])`), com preço e percentual
    congelados; criado na instalação (a partir do E7.4, na transição para `ACTIVE`, F-MP-26), encerrado no fim do ciclo em curso ao desinstalar (sem devolução, F-MP-12).
47. A fatura do ciclo seguinte traz `ADDON` cheio + `PRORATION` dos dias já usados: `floor(preço × diasUsados /
    diasDoCiclo)` em `BigInt` (o arredondamento favorece o assinante; escolha declarada). Crédito por queda (F-MP-26):
    o supervisor grava `ModuleOutage` (início/fim) a cada `OFFLINE` do autoheal; no fechamento do ciclo, cada 24 h
    completas de queda da versão instalada viram linha `OUTAGE_CREDIT` negativa na fatura seguinte,
    `−floor(preço × diasFora / diasDoCiclo)`, limitada ao valor do `ADDON` do ciclo. Queda da VPS ou deploy nosso e
    `RETIRED` não geram crédito.
48. Rateio da taxa no `PAID`: a taxa da fatura vai às linhas pelo valor, pelo método do maior resto (soma exata).
49. `PayoutEntry` por linha `ADDON`/`PRORATION` paga: base = linha − taxa rateada; valor = `floor(base × bps / 10000)`;
    linha `OUTAGE_CREDIT` gera entrada negativa `−floor(|linha| × bps / 10000)` no mesmo extrato (o dev paga a queda);
    `HELD` até `paidAt + 30 dias` para qualquer meio (F-MP-18 b, que emenda o F-MP-6 a) e então `AVAILABLE` (`PayoutReleaseScheduler`).
50. Estorno/contestação: antes da liberação → `REVERSED`; depois → `PayoutAdjustment` negativo no extrato seguinte;
    saldo negativo carrega (F-MP-6 a).
51. Extrato mensal `PartnerPayout` (entradas `AVAILABLE` + ajustes; total ≤ 0 carrega; saldo negativo em mais de 2
    extratos seguidos trava o pagamento até zerar, F-MP-18); pagamento manual pelo
    dono (F-MP-17 a): estados `DRAFT → APPROVED → INVOICE_ATTACHED → PAID`; `PAID` exige nota da PJ no valor do extrato e
    comprovante; só para `PartnerDeveloper` com CNPJ e cessão aceita; telas de extrato do parceiro e do
    admin; `PARTNER_CATALOG_ENABLED` só liga depois desta fase.

### 4.E5a — Porta de entrada do programa

```prisma
model PartnerApplication { id String @id @default(cuid()); cnpj String; openKey String? @unique /* = cnpj enquanto RECEIVED */
  legalName String; taxRegime String /* SIMPLES|PRESUMIDO|REAL */; contactName String; contactEmail String
  contactPhone String? /* PII: fora de log e da auditoria */; portfolioUrls Json; stack Json; sector String
  firstModuleIdea String; privacyVersion String; privacyAcceptedAt DateTime; pilotInviteId String?
  status String /* RECEIVED|ACCEPTED|REJECTED|EXPIRED */; triage Json?; firstModuleProposal Json? /* { priceCents, revenueShareBps } */
  crmLeadId String?; mirrorAttempts Int @default(0); sourceIpHash String; decidedAt DateTime?; decidedByUserId String?
  createdAt DateTime @default(now()); @@index([status, createdAt]); @@index([cnpj]) }
model PartnerPilotInvite { id String @id @default(cuid()); codeHash String @unique; label String; expiresAt DateTime; usedAt DateTime? }
model PartnerInvite { id String @id @default(cuid()); applicationId String @unique; tokenHash String @unique
  expiresAt DateTime; usedAt DateTime?; usedByUserId String? }
model PartnerTermsAcceptance { id String @id @default(cuid()); partnerId String; kind String /* PARTNERSHIP|DATA_PROCESSING */
  termVersion String; documentHash String; acceptedByUserId String; acceptedAt DateTime @default(now())
  @@unique([partnerId, kind, termVersion]) }
model PartnerSandboxGrant { id String @id @default(cuid()); partnerId String @unique; sandboxTenantUserId String
  tokenHash String @unique; issuedAt DateTime @default(now()); revokeReason String?; revokedAt DateTime? } // F-MP-21 c
model CertificationAttempt { id String @id @default(cuid()); partnerId String; moduleVersionId String @unique; apiMajor Int
  status String /* RUNNING|CHECKS_FAILED|IN_REVIEW|PASSED|FAILED */; startedAt DateTime @default(now()); decidedAt DateTime?
  @@index([partnerId, startedAt]) }
// PartnerDeveloper (item 41) ganha: applicationId String @unique; apiMajorCertified Int?;
// status PENDING|ACTIVE|RECERT_REQUIRED|SUSPENDED
```

```ts
export const PartnerApplicationDto = z.object({
  cnpj: z.string().regex(/^\d{14}$/), legalName: z.string().min(2).max(200),
  taxRegime: z.enum(['SIMPLES', 'PRESUMIDO', 'REAL']),
  contact: z.object({ name: z.string().min(2).max(120), email: z.string().email(),
    phone: z.string().regex(/^\+?\d{10,13}$/).optional() }).strict(),
  portfolioUrls: z.array(z.string().url().startsWith('https://')).min(1).max(5),
  stack: z.array(z.string().min(1).max(40)).min(1).max(15), sector: z.string().min(2).max(80),
  firstModuleIdea: z.string().min(30).max(2000), privacyVersion: z.string().min(1).max(20), privacyAccepted: z.literal(true),
  inviteCode: z.string().min(8).max(64).optional(),
  website: z.string().max(0).optional(), // isca: preenchida = robô
}).strict(); // dígito verificador do CNPJ no refine
export const PartnerApplicationReceipt = z.object({ applicationId: z.string(), status: z.literal('RECEIVED') }).strict();
export const TriageDecisionDto = z.discriminatedUnion('decision', [
  z.object({ decision: z.literal('ACCEPT'),
    checklist: z.object({ cnpjActive: z.literal(true), notMei: z.literal(true), portfolioOk: z.literal(true),
      ideaNotDuplicated: z.literal(true) }).strict(),
    firstModuleProposal: z.object({ priceCents: z.string().regex(/^\d+$/),
      revenueShareBps: z.number().int().min(0).max(10000) }).strict(),
    notes: z.string().max(4000).optional() }).strict(),
  z.object({ decision: z.literal('REJECT'), notes: z.string().min(10).max(4000) }).strict(),
]);
export const TriageAcceptResponse = z.object({ inviteUrl: z.string().url(), expiresAt: z.string().datetime() }).strict();
export const AcceptTermsDto = z.object({ inviteToken: z.string().min(32).max(128),
  acceptances: z.array(z.object({ kind: z.enum(['PARTNERSHIP', 'DATA_PROCESSING']), termVersion: z.string().min(1).max(20),
    documentHash: z.string().regex(/^[a-f0-9]{64}$/) }).strict()).length(2) }).strict()
  .refine(d => new Set(d.acceptances.map(a => a.kind)).size === 2);
export interface PartnerSandboxPort { // F-MP-21 c: tudo na nossa infra, revogação imediata
  issue(partnerId: string): Promise<{ grantId: string; token: string /* mostrado uma vez */ }>;
  revoke(grantId: string, reason: string): Promise<void>; // token → 401 na próxima chamada; tenant congelado
}
```

| Borda | Resposta |
|---|---|
| Dado antigo | `PartnerDeveloper` criado pelo E5 antes do E5a (sem `applicationId`) → tratado como convite direto do dono; só o `PLATFORM_ADMIN` cria assim |
| Repetição | 2ª candidatura do mesmo CNPJ com uma `RECEIVED` → 409 `APPLICATION_OPEN`; depois de `REJECTED` pode voltar após 90 dias (409 `REAPPLY_TOO_SOON` antes); convite usado 2× → 410 `INVITE_USED`; termos aceitos 2× na mesma versão → 200 sem nova linha |
| Concorrência | Duas candidaturas simultâneas do mesmo CNPJ → `openKey @unique` deixa só uma (a outra 409); dois admins decidindo a mesma → transição condicional `RECEIVED→…`, o segundo recebe 409 `ALREADY_DECIDED`; 6º aceite simultâneo no piloto → contagem dentro da tx com a transição |
| Uso errado | CNPJ com dígito inválido → 400 `INVALID_CNPJ`; regime fora da lista (MEI) → 400; código de piloto inválido/expirado → 403 `INVITE_CODE_INVALID`; isca preenchida → 202 sem gravar (não revela ao robô); token de convite expirado → 410 `INVITE_EXPIRED` |
| Quem pode | Candidatura: anônimo (por modo e limite); triagem, convites do piloto, revogação: `PLATFORM_ADMIN`; termos e portal: o usuário que usou o convite |
| Contagem | 5 envios por hora por IP (janela deslizante, IP só como hash); piloto conta `ACCEPTED`; certificação: automático livre até 10/dia, revisão humana até 2 reprovações por 30 dias e 4 no total (F-MP-23 a'); relógio de revogação do sandbox = o do F-MP-8 |
| Limite que recusa × impresso | 429/409/403 recusam; falha do espelho no CRM só registra e alerta |
| Efeito ao lado | Só o serviço de `partners` escreve no lead do tenant da plataforma (pela porta do motor); o FE da landing não fala com o CRM |
| Formato gravado | Lead no CRM com `source` = `partner-application` e referência `applicationId`; `PartnerApplication.triage` com o checklist e a nota |

### 4.E6 — Adicional e repasse

```prisma
model SubscriptionItem { id String @id @default(cuid()); subscriptionId String; kind String @default("ADDON")
  moduleInstallationId String @unique; priceCents BigInt; revenueShareBps Int; startedAt DateTime; endsAt DateTime? }
model PayoutEntry { id String @id @default(cuid()); partnerId String; invoiceLineId String @unique; invoiceId String
  baseCents BigInt; shareBps Int; amountCents BigInt; status String /* HELD|AVAILABLE|REVERSED|PAID */
  availableAt DateTime; payoutId String?; createdAt DateTime @default(now()); @@index([partnerId, status]) }
model PayoutAdjustment { id String @id @default(cuid()); partnerId String; sourceEntryId String @unique
  amountCents BigInt /* negativo */; reason String /* REFUND|CHARGEBACK */; payoutId String?; createdAt DateTime @default(now()) }
model PartnerPayout { id String @id @default(cuid()); partnerId String; periodMonth String /* YYYY-MM */
  totalCents BigInt; carriedInCents BigInt; status String /* DRAFT|APPROVED|INVOICE_ATTACHED|PAID|CARRIED */
  invoiceFileId String? /* nota da PJ, valor = totalCents (F-MP-17 a) */; proofFileId String?; paidAt DateTime?
  @@unique([partnerId, periodMonth]) }
```

Regra de soma (invariante testável): para cada fatura paga,
`Σ linhas = grossCents`; `Σ feeAllocatedCents = feeCents`; e para cada linha de adicional,
`amountCents(parceiro) + parte da Luminaris + feeAllocatedCents = amountCents(linha)`.

| Borda | Resposta |
|---|---|
| Dado antigo | Fatura do E0 sem linhas de adicional → nenhum `PayoutEntry`; linha sem `feeAllocatedCents` (paga antes do E6) → rateio feito na 1ª leitura do repasse, nunca retroativo a extrato `PAID` |
| Repetição | Webhook `PAID` repetido → `@@unique([invoiceLineId])` não duplica entrada; estorno repetido → `@@unique([sourceEntryId])` |
| Concorrência | Liberação (job) × estorno (webhook) na mesma entrada: transição condicional `HELD→AVAILABLE` × `HELD→REVERSED`; quem perde vê 0 linhas e, se a entrada já está `AVAILABLE`, o estorno cria ajuste |
| Uso errado | Parceiro sem CNPJ/cessão → extrato fica `DRAFT` com motivo; percentual > 10000 bps → 400 |
| Quem pode | Extrato: o parceiro dono e `PLATFORM_ADMIN`; aprovar/pagar: `PLATFORM_ADMIN` |
| Contagem | Carência única de 30 dias corridos desde `paidAt` (F-MP-18 b); extrato por mês civil de `availableAt` (calendário SP) |
| Formato gravado | Extrato CSV `payout-<partnerId>-<YYYY-MM>.csv` com uma linha por entrada/ajuste (lido pelo dono para pagar, F-MP-17 a) |

### E5a — Porta de entrada do programa

1. **Dado** `PARTNER_APPLICATIONS_MODE=invite` e um código de piloto válido, **quando** a landing envia candidatura
   válida, **então** a resposta é 201 com `RECEIVED`, o código fica usado, e em até 5 min existe um lead no CRM do
   tenant da plataforma com `crmLeadId` gravado na candidatura — *Verificação:* `partnerApplications.integration.test.ts`
2. **Dado** uma candidatura `RECEIVED` do CNPJ X, **quando** chegam mais duas do mesmo CNPJ ao mesmo tempo, **então**
   as duas recebem 409 `APPLICATION_OPEN` e existe 1 registro só — *Verificação:* `partnerApplications.concurrency.integration.test.ts`
3. **Dado** modo `closed`, **quando** chega candidatura, **então** 403 `APPLICATIONS_CLOSED`; com a isca preenchida,
   202 sem gravar; o 6º envio na hora pelo mesmo IP recebe 429 — *Verificação:* `partnerApplications.integration.test.ts`
4. **Dado** 5 parceiros aceitos no piloto, **quando** o admin aceita a 6ª candidatura, **então** 409 `PILOT_FULL` e a
   candidatura segue `RECEIVED` — *Verificação:* `partnerTriage.integration.test.ts`
5. **Dado** convite usado e só o termo de parceria aceito, **quando** o parceiro pede o kit, **então** 403
   `TERMS_MISSING` e nenhum `PartnerSandboxGrant` é criado — *Verificação:* `partnerOnboarding.integration.test.ts`
6. **Dado** o exercício de certificação que lê campo fora do escopo, **quando** é submetido, **então** a tentativa fica
   `CHECKS_FAILED` e não há `certifiedAt`; o exercício correto aprovado na revisão grava `certifiedAt`, `ACTIVE` e
   `apiMajorCertified`, e a versão de certificação nunca aparece no catálogo — *Verificação:* `certification.integration.test.ts`
7. **Dado** parceiro certificado no `/v1` 1, **quando** o `/v1` passa a 2, **então** ele fica `RECERT_REQUIRED`, submissão
   nova recebe 409 `RECERTIFICATION_REQUIRED` e os módulos no ar seguem; e **quando** um módulo dele é posto `OFFLINE`
   pela 2ª vez em 90 dias, **então** ele fica `SUSPENDED`, os módulos dele somem do catálogo para novos assinantes (409 `PARTNER_SUSPENDED`), a
   submissão de módulo novo recebe 409 e a de versão patch `purpose: FIX` é aceita; e **quando** a correção completa 30
   dias `LIVE` sem alerta, **então** ele volta a `ACTIVE` — *Verificação:* `partnerLifecycle.integration.test.ts`
- [ ] Espelho no CRM que falha 12 vezes deixa a candidatura `RECEIVED` e mostra alerta no painel de triagem — *Verificação:* `PartnerApplicationMirrorScheduler.integration.test.ts`
- [ ] Nenhum log nem evento de auditoria leva e-mail, telefone ou IP em claro da candidatura (só hash do IP) — *Verificação:* `partnerApplications.pii.test.ts`
- [ ] A fila de triagem e o portal do parceiro aparecem em pt e en; outro papel em `platform/partners` recebe 403 — *Verificação:* `vitest` + paridade i18n + build de produção do `my-app`
- [ ] **Não funcional:** `POST` de candidatura p95 ≤ 300 ms; espelho no CRM p95 ≤ 5 min; certificação automática ≤ 15 min (mesma meta do E5), medidos em SQLite local e no exercício do kit — *Verificação:* `partnerApplications.perf.integration.test.ts` + `certification.integration.test.ts`

### E6 — Adicional e repasse

1. **Dado** módulo de 3000 centavos instalado com 20 dias restantes num ciclo de 30 dias, **quando** a próxima fatura é gerada,
   **então** ela tem linha ADDON 3000 e PRORATION `floor(3000 × 20 / 30)` = 2000 — *Verificação:*
   `addonInvoice.integration.test.ts`
2. **Dado** fatura paga de 10 000 (base 7000 + adicional 3000) com taxa 199, 2000 bps de percentual, **quando** o
   webhook `PAID` chega, **então** a taxa rateada fica 139 na base e 60 no adicional (139,3 e 59,7; o centavo que sobra
   vai ao maior resto), a entrada do parceiro é `floor((3000 − 60) × 0,2)` = 588, `HELD` até `paidAt` + 30 dias, e a regra de soma fecha no centavo —
   *Verificação:* `payout.integration.test.ts`
   **E dado** adicional de 3000 num ciclo de 30 dias com `ModuleOutage` somando 74 h, **quando** o ciclo fecha, **então** a
   fatura seguinte traz `OUTAGE_CREDIT` de `−floor(3000 × 3 / 30)` = −300 e o extrato do parceiro uma entrada de
   `−floor(300 × 0,2)` = −60; queda marcada como da VPS não gera linha — *Verificação:* `outageCredit.integration.test.ts`
3. **Dado** entrada já `AVAILABLE`, **quando** chega `CHARGE_CHARGEBACK`, **então** nasce 1 `PayoutAdjustment` de −588 e
   o extrato seguinte desconta; extrato com total negativo fica `CARRIED` — *Verificação:* `payout.integration.test.ts`
4. **Dado** liberação e estorno da mesma entrada ao mesmo tempo, **quando** os dois rodam, **então** a entrada termina
   em um só estado final e nunca há ajuste sem entrada liberada — *Verificação:* `payout.concurrency.integration.test.ts`
- [ ] O extrato CSV tem uma linha por entrada/ajuste e o total bate com `PartnerPayout.totalCents` — *Verificação:* `payoutStatement.test.ts`
- [ ] **Não funcional:** extrato de 1 000 entradas gerado em ≤ 10 s; diferença de soma = 0 centavo em 10 000 faturas geradas aleatoriamente (teste de propriedade) — *Verificação:* `payout.property.test.ts`

