# BRIEF — régua de cobrança: multa e juros no recebimento, 2ª via e baixa por perda (servidor e tela)

> **Verdade:** hoje o recibo de título só lança o principal (`ReceivableService.ts:1009-1012`); multa e juros só entram
> pela baixa bancária, digitados por uma pessoa, num lançamento à parte (`BankSettlementService.ts:491-514`). Não há
> taxa legal no código, nem 2ª via com valor atualizado, nem baixa por perda. Este BRIEF fecha o nó [[REGUA-COBRANCA]].
> **Risco:** cobrar juros com taxa errada ou de mês sem taxa publicada, cobrar a multa duas vezes em título pago em
> partes, deixar dois boletos vivos do mesmo título e baixar como perda dedutível o que a Lei 9.430 não deixa. Cobrança
> indevida paga volta em dobro (CDC art. 42, par. único). Por isso a conta é refeita depois da trava do título, a taxa
> usada fica gravada no recibo, e sem taxa publicada o sistema recusa calcular em vez de supor.

```
RESUMO PARA O DONO
O QUE MUDA:     ao receber um título vencido, a tela já mostra multa e juros calculados; quem recebe cobra ou dispensa
                com motivo. O passo da régua pode emitir 2ª via (boleto ou Pix) com o valor do dia, cancelando a
                anterior antes. Título sem solução é baixado como perda por uma pessoa, e a baixa se desfaz se o
                cliente pagar depois.
POR QUÊ:        1) você decidiu multa e juros só no recebimento (F-VR-13) e baixa por perda na régua (F-VR-14);
                2) boleto vencido não se paga: sem 2ª via o cliente não tem como quitar; 3) no Lucro Real a perda só
                reduz imposto dentro das faixas da Lei 9.430.
VALE PARA:      só o dono da conta. Multa só se a política da unidade, na data do vencimento, dizia que o contrato a
                prevê; teto de 2%. Juros só pela taxa legal (Selic menos inflação, número do Banco Central).
COMO FICA:      R$ 300,00 vencidos há 40 dias: a tela mostra multa R$ 6,00 e juros R$ 2,07; total R$ 308,07. Pagou
                R$ 150,00: juros e multa saem primeiro, R$ 141,93 abatem o título. Baixa por perda: o título sai do
                contas a receber e entra em "Perdas com Créditos de Clientes".
CUSTO E RISCO:  7 PRs, todos com revisão independente; 1 deles espera o contador. 1 tabela legal nova (taxa do mês),
                publicada por você todo mês: sem ela não se calculam juros (dá para receber dispensando os juros).
JÁ DECIDIDO:    F-VR-13 e F-VR-14 (22/12). Regras de como o ERPNext cobra e dispensa: consulta abaixo.
VOCÊ DECIDE:    nada. Vão ao contador 3 perguntas (C-RM-1 a 3); só a C-RM-1 trava um PR (o RM-PR-6).
```

## Contexto

Nó: [[REGUA-COBRANCA]] (régua F, F2), segunda e última parte. A primeira é o
[`BE-INCR-REGUA-COBRANCA`](BE-INCR-REGUA-COBRANCA-brief.md) ("o vizinho"): **este BRIEF usa a política, os passos, o
evento, o aviso e a tela dele; não cria régua nova.** Desenho de origem:
[`PRE-ADR-VENDA-RECEBIVEL`](../adr/PRE-ADR-VENDA-RECEBIVEL.md) §7, §10 e §11.
Graus: **V** = li nesta sessão · **I** = inferido do que li · **A** = assumido, não lido.

### Contexto fixo (formulário da `sessao-planejamento`)

- **Item a planejar:** nó `REGUA-COBRANCA` (`docs/plano/nos/REGUA-COBRANCA.md`), parte "mora, 2ª via e perda"
  (lacuna `L-20261222-181117-1b52`).
- **Autorização:** campo `autorizacao` do nó. Dono, chat, 22/12/2026, questionário: "Aceitar as recomendações, com
  reconferência (Recomendado)" e "Plano agora, código depois (Recomendado)". Ratifica F-VR-13 e F-VR-14. Cobre a nota e
  o BRIEF. **Cobre exatamente o item?** Sim: planejar. **Não é `executa`.**
- **Insumos lidos:** o PRE-ADR §7, §10 e §11; o vizinho; o código da tabela H; por `git show`, os BRIEFs do estorno, do
  pagamento misto, da tesouraria, do fechamento e da conciliação de adquirente; o `BE-INCR-SIMPLES-CGSN-196-brief.md`;
  o dossiê legal `regua-mora` (abaixo).
- **Base:** a branch nasce de `origin/dev/brief-regua@6387826ed`, que não está na `main`. O PR só abre depois.
- **Vizinhos:** [[VENDA-PARCELADA]] (título com `originType` e `originRef`), [[ESTORNO-PAGAMENTO]] (cria a `4.8` e a
  `PaymentDispute`), [[PAGAMENTO-MISTO]], [[LEGAL-PARAMS]] (tabela de plataforma), [[F5]] (cobrança no provedor), [[F7]]
  (baixa bancária), `TESOURARIA` e `CONC-ADQUIRENTE` (BRIEFs em `origin/dev/brief-tesouraria` e
  `origin/dev/brief-conc-adquirente`).

### O que existe hoje

| # | Fato | Onde | Grau |
|---|---|---|---|
| H1 | O recibo trava o título com troca condicional (`OPEN`/`PARTIALLY_RECEIVED` → `RECEIVING`, somando o valor), cria a linha do recibo, lança e fecha. Falha antes do lançamento desfaz a trava; depois, quem fecha é o `reconcileReceivables` | `accounting/services/ReceivableService.ts:316-392, 623-720` | V |
| H2 | O lançamento do recibo tem 2 linhas: débito no meio, crédito em `1.1.2.03`. A retomada **refaz o lançamento a partir da linha gravada** | `ReceivableService.ts:994-1038`; `fixtures/ChartOfAccountsFixture.ts:249` | V |
| H3 | Meios de recibo de título: `Cash`, `Pix`, `TED`, `Boleto` e `ProviderBalance`. **Cartão não é meio de recibo de título** | `accounting/models/Receivable.model.ts:88-109` | V |
| H4 | Há baixa sem dinheiro pelo mesmo caminho: `kind` `DISCOUNT`, `SPLIT_IBS_CBS`, `WITHHOLDING`; a conta de débito vai em `debitAccountId` | `models/BankSettlement.model.ts:71`; `ReceivableService.ts:278, 308-338`; `schema.prisma` (`ReceivableReceipt.kind`) | V |
| H5 | `RegisterReceiptSchema` é `.strict()`: `unitId`, `method`, `receivedAt`, `amountCents`, `withholdings` | `accounting/dtos/ReceivableDto.ts:91-99` | V |
| H6 | A baixa bancária trata o que veio a mais do título como encargo: uma classe só (`JUROS_MORA` ou `MULTA_MORA`), escolhida por uma pessoa, lançada em `bank.charge` (D banco / C `3.5.1` ou `3.5.2`), fora do recibo | `BankSettlement.model.ts:58-65, 110-112`; `BankSettlementService.ts:300-316, 447-514` | V |
| H7 | `3.5.1 Juros de Mora Recebidos`, `3.5.2 Multas de Mora Recebidas` e `4.3.3` existem no plano padrão; `4.8` não existe e nasce no PR-0 do estorno | `ChartOfAccountsFixture.ts:103-104, 117, 287-292`; `origin/dev/brief-estorno-pagamento:docs/accounting/BE-INCR-ESTORNO-PAGAMENTO-brief.md:82-83` | V |
| H8 | Cobrança do F5: valor = saldo aberto; **uma viva por título** (índice parcial); cancelar só `PENDING`, e se o provedor recusa aplica o estado real (pode ser `PAID`); boleto vence em 3 dias úteis e Pix em 24 h por padrão; `EXPIRED` é terminal | `accounting/services/CollectionChargeService.ts:160-215, 217-252, 682`; `models/CollectionCharge.model.ts:30-48` | V |
| H9 | Coeficiente de lei mora em `LegalParameter` (tabela de plataforma, `DRAFT`/`PUBLISHED`, com `fonte` e vigência). Só `PLATFORM_ADMIN` publica. Já há taxa mensal lida assim: a TJLP, com falta de linha = 400 `PARAMETRO_LEGAL_AUSENTE` | `schema.prisma` (`LegalParameter`); `legalParameters/policies/LegalParameterPolicy.ts:12-14`; `accounting/paises/br/legalParameters/tributos.ts:124-131`; `services/InterestOnEquityService.ts:461-463` | V |
| H10 | O código já busca um índice no Banco Central sozinho: a PTAX (cliente HTTP, agendador, alerta `ALT-012`). Não busca Selic nem taxa legal | `features/fx/adapters/BcbPtaxClient.ts:12-30`; `jobs/PtaxRateScheduler.ts`; buscas `selic`, `taxa_legal`, `406` em `server/src`: só comentário do IRPJ | V |
| H11 | Dia útil: `ehDiaUtil(data, feriados)` lê `FERIADO_NACIONAL`; feriado local existe em tabela, mas a função não o lê | `accounting/models/profitDistribution.ts:106-111`; `paises/br/legalParameters/calendario.ts:11-30` | V |
| H12 | Regime da empresa: `regime` = `MEI`, `SIMPLES`, `PRESUMIDO`, `REAL` | `schema.prisma:1924` | V |
| H13 | A base de PIS e Cofins de hoje soma só receita de serviço (`3.1`) e de revenda (`3.3`) | `accounting/models/assessmentInput.ts:241-261` | I |
| H14 | No Simples, de 2027 em diante, juros e multa de mora entram na receita bruta (F-196-3 (a), ratificado em 26/11). O item que grava isso só olha a baixa bancária e **não tem código** | `BE-INCR-SIMPLES-CGSN-196-brief.md:112, 189-193, 292-293, 352`; busca `ENCARGO_MORA` em `server/src`: vazia | V |
| H15 | `receivables`, `collection-charges` e `legal-parameters` estão na lista só do dono | `server/src/middleware/tenantMemberGate.ts:12, 25, 33, 71, 92` | V |
| H16 | A política do vizinho tem `lateFeeBps` (0 a 200), `lateFeeInContract`, `interestMode` (`NONE`, `LEGAL`) e passos sem `reissueCharge`; editar cria outra linha | vizinho, linhas 427-436, 477-490 e escolha 16 | V |
| H17 | Nada do vizinho, do estorno nem da venda parcelada tem código (`prs: []`) | frontmatter dos nós | V |

