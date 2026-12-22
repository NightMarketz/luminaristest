---
id: "BE-INCR-IMPORTACAO-PLANILHA"
tipo: "plataforma"
dominio: "plataforma"
titulo: "Importação de clientes, produtos e serviços por planilha (CSV e XLSX), com prévia, erro por linha e repetição sem duplicar"
estado: "planned"
estado_detalhe: "22/12: BRIEF escrito e corrigido nas rodadas 1 e 2 da revisão; só clientes, produtos e serviços. Estoque por planilha e cliente sem e-mail são fatias seguintes. Três forks PENDENTES (F-IP-2, F-IP-3, F-IP-5). PR-1, PR-2a e PR-2 não dependem de fork. Sem executa."
depende_de: []
autorizacao: "dono, chat, 2026-12-22 (2º questionário, #1736), onda 1: \"Importação por planilha\"; e \"Plano agora, código depois (Recomendado)\" — cobre o BRIEF; não cobre código"
perfil_previsto: "sonnet-alto"
perfil_evidencia: "reuso do desenho do data-exchange; PR-1 é leitor de arquivo; PR-2 mexe em dado pessoal, permissão e migration aditiva (revisor). Forks F-IP-2, F-IP-3 e F-IP-5 abertos"
write_set: ["server/src/lib/spreadsheet.ts", "server/src/features/integration/services/CadastroImportService.ts", "server/src/features/integration/services/cadastroImport/**", "server/src/features/integration/dtos/CadastroImportDto.ts", "server/src/features/integration/policies/CadastroImportPolicy.ts", "server/src/controllers/cadastroImportController.ts", "server/src/routes/cadastroImport.ts", "server/src/features/accounting/models/DataExchange.model.ts", "server/src/features/accounting/repositories/DataExchangeRepository.ts", "server/src/middleware/tenantMemberGate.ts", "my-app/features/dashboard/components/import/**", "my-app/lib/services/cadastroImport.service.ts"]
registros: ["server/src/lib/factory.ts", "server/prisma/schema.prisma"]
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
---
# BE-INCR-IMPORTACAO-PLANILHA — a base do cliente entra por planilha

**Estado:** `planned` — 22/12: BRIEF escrito e corrigido nas rodadas 1 e 2 da revisão; só clientes, produtos e serviços. Estoque por planilha e cliente sem e-mail são fatias seguintes. Três forks PENDENTES (F-IP-2, F-IP-3, F-IP-5). PR-1, PR-2a e PR-2 não dependem de fork. Sem executa.  
**Autorização:** dono, chat, 2026-12-22 (2º questionário, #1736), onda 1: "Importação por planilha"; e "Plano agora, código depois (Recomendado)" — cobre o BRIEF; não cobre código  
**Depende de:** —  
**PRs:** —  
**Desbloqueia:** —  
**Origem:** [[D-2026-12-22-LIDER-DE-MERCADO]] · lacuna `L-20261222-114014-1bf5`

## O que é
O primeiro cliente digita a base inteira. A importação que existe é só contábil e não lê o CSV que o Excel brasileiro
salva. Este nó reusa o desenho do data-exchange (arquivo, prévia, erro por linha, confirmação) para gravar clientes,
produtos e serviços nas tabelas dinâmicas, por serviço de integração, sem tocar o motor. Estoque por planilha e
cliente sem e-mail não entram: são fatias seguintes, descritas no §13 do BRIEF.

## Docs
- [`BE-INCR-IMPORTACAO-PLANILHA-brief.md`](../../accounting/BE-INCR-IMPORTACAO-PLANILHA-brief.md)
- [`BE-INCR6-data-exchange-brief.md`](../../accounting/BE-INCR6-data-exchange-brief.md) (o desenho reusado)
- Dossiê legal (LGPD): [`importacao-planilha-lgpd`](../../../pesquisas-legais/importacao-planilha-lgpd/relatorio.md)

## Pendências (dono)
- F-IP-5: cliente sem e-mail. Recomendada (a): e-mail opcional no cadastro de clientes. Nenhum PR deste nó depende dele: a resposta abre a fatia seguinte. Até lá, linha sem e-mail é inválida, com o motivo.
- F-IP-2: desfazer. Recomendada (a): sem prazo, linha a linha. Odoo e ERPNext não têm.
- F-IP-3: guarda do arquivo com dado pessoal. Recomendada (a): apagar ao confirmar; 7 dias sem confirmar.
