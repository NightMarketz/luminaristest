---
id: "D-2026-12-01-CAIXA-DE-EXPANSAO"
tipo: "decisao"
dominio: "processo"
titulo: "Achado de expansão (fora da meta) não se perde: vai à caixa de expansão, uma visão derivada da própria caixa de lacunas"
estado: "decided"
autorizacao: "dono, chat, 2026-12-01, em resposta a 'o achado fora da meta continua indo à caixa ou passa a ficar só no relatório?': \"Cria-se uma caixa para achados de expansão fora da caixa em outra caixa\". Em resposta a 'Executo a caixa de expansão aqui, em um PR próprio?': \"Executa a expansão em outra sessão\". As duas frases limitam o escopo a esta mudança."
atualizado: "2026-12-01"
---
# D-2026-12-01-CAIXA-DE-EXPANSAO

**Estado:** `decided`. Implementação: `scripts/lacunas.mjs` v9. Emenda o §7 (admissão) e o §8b (teto de geração) da
[D-2026-11-25-MATRIZ-DE-LACUNAS](D-2026-11-25-MATRIZ-DE-LACUNAS.md) e a emenda de 25/11 (admissão) da
[D-2026-11-11-LACUNA-VAI-AO-MAESTRO](D-2026-11-11-LACUNA-VAI-AO-MAESTRO.md). O histórico delas não foi reescrito: cada uma
ganhou uma nota de emenda que aponta para cá.

## O problema

O §8b mandava `add --pai` recusar a filha fora da meta ("descreva no relatório, sem `add`"). Era o único ponto em que o
achado se perdia: o relatório de uma sessão não é lido de novo, e a regra de 11/11 ("lacuna achada não fica para trás")
valia para tudo, menos para esta filha. Além disso, `pulso` e `paradas` somavam a meta e o backlog numa conta só (em 01/12:
323 abertas, 308 paradas, 176 delas backlog), e o sinal de parada deixou de dizer o que está esquecido.

## Decisão

1. **A caixa de expansão é uma visão derivada na leitura**, como a prioridade: `ehExpansao(l)` = lacuna com matriz, de
   G1–G4 (`contaNaCaixa`), que `despachavel()` rejeita (fora da meta, não é `fork` nem `gate`, não admitida). Não há campo
   digitado, pasta nova nem arquivo movido. Motivo: cada worktree e a cópia em `~/.claude/tools/lacunas/` rodam a própria
   versão do script sobre a mesma pasta de registros; uma pasta nova não seria vista por versão antiga.
2. **`add --pai` deixa de recusar.** A filha fora da meta é registrada e cai na expansão; a saída do `add` diz
   "foi para a caixa de expansão". A filha G5 também é registrada (segue fora da contagem, como G5 sem pai). A `geração`
   continua contada pelo pai.
3. **`list --expansao`** lista a caixa de expansão (não finais, ordenados por P). **`list --backlog`** e o formato de
   `list --json` não mudam: o maestro e skills fora do repositório leem os dois. `backlog()` é a parte `aberta` da expansão e
   devolve o mesmo resultado da v8.
4. **`triar` não manda expansão ao dono.** A regra "geração > 2 vai a `com-dono`" (§8b) passa a valer só para lacuna
   despachável; com as filhas entrando, ela encheria a fila do dono.
5. **`paradas` não conta expansão `aberta`** (ela está parada por regra, não por esquecimento). Expansão em `em-sessao`,
   `em-pr` ou `com-dono` continua contando: aí alguém a pegou.
6. **`pulso` separa as duas caixas.** No retorno, `conta` segue sendo a soma das duas; entram `contaPrincipal` (contagem por
   estado sem a expansão) e `expansao` (expansão não final). `meta` e `backlog` mantêm o sentido; `paradas` muda de
   sentido (item 5: deixa de contar a expansão `aberta`). A linha impressa passa a começar por `caixa principal:`, cujas
   contagens por estado vêm de `contaPrincipal`, e termina com `caixa de expansão (à parte): expansão <n>`. As palavras
   `DRENO` e `backlog <n>` seguem na linha.

## O que não muda

- A meta do dreno (P0 + P1 + P2 fiscal), a revisão semanal do dono e a promoção com `classificar --admitir --motivo`.
- O maestro continua a não despachar expansão; ela só entra no BRIEF de sessão da meta que já vai tocar o mesmo arquivo e o
  mesmo comportamento (§7).
- G5 segue fora da contagem e da expansão (vai de carona no PR que tocar o arquivo).

## Fora do escopo desta decisão

Cópia global (`~/.claude/tools/lacunas/lacunas.mjs`), `~/.claude/CLAUDE.md` e as skills de `~/.claude/skills/`
(`painel-da-linha`, `pre-voo-despacho`, `fila-do-dono`) são do dono e vão listadas no corpo do PR que implementa esta
decisão. O `instalar` não foi rodado.
