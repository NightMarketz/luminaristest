# 02 — Papéis, sessões, máquinas de estado e fluxo

## 1. Matriz papel × capacidade

| Papel | Modelo (Luminaris) | Tools | Escreve código | Mergeia | Abre sessão | Decide fork | Produto |
|---|---|---|---|---|---|---|---|
| Dono (humano) | — | — | não | sim (lote) | sim | **sim** | decisões `D-…`, assinatura de gate |
| Maestro (rotina do dia) | sessão do dono | todas | **não** | **sim** (verde e tabela) | sim (≤4 simultâneas) | não | resumo + passagem |
| `planejador` | forte de planejamento | todas | **não** | não | não | **não** (lista opções) | BRIEF em PR só de docs |
| `implementador` | médio | todas | sim | **não**, nem verde | não | não (pausa) | PR + relatório |
| `revisor-independente` | forte (fiscal/arquitetural) · médio fora | Read, Grep, Glob, Bash | só sabotagem restaurada | não | não | não | bloco de revisão |
| `classificador` | barato | Read, Grep, Glob | não | não | não | não | 1 rótulo por item |
| Rotina "Correção de PR" | médio | todas | sim (correção) | não | sim | não | passagem `correcao-*.md` |

Regras transversais **[V]**: sessão aberta por sessão **não abre outra** (propõe cartão; o dono inicia) · prefira continuar a sessão que tem o contexto (`SendMessage`) · subagente de busca/leitura é sempre o modelo barato · todo brief termina com a regra da lacuna.

## 2. Roteamento: qual sessão?

```
pedido
 ├─ é decisão de lei/produto/arquitetura/irreversível? ──► FORK → dono (opções + recomendada)
 ├─ precisa de assinatura/dado externo? ────────────────► GATE HUMANO → runbook, sem agente
 ├─ item autorizado sem spec? ──────────────────────────► sessao-planejamento
 ├─ BRIEF ratificado + DoR válido? ─────────────────────► sessao-feature
 ├─ lacuna mapeada sem teste que falha? ────────────────► sessao-instrumentacao
 ├─ teste-guarda vermelho existe? ──────────────────────► sessao-correcao
 ├─ branch já revisada para transportar? ───────────────► sessao-integracao
 └─ nada cabe ──────────────────────────────────────────► FORA-DA-TAXONOMIA (pergunta ao dono)
```
Rótulos do `classificador`: `planejamento | feature | instrumentacao | correcao | integracao | gate-humano`. **[V]** (taxonomia em `classificador.md`).

## 3. Máquinas de estado

### 3.1 Lacuna **[V]** (`lacunas.mjs`)
```
aberta ──tomar──► em-sessao ──PR aberto──► em-pr ──PR mergeado tocando o arquivo──► resolvida
   ▲                  │ soltar/posse>12h        │ PR fechado sem merge
   └──────────────────┴─────────────────────────┘ (volta a aberta; a tentativa continua contando)
aberta ──triar (fork | gate | geração>2)──► com-dono ──resposta do dono──► aberta | descartada(motivo)
4º `tomar` na mesma lacuna ──► RECUSADO (exit 4) ──► com-dono
```
- `tomar`: cria trava `<id>.<n>.posse` com `wx` (atômica). Posse viva de outro → exit 3. Sem `--correcao`: `aberta→em-sessao`; com `--correcao`: segue `em-pr` e ganha dono.
- **Paradas** (tempo no estado): aberta 3 d · em-sessao 2 d · com-dono 3 d · em-pr 7 d.
- **Prazos de prioridade:** P0 1 d · P1 7 d · P2 30 d. `descartada` exige o motivo no destino.
- **Classes:** `defeito · debito · spec · feature · fork · gate`.
- **Admissão:** só a meta (P0+P1+P2 fiscal), `fork` e `gate` são despachados. O resto de G1–G4 é caixa de expansão (vai de carona no BRIEF de uma sessão que já toque o mesmo arquivo/comportamento, ou ao dono semanalmente).
- **Derivação de P [V]** (`prioridade()` em `lacunas.mjs`): base por nível — `G1`: P0 se exposição **E1/E2** (perto do dano), senão P1 · `G2`: P1 perto, P2 longe · `G3`: P2 · `G4`: P3 · `G5`: sem prioridade. Ajustes: detecção **silenciosa** com exposição ≠ E4 sobe um nível (só a partir de P2); qualquer **gatilho** (`regressao|norma|vazamento|persistido`) leva a no máximo P1. Meta = P0 + P1 + P2 do domínio crítico. **A tabela vive no script; ninguém digita P.**

