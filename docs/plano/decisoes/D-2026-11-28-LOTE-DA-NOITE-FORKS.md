---
id: "D-2026-11-28-LOTE-DA-NOITE-FORKS"
tipo: "decisao"
dominio: "contabil"
titulo: "Forks do lote da noite de 28/11: estorno manual de subrazão é recusado (6449) e o consumidor da DRE INVALID recusa (5235)"
estado: "decided"
autorizacao: "dono, chat, 2026-11-28, por questionário (AskUserQuestion) depois da passagem revisao-2026-11-28. 6449: 'A: recusar'. 5235: 'Recusar é o destino' e, sobre os outros consumidores, 'Sim, vale para todos'; sobre as exportações da DRE e do BP, 'Sim, recusam'. Não é 'executa'."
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

**Alcance da 5235 (dono, chat, 28/11: "Sim, vale para todos").** A recusa vale para **todo consumidor** de demonstrativo
com `reportStatus` INVALID: o J150 e o J100 da ECD (o J100 lê `balanceSheet()`, que também tem `reportStatus`), o LALUR
(`LalurService.ts:946-947`, base do e-Lalur), a DEFIS/Simples (`SimplesDeclaracaoService.ts:108`), a DFC e o LAIR
(`resultadoAntesIrpjCsllPorConta`). O #1444 fecha só o J150. Os outros consumidores precisam de caso vermelho próprio e de
correção, com a mesma frase: recusar quando INVALID.

As lacunas filhas da 5235 que esta resposta decide são:
- L-20261127-074908-17fd (LALUR e DEFIS): a pergunta "recusar (A) ou seguir com o reportStatus (B)" fica decidida como **A**.
- L-20261127-074909-4747 (LAIR).
- L-20261127-192711-9ee3 (J100).
- L-20261127-074910-cc8d (DFC): **só a metade da DFC** fica decidida como A.

As três primeiras já são o destino do BRIEF BE-INCR-DRE-MAPEAMENTO (#1435, itens 18–21). **Esta cédula não responde o
F-DRM-4 desse BRIEF.** Nas duas opções a apuração do IRPJ/CSLL recusa. O que o fork decide é o mecanismo (lançar
`DreIncompletaError` × devolver `contasSemRegra`) e se a simulação de regime (`TaxSimulationService.ts:267`) recusa (a) ou
segue com aviso (b). A pergunta ao dono não citou a simulação.

**Exportações (dono, chat, 28/11: "Sim, recusam").** `EXPORT_INCOME_STATEMENT` (`DataExchangeExportService.ts:284`, a
outra metade da cc8d) e `EXPORT_BALANCE_SHEET` (`:268-279`, L-20261128-000550-e5db) também recusam quando o
demonstrativo vem INVALID. Assim a cc8d fica decidida por inteiro.

**O que fica aberto da 6449 (já está na caixa, não muda a decisão):** o estorno do estorno (`sourceType 'reversal'`) ainda
passa pela rota manual. Um lançamento postado à mão com `sourceType 'ar.x'` fica impossível de estornar, porque
`PostEntrySchema` aceita `sourceType` livre do cliente HTTP. Os outros subrazões (`sale.*`, estoque, depreciação) não têm a
mesma porta.

**Como aplicar:** os dois PRs entram no lote vermelho do dono pela classe de risco normal. Nenhuma execução nova está
autorizada só por esta cédula.
