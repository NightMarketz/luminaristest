---
name: harness-papeis-sessoes
description: Instala os papéis de agente e as sessões de trabalho do harness — 4 agentes (planejador, implementador, revisor-independente, classificador) com modelo e ferramentas por papel, e as skills de sessão (planejamento, feature, instrumentação, correção, integração) com roteamento e autorização citável. Use ao estruturar quem faz o quê, ao dar limites a agentes, ou ao separar planejar/implementar/revisar. Triggers "papéis de agente", "agente revisor", "sessões de trabalho", "quem implementa e quem revisa", "separar planejamento de execução".
---

# harness-papeis-sessoes (camadas L6–L7)

Princípio: **quem escreve não revisa; quem planeja não executa; cada sessão tem 1 objetivo, 1 saída e um limite de escrita**. `<H>` = pasta `_harness`.

## Entradas do config
`capacidade.modelos`, `capacidade.max_subagentes`, `fluxo.{nivel, revisao}`, `risco.criticidade`, `variaveis` (MODELO_PLANEJAMENTO/MEDIO/FORTE/BARATO, MAX_RODADAS, OWNER, LISTA_DE_PARE…).

## Passos
1. **Agentes** (N1+): para cada template de `<H>/templates/agents/` (`planejador`, `implementador`, `revisor-independente`, `classificador`), `renderizar` → `.claude/agents/<papel>.md`.
   | Papel | Modelo (do config) | Ferramentas | Por quê |
   |---|---|---|---|
   | `planejador` | `MODELO_PLANEJAMENTO` | todas, menos execução de código de app | plano errado custa todas as fases |
   | `implementador` | `MODELO_MEDIO` | todas | volume; gate pega o resto |
   | `revisor-independente` | `MODELO_FORTE` | **só `Read, Grep, Glob, Bash`** | revisor que edita deixa de ser independente |
   | `classificador` | `MODELO_BARATO` | `Read, Grep, Glob` | rótulo, não decisão |
   O frontmatter de cada um **tem `model:`** (auditoria A04). Revisor sem `tools:` → o auditor falha.
2. **Skills de sessão** (N1+): crie 5 em `.claude/skills/` a partir do esqueleto T7 (`<H>/templates/skill-sessao-correcao.md.tpl`, que é a de correção; as outras seguem o mesmo molde):
   | Sessão | Entra quando | Escreve | Não escreve | Saída |
   |---|---|---|---|---|
   | `sessao-planejamento` | item sem BRIEF | `docs/plano/**` | código | BRIEF com DoR (`harness-dor-brief`) |
   | `sessao-feature` | BRIEF ratificado + autorização `executa` | código + testes | fora do write-set | PR (não mergeia) |
   | `sessao-instrumentacao` | lacuna sem teste que falha | **só teste** | código de app | teste-guarda **vermelho** |
   | `sessao-correcao` | teste-guarda vermelho existe | só o mínimo p/ passar | fora da localização | PR com teste verde |
   | `sessao-integracao` | branch já revisada | resolução de conflito por regra | melhoria | branch alvo atualizada |
   Cada uma carrega: **roteamento** ("quando NÃO é esta sessão"), **formulário** (campo com placeholder = pausa imediata), **definição de pronto única**, **regras de escopo invioláveis**, **sequência obrigatória**.
3. **Autorização citável**: sessão que implementa exige uma **linha do dono** (no chat ou no nó do plano) dizendo o escopo ("executa o BRIEF X"). `executa` cobre o BRIEF inteiro; fora dele, pare. Registre a regra no `CLAUDE.md`.
4. **Sessão aberta por sessão não abre outra**: a sessão filha **propõe** (cartão/lista); quem inicia é o dono ou o maestro (N3). Continue a sessão que tem o contexto em vez de abrir outra.
5. **Roteamento**: gere a tabela "situação → sessão" (de `kit/02-papeis-sessoes-e-fluxo.md §2`) e coloque no `CLAUDE.md` em 1 linha por sessão.
6. **Cerca de ferramentas**: confira `settings.json` — `deny` em `.claude/agents/**`; o `revisor-independente` sem acesso ao transcript do implementador (ele recebe BRIEF + SHA, não conversa).

## Saída
`.claude/agents/{planejador,implementador,revisor-independente,classificador}.md`, `.claude/skills/sessao-*/SKILL.md`, linha de roteamento no `CLAUDE.md`.

## Verificação (binária)
- [ ] `auditar-harness` A04 → 4 × OK (cada agente com `model:`; revisor com `tools:`).
- [ ] O revisor **não** lista `Edit`/`Write` em `tools:` (`grep -E '^tools:.*(Edit|Write)' .claude/agents/revisor-independente.md` → vazio).
- [ ] `grep -c '{{'` nos arquivos gerados → 0.
- [ ] Cada skill de sessão tem `description` com triggers e a seção "Roteamento — quando NÃO é esta sessão".
- [ ] O modelo do revisor ≠ o do implementador, **ou** a divergência está em `decisoes.escolhas_tomadas` (único modelo disponível).

## Lacunas
Sessão que o projeto não precisa (ex.: sem banco → sem `integracao` complexa) fica com stub e lacuna `classe=feature`; papel sem modelo disponível; regra de autorização sem enforcement mecânico (só texto) → `MAPA-REGRA-ENFORCEMENT.md` com `enforcement: nenhum`.
