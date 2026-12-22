---
id: "CONTRATOS-RECORRENTES"
tipo: "regua-f"
dominio: "financeiro"
titulo: "Contratos recorrentes: plano montado pelo salão com peças, contrato e ciclo, cada mês vira venda e título, cobrança por boleto, Pix e cartão recorrente"
estado: "planned"
estado_detalhe: "22/12: dois BRIEFs prontos (contrato e ciclo, 9 PRs; cartão recorrente, 4 PRs). Fork F-CR-1 pendente (dia 29 a 31). Antes do código do cartão, roteiro em conta de teste do Mercado Pago (gate humano). Sem `executa`, sem código"
depende_de: ["[[D-2026-12-22-RECEITA-RECORRENTE-FORKS]]", "[[PACOTE-SESSOES]]", "[[VENDA-PARCELADA]]", "[[REGUA-COBRANCA]]", "[[EMAIL-CONECTORES]]", "[[F5]]"]
autorizacao: "dono, chat, 2026-12-22: \"Plano agora, código depois (Recomendado)\" (D-2026-12-22-LIDER-DE-MERCADO, #1731: \"Receita recorrente | PRE-ADR novo\"); forks respondidos no 8º e no 9º questionários do mesmo dia (D-2026-12-22-RECEITA-RECORRENTE-FORKS). Cobre só documento: esta nota e os dois BRIEFs. Nenhum código autorizado"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
write_set: ["server/src/features/contracts/**", "server/src/features/dynamicTables/domain/presets/modules/finance/SubscriptionPlan*.ts", "server/src/features/dynamicTables/domain/presets/modules/finance/SalesModule.ts", "server/src/features/dynamicTables/domain/presets/modules/finance/SalesItems*.ts", "server/src/features/dynamicTables/rules/plugins/sales/saleItems.ts", "server/src/features/dynamicTables/rules/plugins/SubscriptionPlanPlugin.ts", "server/src/lib/saleLine.ts", "server/src/features/accounting/services/bridges/saleItems.ts", "server/src/features/accounting/services/bridges/ContractCycleBridge.ts", "server/src/features/accounting/services/bridges/SaleSalesAccountingBridge.ts", "server/src/features/accounting/services/bridges/SalePackageSoldBridge.ts", "server/src/features/accounting/services/bridges/SaleInstallmentBridge.ts", "server/src/features/accounting/services/bridges/SaleReversalBridge.ts", "server/src/features/accounting/services/bridges/ReceitaFiscalRecebimentoBridge.ts", "server/src/features/accounting/domain/mappers/ContractCycleBilledMapper.ts", "server/src/features/accounting/services/TieOutDiagnosticService.ts", "server/src/features/accounting/services/CollectionChargeService.ts", "server/src/features/accounting/services/ReceivableService.ts", "server/src/features/accounting/services/FiscalDocumentEmissionService.ts", "server/src/features/accounting/models/CollectionCharge.model.ts", "server/src/features/accounting/models/cardSubscription.ts", "server/src/features/accounting/models/nfeMontagem.ts", "server/src/features/accounting/ports/CollectionProviderPort.ts", "server/src/features/accounting/adapters/collection/**", "server/src/features/accounting/repositories/CollectionChargeRepository.ts", "server/src/features/packages/services/**", "server/src/features/email/**", "server/src/controllers/contractsController.ts", "server/src/controllers/packageBalanceController.ts", "server/src/routes/contracts.ts", "server/src/routes/docs/**", "server/src/middleware/tenantMemberGate.ts", "server/src/jobs/ContractCycleScheduler.ts", "server/src/jobs/ContractCardPollScheduler.ts", "server/prisma/migrations/**", "my-app/features/contracts/**", "my-app/lib/services/contracts.service.ts", "my-app/pages/contract-card-return.tsx", "my-app/public/locales/**/contracts.json", "my-app/features/dashboard/category-views/finance/components/sales/**", "scripts/deploy/README.md"]
registros: ["server/prisma/schema.prisma", "server/src/lib/factory.ts", "server/src/routes/index.ts", "server/src/server.ts", "server/src/lib/errors.ts", "server/src/features/dynamicTables/domain/presets/modules/registry.ts", "server/src/features/dynamicTables/rules/RuleRegistry.ts", "server/src/features/accounting/ports/AccountingSyncPort.ts", "server/src/jobs/accountingSyncReconcile.job.ts"]
perfil_previsto: "opus-medio"
perfil_evidencia: "dois BRIEFs, 13 PRs. Lançamento novo no razão (`contract.cycle.billed`), tipo de item novo na venda, integração de cartão com provedor e emenda a ADR: revisor obrigatório em todos os PRs de servidor (dinheiro). Telas em Sonnet"
---
# CONTRATOS-RECORRENTES — o plano do salão vira venda todo mês

**Estado:** `planned` — 22/12: dois BRIEFs prontos, F-CR-1 pendente. Sem `executa`, sem código  
**Autorização:** dono, chat, 22/12/2026 (campo `autorizacao`). Cobre esta nota e os dois BRIEFs. **Nenhum código autorizado.**  
**Depende de:** [[D-2026-12-22-RECEITA-RECORRENTE-FORKS]], [[PACOTE-SESSOES]], [[VENDA-PARCELADA]], [[REGUA-COBRANCA]], [[EMAIL-CONECTORES]], [[F5]]  
**Desbloqueia:** —  
**PRs:** —  
**Régua:** régua F, seção F2. Vem depois da régua de cobrança (`docs/plano/FILA-ORDEM.md`).

## Docs

