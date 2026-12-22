---
id: "PAGAMENTO-MISTO"
tipo: "regua-f"
dominio: "financeiro"
titulo: "Pagamento misto, parcial e com troco; crédito do cliente e sinal ligado à venda — um lançamento por pagamento"
estado: "planned"
estado_detalhe: "22/12: BRIEF escrito (branch `dev/brief-pagamento-misto`, sem PR: teto de 10 cheio). F-VR-5..11 e 19 ratificados; F-PM-1 (de onde o lançamento do pagamento tira as contas) pendente do dono. Sem `executa`, sem código"
depende_de: ["[[D-2026-12-22-VENDA-RECEBIVEL-FORKS]]", "[[VENDA-PARCELADA]]", "[[BOTADMIN-SYNC]]?"]
autorizacao: "dono, chat, 2026-12-22, questionário: \"Aceitar as recomendações, com reconferência (Recomendado)\" e \"Plano agora, código depois (Recomendado)\" (D-2026-12-22-LIDER-DE-MERCADO, #1731, que lista 'PAGAMENTO-MISTO (com sinal)'). Ratifica F-VR-5..8, 10, 11 e 19; F-VR-9 respondido no mesmo dia, por questionário: \"Reembolso ou crédito (Recomendado)\". Cobre só documento: esta nota e o BRIEF. Não há executa: nenhum código"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
write_set: ["server/prisma/schema.prisma", "server/prisma/migrations/**", "server/src/lib/salePaymentLines.ts", "server/src/lib/installmentPlan.ts", "server/src/features/accounting/fixtures/ChartOfAccountsFixture.ts", "server/src/features/sectorKits/domain/kits/**", "server/src/features/dynamicTables/domain/presets/fields/select/SelectPresets.ts", "server/src/features/sales/**", "server/src/features/customerCredits/**", "server/src/features/accounting/services/bridges/**", "server/src/features/accounting/public/**", "server/src/features/accounting/services/TieOutDiagnosticService.ts", "server/src/features/accounting/services/IbsCbsAssessmentService.ts", "server/src/features/accounting/repositories/IbsCbsPacoteRepository.ts", "server/src/features/accounting/services/SimplesApuracaoService.ts", "server/src/features/accounting/services/ReceivableService.ts", "server/src/features/accounting/services/FiscalDocumentEmissionService.ts", "server/src/features/accounting/models/**", "server/src/features/accounting/domain/audit/auditCanonical.ts", "server/src/jobs/accountingSyncReconcile.job.ts", "server/src/controllers/salesController.ts", "server/src/controllers/customerCreditsController.ts", "server/src/routes/sales.ts", "server/src/routes/customerCredits.ts", "server/src/routes/docs/customer-credits.paths.ts", "my-app/features/dashboard/category-views/finance/components/sales/**", "my-app/features/dashboard/category-views/finance/components/customerCredits/**", "my-app/features/dashboard/category-views/finance/hooks/sales/**", "my-app/lib/services/sales.service.ts", "my-app/lib/services/customerCredits.service.ts", "my-app/public/locales/**/finance_view.json"]
registros: ["server/prisma/schema.prisma", "server/src/lib/factory.ts", "server/src/routes/index.ts", "server/src/routes/docs/sales.paths.ts", "server/src/middleware/tenantMemberGate.ts"]
perfil_previsto: "precisa-de-planejamento"
perfil_evidencia: "BRIEF escrito em 22/12. Previsão opus-medio: model novo (`SalePayment`), lançamento por pagamento, passivo de crédito do cliente e mudança na chave do recebimento do caixa; revisor obrigatório (dinheiro)"
---
# PAGAMENTO-MISTO — vários meios, parcial, troco, crédito do cliente e sinal

