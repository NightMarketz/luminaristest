---
tipo: "registro"
titulo: "Planos removidos em 2026-12-02 — o plano único é este vault"
---
# Planos removidos em 2026-12-02

**Decisão do dono (chat, 2026-12-02):** "sobre apenas o plano único, sem mais nada para confundir". `docs/plano/` é o único
plano do projeto. Os arquivos abaixo eram planos, roadmaps, backlogs, listas de "próximos passos" ou grafos concorrentes e
saíram da árvore. **Nada foi perdido:** o histórico do git guarda tudo. Para ler um deles:

`git show cdf5d36ec:<caminho>` (cdf5d36ec = último commit da `main` antes da remoção)

## Para onde foi o conteúdo vivo

| Era | Agora |
|---|---|
| SDD Parte I (destino) | `destino/01…19` |
| SDD Parte II/III (estado, trilhos, rejeitadas, diferidos, fila, grafo) | `nos/`, `gates/`, `decisoes/`, `trilhos/`, `rejeitadas/`, `diferidos/`, `FILA-ORDEM` |
| SDD Parte IV (horizonte, degraus, CRM, pendências) | `destino/IV-1`, `IV-2`, `IV-3`, `IV-4` (texto migrado verbatim; só os caminhos dos links mudaram) |
| ROADMAP-PLATAFORMA, PLANO-MODULO-COMPLETO-REPLICAVEL | já estavam absorvidos no SDD §IV.1/§IV.2 → `destino/IV-1`, `IV-2` |
| CRM_REMEDIATION_AND_ROADMAP | já absorvido no SDD §IV.3 → `destino/IV-3` |
| REVIEW_BACKLOG | já estava superseded; itens abertos estavam no SDD §IV.4 → `destino/IV-4` |
| ORDEM-MERGE-2026-10-16 (roteiro do lote de 16/10) | superado: a regra de merge por risco vive em `docs/operating-manual/MERGE-POR-RISCO-brief.md` e `scripts/classe-risco.mjs` |
| PESQUISA-FILA-2026-10-27 (achados dos blocos 1–6) | já dobrados nos nós (`RETENCOES-FONTE`, `EFD-REINF`, `EFICIENCIA-FISCAL`, `IBS-CBS-2027`, `D1`, `D1f`, `D5`, `F6`), nos BRIEFs de `docs/accounting` e nos dossiês `pesquisas-legais/fila-2026-10-27-*` |
| PROPOSTA-REGUA-REDEFINICAO-2026-11-07 | ratificada; a decisão vive em `decisoes/D-2026-11-07-REGUA-REDEFINICAO` e `decisoes/D-2026-11-07-REGUA-DENOMINADOR` |
| REVISAO-SEMANAL-2026-10-26 e a seção "Estado em 26/10" da `FILA-ORDEM` | instantâneos de 26–27/10; o estado manda no frontmatter dos nós e no `_INDEX.md` gerado. A `FILA-ORDEM` ficou só com a ordem (`git show cdf5d36ec:docs/plano/FILA-ORDEM.md` traz a seção) |
| ACCOUNTING-MASTER-MAP, PROXIMOS-PASSOS-*, GRAFO-DEPENDENCIAS-2026-09-14 | absorvidos no SDD Parte II/III → notas do vault |

## Arquivos removidos

