---
id: "D-2026-12-11-FILA-E-FICHA-DE-PR"
tipo: "decisao"
dominio: "processo"
titulo: "Ficha em todo PR, um executor de merge, conflito resolvido por sessão e teto de PRs abertos"
estado: "decided"
estado_detalhe: "Revogada em parte: §1 item 4 (conflito resolvido sempre à revisão), §3 e §4 (quem aprova e merge); regra vigente em CLAUDE.md (seção PR, merge e deploy) e, para o robô e o conflito, em docs/operating-manual/CLAUDE-RAIZ-DETALHE.md (seção PR e merge)"
autorizacao: "dono, chat de 2026-12-11: 'Sim, prepare o PR', em resposta à proposta 'Luminaris: novas regras de PR' com cinco correções; o ok final é a aprovação do PR pelo número"
atualizado: "2026-12-11"
---
# D-2026-12-11-FILA-E-FICHA-DE-PR

> Revogada em parte: §1 item 4 (conflito resolvido sempre à revisão), §3 e §4 (quem aprova e merge); regra vigente em CLAUDE.md (seção PR, merge e deploy) e, para o robô e o conflito, em docs/operating-manual/CLAUDE-RAIZ-DETALHE.md (seção PR e merge)

**Estado:** `decided` no que a proposta do dono e as cinco correções dizem. **(escolha do agente)** marca o que elas não
diziam; o dono confirma ou corrige ao aprovar o PR. Vale a partir do merge deste arquivo, com a transição do §7.

## 1. Conflito não bloqueia

1. PR com conflito sai da fila com a etiqueta `conflito`. Os outros seguem.
2. A rotina "Correção de PR" lê as fichas dos dois lados, mantém as duas intenções e roda os testes do que tocou.
3. Arquivo gerado nunca se junta à mão: pegue o da `main` e recrie pelo comando dele.
4. Resolvido por sessão, o PR troca `conflito` por `conflito-resolvido` e **sempre passa pelo revisor, mesmo verde**.
5. O robô não deixa PR preso: limpo e com commit novo, mas ainda com `conflito`, ele mesmo troca a etiqueta e pede o revisor.
6. O dono só é chamado se as duas tarefas pedem coisas opostas, ou depois de 2 tentativas sem sucesso.
7. Arquivo com 3 conflitos em 30 dias vira tarefa para dividir o arquivo. Quem conta é a "Correção de PR", pelos
   relatórios dela **(escolha do agente)**: o robô não tem memória entre execuções.

## 2. Ficha, organização e limites

**Ficha.** Toda tarefa a escreve **antes do código**, no corpo de um PR em draft aberto com commit vazio. Havendo BRIEF, ela
sai dele. Mudou o plano, atualiza a ficha. A tarefa só está concluída quando o PR foi mergeado. Campos, na seção `## Ficha`
do [modelo de PR](../../../.github/pull_request_template.md):

| Campo | O que dizer |
|---|---|
| Branch | Nome da branch |
| Destino | `main`, ou `integration/<nome>` com o motivo |
| Sobreposição | PRs abertos que tocam os mesmos arquivos, ou "nenhuma" |
| Dependências | `espera #<n>`, ou "nenhuma" |
| Tamanho | Arquivos e linhas previstos; acima do limite, por que não dividir |
| Aprovação | `verde`, `revisor` ou `dono` (o que `classe-risco.mjs` disser prevalece) |
| Depois de pronto | O que muda para quem usa e o que fazer após o merge |
| Se der errado | Como reverter |

**Organização.**
- Um PR é uma entrega: sai da `main` e volta para a `main`. PR em cima de PR é proibido.
- `integration/<nome>` só quando uma peça sozinha quebraria a `main`: no máximo 1 aberta, até 5 dias, atualizada todo dia.
- Até 15 arquivos e 800 linhas, sem contar gerados. Passou: divide ou explica na ficha.
- Fechar e reabrir PR para rodar o CI não pede ok.

## 3. Merge: um executor

