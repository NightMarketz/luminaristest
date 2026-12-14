# Kit de harness portátil — como transportar esta estrutura para qualquer projeto

> Extraído do harness do Luminaris em 2026-12-09. Fonte: `.claude/agents/*`, `.claude/prompts/*`,
> `.claude/skills/_OPERATING-GATES.md`, `docs/operating-manual/{PORTABLE-GUIDE,DOR-TEMPLATE,CERCA-DE-EXECUCAO-brief}.md`,
> `scripts/{lacunas,classe-risco,dor-gate,heavy-slot,worktree-deps,plano-vault,paralelo}.mjs` e os dois `CLAUDE.md`.
> Este kit **não substitui** o `PORTABLE-GUIDE.md` (que cobre só os gates de envio, OPS-001..007): ele cobre a estrutura inteira.
> Graus: **[V]** verificado no arquivo-fonte · **[I]** inferido do texto das fontes, sem rodar · **[P]** proposta deste kit (não existe no Luminaris).

> **Versão instalável:** `harness-skills/` (ver `harness-skills/README.md`) empacota este kit em 13 skills com uma orquestradora (`/harness-orquestradora`) que descobre o projeto, entrevista o dono, grava `harness.config.json` e instala as camadas e os gates por nível. Os docs abaixo são a fonte; o pacote é a execução.

## 1. A tese em três linhas

1. A confiança do modelo e a correção dele são variáveis independentes; **verificação externa** é o que as trava juntas.
2. Cada regra do harness é ou **máquina** (script/CI que falha com exit code) ou **texto sempre-ativo com ponteiro**. Regra que só vive na conversa não existe.
3. O harness gerencia a variância do **modelo** (perda de contexto, auto-aprovação, "resolvi" sem prova, desvio de arquitetura), do jeito que uma software house gerencia a variância de **pessoas**.

## 2. Mapa do kit

| Arquivo | Para que serve |
|---|---|
| `00-LEIA-ME.md` | este índice, níveis de adoção, ordem de instalação, variáveis a preencher |
| `01-principios-e-camadas.md` | 14 princípios invariantes + 16 camadas (L0–L15), uma ficha por camada |
| `02-papeis-sessoes-e-fluxo.md` | agentes, modos de sessão, máquinas de estado, tabela de merge, turnos e passagem |
| `03-gates-e-enforcement.md` | catálogo de gates (máquina × auto-reportado), mapa regra → enforcement, testes de gate |
| `04-templates.md` | blocos copiáveis: `CLAUDE.md`, 4 agentes, BRIEF/DoR, decisão, lacuna, passagem de turno, relatório do revisor, PR |
| `05-scripts-e-contratos.md` | contrato de CLI e exit code de cada script, o que copiar como está e o que reescrever |
| `06-adaptacao-e-armadilhas.md` | variáveis de parametrização, adaptação por tipo de projeto, anti-padrões medidos, métricas, como podar |

## 3. Níveis de adoção (instale na ordem; cada nível tem critério binário de "instalado")

| Nível | Camadas | Esforço | Critério de instalado (binário) |
|---|---|---|---|
| **N0 — Cerca mínima** | L1, L7 (só CI), L13 parcial | ~1 dia | (a) `CLAUDE.md` com gates de envio e ≤ 120 linhas; (b) CI roda build + testes e bloqueia merge; (c) `settings.json` nega edição do próprio `settings.json` e dos gates; (d) push direto na branch principal pede confirmação |
| **N1 — Disciplina de entrega** | + L2, L3, L4, L5, L6, L8, L10 (só `add`) | ~1 semana | (a) feature nova sem DoR de 3+ critérios é barrada por script; (b) revisor roda em contexto limpo e devolve PASS/FAIL/BLOCKED com exit codes; (c) toda lacuna fora do escopo entra na fila com `arquivo:linha` + evidência; (d) cada sessão tem um modo e uma autorização citável |
| **N2 — Orquestração** | + L9, L11, L14, L12 | ~2–3 semanas | (a) `classe-risco` classifica todo PR; (b) verde mergeia sem humano, vermelho segue a tabela; (c) maestro e revisor rodam por agenda e escrevem passagem de turno; (d) modelo por papel e teto de sessões/tokens declarados |
| **N3 — Operação autônoma** | + L0 completo, L10 completo, L13 completo, L15 | contínuo | (a) fila com posse, teto de 3 despachos e `pulso`; (b) gates humanos com runbook e fila do dono; (c) mapa regra → enforcement com gaps declarados; (d) todo gate novo tem teste negativo e critério de remoção |

Regra de ouro para subir de nível: **só suba quando o nível anterior tiver falhado em produção de um jeito que o próximo nível pega**. Aparato novo sem falha medida é custo (ver L15 e `06`).

## 4. Ordem de instalação (10 passos, cada um com prova)

| # | Passo | Prova de que funcionou |
|---|---|---|
| 1 | Escolha o **plano único** (onde vive o trabalho: pasta de notas, tracker ou ambos) e declare "não crie plano paralelo" | `ls` mostra um só diretório de plano; `CLAUDE.md` aponta para ele |
| 2 | Escreva o `CLAUDE.md` raiz (template em `04`), ≤ 120 linhas, com índice e ponteiros | `wc -l CLAUDE.md` ≤ 120; cada regra pesada tem link para o detalhe |
| 3 | Cole o bloco de gates de envio (OPS-001..004) em `docs/operating-manual/OPERATING-GATES.md` | uma sessão nova cita os 5 gates na entrega |
| 4 | Defina permissões: `defaultMode: plan`, `ask` para push na principal e migração, `deny` para editar `settings.json` e os gates | tentar editar `settings.json` pelo agente falha |
| 5 | Crie os 4 agentes (`planejador`, `implementador`, `revisor-independente`, `classificador`) com modelo e tools mínimas | `ls .claude/agents` e o frontmatter tem `model:` e `tools:` |
| 6 | Crie as 5 skills de sessão e o roteador de "qual sessão" | pedido ambíguo cai em `FORA-DA-TAXONOMIA`, não em sessão errada |
| 7 | Instale `dor-gate` no CI | PR com BRIEF de 2 critérios falha; com 3 passa |
| 8 | Instale a fila de lacunas (`lacunas.mjs` ou equivalente) | `add` sem `arquivo:linha` é recusado |
| 9 | Instale `classe-risco` com a **sua** lista de caminhos vermelhos | PR que toca schema/auth/CI sai `vermelho` |
| 10 | Agende maestro e revisor; crie a pasta de turno | no dia seguinte existem `turno/maestro-*.md` e `turno/revisao-*.md` |

## 5. Variáveis a preencher (uma vez por projeto)

Lista completa e valores do Luminaris em `06-adaptacao-e-armadilhas.md` §1. As oito que travam a instalação:

`{{ORACLE}}` (quem valida o que o código não prova: lei, contador, cliente, SRE) ·
`{{RED_PATHS}}` (caminhos que forçam revisão e lote) ·
`{{LAYERS}}` (a sua cadeia de camadas, ex. Route→Controller→Service→Repository) ·
`{{BASE_BRANCH}}` · `{{TEST_SCOPED_CMD}}` · `{{TYPECHECK_CMD}}` · `{{HEAVY_SLOTS}}` · `{{OWNER}}` (quem assina fork e gate).