| Caminho | Recuperar |
|---|---|
| `docs/SDD-LUMINARIS.md` | `git show cdf5d36ec:docs/SDD-LUMINARIS.md` |
| `REVIEW_BACKLOG.md` | `git show cdf5d36ec:REVIEW_BACKLOG.md` |
| `SKILLS_PLAN.md` | `git show cdf5d36ec:SKILLS_PLAN.md` |
| `docs/ROADMAP-PLATAFORMA.md` | `git show cdf5d36ec:docs/ROADMAP-PLATAFORMA.md` |
| `docs/PLANO-MODULO-COMPLETO-REPLICAVEL.md` | `git show cdf5d36ec:docs/PLANO-MODULO-COMPLETO-REPLICAVEL.md` |
| `docs/crm/CRM_REMEDIATION_AND_ROADMAP.md` | `git show cdf5d36ec:docs/crm/CRM_REMEDIATION_AND_ROADMAP.md` |
| `docs/accounting/PLANEJAMENTO-buildout-contabil.md` | `git show cdf5d36ec:docs/accounting/PLANEJAMENTO-buildout-contabil.md` |
| `docs/accounting/PLANEJAMENTO-buildout-contabil-v2.md` | `git show cdf5d36ec:docs/accounting/PLANEJAMENTO-buildout-contabil-v2.md` |
| `docs/accounting/PLANO-SDD-SEQUENCIAL-2026-09-07.md` | `git show cdf5d36ec:docs/accounting/PLANO-SDD-SEQUENCIAL-2026-09-07.md` |
| `docs/accounting/PLANO-PENDENCIAS-FE-DTO-2026-09-28.md` | `git show cdf5d36ec:docs/accounting/PLANO-PENDENCIAS-FE-DTO-2026-09-28.md` |
| `docs/accounting/PLANO-SESSAO-2026-09-17-pontas-nao-codigo.md` | `git show cdf5d36ec:docs/accounting/PLANO-SESSAO-2026-09-17-pontas-nao-codigo.md` |
| `docs/accounting/BE-INCR-NFE-impl-plan.md` | `git show cdf5d36ec:docs/accounting/BE-INCR-NFE-impl-plan.md` |
| `docs/accounting/BE-INCR-NFE-integration-plan.md` | `git show cdf5d36ec:docs/accounting/BE-INCR-NFE-integration-plan.md` |
| `docs/accounting/BE-INCR-INVENTORY-impl-plan.md` | `git show cdf5d36ec:docs/accounting/BE-INCR-INVENTORY-impl-plan.md` |
| `docs/accounting/FE-INCR6-import-export-validation-plan.md` | `git show cdf5d36ec:docs/accounting/FE-INCR6-import-export-validation-plan.md` |
| `docs/accounting/FE-INCR7-reconciliation-plan.md` | `git show cdf5d36ec:docs/accounting/FE-INCR7-reconciliation-plan.md` |
| `docs/accounting/ACCOUNTING-MASTER-MAP.md` | `git show cdf5d36ec:docs/accounting/ACCOUNTING-MASTER-MAP.md` |
| `docs/accounting/PROXIMOS-PASSOS-2026-09-14.md` | `git show cdf5d36ec:docs/accounting/PROXIMOS-PASSOS-2026-09-14.md` |
| `docs/accounting/PROXIMOS-PASSOS-2026-09-17.md` | `git show cdf5d36ec:docs/accounting/PROXIMOS-PASSOS-2026-09-17.md` |
| `docs/accounting/GRAFO-DEPENDENCIAS-2026-09-14.md` | `git show cdf5d36ec:docs/accounting/GRAFO-DEPENDENCIAS-2026-09-14.md` |
| `reports/plano_atomicidade_tenancy.md` | `git show cdf5d36ec:reports/plano_atomicidade_tenancy.md` |
| `reports/plano_de_correcoes.md` | `git show cdf5d36ec:reports/plano_de_correcoes.md` |
| `reports/kpi_engine_roadmap.md` | `git show cdf5d36ec:reports/kpi_engine_roadmap.md` |
| `server/BACKEND_HARDENING_PLAN.md` | `git show cdf5d36ec:server/BACKEND_HARDENING_PLAN.md` |
| `server/TEST_ROLLOUT_PLAN.md` | `git show cdf5d36ec:server/TEST_ROLLOUT_PLAN.md` |
| `server/reports/BACKEND_HARDENING_PROGRESS.md` | `git show cdf5d36ec:server/reports/BACKEND_HARDENING_PROGRESS.md` |
| `docs/accounting/GRAFO-DEPENDENCIAS-2026-09-07.md` | `git show cdf5d36ec:docs/accounting/GRAFO-DEPENDENCIAS-2026-09-07.md` |
| `docs/accounting/LEITURA-DA-FILA-2026-08-28.md` | `git show cdf5d36ec:docs/accounting/LEITURA-DA-FILA-2026-08-28.md` |
| `docs/accounting/PROXIMOS-PASSOS-2026-08-28.md` | `git show cdf5d36ec:docs/accounting/PROXIMOS-PASSOS-2026-08-28.md` |
| `docs/accounting/PROXIMOS-PASSOS-2026-08-31.md` | `git show cdf5d36ec:docs/accounting/PROXIMOS-PASSOS-2026-08-31.md` |
| `docs/accounting/PROXIMOS-PASSOS-2026-09-01.md` | `git show cdf5d36ec:docs/accounting/PROXIMOS-PASSOS-2026-09-01.md` |
| `docs/accounting/PROXIMOS-PASSOS-2026-09-02.md` | `git show cdf5d36ec:docs/accounting/PROXIMOS-PASSOS-2026-09-02.md` |
| `docs/accounting/ORQUESTRADOR-PASSOS-9-13.md` | `git show cdf5d36ec:docs/accounting/ORQUESTRADOR-PASSOS-9-13.md` |

