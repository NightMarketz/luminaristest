---
id: "D-2026-12-01-ADOCAO-REVISAO"
tipo: "decisao"
dominio: "processo"
titulo: "Adoção dos 6 pontos de revisão (01/12): REVIEW.md lido pelo revisor-independente, checklist de segurança, template de PR, explicador no lote, SAST, hook pre-push e contador de desfechos; sem revisor nem skill nova; regra ⛔ mantida com exceções nomeadas"
estado: "decided"
autorizacao: "dono, chat, 2026-12-01: \"Quero adotar todos os pontos e uma sugestão se devemos mudar a regra e criar um revisor em skill\". A parte \"regra e skill\" é a recomendação do BRIEF (sem revisor nem skill nova; regra ⛔ mantida com exceções nomeadas); o aceite dela é INFERIDO do envio do BRIEF ao t3code pelo dono, logo depois, não é citação literal"
atualizado: "2026-12-01"
---
# D-2026-12-01-ADOCAO-REVISAO

**Estado:** `decided`. BRIEF: `brief-revisao-6-pontos.md` (Tokens Optimizer, 01/12; fora do repo, em
`OpenBot/Shared/luminaris/`). Trabalho na `integration/revisao-6-pontos`: PR-1 (texto: pontos 1, 2a, 4, 6), PR-2
(código: 2b, 3, 5a), PR-3 (evals: 5b). O PR-0 (limpeza do checkout principal) aguarda o dono e não é desta decisão.

## O que decide

1. **Não criar revisor nem skill nova.** Já existem o agente `revisor-independente` (quem roda em PR vermelho de
   código) e a skill `luminaris-reviewer`. Medida do BRIEF (sessões Luminaris em `~/.claude/projects`, 30 dias, não
   refeita aqui): 227 despachos únicos do agente, 0 invocações da skill.
2. **A regra ⛔ do `CLAUDE.md` fica.** Exceções nomeadas por esta decisão, e só estas:
   - `REVIEW.md` na raiz, lido pelo `revisor-independente` (não é revisor novo nem rodada nova: é texto do mesmo agente);
   - SAST no CI, começando como aviso e virando bloqueante só depois da triagem do primeiro resultado (PR-2);
   - hook pre-push opcional em `scripts/git-hooks/` (lint, zinc-guard e `check:arch` no que foi tocado; PR-2);
   - contador sem LLM dos destinos de achado e das rodadas, em `scripts/session-cost.mjs`, lendo as passagens de
     turno, **sem arquivo-ledger** (PR-2).
3. **Mudança em relação à [D-2026-11-06-REVISAO-CONVERGENCIA](D-2026-11-06-REVISAO-CONVERGENCIA.md) resposta 1.**
   Lá o `REVIEW.md` foi recusado porque o `/code-review` local "reads your CLAUDE.md files and not REVIEW.md". Aqui
   quem lê é o `revisor-independente`, por instrução explícita no passo 1 do agente. As regras de **conteúdo** da
   revisão (o que é achado, origem, classe, melhorias, segurança, contagem) **mudam** do agente para o `REVIEW.md`; o
   agente guarda ordem, independência, máquina, rodadas e formato de saída. Teto de tamanho: agente + `REVIEW.md` ≤
   10.125 bytes (o agente sozinho na `main` em 01/12).
4. **Checklist de segurança** no `REVIEW.md`, obrigatório quando o diff toca backend, rota ou auth: isolamento de
   tenant, autorização, upload, segredos. Achado introduzido pelo PR dá FAIL; pré-existente segue o trilho de sempre.
5. **Template de PR** (`.github/pull_request_template.md`): risco (saída do `classe-risco.mjs`), provas, como reverter.
6. **Lote do maestro:** PR de fase vermelho vai ao lote com explicador curto (fluxo e camadas tocadas); o dono pode
   fechar abordagem errada já na 1ª rodada.

## O que fica de fora

- `CLAUDE.md` não muda no PR-1: o PR-0 pendente reescreve o bloco ⛔ (move a lista de exceções para
  `CLAUDE-RAIZ-DETALHE.md`). Quando entra a linha que aponta para esta decisão (agora, com conflito certo com o PR-0,
  ou depois dele, onde ele deixar a lista) é pergunta ao dono, na caixa como `L-20261201-042544-f93a`.
- `.claude/skills/skill-audit/**` e `.claude/settings.json` são negados a agentes: o que precisar mudar lá volta ao dono.
