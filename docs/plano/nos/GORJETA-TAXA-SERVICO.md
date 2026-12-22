---
id: "GORJETA-TAXA-SERVICO"
tipo: "regua-f"
dominio: "financeiro"
titulo: "Gorjeta espontânea no pagamento da venda, em passivo próprio, com repasse inteiro ao profissional pela folha ou por título a pagar"
estado: "planned"
estado_detalhe: "22/12: nó aberto com o PRE-ADR-RECEITA-RECORRENTE Accepted e F-RR-7 e F-RR-8 decididos. Sem BRIEF, sem `executa`, sem código"
depende_de: ["[[D-2026-12-22-RECEITA-RECORRENTE-FORKS]]", "[[PAGAMENTO-MISTO]]"]
autorizacao: "dono, chat, 2026-12-22: \"Plano agora, código depois (Recomendado)\" (D-2026-12-22-LIDER-DE-MERCADO, #1731: \"Receita recorrente | PRE-ADR novo\"); forks respondidos no 8º e no 9º questionários do mesmo dia (D-2026-12-22-RECEITA-RECORRENTE-FORKS). Cobre só documento: esta nota e o BRIEF. Não há executa: nenhum código"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
write_set: ["server/src/features/sales/services/RegisterPaymentService.ts", "server/src/features/sales/dtos/RegisterPaymentDto.ts", "server/src/features/sales/services/SaleTip*.ts", "server/src/features/accounting/services/bridges/SaleTipBridge.ts", "server/src/features/accounting/domain/mappers/SaleTipMapper.ts", "server/src/features/accounting/fixtures/ChartOfAccountsFixture.ts", "server/src/features/dp/models/rubricas/catalogo.ts", "server/src/features/dp/models/lancamento.ts", "my-app/features/dashboard/category-views/finance/components/sales/**"]
registros: ["server/prisma/schema.prisma", "server/src/lib/factory.ts", "server/src/features/accounting/ports/AccountingSyncPort.ts", "server/src/jobs/accountingSyncReconcile.job.ts"]
perfil_previsto: "precisa-de-planejamento"
perfil_evidencia: "sem BRIEF. Depois dele, previsão opus-medio: conta nova no plano, lançamento novo e rubrica de folha; revisor obrigatório (dinheiro e lei). `write_set` e `registros` são previsão; o BRIEF confirma"
---
# GORJETA-TAXA-SERVICO — a gorjeta entra no pagamento e sai inteira para quem atendeu

**Estado:** `planned` — 22/12: nó aberto com o PRE-ADR Accepted. Sem BRIEF, sem `executa`, sem código  
**Autorização:** dono, chat, 22/12/2026 (campo `autorizacao`). Cobre esta nota e o BRIEF. **Não há `executa`.**  
**Depende de:** [[D-2026-12-22-RECEITA-RECORRENTE-FORKS]], [[PAGAMENTO-MISTO]]  
**Desbloqueia:** —  
**PRs:** —  
**Régua:** régua F, seção F2. É o último da fila de venda e recebível (`docs/plano/FILA-ORDEM.md`).

## Docs

- [[D-2026-12-22-RECEITA-RECORRENTE-FORKS]] — a cédula, com as falas
- [`PRE-ADR-RECEITA-RECORRENTE`](../../adr/PRE-ADR-RECEITA-RECORRENTE.md) — §4 (lei), §5 (desenho), §10 (contador)
- Lei: [`pesquisas-legais/receita-recorrente-gorjeta/relatorio.md`](../../../pesquisas-legais/receita-recorrente-gorjeta/relatorio.md)
- BRIEF: ainda não existe

## O que é

Hoje não há gorjeta no sistema (PRE-ADR M3). O nó entrega a gorjeta digitada no pagamento, fora do total da venda,
lançada em passivo (`2.1.1.03 Gorjetas a Repassar`, código provisório), e o repasse a quem atendeu.

## Decisões que valem aqui

| Fork | Decisão | O que o BRIEF herda |
|---|---|---|
| F-RR-7 (a) | só a gorjeta que o cliente dá, repassada inteira | sem taxa de serviço da casa e sem retenção; o salão paga a taxa do cartão e os encargos |
| F-RR-8 (a) | a gorjeta do parceiro é 100% dele, fora da cota-parte | repasse junto com a cota, por título a pagar |

## O que o BRIEF tem de cobrir

1. Gorjeta nasce no pagamento: lançamento `sale.tip`, sem passar por `1.1.2.01` e sem tocar o `sale.settled`.
2. `SaleTip` em Prisma, com chave única por venda e profissional.
3. Empregado: rubrica nova de gorjeta (natureza 1209 do eSocial), lançamento informado de origem `MODULO`.
4. Parceiro: título a pagar. Depende do `TESOURARIA` e do `REPASSE-PARCEIRO`, que ainda não têm nota nesta base.
5. Sem vínculo cadastrado: pendência; nada é pago sozinho.
6. Devolução e cancelamento: gorjeta ainda não repassada estorna junto; a repassada vira pendência.
7. Perguntas ao contador com a leitura adotada (PRE-ADR §10): P-RR-1 a P-RR-5 e P-RR-7.

## Fora deste nó

Taxa de serviço cobrada pela casa e a exclusão da LC 214, art. 274, para bar e restaurante
(`L-20261222-153217-9ba6`): o produto não tem kit de alimentação. Retenção de parte da gorjeta pela casa.
