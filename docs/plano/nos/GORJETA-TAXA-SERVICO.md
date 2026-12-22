---
id: "GORJETA-TAXA-SERVICO"
tipo: "regua-f"
dominio: "financeiro"
titulo: "Gorjeta espontânea no pagamento da venda, em passivo próprio, com repasse inteiro ao profissional pela folha ou por título a pagar"
estado: "planned"
estado_detalhe: "22/12: BRIEF escrito (`docs/accounting/BE-INCR-GORJETA-brief.md`, branch `dev/brief-gorjeta`, sem PR: espera o PRE-ADR-RECEITA-RECORRENTE entrar na `main`). F-RR-7 (a) e F-RR-8 (a) herdados. 4 forks novos PENDENTES (F-GJ-1 a F-GJ-4), a decidir pela coordenação por delegação do dono. 9 PRs previstos. Sem `executa`, sem código"
depende_de: ["[[D-2026-12-22-RECEITA-RECORRENTE-FORKS]]", "[[PAGAMENTO-MISTO]]", "[[ESTORNO-PAGAMENTO]]"]
autorizacao: "dono, chat, 2026-12-22: \"Plano agora, código depois (Recomendado)\" (D-2026-12-22-LIDER-DE-MERCADO, #1731: \"Receita recorrente | PRE-ADR novo\"); 8º questionário: \"Só a que o cliente dá (Recomendado)\" (F-RR-7 a, F-RR-8 a; D-2026-12-22-RECEITA-RECORRENTE-FORKS); F-VM-1: \"Só serviço\" (saldo de pacote não paga gorjeta). Cobre só documento: esta nota e o BRIEF. Não cobre código nem os forks F-GJ-1 a F-GJ-4"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
write_set: ["server/prisma/migrations/**", "server/src/lib/saleTipLines.ts", "server/src/lib/salePaymentLines.ts", "server/src/features/sales/**", "server/src/controllers/salesController.ts", "server/src/routes/sales.ts", "server/src/features/accounting/fixtures/ChartOfAccountsFixture.ts", "server/src/features/accounting/domain/audit/auditCanonical.ts", "server/src/features/sectorKits/domain/kits/**", "server/src/features/accounting/services/TieOutDiagnosticService.ts", "server/src/features/accounting/services/PayableService.ts", "server/src/features/accounting/services/PartnerPayoutService.ts", "server/src/features/accounting/services/PaymentDisputeService.ts", "server/src/features/accounting/services/bridges/SaleCardReceivableBridge.ts", "server/src/features/dp/models/rubricas/catalogo.ts", "server/src/features/dp/models/lancamento.ts", "server/src/features/dp/models/folha/rubricaCalculo.ts", "server/src/features/dp/ports/GorjetaDoMesPort.ts", "server/src/features/dp/services/DpGorjetaService.ts", "server/src/features/dp/repositories/SaleTipPayrollPost*.ts", "my-app/features/dashboard/category-views/finance/components/sales/**", "my-app/lib/services/sales.service.ts", "my-app/public/locales/pt/finance_view.json", "my-app/public/locales/en/finance_view.json"]
registros: ["server/prisma/schema.prisma", "server/src/lib/factory.ts", "server/src/jobs/accountingSyncReconcile.job.ts", "server/src/routes/docs/sales.paths.ts"]
perfil_previsto: "opus-medio"
perfil_evidencia: "BRIEF escrito em 22/12. Model novo (`SaleTip`), conta nova de passivo, lançamento novo, rubrica de folha e título a pagar ao parceiro; PR-0 a PR-6 com revisor obrigatório (dinheiro e lei). Telas (PR-7, PR-8) em sonnet-medio"
---
# GORJETA-TAXA-SERVICO — a gorjeta entra no pagamento e sai inteira para quem atendeu

**Estado:** `planned` — 22/12: BRIEF escrito, 4 forks novos pendentes. Sem `executa`, sem código  
**Autorização:** dono, chat, 22/12/2026 (campo `autorizacao`). Cobre esta nota e o BRIEF. **Não há `executa`.**  
**Depende de:** [[D-2026-12-22-RECEITA-RECORRENTE-FORKS]], [[PAGAMENTO-MISTO]], [[ESTORNO-PAGAMENTO]]  
**Desbloqueia:** —  
**PRs:** —  
**Régua:** régua F, seção F2. É o último da fila de venda e recebível (`docs/plano/FILA-ORDEM.md`).