**Estado:** `planned` — 22/12: BRIEF escrito (branch `dev/brief-pagamento-misto`, sem PR: teto de 10 cheio). F-VR-5..11 e 19 ratificados; F-PM-1 (de onde o lançamento do pagamento tira as contas) pendente do dono. Sem `executa`, sem código  
**Autorização:** dono, chat, 22/12/2026 (campo `autorizacao`). Cobre esta nota e o BRIEF. **Não há `executa`.**  
**Depende de:** [[D-2026-12-22-VENDA-RECEBIVEL-FORKS]]; [[VENDA-PARCELADA]] (o pagamento de venda a prazo vira recibo de parcela); [[BOTADMIN-SYNC]] (pontilhada: o sinal de agendamento aponta para a linha sincronizada)  
**Desbloqueia:** [[ESTORNO-PAGAMENTO]] (precisa do pagamento individual)  
**PRs:** —  
**Régua:** régua F, seção F2 (Q10 (a), 22/12). Segundo dos quatro nós. Traz o sinal, que a proposta punha em `TESOURARIA` (F-VR-19 a).

## Docs

- [[D-2026-12-22-VENDA-RECEBIVEL-FORKS]] — a cédula, com a resposta literal do F-VR-9
- [`PRE-ADR-VENDA-RECEBIVEL`](../../adr/PRE-ADR-VENDA-RECEBIVEL.md) — §4 (pagamento e crédito), §5 (sinal), §10 e §10.1
- [[D-2026-12-03-BOTADMIN-AGENDA]] — a agenda é do BotAdmin, com cópia no Luminaris
- BRIEF: [`BE-INCR-PAGAMENTO-MISTO-brief.md`](../../accounting/BE-INCR-PAGAMENTO-MISTO-brief.md) — 8 PRs (PM-0 a PM-7); fork F-PM-1 pendente; a conta `2.1.1.02` nasce no PR-0 dele

## O que é

Hoje a venda aceita um meio só, e o valor pago é sempre o total (PRE-ADR M2, M3). O nó troca isso por uma lista de
pagamentos: cada pagamento tem meio, valor e data, e gera o próprio lançamento. Daí saem o pagamento parcial, o troco, o
pagamento a maior que vira crédito do cliente e o sinal pago antes do serviço.

## Forks que valem aqui

| Fork | Decisão | O que o BRIEF herda |
|---|---|---|
| F-VR-5 (a) | `SalePayment` Prisma, só acrescenta | o `SaleReturnGuard` hoje decide por `paymentStatus` e `paymentMethod` da venda (`SaleReturnGuard.ts:28-29`) e passa a ler os `SalePayment`; a chave única do recebimento do caixa (`schema.prisma:3590`) muda para aceitar parcial |
| F-VR-6 (a) | um lançamento por pagamento (`sale.payment`); `sale.settled` antigo intocado | todo leitor de `sale.settled` lê também `sale.payment`; a lista está em "O que muda no código" |
| F-VR-7 (a) | o razão lança o líquido; entregue e troco ficam na linha | a conferência de caixa é de `TESOURARIA` |
| F-VR-8 (a) | pagamento a maior vira crédito do cliente, por escolha do operador | usa a conta do F-VR-9 |
| F-VR-9 (a), forma (a2) | saldo separado em `2.1.1.02`, sem validade; o crédito de devolução é utilizável | na devolução o operador escolhe: reembolso (o valor fica em `1.1.2.01` até sair, como hoje) ou crédito (vai para `2.1.1.02` e paga outra venda). Nada automático |
| F-VR-10 (a) | sinal = movimento `ADVANCE` do crédito do cliente | a referência do agendamento aponta para a linha local sincronizada do BotAdmin (inferido) |
| F-VR-11 (a) | reter o sinal só com cláusula registrada; desligado por padrão | a cláusula fica no Luminaris |
| F-VR-19 (a) | o sinal mora neste nó | compensação e adiantamento a fornecedor: `TESOURARIA` |

## O que muda no código que conhece `sale.settled`

Lista de `git grep "sale\.settled" -- server/src` em 22/12, fora de teste (verificado). Caminhos a partir de
`server/src/features/accounting/`, salvo quando o caminho vem inteiro.