### 3.2 PR **[V]** (resumido de `maestro.md` e `revisor-noturno.md`)
```
draft (fase em obra) ──fase fechada + CI verde──► pronto ──classe-risco──┬─ VERDE ─► merge squash (maestro)
                                                                         └─ VERMELHO ─► janela de revisão
janela de revisão ──PASS──► merge (se lote:não) | lote do dono (se lote:sim)
                  ──FAIL──► implementador/correção ──► nova rodada (SHA novo)
                  ──BLOCKED► anota motivo (CI vermelho, conflito, base não resolvida, máquina)
3 rodadas sem PASS ──► "repensar a abordagem" → planejador (causa comum)
```
- **SHA de cabeça é a unidade de revisão.** Push depois do bloco = SHA novo = sem PASS. Só merge da base **sem mudar arquivo do PR** não conta como SHA novo (8c).
- PR que só corrige achado conta como rodada do PR de origem (8a); não recebe rodada própria.
- Revisão no SHA com resolução de conflito à mão (`git show --remerge-diff --name-only` não vazio) → revisão **só da resolução**, conta como a rodada seguinte.

### 3.3 Nó do plano **[V]**
`planned → ready → inflight → done|decided`; laterais: `blocked`, `human-open`. Entra na fila do maestro se: `ready|inflight` + autorização com `executa` do dono + BRIEF ratificado + nenhum fork pendente + ainda há PR do BRIEF por abrir. Um `executa` cobre o BRIEF inteiro.

## 4. Tabela de decisão de merge (genérica; a do Luminaris está em `maestro.md` passo 2)

| Linha do `classe-risco` | Base | Veredito da última janela, no SHA de cabeça | Ação |
|---|---|---|---|
| `vermelho · revisor: não (só texto) · lote: sim` | qualquer | — | lote, sem revisor |
| `… · lote: sim` | principal | PASS/FAIL/sem bloco | lote, com o veredito (FAIL: correção antes) |
| `… · lote: não` | principal | PASS sem `A` aberto | **merge squash** (CI verde, MERGEABLE, fora de draft) |
| `… · lote: não` | principal | FAIL | correção; rodada seguinte é da próxima janela |
| `… · lote: não` | principal | sem bloco | não mergeia; "aguarda próxima janela" |
| `… · lote: não` | principal | 3 rodadas sem PASS | lote marcado "repensar a abordagem" |
| `vermelho · revisor: obrigatório`, PR de fase | `integration/<slug>` | PASS | merge na integração (CI verde) |
| qualquer vermelho, PR de **fecho** | `integration/<slug>`→principal | todo PR de fase com PASS e diff do fecho `lote:não` | merge squash |
| idem | idem | fora disso | lote |
| qualquer vermelho | branch de outro PR (pilha fora de integração) | qualquer | lote |
| linha ilegível ou que não casa | — | — | **lote** (em dúvida, vermelho) |

Invariantes **[V]**: PR cuja branch é base de outro PR aberto **não** usa `--squash --delete-branch` · após merge, `gh pr view --json state` = MERGED antes do próximo · nada de comentário público em PR (contexto vai no corpo e no resumo) · o revisor **não é despachado pelo maestro** (é das janelas), salvo no **recuo** (nenhuma linha `NOITE` hoje/ontem ou `PULADA`).

## 5. Ciclo do maestro (passo a passo, parametrizável)

