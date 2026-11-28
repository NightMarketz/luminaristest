---
id: "D-2026-11-28-LOTE-DA-NOITE-FORKS"
tipo: "decisao"
dominio: "contabil"
titulo: "Forks do lote da noite de 28/11: estorno manual de subrazão é recusado (6449) e o consumidor da DRE INVALID recusa (5235)"
estado: "decided"
autorizacao: "dono, chat, 2026-11-28, por questionário (AskUserQuestion) depois da passagem revisao-2026-11-28. 6449: 'A: recusar'. 5235: 'Recusar é o destino'. Não é 'executa'."
atualizado: "2026-11-28"
---
# D-2026-11-28 — Forks do lote da noite

O dono decidiu no chat, em 28/11/2026, por questionário. As duas lacunas estavam com `bloqueio: decisao:dono`, e a
revisão da noite (`<git-common-dir>/turno/revisao-2026-11-28.md`) marcou que os PRs implementavam uma das opções sem
cédula. A sessão que executar não reabre a escolha.

| Lacuna | PR | Pergunta | Decisão |
| --- | --- | --- | --- |
| L-20261124-132000-6449 | #1402 | O estorno manual (POST reverse) de lançamento de subrazão `ar.*`/`ap.*` deve (A) ser recusado com 4xx e roteado para `cancelReceipt`/`cancelPayment`/`cancelReceivable`, ou (B) continuar permitido e o reconcile tratá-lo como queda entre commits? | **A: recusar.** O lançamento pertence ao serviço do título, que estorna o razão e o subrazão juntos. O #1402 segue como está. |
| L-20261126-205932-5235 | #1444 | Com `reportStatus` INVALID, a ECD recusa gerar o J150 (A) ou segue com aviso (B)? | **Recusar é o destino**, e não uma contenção. O #1444 é a solução final para o J150. |

**Alcance da 5235.** O dono respondeu sobre a ECD/J150. A pergunta gravada na lacuna cobre cinco consumidores do lucro
líquido (J150, LALUR, Simples, DFC e LAIR). Os achados da revisão em LALUR/DEFIS (`LalurService.ts:946-947`,
`SimplesDeclaracaoService.ts:108`) e no J100 (`balanceSheet()` sem `reportStatus`) já pedem a mesma frase ("recusar quando
INVALID"), mas esta cédula **só registra a escolha para o J150**. Estender aos outros quatro precisa de confirmação do dono.

**O que fica aberto da 6449 (já está na caixa, não muda a decisão):** o estorno do estorno (`sourceType 'reversal'`) ainda
passa pela rota manual. Um lançamento postado à mão com `sourceType 'ar.x'` fica impossível de estornar, porque
`PostEntrySchema` aceita `sourceType` livre do cliente HTTP. Os outros subrazões (`sale.*`, estoque, depreciação) não têm a
mesma porta.

**Como aplicar:** os dois PRs entram no lote vermelho do dono pela classe de risco normal. Nenhuma execução nova está
autorizada só por esta cédula.
