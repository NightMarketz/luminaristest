# ADR-PROVISAO-AGENDADA — agendar a cópia de um lançamento-modelo em rascunho não é o motor de regras rejeitado

- **Data:** 2026-12-22
- **Status:** **Accepted 2026-12-22**. A ratificação é a do fork **F-FA-2 → (a)** do
  [`PRE-ADR-FECHAMENTO-ASSISTIDO`](PRE-ADR-FECHAMENTO-ASSISTIDO.md) §5, que é a **Q5 (a)** da
  [`PROPOSTA-COMPLEMENTO-FIN-CTB-FIS-2026-10-20`](../plano/PROPOSTA-COMPLEMENTO-FIN-CTB-FIS-2026-10-20.md) §5. Dono, chat,
  questionário de 22/12/2026: *"Aceitar as recomendações, com reconferência (Recomendado)"*
  (`D-2026-12-22-LIDER-DE-MERCADO`, #1731; cédula
  [`D-2026-12-22-FECHAMENTO-ASSISTIDO-FORKS`](../plano/decisoes/D-2026-12-22-FECHAMENTO-ASSISTIDO-FORKS.md)).
  **Não é `executa`** e não cria fork novo.
- **Classe:** DECISÃO ARQUITETURAL (limite de uma rejeição).
- **Nó:** [`PROVISOES-AGENDADAS`](../plano/nos/PROVISOES-AGENDADAS.md).
- **Relaciona:** [`R-motor-regras`](../plano/rejeitadas/R-motor-regras.md) (a rejeição, que **continua valendo**);
  [`ADR-C01-salon-sales-accounting-bridge.md`](ADR-C01-salon-sales-accounting-bridge.md) (o vencedor da rejeição: ponte
  explícita por origem); [`ADR-INCR-APPROVAL-maker-checker.md`](ADR-INCR-APPROVAL-maker-checker.md) (o caminho do
  rascunho até o razão); [`ADR-DOMAIN-MOTOR-rejected.md`](ADR-DOMAIN-MOTOR-rejected.md) (sem engine, sem fila, sem DAG);
  [`ADR-PAIS-NA-BORDA.md`](ADR-PAIS-NA-BORDA.md).
- **Base lida:** `origin/main` = `32984b0c4`.

## TLDR (2 linhas)

O sistema pode guardar um lançamento-modelo escrito por uma pessoa e, na data marcada, **copiá-lo para um rascunho**.
Ele não escolhe conta, não calcula valor, não testa condição e **não posta**: o rascunho só vira lançamento quando uma
pessoa o revisa e o manda pelo caminho de aprovação que já existe (duas pessoas, quando a segregação está ligada).

## 1. O que foi rejeitado, com as palavras da rejeição

A nota [`R-motor-regras`](../plano/rejeitadas/R-motor-regras.md) rejeita o "Motor de Regras Contábeis
(`conditionsJson`/`templateJson` gera lançamento)". O motivo escrito lá tem três partes:

1. é "um engine dirigido por template **no caminho do ledger**";
2. ninguém responde "quem valida que o template balanceia?";
3. ninguém responde pelo "versionamento".

O vencedor foi a "bridge pós-commit explícita por origem" (ADR-C01). Este ADR não reabre nada disso.

## 2. Decisão

Uma **provisão agendada** tem duas partes:

- um **lançamento-modelo**: data-base, histórico e partidas (conta, débito ou crédito, valor em centavos, dimensões),
  escrito por uma pessoa e validado como qualquer lançamento;
- uma **agenda**: de quanto em quanto tempo, a partir de quando e até quando.

Na competência marcada, um job **copia o modelo para um lançamento em rascunho**. Uma pessoa abre o rascunho, confere,
muda o que precisar e o envia. Quem aprova segue a regra de segregação de hoje (§7, ponto 1). O rascunho não entra em saldo, balancete nem ECD.

## 3. Por que não é o motor rejeitado

| A rejeição fala de | No motor rejeitado | Na provisão agendada |
|---|---|---|
| Quem decide **se** há lançamento | uma condição avaliada em runtime (`conditionsJson`) | a data da agenda. Não há condição |
| Quem decide **conta e valor** | o template, a partir do evento | a pessoa que escreveu o modelo. A cópia é literal |
| O que sai do sistema | lançamento **postado** | **rascunho**, sem efeito no razão |
| Onde roda | dentro do caminho do ledger | fora: o job só cria rascunho. `postEntry` não muda |
| "Quem valida que balanceia?" | sem resposta | o modelo é validado ao gravar (L4) e o rascunho é validado de novo na aprovação, pelo caminho normal |
| "Versionamento?" | sem resposta | cada cópia guarda de qual modelo e de qual versão veio (L5) |