1. **Estado** — `git fetch`; índice do plano (`index --stdout`); `gh pr list --state open --json …`; `lacunas list --abertas`; lê `turno/revisao-*.md` mais novo e o próprio `turno/maestro-<ontem>.md`. *Meça; não confie em nota que diga "aberto".*
2. **PRs abertos** — por PR: `classe-risco pr <n>` + `gh pr checks <n>` → tabela da §4. Draft numa integração = "Em obra" no resumo (com dias desde o 1º commit).
3. **Fila** — nós elegíveis (§3.3) → `paralelo.mjs plano` (ondas por write-sets disjuntos) → até 4 sessões `implementador`, uma por nó da onda, worktree própria. Brief termina com a regra da lacuna.
3b. **Lacunas** — `sincronizar` → `triar` → `list --paradas` → `list --grupos`; meta primeiro, atrasadas antes; grupo de 2+ → um `planejador`; G5 vai de carona ou é descartada com motivo. `pulso`; se imprimir `DRENO`, propõe cartão "Drenar a caixa" e `pulso --marcar-dreno`.
4. **Resumo** — todo PR fora de draft sai com **um próximo passo e um responsável**; fila do lote com número (`FILA DO LOTE: n/5 · mais velho há d dias`); escreve `turno/maestro-<hoje>.md`.

**Modo só-drena** **[V]**: com >5 itens `aprovar-merge` abertos, ou o mais velho >2 dias, a rotina só corrige PR com FAIL/check vermelho e **não abre sessão para lacuna `aberta`**.

## 6. Ciclo do revisor (janela)

0. **Trava** — outro revisor rodando ou vaga pesada com rótulo `revisor` → `PULADA: <motivo>` e termina.
1. **Estado** — PR fora de draft com `revisor: obrigatório` + checks verdes + sem conflito + base resolvida. Check rodando → fim da fila. Vermelho/conflito → não revisa, anota (é da Correção).
2. **O que já foi revisado** — por SHA (regras da §3.2).
3. **Ordem** — rodadas 3 e 2 antes das 1; depois o mais antigo.
4. **Despacho, um por vez** — agente `revisor-independente` em worktree isolada; PR de fase em fatias + passada integrada; PRs pequenos em lote ≤4. Se o tipo de agente não carrega, filho no modelo do cabeçalho com "siga o arquivo ao pé da letra", registrado no bloco.
5. **Escreve o bloco do PR imediatamente** (a noite pode ser cortada): `## #<n> · <SHA> · rodada <k> · PASS|FAIL|BLOCKED`.
6. **Hora de parar** — janela com teto de tempo (noite até 07:30; meio-dia 3 h 30 após o início); o que não coube fica para a seguinte.
7. **Fim** — 1ª linha: `<NOITE|MEIO-DIA> <data> · revisados <n> · PASS <a> · FAIL <b> · BLOCKED <c> · ficaram <números>`.

## 7. Turnos e cadência (valores do Luminaris; substitua)
> **[V]** maestro (08:00) e revisor (02:00/12:00) — leitura/escrita dos arquivos de turno. **[I]** as demais linhas: existem como `.claude/prompts/*.md`, mas a agenda e o conteúdo exatos não foram lidos.

| Rotina | Quando | Lê | Escreve |
|---|---|---|---|
| Maestro | 08:00 | PRs, lacunas, plano, `revisao-*`, `maestro-ontem` | `maestro-<hoje>.md` |
| Revisor | 02:00 e 12:00 | PRs vermelhos `revisor: obrigatório` | `revisao-<hoje>.md` (o meio-dia **acrescenta**, nunca reescreve a noite) |
| Correção de PR | por agenda | `revisao-*` (achados `A`) | `correcao-<hoje>.md` |
| Merge do verde / do lote | por agenda / dono aprova por número | `classe-risco`, fila do dono | merge + passagem |
| Limpeza de worktrees | por agenda | `worktrees-paradas` | remoção por `git worktree remove` |
| Linha de defeitos | por agenda | caixa de lacunas | sessões `tomar` (≤8/dia por rotina) |

## 8. Pilhas e branch longa **[V]**

- Trabalho com 2+ PRs vive em `integration/<slug>` (PR por fase, **draft** até a fase fechar com CI verde, 1 commit por item com id no título). P0/`vazamento` vai direto à principal.
- Antes de começar: traga a principal para a integração **por merge**.
- Fora de integração, filho sobre pai não mergeado é proibido; a raiz entra primeiro. Squash de pai quebra os filhos (máx. 2 níveis).
- **Gate de fila (OPS-005):** ≥3 itens não-landados com gate aberto ⇒ relate a fila em vez de rotear. Exceção sempre permitida: o que **drena** (rodar gate, resolver conflito, consertar PR aberto, mergear).