### Lei lida (dossiê `regua-mora`, acervo `ctresb/leis`, cópias de 13/10/2026; Resolução do CMN lida no site do Banco Central em 22/12)

| Ponto | Norma | O que o desenho faz |
|---|---|---|
| Mora de pleno direito no vencimento; sem culpa do devedor não há mora | CC arts. 394, 396 e 397 | conta a partir do vencimento; **sem carência**; a pessoa pode dispensar |
| Juros não convencionados = taxa legal = Selic menos o índice do art. 389 | CC art. 406, caput e § 1º (Lei 14.905/2024) | `interestMode = LEGAL`; taxa fixa fica fora (P-VR-2) |
| Quem define a conta e quem divulga | CC art. 406, § 2º; Res. CMN 5.171/2024, arts. 2º e 8º | taxa **mensal, com 6 casas**, divulgada pelo Banco Central; entra na tabela `TAXA_LEGAL` |
| Taxa negativa vale zero no período | CC art. 406, § 3º | a linha do mês guarda 0 e o número divulgado no texto |
| Juros simples; fração do mês = taxa do mês ÷ dias corridos do mês × dias | Res. CMN 5.171/2024, art. 6º e par. único | conta por fatia de mês; nunca juro sobre juro |
| Multa de mora até 2% do valor da prestação | CDC art. 52, § 1º | `lateFeeBps` ≤ 200; multa **uma vez por título**, sobre o que estava aberto no vencimento |
| Havendo capital e juros, o pagamento quita primeiro os juros, "salvo estipulação em contrário, ou se o credor passar a quitação por conta do capital" | CC art. 354 | pagamento parcial: juros, depois multa, depois principal. A multa não está no artigo: a ordem dela é leitura da sessão. Dispensar é o credor quitando por conta do capital |
| Vencimento em feriado prorroga ao dia útil seguinte | CC art. 132, § 1º | pago até o 1º dia útil depois de vencimento em sábado, domingo ou feriado nacional: sem mora. Sábado e domingo são leitura da sessão (a Lei 7.089/1983 diz o mesmo, mas só para banco) |
| Perda dedutível no Lucro Real, contrato inadimplido desde 08/10/2014, sem garantia: até R$ 15 mil por operação, vencido há mais de 6 meses; de R$ 15 mil a R$ 100 mil, mais de 1 ano, "mantida a cobrança administrativa"; acima, só com ação judicial | Lei 9.430/1996, art. 9º, § 7º, II | faixa (a) neste BRIEF; faixas (b) e (c) recusam até o RM-PR-6 |
| Parcelas com vencimento antecipado: o limite olha o total da operação | Lei 9.430, art. 9º, § 2º | soma sempre os títulos da mesma venda (leitura mais dura) |
| Não deduz perda com sócio, administrador, controlada ou parente até o 3º grau | Lei 9.430, art. 9º, § 6º | quem baixa declara `relatedParty`; no Lucro Real, recusa |
| Registro: débito em resultado e crédito **na conta do crédito só na faixa (a)**; nas demais, em **conta redutora**, baixada depois de 5 anos | Lei 9.430, art. 10, I, II e § 4º | o PRE-ADR §7 só previa o crédito direto. A conta redutora é o RM-PR-6 (C-RM-1) |
| Crédito deduzido e recuperado volta ao lucro real | Lei 9.430, art. 12 | recuperar = desfazer a baixa na data em que o cliente paga, e receber |
| Receita bruta do Simples | LC 123, art. 3º, § 1º; Res. CGSN 196 pelo F-196-3 (H14, não reli a resolução) | o recibo expõe a mora recebida para o Simples ler (RM-12) |
| PIS e Cofins cumulativos sobre a receita bruta; não cumulativos a 0,65% e 4% sobre receita financeira; "demais receitas" somam inteiras ao lucro presumido | Lei 9.718, arts. 2º e 3º; Decreto 8.426/2015, art. 1º; Lei 9.430, art. 25, II | **este BRIEF não muda apuração**: lança em `3.5.1` e `3.5.2`, como a baixa bancária já faz. O que a apuração faz com `3.5` vai ao contador (C-RM-3) |

A lei não diz a ordem da multa na imputação, nem o que fazer quando o pagamento não cobre os encargos. Essas duas são
escolhas (9 e 10). CC, CDC, Lei 9.430 e Lei 9.718: texto compilado, sem alerta. LC 123: o acervo avisa que não traz a
LC 238/2026; o § 1º do art. 3º não é tocado por ela (I). Lei 14.905, Lei 7.089 e Decreto 8.426: publicação original.
Dossiê e links oficiais: `scratchpad/dossies-docs/regua-mora/pesquisas-legais/regua-mora/` (fora do commit). Resolução
CMN 5.171: <https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20CMN&numero=5171>
(situação "não revogada" na resposta do site).

### Consulta aos ERPs (skill `consulta-odoo`, feita pela sessão)

**Dúvida:** (1) os juros incidem sobre o saldo aberto ou sobre o valor original? (2) dispensar juros e multa lança
desconto ou só deixa de cobrar? (3) existe carência antes dos juros? (4) como se baixa título como perda e o que
acontece se o cliente paga depois?
**Fonte:** ERPNext, porque o Odoo não responde: não há juros, multa nem perda de crédito no Community 20.0.
**Regra adotada (D-2026-12-03-ODOO, fonte ERPNext):** (1) juros **sobre o que está aberto**, por dia de atraso, juros
simples; o pagamento debita o banco pelo total e credita o título pelo principal e uma receita pelos encargos, num
lançamento só. (2) dispensar **não lança nada**: resolver a cobrança à mão abre mão dos juros.
**Sem resposta:** (3) nenhum dos dois trata carência. Não vira fork: a lei responde (CC art. 397, mora no vencimento).
(4) a parte de produto ficou sem resposta útil; a regra vem da lei (Lei 9.430, arts. 9º a 12).
**Contexto (não é regra):** (4) no ERPNext a baixa é um lançamento do tipo "Write Off Entry" que puxa as faturas
abertas e as zera contra uma conta de perda; não achei tratamento para o pagamento posterior. No Odoo, o assistente de
pagamento só trata a diferença de um pagamento que está sendo feito. A taxa do ERPNext é fixa e anual, e há tarifa
fixa de cobrança; a nossa taxa vem da lei brasileira.
**Opções configuráveis:** tipo de cobrança com taxa de juros e tarifa (`Dunning Type`); conta de perda padrão da empresa.
**Onde vi:** `frappe/erpnext@d227589` (version-16) — `accounts/doctype/dunning/dunning.py:3-12, 284-289, 595-597`;
`accounts/doctype/journal_entry/journal_entry.py:1322-1358`; `sales_invoice.py:1593-1597`. `odoo/odoo@b90af5a` (20.0)
— `addons/account/wizard/account_payment_register.py:1391` e a tela do assistente, linhas 77-102.
**Busca negativa:** Odoo, `arvore` com `bad_debt|write_off|late_fee|interest|grace`: 2 de 52 478 caminhos, nenhum do
assunto; `varrer` em `addons/account/(models|wizard)`, 86 arquivos, `bad_debt|grace|late_(fee|interest)|interest`: 3
ocorrências, nenhuma do assunto. ERPNext, `grace` nos 59 arquivos baixados de `dunning*`, `overdue_payment`,
`sales_invoice`, `journal_entry`, `payment_entry` e `accounts_settings`: 0.
**Configurações e ligações varridas:** `accounts_settings` (na varredura acima); `dunning.js` e
`payment_entry.js` só contados; `hooks.py` não varri nesta consulta (o vizinho varreu: nada de cobrança na agenda).
**Não olhei:** `Payment Entry Deduction` por dentro, o relatório de contas a receber, os testes. Código da OCA não é
coberto.
**No Luminaris:** "fatura" = `Receivable`; "pagamento" = `ReceivableReceipt`. A regra (1) é a base da escolha 4 e
confirma o F-VR-13 (linhas de mora no lançamento do recibo). A regra (2) é a escolha 11. Diferença nossa: a multa é
percentual com teto (CDC), não tarifa fixa. `RESPONDIDO — D-2026-12-03-ODOO, fonte ERPNext` para (1) e (2).

## Onde o contrato do vizinho não serve