## 4. Limites (cada um é uma invariante que o BRIEF vira teste)

- **L1 — Sem condição.** A agenda só tem periodicidade, início e fim. Não existe campo de condição, expressão, fórmula
  nem gatilho por evento ("quando vender", "se o saldo passar de X").
- **L2 — O sistema não decide conta nem valor.** A cópia repete o modelo, partida por partida. O sistema não calcula
  valor: nem percentual sobre saldo, nem rateio, nem "1/12 da folha". Valor que muda todo mês é a pessoa que digita no
  rascunho. **Emenda de 2026-12-22:** o trecho "nem rateio" ganhou uma exceção, fora deste nó (ver "Emenda", no fim).
- **L3 — Nada é postado sem pessoa.** O job só chama a criação de rascunho. Ele nunca chama `postEntry`, nunca envia
  para aprovação e nunca aprova. Não existe opção "postar automaticamente", nem por tenant, nem por modelo.
- **L4 — O modelo é um lançamento válido.** Gravar o modelo exige partidas que fecham (débito = crédito) e contas
  analíticas ativas do mesmo escopo. Modelo inválido responde 400 na gravação. O rascunho passa de novo pelas
  validações da aprovação, que não mudam. O que acontece com conta desativada depois de gravado o modelo é o ponto 3 da §7.
- **L5 — Versão e origem gravadas.** O rascunho guarda o id do modelo, a versão e a competência. Editar o modelo não
  muda rascunho nem lançamento já criado.
- **L6 — Uma cópia por agenda e competência.** Repetir o job não duplica. A chave segue o padrão da depreciação
  (`${assetId}:${yearMonth}`, `services/DepreciationService.ts:5,33`, verificado). A depreciação é precedente só
  da chave: ela não é agendada (§5).
- **L7 — Fora do motor e fora do caminho quente.** Prisma first-class. Nada em `DynamicTableService`, `RuleContext` ou
  `RulePlugin`. Nenhuma mudança em `PostingService`. O molde do job é um agendador que já existe em `server/src/jobs/`:
  `LegalParamsRecalcScheduler.ts:30` (verificado que existe; o BRIEF lê como ele agenda e trava).
- **L8 — Reversão também passa por pessoa.** A reversão da provisão no mês seguinte é estorno
  ([`T5`](../plano/trilhos/T5.md)) feito por pessoa, ou outro rascunho que passa pela mesma aprovação (§7, ponto 1). O sistema não estorna sozinho.
- **L9 — Centro, não país.** Agenda e lançamento-modelo são conceito universal e ficam no centro
  (`ADR-PAIS-NA-BORDA`). Nenhuma regra de lei entra aqui. Cálculo de férias e 13º é do DP, não deste nó.

## 5. O precedente da depreciação serve só em parte

O PRE-ADR cita o "job de depreciação" como precedente. Ele vale para **uma** coisa: a idempotência por chave. Ele
**não** vale para o agendamento: a depreciação não é job. O `runMonth` só roda quando alguém chama a rota
(`server/src/controllers/fixedAssetController.ts:136` é o único chamador, verificado). O molde de agendamento é o de L7.
Ele também **não** vale para postar: a depreciação posta direto (`services/DepreciationService.ts:5`, verificado) porque
o valor sai de um cálculo que a lei desenha e que está em código, com teste. Isso é a "ponte explícita por origem" que
venceu a rejeição. Na provisão agendada não há cálculo em código. Por isso a saída é rascunho.

## 6. O que continua rejeitado

Condição, fórmula, gatilho por evento, modelo que posta sozinho, aprovação automática e qualquer "regra" que o usuário
configure para gerar lançamento. Pedido assim não cabe neste ADR: é reabrir a `R-motor-regras`, com ADR novo e decisão
do dono.

## 7. O que este ADR deixa para o BRIEF do nó

Não são forks abertos aqui. São cinco pontos que a `sessao-planejamento` do nó precisa responder lendo o código, e que viram
fork lá só se tiverem mais de um caminho razoável:

