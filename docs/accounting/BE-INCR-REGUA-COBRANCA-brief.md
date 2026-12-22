# BRIEF — régua de cobrança: avisar o cliente do título que vence e do que venceu (servidor e tela)

> **Verdade:** não existe régua: nenhuma tabela, nenhum job, nenhuma tela (PRE-ADR §7, "zero código"; busca por
> `Collection(Policy|Event|Notice)` e `dunning` em `server/src` e `server/prisma`: só a cobrança do F5, verificado).
> Este BRIEF cobre **avisar** (política, passos, e-mail, tarefa para uma pessoa, WhatsApp pelo BotAdmin, histórico).
> **Multa e juros lançados no recebimento, 2ª via emitida sozinha e baixa por perda ficam para um segundo BRIEF**
> (`BE-INCR-REGUA-MORA-PERDA`), porque dependem da taxa legal, que o código não tem, e de P-VR-1 e P-VR-2.
> **Risco:** cobrar quem já pagou, cobrar título em contestação, mandar três avisos de uma vez quando a caixa de
> e-mail volta, e expor o cliente. Cobrança indevida paga volta em dobro (CDC art. 42, par. único). Por isso o
> estado do título é relido na mesma transação que põe a mensagem na fila, e passo velho não é disparado.

```
RESUMO PARA O DONO
O QUE MUDA:     cada unidade liga uma régua: passos por dias (ex.: 3 dias antes, 1, 7 e 15 dias depois do vencimento).
                No dia do passo o cliente recebe um e-mail pela caixa do salão, com todos os títulos dele numa mensagem
                só. Sem e-mail, ou se pediu para não receber, o passo vira tarefa para uma pessoa. Há tela com a
                política, a fila de hoje e o histórico de cada título.
POR QUÊ:        1) venda parcelada cria título com vencimento e ninguém avisa; 2) você escolheu e-mail e WhatsApp
                (F-VR-12, 22/12); 3) o histórico é a prova de "cobrança mantida" que a lei pede na baixa por perda.
VALE PARA:      só o dono da conta nesta entrega. Título aberto ou recebido em parte. Nunca título pago, cancelado,
                em recebimento ou em contestação. A régua nasce desligada; título antigo não recebe passo atrasado.
COMO FICA:      antes: nada sai.  depois: 09:00 do dia do passo -> uma mensagem por cliente -> a tela mostra enviado,
                pulado (e por quê) ou tarefa. Pagou: a mensagem ainda na fila é cancelada. Caixa caída 3 dias: o aviso
                com mais de 2 dias fica "não enviado"; ao voltar, os outros se juntam numa mensagem por cliente.
CUSTO E RISCO:  7 PRs, todos com revisão independente. 4 tabelas novas. Nenhum lançamento contábil.
                O que pode dar errado: aviso que cruza com o pagamento (janela de até 60 s); o texto diz "se já pagou,
                desconsidere". O WhatsApp (PR 7) espera o código do BOTADMIN-SYNC e uma porta nova no BotAdmin.
JÁ DECIDIDO:    F-VR-12 e-mail e WhatsApp, este pelo BotAdmin; F-VR-13 multa e juros só no recebimento; F-VR-14 baixa
                por perda na régua; e-mail pela caixa do salão, com teto e bloqueio de endereço do BRIEF de e-mail.
VOCÊ DECIDE:    nada. Vão ao advogado, sem travar: texto e base do aviso por WhatsApp a pessoa física (L-RC-1).
```

## Contexto

Nó: [[REGUA-COBRANCA]] (régua F, F2). Fonte do desenho: [`PRE-ADR-VENDA-RECEBIVEL`](../adr/PRE-ADR-VENDA-RECEBIVEL.md)
§7, §10 e §10.1 (F-VR-12 a 14). O e-mail sai pela porta de [`BE-INCR-EMAIL-CONECTORES`](BE-INCR-EMAIL-CONECTORES-brief.md)
e de [`BE-INCR-RECUPERAR-SENHA`](BE-INCR-RECUPERAR-SENHA-brief.md): **este BRIEF usa a fila, os estados, o teto e o
bloqueio de endereço deles; não cria fila nem tabela de envio.** Agenda, ocorrência única por dia e retomada seguem o
molde do BRIEF de alertas (`origin/dev/brief-alertas:docs/accounting/BE-INCR-ALERTAS-ASSINATURAS-brief.md`).
Graus: **V** = li nesta sessão · **I** = inferido do que li · **A** = assumido, não lido.

### Contexto fixo (formulário da `sessao-planejamento`)

- **Item a planejar:** nó `REGUA-COBRANCA` (`docs/plano/nos/REGUA-COBRANCA.md`), parte "avisar".
- **Autorização:** campo `autorizacao` do nó. Dono, chat, 22/12/2026, questionário: "Aceitar as recomendações, com
  reconferência (Recomendado)", "Plano agora, código depois (Recomendado)" e, no F-VR-12, "E-Mail e Whatsapp". Cobre
  a nota e o BRIEF. **Não é `executa`.** Cobre o nó inteiro; este documento cobre parte dele (ver "Corte do nó").
- **Insumos lidos:** a tabela abaixo; os dois BRIEFs de e-mail; os BRIEFs vizinhos por `git show` (alertas, estorno,
  pagamento misto); `BE-INCR-VENDA-PARCELADA-brief.md`; `BE-INCR-BOTADMIN-SYNC-brief.md`; o dossiê legal (abaixo).
- **Base:** a branch nasce de `origin/dev/brief-email-conectores@f2908f7fe`, que não está na `main`. O PR só abre depois.
- **Vizinhos:** [[EMAIL-CONECTORES]] e [[RECUPERAR-SENHA]] (donos da porta), [[VENDA-PARCELADA]] (título de origem
  venda), [[ESTORNO-PAGAMENTO]] (contestação), [[BOTADMIN-SYNC]] (WhatsApp), [[ALERTAS-ASSINATURAS]] (aviso ao dono).

### Corte do nó em dois BRIEFs

| BRIEF | Cobre | Por que o corte é aqui |
|---|---|---|
| **este** | política, passos, ocorrência diária, e-mail, tarefa manual, histórico por título, situação do cliente, WhatsApp pelo BotAdmin | não lança nada no razão; só depende de porta de envio |
| `BE-INCR-REGUA-MORA-PERDA` (a escrever) | multa e juros calculados e lançados no recibo (F-VR-13), 2ª via emitida pelo passo, baixa por perda `ar.writeoff` em `4.8` com o gate do Lucro Real (F-VR-14) | precisa da taxa legal do CC art. 406 no `LEGAL-PARAMS` (H12), de P-VR-1 e P-VR-2, e da conta `4.8`, que nasce no PR-0 do estorno. A 2ª via vai junto porque boleto vencido reemitido leva a mora no valor |

Lacuna do segundo BRIEF: ver "Achados fora de escopo".

### O que existe hoje