| # | Contrato | Por que não serve | O que este BRIEF faz |
|---|---|---|---|
| D1 | PRE-ADR §7: "Receipt DTO ganha `lateFeeCents`, `lateInterestCents` (calculados pelo serviço)" | o lançamento é refeito a partir da linha gravada (H2): valor só no pedido se perde na retomada | os dois valores viram **colunas do recibo**, com a memória da conta (RM-6) |
| D2 | F-VR-13: "reusar as classes de encargo da baixa bancária" | a baixa bancária lança o encargo fora do recibo, com uma classe só (H6): o mesmo fato teria duas casas e dois estornos | para título a receber, o encargo passa a ir **pelo recibo**, nos dois caminhos (RM-13); `bank.charge` segue para contas a pagar e para o que já foi lançado |
| D3 | PRE-ADR §7: perda com `sourceId = receivableId` | um título pode ser baixado, ter a baixa desfeita e ser baixado de novo; a chave por título só aceita um lançamento | a baixa é um recibo sem dinheiro (`kind = WRITE_OFF`, molde H4) e a chave é o id dele: `ar.writeoff` / `receiptId` |
| D4 | PRE-ADR §7: "crédito na conta do crédito (art. 10)" | só vale na faixa (a); as outras pedem conta redutora (art. 10, II) | faixa (a) aqui; o resto no RM-PR-6 |
| D5 | Vizinho: política sem data de fim (H16) | multa pela política **do dia do vencimento** precisa saber quando cada versão valeu | a migration deste BRIEF acrescenta `closedAt` à política; o RC-8 do vizinho passa a gravá-lo (RM-5) |
| D6 | Vizinho: passo sem `reissueCharge`; modelo de e-mail sem dado de pagamento | o PRE-ADR §7 item 3 manda o passo poder emitir a 2ª via | o passo ganha `reissueCharge`; o modelo `collection_overdue` ganha um bloco fixo com a linha digitável ou o Pix copia-e-cola (RM-21) |

## Escolhas tomadas (rotina; a sessão decidiu e declara)

1. **De onde vem a taxa legal:** tabela de plataforma `TAXA_LEGAL` no `LegalParameter`, uma linha por mês
   (`chave = AAAA-MM`), `valorInt` = taxa mensal em milionésimos de ponto percentual (0,601234% = 601234; divisor 10⁸),
   `valorTexto` = o número como o Banco Central divulgou, `fonte` obrigatória. É o molde da TJLP (H9). **Não há
   integração nova.** Buscar sozinho no Banco Central, pelo molde da PTAX (H10), é lacuna registrada.
2. **Quem atualiza:** o `PLATFORM_ADMIN`, uma vez por mês, pela tela de parâmetros legais que já existe. A taxa do mês
   `m` usa dados do mês `m − 1` (Res. CMN 5.171, art. 2º): dá para publicar no começo do mês.
3. **Mês sem taxa publicada:** a conta dos juros devolve `PARAMETRO_LEGAL_AUSENTE` com os meses que faltam. Não se usa
   a taxa do mês anterior nem zero. Quem recebe pode dispensar os juros com o motivo `RATE_MISSING` e receber o resto.
4. **Juros:** simples, sobre o **principal aberto**, por fatia de mês, do dia seguinte ao início até o dia do
   pagamento. Início = vencimento, ou o dia do último recibo ativo posterior ao vencimento (cada recibo quita ou
   dispensa os juros até o seu dia). Um arredondamento só, no total, meio para cima, em centavos inteiros (`BigInt`).
5. **Dia do pagamento = `receivedAt`** (o dia em que o dinheiro entrou, não o do clique; `schema.prisma`,
   `ReceivableReceipt.receivedAt`). Pagamento identificado depois conta a mora até o dia em que entrou.
6. **Multa:** uma vez por título: `round(aberto no vencimento × lateFeeBps / 10 000)`. É cobrada ou dispensada no
   primeiro recibo depois do vencimento. Recibo cancelado devolve a multa ao estado "não quitada".
7. **Política que vale:** a versão viva **no dia do vencimento** (D5). Título vencido antes de a unidade ter política,
   ou com `lateFeeInContract = false`, não tem multa; com `interestMode = NONE`, não tem juros. Política nova não
   alcança título já vencido. Leitura da sessão: é o mais perto de "o que o contrato dizia" que o dado permite.
8. **Dia não útil:** vencimento em sábado, domingo ou feriado nacional, pago até o 1º dia útil seguinte: mora zero.
   Pago depois: conta do vencimento original. Feriado local não entra (H11; lacuna).
9. **Ordem no pagamento parcial:** juros, multa, principal (CC art. 354 e leitura da sessão para a multa).
10. **Pagamento que não cobre os encargos:** recusa 400 `receipt_below_mora`. Ou a pessoa dispensa a diferença, ou
    recebe mais. Não fica encargo "a cobrar depois": não há saldo de mora guardado nem juro sobre juro.
11. **Dispensa:** multa, juros ou os dois, sempre inteiros, com motivo de lista (`GOODWILL`, `DISPUTE`,
    `RATE_MISSING`, `OTHER`) e nota opcional. **Nada é lançado** (regra do ERPNext e PRE-ADR §7). Fica na memória do
    recibo e na trilha. Só o dono alcança a rota (H15).
12. **A mora é sempre explícita no pedido.** Título com mora devida e pedido sem o bloco `mora`: 400 `mora_required`.
    A tela manda o que mostrou; o servidor refaz a conta **depois da trava** e, se diferir, desfaz e responde 409
    `mora_quote_changed`. Sem política, ou sem atraso, o bloco é dispensado e o recibo é o de hoje.
13. **Título reaberto por contestação perdida:** os juros contam do dia em que a contestação fechou, não do vencimento;
    a multa não é cobrada de novo (leitura da sessão, §9).
14. **2ª via:** valor = saldo aberto + multa + juros **até o dia da emissão**. Quem paga dentro da validade paga esse
    valor; os dias até o pagamento não são cobrados. Prazo padrão do F5 (H8). A anterior é cancelada antes; se o
    provedor disser que ela foi paga, não se emite outra.
15. **2ª via sozinha só reemite:** o passo com `reissueCharge` copia o tipo e o pagador da última cobrança do título.
    Título que nunca teve cobrança vira tarefa "emitir 2ª via" para uma pessoa.
16. **Baixa por perda é ato de pessoa**, com motivo. A régua só lista candidatos. Baixa o saldo aberto inteiro.
17. **Fora do Lucro Real** a baixa pede só título vencido e motivo (não há efeito no imposto: PRE-ADR §7). **No Lucro
    Real** vale o portão da tabela de lei; fora da faixa (a), recusa.
18. **Recuperação:** desfazer a baixa na data em que o cliente pagou (estorno do `ar.writeoff`, período aberto) e
    receber pelo caminho normal, com a mora devida ou dispensada. São dois atos; entre eles o título é só um título
    aberto e vencido. Não há conta de receita nova (C-RM-2).
19. **Título baixado fica `RECEIVED`** com `writtenOffCents > 0`. As telas mostram "baixado como perda". A régua não o
    cobra (o predicado do vizinho já exclui `RECEIVED`).
20. **Nenhuma rota nova de família nova:** tudo entra em `/api/receivables` e `/api/collection`, só do dono (H15). O
    funcionário continua sem alcançar.

## Checklist numerado (um commit por item, id no título)

### RM-PR-0 — contrato (DTO, funções puras, formato da tabela)

- **RM-1.** Formato `TAXA_LEGAL` no registro de formatos do país (`paises/br/legalParameters/`) e na lista
  `legalTables.ts`: `chave` `AAAA-MM`, sem discriminador, `valorInt` ≥ 0, `valorTexto` número com 6 casas (aceita
  negativo), vigência do 1º ao último dia do mês. `valorTexto` negativo exige `valorInt = 0` (CC art. 406, § 3º).
- **RM-2.** `domain/collection/moraCalc.ts`, puro: `lateFee`, `interestSlices`, `interest`, `applyPayment`
  (ordem da escolha 9) e `effectiveDueDay` (escolha 8, com `ehDiaUtil`). Entrada e saída em centavos `bigint`.
- **RM-3.** `domain/collection/writeOffRule.ts`, puro: `writeOffEligibility(regime, títulos da operação, dia,
  relatedParty)` → `ALLOWED`, `NOT_YET` (com `eligibleOn`), `NEEDS_CONTRA_ACCOUNT`, `RELATED_PARTY`, `NOT_OVERDUE`.
  Limites em constantes com a citação do artigo. "Mais de seis meses" pelo CC art. 132, § 3º (mesmo dia do 6º mês).
- **RM-4.** DTOs: `MoraSchema`, `MoraQuoteSchema`, `WriteOffSchema`, `ReissueChargeSchema`; `RegisterReceiptSchema`
  ganha `mora` opcional; `CollectionStepSchema` ganha `reissueCharge` (padrão `false`; só com `offsetDays > 0`).
  Snapshot de shape e OpenAPI atualizados.
- **RM-5.** Emenda ao contrato do vizinho, declarada: `CollectionPolicy.closedAt` e a função pura
  `policyAt(versões, dia)`. Se o RC-PR-1 ainda não tiver saído, o campo entra nele; senão, na migration do RM-PR-1.

### RM-PR-1 — mora no recibo (servidor)

- **RM-6.** Migration aditiva, com prólogo defensivo: `ReceivableReceipt` ganha `lateFeeCents`, `interestCents`
  (`BigInt`, padrão 0) e `moraCalcJson` (texto, nulo). `amountCents` continua sendo **só o que abate o título**.
