---
id: "RATEIO-DIMENSOES"
tipo: "plataforma"
dominio: "contabil"
titulo: "Rateio por dimensão: tabela de percentuais com vigência, divisão na partida, rateio do mês calculado em rascunho (ADR-RATEIO-CALCULADO) e aplicabilidade por eixo"
estado: "planned"
estado_detalhe: "22/12: os dois BRIEFs do nó estão escritos. `BE-INCR-RATEIO-DIMENSOES` (RD-PR-0 a 8, 34 critérios): R1, R2, R4, R5 e R7. `BE-INCR-RATEIO-TITULO-APLICABILIDADE` (RD-PR-9 a 16, 32 critérios): R3 (centro e regra no título a pagar e a receber, só em perna de resultado, gravados no título para a retomada) e R6 (aplicabilidade por eixo e prefixo de conta). Sem `executa`, sem código. F-RD-1 e F-RD-2 decididos pela sessão, por delegação do dono: (a) nos dois. **PENDENTES, para a coordenadora:** F-RT-1 (onde o obrigatório por eixo recusa; recomendada (a), só onde uma pessoa informa o centro) e F-RT-2 (trocar o centro de título já reconhecido; recomendada (a), não troca). O RD-PR-13 em diante espera o F-RT-1"
depende_de: ["[[D-2026-12-22-GERENCIAL-FORKS]]", "[[CONT-06]]", "[[CONT-07]]", "[[T5]]", "[[ORCAMENTO]]"]
autorizacao: "SÓ PLANEJAMENTO, NÃO HÁ EXECUTA. dono, chat, 2026-12-22, questionário: \"Plano agora, código depois (Recomendado)\" e \"Passar o Odoo na régua inteira\" (D-2026-12-22-LIDER-DE-MERCADO, #1731); forks F-GE-1..3 decididos no mesmo dia (D-2026-12-22-GERENCIAL-FORKS). Cobre o PRE-ADR, esta nota e os dois BRIEFs. Não cobre código"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
write_set: ["server/src/features/accounting/models/Allocation.model.ts", "server/src/features/accounting/dtos/AllocationDto.ts", "server/src/features/accounting/dtos/__tests__/AllocationDto.test.ts", "server/src/features/accounting/domain/allocation/**", "server/src/features/accounting/repositories/*Allocation*Repository.ts", "server/src/features/accounting/services/Allocation*Service.ts", "server/src/features/accounting/services/__tests__/Allocation*", "server/src/controllers/allocationController.ts", "server/src/controllers/__tests__/allocation*.acceptance.test.ts", "server/src/jobs/AllocationMonthlyScheduler.ts", "server/src/jobs/measureAllocationRunCli.ts", "server/prisma/migrations/*_allocation_*/**", "my-app/lib/services/allocations.service.ts", "my-app/features/accounting/components/allocation/**", "my-app/features/accounting/components/JournalEntryModal.tsx", "my-app/features/accounting/components/__tests__/JournalEntryModal.allocation.test.tsx", "my-app/public/locales/pt/accounting.json", "my-app/public/locales/en/accounting.json", "my-app/types/contracts/accounting/AllocationDto.gen.ts", "server/src/features/accounting/dtos/TitleDimensionDto.ts", "server/src/features/accounting/dtos/__tests__/TitleDimensionDto.test.ts", "server/src/features/accounting/dtos/__tests__/DimensionApplicabilityDto.test.ts", "server/src/features/accounting/domain/titleDimensions/**", "server/src/features/accounting/domain/dimensions/**", "server/src/features/accounting/models/DimensionApplicability.model.ts", "server/src/features/accounting/services/__tests__/*.dimensions.integration.test.ts", "server/src/features/accounting/services/__tests__/*pplicability*", "server/src/controllers/__tests__/*Dimensions.acceptance.test.ts", "server/src/controllers/__tests__/*pplicability*.acceptance.test.ts", "server/src/jobs/measureTitleListCli.ts", "server/prisma/migrations/*_title_dimension_lines/**", "server/prisma/migrations/*_dimension_applicability/**", "my-app/features/accounting/components/TitleDimensionField.tsx", "my-app/features/accounting/components/DimensionApplicabilityPanel.tsx", "my-app/features/accounting/components/__tests__/TitleDimensionField.test.tsx", "my-app/features/accounting/components/__tests__/DimensionApplicabilityPanel.test.tsx", "my-app/features/accounting/components/__tests__/Create*Modal.dimensions.test.tsx", "my-app/features/accounting/components/__tests__/JournalEntryModal.applicability.test.tsx", "my-app/features/accounting/components/CreatePayableModal.tsx", "my-app/features/accounting/components/CreateReceivableModal.tsx", "my-app/features/accounting/components/AccountsPayablePanel.tsx", "my-app/features/accounting/components/AccountsReceivablePanel.tsx", "my-app/features/accounting/components/DimensionsPanel.tsx", "my-app/lib/services/accountsPayable.service.ts", "my-app/lib/services/accountsReceivable.service.ts", "my-app/lib/services/dimensions.service.ts"]
registros: ["server/prisma/schema.prisma", "server/src/lib/factory.ts", "server/src/routes/dimensions.ts", "server/src/routes/docs/dimensions.paths.ts", "server/public/openapi.json", "server/src/features/accounting/domain/audit/auditCanonical.ts", "server/src/jobs/PurgeDeletedRecords.ts", "server/src/features/accounting/dtos/__tests__/dtoShapeSnapshot.test.ts", "server/src/server.ts", "server/.env.example", "server/src/features/accounting/services/EntryApprovalService.ts", "server/src/features/accounting/models/closingChecks.ts", "my-app/features/accounting/AccountingView.tsx", "server/src/features/accounting/models/accountingResetClassification.ts", "server/src/features/accounting/services/PostingService.ts", "server/src/features/accounting/services/dimensionTagging.ts", "server/src/features/accounting/services/PayableService.ts", "server/src/features/accounting/services/ReceivableService.ts", "server/src/features/accounting/services/DimensionService.ts", "server/src/features/accounting/repositories/PayableRepository.ts", "server/src/features/accounting/repositories/IPayableRepository.ts", "server/src/features/accounting/repositories/ReceivableRepository.ts", "server/src/features/accounting/repositories/IReceivableRepository.ts", "server/src/features/accounting/repositories/DimensionRepository.ts", "server/src/features/accounting/repositories/IDimensionRepository.ts", "server/src/features/accounting/dtos/PayableDto.ts", "server/src/features/accounting/dtos/ReceivableDto.ts", "server/src/features/accounting/dtos/DimensionDto.ts", "server/src/features/accounting/dtos/PostingDto.ts", "server/src/controllers/accountingController.ts", "server/src/controllers/payableController.ts", "server/src/controllers/receivableController.ts", "server/src/controllers/dimensionController.ts", "docs/adr/ADR-INCR-DIM-COMPLETENESS-mandatory-axis.md"]
perfil_previsto: "opus-medio"
perfil_evidencia: "BRIEFs: RD-PR-0, 1, 3, 4, 5, 7, 9, 10, 11, 13, 14 e 15 mexem em lançamento, trazem migration, mudam acesso ou emendam ADR (revisor obrigatório); RD-PR-2, 6, 12 e 16 são tela (sonnet-medio); RD-PR-8 pelo `classe-risco`"
---
# RATEIO-DIMENSOES — dividir por centro de custo

