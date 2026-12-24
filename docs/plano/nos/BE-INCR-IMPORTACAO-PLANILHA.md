---
id: "BE-INCR-IMPORTACAO-PLANILHA"
tipo: "plataforma"
dominio: "plataforma"
titulo: "Importação de clientes, produtos e serviços por planilha (CSV e XLSX), com prévia, erro por linha e repetição sem duplicar"
estado: "inflight"
estado_detalhe: "24/12: executa dado. PR-1 (leitor) e PR-2a (regras por tipo) em branches empurradas, sem PR (teto de PRs abertos). Faltam PR-2b, PR-2, PR-3 e PR-5. Forks F-IP-2, F-IP-3 e F-IP-5 respondidos em (a). Estoque por planilha é fatia seguinte."
depende_de: []
autorizacao: "dono, chat, 2026-12-22 (2º questionário, #1736), onda 1: \"Importação por planilha\"; e \"Plano agora, código depois (Recomendado)\" (BRIEF). Código: dono, chat, 2026-12-24, \"Autorizo\", em resposta a \"Autoriza o código da importação por planilha, com PR e sem merge?\" — não cobre merge, deploy nem apagar dado"
perfil_previsto: "sonnet-alto"
perfil_evidencia: "reuso do desenho do data-exchange; PR-1 é leitor de arquivo; PR-2 mexe em dado pessoal, permissão e migration aditiva (revisor). PR-2b ajusta o esquema da tabela de clientes em todas as contas (revisor)"
write_set: ["server/src/lib/spreadsheet.ts", "server/src/features/integration/services/CadastroImportService.ts", "server/src/features/integration/services/cadastroImport/**", "server/src/features/integration/dtos/CadastroImportDto.ts", "server/src/features/integration/policies/CadastroImportPolicy.ts", "server/src/controllers/cadastroImportController.ts", "server/src/routes/cadastroImport.ts", "server/src/features/accounting/models/DataExchange.model.ts", "server/src/features/accounting/repositories/DataExchangeRepository.ts", "server/src/middleware/tenantMemberGate.ts", "server/src/features/dynamicTables/domain/presets/modules/people/CustomerModule.ts", "server/src/features/integration/services/CustomersEmailRolloutService.ts", "server/src/scripts/customers-email-rollout.ts", "my-app/features/dashboard/category-views/people/components/PeopleWizardModal.tsx", "my-app/features/dashboard/components/import/**", "my-app/lib/services/cadastroImport.service.ts"]
registros: ["server/src/lib/factory.ts", "server/prisma/schema.prisma"]
ancora_sdd: "—"
atualizado: "2026-12-24"
prs: []
---
# BE-INCR-IMPORTACAO-PLANILHA — a base do cliente entra por planilha

**Estado:** `inflight` — 24/12: executa dado. PR-1 (leitor) e PR-2a (regras por tipo) em branches empurradas, sem PR (teto de PRs abertos). Faltam PR-2b, PR-2, PR-3 e PR-5. Forks F-IP-2, F-IP-3 e F-IP-5 respondidos em (a). Estoque por planilha é fatia seguinte.  
**Autorização:** dono, chat, 2026-12-22 (2º questionário, #1736), onda 1: "Importação por planilha"; e "Plano agora, código depois (Recomendado)" (BRIEF). Código: dono, chat, 2026-12-24, "Autorizo", em resposta a "Autoriza o código da importação por planilha, com PR e sem merge?" — não cobre merge, deploy nem apagar dado  
**Depende de:** —  
**PRs:** —  
**Desbloqueia:** —  
**Origem:** [[D-2026-12-22-LIDER-DE-MERCADO]] · lacuna `L-20261222-114014-1bf5`

## O que é
O primeiro cliente digita a base inteira. A importação que existe é só contábil e não lê o CSV que o Excel brasileiro
salva. Este nó reusa o desenho do data-exchange (arquivo, prévia, erro por linha, confirmação) para gravar clientes,
produtos e serviços nas tabelas dinâmicas, por serviço de integração, sem tocar o motor. O e-mail do cliente
passa a opcional. Estoque por planilha não entra: é a fatia seguinte, descrita no §13 do BRIEF.

## Docs
- [`BE-INCR-IMPORTACAO-PLANILHA-brief.md`](../../accounting/BE-INCR-IMPORTACAO-PLANILHA-brief.md)
- [`BE-INCR6-data-exchange-brief.md`](../../accounting/BE-INCR6-data-exchange-brief.md) (o desenho reusado)
- Dossiê legal (LGPD): [`importacao-planilha-lgpd`](../../../pesquisas-legais/importacao-planilha-lgpd/relatorio.md)

## Pendências (dono)
- Nenhuma. As três respostas estão em [[D-2026-12-22-RESPOSTAS-DOS-BRIEFS]]. O `executa` veio em 24/12/2026.