| # | Fato | Onde | Grau |
|---|---|---|---|
| H1 | Título: `status` `OPEN`, `PARTIALLY_RECEIVED`, `RECEIVING`, `RECEIVED`, `CANCELLED`; `dueDate` é dia; `customerRef` aponta a linha de `customers` (pode ser nulo); `counterpartyId` é obrigatório | `server/prisma/schema.prisma:1370-1405`; `accounting/models/Receivable.model.ts:17` | V |
| H2 | `Counterparty` não tem e-mail nem telefone. O contato está no preset `customers` (`email`, `phone`) | `schema.prisma:1537-1563`; `dynamicTables/domain/presets/modules/people/CustomerModule.ts:33-37` | V |
| H3 | Serviço contábil já lê linha de tabela dinâmica pelo repositório, sem plugin | `accounting/services/FiscalDocumentEmissionService.ts:863-864, 903-905` | V |
| H4 | Nome, CNPJ e endereço da unidade estão no preset `units`; CNPJ e endereço **não são obrigatórios** | `presets/modules/core/UnitsModule.ts:19-21` | V |
| H5 | Fuso do escopo é a constante `America/Sao_Paulo`; `scopeDay` e `scopeToday` leem o dia pelo fuso do escopo | `accounting/models/AccountingScope.ts:26`; `accounting/models/dates.ts:70,91` | V |
| H6 | Agendador interno: trava no processo, `job.skipped`, `job.completed`, falha com alerta. Nove ligados no início | `server/src/jobs/ProposalExpiryScheduler.ts:37-60`; `server/src/server.ts:59-67` | V |
| H7 | Família nova sob `/api` nasce fechada ao funcionário. `receivables` e `collection-charges` estão na lista só do dono | `server/src/middleware/tenantMemberGate.ts:9-12, 71, 92, 96-99` | V |
| H8 | A porta: `enqueue(scope, pedido, tx?)` grava `QUEUED` na transação de quem chama; chave repetida devolve a linha que existe; finalidade `COLLECTION_STEP` é `TENANT`; até 20 destinatários; modelos fixos por `templateKey`, pt e en | `BE-INCR-RECUPERAR-SENHA-brief.md:148-160, 483-502` | V |
| H9 | `TENANT`: caixa `BROKEN` aceita mensagem e espera até 72 h; teto de 500 por 24 h e 20 por minuto, por conta; endereço bloqueado nasce `FAILED recipient_suppressed`; limite do provedor espera 60 min | `BE-INCR-EMAIL-CONECTORES-brief.md:121-134` | V |
| H10 | A porta **não tem** cancelamento por quem pediu. Só desligar a caixa e bloquear endereço cancelam `QUEUED` | busca por `cancel` nos dois BRIEFs de e-mail: 9 ocorrências, nenhuma por mensagem | V |
| H11 | Contestação: `PaymentDispute` com `receivableReceiptId` e `status` `PROPOSED`, `OPENING`, `OPEN`, `CLOSING`, `WON`, `LOST`, `CANCELLED`. Perder reabre o título só depois de uma pessoa marcar (F-EP-1 c) | `origin/dev/brief-estorno-pagamento:docs/accounting/BE-INCR-ESTORNO-PAGAMENTO-brief.md:205-211, 296-319` | V |
| H12 | A taxa legal (Selic menos IPCA) não está no código | buscas `selic\|taxa_legal\|legalInterest` e `406` em `server/src` e `server/prisma`: só `taxAssessmentCalcAnual.ts` (IRPJ) e uma fixture da ECF | V |
| H13 | O contrato com o BotAdmin tem o molde "publicar por chave" (`PUT /integration/v1/<recurso>/by-key/:key`) e leitura de mudanças por cursor. Não tem mensagem. O cliente de lá traz `channel` e `contact` | `BE-INCR-BOTADMIN-SYNC-brief.md:125-150` | V |
| H14 | Nenhum dos nós de que este depende tem código: `prs: []` em `VENDA-PARCELADA`, `ESTORNO-PAGAMENTO`, `EMAIL-CONECTORES` e `BOTADMIN-SYNC` | frontmatter dos quatro nós | V |
| H15 | Tela do contas a receber e da cobrança do F5 existem; i18n contábil em `accounting.json` | `my-app/features/accounting/components/AccountsReceivablePanel.tsx`; `my-app/public/locales/pt/accounting.json` | V |

### Lei lida (dossiê `regua-cobranca`, acervo `ctresb/leis`, cópias de 13/10 e 27/10/2026)

| Ponto | Norma | O que o desenho faz |
|---|---|---|
| Não expor, constranger nem ameaçar | CDC art. 42, caput | um destinatário por mensagem, nunca cópia; assunto sem valor e sem a palavra "dívida"; textos fixos |
| Cobrança indevida paga volta em dobro | CDC art. 42, par. único | estado do título relido na transação do envio; mensagem na fila cancelada quando o título deixa de ser cobrável |
| Documento de cobrança traz nome, endereço e CPF ou CNPJ do fornecedor | CDC art. 42-A | sem CNPJ ou endereço na unidade, nada sai sozinho: vira tarefa com o motivo |
| Crime: afirmação falsa ou procedimento que "interfira com seu trabalho, descanso ou lazer" | CDC art. 71 | janela de 08:00 a 18:00 no fuso do escopo, nunca domingo; uma mensagem por cliente, por canal, por dia; passos a 3 dias ou mais um do outro |
| Multa de mora até 2% do valor da prestação | CDC art. 52, § 1º | `lateFeeBps` de 0 a 200; a multa só aparece no texto se a política declarar que o contrato a prevê |
| Juros não convencionados: taxa legal | CC art. 406, caput e § 1º (Lei 14.905/2024) | o texto **não traz número de juros** (H12); só a frase, quando a política ligar |
| Base do tratamento: execução de contrato e proteção do crédito, sem consentimento | LGPD art. 7º, V e X | a régua não pede consentimento para cobrar |
| Oposição do titular só "em caso de descumprimento ao disposto nesta Lei" | LGPD art. 18, § 2º | pedir para parar **não extingue a cobrança**; tira o envio automático e deixa a tarefa (leitura da sessão, L-RC-2) |

A lei não dá número de horas nem de mensagens. Janela, intervalo e limite acima são **escolha da sessão**, a mais
contida que serve ao produto. Dossiê e links oficiais: `scratchpad/dossies-docs/regua/pesquisas-legais/regua-cobranca/`
(fora do commit). CDC, LGPD e CC: texto compilado, sem alerta. Decreto 22.626 e Lei 14.905: publicação original, não
usadas em regra deste BRIEF.

### Consulta aos ERPs (skill `consulta-odoo`, feita pela sessão)

**Dúvida:** (1) dois títulos do mesmo cliente no mesmo dia viram uma mensagem ou duas? (2) o pagamento encerra o aviso
sozinho? (3) o aviso nasce sozinho ou por uma pessoa? (4) há "parar de cobrar" por cliente ou por contestação?
**Fonte:** ERPNext, porque o Odoo não responde: não há módulo de cobrança no Community 20.0.
**Regra adotada (D-2026-12-03-ODOO, fonte ERPNext):** (1) **uma mensagem por cliente**, com uma linha por parcela
vencida; todas do mesmo cliente, empresa e moeda, e a mesma parcela não entra duas vezes. (2) sim: o pagamento resolve.
**Sem resposta:** (4): nenhum dos dois trata. Não vira fork: há decisão nossa (bloqueio de endereço do BRIEF de
e-mail, escolha 13; `PaymentDispute` do estorno) e a parte legal está na tabela acima.
**Contexto (não é regra):** (3) no ERPNext uma pessoa cria o aviso a partir da fatura; nada agenda. O nível é "quantos
avisos anteriores + 1". **O nosso difere por decisão já tomada:** PRE-ADR §7 manda job diário e passo por dias.
**Opções configuráveis:** tipo de cobrança com taxa, juros e texto (`Dunning Type`); padrão por empresa.
**Onde vi:** `frappe/erpnext@d227589` (version-16) — `accounts/doctype/dunning/dunning.py:70, 200-226, 329-341,
496-515`; `accounts/doctype/sales_invoice/sales_invoice.py:3757-3816`; `hooks.py:412` (única citação, fora da agenda).
`odoo/odoo@b90af5a` (20.0): árvore inteira.
**Busca negativa:** Odoo, `arvore` com `follow_?up|dunning|reminder|overdue|credit_control`: 7 de 52 478 caminhos,
nenhum de cobrança. ERPNext, `varrer` em `dunning*`, `sales_invoice`, `payment_request` e `accounts_settings` com
`on_hold|dispute|stop_reminder`: 0 ocorrências.
**Configurações e ligações varridas:** `erpnext/hooks.py` (5 ocorrências de `dunning|overdue|reminder`, nenhuma na
agenda de cobrança); `dunning.js` e `dunning_list.js` (só contados, não abertos).
**Não olhei:** `dunning.js`, o formato da carta, `Payment Request`. Código da OCA não é coberto pela skill.
**No Luminaris:** "fatura" = `Receivable`; "parcela do cronograma" = um `Receivable` por parcela (F-VR-0). A regra (1)
vira o agrupamento por cliente do RC-12. `RESPONDIDO — D-2026-12-03-ODOO, fonte ERPNext`.

## Onde o contrato do vizinho não serve

| # | Contrato do vizinho | Por que não serve | O que este BRIEF faz |
|---|---|---|---|
| D1 | A porta de e-mail não cancela uma mensagem a pedido de quem a enfileirou (H10) | título pago com a mensagem ainda `QUEUED` (teto, limite do provedor ou caixa que caiu depois) seria cobrado | uma função nova **no mesmo serviço**: `cancelQueued(scope, idempotencyKey, tx?)` (RC-14). Troca condicional `QUEUED → CANCELLED`, corpo apagado. Nada paralelo |
| D2 | Caixa `BROKEN` aceita mensagem e guarda 72 h (H9) | ao voltar, sairia texto escrito dias antes | a régua **não enfileira** com a caixa fora de `CONNECTED`; o aviso espera do lado dela e é refeito ou vence (RC-16) |

## Escolhas tomadas (rotina; a sessão decidiu e declara)

1. **Prisma, não tabela dinâmica.** Política, ocorrência, aviso e evento são iguais para todos, exigem chave única e
   servem de prova legal. O contato do cliente continua na tabela `customers` e é **lido por consulta** (H3).
2. **A régua nasce desligada.** Sem política ativa na unidade, o agendador não faz nada por ela.
3. **Passo só dispara perto do seu dia.** Dia do passo = vencimento + `offsetDays`. Dispara se o dia do passo está
   entre **hoje − 2 e hoje**. Mais velho que isso vira `SKIPPED` com o motivo e não volta. É o que impede a rajada em
   título antigo, em política recém-ligada, em servidor parado e em caixa caída por 3 dias.
