---
id: "D-2026-12-01-LINHA-E-INTEGRADOR"
tipo: "decisao"
dominio: "processo"
titulo: "Linha de defeitos e Integrador agendados no T3: quem despacha o quê, regra única de CI e revisão, preparo de worktree"
estado: "decided"
autorizacao: "dono, chat com o Configurador T3, 2026-12-01: \"Quero na realidade que vc crie ambientes de producao. Garantindo que o t3 tenha como manter um ambiente em produção, por exemplo até zerar as lacunas de defeito\"; \"Outra rotina que vai juntando as pr nas branchs das features isoladas.\"; à pergunta sobre Full access e teto de sessões, \"Sim, 2 sessões\"; e \"Um PR no repositório que registre quem despacha o quê, a regra única de CI e revisão, e o t3.json corrigido. Ligar a Linha e o Integrador, com a meta P0 e P1.\""
atualizado: "2026-12-01"
---
# D-2026-12-01-LINHA-E-INTEGRADOR

**Estado:** `decided` nas frases do dono citadas acima. Os pontos marcados **(leitura do agente)** são a forma que o agente
deu à diretriz; o dono os confirma ou corrige ao aprovar este PR no lote.

**Emenda:** o passo 2 e o passo 3b de `.claude/prompts/maestro.md`, a frase "Fora da maestro, nenhuma sessão mergeia" do
`CLAUDE.md` (para PR com base `integration/*`) e o §2.1 de
[D-2026-11-25-BRANCH-LONGA-E-TURNOS](D-2026-11-25-BRANCH-LONGA-E-TURNOS.md) ("não existe segundo despachante na mesma fila").

**Regra ⛔ da bancada:** não cria gate, revisor nem rodada. As duas rotinas despacham e juntam pelas regras que já existem;
o revisor continua o mesmo, à noite.

**Origem:** teste de uma rodada em 01/12 (threads "Linha de defeitos (teste)", "Integrador (teste)", "Correção #1380/#1445
(teste)" e "Integrador: teste da skill" no T3). Achados: lacuna `em-pr` sem PR de código (17fd, 4747), sessão aberta sobre
arquivo em `deny` (92ab), `gh stack` ausente, worktree sem `.env`, check cancelado lido como falha, correção do pai sem
caminho até os PRs de cima da pilha (#1380 → #1384), pendências do dono espalhadas por thread.

## 1. Quem despacha o quê

| Rotina (T3, agendada) | Quando | Dono do trabalho | Prompt |
|---|---|---|---|
| Maestro diário | 08:00 | nós com `executa`, lacunas da meta **que não são** defeito P0/P1, merge do verde na `main`, lote | `.claude/prompts/maestro.md` |
| Linha de defeitos | a cada 2 h | lacunas de classe `defeito` P0 e P1, e PR de defeito com FAIL da noite ou check vermelho (modo correção) | `.claude/prompts/linha-defeitos.md` |
| Integrador | a cada 2 h | PR com base `integration/*` (subir correção pela pilha e juntar), merge diário da `main` nas integrações | `.claude/prompts/integrador.md` |
| Revisor noturno | 02:00 | sem mudança | `.claude/prompts/revisor-noturno.md` |

1. Um trabalho tem um despachante só. O Maestro não abre sessão para defeito P0/P1 nem mergeia em `integration/*`.
2. **Teto (dono: "2 sessões"):** a Linha abre no máximo 2 sessões ao mesmo tempo, dentro das 2 vagas de
   `scripts/heavy-slot.cjs`.
3. **Meta da Linha (dono: "com a meta P0 e P1"):** zerar as lacunas não finais de classe `defeito`, P0 e P1. Atingida, a
   rotina se pausa e avisa. Fork, gate e `com-dono` ficam com o dono e não contam como trabalho da Linha.
4. O Integrador mergeia só em `integration/*` (a sessão que coordena o tema, D-2026-11-10). Nunca na `main`; não abre
   PR `integration/<slug>` → `main`, que segue com o Maestro e a classe de risco.

## 2. Regra única de CI e revisão (leitura do agente)

Vale para juntar um PR (na `main` ou numa `integration/*`) **e** para subir uma correção pela pilha:

1. Fora de draft, sem conflito, **todos** os checks verdes.
2. `revisor: obrigatório` → PASS da noite para o SHA de cabeça (o bloco mais novo que cita esse SHA). Push que só traz a
   `main` não é SHA novo (8c de D-2026-11-25-MATRIZ-DE-LACUNAS).
3. **Check cancelado** não é verde nem falha. Sem execução posterior, a rotina re-roda uma vez (`gh run rerun <id>`);
   cancelou ou falhou de novo → fila do dono.
4. Subir correção pela pilha muda o SHA dos PRs de cima e derruba os PASS deles: eles voltam à noite só no diff novo.
5. **Pilha registrada no `gh stack`:** segue o `gh stack` (D-2026-11-10). **Não registrada (pilhas antigas):** a correção
   sobe por merge da branch de baixo, sem rebase nem force push; o registro no `gh stack` é pergunta ao dono.
6. Conflito sem regra de resolução já decidida → não resolve: proposta na fila do dono (`sessao-integracao` só transporta).

## 3. Antes de despachar e depois de rodar (leitura do agente)

As rotinas usam três skills do dono, em `~/.claude/skills/` (fora do repositório):
- `pre-voo-despacho`: permissão (`deny`), `em-pr` real, colisão, vaga, ferramentas e worktree pronta, antes de cada sessão;
- `estado-do-pr`: a ficha medida do PR (classe, CI em verde/falha/pendente/cancelado, veredito vigente, pilha, atraso);
- `fila-do-dono`: tudo que depende do dono num arquivo por dia, `<git-common-dir>/turno/dono-AAAA-MM-DD.md`.

## 4. Preparo da worktree no T3

`t3.json` na raiz: ao criar worktree, copia `server/.env` e `my-app/.env.local` do checkout principal
(`T3CODE_PROJECT_ROOT`), se faltarem, e roda `node scripts/worktree-deps.mjs` (D-2026-11-04-RECURSOS-LOCAIS; nunca
`npm ci`). Ações de um clique: typecheck, `check:arch`, testes alterados, backend e frontend.

## 5. Custos conhecidos

- Mais gasto de cota: 12 execuções por dia de cada rotina nova, quase todas curtas quando não há trabalho.
- PC ligado e T3 aberto: as rotinas só rodam com o app em pé.
- Integração mais viva, mais rodadas de revisão: cada correção que sobe pela pilha reabre a noite para os PRs de cima.

## 6. Ficha por execução (dono: "Ligar com a ficha"; formato é leitura do agente)

Cada execução de rotina termina gravando **uma linha** em `<git-common-dir>/turno/metricas-AAAA-MM.jsonl`, com a skill
`painel-da-linha` (fora do repositório): atividade, início, fim, resultado (`trabalhou`, `nada-a-fazer`, `bloqueada`,
`erro`, `meta-atingida`), pulados com o check que reprovou, itens abertos na fila do dono e números próprios da atividade
(P0/P1 restantes na Linha; subidos, juntados, conflitos e re-runs no Integrador). O painel semanal junta as fichas com
resultados medidos fora delas (PRs mergeados no GitHub, blocos de revisão, caixa de lacunas).

**Mede, não barra:** a ficha não é gate nem condição de merge (regra ⛔ da bancada). Gasto de tokens fica fora.
Maestro e Revisor ganham a ficha depois deste PR, por emenda nos prompts deles.
