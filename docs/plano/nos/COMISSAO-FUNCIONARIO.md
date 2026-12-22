---
id: "COMISSAO-FUNCIONARIO"
tipo: "plataforma"
dominio: "financeiro"
titulo: "Comissão do funcionário: o percentual do cadastro gera a comissão na venda, o dono vê gerada × devida, e o valor devido chega ao DP uma vez só"
estado: "planned"
estado_detalhe: "22/12: BRIEF escrito, com 3 forks PENDENTES (F-CM-1 arquitetura, F-CM-2 venda lançada por engano, F-CM-3 comissão da venda a prazo). Sem `executa`, sem código"
depende_de: ["[[D-2026-12-22-LIDER-DE-MERCADO]]", "[[VENDA-PARCELADA]]", "[[PES-4]]"]
autorizacao: "dono, chat, 2026-12-22, questionário: \"Plano agora, código depois (Recomendado)\" e, na onda 1, por escrito, \"Buscar defeitos e features importantes nos módulos de produto e vendas\" (D-2026-12-22-LIDER-DE-MERCADO, #1731; a nota diz \"falta de função vira proposta de BRIEF\"). Cobre só documento: esta nota e o BRIEF. Nenhum código"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
write_set: ["server/prisma/migrations/**", "server/src/features/sales/**", "server/src/features/dynamicTables/rules/plugins/SalesPlugin.ts", "server/src/features/dynamicTables/rules/plugins/sales/commissions.ts", "server/src/features/dynamicTables/domain/presets/modules/service/**", "server/src/features/dynamicTables/domain/presets/modules/product/**", "server/src/features/dynamicTables/domain/presets/modules/finance/SalesModule.ts", "server/src/features/accounting/dtos/AccountingScopeSettingsDto.ts", "server/src/features/accounting/domain/audit/auditCanonical.ts", "server/src/features/accounting/services/ReceivableService.ts", "server/src/features/dp/ports/**", "server/src/features/dp/models/lancamento.ts", "server/src/features/dp/services/DpComissaoService.ts", "server/src/features/dp/repositories/**", "server/src/features/dp/dtos/**", "server/src/controllers/dynamicTablesController.ts", "server/src/controllers/dynamicTableVersionsController.ts", "server/src/controllers/salesCommissionsController.ts", "server/src/controllers/accountingSettingsController.ts", "server/src/routes/sales.ts", "server/src/routes/dp.ts", "server/src/jobs/accountingSyncReconcile.job.ts", "my-app/features/dashboard/category-views/finance/**", "my-app/features/dev/seed/**", "my-app/lib/services/**", "my-app/public/locales/**", "my-app/types/contracts/**"]
registros: ["server/prisma/schema.prisma", "server/src/lib/factory.ts", "server/src/routes/docs/sales.paths.ts", "server/src/routes/docs/dp.paths.ts"]
perfil_previsto: "precisa-de-planejamento"
perfil_evidencia: "BRIEF em docs/accounting/BE-INCR-COMISSAO-FUNCIONARIO-brief.md, com 3 forks PENDENTES. Depois da ratificação, previsão opus-medio: dois models novos, valor que entra na folha e regra trabalhista (CLT art. 466 e TST Tema 65); revisor obrigatório nos PRs 0 a 4"
---
# COMISSAO-FUNCIONARIO — o percentual do funcionário vira comissão na venda e chega à folha

**Estado:** `planned` — 22/12: BRIEF escrito, com 3 forks PENDENTES. Sem `executa`, sem código  
**Autorização:** dono, chat, 22/12/2026 (campo `autorizacao`). Cobre esta nota e o BRIEF. **Não há `executa`.**  
**Depende de:** [[D-2026-12-22-LIDER-DE-MERCADO]]; [[VENDA-PARCELADA]] (só o PR-4, comissão por parcela); [[PES-4]] (o lançamento informado do DP, já na `main`)  
**Desbloqueia:** a comissão do empregado na folha do [[PES-4]] e nas telas do [[FE-INCR-DP]]; a regra "comissão ou cota-parte" que o `REPASSE-PARCEIRO` (em `origin/dev/pre-adr-dinheiro`, sem PR) reusa  
**PRs:** —

## Docs

- [`BE-INCR-COMISSAO-FUNCIONARIO-brief.md`](../../accounting/BE-INCR-COMISSAO-FUNCIONARIO-brief.md) — BRIEF de 22/12, servidor e tela, em 6 PRs
- [`clt-466-comissao-parcelada`](../../../pesquisas-legais/clt-466-comissao-parcelada/relatorio.md) — dossiê; a §6 (22/12) trata da venda a prazo com título próprio, do cancelamento e da devolução
- [`PRE-ADR-FOLHA-CONTABILIZACAO`](../../adr/PRE-ADR-FOLHA-CONTABILIZACAO.md) — §7 (comissão CLT × parceiro) e F-FOL-6, ainda pendente
- [`BE-INCR-VENDA-PARCELADA-brief.md`](../../accounting/BE-INCR-VENDA-PARCELADA-brief.md) — os títulos por parcela que o PR-4 lê

## O que é

Hoje o percentual de comissão do cadastro do funcionário não é lido por nenhum código, e a venda feita pela tela nunca
gera comissão (`L-20261222-123137-8b6d`). A comissão do empregado é digitada à mão no DP, sem ligação com a venda
(`L-20261121-193954-e9c8`).

O nó faz a venda finalizada gerar a comissão pelo percentual do cadastro, sobre o valor já com desconto. Separa
"gerada" de "devida" (CLT, art. 466). Leva só o devido ao DP, como lançamento de comissão do vínculo, uma vez só.
Profissional com contrato de parceria em vigor não recebe comissão: recebe cota-parte, por outro nó.

## O que a lei já decidiu

- Devolução, cancelamento pelo cliente e falta de pagamento não tiram a comissão do empregado (TST, IRR Tema 65).
- Venda à vista ou no cartão: devida inteira no mês da venda (CLT, art. 466 caput).
- Venda em prestações: devida na proporção de cada liquidação (CLT, art. 466 § 1º).

## Forks pendentes (no BRIEF, §8)

| Fork | Pergunta | Recomendada |
|---|---|---|
| F-CM-1 (arquitetura) | Onde mora a comissão calculada | Prisma com chave de banco, e espelho na tabela `commissions` |
| F-CM-2 (lei) | O que acontece com a comissão da venda cancelada | Mantém; anula só venda lançada por engano, com motivo, antes de o mês virar |
| F-CM-3 (lei) | Comissão da venda a prazo: quando é devida | Por parcela recebida como padrão, com a opção "inteira no mês da venda" |

## Fora deste nó

Cota-parte do parceiro (`REPASSE-PARCEIRO`), divisão da comissão entre profissionais, lançamento contábil da comissão
(F-FOL-6), DSR sobre comissão (motor da folha), gorjeta e pagamento da comissão.