- **RM-7.** `ReceivableMoraService.quote(scope, receivableId, receivedAt, cashCents?)`: lê título, recibos, a política
  do dia do vencimento, as disputas perdidas e a fotografia de `TAXA_LEGAL` e `FERIADO_NACIONAL`; devolve multa,
  juros, fatias, o que falta de taxa e, com `cashCents`, a divisão da escolha 9. Não grava.
- **RM-8.** `registerReceipt` com mora: ordem **trava → refaz a conta → compara com o pedido → grava o recibo com as
  colunas e a memória → lança → fecha**. Divergência ou `receipt_below_mora` depois da trava: desfaz a trava
  (`revertClaim`) e responde. `mora_required` é checado antes da trava e de novo depois dela.
- **RM-9.** Lançamento: `buildReceiptInput` **e** `buildReceiptInputFromRow` montam as linhas a partir das colunas:
  débito no meio pelo total; crédito em `1.1.2.03` pelo principal, em `3.5.2` pela multa e em `3.5.1` pelos juros
  (linha só quando > 0). Os dois construtores passam a ser um só, lendo a linha.
- **RM-10.** Cancelar o recibo: o estorno já desfaz o lançamento inteiro. O item prova que multa e juros saem junto
  e que a multa volta a ser devida no recibo seguinte. Nada novo no serviço além do teste e da trilha.
- **RM-11.** Rota `GET /api/receivables/:id/mora-quote?unitId=&receivedAt=&cashCents=`; trilha
  `receivable.mora_charged` e `receivable.mora_waived` na allowlist do `auditCanonical.ts`, já com os dois do RM-27
  (evento fora da lista lança erro, `:503-506`); `docs.paths.ts`.
- **RM-12.** `accounting/public/collection.ts` ganha `listMoraReceived(scope, de, até)`: recibos ativos com multa ou
  juros, por dia de recebimento. É o que o item 8 do `BE-INCR-SIMPLES-CGSN-196` precisa ler (H14). Só leitura.

### RM-PR-2 — baixa bancária passa a mora pelo recibo

- **RM-13.** Em título a receber, o que veio a mais vai no recibo: a confirmação aceita `moraSplit { lateFeeCents,
  interestCents }` com soma igual ao encargo do item. O `chargeKind` de hoje continua aceito e vira a divisão com
  tudo numa classe. O serviço chama `registerReceipt` com a divisão **informada** (fonte `INFORMED`, sem refazer a
  conta) e não lança `bank.charge`.
- **RM-14.** Item em andamento na troca: se `settlementId` já existe e o recibo não tem mora, segue o caminho antigo
  (`bank.charge`). Item novo nunca tem os dois. Desfazer a baixa: recibo com mora → só cancela o recibo.
- **RM-15.** Cobrança do provedor com divisão gravada (RM-17) e valor a mais igual à soma dela: a proposta já vem com
  a divisão (fonte `CHARGE`), sem pergunta. Diferente disso: a pessoa informa.
- **RM-16.** Varredura de classe: todo lugar que lê `chargeEntryId`, `bank.charge` ou `chargeKind` do lado a receber
  (`BankSettlementService`, a visão do item, a tela da baixa, o `reconcile`), com a lista no corpo do PR.

### RM-PR-3 — 2ª via

- **RM-17.** Migration: `CollectionCharge` ganha `principalCents`, `lateFeeCents`, `interestCents`, `moraCalcJson`,
  `reissuedFromId` e `originKey` (única por escopo, nula nas antigas). `amountCents` = soma dos três.
- **RM-18.** `CollectionChargeService.reissue(scope, receivableId, { originKey })`: (1) lê a cobrança viva ou a última;
  (2) se viva `PENDING`, cancela no provedor pelo caminho de hoje; provedor diz `PAID` → para, devolve
  `charge_already_paid`; `CREATING` → 409 `charge_in_progress`; (3) com nenhuma viva, cria a nova com a mora do dia
  (RM-7) na transação que já checa "uma viva por título"; `originKey` repetida devolve a que existe.
- **RM-19.** Rota `POST /api/receivables/:id/charges/reissue` (dono). O `create` de hoje, em título com mora devida,
  passa a exigir `mora` explícita, como o recibo (escolha 12).
- **RM-20.** O passo com `reissueCharge`: no `deliver` do vizinho, antes de enfileirar, chama `reissue` com
  `originKey = reissue:<eventId>`. Sem cobrança anterior, sem conta de provedor ativa ou erro do provedor: o aviso
  sai sem o bloco de pagamento e nasce a tarefa `MANUAL` "emitir 2ª via", com o motivo.
- **RM-21.** O modelo `collection_overdue` ganha o bloco fixo de pagamento (valor, validade, linha digitável ou Pix
  copia-e-cola), em pt e en. Sem texto livre. O bloco só entra se a cobrança é `PENDING` na transação do envio.
- **RM-22.** `CollectionEvent` ganha `chargeId` (nulo). Título recebido: a cobrança viva da 2ª via é cancelada no
  `closePass`, pelo caminho de hoje; falha vira log e nova tentativa no ciclo seguinte.

### RM-PR-4 — baixa por perda (faixa a)

- **RM-23.** Migration: `Receivable.writtenOffCents` (`BigInt`, padrão 0). `WRITE_OFF` entra em `SETTLEMENT_KINDS`.
  Constante `PERDAS_CREDITOS_CODE = '4.8'` (a conta é do PR-0 do estorno; se ele não estiver na `main`, este PR para).
- **RM-24.** `ReceivableWriteOffService.writeOff(scope, id, dto)`: leituras (título, operação, regime, disputa aberta,
  cobrança viva) → `writeOffEligibility` → cancela a cobrança viva → recibo sem dinheiro pelo molde H4
  (`kind = WRITE_OFF`, `debitAccountId` = conta `4.8`, valor = saldo aberto) → lançamento `ar.writeoff` /
  `receiptId`: D `4.8` / C `1.1.2.03` → fecho grava `writtenOffCents`. A trava é a do recibo: dois ao mesmo tempo,
  um vence.
- **RM-25.** `findEntryBySource`, o `reconcile` e o cancelamento escolhem `ar.writeoff` pelo `kind` do recibo.
  Varredura de classe: todo lugar que soma recibo como dinheiro sem olhar `kind` (a tesouraria tem a mesma, TS-6.6).
- **RM-26.** Desfazer: `POST /api/receivables/:id/write-off/reverse` com `reversalDate` e motivo. É o `cancelReceipt`
  do recibo `WRITE_OFF`; zera `writtenOffCents`; o título volta a `OPEN` ou `PARTIALLY_RECEIVED`.
- **RM-27.** Rotas `POST /api/receivables/:id/write-off` e `GET /api/collection/write-off-candidates?unitId=`
  (títulos vencidos há mais de 180 dias, com a faixa, o dia em que ficam elegíveis e a contagem de passos da régua).
  Trilha `receivable.written_off` e `receivable.writeoff_reversed`.
- **RM-28.** `standing` do vizinho ganha `writtenOffCents` e `writtenOffTitles` do cliente.

### RM-PR-5 — tela

- **RM-29.** Receber título: ao escolher a data, a tela pede a `mora-quote` e mostra principal, multa, juros, total e
  "dispensar" (com motivo). Campo "valor recebido" refaz a divisão. Mês sem taxa: aviso e o atalho "dispensar juros".
- **RM-30.** 2ª via: botão no painel de cobranças do título (`ReceivableChargesDrawer`), com o valor e a divisão.
- **RM-31.** Baixa por perda: ação no título, com a faixa, o motivo e a declaração de parte relacionada; aba
  "Candidatos à perda" na página da régua; "desfazer baixa" com data.
- **RM-32.** Política da régua: caixa `reissueCharge` por passo; texto que explica multa e juros com o exemplo.
- **RM-33.** Baixa bancária: no lado a receber, o campo de classe vira "multa" e "juros" (RM-13).
- **RM-34.** Estados (vazio, carregando, erro com "tentar de novo", sem permissão), 375 px, teclado, i18n pt e en.

### RM-PR-6 — Lucro Real acima de R$ 15 mil (**preso**: espera a resposta a C-RM-1)

- **RM-35.** Conta redutora do crédito (código, nome e referencial dados pelo contador), no plano padrão e nos kits.
- **RM-36.** Faixa (b): baixa com crédito na conta redutora; exige ao menos um `CollectionEvent` `SENT` ou
  `MANUAL_DONE` nos 12 meses anteriores ("mantida a cobrança administrativa"). Faixa (c): recusa com o texto da lei.
- **RM-37.** Baixa definitiva da conta redutora contra `1.1.2.03` depois de 5 anos do vencimento (art. 10, § 4º).

## Critérios de aceite (DoR)

Exemplo comum: unidade com política viva desde 01/01/2027 (`lateFeeBps = 200`, `lateFeeInContract = true`,
`interestMode = LEGAL`); `TAXA_LEGAL` publicada: `2027-03` = 600000 (0,6%), `2027-04` = 450000 (0,45%). São números
de teste, não os do Banco Central. Título T de R$ 300,00, vencimento 10/03/2027 (quarta-feira), `OPEN`.

**Caminho feliz e contas**

1. **Dado** T, **quando** se pede a `mora-quote` com `receivedAt = 19/04/2027`, **então** multa = 600, juros = 207
   (30 000 × 600 000 × 21 ÷ (10⁸ × 31) + 30 000 × 450 000 × 19 ÷ (10⁸ × 30) = 121,935 + 85,5 = 207,435), total
   = 30 807, com duas fatias (21 dias de março, 19 de abril) — *Verificação:* `moraCalc.test.ts` (`unit`).