| Papel | Onde | O que muda com `sale.payment` |
|---|---|---|
| grava | `domain/mappers/SaleSettledMapper.ts:26`; `ports/AccountingSyncPort.ts:34, 264` | segue para a venda antiga e para a venda de um pagamento só, se o BRIEF mantiver; pagamento novo grava `sale.payment` |
| grava (conta por papel) | `server/src/features/accountingBinding/domain/archetypes/SettlementArchetype.ts:20`; `.../fixtures/saleBinding.ts:66, 104`; `.../fixtures/clinicBinding.ts:48, 82` | o evento novo precisa de entrada no binding |
| lê | `repositories/IbsCbsPacoteRepository.ts:11` (usa em `:22` e `:49`) | antecipação de IBS/CBS do pacote: sem ler `sale.payment`, a venda some |
| lê | `services/IbsCbsAssessmentService.ts:407` | conferência "venda liquidada sem documento": idem |
| lê | `services/TieOutDiagnosticService.ts:47` | amarre do PDV: o tipo novo entra no mapa |
| lê | `services/bridges/ReceitaFiscalRecebimentoBridge.ts:68, 101` | recebimento do caixa: dia e estorno por pagamento |
| lê | `services/bridges/SaleReversalBridge.ts:100` | ramo do **cancelamento**: estorna todos os pagamentos |
| lê e regrava | `server/src/jobs/accountingSyncReconcile.job.ts:653, 875-984, 2587` | estorno no cancelamento, reenvio da liquidação e o `case` do reprocesso |
| só cita | `domain/mappers/SalePackageSoldMapper.ts:16`; `repositories/IJournalEntryRepository.ts:98`; `repositories/IIbsCbsPacoteRepository.ts:6, 9`; `services/ReceitaFiscalRecebimentoService.ts:17-62`; `services/ReceivableService.ts:82`; `server/src/routes/docs/sales.paths.ts:74` | comentário e documentação: atualizar o texto |

Não lê `sale.settled`: `services/bridges/SaleReturnGuard.ts` (usa `paymentStatus` e `paymentMethod`, `:28-29`). Ele muda
pelo F-VR-5, não pelo F-VR-6.

## O que o dono decidiu no F-VR-9 (22/12)

Resposta literal: "Reembolso ou crédito (Recomendado)", com o texto da opção: "O operador escolhe na devolução. Enquanto o
reembolso não sai, o valor fica em 1.1.2.01, como hoje. Se o cliente preferir ficar com crédito, o valor vai para
2.1.1.02 e paga outra venda. Sem validade."

Referência: o Odoo deixa o saldo da nota de crédito em aberto e o operador escolhe abater ou reembolsar
([[D-2026-12-03-ODOO-REFERENCIA-DE-REGRA]]; consulta da sessão coordenadora).

## Leitura da sessão sobre o F-VR-9 (não é do dono; o BRIEF confirma ou vira fork)

1. A passagem do valor devolvido de `1.1.2.01` para `2.1.1.02` é deste nó, que é o dono do crédito do cliente. O
   lançamento esperado é `D 1.1.2.01 / C 2.1.1.02` (inferido). O reembolso é do [[ESTORNO-PAGAMENTO]].
2. O dono não disse se a devolução pode ser dividida (parte reembolso, parte crédito). O que tem de valer nos dois
   casos: reembolso mais crédito nunca passa do valor devolvido. Se o BRIEF precisar escolher, é fork.
3. O dono não disse se o crédito vindo de devolução pode ser retido. Leitura: só o sinal pode, porque a cláusula do
   F-VR-11 é do sinal (inferido).
4. O lançamento da devolução (#1680) não muda (segue do "como hoje" da resposta).

## Pendências externas (PRE-ADR §11)

- P-VR-4: conta e tributo do sinal retido. Trava só o passo "reter o sinal".
- P-VR-5 (b): o crédito de pagamento a maior, sem serviço definido, sofre antecipação de IBS/CBS? A mesma pergunta vale agora para o crédito vindo de devolução.
- P-VR-8: natureza e referencial da conta `2.1.1.02`.

## Fora deste nó

Fechamento de caixa, sangria e suprimento (`TESOURARIA`); cartão parcelado (`CONC-ADQUIRENTE`); validade do crédito
monetário (sem validade na v1).