4. **Por título, só o passo mais recente** dentro da janela; os anteriores viram `SKIPPED superseded`.
5. **Uma mensagem por cliente, por canal, por dia local** (regra do ERPNext). Cliente = `counterpartyId`. Avisos do
   mesmo cliente e canal que esperavam (dias diferentes) são **fundidos** no mais recente antes de sair. A garantia
   dura é uma chave única com o dia em que o aviso saiu (`deliveredDay`).
6. **Hora:** a partir de `sendHour` (padrão 9; aceita 8 a 17) e antes das 18:00, no fuso do escopo (H5). **Domingo não
   envia**; o passo de domingo sai na segunda (cabe na janela do item 3). Feriado não é tratado (lacuna).
7. **Texto fixo, três modelos:** `collection_reminder` (antes do vencimento), `collection_overdue` e
   `collection_last_notice`. Sem texto livre nesta entrega. Idioma: `User.locale` do dono, como no vizinho.
8. **Assunto:** "<nome da unidade>: lembrete de pagamento". Sem valor. O corpo traz nome, CNPJ e endereço da unidade,
   uma linha por título (descrição, vencimento, saldo), o total e "Se você já pagou, desconsidere este aviso".
9. **Multa no texto:** só com `lateFeeInContract = true` e título vencido: `round(saldo × lateFeeBps / 10 000)` por
   título, em centavos inteiros. Teto 200 para todo cliente, porque `Counterparty.taxId` é opcional e não dá para
   saber quem é pessoa física (P-VR-1: leitura segura). O F-CNAB-8 (b), sem teto, vale para a instrução do boleto,
   que é outro campo; aqui é o que a régua **diz** ao cliente.
10. **Juros no texto:** `interestMode` `NONE` ou `LEGAL`. `LEGAL` escreve "mais juros de mora pela taxa legal até o
    pagamento", **sem número** (H12). Taxa fixa fica para o segundo BRIEF (P-VR-2).
11. **Sem canal, vira tarefa.** Título sem `customerRef`, cliente sem e-mail válido, endereço bloqueado, unidade sem
    CNPJ ou endereço, conta sem caixa ligada: o passo vira aviso `MANUAL` (`TODO`), com o motivo.
12. **Caixa caída não vira tarefa:** o aviso espera (`WAITING_CHANNEL`); venceu a janela, `SKIPPED mailbox_down`. A
    faixa e o aviso ao dono da queda são do BRIEF de e-mail (F-EC-1). A régua **não manda e-mail ao dono**.
13. **Quem pode:** só o dono. A família `/api/collection` entra no gate como `dono` (H7). Funcionário: 403.
14. **Tarefa não empilha:** nova tarefa do mesmo cliente fecha a anterior como `SUPERSEDED`. Título que deixa de ser
    cobrável fecha a tarefa como `CANCELLED`.
15. **Nomes:** os models seguem o PRE-ADR (`CollectionPolicy`, `CollectionEvent`). A policy de acesso chama-se
    `CollectionAccessPolicy`, para não haver `CollectionPolicyPolicy`.
16. **Editar a política cria outra linha** (`version + 1`; a anterior vira `slot = closed:<id>`). O evento guarda o
    `policyId`. Passo já vencido não redispara na política nova (item 3); o mesmo dia não gera segunda mensagem (item 5).
17. **Trilha:** `AuditService.append` para os atos de pessoa (salvar política, concluir tarefa). O que o sistema fez
    fica em `CollectionEvent`, que não se apaga nem tem soft-delete: é a prova do F-VR-14.
18. **Agendador a cada 5 minutos**, com interruptor por instância `COLLECTION_SCHEDULER_ENABLED` (padrão ligado).
19. **WhatsApp:** o Luminaris **publica o aviso por chave** e o BotAdmin decide texto, hora e opt-out (molde H13). O
    Luminaris nunca escreve a mensagem de WhatsApp. Cliente sem vínculo no BotAdmin: tarefa.

## Checklist numerado (um commit por item, id no título)

### RC-PR-0 — contrato (só DTO e funções puras)

- **RC-1. `CollectionDto.ts`:** política, passo, aviso, evento, situação do cliente e conclusão de tarefa (esboço
  abaixo), `.strict()`. Snapshot de shape. Erros nomeados do item "Contratos".
- **RC-2. `collectionSchedule.ts` (puro):** `stepDay(dueDate, offsetDays)`; `dueStep(steps, dueDate, hoje)` → o passo
  mais recente com dia do passo em `[hoje − 2, hoje]`, mais os superados; `inSendWindow(agora, sendHour, fuso)`.
  Recebem o fuso por parâmetro. Nada lê o fuso do processo. O dia é texto `AAAA-MM-DD`; nenhum `Date` no meio da conta.
- **RC-3. `collectionText.ts` (puro):** `lateFeeCents(saldo, bps)` em inteiro; `buildNoticeVars(...)` → as variáveis
  do modelo (itens 8 a 10 das escolhas); corta em 10 linhas de título e soma o resto em "e mais N".
- **RC-4. Modelos de e-mail** `collection_reminder`, `collection_overdue`, `collection_last_notice`, pt e en, na pasta
  de modelos do vizinho; entram no teste de paridade dele.

### RC-PR-1 — dado e política (sem rota)

- **RC-5. Models** `CollectionPolicy`, `CollectionRun`, `CollectionNotice`, `CollectionEvent` e migration aditiva
  (só `CREATE TABLE`), com prólogo defensivo de SQLite.
- **RC-6. Repositórios** com interface e Factory. Toda mudança de estado de aviso e de ocorrência é `UPDATE`
  condicional pelo estado anterior; o repositório devolve quantas linhas mudou.
- **RC-7. `CollectionAccessPolicy`:** `canManage(scope)` = dono da conta.
- **RC-8. `CollectionPolicyService.get` e `save`:** `save` valida o DTO, confere `ifVersion` e, numa transação, fecha
  a linha viva e cria a nova. `ifVersion` errado: 409 `collection_policy_version_conflict`. Passo `WHATSAPP` sem
  ligação ativa do BotAdmin na unidade: 400 `collection_channel_unavailable`.
- **RC-9. Trilha:** eventos `collection.policy.saved` e `collection.task.done` na allowlist de `auditCanonical.ts`,
  sem endereço nem nome do cliente.

### RC-PR-2 — planejar o dia (serviço, sem agendador ligado)

- **RC-10. `isCollectable(título, disputas)`** em `accounting/public`: `status` `OPEN` ou `PARTIALLY_RECEIVED`,
  `deletedAt` nulo, saldo > 0 e nenhuma `PaymentDispute` `PROPOSED`, `OPENING`, `OPEN` ou `CLOSING` ligada a recibo do
  título. Se o model `PaymentDispute` ainda não existir na `main` (H14), o predicado nasce sem a parte da disputa e
  o PR fica **dependente** do PR-1 do estorno (ver "Dependências de merge").
- **RC-11. `CollectionPlanService.openRun(scope, agora)`:** dentro da janela de hora e fora de domingo, insere
  `CollectionRun` do dia local (`PLANNING`). Chave única repetida = outra instância já abriu: sai sem erro.
- **RC-12. `planBatch(runId)`:** lê até 200 títulos cobráveis depois do cursor da ocorrência, na ordem
  (`dueDate`, `id`). Para cada um calcula o passo (RC-2). Numa transação: insere os `CollectionEvent` (`PLANNED`, ou
  `SKIPPED superseded` e `SKIPPED stale`), cria ou acha o `CollectionNotice` do cliente, canal e dia, e avança o
  cursor. Sem mais títulos: ocorrência `PLANNED`. Evento com chave repetida é pulado (retomada).
- **RC-13. Resolver o canal** (`CollectionChannelResolver`): lê a unidade (nome, CNPJ, endereço) e o cliente
  (`email`) pelo repositório de tabelas dinâmicas (H3). Devolve o canal do passo ou `MANUAL` com o motivo
  (`no_customer_ref`, `no_email`, `invalid_email`, `unit_identity_missing`, `mailbox_not_connected`,
  `not_linked_botadmin`). O endereço **não é gravado** em tabela da régua.

### RC-PR-3 — entregar, fechar e ligar o agendador

- **RC-14. `cancelQueued` na porta de e-mail** (D1), com teste no arquivo de integração do vizinho.
- **RC-15. `CollectionDeliveryService.deliver(noticeId)`, canal `EMAIL`, uma transação:** (1) relê cada título do
  aviso; o que não é mais cobrável fecha o evento como `SKIPPED paid` ou `SKIPPED dispute`; (2) sem título, o aviso
  vira `CANCELLED`; (3) com título, troca condicional `PENDING → ENQUEUED`, grava `totalCents` e chama
  `enqueue(scope, pedido, tx)` com `idempotencyKey = collection:<noticeId>` e um destinatário. `enqueue` devolve
  `FAILED recipient_suppressed`: o aviso vira `MANUAL` `TODO` com o motivo `suppressed`.
