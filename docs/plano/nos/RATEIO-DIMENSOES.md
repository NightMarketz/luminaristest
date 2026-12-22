---
id: "RATEIO-DIMENSOES"
tipo: "plataforma"
dominio: "contabil"
titulo: "Rateio por dimensão: tabela de percentuais com vigência, divisão na partida, rateio do mês calculado em rascunho (ADR-RATEIO-CALCULADO) e aplicabilidade por eixo"
estado: "planned"
estado_detalhe: "22/12: nó aberto com o PRE-ADR-GERENCIAL Accepted e o ADR-RATEIO-CALCULADO Accepted (F-GE-1 e F-GE-2 na opção a). Sem BRIEF, sem `executa`, sem código"
depende_de: ["[[D-2026-12-22-GERENCIAL-FORKS]]", "[[CONT-06]]", "[[CONT-07]]", "[[T5]]", "[[ORCAMENTO]]"]
autorizacao: "SÓ PLANEJAMENTO, NÃO HÁ EXECUTA. dono, chat, 2026-12-22, questionário: \"Plano agora, código depois (Recomendado)\" e \"Passar o Odoo na régua inteira\" (D-2026-12-22-LIDER-DE-MERCADO, #1731); forks F-GE-1..3 decididos no mesmo dia (D-2026-12-22-GERENCIAL-FORKS). Cobre o PRE-ADR, esta nota e o BRIEF. Não cobre código"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
write_set: ["server/src/features/accounting/models/allocation*.ts", "server/src/features/accounting/dtos/AllocationDto.ts", "server/src/features/accounting/repositories/*Allocation*Repository.ts", "server/src/features/accounting/services/Allocation*Service.ts", "server/src/features/accounting/services/EntryApprovalService.ts", "server/src/controllers/dimensionController.ts", "server/src/jobs/AllocationMonthlyScheduler.ts", "my-app/features/accounting/components/allocation/**", "server/prisma/migrations/**"]
registros: ["server/prisma/schema.prisma", "server/src/lib/factory.ts", "server/src/routes/dimensions.ts", "server/src/routes/entryApprovals.ts", "server/src/routes/docs/**", "server/src/features/accounting/dtos/PayableDto.ts", "server/src/features/accounting/dtos/ReceivableDto.ts", "server/src/features/accounting/domain/audit/auditCanonical.ts", "server/public/openapi.json"]
perfil_previsto: "precisa-de-planejamento"
perfil_evidencia: "sem BRIEF. Previsão opus-medio: cria rascunho de lançamento (dinheiro) e é exceção a limite de ADR; revisor obrigatório"
---
# RATEIO-DIMENSOES — dividir por centro de custo

**Estado:** `planned` — 22/12: nó aberto com o PRE-ADR-GERENCIAL Accepted e o ADR-RATEIO-CALCULADO Accepted (F-GE-1 e F-GE-2 na opção a). Sem BRIEF, sem `executa`, sem código  
**Autorização:** dono, chat, 22/12/2026 (campo `autorizacao`). Cobre esta nota e o BRIEF. **Não há `executa`.**  
**Depende de:** [[D-2026-12-22-GERENCIAL-FORKS]], [[CONT-06]], [[CONT-07]], [[T5]], [[ORCAMENTO]]  
**PRs:** —  
**Régua:** linha 22 de [`REGUA-32-2026-12`](../../mercado/REGUA-32-2026-12.md).

## Docs

- [[D-2026-12-22-GERENCIAL-FORKS]] — a cédula, com as falas
- [`PRE-ADR-GERENCIAL`](../../adr/PRE-ADR-GERENCIAL.md) — desenho, consulta ao Odoo e ao ERPNext, corte
- BRIEF: ainda não existe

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

## O que o BRIEF tem de cobrir

1. Não há rota para descartar rascunho (`server/src/routes/entryApprovals.ts:20-25`, verificado). O R4 desenha o
   descarte, só para rascunho de rateio nunca numerado.
2. O rascunho nasce hoje com `sourceType: 'manual'` fixo (`services/EntryApprovalService.ts:96`, verificado). O R4 cria
   o caminho que grava `allocation` e a chave, na mesma transação da execução.
3. A aprovação não olha a origem e o estorno copia as dimensões (verificados em 22/12): não mudam.
4. A base do mês usa a consulta que agrega no banco, criada no [[ORCAMENTO]] (O2). R1 a R3 não dependem dela.
5. Título a pagar e a receber não aceitam dimensão (PRE-ADR G6): o R3 lê as pontes antes de desenhar.
6. Como a tela de aprovação lista rascunho de origem `allocation` (não verificado).
7. Teste que falharia antes: duas chamadas iguais, e duas em paralelo, deixam um só rascunho; a soma das partes é
   igual à base para percentuais e valores sorteados.

## Fora deste nó

Rateio entre unidades (`L-20261222-162326-d81c`); rateio dentro do `postEntry`; cascata; rateio da folha
(`L-20261121-193953-ea64`); condição ou fórmula configurável ([[R-motor-regras]]).

`write_set` e `registros` são **previsão** do PRE-ADR; o BRIEF confere e corrige.