## Docs

- **BRIEF:** [`BE-INCR-GORJETA-brief.md`](../../accounting/BE-INCR-GORJETA-brief.md) — servidor e tela, 20 critérios, 9 PRs
- [[D-2026-12-22-RECEITA-RECORRENTE-FORKS]] — a cédula, com as falas
- [`PRE-ADR-RECEITA-RECORRENTE`](../../adr/PRE-ADR-RECEITA-RECORRENTE.md) — §4 (lei), §5 (desenho), §10 (contador)
- Lei: [`pesquisas-legais/gorjeta/relatorio.md`](../../../pesquisas-legais/gorjeta/relatorio.md) (folha, desconto,
  rescisão, parceiro) e [`pesquisas-legais/receita-recorrente-gorjeta/relatorio.md`](../../../pesquisas-legais/receita-recorrente-gorjeta/relatorio.md)
  (conceito, Simples, ISS, IBS/CBS)

## O que é

Hoje não há gorjeta no sistema. O nó entrega a gorjeta digitada no pagamento ou depois dele, fora do total da venda,
lançada em passivo (`2.1.1.03 Gorjetas a Repassar`, código provisório até o contador), e o repasse a quem atendeu:
pela folha, para o empregado; em título próprio no fechamento do repasse, para o parceiro. Cada unidade liga a gorjeta.

## Decisões que valem aqui

| Fork | Decisão | O que o BRIEF herda |
|---|---|---|
| F-RR-7 (a) | só a gorjeta que o cliente dá, repassada inteira | sem taxa de serviço da casa e sem retenção; o salão paga a taxa do cartão e os encargos |
| F-RR-8 (a) | a gorjeta do parceiro é 100% dele, fora da cota-parte | repasse junto com a cota, em título próprio |
| F-VM-1 | saldo de pacote só paga serviço | saldo de pacote não paga gorjeta |

## Forks novos do BRIEF (RATIFICAÇÃO PENDENTE; a coordenação decide por delegação do dono)

| Fork | Pergunta | Recomendada |
|---|---|---|
| F-GJ-1 | gorjeta ainda não repassada de venda devolvida inteira ou cancelada | (a) fica retida e o operador decide, com "devolver" já marcado |
| F-GJ-2 | crédito do cliente paga gorjeta? | (a) não |
| F-GJ-3 | gorjeta do parceiro abate cota negativa? | (a) não abate |
| F-GJ-4 | quem pode receber gorjeta | (a) qualquer profissional do cadastro, com os dos itens sugeridos |

## Corte

PR-0 contrato · PR-1 registrar · PR-2 desfazer, reter e amarre · PR-3 folha · PR-4 parceiro (depois do
`REPASSE-PARCEIRO` e do `TESOURARIA`) · PR-5 cartão (depois do `CONC-ADQUIRENTE`) · PR-6 contestação (depois do
[[ESTORNO-PAGAMENTO]]) · PR-7 tela de pagamento · PR-8 tela de repasses.

## Ao contador (nenhuma trava o BRIEF)

P-RR-1 a P-RR-5 e P-RR-7 (PRE-ADR §10) e P-GJ-1 a P-GJ-6 (BRIEF §9), cada uma com o comportamento seguro até a resposta.

## Riscos abertos

- Nenhum vizinho tem código: os PRs 1, 2 e 4 a 6 dependem de nomes que ainda são BRIEF.
- A baixa de `2.1.1.03` do empregado é manual até a ponte da folha existir (`L-20261222-193216-73ab`).

## Fora deste nó

Taxa de serviço cobrada pela casa e a exclusão da LC 214, art. 274, para bar e restaurante
(`L-20261222-153217-9ba6`): o produto não tem kit de alimentação. Retenção de parte da gorjeta pela casa. Gorjeta
entregue em mão, sem passar pelo caixa. Cálculo de encargos, médias e estimativa na carteira (motor da folha,
`L-20261222-193217-5b84`).
