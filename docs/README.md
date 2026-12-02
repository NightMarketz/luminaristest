# `docs/` — mapa da árvore (índice; plano único = `docs/plano/`, atualizado em 2026-12-02)

> **O que este arquivo é:** o índice de leitura de `docs/`. Diz **qual doc é fonte de verdade** em cada
> assunto, qual é histórico e por onde começar segundo o papel. **O que não é:** não decide nada — toda
> decisão citável vive numa cédula, ADR ou runbook assinado. Pasta a pasta abaixo; a pasta de contabilidade
> (~130 arquivos na raiz + 3 subpastas) tem índice próprio em [`accounting/README.md`](accounting/README.md).
>
> **Regra de manutenção:** doc novo em `docs/accounting/` entra na tabela do índice de lá na mesma PR;
> doc que virar histórico ganha banner `⚠️ SUPERSEDED/HISTÓRICO` **no topo do próprio arquivo**, apontando o
> sucessor — o índice aponta, o banner prova.

## Por onde começar (por papel)

| Papel | Leia nesta ordem |
|---|---|
| **Dono** (decidir / assinar) | `plano/_INDEX.md` (gerado na máquina, fora do git — [como gerar](plano/README.md#protocolo-de-leitura-para-agentes-economia-de-contexto)) (régua, destravados, fila; stops humanos em `plano/gates/`) → [`plano/DUVIDAS-INVENTARIO.md`](plano/DUVIDAS-INVENTARIO.md) e [`plano/destino/18-caminho.md`](plano/destino/18-caminho.md) §18.4 (o que espera decisão sua) → `plano/destino/` (visão) |
| **Orquestrador de agente** | `CLAUDE.md` (raiz) → [`plano/README.md`](plano/README.md) (protocolo) → `plano/_INDEX.md` (gerado na máquina, fora do git — [como gerar](plano/README.md#protocolo-de-leitura-para-agentes-economia-de-contexto)) → nota do nó → só `trilhos/`/`rejeitadas/` que ela linka → [`operating-manual/GAP-MAP.md`](operating-manual/GAP-MAP.md) |
| **Sessão de feature / correção** | BRIEF do nó (índice em `accounting/README.md`) → ADR citado no BRIEF ([`adr/INDEX.md`](adr/INDEX.md)) → [`claude-skills/GENERATION_CONTRACTS.md`](claude-skills/GENERATION_CONTRACTS.md) → `server/CLAUDE.md` / `my-app/CLAUDE.md` |
| **Revisor independente** | PR + BRIEF + CI do PR (retornos e PROVA aposentados em 10/11/2026; [`CONTRATO-DE-RETORNO.md`](operating-manual/CONTRATO-DE-RETORNO.md) fica como registro) + [`operating-manual/REPORTE-HUMANO-FORMAT.md`](operating-manual/REPORTE-HUMANO-FORMAT.md) |
| **Contador / parceiro** (via dono) | [`accounting/PEDIDO-CONTADOR-2026-09-03.md`](accounting/PEDIDO-CONTADOR-2026-09-03.md) · [`adr/ADR-CONTADOR-DELIVERY.md`](adr/ADR-CONTADOR-DELIVERY.md) · [`adr/ADR-INCR-DFE-EMISSAO-PARCEIRO.md`](adr/ADR-INCR-DFE-EMISSAO-PARCEIRO.md) |

## Fonte de verdade por assunto (uma linha cada)

| Assunto | Doc vigente | Sucessão / observação |
|---|---|---|
| **Plano único** — destino, estado, fila, horizonte | vault [`plano/`](plano/README.md) — **o único plano do projeto** | estado vivo no frontmatter das notas, índice gerado por `node scripts/plano-vault.mjs index` (`check` = gate); a régua e os números vêm do índice gerado, nunca deste arquivo. Não existe outro plano, roadmap, backlog ou "próximos passos": os antigos foram removidos em 2026-12-02 (lista e como recuperá-los em [`plano/REMOVIDOS-2026-12-02.md`](plano/REMOVIDOS-2026-12-02.md)) |
| Dependências e próximo nó | `plano/_INDEX.md` (destravados + `depende_de` de cada nota) + `plano/destino/18-caminho.md` (ondas) | — |
| Ordem de execução | `plano/FILA-ORDEM.md` + `plano/_INDEX.md` + nota do nó | — |
| Decisões do dono (citáveis) | `accounting/CEDULA-DECISAO-*.md` (7) | a de **14/09 forks-ratificações prevalece** onde diverge da de 14/09 gates-humanos |
| Decisões de arquitetura | `adr/` (43 ADRs + pareceres/ratificações, [`adr/INDEX.md`](adr/INDEX.md)) | ADR emendado ganha bloco `EMENDA <data>` no corpo, nunca arquivo novo; primeiro ADR `Rejected` = `ADR-DOMAIN-MOTOR-rejected.md` (2026-09-21) |
| Gates humanos | `accounting/RUNBOOK-{B4,X2,H1,H2,H2-WIZARD,H3,M2}.md` | **todos em branco** (0 desfecho marcado em 14/09); formato em `operating-manual/RUNBOOK-FORMAT.md` |
| Horizonte de plataforma (fábrica de verticais) | [`plano/destino/IV-1-fases-da-plataforma.md`](plano/destino/IV-1-fases-da-plataforma.md) | horizonte e definição de pronto; não é fila |
| Sequência executável dos 3 degraus | [`plano/destino/IV-2-degraus-0-a-2.md`](plano/destino/IV-2-degraus-0-a-2.md) | vale como definição de pronto |
| Lacunas × instrumentos (medido) | `operating-manual/GAP-MAP.md` | coluna Status derivada de comando — não edite à mão |
| Disciplina operacional | `operating-manual/{PORTABLE-GUIDE,REASONING-TRAITS,MODEL-TUNING,PLAYBOOK}.md` | detalhe das regras do `CLAUDE.md`; `ORACLE-DEFICIT.md` explica por que a bancada foi desligada (09/08) |
| Scaffolding por camada | `claude-skills/GENERATION_CONTRACTS.md` (+ `ATOM_REGISTRY`, `SKILL_MATRIX`) | contrato de qualidade em `.claude/skills/_ARCHITECTURE-CONTRACT.md` |
| CRM | [`plano/destino/06-catalogo-completo-de-modulos-16-dominios.md`](plano/destino/06-catalogo-completo-de-modulos-16-dominios.md) (destino) + [`plano/destino/IV-3-crm-remediacao-e-gap-salesforce.md`](plano/destino/IV-3-crm-remediacao-e-gap-salesforce.md) (remediação e gap Salesforce) + `crm/BE-INCR-CRM-MODULE-COMPOSITION-brief.md` | councils de 20/07 = histórico de decisão |
| Deploy / operação | `runbooks/DEPLOYMENT.md`, `runbooks/accounting-sync-reconciliation.md` | M2 (1º deploy) segue gate humano em branco |
| Dívida técnica registrada | `tech-debt/avoidable-any-remediation.md`, `tech-debt/rag-vector-store-reanalysis.md` | a 2ª é ponto de re-análise de IA/RAG, **não** autorização |
| Aprendizados / wiki | `learnings/accounting-buildout.md` → `wiki/index.md` (ingest log em `wiki/log.md`) | memória de agente fora do repo é outra coisa (`~/.claude/projects/.../memory`) |

## Pasta a pasta

| Pasta | Conteúdo | Vigente? |
|---|---|---|
| `accounting/` | ~120 arquivos na raiz: evidência dos nós (cédulas, BRIEFs BE/FE, planos de execução citados por nós), runbooks, smoke-gates, dossiês P1/P2, validações antigas — **nada aqui é plano concorrente**: o plano é `plano/` | índice em [`accounting/README.md`](accounting/README.md) |
| `accounting/fontes-oficiais/` | corpus de 23 normas (Manual ECD/ECF, IN 1.700 + anexos, LC 116, CNAB 240, NFS-e) — `MANIFEST.md` com sha256 | ✅ em `main` desde #311 (D3b) |
| `accounting/fixtures/incr6-validation/` | fixtures da validação funcional do INCR-6 (import/export) | histórico, ainda usado por testes |
| `accounting/pr-bodies/` | corpos de PR do lote paralelo de 07/2026 (PR 1–7) | histórico |
| `adr/` | 43 ADRs + 5 pareceres do `luminaris-accounting-architect` + 2 ratificações D0 (51 arquivos) | `INDEX.md` |
| `architecture/` | `lint-layer-gate.md` (gate de camadas no CI — **parcial**, não é prova) | vigente |
| `claude-skills/` | contratos de geração, registro de átomos, matriz de skills, relatório de auditoria de skills, `SKILLS_GUIDE.html` | vigente (auditoria via `skill-audit`) |
| `crm/` | councils de 07/2026, kit de validação D6, `specs/` (Parte B P0 fatias 1–6 + Fases 0–2); o roadmap do CRM vive em `plano/destino/IV-3-…` | specs = histórico executado |
| `learnings/` | ledger de aprendizados do buildout contábil (skill `learning-log`) | vigente (append-only) |
| `operating-manual/` | gates OPS, guia portável, traços, tuning por modelo, GAP-MAP, formatos de runbook/reporte, contrato de retorno (aposentado, registro), bancada RS (spec **não montada**) | vigente |
| `runbooks/` | deploy + reconcile job | vigente |
| `system-test/` | rodadas 2–3 de teste de sistema do pipeline de agentes (07/2026) | histórico |
| `tech-debt/` | `any` evitáveis; RAG/Qdrant | vigente |
| `wiki/` | índice de conceitos + log de ingest | vigente |
| `plano/` | **o plano único** (nós, gates, decisões, trilhos, rejeitadas, diferidos, destino e horizonte) | vigente — é a única fonte de plano |
| raiz | `RESUME-PROMPTS.md`, `VALIDATION_STATUS.md`, `RELATORIO-CONSOLIDADO.html` (**históricos**, 06–07/2026, banner no topo; não são plano) | — |

## Convenções que os docs seguem

- **Datas no nome** (`*-2026-09-14.md`) = snapshot; o mais novo vale, o anterior recebe banner.
- **BRIEF** = saída de `sessao-planejamento`: checklist numerado + contratos esboçados + forks `PENDENTE`.
  Ratificação vira `RATIFICADO (x)` **no cabeçalho do próprio BRIEF** e na cédula do dia.
- **Cédula** = registro citável (ORCH-006) de decisão do dono por questionário. Duas cédulas no mesmo dia
  → a tabela de reconciliação diz qual prevalece.
- **Runbook** = evidência colada, desfecho em 3 estados, assinatura humana. Agente prepara em branco.
- **Fold** = editar o frontmatter da nota do nó em `plano/` → `node scripts/plano-vault.mjs index` → `check` (exit 0), após
  cada merge. **Não se cria plano, roadmap, backlog nem `PROXIMOS-PASSOS-*`/`GRAFO-*` fora de `plano/`:** trabalho novo vira nó em `plano/nos/`.
- **Régua** = 1 nó = 1 ciclo SDD; nó que só cresce não vira nó novo (regra 2 do §M7.1). O valor atual sai de `plano/_INDEX.md`.