2. **Dado** o critério 1, **quando** o recibo é registrado por Pix com `amountCents = 30 000` e
   `mora { lateFeeCents: 600, interestCents: 207 }`, **então** o lançamento `ar.receipt` tem D banco 30 807 · C
   `1.1.2.03` 30 000 · C `3.5.2` 600 · C `3.5.1` 207, soma zero; o título fica `RECEIVED`; o recibo guarda as duas
   colunas e a memória com a taxa e o id da linha legal de cada mês — *Verificação:* `receivableMora.integration.test.ts`.
3. **Dado** T, **quando** entram R$ 150,00 em dinheiro em 19/04, **então** a divisão é juros 207, multa 600,
   principal 14 193; lançamento D caixa 15 000 · C `3.5.1` 207 · C `3.5.2` 600 · C `1.1.2.03` 14 193; título
   `PARTIALLY_RECEIVED` com 15 807 abertos — *Verificação:* `integration`.
4. **Dado** o critério 3, **quando** o resto é pago em 30/04, **então** juros = 26 (15 807 × 450 000 × 11 ÷ (10⁸ ×
   30) = 26,08), **multa = 0**, total 15 833; lançamento D 15 833 · C `3.5.1` 26 · C `1.1.2.03` 15 807; o título soma
   30 000 de principal e fica `RECEIVED` — *Verificação:* `integration`.
5. **Dado** os lançamentos dos critérios 2, 3 e 4, **quando** se somam débitos e créditos de cada um e o saldo de
   `1.1.2.03` de cada título, **então** tudo é zero — *Verificação:* `integration`.
6. **Dado** T pago em 10/03, ou título que vence no sábado 13/03 pago na segunda 15/03, **quando** se pede a conta,
   **então** multa e juros são 0 e o recibo dispensa o bloco `mora`; pago na terça 16/03, a mora conta de 13/03 (3
   dias) — *Verificação:* `unit`.
7. **Dado** `TAXA_LEGAL` de `2027-04` com `valorTexto = "-0.021500"` e `valorInt = 0`, **quando** se calcula,
   **então** a fatia de abril rende 0 e a de março segue — *Verificação:* `unit`.

**Taxa, política e dispensa**

8. **Dado** `2027-04` sem linha publicada, **quando** se pede a conta de 19/04, **então** a resposta traz multa 600,
   `interest: null` e `missingMonths: ['2027-04']`; o recibo com juros devolve 400 `PARAMETRO_LEGAL_AUSENTE`; com
   `waive { interest: true, reason: 'RATE_MISSING' }` é aceito e lança só principal e multa — *Verificação:* `integration`.
9. **Dado** a linha de `2027-04` publicada **depois** do recibo do critério 8, **quando** se relê o recibo, **então**
   nada mudou: memória e lançamento são os do dia — *Verificação:* `integration`.
10. **Dado** um título vencido em 10/12/2026, antes de a unidade ter política, **quando** se pede a conta em 2027,
    **então** multa e juros são 0; e **dado** a política trocada em 01/04 para `lateFeeBps = 100`, T (vencido em
    10/03) continua com multa de 600 — *Verificação:* `integration`.
11. **Dado** T com mora devida, **quando** o recibo chega sem o bloco `mora`, **então** 400 `mora_required` e o
    título segue `OPEN`, sem recibo — *Verificação:* `acceptance`.
12. **Dado** T, **quando** o dono recebe R$ 300,00 com `waive { lateFee: true, interest: true, reason: 'GOODWILL' }`,
    **então** o lançamento tem só D banco 30 000 · C `1.1.2.03` 30 000, a memória guarda os 807 dispensados e a
    trilha tem `receivable.mora_waived` — *Verificação:* `integration`.
13. **Dado** T, **quando** entram R$ 5,00 sem dispensa, **então** 400 `receipt_below_mora`, sem recibo e com a
    trava desfeita — *Verificação:* `integration`.
14. **Dado** o recibo do critério 3, **quando** ele é cancelado e outro é registrado, **então** o estorno zera as
    três contas daquele lançamento e o recibo novo volta a cobrar a multa de 600 — *Verificação:* `integration`.

**Concorrência e queda**

15. **Dado** T e dois pedidos de recibo de R$ 308,07 ao mesmo tempo, **quando** os dois terminam, **então** há um
    recibo ativo, um lançamento, e o outro pedido recebeu 400; o título não tem `receivedCents` acima de 30 000 —
    *Verificação:* `receivableMoraParalelo.integration.test.ts`.
16. **Dado** a conta mostrada às 23:59 de 19/04 e o recibo enviado com `receivedAt = 20/04`, ou um recibo parcial que
    entrou entre a conta e o envio, **quando** o servidor refaz a conta depois da trava, **então** 409
    `mora_quote_changed`, sem recibo, trava desfeita — *Verificação:* `integration`.
17. **Dado** a queda depois de gravar o recibo e antes do lançamento, **quando** o `reconcileReceivables` roda,
    **então** o lançamento nasce com as mesmas 4 linhas do critério 2 — *Verificação:* `integration` (falharia hoje:
    o construtor da retomada só conhece 2 linhas).

**Baixa bancária e 2ª via**

18. **Dado** uma linha de extrato de R$ 308,07 casada com T, **quando** a baixa é confirmada com
    `moraSplit { 600, 207 }`, **então** há um recibo com mora (fonte `INFORMED`), um lançamento `ar.receipt` de 4
    linhas e **nenhum** `bank.charge`; com soma diferente de 807, 400 — *Verificação:* `bankSettlementMora.integration.test.ts`.
19. **Dado** um item confirmado antes desta entrega, com `bank.charge`, **quando** a baixa é desfeita, **então** o
    recibo e o `bank.charge` são estornados como hoje — *Verificação:* `integration`.
20. **Dado** T com um boleto `PENDING` de R$ 300,00, **quando** se pede a 2ª via em 19/04, **então** o boleto antigo
    fica `CANCELLED` e nasce outro de R$ 308,07 com `principalCents = 30 000`, `lateFeeCents = 600`,
    `interestCents = 207` e `reissuedFromId`; nunca há duas cobranças vivas do título — *Verificação:* `chargeReissue.integration.test.ts`.
21. **Dado** o critério 20 e o provedor respondendo que o boleto antigo foi pago, **quando** se pede a 2ª via,
    **então** nenhuma cobrança nasce, a antiga fica `PAID` e a resposta é 409 `charge_already_paid` — *Verificação:* `integration`.
22. **Dado** dois pedidos de 2ª via ao mesmo tempo, ou o mesmo `originKey` duas vezes, **quando** terminam, **então**
    existe uma cobrança nova só — *Verificação:* `integration`.
23. **Dado** a liberação do provedor de R$ 308,07 (tarifa R$ 3,05) para a cobrança do critério 20, **quando** a
    baixa é proposta e confirmada, **então** a divisão já vem preenchida (fonte `CHARGE`) e os lançamentos são: D
    conta do provedor 30 807 · C `1.1.2.03` 30 000 · C `3.5.2` 600 · C `3.5.1` 207; e D `4.6` 305 · C conta do
    provedor 305 — *Verificação:* `integration`.
24. **Dado** um passo `+7` com `reissueCharge` e T com cobrança anterior, **quando** o `deliver` roda, **então** a
    2ª via nasce com `originKey = reissue:<eventId>`, o evento guarda `chargeId` e o e-mail traz o bloco de
    pagamento; rodando de novo, nada se repete — *Verificação:* `integration`.
25. **Dado** o mesmo passo e um título sem cobrança anterior, ou o provedor fora, **quando** o `deliver` roda,
    **então** o aviso sai sem bloco de pagamento e há uma tarefa `MANUAL` com o motivo — *Verificação:* `integration`.
26. **Dado** T em contestação aberta, **quando** se pede 2ª via ou baixa por perda, **então** 400
    `receivable_in_dispute`; receber continua permitido — *Verificação:* `integration`.

**Baixa por perda**

27. **Dado** empresa no Simples e T vencido, **quando** o dono baixa em 15/10/2027 com motivo, **então** nasce um
    recibo `WRITE_OFF` de 30 000, o lançamento `ar.writeoff` D `4.8` 30 000 · C `1.1.2.03` 30 000, e o título fica
    `RECEIVED` com `writtenOffCents = 30 000` — *Verificação:* `writeOff.integration.test.ts`.
28. **Dado** o critério 27, **quando** o cliente paga R$ 300,00 em 20/11/2027 e o dono desfaz a baixa nessa data e
    recebe dispensando a mora, **então** há o estorno D `1.1.2.03` 30 000 · C `4.8` 30 000 e o recibo D banco 30 000
    · C `1.1.2.03` 30 000; no fim, `1.1.2.03` do título = 0, `4.8` = 0 e banco = +30 000 — *Verificação:* `integration`.
29. **Dado** empresa no Lucro Real e T, **quando** a baixa é pedida em 10/09/2027 (6 meses exatos), **então** 400
    `writeoff_not_deductible_yet` com `eligibleOn = 2027-09-11`; em 11/09 é aceita — *Verificação:* `unit` e `integration`.
30. **Dado** Lucro Real e uma venda em 12 parcelas de R$ 1 500,00 (operação de R$ 18 000,00), **quando** se pede a
    baixa de uma parcela vencida há 7 meses, **então** 400 `writeoff_needs_contra_account`; as outras parcelas não
    mudam; no Simples a mesma baixa é aceita só para aquela parcela — *Verificação:* `integration`.