- **RC-16. Espera da caixa e fusão:** com a ligação diferente de `CONNECTED`, o aviso fica `WAITING_CHANNEL` e nada é
  enfileirado. A cada ciclo, **depois** de o plano do dia fechar: aviso com `localDay` anterior a hoje − 2 →
  `SKIPPED mailbox_down`; os `PENDING` e `WAITING_CHANNEL` do mesmo cliente e canal são fundidos no de maior
  `localDay` (os eventos passam a apontar para ele; os outros viram `SKIPPED merged`); caixa `CONNECTED` → segue o
  RC-15 com valores de agora. O RC-15 grava `deliveredDay = hoje`; chave única repetida (já saiu um hoje para o
  cliente) deixa o aviso esperando o dia seguinte.
- **RC-17. `closePass()`:** para aviso `ENQUEUED`, lê a mensagem: `SENT` → aviso e eventos `SENT` com a hora;
  `FAILED` → `FAILED` com o tipo; `UNCERTAIN` → `UNCERTAIN` (quem resolve é a tela de envios do vizinho; o passe
  acompanha); `CANCELLED` → `CANCELLED`. Para aviso `ENQUEUED`, `WAITING_CHANNEL` ou `TODO` cujos títulos deixaram
  todos de ser cobráveis: `cancelQueued`; cancelou → `CANCELLED paid`; não cancelou (já saiu) → segue a leitura acima.
- **RC-18. Tarefa:** `completeTask(scope, noticeId, { outcome, note })`: troca condicional `TODO → DONE`, eventos
  `MANUAL_DONE`, trilha. Segunda chamada: devolve a linha, sem efeito. Nova tarefa do mesmo cliente: a anterior
  `TODO` vira `SUPERSEDED` na mesma transação que cria a nova.
- **RC-19. `CollectionScheduler`** (molde H6), ciclo de 300 s, ligado em `server.ts`. Ordem: `openRun` por unidade
  com política ativa → `planBatch` até fechar → espera e fusão (RC-16) → `deliver` (até 100 por ciclo) → `closePass`. Eventos `collection.run.planned`, `collection.notice.sent`, `collection.notice.skipped` em
  `logEvents.ts`, sem endereço. Não roda em teste. Desligar a política cancela, no ciclo seguinte, o que estiver
  `PENDING`, `WAITING_CHANNEL` ou `ENQUEUED` (com `cancelQueued`).

### RC-PR-4 — rotas

- **RC-20. Controller e rotas** `/api/collection` (tabela abaixo), DTO na entrada e na saída, erro de negócio 400
  (nunca 401), `openapi` e guard de contagem de caminhos.
- **RC-21. Gate:** família `collection` em `tenantMemberGate.ts` como `dono`; o teste de inventário cobre.
- **RC-22. `GET /preview`:** o que sairia agora, sem gravar: por cliente, canal resolvido, títulos, total e motivo.
- **RC-23. Situação do cliente** (`getStanding` em `accounting/public` + rota): saldo vencido, vencimento mais
  antigo, maior atraso em dias e número de títulos, **por consulta** (PRE-ADR §7 item 6; Contrato §2.1). Venda e CRM
  leem daqui; nenhum plugin do motor é tocado.

### RC-PR-5 — tela

- **RC-24. Serviço de tela** `collection.service.ts` e tipos.
- **RC-25. Página `/accounting/collection`** (`withAuth`), aba "Política": liga e desliga, hora, passos (dias, canal,
  modelo), multa e juros com a caixa "o contrato com o cliente prevê". Mostra a prévia (RC-22) antes de ligar.
- **RC-26. Aba "Hoje":** tarefas `TODO` (cliente, títulos, total, motivo, botão "concluir" com resultado e nota) e
  avisos do dia com estado e motivo em texto. Contador "vencidos sem passo" (títulos além do último passo).
- **RC-27. Histórico do título:** gaveta aberta a partir do contas a receber (`AccountsReceivablePanel`), com cada
  passo: data, canal, estado e motivo. É a tela da prova.
- **RC-28. i18n e estados:** chaves em `accounting.json` pt e en; quatro estados por aba (vazio, carregando, erro com
  "tentar de novo", sem permissão); 375 px; só teclado.

### RC-PR-6 — WhatsApp pelo BotAdmin (depende do código do BOTADMIN-SYNC e da porta de lá)

- **RC-29. Cliente da porta** no cliente HTTP do BOTADMIN-SYNC: `PUT /integration/v1/collection-notices/by-key/:key`
  e `GET /integration/v1/collection-notices/changes?cursor=` (contrato abaixo).
- **RC-30. `deliver`, canal `WHATSAPP`:** mesma transação do RC-15 até `ENQUEUED`; **depois do commit**, publica por
  chave (`key = noticeId`). Aceito → guarda `partnerRef`. Recusa clara (`rejected`) → `MANUAL` `TODO` com o motivo.
  Sem resposta → fica `ENQUEUED`; o ciclo seguinte publica de novo com a mesma chave (o BotAdmin não duplica).
- **RC-31. Leitura das mudanças** no `closePass`: `sent` ou `delivered` → `SENT`; `failed` ou `opted_out` →
  `MANUAL` `TODO`; `ENQUEUED` há mais de 72 h sem mudança → `UNCERTAIN`. Título pago antes de `sent`: publica
  `DELETE …/by-key/:key`; o BotAdmin responde se ainda cabia cancelar.
- **RC-32. Tela e DTO:** o canal `WHATSAPP` passa a ser aceito quando a unidade tem ligação ativa; textos pt e en.

## Critérios de aceite (DoR)

**Caminho feliz e regras**

1. **Dado** uma unidade com política ativa (`−3, +1, +7`), caixa `CONNECTED`, unidade com CNPJ e endereço e um título
   `OPEN` de R$ 100,00 que venceu ontem, de cliente com e-mail, **quando** o relógio passa das 09:00 no fuso do escopo
   e o agendador roda, **então** existe uma ocorrência do dia, um evento `PLANNED` do passo `+1`, um aviso `ENQUEUED` e
   uma mensagem `QUEUED` com finalidade `COLLECTION_STEP` e um destinatário — *Verificação:* `collectionRun.acceptance.test.ts`.
2. **Dado** o critério 1 com a mensagem `SENT`, **quando** o agendador roda, **então** aviso e evento ficam `SENT` com
   a hora — *Verificação:* `integration`.
3. **Dado** o critério 2, **quando** o agendador roda mais 10 vezes no mesmo dia, **então** continua existindo uma
   ocorrência, um evento, um aviso e uma mensagem — *Verificação:* `integration`.
4. **Dado** um cliente com 3 títulos cujo passo cai hoje, **quando** o dia é planejado, **então** há 3 eventos e **um**
   aviso, e a mensagem lista os 3 com a soma certa — *Verificação:* `integration`.
5. **Dado** vencimento em 10/03 e passos `−3, +1, +7`, **quando** `dueStep` roda em 07/03, 11/03, 13/03 e 17/03,
   **então** devolve `−3`, `+1`, `+1` e `+7`; em 14/03 e em 20/03 não devolve passo — *Verificação:* `unit`.
6. **Dado** `lateFeeBps = 200`, `lateFeeInContract = true` e saldo de R$ 33,33 vencido, **quando** as variáveis são
   montadas, **então** a multa é 67 centavos; com `lateFeeInContract = false` não há linha de multa; em título que
   ainda não venceu não há multa — *Verificação:* `unit`.
7. **Dado** `interestMode = LEGAL`, **quando** o texto é montado, **então** traz a frase dos juros e **nenhum número**
   de juros — *Verificação:* `unit`.
8. **Dado** qualquer modelo, pt e en, **quando** é renderizado, **então** o corpo traz nome, CNPJ e endereço da
   unidade e a frase "se você já pagou", e o assunto não traz valor nem "dívida" — *Verificação:* `unit`.

**Título que não se cobra**

9. **Dado** um aviso `PENDING` de um título, **quando** o título é recebido por inteiro antes do `deliver`, **então**
   o evento vira `SKIPPED paid`, o aviso `CANCELLED` e nenhuma mensagem é criada — *Verificação:* `integration`.
10. **Dado** o `deliver` de um aviso e o `registerReceipt` do único título dele chamados ao mesmo tempo, **quando** os
    dois terminam, **então** ou não há mensagem e o evento é `SKIPPED paid`, ou há mensagem `QUEUED` criada antes do
    recibo e o `closePass` seguinte a deixa `CANCELLED`; nunca mensagem `QUEUED` viva com título `RECEIVED` depois de
    um ciclo — *Verificação:* `collectionParalelo.integration.test.ts`.