**Estado:** `planned` — 22/12: os dois BRIEFs escritos (17 PRs: RD-PR-0 a 16; 34 + 32 critérios). Sem `executa`, sem código. F-RD-1 e F-RD-2 → (a), por delegação do dono. F-RT-1 e F-RT-2 **PENDENTES**.  
**Autorização:** dono, chat, 22/12/2026 (campo `autorizacao`). Cobre esta nota e os dois BRIEFs. **Não há `executa`.**  
**Depende de:** [[D-2026-12-22-GERENCIAL-FORKS]], [[CONT-06]], [[CONT-07]], [[T5]], [[ORCAMENTO]]  
**PRs:** —  
**Régua:** linha 22 de [`REGUA-32-2026-12`](../../mercado/REGUA-32-2026-12.md).

## Docs

- [[D-2026-12-22-GERENCIAL-FORKS]] — a cédula, com as falas
- [`PRE-ADR-GERENCIAL`](../../adr/PRE-ADR-GERENCIAL.md) — desenho, consulta ao Odoo e ao ERPNext, corte
- [`BE-INCR-RATEIO-DIMENSOES-brief.md`](../../accounting/BE-INCR-RATEIO-DIMENSOES-brief.md) — BRIEF 22/12, 9 PRs, servidor e tela (R1, R2, R4, R5, R7)
- [`BE-INCR-RATEIO-TITULO-APLICABILIDADE-brief.md`](../../accounting/BE-INCR-RATEIO-TITULO-APLICABILIDADE-brief.md) — BRIEF 22/12, 8 PRs, servidor e tela (R3, R6)

- [`ADR-RATEIO-CALCULADO`](../../adr/ADR-RATEIO-CALCULADO.md) — os limites R1 a R9 do rateio do mês
- [`ADR-PROVISAO-AGENDADA`](../../adr/ADR-PROVISAO-AGENDADA.md) — "Emenda de 2026-12-22": o L2 abre só para rateio

## O que é

Uma perna leva um valor por eixo (PRE-ADR G2); dividir uma despesa entre centros são várias pernas. O nó dá a tabela de
percentuais (pontos-base, vigência por mês) e dois usos: **na partida**, a tela abre a perna em várias antes de gravar;
**no mês**, o sistema calcula percentual × saldo e deixa **rascunho** para uma pessoa aprovar. O saldo da conta não
muda; nenhuma conta nova.

## Forks que valem aqui