- [[D-2026-12-22-RECEITA-RECORRENTE-FORKS]] — a cédula, com as falas
- [`PRE-ADR-RECEITA-RECORRENTE`](../../adr/PRE-ADR-RECEITA-RECORRENTE.md) — §2 (fronteira), §3 (desenho), §3.9 (cartão), §8.2 (emendas prontas), §10 (contador)
- BRIEF 1: [`BE-INCR-CONTRATOS-RECORRENTES`](../../accounting/BE-INCR-CONTRATOS-RECORRENTES-brief.md) — plano, contrato, ciclo, cobrança por boleto e Pix, peças, nota e telas (PR-0 a PR-8)
- BRIEF 2: [`BE-INCR-CONTRATOS-CARTAO`](../../accounting/BE-INCR-CONTRATOS-CARTAO-brief.md) — cartão recorrente pela assinatura do Mercado Pago (CC-PR-0 a CC-PR-3); §3 traz o que a documentação diz e o que não diz
- Lei do arrependimento: [`pesquisas-legais/contratos-recorrentes/relatorio.md`](../../../pesquisas-legais/contratos-recorrentes/relatorio.md)

## O que é

Hoje não há contrato, assinatura nem cobrança recorrente de cliente (PRE-ADR M1). O nó entrega o plano que o salão
monta com peças, o contrato do cliente, o ciclo que fatura sozinho e a cobrança por boleto, Pix ou cartão recorrente.

## Decisões que valem aqui

| Fork | Decisão | O que o BRIEF herda |
|---|---|---|
| F-RR-1 (a) | cada ciclo vira uma venda, e a venda vira título | lançamento `contract.cycle.billed`; emenda A ao BRIEF da venda parcelada (PRE-ADR §8.2) |
| F-RR-2 (b) | venda, título e cobrança sozinhos; a nota espera uma pessoa | emenda B ao F-PP-10 (PRE-ADR §8.2) |
| F-RR-3 | "Completamente custom". **Leitura da sessão, a confirmar:** plano = preço + ciclo + peças (`VISITS`, `UNLIMITED`, `CREDIT`, `DISCOUNT`, `FEE`) | o BRIEF abre com a leitura, para o dono confirmar antes do `executa` |
| F-RR-4 (a) | cancelar vale até o fim do ciclo pago; sem multa, sem devolução automática | troca de plano no ciclo seguinte é leitura da sessão |
| F-RR-5 (a) | preço de contrato em curso só sobe no aniversário de 12 meses, com aviso e valor digitado | recusa antes de 12 meses; no cartão, o valor muda no provedor primeiro |
| F-RR-6 (b) | cartão recorrente na primeira entrega | assinatura do Mercado Pago (`/preapproval`); o plano só é liberado com o cartão pronto |

Escolhas da sessão: o cliente informa o cartão na página do provedor, por link ou QR; pagamento aprovado não baixa o
título (resposta 20 do dono); ciclo de até um mês.

## O que o BRIEF tem de cobrir

1. Plano e peças em DynamicTable; contrato, retrato do plano, ciclo, rateio e vínculo da assinatura em Prisma. Nada em
   `DynamicTableService`, `RuleContext` ou `RulePlugin`.
2. Faturamento do ciclo com intenção gravada antes dos efeitos, e a tabela "se caiu depois de" (PRE-ADR §3.6).
3. Rateio do preço gravado em centavos no ciclo; `Σ saldos de peça = saldo do passivo`.
4. Venda de valor zero na visita ilimitada: o mapper de hoje recusa (`SaleFinalizedMapper.ts:45-49`).
5. Cartão: calendário do provedor, valor divergente, recusa, assinatura pausada ou cancelada, troca de cartão,
   contestação, aviso repetido e aviso perdido (PRE-ADR §3.9). Teste em conta de teste antes de fechar.
6. Tela: "pagamento aprovado, baixa ainda não ocorreu", e recusa de nova cobrança enquanto isso.
7. As dez perguntas ao contador com a leitura adotada (PRE-ADR §10): P-RR-6, P-RR-9 e P-RR-10 tocam este nó.

## O que os BRIEFs decidiram além do PRE-ADR (22/12)

- A venda do ciclo usa um tipo de item novo, `Plan`. O item de hoje não aceita linha sem produto, serviço ou pacote.
- Visitas e crédito são saldo de pacote, creditado por `creditFromOrigin`, um saldo por ciclo e peça. O contrato não
  tem saldo, meio de pagamento, validade, devolução nem nota próprios.
- No cartão, o ciclo nasce da cobrança que o provedor gera, lida por consulta. O aviso do provedor só acelera.
- Cobrança de cartão em nova tentativa trava boleto e Pix do mesmo título. Título pago no provedor e sem baixa recusa
  cobrança nova, de qualquer tipo.
- Contrato feito fora do balcão: arrependimento em 7 dias (CDC, art. 49), com pendência para a pessoa devolver.

## Pendências antes do código

- **F-CR-1** (dono): dia 29, 30 ou 31 no plano mensal. Recomendada: (a) último dia do mês curto, e volta ao dia.
- **Roteiro da conta de teste do Mercado Pago** (gate humano), seis perguntas no BRIEF 2, §3.2. Trava só o cartão.
- Três leituras da sessão para a frase de `executa` do BRIEF 1, §15.
- Lacunas abertas por este planejamento: `L-20261222-185849-0d1e`, `L-20261222-185850-2550`,
  `L-20261222-185851-3894`, `L-20261222-185852-a788`.

## Fora deste nó

Ciclo maior que um mês (`L-20261222-153217-7cd9`), período de teste, pausa, multa, índice de reajuste automático,
formulário de cartão em tela nossa e outro provedor de cartão.
