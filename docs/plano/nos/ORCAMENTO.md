---
id: "ORCAMENTO"
tipo: "plataforma"
dominio: "contabil"
titulo: "Orçamento por conta de resultado, valor de dimensão e mês, com versão, e o relatório orçado × realizado; não bloqueia nada"
estado: "planned"
estado_detalhe: "22/12: nó aberto com o PRE-ADR-GERENCIAL Accepted. Sem BRIEF, sem `executa`, sem código. É o primeiro BRIEF dos três"
depende_de: ["[[D-2026-12-22-GERENCIAL-FORKS]]", "[[CONT-07]]", "[[CONT-08]]"]
autorizacao: "SÓ PLANEJAMENTO, NÃO HÁ EXECUTA. dono, chat, 2026-12-22, questionário: \"Plano agora, código depois (Recomendado)\" e \"Passar o Odoo na régua inteira\" (D-2026-12-22-LIDER-DE-MERCADO, #1731); forks F-GE-1..3 decididos no mesmo dia (D-2026-12-22-GERENCIAL-FORKS). Cobre o PRE-ADR, esta nota e o BRIEF. Não cobre código"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
write_set: ["server/src/features/accounting/models/budget*.ts", "server/src/features/accounting/dtos/BudgetDto.ts", "server/src/features/accounting/repositories/*Budget*Repository.ts", "server/src/features/accounting/repositories/PostingRepository.ts", "server/src/features/accounting/repositories/IPostingRepository.ts", "server/src/features/accounting/services/Budget*Service.ts", "server/src/controllers/budgetController.ts", "my-app/features/accounting/components/budget/**", "server/prisma/migrations/**"]
registros: ["server/prisma/schema.prisma", "server/src/lib/factory.ts", "server/src/routes/accounting.ts", "server/src/routes/docs/**", "server/src/features/accounting/policies/AccountingPolicy.ts", "server/src/features/accounting/domain/audit/auditCanonical.ts", "server/public/openapi.json"]
perfil_previsto: "precisa-de-planejamento"
perfil_evidencia: "sem BRIEF. Previsão opus-medio: consulta nova de agregação sobre o razão (dinheiro, leitura), revisor obrigatório"
---
# ORCAMENTO — orçado × realizado

**Estado:** `planned` — 22/12: nó aberto com o PRE-ADR-GERENCIAL Accepted. Sem BRIEF, sem `executa`, sem código. É o primeiro BRIEF dos três  
**Autorização:** dono, chat, 22/12/2026 (campo `autorizacao`). Cobre esta nota e o BRIEF. **Não há `executa`.**  
**Depende de:** [[D-2026-12-22-GERENCIAL-FORKS]], [[CONT-07]], [[CONT-08]]  
**PRs:** —  
**Régua:** linha 23 de [`REGUA-32-2026-12`](../../mercado/REGUA-32-2026-12.md).

## Docs

- [[D-2026-12-22-GERENCIAL-FORKS]] — a cédula, com as falas
- [`PRE-ADR-GERENCIAL`](../../adr/PRE-ADR-GERENCIAL.md) — desenho, consulta ao Odoo e ao ERPNext, corte
- BRIEF: ainda não existe

## O que é

Hoje não há orçamento (PRE-ADR G10). O nó cria `Budget` e `BudgetLine` em Prisma (Q6 (a)): conta folha de resultado ×
um eixo de dimensão (ou nenhum) × mês, em centavos. Uma versão vigente por unidade e ano; revisar cria cópia e aprovar a
cópia aposenta a anterior. O realizado vem do razão (`Posted` e `Reconciled`, fora o encerramento).

## Incrementos (PRE-ADR §10)

| # | Entrega |
|---|---|
| O1 | modelo, versões, aprovação, tela de digitação |
| O2 | **consulta que agrega no banco** por conta, valor de dimensão e mês; serviço e tela do orçado × realizado |
| O3 | importar orçamento por planilha |

## O que o BRIEF tem de cobrir

1. O total por dimensão de hoje soma em memória (`repositories/PostingRepository.ts:136-170`, verificado). O O2 cria a
   consulta nova e prova que ela dá o mesmo resultado no mesmo dado. `RATEIO-DIMENSOES` e `RB-CONTABIL` reusam.
2. Alvo: orçado × realizado de 12 meses, uma unidade, p95 ≤ 3 s com 50 mil lançamentos (destino §14).
3. "Sem dimensão" na chave única usa marcador, não `NULL`.
4. Teste que falharia antes: o total realizado das contas de resultado é igual ao da DRE do mesmo período.

## Fora deste nó

Bloquear compra ou pagamento; orçamento consolidado de várias unidades (`L-20261222-162326-d81c`); metas, placar e
cenário de caixa (`L-20261222-162326-a002`); o aviso de estouro, que é do `PRE-ADR-ENTREGA`.

`write_set` e `registros` são **previsão** do PRE-ADR; o BRIEF confere e corrige.
