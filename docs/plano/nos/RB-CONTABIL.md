---
id: "RB-CONTABIL"
tipo: "plataforma"
dominio: "contabil"
titulo: "Relatório contábil configurável: cadastro neutro de definições com permissão por módulo, executor que agrega no banco sobre catálogo fechado de fontes (razão, pagar, receber, estoque) e visão gerencial"
estado: "planned"
estado_detalhe: "22/12: BRIEF `BE-INCR-RB-CONTABIL` escrito (12 PRs, 50 critérios). Sem `executa`, sem código. O B1 sai pelo `INDICADORES-CUSTOM`; este nó começa no B2 e não cria tabela nem coluna. Rotas em `/api/accounting/custom-reports` (família que já é só dono). F-RBC-1 (a), por delegação do dono: a conta pode estar em duas linhas do demonstrativo, com a lista das repetidas"
depende_de: ["[[D-2026-12-22-GERENCIAL-FORKS]]", "[[CRM-RB]]", "[[CONT-08]]", "[[ORCAMENTO]]"]
autorizacao: "SÓ PLANEJAMENTO, NÃO HÁ EXECUTA. dono, chat, 2026-12-22, questionário: \"Plano agora, código depois (Recomendado)\" e \"Passar o Odoo na régua inteira\" (D-2026-12-22-LIDER-DE-MERCADO, #1731); forks F-GE-1..3 decididos no mesmo dia (D-2026-12-22-GERENCIAL-FORKS). Cobre o PRE-ADR, esta nota e o BRIEF. Não cobre código"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
write_set: ["server/src/features/reports/dtos/CustomReportDto.ts","server/src/features/reports/dtos/StatementDto.ts","server/src/features/reports/domain/customReportPlan.ts","server/src/features/reports/domain/statementCalc.ts","server/src/features/reports/sources/**","server/src/features/reports/services/CustomReport*.ts","server/src/features/reports/services/StatementRunner.ts","server/src/features/reports/repositories/*ReportDefinitionRepository.ts","server/src/features/reports/__tests__/**","server/src/features/reports/dtos/__tests__/**","server/src/features/accounting/repositories/PostingRepository.ts","server/src/features/accounting/repositories/IPostingRepository.ts","server/src/features/accounting/repositories/*ReportSourceRepository.ts","server/src/features/accounting/public/**","server/src/features/accounting/dtos/DataExchangeDto.ts","server/src/features/accounting/services/DataExchangeExportService.ts","server/src/controllers/customReportsController.ts","server/src/routes/docs/accounting.custom-reports.paths.ts","server/src/jobs/measureCustomReportCli.ts","my-app/features/accounting/components/custom-reports/**","my-app/features/accounting/hooks/useCustomReports.ts","my-app/features/accounting/lib/customReportDraft.ts","my-app/features/accounting/lib/statementDraft.ts","my-app/features/accounting/AccountingView.tsx","my-app/lib/services/customReports.service.ts","my-app/public/locales/pt/accounting.json","my-app/public/locales/en/accounting.json","my-app/types/contracts/reports/**"]
registros: ["server/src/lib/factory.ts","server/src/routes/accounting.ts","server/src/features/accounting/domain/audit/auditCanonical.ts","server/src/routes/docs/**","server/public/openapi.json","server/.dependency-cruiser.cjs"]
perfil_previsto: "opus-medio"
perfil_evidencia: "BRIEF: RB-PR-0 a 3, 5, 6, 8, 9 e 11 leem dado contábil, mexem em acesso ou em contrato (revisor obrigatório); RB-PR-4, 7 e 10 são tela (sonnet-medio)"
---
# RB-CONTABIL — relatório configurável sobre o razão

**Estado:** `planned` — 22/12: BRIEF `BE-INCR-RB-CONTABIL` escrito (12 PRs, 50 critérios). Sem `executa`, sem código. O B1 sai pelo `INDICADORES-CUSTOM`; este nó começa no B2 e não cria tabela nem coluna. Rotas em `/api/accounting/custom-reports` (família que já é só dono). F-RBC-1 (a), por delegação do dono: a conta pode estar em duas linhas do demonstrativo, com a lista das repetidas  
**Autorização:** dono, chat, 22/12/2026 (campo `autorizacao`). Cobre esta nota e o BRIEF. **Não há `executa`.**  
**Depende de:** [[D-2026-12-22-GERENCIAL-FORKS]], [[CRM-RB]], [[CONT-08]], [[ORCAMENTO]]  
**PRs:** —  
**Régua:** linha 25 de [`REGUA-32-2026-12`](../../mercado/REGUA-32-2026-12.md).

## Docs

- [[D-2026-12-22-GERENCIAL-FORKS]] — a cédula, com as falas
- [`PRE-ADR-GERENCIAL`](../../adr/PRE-ADR-GERENCIAL.md) — desenho, consulta ao Odoo e ao ERPNext, corte
- BRIEF: [`BE-INCR-RB-CONTABIL-brief.md`](../../accounting/BE-INCR-RB-CONTABIL-brief.md) — 12 PRs, 50 critérios, sem fork aberto (F-RBC-1 → a, por delegação do dono)

## O que é

O construtor de relatórios lê só o CRM e carrega as linhas para a memória, com teto de 20 mil (PRE-ADR G11, G12). O nó
reusa a forma do `spec`, o cadastro e a tela, e cria um executor que agrega no banco, sobre um catálogo **fechado** de
fontes escrito em código. A DRE por centro de custo fixa já existe (G4) e não entra.

## Fork que vale aqui

| Fork | Decisão | O que o BRIEF herda |
|---|---|---|
| F-GE-3 (a) | um cadastro só para CRM e contabilidade, com permissão separada | tabela de hoje ganha `domain` e escopo, sem trocar o nome físico; permissão conferida por fonte **na execução** |

## Incrementos (PRE-ADR §10)

B1 cadastro neutro e registro de fontes (sai pelo nó `INDICADORES-CUSTOM`, IC-PR-1 e IC-PR-2) · B2 fonte do razão e tela · B3 fontes pagar, receber e estoque · B4 visão
gerencial · B5 detalhe até lançamento e título · B6 tipo de exportação no duto do `PRE-ADR-ENTREGA`.

## O que o BRIEF tem de cobrir

1. Os testes de hoje do construtor do CRM passam sem edição no PR do B1.
2. Definição `crm` com fonte contábil responde 400; execução sem a permissão da fonte responde 403; nenhuma linha de
   outra unidade aparece, em cada fonte.
3. As rotas ficam na família `accounting`, que já é "só dono"; `tenantMemberGate.ts` não muda. Nada abre para funcionário.
4. A fonte do razão reusa a consulta do [[ORCAMENTO]] (O2). Alvo: um mês, p95 ≤ 3 s com 50 mil lançamentos.
5. Campos das fontes de título e de estoque: ler os modelos antes (insumo ausente no PRE-ADR §9).
6. Fronteira com o `PRE-ADR-ENTREGA` (PRE-ADR §3.3): este nó não cria duto de exportação nem agendamento.

## Fora deste nó

Abrir relatório a funcionário; SQL, campo ou junção livres; arquivo dos relatórios fixos e envio agendado
(`PRE-ADR-ENTREGA`); compartilhar com outro usuário antes de existir acesso delegado ([[USUARIOS-DO-TENANT]]).

`write_set` e `registros` saíram do BRIEF (seção Write-set), com a contagem por nome em cada PR.