- `scripts/merge-listener.mjs` mergeia para a `main` (pela merge queue do GitHub, que já existe) e para `integration/*`
  (sem fila lá: o robô confere os checks obrigatórios e mergeia um por base por execução).
- Condições: fora de draft, ficha completa, dependências mergeadas (fechada sem merge continua segurando), CI verde, sem conflito, fora da área do dono (§4) e,
  quando a classe ou `conflito-resolvido` exigem, status `revisao` verde **no commit de cabeça**.
- Teto: 5 por execução, **20 por dia** (era 10).
- Ordem **(escolha do agente)**: primeiro o PR que outro espera, depois o de número mais antigo. "Mudança de regra
  primeiro" não precisa de código: esses PRs são da área do dono.
- A maestro só despacha; a exceção é o `lote: sim` cujo número o dono confirma no chat dela.
- A "Merge do verde" deixa de mergear. Ela continua ligada só para criar as perguntas do lote e o relatório, que o robô
  não faz **(escolha do agente)**. A "Merge do lote do dono" **continua**, só para `lote: sim`.

## 4. Quem aprova

| Classe | O que é | Merge |
|---|---|---|
| Verde | Nada das linhas abaixo | Robô |
| Só com PASS | Código vermelho; ADR; contratos de API; `factory.ts`; `DynamicTableService.ts`; `scripts/lacunas*` | Robô, com PASS no commit de cabeça |
| Área do dono (`lote: sim`) | Migração; login e permissões; cobrança, pagamento e emissão fiscal; travas (`CLAUDE.md`, `.claude/**`, `.github/**`, `classe-risco`, o próprio robô, hooks, lint); `docs/plano/` em `decisoes`, `gates`, `trilhos` e `rejeitadas` | Dono cita o número; "Merge do lote do dono" executa |

PASS não tira um PR da área do dono. Também espera o dono: apagar branch não mergeada, volume ou dado.
A régua executável é `scripts/classe-risco.mjs`; em divergência com esta tabela, vale a régua.

**Muda a régua:** até aqui a área do dono só pesava em PR que já fosse vermelho, e um PR só com `jwt.ts`, a tela de login ou
`RegisterPaymentService.ts` saía verde. Agora qualquer arquivo dela torna o PR vermelho, `lote: sim`. Efeito medido nos 246
commits da `main` desde 11/11: 2 passariam de verde para o dono. Exceção: documento baixado em `pesquisas-legais/`.
Responde o fork `L-20261211-125925-32d9` e emenda o "verde fora da lista" da `D-2026-11-10-METODO-FABLE-5-2`.

## 5. Revisão

- Entra PR fora de draft, com CI verde e `revisor: obrigatório`, ou com `conflito-resolvido`. Rotina de hora em hora.
- O veredito vira o status `revisao` no commit revisado. Commit novo perde o status.
- Atualização pura com a `main` mantém o veredito: o revisor confere que o diff do PR não mudou e republica o status.
- Máximo de **2 rodadas**. Depois, dividir ou fechar. O `REVIEW.md` não muda.

## 6. Limites da fila

- Até **10 PRs abertos**, contando draft. P0 e `vazamento` **não contam** e sempre entram.
- Draft com 7 dias sem commit é fechado pelo robô, e a branch fica. Draft que outro PR espera não fecha. PR que espera dono ou revisor **não fecha por idade**:
  o robô só olha draft, e a etiqueta `espera-dono` protege o draft que aguarda resposta.
- Os dois limites só valem **depois da limpeza da fila** (§7). O fechamento nasce desligado, atrás da variável
  `MERGE_LISTENER_FECHAR_PARADO`.
- O teto de 10 é cobrado pelos textos. O tamanho 15/800 e o OK do dono (comentário de `web3br1` com a ponta atual; push novo invalida) passam a ser cobrados pelo robô (decisão do dono de 2026-12-12, opção a).

## 7. Implantação