| Fork | Decisão | O que o BRIEF herda |
|---|---|---|
| F-GE-1 (a) | o sistema calcula o rateio do mês e deixa rascunho | botão antes da agenda; limites R1 a R9 viram teste |
| F-GE-2 (a) | base mudou: avisa; a pessoa desfaz e refaz | sem rascunho complementar; um rateio vivo por regra e mês |

## Incrementos (PRE-ADR §10)

R1 regra e versão · R2 rateio na partida · R3 dimensão e rateio no título a pagar e a receber · R4 rateio do mês por
botão · R5 agenda e check do fechamento · R6 aplicabilidade por eixo · R7 versão por índice.

## PRs do BRIEF

| PR | Entrega | Espera |
|---|---|---|
| RD-PR-0 | contrato: DTO, quantidades em pontos-base, pernas | PRE-ADR e ADR na `main`; OR-PR-0 do [[ORCAMENTO]] (`splitByLargestRemainder`) |
| RD-PR-1 | regra e versão: dado, serviço, rotas | RD-PR-0 |
| RD-PR-2 | tela das regras (aba `rateio`) | RD-PR-1 |
| RD-PR-3 | rateio na partida: prévia e botão "Ratear" | RD-PR-1 e 2 |
| RD-PR-4 | rateio do mês: execução, rascunho, descarte | RD-PR-1; OR-PR-3 do [[ORCAMENTO]]; PR-2 e PR-4 do [[PROVISOES-AGENDADAS]] |
| RD-PR-5 | rotas do rateio do mês | RD-PR-4 |
| RD-PR-6 | tela do rateio do mês | RD-PR-2 e 5 |
| RD-PR-7 | agenda mensal | RD-PR-5 |
| RD-PR-8 | item `COST_ALLOCATION_POSTED` do fechamento | RD-PR-5; PR-1 do [[FECHAMENTO-ASSISTIDO]] |
| RD-PR-9 | contrato do título: DTO, divisão das pernas, `resolveForTitle` | OR-PR-0 do [[ORCAMENTO]]; RD-PR-1 e 3 |
| RD-PR-10 | centro e regra no título a pagar, com retomada | RD-PR-9 |
| RD-PR-11 | centro e regra no título a receber | RD-PR-10 |
| RD-PR-12 | tela do título (campo de centro nos dois modais) | RD-PR-10 e 11 |
| RD-PR-13 | contrato da aplicabilidade e emenda do ADR da dimensão obrigatória | F-RT-1 decidido |
| RD-PR-14 | aplicabilidade: dado, serviço, rotas | RD-PR-13 |
| RD-PR-15 | o portão nas três portas (lançamento manual, aprovação, título pela tela) | RD-PR-11 e 14 |
| RD-PR-16 | tela da aplicabilidade | RD-PR-12 e 15 |

## Forks decididos pela sessão, por delegação do dono (22/12/2026: "Decide os outros por mim")

| Fork | Pergunta | Decisão |
|---|---|---|
| F-RD-1 | o rateio do mês rateia receita e saldo credor? | (a) só despesa, como o ADR escreve |
| F-RD-2 | o botão aceita mês ainda em curso? | (a) não, só mês terminado |

## Forks pendentes (segundo BRIEF; para a coordenadora)

| Fork | Pergunta | Recomendada |
|---|---|---|
| F-RT-1 | onde o "obrigatório" e o "indisponível" por eixo recusam? | (a) só onde uma pessoa informa o centro: lançamento manual, aprovação e título pela tela (Odoo) |
| F-RT-2 | dá para trocar o centro de um título já reconhecido? | (a) não; cancela e recria, ou reclassifica por lançamento manual |

## O que o BRIEF resolveu dos pontos abertos

1. Descarte: reusa o `Discarded` das provisões (PA-17); só acrescenta a origem `allocation`.
2. Rascunho de origem `allocation`: nasce pela porta `createSystemDraft` (PA-9), na transação da execução.
3. Base do mês: `LEDGER_STATUSES`, incluindo o próprio rateio; a letra do ADR §2 dobraria o valor depois de um estorno.
4. Refazer: `seq` na chave de origem, porque o estorno não libera a chave (`PostingService.ts:775-788`).
5. Tela de aprovação: lista rascunho de qualquer origem, mas só entre os 200 primeiros lançamentos (lacuna
   `L-20261222-194044-7e15`); a tela do rateio não depende dessa lista.
6. Pontes de título (R3): a etiqueta entra só nas pernas de resultado do reconhecimento; baixa, recebimento e retenção
   não têm perna de resultado. O centro fica gravado no título e a retomada repete a mesma divisão.
7. Aplicabilidade (R6): tabela própria por eixo e prefixo de conta; o booleano `requiresDimension` continua como está.

## Fora deste nó

Rateio entre unidades (`L-20261222-162326-d81c`); rateio dentro do `postEntry`; cascata; rateio da folha
(`L-20261121-193953-ea64`); condição ou fórmula configurável ([[R-motor-regras]]).

`write_set` e `registros` vêm da seção Write-set dos dois BRIEFs.
