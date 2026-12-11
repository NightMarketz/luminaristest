---
id: "D-2026-12-02-LINHA-MONTAGEM-DO-PLANO"
tipo: "decisao"
dominio: "processo"
titulo: "Quatro pontos do plano de resolução viram texto: saída 'não reproduziu', trailers de commit, campos da ficha e critério de subida Sonnet→Opus"
estado: "decided"
autorizacao: "dono, chat, 2026-12-02: \"Vamos focar aqui em disparar uma sessão pra terminar de preparar o ambiente e outra para as correções\" e \"Sim, dispara\" (abre a sessão de montagem); ratificação dos textos: questionário da sessão de montagem, opção \"Ratifico a, b e d\" para (a) saídas da instrumentação, (b) trailers, (d) critério de subida, e \"Sim, edite\" para (c) a skill do usuário painel-da-linha; plano v3 não lido, opção \"Siga com o v2\"."
atualizado: "2026-12-02"
---
# D-2026-12-02-LINHA-MONTAGEM-DO-PLANO

**Estado:** `decided`. Base: "Plano de resolução — Luminaris, 01/12/2026 (v2, referências de 2026)", itens 3.2, 3.4 e 3.5.
**O v3 do plano não foi lido** (não está em arquivo nem transcrito alcançável); onde ele divergir do v2 nesses quatro
pontos, vale o v3 e esta nota precisa de emenda. Registro, não gate: nada aqui barra commit, PR ou merge (regra ⛔ do
`CLAUDE.md`).

## O que mudou, e onde

| Ponto | Texto | Onde mora |
|---|---|---|
| (a) saída "não reproduziu" e "provou só em parte" | seção "Saídas quando o teste não falha (lacuna `inferido`)" + três remissões na Definição de pronto, no passo 3 e no roteamento | `.claude/skills/sessao-instrumentacao/SKILL.md`; `.claude/skills/sessao-correcao/SKILL.md` (linha do roteamento) |
| (a') mesmo teste vermelho antes e verde depois | passo 4 da Sequência | `sessao-correcao` |
| (b) trailers `Lacuna:` e `Regressao-de:` | "Trailers de commit" | `sessao-correcao`; a `sessao-instrumentacao` remete a ela |
| (c) campos da ficha | `modelo`, `metodo`, `teste_vermelho_verde`, `commits_pr`, `sessao_id`, `regressao_de`, `subiu_para_opus`, `motivo_subida` | skill do usuário `~/.claude/skills/painel-da-linha` (fora do repositório) |
| (d) critério de falha objetiva | "Modelo e subida" | `sessao-correcao` |

## Lacunas deixadas de propósito (a frase ratificada não as cobre)

- Se o teste que passou na saída 2 vai ao PR: não decidido; o texto só diz que a lacuna é descartada com a saída do teste.
- O que acontece se o Opus também falhar: não decidido; o texto só diz que a subida é uma vez.
- Quem redespacha em Opus: o `implementador.md` declara `model: sonnet` e é do #1468 (aberto); o trecho pronto está no
  relatório da sessão e na fila do dono. O prompt da Linha ainda não existe em arquivo.
- A saída 3 cria uma lacuna filha (`add --pai`): ela herda `geracao + 1`; filha de geração 2 vira geração 3 e o `triar`
  a manda ao dono (`GERACAO_MAX = 2`). Efeito colateral aceito; o texto ratificado não foi alterado.
- `Regressao-de` depende de a sessão conferir a ligação por `git log -S`/`git blame`; sem a ligação, omite-se.