11. **Dado** uma mensagem `QUEUED` presa pelo teto e o título pago, **quando** o `closePass` roda, **então**
    `cancelQueued` devolve verdadeiro, a mensagem fica `CANCELLED` sem corpo e o aviso `CANCELLED paid` — *Verificação:* `integration`.
12. **Dado** uma mensagem já `SENDING`, **quando** `cancelQueued` é chamado, **então** devolve falso e nada muda — *Verificação:* `integration`.
13. **Dado** um título com `PaymentDispute` `OPEN` num recibo dele, **quando** o dia é planejado, **então** não nasce
    evento; **quando** a disputa abre entre o plano e o `deliver`, **então** o evento vira `SKIPPED dispute` — *Verificação:* `integration`.
14. **Dado** um título `RECEIVING`, `CANCELLED` ou com `deletedAt`, **quando** o dia é planejado, **então** não nasce
    evento — *Verificação:* `integration`.
15. **Dado** um título pago em parte (saldo R$ 40,00 de R$ 100,00), **quando** o aviso sai, **então** o texto mostra
    R$ 40,00 e a multa é sobre R$ 40,00 — *Verificação:* `integration`.
16. **Dado** um título pago às 08:30 do dia do passo, **quando** o agendador roda às 09:00, **então** não há evento
    nem mensagem — *Verificação:* `integration`.

**Sem canal, bloqueio e tarefa**

17. **Dado** um título sem `customerRef`, um cliente sem e-mail e um com e-mail inválido, **quando** o dia é planejado,
    **então** os três viram aviso `MANUAL` `TODO` com os motivos `no_customer_ref`, `no_email` e `invalid_email`, e
    nenhuma mensagem — *Verificação:* `integration`.
18. **Dado** uma unidade sem CNPJ ou sem endereço, **quando** o dia é planejado, **então** todo aviso é `MANUAL` com
    `unit_identity_missing` e a tela diz o que falta no cadastro — *Verificação:* `integration` e `vitest`.
19. **Dado** um endereço bloqueado na tela de e-mail (pediu para parar), **quando** o passo dispara, **então** a
    mensagem nasce `FAILED recipient_suppressed`, o aviso vira `MANUAL` `TODO` com `suppressed` e o título **continua
    devido** — *Verificação:* `integration`.
20. **Dado** uma tarefa `TODO`, **quando** `POST /notices/:id/done` é chamado duas vezes, em série e em paralelo,
    **então** há uma troca para `DONE`, um registro na trilha e as duas respostas são 200 com a mesma linha — *Verificação:* `integration`.
21. **Dado** uma tarefa `TODO` de um cliente, **quando** nasce outra tarefa dele no passo seguinte, **então** a
    primeira fica `SUPERSEDED` e a lista mostra uma só — *Verificação:* `integration`.

**Agenda, fuso e retomada**

22. **Dado** um passo que cai num domingo, **quando** o agendador roda no domingo, **então** não abre ocorrência;
    **quando** roda na segunda às 09:00, **então** o passo sai — *Verificação:* `integration` com relógio injetado.
23. **Dado** o relógio às 02:30 UTC de 11/03 (23:30 de 10/03 em São Paulo), **quando** `openRun` roda, **então** não
    abre ocorrência; às 12:00 UTC de 11/03 abre a de `2026-03-11` — *Verificação:* `unit`.
24. **Dado** duas chamadas de `openRun` para a mesma unidade ao mesmo tempo, **quando** terminam, **então** há uma
    ocorrência e nenhum erro — *Verificação:* `collectionParalelo.integration.test.ts`.
25. **Dado** 450 títulos com passo hoje e o processo morto depois do 2º lote, **quando** o agendador volta, **então**
    a ocorrência continua do cursor, fecha `PLANNED` com 450 eventos e nenhum evento em dobro — *Verificação:* `integration`.
26. **Dado** o servidor parado de segunda a quinta, **quando** volta na sexta, **então** o passo de quarta e o de
    quinta podem sair (um por título, o mais recente) e os de segunda e terça ficam `SKIPPED stale`; cada cliente
    recebe no máximo uma mensagem — *Verificação:* `integration`.
27. **Dado** a caixa `BROKEN` por 3 dias com passos nos 3 dias, **quando** ela volta no 4º dia, **então** nenhuma
    mensagem foi enfileirada na queda, os avisos do dia 1 estão `SKIPPED mailbox_down`, os dos dias 2, 3 e 4 de um
    mesmo cliente viram um só, que sai no dia 4 com valores do dia 4, e cada cliente recebe uma mensagem — *Verificação:* `integration`.
28. **Dado** uma política ligada hoje numa unidade com títulos vencidos há 5, 40 e 200 dias, **quando** o dia é
    planejado, **então** nenhum deles recebe passo atrasado; a prévia mostrou isso antes — *Verificação:* `integration`.
29. **Dado** a política editada às 10:00 depois de o dia ter rodado, **quando** o agendador roda, **então** não nasce
    segunda ocorrência no dia e a versão anterior continua lida pelos eventos já gravados — *Verificação:* `integration`.
30. **Dado** a política desligada com 2 avisos `ENQUEUED` e 1 `WAITING_CHANNEL`, **quando** o agendador roda, **então**
    os três ficam `CANCELLED` e as mensagens `QUEUED` são canceladas — *Verificação:* `integration`.

**Falha externa, permissão e uso errado**

31. **Dado** a mensagem `FAILED` por recusa do provedor e outra `UNCERTAIN`, **quando** o `closePass` roda, **então** o
    primeiro aviso fica `FAILED` com o tipo e o segundo `UNCERTAIN`; nenhum é reenviado pela régua — *Verificação:* `integration`.
32. **Dado** um funcionário com vínculo ativo, **quando** chama qualquer rota de `/api/collection`, **então** recebe 403
    `MEMBER_ROUTE_NOT_ENABLED`; **dado** o dono de outra conta, **quando** pede o aviso ou o histórico de um título
    que não é dele, **então** recebe 404 — *Verificação:* `acceptance`.
33. **Dado** `PUT /policy` com `lateFeeBps = 201`, passos fora de ordem, dois passos a menos de 3 dias, 9 passos,
    `sendHour = 19` ou campo desconhecido, **quando** chega, **então** responde 400 com o erro nomeado e nada é
    gravado; com `ifVersion` velho responde 409 — *Verificação:* `unit` e `acceptance`.
34. **Dado** um passo `WHATSAPP` numa unidade sem ligação ativa do BotAdmin, **quando** a política é salva, **então**
    400 `collection_channel_unavailable` — *Verificação:* `acceptance`.
35. **Dado** `COLLECTION_SCHEDULER_ENABLED=false`, **quando** o servidor sobe, **então** o agendador não liga e as rotas
    de leitura respondem — *Verificação:* `unit`.

**WhatsApp (RC-PR-6)**

36. **Dado** um passo `WHATSAPP` de cliente vinculado, **quando** o `deliver` roda e o BotAdmin aceita, **então** o
    aviso fica `ENQUEUED` com `partnerRef`; **quando** a mudança `delivered` chega, **então** `SENT` — *Verificação:* `integration` com o BotAdmin simulado.
37. **Dado** o `PUT` sem resposta, **quando** o ciclo seguinte roda, **então** publica de novo com a mesma chave e o
    simulador conta um aviso só — *Verificação:* `integration`.
38. **Dado** `rejected`, `failed` ou `opted_out`, ou cliente sem vínculo, **quando** o passo é tratado, **então** vira
    `MANUAL` `TODO` com o motivo — *Verificação:* `integration`.

**Tela**

- [ ] A aba "Política" salva e relê os passos, e mostra a prévia antes de ligar — *Verificação:* `vitest`
- [ ] Cada aba tem vazio, carregando, erro com "tentar de novo" e sem permissão — *Verificação:* `vitest`
- [ ] A 375 px de largura não há rolagem horizontal, e "concluir tarefa" se completa só com Tab, Enter e Esc — *Verificação:* `vitest` e `runbook-tela`
- [ ] Toda chave nova existe em `pt` e em `en` — *Verificação:* teste de paridade de i18n
- [ ] O histórico do título mostra data, canal, estado e motivo de cada passo, sem endereço de e-mail — *Verificação:* `vitest`
- [ ] **Não funcional:** (a) um ciclo do agendador sem unidade na janela faz no máximo 2 leituras de banco;
  (b) cada transação de `planBatch` com 200 títulos termina em até 500 ms; (c) `GET /notices` e `GET /preview` têm
  p95 ≤ 500 ms com 50 000 lançamentos e 2 000 títulos abertos (destino §14, "Desempenho, lista"); (d) nenhum cliente
  recebe mais de 1 mensagem por canal por dia local — *Verificação:* contador de consultas no teste de integração
  (a, b), medição do §14 no build de produção (c), critérios 4 e 27 e a chave única de `deliveredDay` (d)