| `docs/plano/ORDEM-MERGE-2026-10-16.md` | `git show cdf5d36ec:docs/plano/ORDEM-MERGE-2026-10-16.md` |
| `docs/plano/PESQUISA-FILA-2026-10-27.md` | `git show cdf5d36ec:docs/plano/PESQUISA-FILA-2026-10-27.md` |
| `docs/plano/PROPOSTA-REGUA-REDEFINICAO-2026-11-07.md` | `git show cdf5d36ec:docs/plano/PROPOSTA-REGUA-REDEFINICAO-2026-11-07.md` |
| `docs/plano/REVISAO-SEMANAL-2026-10-26.md` | `git show cdf5d36ec:docs/plano/REVISAO-SEMANAL-2026-10-26.md` |

## Renomeados (evidência de nó, não plano)

Não eram planos concorrentes: são raciocínio, critério ou registro de execução que as notas do vault citam. Mudaram de nome para não parecerem plano;
o conteúdo é o mesmo, com banner "NÃO É PLANO" no topo. Os links e as menções com o nome completo foram atualizados no repositório.
Menção solta sem data ("Fase 6 do PLANO-POS-CONTADOR", "CADEIA-A §2") é apelido de época e continua valendo como apelido.

| Nome antigo | Nome novo |
|---|---|
| `docs/accounting/PLANO-POS-CONTADOR-2026-09-23.md` | `docs/accounting/RACIOCINIO-ORDEM-POS-CONTADOR-2026-09-23.md` |
| `docs/accounting/PLANO-EMISSAO-FISCAL-2026-09-27.md` | `docs/accounting/CRITERIOS-EMISSAO-FISCAL-2026-09-27.md` |
| `docs/accounting/PLANO-FE-CONTRACT-TYPES-2026-09-28.md` | `docs/accounting/DECISOES-FE-CONTRACT-TYPES-2026-09-28.md` |
| `docs/accounting/PLANO-ONDA1-FE-2026-09-28.md` | `docs/accounting/FE-ONDA1-brief-2026-09-28.md` |
| `docs/accounting/ONBOARDING-WIZARD-plano-grafo-brief.md` | `docs/accounting/ONBOARDING-WIZARD-grafo-brief.md` |
| `docs/accounting/BE-INCR-FIXED-ASSETS-execution-plan.md` | `docs/accounting/BE-INCR-FIXED-ASSETS-execution-record.md` |
| `docs/accounting/BE-INCR-CONTADOR-PACKAGE-EXTENDED-execution-plan.md` | `docs/accounting/BE-INCR-CONTADOR-PACKAGE-EXTENDED-execution-record.md` |
| `docs/accounting/BE-INCR-DFE-ASSINATURA-PLANEJAMENTO-2026-10-11.md` | `docs/accounting/BE-INCR-DFE-ASSINATURA-ANALISE-2026-10-11.md` |
| `docs/accounting/GRAFO-DEPENDENCIAS-2026-09-11.md` | `docs/accounting/HISTORICO-GRAFO-2026-09-11.md` |
| `docs/accounting/CADEIA-A.md` | `docs/accounting/REGISTRO-CADEIA-A.md` |

Também ganharam `tipo: "registro"` e banner (sem mudar de lugar): `QUESTIONARIO-DONO`, `QUESTIONARIO-F5-PR2-PR3`, `QUESTIONARIO-F5-PR3`,
`PERGUNTAS-DE-LEI`, `PROPOSTA-COMPLEMENTO-FIN-CTB-FIS`, `DUVIDAS-INVENTARIO`.

Links markdown que apontavam para os arquivos removidos (32, em 18 arquivos históricos) viraram texto com "(removido em 2026-12-02)".
## Citações antigas

Texto histórico (ADRs, BRIEFs, cédulas, notas `done`) que cita `SDD:<linha>`, "master map §N" ou um dos arquivos acima
**não se reescreve**. Para achar a nota que o substitui: [[_ANCORAS]] (gere com `node scripts/plano-vault.mjs index`).
Onde um documento histórico linkava um arquivo removido, o link virou texto "(removido em 2026-12-02)"; use a tabela acima para achar o caminho no git.

## Regra daqui para a frente

Não crie plano, roadmap, backlog, "próximos passos" ou grafo fora de `docs/plano/`. Trabalho novo = nó em `nos/`
(frontmatter + `fold`), decisão do dono = nota em `decisoes/`.