**Interruptor.** O robô é o executor quando existe o segredo `MERGE_LISTENER_TOKEN` **e** `MERGE_LISTENER_ON=true`, com
`MERGE_LISTENER_DRY_RUN=false`. Faltando um dos três, continuam valendo a tabela do passo 2 da maestro e a "Merge do verde". Nunca há dois executores.

1. Dono pausa a maestro no T3 e aprova este PR pelo número.
2. Os PRs abertos ganham a ficha.
3. Ensaio de 2 dias sem o token: o robô só registra o que faria.
4. Dono cria `MERGE_LISTENER_TOKEN` pela página do GitHub, só deste repositório, com Contents e Pull requests em
   leitura e escrita e Commit statuses em leitura. O valor não vai a chat nem a arquivo. **`MERGE_LISTENER_DRY_RUN` já
   está `false`: criar o token liga o robô de verdade.**
5. As rotinas antigas param de mergear sozinhas, pelo interruptor. Dono põe revisão e correção de hora em hora no T3 e
   pausa a rotina "Integrador": a skill dela vive na máquina, fora deste repositório, e também mergeia em `integration/*`.
6. Limpeza da fila. Depois dela, `MERGE_LISTENER_FECHAR_PARADO=true`.
7. A maestro volta com menos de 10 PRs abertos.
8. Em PR posterior: eventos do plano em arquivos próprios (`docs/plano/eventos/<nó>/<pr>.md`).

**Desfazer:** `gh variable set MERGE_LISTENER_ON --body false`; as rotinas antigas voltam a mergear pelo interruptor. Depois,
reverter o PR.

## 8. O que esta decisão revoga

| Decisão | O que cai | O que entra |
|---|---|---|
| [D-2026-11-10-METODO-FABLE-5-2](D-2026-11-10-METODO-FABLE-5-2.md) e a lista dura de 02/12 | ADR, contratos, `factory.ts`, `DynamicTableService.ts` e `scripts/lacunas*` no lote do dono; a lista dura não muda a classe de PR verde | Só com PASS; a área do dono é vermelha por si (§4) |
| [D-2026-11-06-REVISAO-CONVERGENCIA](D-2026-11-06-REVISAO-CONVERGENCIA.md) | Até 3 rodadas de revisão | Até 2 (§5) |
| [D-2026-12-03-REVISAO-E-MERGE-PROXIMO-PASSO](D-2026-12-03-REVISAO-E-MERGE-PROXIMO-PASSO.md) | Conflito sem regra sempre para; FAIL na resolução encerra; janelas fixas de 02:00 e 12:00 | Sessão resolve e o revisor confere, até 2 tentativas (§1); de hora em hora (§5) |
| [D-2026-11-25-BRANCH-LONGA-E-TURNOS](D-2026-11-25-BRANCH-LONGA-E-TURNOS.md) e [D-2026-11-10-BRANCH-DE-INTEGRACAO](D-2026-11-10-BRANCH-DE-INTEGRACAO-E-GAP-MAP-POR-FEATURE.md) | Trabalho com 2+ PRs vive em `integration/<slug>`, com pilha livre dentro | Integração é exceção; pilha proibida (§2) |
| [D-2026-12-02-LINHA-CUSTO-TRAVA-LOTE](D-2026-12-02-LINHA-CUSTO-TRAVA-LOTE.md) | §3-B "Merge do verde"; teto de 10 por dia do robô | Robô único, 20 por dia (§3) |
| [D-2026-12-09-FILA-DE-PR-DOCS](D-2026-12-09-FILA-DE-PR-DOCS.md) | Regra 3 (pilha com base declarada); fechar só com o dono, no caso do draft parado | §2 e §6 |

O resto de cada uma continua valendo. Branch `integration/*` aberta antes deste merge termina pela regra antiga.

## 9. Riscos aceitos

- O status `revisao` é gravado com a conta do dono. Qualquer sessão com essa conta consegue gravá-lo, então ele prova
  que houve um veredito, não quem o deu. A área do dono não depende dele.
- Não foi verificado se o token novo lê os checks do PR. Se não ler, o robô recusa tudo em vez de mergear.
