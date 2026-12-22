# ADR-RATEIO-CALCULADO — o sistema calcula o rateio do mês, e só ele, e o resultado é sempre rascunho

- **Data:** 2026-12-22
- **Status:** **Accepted 2026-12-22**. Ratificação: fork **F-GE-1 → (a)** do
  [`PRE-ADR-GERENCIAL`](PRE-ADR-GERENCIAL.md) §6. Dono, chat, questionário de 22/12/2026, fala literal: *"Calcula e deixa
  rascunho (Recomendado)"* ("O sistema faz a conta do mês, primeiro por botão e depois também por agenda, e uma pessoa
  aprova. Nada entra sozinho na contabilidade. Abre exceção só para rateio."). Cédula:
  [`D-2026-12-22-GERENCIAL-FORKS`](../plano/decisoes/D-2026-12-22-GERENCIAL-FORKS.md). **Não é `executa`.**
- **Classe:** DECISÃO ARQUITETURAL (exceção a um limite de outro ADR).
- **Nó:** [`RATEIO-DIMENSOES`](../plano/nos/RATEIO-DIMENSOES.md).
- **Emenda:** [`ADR-PROVISAO-AGENDADA`](ADR-PROVISAO-AGENDADA.md), limite **L2**, só no trecho "nem rateio".
- **Relaciona:** [`R-motor-regras`](../plano/rejeitadas/R-motor-regras.md) (**continua valendo**);
  [`ADR-INCR-APPROVAL-maker-checker.md`](ADR-INCR-APPROVAL-maker-checker.md);
  [`ADR-INCR-DIM-dimensions.md`](ADR-INCR-DIM-dimensions.md).

## TLDR (2 linhas)

O sistema pode fazer **uma** conta que gera rascunho: percentual da tabela de rateio vigente × saldo do mês no centro de
origem. A conta está escrita em código, a tabela é dado aprovado por pessoa, e o resultado é **rascunho** que uma pessoa
revisa e aprova; nada entra sozinho no razão.

## 1. O que muda e o que não muda

O L2 do `ADR-PROVISAO-AGENDADA` diz: "O sistema não calcula valor: nem percentual sobre saldo, nem rateio". Este ADR
abre **uma** exceção: o rateio do mês. Para a provisão agendada o L2 segue inteiro: a cópia do modelo continua literal.

| Limite do `ADR-PROVISAO-AGENDADA` | No rateio do mês |
|---|---|
| L1, sem condição | **vale** |
| L2, o sistema não decide conta nem valor | **exceção só no valor**, pela conta fixa do §2. A conta contábil e os centros vêm da regra, que uma pessoa gravou |
| L3, nada é postado sem pessoa | **vale, sem exceção** |
| L5, versão e origem gravadas | **vale**: a execução guarda regra, versão, mês e base |
| L6, uma por competência | **vale**: uma execução viva por regra e mês |
| L7, fora do motor e do caminho quente | **vale**: `postEntry` não muda |
| L8, reversão passa por pessoa | **vale**: desfazer é estorno feito por pessoa |

## 2. A conta, por inteiro

Para uma regra de rateio e um mês:

1. **Base** = débito − crédito das contas da regra, nas pernas com o centro de origem, em lançamentos `Posted` ou
   `Reconciled` com data no mês, fora o lançamento de encerramento.
2. **Parte de cada destino** = piso de `base × pontos-base ÷ 10 000`. Os centavos que sobram vão um a um para os
   maiores restos; empate segue a ordem das linhas.
3. **Rascunho:** uma perna a crédito na origem, pelo valor da base, e uma perna a débito por destino, na **mesma conta**.

Não existe outra conta. Mudar esta conta é mudar código, com teste e revisão.

## 3. Limites (cada um vira teste no BRIEF)

- **R1 — Só rateio, só esta conta.** Nenhum outro valor de rascunho é calculado pelo sistema por força deste ADR.
- **R2 — Tabela aprovada.** O percentual vem de uma versão da regra gravada por pessoa, com vigência. Versão usada não
  é editada. O sistema não deduz percentual de receita, de quantidade nem de outra tabela.
- **R3 — Sem condição e sem fórmula.** A regra não tem campo de condição, expressão, gatilho por evento nem fórmula.
  Tem contas, origem, destinos, percentuais e vigência.
- **R4 — Só rascunho.** A execução cria o rascunho e para. Nunca envia para aprovação, nunca aprova, nunca posta. Não
  existe opção de postar sozinho, nem por tenant, nem por regra.
- **R5 — Uma pessoa aprova.** O rascunho segue o caminho de aprovação que já existe, com a regra de segregação de hoje.
- **R6 — A conta contábil não muda.** Origem e destinos ficam na mesma conta. O rateio não move valor entre contas.
- **R7 — Uma execução viva por regra e mês.** Repetir devolve a que existe. Refazer exige estorno ou descarte por pessoa.
- **R8 — Botão antes da agenda.** A primeira entrega é o botão, apertado por pessoa. A agenda mensal vem depois e chama
  a mesma função; ela não ganha poder que o botão não tem.
- **R9 — Nada é ajustado sozinho.** Base que muda depois do rateio gera aviso (F-GE-2 (a)); o sistema não cria
  complemento, não estorna e não refaz.

## 4. O que continua proibido

Condição, fórmula configurável, gatilho por evento, percentual calculado pelo sistema, rateio que posta sozinho,
aprovação automática, rateio dentro do `postEntry`, cálculo de valor em provisão agendada e qualquer outra "regra" que
o usuário configure para gerar lançamento. Pedido assim não cabe aqui: é reabrir a `R-motor-regras`, com ADR novo e
decisão do dono.

## 5. Por que não é o motor rejeitado

A rejeição fala de template que **decide se há lançamento** (condição), **gera lançamento postado** e não diz quem
valida nem como versiona. Aqui não há condição; a saída é rascunho; quem valida é a pessoa que aprova e a validação
normal da aprovação; e a versão usada fica gravada na execução. É o mesmo raciocínio do `ADR-PROVISAO-AGENDADA` §3,
com uma diferença declarada: lá a cópia é literal, aqui há uma multiplicação fixa.

## 6. Riscos e o caso adversarial tentado

- **Precedente.** O risco é "se o rateio pode, por que não 1/12 da folha?". A defesa é o R1 e a §4: cada exceção nova
  pede ADR e decisão do dono. O snapshot do DTO da regra reprova campo de condição ou fórmula.
- **Caso adversarial:** "a agenda cria rascunho sem ninguém pedir; isso já não é o sistema decidindo?" A agenda decide
  só **quando** rodar, por data, como no L1. Conta, centros e percentual vêm da regra gravada por pessoa, e o rascunho
  não entra em saldo, balancete nem ECD.
- **Verificado no código (`origin/main` @ `338685969`):** a aprovação não olha a origem do rascunho, só o estado
  (`server/src/features/accounting/services/EntryApprovalService.ts:131,176,225,340`); o estorno copia as dimensões de
  cada perna (`services/PostingService.ts:757-765`).
- **Não verificado:** não existe hoje rota para descartar rascunho (`server/src/routes/entryApprovals.ts:20-25` lista
  só criar, editar, enviar, aprovar e rejeitar). O BRIEF do rateio do mês desenha o descarte.