31. **Dado** Lucro Real e `relatedParty = true`, **quando** se pede a baixa, **então** 400 `writeoff_related_party`
    — *Verificação:* `integration`.
32. **Dado** duas baixas do mesmo título ao mesmo tempo, ou uma baixa e um recibo, **quando** terminam, **então** só
    um efeito existe e o outro pedido recebeu 400 — *Verificação:* `integration`.
33. **Dado** a data da baixa, do estorno ou do recibo num período fechado, **quando** o pedido chega, **então** é
    recusado pelo portão de período que já existe, sem recibo e sem lançamento — *Verificação:* `integration`.
34. **Dado** um funcionário, **quando** chama qualquer rota nova, **então** 403; **dado** id de outro dono, 404;
    erro de regra é sempre 400 ou 409, nunca 401 — *Verificação:* `acceptance` e inventário do `tenantMemberGate`.

**Tela**

- [ ] Receber título vencido mostra principal, multa, juros e total antes de confirmar, e refaz ao mudar a data ou o valor — *Verificação:* `vitest`
- [ ] Dispensar exige motivo; sem taxa do mês, a tela diz qual mês falta e oferece dispensar os juros — *Verificação:* `vitest`
- [ ] 2ª via mostra o valor novo e avisa que a anterior será cancelada — *Verificação:* `vitest`
- [ ] Baixa por perda mostra a faixa e o dia em que fica elegível; recusa mostra o texto do erro — *Verificação:* `vitest`
- [ ] Cada painel novo tem vazio, carregando, erro com "tentar de novo" e sem permissão; a 375 px não há rolagem horizontal; receber e baixar se completam só com Tab, Enter e Esc — *Verificação:* `vitest` e `runbook-tela`
- [ ] Toda chave nova existe em `pt` e em `en` — *Verificação:* teste de paridade de i18n
- [ ] **Não funcional:** (a) a soma de débitos e créditos de todo lançamento deste BRIEF é 0, em centavos inteiros, sem `float`; (b) `mora-quote` faz no máximo 6 leituras de banco e tem p95 ≤ 500 ms com 50 000 lançamentos e 2 000 títulos abertos (destino §14, "Desempenho, lista"); (c) `write-off-candidates` tem p95 ≤ 500 ms na mesma massa; (d) 0 títulos com duas cobranças vivas depois de 100 pedidos de 2ª via em paralelo — *Verificação:* critério 5 (a), contador de consultas e medição do §14 (b, c), teste de paralelo (d)

### Bordas, por contrato

| Borda | `mora-quote` / recibo com mora | 2ª via (`reissue`) | Baixa por perda e desfazer |
|---|---|---|---|
| Dado antigo | recibo sem as colunas lê 0 e memória nula; título anterior à política: mora 0 (critério 10) | cobrança antiga: `principalCents` nulo = valor todo é principal; `originKey` nula | título sem `originType`: a operação é ele só |
| Repetição | recibo não tem chave de repetição hoje: o segundo pedido cai no saldo ou na trava (como hoje) | mesma `originKey`: devolve a que existe | segunda baixa: 400 (título já `RECEIVED`); desfazer duas vezes: devolve a linha |
| Concorrência | trava do título; a conta é refeita depois dela (critérios 15, 16) | índice "uma viva por título" (critério 22) | trava do título (critério 32) |
| Uso errado | `mora` com soma diferente da conta: 409; `waive` sem motivo: 400; `receivedAt` que não é data real: 400 de hoje | título sem saldo: 409 de hoje; sem conta de provedor: 409 de hoje | título não vencido: 400 `writeoff_not_overdue`; `reversalDate` antes da baixa: 400 |
| Quem pode | dono | dono; o passo roda como sistema | dono |
| Contagem | multa: uma por título, contada nos recibos ativos; juros: do último recibo ativo | uma viva por título | faixa pelo total da operação; "6 meses" pelo vencimento de cada título |
| Recusa × só impresso | tudo recusa; "taxa do mês não publicada" recusa os juros, não o recibo | recusa | portão do Lucro Real recusa; a lista de candidatos é só impressa |
| Efeito ao lado | trilha; `listMoraReceived` | cancelamento no provedor; trilha | cancela a cobrança viva; `standing` |
| Formato gravado | `moraCalcJson` `{ v: 1, policyId, dueDay, effectiveDueDay, from, to, baseCents, lateFeeBps, lateFeeCents, slices: [{ month, rate, legalParameterId, days, daysInMonth }], interestCents, waived: { lateFeeCents, interestCents, reason, note }, source }` | o mesmo JSON na cobrança | motivo e `relatedParty` na trilha e no `cancelReason` do recibo |

### O que acontece se cair entre os passos

| Onde cai | O que fica | Quem retoma |
|---|---|---|
| Recibo: depois da trava, antes de gravar o recibo | título `RECEIVING`, sem recibo | o `catch` desfaz; se o processo morreu, o `reconcileReceivables` (como hoje) |
| Recibo gravado, lançamento não feito | recibo com as colunas de mora | `reconcileReceivables` lança as mesmas linhas (critério 17) |
| Baixa bancária: recibo feito, item não fechado | `settlementId` gravado | nova tentativa pula o recibo; não há `bank.charge` a fazer |
| 2ª via: antiga cancelada, nova não criada | título sem cobrança viva | o pedido repetido (mesma `originKey`) cria; no passo, o ciclo seguinte |
| 2ª via: nova `CREATING`, provedor não respondeu | o de hoje (`STALE_CREATING_MS`) | o caminho de hoje do F5 |
| Baixa: cobrança viva cancelada, recibo `WRITE_OFF` não gravado | título aberto, sem cobrança | a pessoa repete a baixa. **O passo que pode recusar (portão, disputa, período) vem antes do cancelamento no provedor** |
| Baixa: recibo gravado, lançamento não feito | recibo `WRITE_OFF` | `reconcileReceivables`, com `ar.writeoff` pelo `kind` (RM-25) |
| Recuperação: baixa desfeita, recibo não feito | título aberto e vencido | a pessoa registra o recibo; nada a compensar |

### Contratos (esboço)

```ts
// ReceivableDto.ts (RM-4)
export const MORA_WAIVE_REASONS = ['GOODWILL', 'DISPUTE', 'RATE_MISSING', 'OTHER'] as const;
export const MoraSchema = z.object({
  lateFeeCents: cents0, interestCents: cents0,           // o que a tela mostrou e vai cobrar
  waive: z.object({ lateFee: z.boolean(), interest: z.boolean(),
    reason: z.enum(MORA_WAIVE_REASONS), note: z.string().max(300).optional() }).strict().optional(),
}).strict();
export const RegisterReceiptSchema = z.object({ /* campos de hoje */ mora: MoraSchema.optional() }).strict();
export const MoraQuoteSchema = z.object({                // resposta
  receivableId: z.string(), receivedAt: DateOnly, openCents: z.number().int(),
  lateFeeCents: z.number().int(), interestCents: z.number().int().nullable(),   // null = falta taxa
  missingMonths: z.array(z.string()), slices: z.array(MoraSliceSchema),
  split: z.object({ interestCents: z.number().int(), lateFeeCents: z.number().int(),
    principalCents: z.number().int() }).strict().nullable(),                    // só com cashCents
  policyId: z.string().nullable(), moraFrom: DateOnly.nullable(),
}).strict();
export const WriteOffSchema = z.object({ unitId: z.string(), writeOffDate: DateOnly,
  reason: z.string().min(3).max(300), relatedParty: z.boolean() }).strict();
export const ReverseWriteOffSchema = z.object({ unitId: z.string(), reversalDate: DateOnly,
  reason: z.string().min(3).max(300) }).strict();
export const ReissueChargeSchema = z.object({ unitId: z.string(), originKey: z.string().max(80).optional() }).strict();
// bank settlement (RM-13): ConfirmSchema ganha moraSplit?: { lateFeeCents: cents0, interestCents: cents0 }
// erros 400: mora_required · receipt_below_mora · PARAMETRO_LEGAL_AUSENTE · receivable_in_dispute
//            writeoff_not_overdue · writeoff_not_deductible_yet · writeoff_needs_contra_account · writeoff_related_party
// erros 409: mora_quote_changed · charge_already_paid · charge_in_progress
```

```prisma
// colunas novas (RM-6, RM-17, RM-23, RM-5, RM-22); todas aditivas
// ReceivableReceipt: lateFeeCents BigInt @default(0); interestCents BigInt @default(0); moraCalcJson String?
// CollectionCharge:  principalCents BigInt?; lateFeeCents BigInt @default(0); interestCents BigInt @default(0)
//                    moraCalcJson String?; reissuedFromId String?; originKey String?  @@unique([userId, unitId, originKey])
// Receivable:        writtenOffCents BigInt @default(0)
// CollectionPolicy:  closedAt DateTime?        CollectionEvent: chargeId String?
```

| Rota (só dono) | Faz | Corpo |
|---|---|---|
| `GET /api/receivables/:id/mora-quote` | conta do dia, sem gravar | — |
| `POST /api/receivables/:id/receipts` (existe) | aceita `mora` | `RegisterReceiptSchema` |
| `POST /api/receivables/:id/charges/reissue` | 2ª via | `ReissueChargeSchema` |
| `POST /api/receivables/:id/write-off` | baixa por perda | `WriteOffSchema` |
| `POST /api/receivables/:id/write-off/reverse` | desfaz a baixa | `ReverseWriteOffSchema` |
| `GET /api/collection/write-off-candidates` | lista | — |

### Testes-guarda que falhariam hoje

