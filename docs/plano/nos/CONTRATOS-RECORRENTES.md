---
id: "CONTRATOS-RECORRENTES"
tipo: "regua-f"
dominio: "financeiro"
titulo: "Contratos recorrentes: plano montado pelo salão com peças, contrato e ciclo, cada mês vira venda e título, cobrança por boleto, Pix e cartão recorrente"
estado: "planned"
estado_detalhe: "22/12: nó aberto com o PRE-ADR-RECEITA-RECORRENTE Accepted e F-RR-1..6 decididos. Sem BRIEF, sem `executa`, sem código"
depende_de: ["[[D-2026-12-22-RECEITA-RECORRENTE-FORKS]]", "[[PACOTE-SESSOES]]", "[[VENDA-PARCELADA]]", "[[REGUA-COBRANCA]]", "[[EMAIL-CONECTORES]]", "[[F5]]"]
autorizacao: "dono, chat, 2026-12-22: \"Plano agora, código depois (Recomendado)\" (D-2026-12-22-LIDER-DE-MERCADO, #1731: \"Receita recorrente | PRE-ADR novo\"); forks respondidos no 8º e no 9º questionários do mesmo dia (D-2026-12-22-RECEITA-RECORRENTE-FORKS). Cobre só documento: esta nota e o BRIEF. Não há executa: nenhum código"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
write_set: ["server/src/features/contracts/**", "server/src/features/dynamicTables/domain/presets/modules/finance/SubscriptionPlan*.ts", "server/src/features/accounting/services/bridges/ContractCycleBridge.ts", "server/src/features/accounting/domain/mappers/ContractCycleBilledMapper.ts", "server/src/jobs/ContractCycleScheduler.ts", "server/src/features/accounting/ports/CollectionProviderPort.ts", "server/src/features/accounting/adapters/collection/MercadoPagoCollectionProvider.ts", "server/src/features/accounting/services/CollectionChargeService.ts", "server/src/features/accounting/models/CollectionCharge.model.ts", "server/src/features/accounting/services/bridges/SaleSalesAccountingBridge.ts", "server/src/features/accounting/services/bridges/SalePackageSoldBridge.ts", "my-app/features/contracts/**"]
registros: ["server/prisma/schema.prisma", "server/src/lib/factory.ts", "server/src/routes/index.ts", "server/src/features/dynamicTables/domain/presets/modules/registry.ts", "server/src/features/accounting/ports/AccountingSyncPort.ts", "server/src/jobs/accountingSyncReconcile.job.ts"]
perfil_previsto: "precisa-de-planejamento"
perfil_evidencia: "sem BRIEF. Depois dele, previsão opus-medio: lançamento novo no razão, integração de cartão com provedor e emenda a ADR; revisor obrigatório (dinheiro). `write_set` e `registros` são previsão; o BRIEF confirma"
---
# CONTRATOS-RECORRENTES — o plano do salão vira venda todo mês

**Estado:** `planned` — 22/12: nó aberto com o PRE-ADR Accepted. Sem BRIEF, sem `executa`, sem código  
**Autorização:** dono, chat, 22/12/2026 (campo `autorizacao`). Cobre esta nota e o BRIEF. **Não há `executa`.**  
**Depende de:** [[D-2026-12-22-RECEITA-RECORRENTE-FORKS]], [[PACOTE-SESSOES]], [[VENDA-PARCELADA]], [[REGUA-COBRANCA]], [[EMAIL-CONECTORES]], [[F5]]  
**Desbloqueia:** —  
**PRs:** —  
**Régua:** régua F, seção F2. Vem depois da régua de cobrança (`docs/plano/FILA-ORDEM.md`).

## Docs

- [[D-2026-12-22-RECEITA-RECORRENTE-FORKS]] — a cédula, com as falas
- [`PRE-ADR-RECEITA-RECORRENTE`](../../adr/PRE-ADR-RECEITA-RECORRENTE.md) — §2 (fronteira), §3 (desenho), §3.9 (cartão), §8.2 (emendas prontas), §10 (contador)
- BRIEF: ainda não existe

## O que é

Hoje não há contrato, assinatura nem cobrança recorrente de cliente (PRE-ADR M1). O nó entrega o plano que o salão
monta com peças, o contrato do cliente, o ciclo que fatura sozinho e a cobrança por boleto, Pix ou cartão recorrente.

## Decisões que valem aqui

| Fork | Decisão | O que o BRIEF herda |
|---|---|---|
| F-RR-1 (a) | cada ciclo vira uma venda, e a venda vira título | lançamento `contract.cycle.billed`; emenda A ao BRIEF da venda parcelada (PRE-ADR §8.2) |
| F-RR-2 (b) | venda, título e cobrança sozinhos; a nota espera uma pessoa | emenda B ao F-PP-10 (PRE-ADR §8.2) |
| F-RR-3 | "Completamente custom". **Leitura da sessão, adotada por delegação (22/12):** plano = preço + ciclo + peças (`VISITS`, `UNLIMITED`, `CREDIT`, `DISCOUNT`, `FEE`) | o BRIEF abre com a leitura, para o dono confirmar antes do `executa` |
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

## Fora deste nó

Ciclo maior que um mês (`L-20261222-153217-7cd9`), período de teste, pausa, multa, índice de reajuste automático,
formulário de cartão em tela nossa e outro provedor de cartão.