### Bordas, por contrato

| Borda | `PUT /policy` | `planBatch` / `deliver` | `POST /notices/:id/done` | `cancelQueued` |
|---|---|---|---|---|
| Dado antigo | unidade sem política: `GET` devolve `null` | título anterior à régua: sem passo atrasado (escolha 3); título sem `originType`: tratado igual | — | mensagem de outra finalidade: recusa (`false`), não cancela |
| Repetição | mesmo corpo e mesmo `ifVersion`: 409 na segunda | chave única do evento e do aviso; `idempotencyKey` da mensagem | devolve a linha | segunda chamada: `false` |
| Concorrência | `ifVersion` + troca do `slot` na transação | `UPDATE` condicional; vence quem troca o estado; o outro relê | idem | `UPDATE … WHERE status='QUEUED'` |
| Uso errado | 400 nomeado (critério 33) | título ou cliente inexistente: evento `SKIPPED` com motivo, sem lançar erro | id de outro dono: 404; aviso que não é `TODO`: 400 `collection_notice_not_todo` | chave inexistente: `false` |
| Quem pode | dono | sistema (`actor = SYSTEM`) | dono | serviço interno, só finalidade `COLLECTION_STEP` |
| Contagem | 8 passos; intervalo ≥ 3 dias | 1 mensagem por cliente, canal e dia; o teto de 500 e de 20 é da porta e **conta a régua junto com os outros envios** | — | — |
| Recusa × só impresso | todos recusam | janela e domingo recusam; "vencidos sem passo" é só impresso | — | — |
| Efeito ao lado | trilha | `EmailMessage` (porta), log `collection.*` | trilha | corpo da mensagem apagado |
| Formato gravado | `stepsJson` validado na leitura | `localDay` texto `AAAA-MM-DD`; `idempotencyKey = collection:<noticeId>` | `outcome` do enum | — |

### O que acontece se cair entre os passos

| Onde cai | O que fica | Quem retoma |
|---|---|---|
| Depois de abrir a ocorrência, antes do 1º lote | ocorrência `PLANNING` sem cursor | o ciclo seguinte roda `planBatch` |
| Entre dois lotes | eventos até o cursor | o ciclo seguinte continua do cursor; chave única barra o dobro |
| Depois do plano, antes do `deliver` | avisos `PENDING` | o ciclo seguinte entrega; o título é relido, então pagamento no meio é visto |
| Dentro do `deliver` | nada: aviso, eventos e mensagem são uma transação | o ciclo seguinte refaz |
| Mensagem saiu, `closePass` não rodou | aviso `ENQUEUED`, mensagem `SENT` | o ciclo seguinte lê a mensagem |
| WhatsApp: aviso `ENQUEUED`, `PUT` não chegou ou a resposta se perdeu | sem `partnerRef` | o ciclo seguinte publica de novo com a mesma chave |
| `ENQUEUED` além da janela e a caixa caiu depois | mensagem `QUEUED` na porta | a porta fecha em 72 h (`tenant_queue_expired`); o `closePass` grava `FAILED`. Se o título foi pago antes, `cancelQueued` |

Nenhum passo lança no razão: não há `postEntry` neste BRIEF.

### Contratos (esboço)

```prisma
model CollectionPolicy { // RC-5; uma viva por unidade; editar cria outra linha
  id String @id @default(cuid()); userId String; unitId String
  slot String @default("live")        // ao trocar: "closed:<id>"
  version Int; active Boolean @default(false); sendHour Int @default(9)
  stepsJson String                    // CollectionStep[]
  lateFeeBps Int @default(0); lateFeeInContract Boolean @default(false)
  interestMode String @default("NONE") // NONE | LEGAL
  createdById String?; createdAt DateTime @default(now()); updatedAt DateTime @updatedAt
  @@unique([userId, unitId, slot])
}
model CollectionRun { // RC-5; uma por unidade por dia local
  id String @id @default(cuid()); userId String; unitId String; policyId String
  localDay String                     // AAAA-MM-DD no fuso do escopo
  status String                       // PLANNING | PLANNED
  cursorDueDate DateTime?; cursorId String?; plannedCount Int @default(0)
  createdAt DateTime @default(now()); updatedAt DateTime @updatedAt
  @@unique([userId, unitId, localDay])
}
model CollectionNotice { // RC-5; uma mensagem ou tarefa por cliente, canal e dia
  id String @id @default(cuid()); userId String; unitId String; runId String; localDay String
  channel String                      // EMAIL | WHATSAPP | MANUAL
  counterpartyId String; customerRef String?
  status String  // PENDING | WAITING_CHANNEL | ENQUEUED | SENT | FAILED | UNCERTAIN | CANCELLED | SKIPPED
                 // MANUAL: TODO | DONE | SUPERSEDED | CANCELLED
  reason String?; templateKey String?; totalCents BigInt?
  emailMessageId String?; partnerRef String?
  deliveredDay String?                // dia local em que saiu; nulo em tarefa e enquanto espera
  outcome String?; note String?; doneById String?; doneAt DateTime?
  createdAt DateTime @default(now()); updatedAt DateTime @updatedAt
  @@unique([userId, unitId, localDay, channel, counterpartyId])
  @@unique([userId, unitId, channel, counterpartyId, deliveredDay]) // SQLite: nulos não colidem
  @@index([userId, unitId, status])
}
model CollectionEvent { // RC-5; a prova por título; sem soft-delete; sem FK ao título (é registro, como a trilha)
  id String @id @default(cuid()); userId String; unitId String
  receivableId String; policyId String; stepIndex Int; offsetDays Int; stepDay String
  noticeId String?; channel String
  status String                       // PLANNED | ENQUEUED | SENT | MANUAL_DONE | SKIPPED | FAILED | UNCERTAIN | CANCELLED
  reason String?                      // paid | dispute | superseded | stale | mailbox_down | suppressed | …
  openCents BigInt; sentAt DateTime?
  createdAt DateTime @default(now()); updatedAt DateTime @updatedAt
  @@unique([receivableId, policyId, stepIndex])
  @@index([userId, unitId, receivableId])
}
```

```ts
// CollectionDto.ts (RC-1)
export const COLLECTION_CHANNELS = ['EMAIL', 'WHATSAPP', 'MANUAL'] as const;
export const COLLECTION_TEMPLATES = ['collection_reminder', 'collection_overdue', 'collection_last_notice'] as const;
export const CollectionStepSchema = z.object({
  offsetDays: z.number().int().min(-30).max(180),
  channel: z.enum(COLLECTION_CHANNELS),
  templateKey: z.enum(COLLECTION_TEMPLATES),
}).strict();
export const SaveCollectionPolicySchema = z.object({
  unitId: z.string(), ifVersion: z.number().int().min(0), active: z.boolean(),
  sendHour: z.number().int().min(8).max(17),
  steps: z.array(CollectionStepSchema).min(1).max(8),
  lateFeeBps: z.number().int().min(0).max(200), lateFeeInContract: z.boolean(),
  interestMode: z.enum(['NONE', 'LEGAL']),
}).strict()
  .refine(ascendingWithGap3, { message: 'collection_steps_order' })       // crescente; ≥ 3 dias entre passos
  .refine(reminderBeforeDue, { message: 'collection_template_mismatch' }); // reminder só com offset < 0, e vice-versa
export const CompleteTaskSchema = z.object({
  outcome: z.enum(['CONTACTED', 'NO_ANSWER', 'PROMISED', 'OTHER']), note: z.string().max(500).optional(),
}).strict();
export const CustomerStandingSchema = z.object({
  counterpartyId: z.string(), overdueCents: z.number().int(), oldestDueDate: DateOnly.nullable(),
  maxDaysLate: z.number().int(), openTitles: z.number().int(),
}).strict();
// erros 400: collection_steps_order · collection_template_mismatch · collection_channel_unavailable
//            collection_notice_not_todo · 409: collection_policy_version_conflict
```

| Rota (`/api/collection`, só dono) | Faz | Corpo |
|---|---|---|
| `GET /policy?unitId=` | política viva ou `null` | — |
| `PUT /policy` | salva (RC-8) | `SaveCollectionPolicySchema` |
| `GET /preview?unitId=` | o que sairia agora, sem gravar | — |
| `GET /notices?unitId=&day=&status=&cursor=` | avisos e tarefas, 50 por página | — |
| `POST /notices/:id/done` | conclui tarefa | `CompleteTaskSchema` |
| `GET /receivables/:id/events` | histórico do título | — |
| `GET /standing?unitId=&counterpartyId=` | situação do cliente | — |