1. **Quem consta como criador do rascunho, e quantas pessoas ele exige.** São dois casos, pelo código de hoje
   (verificado):
   - **Segregação ligada** (quem opera não é o dono do escopo: `policies/AccountingPolicy.ts:287-289`): quem criou ou
     enviou o lançamento não o aprova (`services/EntryApprovalService.ts:231-238`). Mesmo com o sistema como criador,
     quem **envia** o rascunho não pode aprová-lo. São **duas pessoas**: uma revisa e envia, outra aprova.
   - **Segregação desligada** (operador único, que é o dono do escopo): a mesma pessoa revisa, envia e aprova.

   Nos dois casos vale L3: há pelo menos uma pessoa entre o rascunho e o razão. O BRIEF diz quem consta como criador e
   não muda a regra de segregação.
2. **Período da competência não aberto** (`FUTURE`, `SOFT_CLOSED`, `HARD_CLOSED`): a cópia nasce, espera ou é pulada com
   registro.
3. **Conta do modelo desativada depois de gravado o modelo.** O BRIEF diz se a cópia nasce e a aprovação recusa, ou
   se a cópia é pulada com registro. Em qualquer caminho, **o sistema nunca troca a conta** (L2).
4. **Rascunho esquecido.** O check "provisões lançadas" do checklist do
   [`FECHAMENTO-ASSISTIDO`](../plano/nos/FECHAMENTO-ASSISTIDO.md) deixa de ser `NOT_APPLICABLE` e passa a reprovar
   quando há rascunho de provisão parado no período.
5. **Como o Odoo e o ERPNext tratam lançamento recorrente.** Não lido nesta sessão (skill `consulta-odoo` no BRIEF).

## Consequências

- Provisão e lançamento recorrente (aluguel, contingência, férias e 13º enquanto a folha não lança) deixam de depender
  de planilha e CSV mensal, sem pôr engine no caminho do razão.
- O ganho é menor que o de um motor: a pessoa ainda revisa cada rascunho. Isso é o preço do limite L3, e é proposital.

## Riscos e o caso adversarial tentado

- **Deriva.** O risco é alguém pedir "só um percentual" ou "só postar quando o valor não mudou". Os dois furam L2 e L3.
  A defesa é o teste de cada limite e a frase da §6.
- **Caso adversarial:** "o rascunho criado pelo sistema já não é um lançamento gerado por template?" É gerado, mas não
  entra no razão: rascunho não tem número e não entra em saldo. Rejeitado na aprovação, ele **não some**: volta a rascunho, para ser
  corrigido e reenviado (`services/EntryApprovalService.ts:329-350`, verificado). A rejeição fala de lançamento no
  ledger. Grau: **inferido** do fluxo `createDraft` → `submitForApproval` → `approveEntry`
  (`services/EntryApprovalService.ts:80,166,215`); o BRIEF prova com teste que o saldo não muda antes da aprovação.
- **Não verificado:** se `createDraft` aceita competência em período não aberto; o comportamento do Odoo e do ERPNext.

Os caminhos `services/…` partem de `server/src/features/accounting/`.

## Emenda de 2026-12-22 — exceção ao L2, só para o rateio do mês

Dono, chat, questionário de 22/12/2026 (tarde), fork F-GE-1 → (a) do [`PRE-ADR-GERENCIAL`](PRE-ADR-GERENCIAL.md):
*"Calcula e deixa rascunho (Recomendado)"* ("O sistema faz a conta do mês, primeiro por botão e depois também por
agenda, e uma pessoa aprova. Nada entra sozinho na contabilidade. Abre exceção só para rateio."). Cédula:
[`D-2026-12-22-GERENCIAL-FORKS`](../plano/decisoes/D-2026-12-22-GERENCIAL-FORKS.md).

- **O que abre:** o sistema pode calcular o valor do **rateio do mês** (percentual de uma tabela aprovada × saldo do
  mês) e gravá-lo em rascunho. Os limites estão no [`ADR-RATEIO-CALCULADO`](ADR-RATEIO-CALCULADO.md): a conta é fixa em
  código, a tabela é dado gravado por pessoa, sai só rascunho e uma pessoa aprova. Botão antes da agenda.
- **O que não abre:** nada neste nó. A provisão agendada continua cópia literal do modelo. Percentual sobre saldo,
  "1/12 da folha" e qualquer outro valor calculado seguem proibidos aqui (L2) e em geral (§6).
- **O que não muda:** L1, L3 a L9 e a §6. O L3 vale também para o rateio: nada é postado sem pessoa.
