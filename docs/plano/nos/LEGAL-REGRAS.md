---
id: "LEGAL-REGRAS"
tipo: "plataforma"
dominio: "plataforma"
titulo: "Regra legal com variantes de código por vigência (BE-INCR-LEGAL-REGRAS): a lei muda num lugar só, com data e prova de qual versão rodou; continuação do LEGAL-PARAMS"
estado: "planned"
estado_detalhe: "13/12: dono decidiu o F-ML-0 = (b), variantes por vigência ([[D-2026-12-13-F-ML-0-VARIANTES-POR-VIGENCIA]]); BRIEF reescrito (VG-1..16 em PR-0..PR-4); forks F-VIG-1..6 ratificados pelo dono em 13/12 (todos como recomendado); sem executa. F-ML-1..14 superados (Anexo A do BRIEF). Histórico: 14/11 BRIEF do motor de leis (ML-1..27); 15/11 revisão independente abriu o F-ML-0"
depende_de: ["[[LEGAL-PARAMS]]", "[[D-2026-11-14-MOTOR-DE-LEIS]]", "[[D-2026-12-13-F-ML-0-VARIANTES-POR-VIGENCIA]]"]
autorizacao: "dono, chat, 2026-12-13: \"(b) Versões por vigência\" (resposta ao F-ML-0) — reescrever BRIEF e nó; antes, dono, chat, 2026-11-14: \"Acho que podemos abstrair e criar um motor de leis para o projeto todo, não?\" + \"Sim, reescreve\" — nó e BRIEF; nenhuma das duas é executa; forks F-VIG-1..6 ratificados pelo dono em 13/12 (questionário da sessão que coordena)"
ancora_sdd: "—"
atualizado: "2026-12-13"
write_set: ["server/src/features/legalParameters/models/datedRule.ts", "server/src/features/legalParameters/models/__tests__/datedRule.test.ts", "docs/adr/ADR-PAIS-NA-BORDA.md", "server/src/features/accounting/models/simplesCalc.ts", "server/src/features/accounting/models/marcoLegal.ts", "server/src/features/accounting/services/SimplesApuracaoService.ts", "server/src/features/accounting/models/__tests__/rbt12WindowEquivalence.test.ts", "server/src/features/accounting/models/__tests__/fixtures/rbt12-window-golden.json", "server/src/features/dp/models/folha/salario.ts", "server/src/features/dp/models/folha/encargos.ts", "server/src/features/dp/models/folha/afastamento.ts", "server/src/features/dp/models/regrasFolha.ts", "server/src/features/dp/models/folha/__tests__/**", "server/src/features/accounting/services/TaxAssessmentRecalcService.ts"]
registros: []
prs: []
---
# LEGAL-REGRAS — regra legal com variantes de código por vigência

**Estado:** `planned` — 13/12: o dono decidiu o **F-ML-0 = (b)** ([[D-2026-12-13-F-ML-0-VARIANTES-POR-VIGENCIA]]). BRIEF
reescrito: itens VG-1..16 em PR-0..PR-4; forks **F-VIG-1..6 ratificados (13/12/2026)**, todos como recomendado; sem `executa`. Os forks do motor
(F-ML-1..14) estão superados e registrados no Anexo A do BRIEF.  
**Autorização:** dono, chat, 13/12/2026 — *"(b) Versões por vigência"*: reescrever BRIEF e nó. Antes, 14/11 (nó e BRIEF do
motor). **Não** é `executa`.  
**Depende de:** [[LEGAL-PARAMS]] ✅ (`LegalParameter`, `MARCO_LEGAL`, fotografia); [[D-2026-11-14-MOTOR-DE-LEIS]] (direção,
emendada em 13/12). Antes do PR-1: o PR #1578 (Simples, Res. CGSN 196).  
**Desbloqueia:** a regra de forma do F3 do [[PES-4]] (licença e salário-paternidade, Lei 15.371) nascendo com data e
prova; o fechamento da lacuna `L-20261114-214052-b25f` (janela do RBT12) no PR-1.

## O que é

Um ajudante do centro (`defineDatedRule` / `pickByDate`, em `features/legalParameters/models/datedRule.ts`; "porVigencia"
no plano) escolhe, pela data de efeito, qual função TypeScript tipada de uma regra legal roda, e devolve a proveniência:
regra, variante, `fonte`, data da troca e as linhas de `LegalParameter` consultadas. A data da troca vem de `MARCO_LEGAL`
(F-VIG-1, recomendado), nunca de literal em código. As variantes brasileiras moram na borda (ou no legado BR, até a fatia
dele). Primeiro consumidor: a janela do RBT12 (LC 123 × LC 214).

**Fronteiras (não se reabrem aqui):** não gera lançamento ([[R-motor-regras]]); não orquestra, sem DAG nem fila
([[R-motor-dominio]]); não interpreta regra publicada como dado; leiautes e serializers continuam código.

**Gatilho para reabrir o motor (opção a):** quem publique regra sem PR (tela ou papel) **e** um conferente que não seja o
autor. As duas coisas (BRIEF §0.1).

## Docs

- [`BE-INCR-LEGAL-REGRAS-brief.md`](../../accounting/BE-INCR-LEGAL-REGRAS-brief.md) — 13/12: reescrito para variantes por
  vigência; contratos, DoR, forks F-VIG-1..6 ratificados em 13/12, Anexo A com o registro do motor (14–15/11)
- Decisões: [[D-2026-12-13-F-ML-0-VARIANTES-POR-VIGENCIA]] (13/12); [[D-2026-11-14-MOTOR-DE-LEIS]] (14/11, emendada)
- Revisão: `docs/adr/revisoes/REVIEW-pais-na-borda-e-motor-de-leis-2026-11-15.md` (alternativa A1)
- Origem: `pesquisas-legais/dp-cobertura-100/COBERTURA-DP.md` e [[D-2026-11-14-DP-ESCOPO-LACUNAS-2]]

## Próximo

Falta só o `executa` do dono (forks F-VIG-1..6 ratificados em 13/12). PR-0 não depende de nada; PR-1 espera o
#1578; PR-2 independe do PR-1.

**Publicação (24/11):** a versão de 14–15/11 foi escrita na worktree `claude/personal-dept-coverage-c7fea7` e publicada em
24/11 sem mudar o conteúdo. Lacuna de origem: `L-20261124-032018-f96d`.