- Recibo de título vencido com política: hoje lança 2 linhas e ignora a mora (critérios 2 e 11).
- Retomada do recibo com mora: o construtor da linha gravada não conhece multa nem juros (critério 17).
- Confirmação de baixa bancária em título a receber: hoje nasce `bank.charge` (critério 18).
- 2ª via: `create` com cobrança `PENDING` responde 409 e a cobrança nova sairia sem mora (critério 20).
- `TAXA_LEGAL`: a tabela não está no registro de formatos; publicar a linha é recusado (RM-1).

## Fases

| PR | Itens | Testa-se junto porque | A revisão deve provar | Handoff |
|---|---|---|---|---|
| RM-PR-0 | RM-1 a RM-5 | é conta e contrato, sem banco | critérios 1, 6, 7, 29 (parte pura); `npx jest src/features/accounting/__tests__/collection/moraCalc.test.ts src/features/accounting/__tests__/collection/writeOffRule.test.ts --selectProjects unit`; invariantes: nenhum `number` com fração e nenhum `Math.round` sobre reais; um arredondamento por conta; taxa ausente nunca vira 0; nenhum model, rota ou serviço | fecha ao abrir o PR |
| RM-PR-1 | RM-6 a RM-12 | a mora só se prova com trava, lançamento e retomada | critérios 2 a 5, 8 a 17; `npx jest src/features/accounting/__tests__/collection/receivableMora.integration.test.ts src/features/accounting/__tests__/collection/receivableMoraParalelo.integration.test.ts --runInBand`; invariantes: a conta autoritativa roda **depois** da trava; `amountCents` do recibo nunca inclui mora; o lançamento sai das colunas, nunca do pedido; dispensa não lança | fecha ao abrir o PR |
| RM-PR-2 | RM-13 a RM-16 | um fato, uma casa: o encargo muda de lançamento | critérios 18, 19; `npx jest src/features/accounting/__tests__/collection/bankSettlementMora.integration.test.ts --runInBand`; invariantes: item novo a receber nunca tem recibo com mora **e** `bank.charge`; contas a pagar intocado; item antigo se desfaz como antes | fecha ao abrir o PR |
| RM-PR-3 | RM-17 a RM-22 | cancelar e emitir são um ato só | critérios 20 a 26; `npx jest src/features/accounting/__tests__/collection/chargeReissue.integration.test.ts --runInBand`; invariantes: nunca duas vivas; nada é criado quando o provedor diz `PAID`; a divisão da cobrança soma o valor; o passo é idempotente pela `originKey` | fecha ao abrir o PR |
| RM-PR-4 | RM-23 a RM-28 | perda e recuperação fecham em zero juntas | critérios 27 a 33; `npx jest src/features/accounting/__tests__/collection/writeOff.integration.test.ts --runInBand`; invariantes: o que recusa vem antes do cancelamento no provedor; no Lucro Real nada fora da faixa (a) passa; `ar.writeoff` tem chave no recibo; nenhuma soma de "recebido em dinheiro" conta `WRITE_OFF` | fecha ao abrir o PR |
| RM-PR-5 | RM-29 a RM-34 | a tela só se prova inteira | itens de tela e critério 34; `cd my-app && npx vitest run __tests__/accounting/collection` e build de produção (`withAuth`); invariantes: 4 estados por painel; paridade pt e en; nenhum valor calculado na tela (tudo vem da `mora-quote`) | fecha ao abrir o PR |
| RM-PR-6 | RM-35 a RM-37 | conta redutora, faixa (b) e baixa de 5 anos são uma regra só | critério 30 invertido (aceita com a conta redutora) e os que o contador pedir; invariante: crédito direto em `1.1.2.03` só na faixa (a) | **não abre** antes de C-RM-1 |

### Fichas prontas

Todas: **Destino** `main` · **Aprovação** revisor independente obrigatório (dinheiro e lei; RM-PR-1, 3 e 4 trazem migration).

| PR | Branch | Sobreposição | Dependências | Tamanho | Depois de pronto | Se der errado |
|---|---|---|---|---|---|---|
| RM-PR-0 | `dev/mora-contrato` | `legalTables.ts`, `paises/br/legalParameters/`, `CollectionDto.ts` do vizinho | RC-PR-0 do vizinho | 11 arquivos, ~640 linhas | nada muda; o admin já pode publicar `TAXA_LEGAL` | reverter o PR |
| RM-PR-1 | `dev/mora-recibo` | `ReceivableService.ts`, `schema.prisma`, `auditCanonical.ts`, `docs.paths.ts` | RM-PR-0; RC-PR-1 (política); PR-1 da venda parcelada; PR-1 do estorno (`PaymentDispute`) | 14 arquivos, ~790 linhas | recibo de título vencido passa a pedir a mora ou a dispensa, nas unidades com política | reverter; recibos já feitos ficam com as colunas e o lançamento certo |
| RM-PR-2 | `dev/mora-baixa-bancaria` | `BankSettlementService.ts`, `BankSettlement.model.ts` | RM-PR-1 | 9 arquivos, ~520 linhas | encargo de título a receber vai pelo recibo | reverter; item novo já confirmado continua válido (o desfazer cancela o recibo) |
| RM-PR-3 | `dev/mora-segunda-via` | `CollectionChargeService.ts`, serviço de entrega e modelo de e-mail do vizinho, `schema.prisma` | RM-PR-2; RC-PR-3 (entrega) | 13 arquivos, ~760 linhas | 2ª via pela API; passo com `reissueCharge` aceito | reverter; passos com `reissueCharge` passam a virar tarefa |
| RM-PR-4 | `dev/mora-perda` | `ReceivableService.ts`, `schema.prisma`, `routes/` | RM-PR-1; **PR-0 do estorno (conta `4.8`)**; RC-PR-4 (rotas) | 13 arquivos, ~740 linhas | baixa por perda pela API | reverter; baixa feita se desfaz pelo estorno do recibo, pelo caminho de cancelamento que já existe |
| RM-PR-5 | `dev/mora-tela` | `AccountsReceivablePanel.tsx`, `BankSettlementPanel.tsx`, `accounting.json`, página da régua | RM-PR-4; RC-PR-5 (tela da régua) | 15 arquivos, ~790 linhas | o dono cobra, dispensa, reemite e baixa pela tela | reverter; tudo segue pela API |
| RM-PR-6 | `dev/mora-perda-redutora` | plano de contas, kits, `writeOffRule.ts` | RM-PR-4; resposta a C-RM-1 | a medir depois da resposta | Lucro Real baixa acima de R$ 15 mil | reverter; volta a recusar |

## Forks

Nenhum fork novo. Os herdados estão ratificados; as dúvidas de produto foram respondidas pela consulta.

| Fork | Pergunta | Decisão | Fonte | Status |
|---|---|---|---|---|
| F-VR-13 | quando reconhecer multa e juros | no recebimento, nas linhas do recibo | dono, 22/12 | RATIFICADO |
| F-VR-14 | baixa por perda | na régua, `ar.writeoff` em `4.8`, com portão no Lucro Real | dono, 22/12 | RATIFICADO |
| Juros sobre o quê | saldo aberto ou valor original | saldo aberto, juros simples, um lançamento | consulta acima | RESPONDIDO — D-2026-12-03-ODOO, fonte ERPNext |
| Dispensa | lança desconto ou só não cobra | só não cobra | consulta acima | RESPONDIDO — D-2026-12-03-ODOO, fonte ERPNext |

### Leituras desta sessão, adotadas por delegação do dono (22/12/2026: "Decide os outros por mim")

- **Multa depois dos juros e antes do principal** no pagamento parcial (o CC art. 354 só fala de juros e capital).
- **Pagamento que não cobre os encargos é recusado** (ou se dispensa a diferença). Não há saldo de mora.
- **Política do dia do vencimento** decide multa e juros; política nova não alcança título já vencido.
- **Sábado e domingo** tratados como o feriado do CC art. 132, § 1º.
- **Contestação perdida:** juros contam do fecho da contestação; sem segunda multa.
- **2ª via com a mora até a emissão**, sem cobrar os dias até o pagamento.
- **Soma por operação sempre**, mesmo sem cláusula de vencimento antecipado (a Lei 9.430, art. 9º, § 2º, só manda
  somar quando há a cláusula; somar sempre é mais duro e nunca deduz a mais).
- **Baixa antes do prazo no Lucro Real é recusada**, não aceita como "não dedutível": o sistema não tem onde
  registrar a adição no lucro real.
- **Sem garantia:** o título não tem campo de garantia; todo título é tratado como sem garantia (A).

## Destino do dado que já existe e como reverter

- **Recibo antigo:** colunas novas valem 0; nada é recalculado. Encargo antigo de baixa bancária continua em
  `bank.charge` e se desfaz como hoje (critério 19).
- **Título vencido antes da política:** mora 0 para sempre (escolha 7). Quem quiser cobrar digita pela baixa bancária.
- **Cobrança antiga do F5:** `principalCents` nulo é lido como "tudo principal".
- **Reverter em produção:** desligar a multa e os juros na política da unidade faz todo título que vencer depois ter
  mora 0. Recibo, 2ª via e baixa já feitos não são desfeitos por reversão de código: cada um tem o seu estorno.
- **`TAXA_LEGAL` publicada errada:** revogar e publicar a certa. Recibo já feito não muda; a memória mostra a taxa
  usada, para a pessoa corrigir o que precisar (estorno do recibo e novo recibo).

## Pendente de validação externa