```ts
// Pedido ao BotAdmin (RC-29; proposta, molde H13). O Luminaris publica; o BotAdmin escreve e envia.
// PUT /integration/v1/collection-notices/by-key/:key
//   { customerKey: Key, kind: 'reminder'|'overdue'|'last_notice', locale: 'pt'|'en',
//     unit: { name, taxId, address }, items: { description, dueDate, openCents }[] /* ≤ 10 */, moreCount: int,
//     totalCents: int, lateFeeCents?: int, legalInterestNote: boolean }
//   → 200 { id, status: 'accepted' } | 200 { status: 'rejected', reason: 'no_contact'|'opted_out'|'no_template' }
//   mesma chave e mesmo corpo: devolve o que já existe, sem segundo envio
// DELETE /integration/v1/collection-notices/by-key/:key → { cancelled: boolean }
// GET /integration/v1/collection-notices/changes?cursor= → { items: { key, status: 'sent'|'delivered'|'failed'|'opted_out', at }[], nextCursor }
// Do lado de lá: modelo aprovado na Meta, janela de horário, opt-out e limite por contato.
```

### Testes-guarda que falhariam hoje

Nenhum existe. Em `server/src/features/accounting/__tests__/collection/`: `collectionDto.snapshot`,
`collectionSchedule` (5, 22, 23), `collectionText` (6 a 8), `collectionRun.acceptance` (1, 32 a 34),
`collectionPlan.integration` (4, 13, 14, 17, 18, 25, 26, 28), `collectionDelivery.integration` (2, 3, 9, 11, 12, 15,
16, 19 a 21, 27, 29 a 31), `collectionParalelo.integration` (10, 24). Em `server/src/jobs/__tests__/`:
`collectionScheduler` (35). Em `my-app/__tests__/accounting/collection/`: os itens de tela.

## Fases

| PR | Itens | Testa-se junto porque | A revisão deve provar | Handoff |
|---|---|---|---|---|
| RC-PR-0 | RC-1 a RC-4 | é contrato e conta de dia | critérios 5 a 8, 23, 33 (parte do DTO); `npx jest src/features/accounting/__tests__/collection/collectionSchedule.test.ts src/features/accounting/__tests__/collection/collectionText.test.ts --selectProjects unit`; invariantes: nenhuma leitura do fuso do processo; multa em inteiro, sem `float`; nenhum número de juros no texto; nenhum model, rota ou serviço | fecha ao abrir o PR |
| RC-PR-1 | RC-5 a RC-9 | política só se prova com o dado e a versão | critérios 33, 34 (serviço); `npx jest src/features/accounting/__tests__/collection/collectionPolicy.integration.test.ts --runInBand`; invariantes: migration só cria tabela; uma linha `live` por unidade; nenhum campo de e-mail ou telefone nas 4 tabelas; sem rota | fecha ao abrir o PR |
| RC-PR-2 | RC-10 a RC-13 | escolher título, passo e canal é uma decisão só | critérios 4, 13 (plano), 14, 16 a 18, 24 a 26, 28; `npx jest src/features/accounting/__tests__/collection/collectionPlan.integration.test.ts --runInBand`; invariantes: nenhum evento para título não cobrável; passo fora de `[hoje − 2, hoje]` nunca `PLANNED`; nenhuma mensagem criada; agendador **não** ligado | fecha ao abrir o PR |
| RC-PR-3 | RC-14 a RC-19 | entregar e fechar só se provam com a porta e o agendador | critérios 1 a 3, 9 a 12, 13 (entrega), 15, 19 a 22, 27, 29 a 31, 35 e o não funcional (a), (b), (d); `npx jest src/features/accounting/__tests__/collection/collectionDelivery.integration.test.ts src/features/accounting/__tests__/collection/collectionParalelo.integration.test.ts --runInBand`; invariantes: releitura do título e `enqueue` na mesma transação; nada enfileirado com a caixa fora de `CONNECTED`; a régua nunca reenvia; `cancelQueued` só troca `QUEUED` | fecha ao abrir o PR |
| RC-PR-4 | RC-20 a RC-23 | rota, gate e contrato de resposta | critérios 32 a 34 e o não funcional (c); `npx jest src/features/accounting/__tests__/collection/collectionRun.acceptance.test.ts src/middleware/__tests__/tenantMemberGate.inventory.test.ts --runInBand`; invariantes: erro de negócio 400, nunca 401; resposta sem endereço de e-mail; `preview` não grava | fecha ao abrir o PR |
| RC-PR-5 | RC-24 a RC-28 | a tela só se prova inteira | itens de tela; `cd my-app && npx vitest run __tests__/accounting/collection` e build de produção (`withAuth`); invariantes: 4 estados por aba; paridade pt e en | fecha ao abrir o PR |
| RC-PR-6 | RC-29 a RC-32 | o canal só se prova com o simulador do BotAdmin | critérios 36 a 38; `npx jest src/features/accounting/__tests__/collection/collectionWhatsapp.integration.test.ts --runInBand`; invariantes: nenhum texto de mensagem montado do nosso lado; publicação **depois** do commit; mesma chave em toda nova tentativa | fecha ao abrir o PR |

### Fichas prontas

Todas: **Destino** `main` · **Aprovação** revisor independente obrigatório (dinheiro, lei e envio para fora;
RC-PR-1 traz migration).

| PR | Branch | Sobreposição | Dependências | Tamanho | Depois de pronto | Se der errado |
|---|---|---|---|---|---|---|
| RC-PR-0 | `dev/regua-contrato` | conferir a pasta de modelos de e-mail do vizinho | V-PR-1 do recuperar senha (modelos e teste de paridade) | 9 arquivos, ~520 linhas | nada muda para quem usa | reverter o PR |
| RC-PR-1 | `dev/regua-politica` | `schema.prisma`, `lib/factory.ts`, `auditCanonical.ts` | RC-PR-0 | 13 arquivos, ~700 linhas | nada muda; tabelas vazias | reverter; as 4 tabelas ficam vazias e podem ficar |
| RC-PR-2 | `dev/regua-plano` | `accounting/public` | RC-PR-1; PR-1 do estorno (`PaymentDispute`); PR-1 da venda parcelada | 9 arquivos, ~720 linhas | nada muda; sem agendador | reverter o PR |
| RC-PR-3 | `dev/regua-entrega` | `server.ts`, `logEvents.ts`, `config/env.ts`, serviço de e-mail do vizinho | RC-PR-2; EC-PR-3 do e-mail (envio `TENANT`) | 12 arquivos, ~780 linhas | régua desligada por padrão; DevOps conhece `COLLECTION_SCHEDULER_ENABLED` | `COLLECTION_SCHEDULER_ENABLED=false` e reiniciar; depois reverter |
| RC-PR-4 | `dev/regua-rotas` | `routes/index.ts`, `docs.paths.ts`, `tenantMemberGate.ts` | RC-PR-3 | 9 arquivos, ~560 linhas | API disponível ao dono | reverter o PR |
| RC-PR-5 | `dev/regua-tela` | `AccountsReceivablePanel.tsx`, `accounting.json` | RC-PR-4 | 14 arquivos, ~790 linhas | o dono liga a régua pela tela | reverter o PR; a régua segue pela API |
| RC-PR-6 | `dev/regua-whatsapp` | cliente HTTP do BOTADMIN-SYNC | RC-PR-5; código do BOTADMIN-SYNC; porta no BotAdmin | 10 arquivos, ~600 linhas | passo de WhatsApp aceito na política | reverter; política com passo `WHATSAPP` passa a virar tarefa (`not_linked_botadmin`) |

## Forks

Nenhum fork novo. Os herdados estão ratificados:

| Fork | Pergunta | Decisão | Fonte | Status |
|---|---|---|---|---|
| F-VR-12 | canal da régua | e-mail e WhatsApp, este pelo BotAdmin | dono, 22/12: "E-Mail e Whatsapp" | RATIFICADO |
| F-VR-13 | quando reconhecer multa e juros | no recebimento (segundo BRIEF); aqui só o texto | dono, 22/12 | RATIFICADO |
| F-VR-14 | baixa por perda | na régua (segundo BRIEF); aqui nasce a prova | dono, 22/12 | RATIFICADO |
| "Uma mensagem por cliente" | agrupar títulos | sim | consulta acima | RESPONDIDO — D-2026-12-03-ODOO, fonte ERPNext |

### Leituras desta sessão, adotadas por delegação do dono (22/12/2026: "Decide os outros por mim")

- **O nó só fecha com os dois canais** (RC-PR-6). O e-mail não espera o WhatsApp: RC-PR-0 a 5 entregam sozinhos.
- **"Pediu para parar" tira o envio automático, não a cobrança.** O dono não disse isso; é leitura da LGPD art. 18
  § 2º e do bloqueio de endereço que o BRIEF de e-mail já tem. A tarefa para uma pessoa continua.
