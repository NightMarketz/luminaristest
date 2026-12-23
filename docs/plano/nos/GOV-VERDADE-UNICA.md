---
id: "GOV-VERDADE-UNICA"
tipo: "plataforma"
dominio: "plataforma"
titulo: "Verdade única: cada regra de processo escrita por inteiro, uma vez, no arquivo onde é lida; nota de decisão de processo vira histórico"
estado: "inflight"
estado_detalhe: "18/12: PR #1699 mergeado (c08027c99) e #1700 mergeado (78ccd0adf: achados da revisão e 7 notas marcadas em parte); #1701 mergeado (f179cefb2: rotinas do T3 desligadas; PROMPTS-FINOS marcada em parte); #1702 em PR de texto (prompts de merge não mergeiam PR com camada em cima)"
depende_de: []
autorizacao: "dono, chat com o Maestro Luminaris, 2026-12-18: 'Executa' (sobre: 'enxugar todas essas notas de revogação e ter a verdade única, deixamos essas nota como histórico, mas apenas mencionada em algum lugar propício, não carregada a todo instante'). Base da regra de merge e deploy: 'Vamos dar o ok pro merge e deploy com revisão em dinheiro login e lei'."
ancora_sdd: "fora do SDD consolidado (governança de processo)"
atualizado: "2026-12-18"
perfil_previsto: "sonnet-medio"
perfil_evidencia: "só texto: regras vivas e metadado de notas de decisão; nenhum script, teste ou workflow"
write_set: ["CLAUDE.md", "REVIEW.md", ".claude/prompts/**", ".claude/skills/_OPERATING-GATES.md", ".claude/skills/_PARALLELIZATION-CONTRACT.md", ".claude/skills/sessao-*/SKILL.md", ".claude/skills/consulta-odoo/SKILL.md", ".claude/skills/luminaris-gate-copilot/SKILL.md", ".claude/agents/*.md", "scripts/deploy/README.md", "docs/operating-manual/**", "docs/plano/decisoes/**", "docs/plano/nos/GOV-VERDADE-UNICA.md", ".github/pull_request_template.md"]
registros: []
prs: ["#1699", "#1700", "#1701", "#1702"]
---
# GOV-VERDADE-UNICA — verdade única das regras de processo

**Estado:** `inflight` — 18/12: PR #1699 mergeado (c08027c99) e #1700 mergeado (78ccd0adf: achados da revisão e 7 notas marcadas em parte); #1701 mergeado (f179cefb2: rotinas do T3 desligadas; PROMPTS-FINOS marcada em parte); #1702 em PR de texto (prompts de merge não mergeiam PR com camada em cima)  
**Autorização:** dono, chat com o Maestro Luminaris, 18/12/2026: "Executa".  
**Depende de:** nada.  
**Âncora no SDD consolidado:** fora do SDD consolidado.

## Contexto

Regra de processo estava espalhada em notas `D-…` com revogações empilhadas. Quem queria saber o que vale de processo abria
documento revogado. Regra nova no `CLAUDE.md`: regra de processo muda no lugar; nota de decisão só para produto e lei.

## Fases

- **A — regra de hoje no lugar.** Merge com ok permanente do Maestro (revisor independente em dinheiro, login, acesso ou
  lei), deploy pelo Engenheiro DevOps, aprovação por número só para #1146, #1581, #1582 e #1440.
- **B — tirar a história.** Citações de nota `D-…` saem dos arquivos de regra viva; a regra é escrita por inteiro onde é lida.
- **C — marcar as mortas.** Nota de processo revogada ganha `estado_detalhe` e uma linha no topo apontando o arquivo vigente.
  Nada é movido, renomeado nem apagado.
- **D — frase do raiz.** Nota de processo é histórico; nota de produto e lei segue valendo.
- **E — tema em todos os mergeadores.** Verde com dinheiro, login, acesso ou lei só entra com PASS na ponta, em todo texto de merge e de revisão.
- **F — sobras (PR seguinte ao #1699).** Seis achados da revisão em texto (#1700) e 8 das 11 notas em dúvida marcadas em parte (7 no #1700, PROMPTS-FINOS no #1701); 3 ficam sem marca por ainda valerem. No #1701, os textos vivos deixam de dizer que as rotinas do T3 rodam por agendamento (todas desligadas, conferido em 18/12/2026). No #1702, os prompts de merge do verde e do lote deixam de ensinar a mergear PR com outro PR aberto em cima: relatam ao Maestro.

## Fora de escopo

- Notas de produto e lei, scripts, testes, workflows, `.claude/settings.json`, `skill-audit`, briefs antigos e T3.