| Id | Ponto | Leitura adotada até a resposta | Quem | Trava |
|---|---|---|---|---|
| C-RM-1 | "No Lucro Real, para perda acima de R$ 15 mil por operação, qual conta redutora do crédito usar (código, nome, referencial) e quando baixá-la em definitivo (Lei 9.430, art. 10, II e § 4º)?" | recusar a baixa nessa faixa | contador | **RM-PR-6** |
| C-RM-2 | "Cliente pagou crédito já baixado como perda: estorno a `4.8` na data do pagamento, ou lanço receita de recuperação em conta própria? Muda algo se a baixa foi em outro exercício? (Lei 9.430, art. 12)" | estorno da baixa na data do pagamento, e recibo normal | contador | não |
| C-RM-3 | "Multa e juros de mora recebidos de cliente (`3.5.1`, `3.5.2`): entram na base de PIS e Cofins no Presumido? No Real, a multa é receita financeira do Decreto 8.426 (0,65% e 4%)? No Presumido, somam ao lucro presumido pelo art. 25, II, da Lei 9.430?" | este BRIEF não muda apuração; a base de hoje não lê `3.5` (H13) | contador | não |
| P-VR-1 | multa acima de 2% em parcela sem juros | teto 200 para todos | advogado (já aberta) | não |
| P-VR-2 | juros convencionados com pessoa física; competência ou recebimento | só taxa legal; no recebimento | advogado e contador (já aberta) | não |
| P-VR-8 | natureza e referencial da `4.8` | a do PR-0 do estorno | contador (já aberta) | não |

## Insumos ausentes

- **Número real da taxa legal** e o código da série no Banco Central: não li. O exemplo usa números de teste.
- **Res. CGSN 196**: não reli; uso o que o `BE-INCR-SIMPLES-CGSN-196` transcreve (H14).
- **`BankSettlementService` inteiro:** li 300-316 e 436-525. O RM-16 faz a varredura antes de mexer.
- **Como a apuração de IRPJ do Presumido trata `3.5`:** não li (C-RM-3 e lacuna).
- **Se publicar linha de tabela nova dispara o recálculo de apurações** (`LegalParameterRecalcJob`): não li. O RM-1
  confere e, se disparar, deixa `TAXA_LEGAL` fora.
- **Telas:** não abri `AccountsReceivablePanel.tsx` nem `BankSettlementPanel.tsx` por dentro (A).

## Achados fora de escopo

- `L-20261222-181117-1b52` e `L-20261222-181117-6c0c`: fechadas por este BRIEF (o segundo BRIEF e a taxa legal).
- As lacunas novas desta sessão estão no corpo do PR, com os ids.

## Fora de escopo

- Juros convencionados (taxa fixa), carência e atualização monetária pelo IPCA (CC art. 389, par. único).
- Buscar a taxa legal sozinho no Banco Central.
- Faixas (b) e (c) do Lucro Real, crédito com garantia, devedor falido ou insolvente (RM-PR-6 cobre só a faixa b).
- Baixa parcial de título e baixa em lote.
- Mudar a apuração de PIS, Cofins, IRPJ, CSLL ou do Simples; adição e exclusão no lucro real (Lei 9.430, art. 11).
- Negativação, protesto e cobrança judicial.
- Funcionário recebendo, dispensando ou baixando.
- Mora em contas a pagar e cartão como meio de recibo de título (H3).
- Compensação com o que o salão deve ao parceiro (`TESOURARIA`).

## Dependências de merge

- `BE-INCR-REGUA-COBRANCA` (`dev/brief-regua`) · antes · este documento usa a política, o evento e a tela de lá.
- RC-PR-0 e RC-PR-1 do vizinho · antes de RM-PR-0 e RM-PR-1 · sem política não há o que calcular.
- PR-1 da venda parcelada · antes de RM-PR-1 · sem `originRef` a soma por operação olha só o título.
- PR-0 do estorno (conta `4.8`) · antes de RM-PR-4 · o lançamento da perda não tem conta.
- PR-1 do estorno (`PaymentDispute`) · antes de RM-PR-1 · sem ele não há contestação a olhar (critério 26 e escolha
  13 nascem sem essa parte e a ganham depois).
- TS-0.1 da tesouraria (`bankAccountId` no recibo) · antes ou depois · mexe na mesma tabela; quem entrar depois refaz
  a migration em cima.
- PR-3 do `BE-INCR-SIMPLES-CGSN-196` · logo depois de RM-PR-1 · precisa ler `listMoraReceived`; sem isso a mora do
  recibo manual fica fora da receita bruta do Simples em 2027.
- RM-PR-0 → 1 → 2 → 3 → 4 → 5 · nesta ordem. RM-PR-6 depois de RM-PR-4 e de C-RM-1.

## Write-set

- **RM-PR-0:** `server/src/features/accounting/domain/collection/moraCalc.ts`,
  `server/src/features/accounting/domain/collection/writeOffRule.ts`,
  `server/src/features/accounting/models/legalTables.ts`,
  `server/src/features/accounting/paises/br/legalParameters/**`,
  `server/src/features/accounting/dtos/ReceivableDto.ts`, `server/src/features/accounting/dtos/CollectionDto.ts`,
  `server/src/features/accounting/dtos/CollectionChargeDto.ts`, `server/src/features/accounting/__tests__/collection/**`.
- **RM-PR-1:** `server/prisma/schema.prisma`, `server/prisma/migrations/**`,
  `server/src/features/accounting/services/ReceivableMoraService.ts`,
  `server/src/features/accounting/services/ReceivableService.ts`,
  `server/src/features/accounting/repositories/ReceivableRepository.ts`,
  `server/src/features/accounting/public/collection.ts`, `server/src/controllers/receivableController.ts`,
  `server/src/routes/receivables.ts`, `server/src/routes/docs.paths.ts`,
  `server/src/features/accounting/domain/audit/auditCanonical.ts`, `server/src/lib/factory.ts`.
- **RM-PR-2:** `server/src/features/accounting/services/BankSettlementService.ts`,
  `server/src/features/accounting/models/BankSettlement.model.ts`,
  `server/src/features/accounting/dtos/BankSettlementDto.ts`.
- **RM-PR-3:** `server/src/features/accounting/services/CollectionChargeService.ts`,
  `server/src/features/accounting/repositories/CollectionChargeRepository.ts`,
  `server/src/features/accounting/services/CollectionDeliveryService.ts`,
  `server/src/features/email/templates/collection_overdue.ts`, `server/prisma/schema.prisma`.
- **RM-PR-4:** `server/src/features/accounting/services/ReceivableWriteOffService.ts`,
  `server/src/features/accounting/services/ReceivableService.ts`,
  `server/src/features/accounting/fixtures/ChartOfAccountsFixture.ts`,
  `server/src/features/accounting/controllers/CollectionController.ts`, `server/src/routes/collection.ts`.
- **RM-PR-5:** `my-app/features/accounting/components/AccountsReceivablePanel.tsx`,
  `my-app/features/accounting/components/ReceivableChargesDrawer.tsx`,
  `my-app/features/accounting/components/BankSettlementPanel.tsx`,
  `my-app/features/accounting/components/collection/**`, `my-app/lib/services/accountsReceivable.service.ts`,
  `my-app/lib/services/collection.service.ts`, `my-app/public/locales/*/accounting.json`,
  `my-app/__tests__/accounting/collection/**`.
- **RM-PR-6:** `server/src/features/accounting/fixtures/ChartOfAccountsFixture.ts`,
  `server/src/features/sectorKits/domain/kits/**`, `server/src/features/accounting/domain/collection/writeOffRule.ts`.
- **Choke points (PAR-001):** `schema.prisma`, `lib/factory.ts`, `routes/docs.paths.ts`, `auditCanonical.ts`.

## Caso adversarial e checagem (OPS-001)

1. **Objetivo sob a letra:** o pedido é "multa, juros, 2ª via e perda"; o objetivo é o salão receber o que a lei
   deixa **sem** cobrar a mais e sem registrar perda que o fisco não aceita. Por isso a taxa ausente recusa.
2. **Graus:** tabela H. Inferido: H13. Assumidos: telas, recálculo ao publicar tabela, série do Banco Central.
3. **Caso adversarial tentado:** recibo com mora cai depois de gravar e antes de lançar. Com a mora só no pedido
   (texto do PRE-ADR), a retomada lançaria 2 linhas e o caixa ficaria R$ 8,07 fora do razão. Virou D1, RM-9 e o
   critério 17. Segundo: 2ª via emitida enquanto o boleto antigo é pago; o cancelamento do F5 já aplica o estado
   real (H8), e a regra "provedor diz pago, não emite" é o critério 21. Resta o provedor aceitar pagamento de
   boleto `EXPIRED`: o F7 já avisa (`BankSettlementService.ts:309-316`) e o valor a mais vira crédito ou devolução
   pelo [[PAGAMENTO-MISTO]].
4. **Checagem que teria falhado:** o PRE-ADR dizia "crédito na conta do crédito (art. 10)". Lendo o art. 10, isso
   vale só no inciso I; as outras faixas pedem conta redutora. Virou D4 e o RM-PR-6. Outra: escrevi que não havia
   busca de índice no código; a busca por `ptax` achou a do câmbio (H10).
5. **Verdade e risco:** nas duas primeiras linhas.

## Frase de `executa`

> executa o BE-INCR-REGUA-MORA-PERDA, RM-PR-0 a RM-PR-5, na ordem das fases, um PR por fase saindo da `main`, cada um
> depois das dependências da ficha; o RM-PR-6 só depois da resposta do contador a C-RM-1