- **Janela 08:00–18:00, sem domingo, 3 dias entre passos, 8 passos, 1 mensagem por dia:** números da sessão.
- **Teto de 2% para todo cliente**, também pessoa jurídica, até a P-VR-1.
- **O Luminaris publica o aviso e o BotAdmin escreve o WhatsApp.** O roteiro desta rodada diz "a régua entrega o que
  ele precisa ler"; a forma (publicar por chave) é escolha da sessão, pelo molde que o contrato de lá já tem.

## Destino do dado que já existe e como reverter

- **Título que já existe:** não é tocado. Nenhuma coluna nova em `Receivable`. Ao ligar a régua, título vencido há
  mais de 2 dias além de um passo não recebe esse passo (critério 28). Aparece no contador "vencidos sem passo".
- **`EmailMessage`:** ganha linhas de finalidade `COLLECTION_STEP`; a guarda é a do vizinho.
- **Reverter em produção:** desligar a política da unidade (tela ou `PUT /policy` com `active: false`) ou
  `COLLECTION_SCHEDULER_ENABLED=false`. As mensagens `QUEUED` da régua são canceladas no ciclo seguinte. As tabelas
  ficam: `CollectionEvent` é prova e não se apaga.

## Pendente de validação externa

| Id | Ponto | Leitura adotada até a resposta | Quem |
|---|---|---|---|
| L-RC-1 | Aviso de cobrança por WhatsApp a pessoa física: base legal, texto e quem responde pelo opt-out (o BotAdmin envia) | o Luminaris só publica dado; o texto e o opt-out são do BotAdmin; RC-PR-6 não abre sem a resposta | advogado, junto com a fase 0 do BOTADMIN-SYNC |
| L-RC-2 | Cliente que pede para parar de ser cobrado: basta tirar o envio automático? | sim: LGPD art. 7º V e X dispensam consentimento; art. 18 § 2º só dá oposição por descumprimento | advogado, sem travar |
| P-VR-1 | Multa acima de 2% em parcela sem juros | teto 200 para todos | advogado (já aberta) |
| Pedido ao BotAdmin | porta `collection-notices` (contrato acima) | RC-PR-6 espera | time do BotAdmin |

## Insumos ausentes

- **Taxa legal do CC art. 406** (H12): não há fonte no código. Por isso o texto não traz número de juros.
- **Guarda de `EmailMessage`** com o endereço do cliente: pendência do BRIEF de e-mail (L-EMAIL-1).
- **`AccountingView` e o roteamento de `/accounting`:** não li (grau A). O RC-25 confere antes de criar a página.
- **Código do BotAdmin:** não lido. O contrato de RC-29 é proposta.

## Achados fora de escopo

- `L-20261222-181117-1b52`: falta o segundo BRIEF do nó (`BE-INCR-REGUA-MORA-PERDA`).
- `L-20261222-181117-6c0c`: a taxa legal do CC art. 406 não está no `LEGAL-PARAMS`.
- `L-20261222-181118-6e21`: feriado na janela de envio.
- `L-20261222-181118-30b6`: texto livre de cobrança e pausa por promessa de pagamento.
- `L-20261222-181119-81f8`: situação do cliente na tela da venda e no CRM.

## Fora de escopo

- Multa e juros calculados e lançados no recibo; 2ª via emitida pelo passo; baixa por perda e gate do Lucro Real
  (segundo BRIEF, `BE-INCR-REGUA-MORA-PERDA`).
- WhatsApp nativo do Luminaris (decisão de 03/12) e qualquer texto de WhatsApp escrito do nosso lado.
- Texto livre de cobrança, anexo, link de pagamento e SMS.
- Negativação, protesto e cobrança judicial.
- Funcionário operando a régua.
- Bloquear venda de cliente em atraso: a régua só expõe a situação (RC-23); quem decide bloquear é outro nó.
- Aviso ao dono sobre inadimplência: é do [[ALERTAS-ASSINATURAS]].
- Feriado na janela de envio.

## Dependências de merge

- BRIEF de e-mail (`dev/brief-email-conectores`) · antes · este documento cita contratos que ainda não estão na `main`.
- V-PR-1 do recuperar senha (porta, `EmailMessage`, modelos) · antes de RC-PR-0 · os três modelos não têm onde morar.
- EC-PR-3 do e-mail (envio `TENANT`) · antes de RC-PR-3 · `enqueue` responde 400 a todo pedido `TENANT`.
- PR-1 da venda parcelada · antes de RC-PR-2 · sem título de origem venda a régua só alcança título avulso (não
  quebra, mas não prova o caso do salão).
- PR-1 do estorno (`PaymentDispute`) · antes de RC-PR-2 · sem ele o predicado não vê contestação e a régua cobraria
  título contestado.
- Código do BOTADMIN-SYNC e porta `collection-notices` no BotAdmin · antes de RC-PR-6 · não há cliente nem destino.
- RC-PR-0 → 1 → 2 → 3 → 4 → 5 → 6 · nesta ordem · cada um importa o anterior.

## Write-set

- **RC-PR-0:** `server/src/features/accounting/dtos/CollectionDto.ts`,
  `server/src/features/accounting/domain/collection/collectionSchedule.ts`,
  `server/src/features/accounting/domain/collection/collectionText.ts`,
  `server/src/features/email/templates/collection_*.ts`, `server/src/features/accounting/__tests__/collection/**`.
- **RC-PR-1:** `server/prisma/schema.prisma`, `server/prisma/migrations/**`,
  `server/src/features/accounting/models/Collection.model.ts`,
  `server/src/features/accounting/repositories/Collection*Repository.ts`,
  `server/src/features/accounting/policies/CollectionAccessPolicy.ts`,
  `server/src/features/accounting/services/CollectionPolicyService.ts`,
  `server/src/features/accounting/domain/audit/auditCanonical.ts`, `server/src/lib/factory.ts`.
- **RC-PR-2:** `server/src/features/accounting/services/CollectionPlanService.ts`,
  `server/src/features/accounting/services/CollectionChannelResolver.ts`,
  `server/src/features/accounting/public/collection.ts`.
- **RC-PR-3:** `server/src/features/accounting/services/CollectionDeliveryService.ts`,
  `server/src/features/email/services/EmailDeliveryService.ts`, `server/src/jobs/CollectionScheduler.ts`,
  `server/src/server.ts`, `server/src/lib/logEvents.ts`, `server/src/config/env.ts`.
- **RC-PR-4:** `server/src/features/accounting/controllers/CollectionController.ts`,
  `server/src/routes/collection.ts`, `server/src/routes/index.ts`, `server/src/routes/docs.paths.ts`,
  `server/src/middleware/tenantMemberGate.ts`.
- **RC-PR-5:** `my-app/pages/accounting/collection.tsx`, `my-app/features/accounting/components/collection/**`,
  `my-app/lib/services/collection.service.ts`, `my-app/features/accounting/components/AccountsReceivablePanel.tsx`,
  `my-app/public/locales/*/accounting.json`, `my-app/__tests__/accounting/collection/**`.
- **RC-PR-6:** `server/src/features/integration/**` (cliente do BotAdmin),
  `server/src/features/accounting/services/CollectionDeliveryService.ts`, `my-app/features/accounting/components/collection/**`.
- **Choke points (PAR-001):** `schema.prisma`, `lib/factory.ts`, `routes/index.ts`, `routes/docs.paths.ts`,
  `server.ts`, `tenantMemberGate.ts`, `auditCanonical.ts`, `logEvents.ts`.

## Caso adversarial e checagem (OPS-001)

1. **Objetivo sob a letra:** o pedido é "régua de cobrança"; o objetivo é o cliente ser avisado **sem** ser cobrado
   do que não deve. Por isso metade dos critérios é sobre não enviar.
2. **Graus:** cada fato de código tem grau na tabela H. Assumidos: roteamento de `/accounting` e código do BotAdmin.
3. **Caso adversarial tentado:** caixa cai **depois** de a mensagem entrar na fila e o cliente paga na queda. A
   escolha D2 sozinha não cobre (a mensagem já está na porta). Cobre o `cancelQueued` do `closePass` (critério 11);
   foi esse caso que fez a função entrar. Segundo caso: política editada no mesmo dia para forçar reenvio; barra a
   chave única do aviso por cliente, canal e dia (critério 29).
4. **Checagem que teria falhado:** escrevi primeiro que a régua cancelava a mensagem pela porta; a busca por
   `cancel` nos dois BRIEFs mostrou que a função não existe (H10). Virou D1 e RC-14.
5. **Verdade e risco:** nas duas primeiras linhas.

## Frase de `executa`

> executa o BE-INCR-REGUA-COBRANCA, RC-PR-0 a RC-PR-5, na ordem das fases, um PR por fase saindo da `main`, cada um
> depois das dependências da ficha; o RC-PR-6 só depois do código do BOTADMIN-SYNC, da porta no BotAdmin e da
> resposta a L-RC-1
