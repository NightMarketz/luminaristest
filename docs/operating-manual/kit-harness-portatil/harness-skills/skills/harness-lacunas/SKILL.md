---
name: harness-lacunas
description: Instala a fila de lacunas do projeto — `lacunas.mjs` com matriz de 6 eixos (domínio, gravidade/impacto, exposição, detecção, certeza, gatilho), prioridade P0–P3 derivada, estados, posse de 12 h, teto de despachos e `pulso`. Use para que achado fora do escopo não morra no relatório, ao definir domínios/prazos de dívida, ou ao instalar o harness em N1+. Triggers "fila de lacunas", "backlog de dívida técnica", "achei um problema fora do escopo", "prioriza os defeitos", "matriz de lacunas", "pulso".
---

# harness-lacunas (camada L9)

Regra: **o que é da tarefa, termine; o que está fora vai na hora para a caixa.** Nada de "deixei preparado" nem "fica para depois" solto num relatório. `<H>` = pasta `_harness`.

## Entradas do config
`fluxo.lacunas.{dominios, dominio_critico, prazos_dias, teto_despachos, teto_sessoes_dia, limite_lote, prazo_posse_h}`, `fluxo.nivel`.

## Passos
1. **Gate** (copiado pelo passo 0 da orquestradora, `instalar-gates`): `scripts/lacunas.mjs`. Ausente? `node <H>/bin/instalar-gates.mjs --alvo . --aplicar`. O arquivo lê `fluxo.lacunas` do `harness.config.json` na raiz do repositório (via `git rev-parse --show-toplevel`); sem config usa os padrões do Luminaris. Domínios do config **substituem** a lista padrão.
2. **Domínios** (4–8, sempre com `engenharia`) e **`dominio_critico`** — o único domínio cujo `P2` entra na meta. Mostre a lista ao dono; domínio sem dono = lacuna.
3. **Estados**: `aberta → em-sessao → em-pr → resolvida`, e as saídas `com-dono` (precisa do dono) e `descartada` (com motivo). Posse de lacuna por `prazo_posse_h` (12 h); depois volta a `aberta`. `teto_despachos` (3): o 4º pedido vira `com-dono`.
4. **Matriz de 6 eixos** — o `add` exige: `--local <arquivo:linha> --classe <defeito|debito|spec|feature|fork|gate> --o-que --evidencia --dominio --gravidade|--impacto <G1..G5> --exposicao <E1..E4> --deteccao <silencioso|ruidoso> --certeza <verificado|inferido|assumido> [--gatilho regressao,norma,vazamento,persistido]`.
   `defeito/debito` usam `--gravidade`; `spec/feature/fork/gate` usam `--impacto`. **Prioridade `P0–P3` é derivada, nunca digitada** (tabela na verificação abaixo). `G5` (nit/estilo) só pede `--dominio` e fica fora da contagem. Meta do dreno = `P0 + P1 + P2 do domínio crítico`.
5. **Comandos reais** (conferidos no script): `add`, `list [--abertas|--paradas|--grupos|--expansao|--prioridade …]`, `show <id>`, `tomar <id> --ferramenta --rotina --sessao [--correcao]`, `soltar <id>`, `set <id> --estado <estado> --destino "…" [--pr <n>]` (é por aqui que se descarta, com o motivo no destino), `classificar <id> --motivo …`, `triar`, `sincronizar [--simular]`, `pulso`, `instalar` (copia o script para uma pasta global da máquina; **opcional** — sem ela o script avisa de versão atrás, ignore). `pulso` imprime `SO-DRENA` quando a fila do lote passa de `limite_lote` ou o mais velho tem > 2 dias (a rotina que despacha só drena).
6. **Resolução**: `sincronizar` lê o GitHub com `gh` e marca `resolvida` a lacuna cujo arquivo foi tocado por PR mergeado. **Limite [V]: só GitHub** — em GitLab/Bitbucket, `sincronizar` não funciona e a mudança de estado é manual via `set` (abra lacuna `gate` se for o caso). Cite o id da lacuna no corpo do PR por convenção do projeto (o script não exige trailer).
7. **Subagente que não registra** devolve uma seção `Lacunas` (com classe e eixos); quem despachou registra. **1ª linha da entrega final** = quantas lacunas foram registradas e onde (0 também conta) + `G5: <m>` ao lado.
8. **Achado fora da meta** entra na **caixa de expansão** (visão derivada): o maestro não a despacha e `paradas` não a conta — é onde a dívida fica sem ruído.

## Saída
`scripts/lacunas.mjs`, regra no `CLAUDE.md`, domínios no config. Os dados **não** entram no versionamento: ficam em `<git-common-dir>/lacunas/<id>.json` (visíveis de toda worktree).

## Verificação (binária)
Num clone limpo (use um diretório temporário, nunca o repositório real):
- [ ] `node scripts/lacunas.mjs add …` com os 9 argumentos obrigatórios (`--local --classe --o-que --evidencia --dominio --gravidade --exposicao --deteccao --certeza`) sai 0 e `list --abertas` mostra a lacuna.
- [ ] O mesmo `add` **sem** `--evidencia` sai ≠ 0 (campo obrigatório).
- [ ] `--dominio inexistente` sai ≠ 0 (domínios vêm do config).
- [ ] Prioridade derivada: `G1`+`E1|E2` → **P0**; `G1`+`E3|E4` → **P1** (testado: `G1·E4·silencioso` saiu **P1**); `G2` perto → P1, longe → P2; `G3` → P2; `G4` → P3; `silencioso` com exposição ≠ E4 sobe um nível; qualquer `--gatilho` leva a P1. P0/P1 e P2 do domínio crítico entram na meta.
- [ ] `node scripts/lacunas.mjs pulso` sai 0 e imprime o resumo.

## Lacunas
Meta-lacunas: domínio sem dono, prazo de P2 impossível para a capacidade, lacuna `com-dono` parada há > 7 dias → registre na própria fila (`classe=fork`, `dominio=operacao`).
