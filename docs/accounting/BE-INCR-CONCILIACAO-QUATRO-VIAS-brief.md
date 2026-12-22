# BE-INCR-CONCILIACAO-QUATRO-VIAS — BRIEF: retrato mensal das quatro vias, ponte, pendências, check do fechamento e tela

> **Verdade:** hoje ninguém confere, no mesmo mês, o que as vendas lançaram a receber, a receita do razão, as notas e a
> base do imposto. Há três cruzamentos soltos (`TieOutDiagnosticService.ts:143`, `ReceitaFiscalService.ts:227`,
> `NfeSaleReconciliationService.ts:93`; verificado). **Risco:** a ponte pode explicar demais e esconder erro, ou explicar
> de menos e virar ruído. Três leituras da via 4 são inferidas e viram teste antes de ligar o check (item QV-13).
> São 7 PRs e 29 itens.

- **Nó:** [`CONCILIACAO-QUATRO-VIAS`](../plano/nos/CONCILIACAO-QUATRO-VIAS.md) · **Desenho:**
  [`PRE-ADR-PROVA-CONTINGENCIA`](../adr/PRE-ADR-PROVA-CONTINGENCIA.md) (Accepted 22/12/2026), §1.3, §2, §5, §6.1, §7 a §10.
- **Base lida:** `origin/dev/pre-adr-prova` = `c6ce0ab44` (código igual ao da `origin/main` de 22/12). Toda
  `arquivo:linha` é dessa base. `ACC` = `server/src/features/accounting`.
- **Autor:** `sessao-planejamento` (agente). **Não é `executa`.** Nenhum código foi escrito.
- **Servidor e tela no mesmo BRIEF** (regra da rodada `D-2026-12-22-LIDER-DE-MERCADO`).

## Resumo para o dono

```
RESUMO PARA O DONO
O QUE MUDA:     todo mês, um botão confere quatro números: o que as vendas lançaram a receber, a receita da
                contabilidade, as notas emitidas e a base que o imposto usou. O resultado fica gravado com data.
POR QUÊ:        1) hoje cada número é conferido sozinho e ninguém junta os quatro;
                2) nota recusada, venda sem nota e imposto calculado antes de um lançamento tardio passam sem aviso;
                3) o fechamento do mês já reserva um item para esta conferência;
                4) Odoo e ERPNext não conferem nota nem base de imposto: é diferencial da régua (linha 26).
VALE PARA:      entra a conferência por unidade e mês, as diferenças esperadas com explicação, as pendências com texto,
                a justificativa escrita, a chave de quais notas a unidade emite aqui, o item do fechamento e a tela.
                Fica de fora: somar unidades, conferir maquininha e extrato, corrigir lançamento ou nota.
COMO FICA:      antes:  Períodos → Fechar definitivo.
                depois: Períodos → Conferir quatro vias → quatro totais, o que explica a diferença e o que falta
                        resolver → resolver ou justificar → o item "Quatro vias" do fechamento fica verde ou amarelo.
RISCO:          a conferência só lê. Não lança, não cancela nota, não muda imposto.
DECISÃO SUA:    nenhuma. O ponto novo (F-QV-1) foi decidido pela sessão, por delegação sua (§6).
```

## 0. Contexto fixo

| Campo | Valor |
|---|---|
| Item a planejar | Nó `CONCILIACAO-QUATRO-VIAS`, etapas Q-0 a Q-3 do PRE-ADR §6.1 |
| Autorização | Dono, chat, 22/12/2026: *"Plano agora, código depois (Recomendado)"* e *"Passar o Odoo na régua inteira"* (`D-2026-12-22-LIDER-DE-MERCADO`). Forks: F-PC-5 (a) *"Só se emite pelo Luminaris (Recomendado)"* e F-PC-6 (a), item 5 de *"Aceitar as 7 (Recomendado)"*: *"Cada conferência do mês fica gravada com data, para servir de prova"*. Cobre documento. **Não cobre código** |
| Insumos | PRE-ADR; o código do §1; `BE-INCR-FECHAMENTO-ASSISTIDO-brief.md` em `origin/dev/brief-fechamento` (registro de checks) |
| Vizinhos | consome: razão, `FiscalDocument`, subrazão de receita, apuração. É consumido por: check `FOUR_WAY_RECONCILED` do fechamento |

**Divergência com o roteiro da sessão.** O roteiro diz "fecha a lacuna `172807-4ece`". O PRE-ADR Accepted diz que ela
**não entra** (§2.6 e escolha 5). Vale o PRE-ADR: este BRIEF não a fecha (§8).

## 1. O que o código faz hoje

| # | Fato | Onde | Grau |
|---|---|---|---|
| 1 | Venda comum: `sale.finalized` debita a receber e credita receita; um débito só | `ACC/domain/mappers/SaleFinalizedMapper.ts:42-43` | verificado |
| 2 | Pacote vendido: `sale.package.sold`, D a receber / C `2.1.1.01` | `SalePackageSoldMapper.ts:40-41` | verificado |
| 3 | Devolução: `sale.returned`, D `3.2` / C a receber | `SaleReturnedMapper.ts:40-41` | verificado |
| 4 | Recebimento: `sale.settled`, D caixa, banco, `1.1.2.02` (cartão) ou `2.1.1.01` (saldo de pacote) / C a receber | `SaleSettledMapper.ts:16-19, 67-68` | verificado |
| 5 | Estorno: lançamento novo com `sourceType = 'reversal'` e `sourceId` = id do original; o original fica `Reversed`, com `reversedById`, e **continua no razão** | `ACC/services/PostingService.ts:659, 699`; `models/ledgerStatus.ts:18`; `schema.prisma` (`JournalEntry.reversedById`) | verificado |
| 6 | Em produção as contas vêm do vínculo da unidade (papéis `controle-recebível`, `receita-serviço`, `receita-revenda`, `contra-receita`); código fixo é o padrão | `features/accountingBinding/models/types.ts:22-33`; `server/src/lib/factory.ts:539-552` | verificado |
| 7 | O vocabulário de `sourceType` é aberto: um kit declara evento novo | `ACC/ports/AccountingSyncPort.ts:38-41` | verificado |
| 8 | Receita do mês no razão: C − D de `3.1`, `3.3`, `3.2`, sem o encerramento; devolve também a soma do subrazão | `ACC/services/ReceitaFiscalService.ts:227-246` | verificado |
| 9 | Documento fiscal: `kind` (NFSE, NFE, NFCE), 10 status, `saleId`, `ambiente`, `dCompet` = data da venda, `vServCents` = parcela do crédito de receita | `server/prisma/schema.prisma:2380-2399`; `ACC/repositories/IFiscalDocumentRepository.ts:20-32` | verificado |
| 10 | Já existe leitura de todos os documentos de produção do mês, por lista de status | `IFiscalDocumentRepository.ts:250`; `FiscalDocumentRepository.ts:94-99` | verificado |
| 11 | Nota válida = `AUTHORIZED`, `AUTHORIZED_DIVERGENT`, `CANCEL_ANALYSIS` | `IFiscalDocumentRepository.ts:45` | verificado |
| 12 | A seleção do emissor é **da instância**, por tipo, por variável de ambiente; não é por unidade. `manual` e `null` são adaptadores | `ACC/adapters/dfe/selectDfeEmissor.ts:43-58` | verificado |
| 13 | Não há chave por unidade "emito este tipo pelo Luminaris" | campos do `model FiscalProfile` (`schema.prisma:1767`) lidos; buscas `emissaoLigada`, `emite` | verificado (duas buscas) |
| 14 | Pacote: `pacoteFatoGerador` = `CONSUMO` (padrão) ou `VENDA`. A nota do saldo vencido só sai em `CONSUMO` | `ACC/services/FiscalDocumentEmissionService.ts:365, 818-819` | verificado |
| 15 | Em `VENDA`, nada impede a nota da venda de uso paga com saldo (lacuna `L-20261222-193745-a31c`) | `FiscalDocumentEmissionService.ts:780-830`; buscas `Package Balance`, `saldo de pacote`, `consumo` | inferido |
| 16 | Simples por caixa: `CompanyFiscalProfile.simplesRegimeApuracao` = `COMPETENCIA` ou `CAIXA`; a apuração confirmada guarda `regimeApuracao` e `baseCaixa` (`recebidoPaCents`, `receitaAuferidaPaCents`) na `memoria` | `ACC/dtos/CompanyFiscalProfileDto.ts:89`; `SimplesApuracaoService.ts:360-363, 443-446`; `dtos/SimplesDto.ts:178-191` | verificado |
| 17 | A `memoria` do Simples guarda a receita por atividade (`atividades[].receitaCents`) | `ACC/models/simplesCalc.ts:128-132, 148-156` | verificado; que a soma é a receita do mês: inferido |
| 18 | PIS/Cofins: a `memoria` guarda as linhas `RECEITA_SERVICO` e `RECEITA_REVENDA` do mês | `ACC/models/pisCofinsCalc.ts:241-243` | verificado; se já vêm líquidas de `3.2`: inferido |
| 19 | A apuração é da pessoa jurídica, mas lê **uma** unidade (`unitId` = unidade lida) e só avisa das outras | `schema.prisma:3348-3351`; `SimplesApuracaoService.ts:529`; `PisCofinsAssessmentService.ts:362` | verificado |
| 20 | A apuração de IBS/CBS debita a conta de receita (`sourceType = 'ibs_cbs_assessment'`) | `ACC/services/IbsCbsAssessmentService.ts:6-7, 333-337` | verificado |
| 21 | O subrazão guarda a cota do profissional-parceiro fora da receita; o razão credita a receita cheia (lacuna `L-20261222-151253-3f70`) | `schema.prisma:3539-3568`; `IReceitaFiscalRepository.ts:44` | verificado; efeito na base: inferido |
| 22 | `/api/accounting` é família **"só dono"** no `tenantMemberGate`: funcionário não alcança. O PRE-ADR (`:204-205`) dizia "já lista"; lista como fechada | `server/src/middleware/tenantMemberGate.ts:31, 62-99` | verificado |
| 23 | O contador ativo alcança o livro do dono por `ownerUserId` + `resolveGovernance` | `server/src/controllers/accountingController.ts:551-554`; `ACC/dtos/AccountantAssignmentDto.ts:64` | verificado |
| 24 | No modo contador a tela só mostra as abas `periodos`, `compliance` e `politica` | `my-app/features/accounting/AccountingView.tsx:114` | verificado |
| 25 | Tabela nova com `unitId` nasce vermelha no teste de classificação do reset | `ACC/models/__tests__/accountingResetClassification.test.ts:1-5` | verificado |
| 26 | A purga só olha model com `deletedAt` | `server/src/jobs/__tests__/purgeAllowlist.test.ts:67-83` | verificado |
| 27 | O amarre do balcão só vê a posição de hoje e não conta o estorno de venda como origem de venda (lacunas `L-20261222-150454-a1d2` e `L-20261222-140514-317d`) | `ACC/services/TieOutDiagnosticService.ts:41-53, 158-161` | verificado |
| 28 | Não existe serviço, tabela ou rota de quatro vias | buscas `FourWay`, `four-way`, `quatro` em `server/src` e `my-app` | verificado (três termos) |

## 2. Desenho em uma página

Uma **rodada** é um retrato de (dono, unidade, mês). Ela lê, calcula, grava duas tabelas e audita. **Não escreve no
razão, na nota nem na apuração.** O cálculo é uma função pura sobre três leituras e uma porta de país.

### 2.1 As quatro vias (por unidade e mês; centavos inteiros; tolerância zero)

| Via | Soma | Leitura |
|---|---|---|
| 1. A receber | total dos lançamentos de **abertura de venda** datados no mês, menos devoluções, menos estornos deles datados no mês. O recebimento não entra | fatos do razão, classificados pelo registro do §2.2. Lê o **total do lançamento**, não o código da conta: funciona com vínculo (fato 6) |
| 2. Razão | receita do mês | `ReceitaFiscalService.tieOut(scope, competencia).razaoCents` (reuso, fato 8) |
| 3. Notas | `vServCents` das notas válidas (fato 11) de produção com `dCompet` no mês, só dos tipos com emissão esperada | `findForIbsCbs` com os 10 status (fato 10) |
| 4. Base | receita que a apuração confirmada do mês usou | porta `FourWayCountryPort.taxBase` (§2.4) |

Mudança sobre o PRE-ADR §2.1, declarada: a via 1 **não** soma débitos de `1.1.2.01` nem títulos de `1.1.2.03`. Soma o
lançamento de abertura. Motivo: fatos 6 e 7. Efeito: a venda parcelada (título `D 1.1.2.03 / C 1.1.2.01`) não muda a
via 1, e o código `PARCELADA` deixa de ser necessário.

### 2.2 Registro de origens (`FOUR_WAY_SOURCE_ROLE`)
`Record<SaleSourceType | OutrasOrigensConhecidas, FourWaySourceRole>`, exaustivo (molde: `POS_FEEDER_SOURCE_TYPE_MAP`).

| Papel | Origens hoje | Efeito |
|---|---|---|
| `OPENS_SALE` | `sale.finalized` | via 1 (+ total); receita por venda |
| `OPENS_PREPAID` | `sale.package.sold` | via 1 (+ total); ponte `PACOTE_VENDIDO` |
| `OPENS_TITLE` | `ar.receivable`, `crm.opportunity.won` (população antiga) | via 1 (+ total) |
| `RETURN` | `sale.returned` | via 1 (− total); ponte `DEVOLUCAO` |
| `EXPIRED_PREPAID` | `sale.package.expired` | ponte `PACOTE_VENCIDO` |
| `TAX_RECLASS` | `ibs_cbs_assessment` | ponte `IBS_CBS_POR_FORA` |
| `OUTSIDE` | `sale.settled`, `sale.cogs`, `ar.receipt`, `closing` e as demais origens que não tocam receita | fora das vias |
| `OUTSIDE` (vizinhos, entram no PR de cada um) | `treasury.transfer`, `cash.session.difference`, `netting` (`origin/dev/brief-tesouraria`, `4c26c7d22`); `acquirer.fee`, `acquirer.payout` (`origin/dev/brief-conc-adquirente`, `70258c176`) | fora das vias. Nomes conferidos por busca nos dois BRIEFs |
| (estorno) | `reversal` | herda o papel do original, com sinal trocado, **na data do estorno** |

Origem fora do registro (kit, fato 7) ou `manual` que toque conta de receita vira pendência `LANCAMENTO_SEM_ORIGEM`.
Origem fora do registro que não toque receita é ignorada. Fato novo na união `SaleSourceType` sem linha aqui não compila.

### 2.3 Ponte e pendências
Convenção: para o par A×B, `B = A + Σ linhas(A×B)`. Toda linha é **explicada** ou **pendência**. O que sobra é a
pendência `DIFERENCA_SEM_EXPLICACAO`. Identidade testada: a soma fecha nos três pares (1×2, 2×3, 2×4).

**Explicadas**

| Código | Par | Regra no dado | Valor da linha |
|---|---|---|---|
| `PACOTE_VENDIDO` | 1×2 | lançamentos `OPENS_PREPAID` do mês | − total |
| `TITULO_SEM_RECEITA` | 1×2 | lançamento `OPENS_TITLE` cujo crédito não é conta de receita | − parte fora da receita |
| `IBS_CBS_POR_FORA` | 1×2 e 2×3 | lançamentos `TAX_RECLASS` do mês que debitam receita | − valor em 1×2; + valor em 2×3 |
| `DEVOLUCAO` | 2×3 | `RETURN` do mês cuja venda tem nota ainda válida | + valor devolvido |
| `PACOTE_NOTA_NA_VENDA` | 2×3 | unidade em `VENDA`: + nota ancorada em `sale.package.sold` no mês; − receita de venda de uso do mês paga com saldo de pacote (perna de débito do `sale.settled` em conta de passivo) **sem** nota própria | soma dos dois |
| `PACOTE_VENCIDO` | 2×3 | nota válida ancorada em `sale.package.expired` | + `vServCents` |
| `CANCELADA_NOS_DOIS_LADOS` | 2×3 | lançamento da venda com `reversedById` preenchido **e** nenhum documento válido da venda | 0 se venda e estorno caem no mesmo mês; + receita no mês do estorno; − receita no mês da venda |
| `NOTA_EM_ANDAMENTO` | 2×3 | documento `SENT`, `PROCESSING`, `PENDING_SIGNATURE`, ou `CONTINGENCY` dentro do prazo (`ACC/models/nfceContingencia.ts:24`) | − receita ainda sem nota válida |
| `SEM_EMISSAO_PELO_LUMINARIS` | 2×3 | receita de natureza cujo tipo de nota não tem emissão esperada (F-PC-5) | − receita não conferida |
| `REGIME_CAIXA` | 2×4 | apuração com `regimeApuracao = 'CAIXA'` e `baseCaixa.receitaAuferidaPaCents` igual à via 2 | `recebidoPaCents` + art. 20 − auferida |
| `COTA_PARCEIRO` | 2×4 | `somaPorCompetencia(...).cotaCents` do mês ≠ 0 (fato 21) | − cota |

**Pendências**

| Código | Par | Regra | Texto (pt) |
|---|---|---|---|
| `NOTA_REJEITADA_COM_RECEITA` | 2×3 | documento `REJECTED` ou `DENIED`, sem outra nota válida da venda, e lançamento vivo | "A venda de R$ X está na receita, mas a nota foi recusada. Corrija e reenvie a nota." |
| `NOTA_CANCELADA_SEM_ESTORNO` | 2×3 | documento `CANCELLED`, sem outra válida, e lançamento da venda com `reversedById` **nulo** | "A nota foi cancelada, mas a venda de R$ X continua na receita. Cancele a venda ou emita outra nota." |
| `VENDA_SEM_NOTA` | 2×3 | receita viva, nenhum documento, tipo com emissão esperada | "Venda de R$ X sem nota. Emita a nota." |
| `NOTA_SEM_VENDA` | 2×3 | nota válida cuja venda não tem lançamento **vivo** (não existe, ou tem `reversedById`) | "Nota de R$ X sem venda lançada na contabilidade." |
| `CONTINGENCIA_VENCIDA` | 2×3 | `CONTINGENCY` com prazo vencido | "Nota emitida em contingência e não transmitida no prazo." |
| `VALOR_DIFERENTE` | 2×3 | nota válida e receita viva da mesma venda e natureza, com totais diferentes | "A nota tem R$ X e a venda tem R$ Y." |
| `PACOTE_NOTA_EM_DOBRO` | 2×3 | unidade em `VENDA`, venda de uso paga com saldo **com** nota própria (fato 15) | "O pacote já teve nota na venda e este uso também emitiu nota de R$ X." |
| `LANCAMENTO_SEM_ORIGEM` | 1×2 | crédito ou débito em conta de receita por origem `manual` ou fora do registro | "Lançamento de R$ X em conta de receita, sem venda (origem: <tipo>)." |
| `BASE_DIFERENTE` | 2×4 | base ≠ via 2 depois da ponte | "A apuração usou R$ X; a contabilidade, com os ajustes, dá R$ Y." |
| `SEM_APURACAO` | 2×4 | regime com apuração mensal e nenhuma confirmada | "A apuração do mês ainda não foi confirmada." |
| `BASE_OUTRA_UNIDADE` | 2×4 | há apuração confirmada, lida de outra unidade (fato 19), e esta unidade tem receita | "A apuração do mês leu outra unidade. A receita desta unidade, R$ X, não entrou na base." |
| `DIFERENCA_SEM_EXPLICACAO` | qualquer | resto ≠ 0 | "Sobram R$ X entre A e B sem explicação. Veja as vendas do período." |

"Lançamento vivo" = achado por (origem, venda) **com `reversedById` nulo**. Leitura por `findBySource` sozinha não
serve: devolve o estornado (fato 5). Natureza: NFSE compara com a receita de serviço; NFE e NFCE, com a de revenda. A
conta de cada natureza vem da porta de contas de receita que a fábrica já monta (fato 6).

Não entram no primeiro corte: `GORJETA`, `DEVOLUCAO_COM_CREDITO`, `COTA_PARCEIRO` no par 2×3 (cada um no PR do fato,
PRE-ADR escolha 6), `PARCELADA` (§2.1) e `RETENCAO_NA_FONTE` (a retenção é baixa sem caixa do título,
`ACC/services/ReceivableService.ts:20`; com a via 1 pelo lançamento de abertura não gera diferença; inferido).

### 2.4 Porta de país (`ACC/ports/FourWayCountryPort.ts`; BR em `ACC/paises/br/services/BrFourWayCountry.ts`)
O centro não importa `paises/br` nem `adapters/dfe`. A fábrica injeta.

| Regime do perfil do ano | `taxBase(scope, competencia)` devolve | Grau |
|---|---|---|
| `SIMPLES`, competência | `CONFIRMED`, receita = Σ `memoria.atividades[].receitaCents` da `SimplesApuracao` `CONFIRMED` da unidade | inferido (fato 17) |
| `SIMPLES`, caixa | `CONFIRMED`, receita = `baseCaixa.receitaAuferidaPaCents`, mais `cashBasis` para a ponte | verificado o campo; inferido o uso |
| `PRESUMIDO`, `REAL` | `CONFIRMED`, receita = `RECEITA_SERVICO` + `RECEITA_REVENDA` da linha de PIS `CONFIRMED` do mês (`M01`..`M12`) | inferido (fato 18) |
| `MEI` | `NOT_APPLICABLE`, motivo `FIXED_AMOUNT` (o DAS do MEI não tem base por receita) | leitura da sessão |
| sem perfil do ano | `NOT_APPLICABLE`, motivo `NO_PROFILE` | — |
| apuração lida de outra unidade | `OTHER_UNIT`, com a unidade lida | fato 19 |
| nenhuma confirmada | `NO_ASSESSMENT` | — |

`emissionExpected(scope, kind)` → `{ expected, source: 'EXPLICIT' | 'DEFAULT', instanceEnabled }` (F-QV-1 (b), §6):

- `instanceEnabled` = a instância tem adaptador real (`sefaz`) em `producao` para o tipo. `manual`, `null`, desligado ou
  homologação: falso (PRE-ADR `:314-317`).
- Com linha em `FiscalEmissionExpectation` para (unidade, tipo): `expected` = o valor gravado, `source = 'EXPLICIT'`.
- Sem linha: padrão pela evidência. `expected` = a unidade já tem pelo menos um documento de produção daquele tipo, em
  qualquer status e mês. `source = 'DEFAULT'`.
- Em qualquer caso, `instanceEnabled = false` força `expected = false`. A chave não liga a emissão: só diz à
  conferência o que esperar.

### 2.5 Resultado
`outcome` é **derivado na leitura**, nunca gravado como estado:
`FAIL` = há pendência sem justificativa · `WARN` = nenhuma aberta e (há justificada, ou algum tipo de nota não foi
conferido) · `PASS` = o resto. Via 4 `NOT_APPLICABLE` não rebaixa. Mês sem venda: `PASS` com zeros.

### 2.6 Exemplo com números (vira teste; lançamentos dos mappers, verificado)

| Venda | Lançamentos | V1 | V2 | V3 | V4 |
|---|---|---|---|---|---|
| A — serviço 100,00 no **cartão**, nota válida | D a receber 100 / C `3.1` 100 · recebimento D `1.1.2.02` 100 / C a receber 100 | 100 | 100 | 100 | 100 |
| B — serviço 60,00 em **dinheiro**, nota válida | venda igual · recebimento D `1.1.1.02` 60 / C a receber 60 | 60 | 60 | 60 | 60 |
| C — produto 50,00 no **Pix**, devolvido no mês | D a receber 50 / C `3.3` 50 · recebimento D `1.1.1.01` 50 · devolução D `3.2` 50 / C a receber 50 | 0 | 0 | 50 | 0 |
| D — pacote 1.000,00 no Pix, usados 300,00 | pacote D a receber 1.000 / C `2.1.1.01` 1.000 · uso D a receber 300 / C `3.1` 300 · baixa com **saldo** D `2.1.1.01` 300 / C a receber 300 | 1.300 | 300 | 300 | 300 |
| E — serviço 80,00, nota **rejeitada** | D a receber 80 / C `3.1` 80 | 80 | 80 | 0 | 80 |
| **Total** | | **1.540** | **540** | **510** | **540** |

1×2: 1.540 − 1.000 (`PACOTE_VENDIDO`) = 540. 2×3: 540 + 50 (`DEVOLUCAO`) − 80 (`NOTA_REJEITADA_COM_RECEITA`) = 510.
2×4: 540 = 540. Resultado: `FAIL`, **uma pendência de R$ 80,00**. O meio de pagamento não muda nenhuma via; só o saldo
de pacote importa, e só em `VENDA`: aí V3 = 1.210 e entra `PACOTE_NOTA_NA_VENDA` de + 700 (1.000 − 300).
É o exemplo do PRE-ADR §2.4 mais a venda B. Sem B os totais são 1.480 / 480 / 450 / 480.

## 3. Checklist de comportamentos

Um item = um commit, com o id no título.

### PR-0 — Contrato (sem comportamento)
- **QV-1.** Migração só com `CREATE TABLE`: `FourWayReconciliationRun` e `FourWayDivergence` (§5.1).
- **QV-2.** `ACC/models/accountingResetClassification.ts`: as duas tabelas em `ACCOUNTING_RESET_BLOCKING`, a filha
  antes da mãe (fato 25). O teste-guarda existente passa.
- **QV-3.** `ACC/models/fourWayReconciliation.ts`: tipos, `FOUR_WAY_SOURCE_ROLE` (§2.2), os códigos de ponte e de
  pendência, cada um com par, sinal e chave de texto. Dois `Record` exaustivos. `FOUR_WAY_REGISTRY_VERSION = 1`.
- **QV-4.** `ACC/dtos/FourWayReconciliationDto.ts` (§5.2), todos `.strict()`; snapshot de shape
  (`ACC/dtos/__tests__/__dto-shapes__.json`): inserir só o novo, sem reordenar.
- **QV-S1.** Tabela `FiscalEmissionExpectation` (§5.1) na mesma migração, classificada `BLOCKING` no reset, e o
  repositório `FiscalEmissionExpectationRepository` (+ interface): `findByUnit`, `upsert` (devolve o valor anterior).

### PR-1 — Leitura pura das vias 1, 2 e 3
- **QV-5.** Leitura nova `IJournalEntryRepository.findLedgerFactsInWindow(scope, { from, to }, tx?)`: lançamentos em
  `LEDGER_STATUSES` com data na janela, sem `closing`, cada um com `sourceType`, `sourceId`, `reversedById`, pernas com
  natureza da conta e, quando `reversal`, a origem e a venda do original. Consultas em número fixo: não cresce com a
  quantidade de vendas.
- **QV-6.** `computeFourWay(entrada)` em `fourWayReconciliation.ts`: função pura. Devolve os totais das vias 1 a 3, a
  ponte e as pendências dos pares 1×2 e 2×3, com as regras do §2.3. Recebe `emissionExpected` e as contas de receita
  já resolvidas.
- **QV-7.** Testes de tabela de `computeFourWay`: o exemplo do §2.6 nas duas configurações de pacote; cada código de
  ponte e de pendência com um caso que o dispara e um que não dispara; a identidade da soma em todos.
- **QV-8.** `FourWayReconciliationService.preview(scope, competencia)`: confere a policy de leitura, valida a
  competência, monta a entrada (QV-5, `findForIbsCbs`, `ReceitaFiscalService.tieOut`, porta de contas de receita) e
  chama `computeFourWay`. Via 4 fica `NOT_COMPUTED` neste PR. Sem rota. Fábrica no mesmo commit.

### PR-2 — Via 4 e emissão esperada
- **QV-9.** Porta `ACC/ports/FourWayCountryPort.ts` e `BrFourWayCountry.ts` (§2.4): `taxBase` e `emissionExpected`.
  Leituras novas, só de leitura: `ISimplesApuracaoRepository` (a confirmada da unidade e do mês),
  `ITaxAssessmentRepository` (a linha de PIS `CONFIRMED` do período) e `IFiscalDocumentRepository.existsProductionByKind`.
- **QV-S2.** `emissionExpected` lê a linha do QV-S1 e cai no padrão se não houver (§2.4). Um caso por combinação:
  sem linha com e sem documento, linha `true`, linha `false`, instância desligada.
- **QV-10.** `computeFourWay` ganha o par 2×4: `REGIME_CAIXA`, `COTA_PARCEIRO`, `BASE_DIFERENTE`, `SEM_APURACAO`,
  `BASE_OUTRA_UNIDADE`. Um caso por código.
- **QV-13.** Três testes de integração que **decidem** as leituras inferidas, com dado real do Prisma: (a) Simples por
  competência com devolução: Σ atividades = via 2; (b) PIS/Cofins com devolução: as duas linhas somadas = via 2;
  (c) contrato de parceria em vigor: base = via 2 − cota. Teste vermelho corrige a tabela do §2.4 no mesmo PR e, se a
  regra mudar de sentido, para e sobe à coordenadora.

### PR-3 — Amarre do balcão por data
- **QV-11.** Leitura nova no `IPostingRepository` (totais por conta contando o estorno pela origem do original) e
  `TieOutDiagnosticService.tieOut(scope, { asOf? })`: com `asOf`, o check `pos_receivable` usa o razão até a
  data; os outros três continuam na posição de hoje e respondem `asOfSupported: false`. Estorno de lançamento de origem
  de venda passa a contar como origem de venda. Fecha `L-20261222-140514-317d`; fecha `L-20261222-150454-a1d2` só para a
  conta do balcão. Sem `asOf` e sem estorno, o resultado de hoje não muda (teste de regressão).
- **QV-12.** O retrato grava o resíduo do balcão no fim do mês (`posResidualCents`), lido do QV-11. Resíduo ≠ 0 não é
  pendência: aparece na tela como aviso com link para o amarre.
### PR-4 — Rodar, justificar, trilha, check do fechamento (sem rota)
- **QV-14.** `FourWayReconciliationRepository` (+ interface): `createRun` (rodada e pendências na mesma transação,
  número = maior + 1 dentro dela), `findLatest`, `findRunById`, `listRuns`, `justifyDivergence` (CAS: só grava com
  `justifiedAt` nulo).
- **QV-15.** `FourWayReconciliationService.run(scope, competencia)`: policy de escrita, `preview` completo, grava,
  copia a justificativa da rodada anterior quando chave, motivo e valor são iguais (`carriedFromId`), audita
  `four_way.ran`. `P2002` no número: uma nova tentativa; persistindo, 409 `FOUR_WAY_RUN_CONFLICT`.
- **QV-16.** `latest(scope, competencia)`: última rodada, `outcome` derivado (§2.5) e `stale` (§5.3).
- **QV-17.** `justify(scope, divergenceId, text)`: na mesma transação confere que a pendência é da **última** rodada do
  mês e que está aberta, e grava. Rodada superada: 409 `FOUR_WAY_RUN_SUPERSEDED`. Já justificada: 409
  `FOUR_WAY_ALREADY_JUSTIFIED`. Audita `four_way.divergence_justified`. Os dois eventos entram na allowlist do
  `auditCanonical.ts` no commit que os emite (só ids, competência, número e contagens; o texto da justificativa entra
  como o `reason` do período, `auditCanonical.ts:41-43`).
- **QV-20.** `ACC/models/closingChecks.ts`: `FOUR_WAY_RECONCILED` deixa `PIECE_NOT_BUILT` e passa a ler `latest`
  (§5.5). O teste do item FA-5 do fechamento perde um id.

### PR-5 — Rotas
- **QV-18.** As cinco rotas da conferência (§5.4): Route → Controller novo `fourWayReconciliationController.ts` →
  Service. Todas aceitam `ownerUserId` e resolvem o escopo por `resolveGovernance` (`read` nos `GET`, `write` nos
  `POST`). Nenhuma é pública: não entram em `publicApiRoutes` (`server/src/middleware/auth.ts:43`). Não abrem a
  funcionário: `tenantMemberGate.ts` não é tocado.
- **QV-S3.** `FiscalEmissionExpectationService` e as duas rotas da chave (§5.4), no mesmo controller, com a mesma
  regra de `ownerUserId` + `resolveGovernance`. `PUT` com o valor que já vale: 200, nenhuma escrita, nenhum evento.
  Mudança: grava e audita `fiscal_emission_expectation.changed` (unidade, tipo, de, para), na allowlist no mesmo commit.
- **QV-19.** Registros: `server/src/routes/accounting.ts`, `routes/docs/accounting.four-way.paths.ts` +
  `routes/docs.paths.ts`, `server/public/openapi.json` regenerado, fábrica. Os schemas já estão no snapshot (QV-4). O piso
  de `openapi-paths.test.ts` está congelado (`:11`): **não sobe**. Quem prova que a rota está na spec é
  `server/src/__tests__/route-spec-wiring.test.ts`.
- **QV-21.** Teste de aceitação HTTP + banco: rodar, ler, justificar, rodar de novo, ligar e desligar a chave; razão
  idêntico antes e depois.

### PR-6 — Tela
- **QV-22.** `my-app/lib/services/accounting.service.ts`: `getFourWay`, `runFourWay`, `listFourWayRuns`,
  `getFourWayRun`, `justifyFourWayDivergence`, `getEmissionExpectation`, `setEmissionExpectation`; todos levam `ownerUserId` no modo contador; tipos espelham os DTOs.
- **QV-23.** `FourWayReconciliationPanel` dentro da aba `periodos` (fato 24), com o conteúdo do §5.6.
- **QV-24.** `PeriodsPanel`: botão "Conferir quatro vias" em cada mês criado. `ClosingChecklistPanel`: o "Resolver" do
  item `FOUR_WAY_RECONCILED` abre o painel.
- **QV-25.** Quatro estados, 375 px, só teclado, e as chaves `fourWay.*` em
  `my-app/public/locales/pt/accounting.json` e `en/accounting.json` no mesmo commit (um texto por código do §2.3).

- **QV-S4.** No painel, bloco "Notas que esta unidade emite pelo Luminaris": uma chave por tipo (NFS-e, NFC-e, NF-e),
  com "padrão" quando ninguém escolheu e desabilitada, com o motivo, quando a instância não emite o tipo. Mudar a chave
  mostra "Confira de novo para valer".

## 4. Destino do dado que já existe e como reverter

- **Dado antigo:** nenhuma tabela existente muda. Mês anterior a esta peça não tem rodada: `GET` devolve `run: null`.
  Sem preenchimento retroativo. Rodar um mês antigo é permitido e lê o razão como está hoje.
- **Mês fechado em definitivo:** pode rodar e justificar. Nada que a rodada faz toca o período.
- **Reverter:** `git revert` do PR. As duas tabelas ficam órfãs e não atrapalham. Revertido o PR-3, o check volta a
  `PIECE_NOT_BUILT` (rodadas antigas do checklist seguem como estão: são retrato). Não há dado a desfazer no razão.
- **Reset contábil:** com rodada gravada, o reset responde 409 (classe `BLOCKING`). Escolha declarada: prova não some
  por reset.

## 5. Contratos (esboço) e bordas

### 5.1 Tabelas (Prisma first-class; Registro de Fronteira no PRE-ADR §2.2)
As três levam `id` (cuid), `userId` (relação `User`, `onDelete: Cascade`, como as demais) e `unitId`.

```prisma
model FourWayReconciliationRun {        // retrato: sem update, sem deletedAt
  competencia String                    // AAAA-MM
  number      Int                       // 1, 2, 3… por (dono, unidade, mês)
  via1Cents BigInt   via2Cents BigInt   via3Cents BigInt?   via4Cents BigInt?   // null = via não conferida
  via3Status String                     // COMPARED | PARTIAL | NOT_APPLICABLE
  via4Status String                     // CONFIRMED | NO_ASSESSMENT | NOT_APPLICABLE | OTHER_UNIT
  regime String?
  bridge Json                           // FourWayBridgeLine[] (explicadas)
  emissionExpected Json                 // { NFSE, NFE, NFCE }: o que valia na rodada (expected e source)
  posResidualCents BigInt
  openCount Int                         // pendências abertas no nascimento
  inputsFingerprint String              // §5.3
  registryVersion Int
  ranById String   ranAt DateTime @default(now())
  @@unique([userId, unitId, competencia, number])   @@map("four_way_reconciliation_runs")
}
model FourWayDivergence {               // nasce com a rodada; só os 3 campos de justificativa mudam, uma vez
  runId String                          // FK, onDelete: Cascade
  keyType String                        // SALE | FISCAL_DOCUMENT | JOURNAL_ENTRY | PERIOD
  keyId String
  reason String                         // código de pendência do §2.3
  pair String                           // 1x2 | 2x3 | 2x4
  amountCents BigInt   otherCents BigInt?           // o "R$ Y" de VALOR_DIFERENTE e BASE_DIFERENTE
  justification String?   justifiedById String?   justifiedAt DateTime?   carriedFromId String?
  @@unique([runId, keyType, keyId, reason])   @@index([userId, unitId, runId])   @@map("four_way_divergences")
}
model FiscalEmissionExpectation {       // escolha do dono ou do contador; uma linha por (unidade, tipo); sem deletedAt
  kind String                           // NFSE | NFE | NFCE
  expected Boolean
  setById String   updatedAt DateTime @updatedAt
  @@unique([userId, unitId, kind])   @@map("fiscal_emission_expectations")
}
```

`PurgeDeletedRecords.ts` **não** é tocado: nenhuma das três tem `deletedAt` (fato 26). Dado pessoal: nenhum; as chaves
são ids.

### 5.2 DTOs (`FourWayReconciliationDto.ts`; todos `.strict()`)

```ts
const Competencia = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const Cents = z.string().regex(/^-?\d+$/);               // BigInt como string, convenção INCR-4
const Pair = z.enum(['1x2', '2x3', '2x4']);  const Kind = z.enum(['NFSE', 'NFE', 'NFCE']);
const Owner = { unitId: z.string().min(1), ownerUserId: z.string().min(1).optional() };
export const FourWayQuerySchema = z.object({ ...Owner, competencia: Competencia }).strict();   // também o corpo do POST …/run
export const JustifyDivergenceSchema = z.object({ ...Owner, text: z.string().trim().min(10).max(1000) }).strict();
export const SetEmissionExpectationSchema = z.object({ ...Owner, expected: z.boolean() }).strict();   // `:kind` = Kind
export const EmissionExpectationViewSchema = z.object({
  kind: Kind, expected: z.boolean(), source: z.enum(['EXPLICIT', 'DEFAULT']), instanceEnabled: z.boolean(), canSet: z.boolean(),
}).strict();
export const FourWayBridgeLineSchema = z.object({
  code: FourWayBridgeCode, pair: Pair, amountCents: Cents, count: z.number().int().min(0),
}).strict();
export const FourWayDivergenceViewSchema = z.object({
  id: z.string(), keyType: FourWayKeyType, keyId: z.string(), reason: FourWayDivergenceCode, pair: Pair,
  amountCents: Cents, otherCents: Cents.nullable(),
  justification: z.string().nullable(), justifiedAt: z.string().nullable(), carried: z.boolean(),
}).strict();
export const FourWayRunViewSchema = z.object({
  id: z.string(), competencia: Competencia, number: z.number().int(), ranAt: z.string(), ranById: z.string(),
  vias: z.object({ v1: Cents, v2: Cents, v3: Cents.nullable(), v4: Cents.nullable() }).strict(),
  via3Status: z.enum(['COMPARED', 'PARTIAL', 'NOT_APPLICABLE']),
  via4Status: z.enum(['CONFIRMED', 'NO_ASSESSMENT', 'NOT_APPLICABLE', 'OTHER_UNIT']),
  regime: z.string().nullable(), bridge: z.array(FourWayBridgeLineSchema), posResidualCents: Cents,
  emissionExpected: z.array(EmissionExpectationViewSchema.omit({ canSet: true, instanceEnabled: true })),
  outcome: z.enum(['PASS', 'WARN', 'FAIL']), openCount: z.number().int(), justifiedCount: z.number().int(),
  divergences: z.array(FourWayDivergenceViewSchema), divergencesTotal: z.number().int(),   // página de 50; `?page=`
}).strict();
export const FourWayLatestViewSchema = z.object({
  run: FourWayRunViewSchema.nullable(),                    // null = mês nunca conferido
  stale: z.boolean(), staleReason: z.enum(['LEDGER', 'DOCUMENTS', 'ASSESSMENT', 'EXPECTATION', 'REGISTRY']).nullable(),
  canRun: z.boolean(), canJustify: z.boolean(),
}).strict();
```

### 5.3 "Atual" e "desatualizada"
`inputsFingerprint` = sha256 de: contagem e somas de débito e crédito do razão no mês (`periodFingerprint`, leitura que
o FA-3 do fechamento cria); contagem e Σ `vServCents` dos documentos de produção do mês por status; id da apuração
confirmada (ou vazio); o `expected` efetivo de cada tipo; `registryVersion`. `latest` recalcula e compara. Diferente = `stale: true`, com o primeiro motivo
que mudou. Cobre o caso em que só a nota muda (cancelamento em outro mês não mexe no razão do mês da venda).

### 5.4 Rotas (todas sob `/api/accounting`, autenticadas, família "só dono")

| Rota | Acesso de governança | Policy | Resposta |
|---|---|---|---|
| `GET /four-way-reconciliation?unitId&competencia[&ownerUserId][&page]` | `read` | `canReadTaxAssessment` | `FourWayLatestView` |
| `GET /four-way-reconciliation/runs?unitId&competencia[&ownerUserId]` | `read` | idem | lista (número, data, quem, totais, contagens) |
| `GET /four-way-reconciliation/runs/:id?unitId[&ownerUserId][&page]` | `read` | idem | `FourWayRunView` (o retrato como nasceu, mais as justificativas) |
| `POST /four-way-reconciliation/run` | `write` | `canClosePeriod` | 201, `FourWayLatestView` |
| `POST /four-way-reconciliation/divergences/:id/justify` | `write` | `canClosePeriod` | 200, a pendência |
| `GET /fiscal-emission-expectation?unitId[&ownerUserId]` | `read` | `canReadTaxAssessment` | três `EmissionExpectationView` |
| `PUT /fiscal-emission-expectation/:kind` | `write` | `canClosePeriod` | 200, a `EmissionExpectationView` do tipo |

Sem método novo de policy: as duas existentes já dizem "quem lê apuração" e "quem fecha período" (PRE-ADR §2.5).

### 5.5 O check do fechamento

| Situação | `FOUR_WAY_RECONCILED` | `detailCode` |
|---|---|---|
| mês sem rodada | `FAIL` | `FOUR_WAY_NOT_RUN` |
| rodada desatualizada | `FAIL` | `FOUR_WAY_STALE` |
| rodada atual `PASS` | `PASS` | — |
| rodada atual `WARN` | `WARN` | `FOUR_WAY_JUSTIFIED` ou `FOUR_WAY_NOTES_NOT_CHECKED` |
| rodada atual `FAIL` | `FAIL`, com a contagem de pendências abertas | `FOUR_WAY_OPEN` |

O check só lê; não dispara rodada (uma transação a menos para cair no meio). A gravidade no fechamento é a do F-FA-11
(c), já ratificado: `FAIL` recusa o definitivo, com "fechar mesmo assim" do contador; no provisório só avisa.

### 5.6 Tela (`FourWayReconciliationPanel`)
- [ ] Abre pelo botão do mês; o foco vai para o título e, ao fechar, volta ao botão.
- [ ] Cabeçalho: mês, "Conferência nº N, <data e hora>, por <nome>", selo "Atual" ou "Desatualizada" com o motivo.
- [ ] Quatro cartões com os totais. Via não conferida mostra "Não conferida" e o motivo, nunca "R$ 0,00".
- [ ] Ponte: uma linha por código, com texto, valor e sinal, agrupada por par.
- [ ] Pendências: texto do código com os valores, link para o fato (venda, nota ou lançamento) e "Justificar".
- [ ] "Justificar": campo de 10 a 1.000 caracteres com contador; o botão só habilita dentro da faixa.
- [ ] "Conferir de novo" roda e redesenha. "Histórico" lista as rodadas do mês; abrir uma mostra o retrato dela.
- [ ] Unidade sem emissão esperada: faixa "As notas não foram conferidas: esta unidade não emite pelo Luminaris."
- [ ] Sem `canRun`, o botão de conferir não aparece; sem `canJustify`, o de justificar não aparece.
- [ ] Visual pelos tokens do `frontend-design-system`, como o `PeriodsPanel`.

### 5.7 Bordas, comando a comando

| Borda | `POST …/run` | `POST …/justify` | `GET` |
|---|---|---|---|
| Dado antigo | mês sem rodada: cria a nº 1 | pendência de rodada anterior ao registro atual: aceita (o código gravado vale) | `run: null` |
| Repetição | duas chamadas = duas rodadas; a última vale | segunda: 409 `FOUR_WAY_ALREADY_JUSTIFIED`, texto intacto | idempotente |
| Concorrência | duas ao mesmo tempo: as duas gravam, números diferentes (`@@unique`); vale a maior | justificar × rodada nova: a checagem "é da última rodada" e a escrita ficam na mesma transação; perde quem chega depois, com 409 `FOUR_WAY_RUN_SUPERSEDED` | lê o que estiver gravado |
| Uso errado | competência fora do formato ou mês futuro: 400 `INVALID_COMPETENCIA`; `unitId` ausente: 400 | id inexistente ou de outro dono: 404; texto fora da faixa: 400 | rodada inexistente: 404 |
| Quem pode | dono, ou contador ativo com `ownerUserId`; `canClosePeriod`. Sem permissão: **403**. `ownerUserId` de quem ele não atende: 403 `ACCOUNTANT_NOT_ASSIGNED`. Funcionário: não alcança (fato 22). Nunca 401 dentro da sessão | os mesmos | `canReadTaxAssessment` |
| Contagem e limite | sem limite de rodadas | uma justificativa por pendência | página de 50 |
| Recusa × só impresso | a rodada nunca recusa: pendência só aparece | — | — |
| Falha no meio | uma transação: rodada e pendências entram juntas ou nenhuma. O evento de trilha é gravado depois; se falhar, a rodada fica e o erro vai ao log (a rodada é o próprio registro) | uma transação | — |
| Falha externa | não há chamada externa. Leitura que lança (conta de receita ambígua no vínculo: 400 do `contasDeReceita`) devolve o erro e **não grava rodada** | — | erro com "Tentar de novo" na tela |
| Efeito ao lado | 1 rodada, N pendências, 1 evento | 3 campos, 1 evento | nenhum |
| Formato gravado | `bridge` no formato de `FourWayBridgeLineSchema`; o check e a tela leem esse formato | — | — |

- **Multiunidade:** uma rodada por unidade. A unidade A não lê nem grava nada da B. Apuração lida de outra unidade:
  `BASE_OUTRA_UNIDADE`.
- **Chave de emissão (`PUT`):** grava o dono ou o contador ativo com `ownerUserId`. Com contador ativo, **o dono grava
  e recebe 200**: a chave é tabela própria, não `AccountingScopeSettings`, e não vira proposta. `expected: true` com
  `instanceEnabled = false`: 400 `EMISSION_NOT_AVAILABLE`. Tipo fora do enum: 400. Unidade que não é do dono: 404
  `UNIT_NOT_FOUND` (`ACC/services/AccountingScopeResolver.ts:59`). Dois `PUT` ao mesmo tempo: o `@@unique` deixa uma
  linha; vale o último. A rodada antiga não muda: é retrato; `latest` passa a `stale` com `EXPECTATION`.
- **Configuração:** este BRIEF não grava nada em `AccountingScopeSettings`.
- **Contador ativo, efeito declarado:** sete handlers aceitam `ownerUserId`. Nenhum escreve no razão.

## Critérios de aceite (DoR)

**Caminho feliz e regras**

1. **Dado** o mês do §2.6 com `pacoteFatoGerador = 'CONSUMO'`, **quando** `computeFourWay` roda, **então** as vias são
   154000 / 54000 / 51000 / 54000 centavos, a ponte tem `PACOTE_VENDIDO` −100000 e `DEVOLUCAO` +5000, e há uma pendência
   `NOTA_REJEITADA_COM_RECEITA` de 8000 — *Verificação:* `fourWayReconciliation.test.ts` (unit)
2. **Dado** o mesmo mês com `pacoteFatoGerador = 'VENDA'`, **quando** roda, **então** a via 3 é 121000 e a ponte ganha
   `PACOTE_NOTA_NA_VENDA` +70000 — *Verificação:* unit
3. **Dado** qualquer caso da tabela de testes, **quando** roda, **então** `V2 = V1 + Σ(1×2)`, `V3 = V2 + Σ(2×3)` e
   `V4 = V2 + Σ(2×4)`, somando explicadas e pendências — *Verificação:* unit (propriedade sobre todos os casos)
4. **Dado** uma venda de 100,00 paga em dinheiro, outra em Pix, outra em cartão, **quando** roda, **então** as quatro
   vias são iguais nas três e nenhum `sale.settled` entra na via 1 — *Verificação:* unit
5. **Dado** uma venda de janeiro cancelada em fevereiro, com a nota cancelada, **quando** roda janeiro e fevereiro,
   **então** janeiro tem `CANCELADA_NOS_DOIS_LADOS` −valor, fevereiro +valor, e nenhuma pendência — *Verificação:* unit
6. **Dado** uma venda de janeiro devolvida em fevereiro, nota ainda válida, **quando** roda fevereiro, **então** há
   `DEVOLUCAO` +valor e nenhuma pendência — *Verificação:* unit
7. **Dado** uma venda cujo lançamento foi estornado e cuja nota segue autorizada, **quando** roda, **então** a pendência
   é `NOTA_SEM_VENDA`, e não "venda com nota": o lançamento com `reversedById` não conta como vivo —
   *Verificação:* `FourWayReconciliationService.integration.test.ts`
8. **Dado** um lançamento manual de 10,00 a crédito de `3.1`, **quando** roda, **então** há `LANCAMENTO_SEM_ORIGEM` de
   1000 e o resultado é `FAIL` — *Verificação:* unit
9. **Dado** uma unidade sem documento de produção de NFSE, **quando** roda um mês com receita de serviço, **então**
   `via3Status = 'NOT_APPLICABLE'`, não há `VENDA_SEM_NOTA`, a ponte tem `SEM_EMISSAO_PELO_LUMINARIS` e o resultado
   máximo é `WARN` — *Verificação:* unit + integração
10. **Dado** uma unidade com emissão esperada de NFSE e sem emissão de NFCE, numa venda mista (serviço e produto),
    **quando** roda, **então** o serviço sem nota vira `VENDA_SEM_NOTA`, o produto entra em
    `SEM_EMISSAO_PELO_LUMINARIS` e `via3Status = 'PARTIAL'` — *Verificação:* unit
11. **Dado** Simples por caixa com apuração confirmada cuja receita auferida é igual à via 2, **quando** roda,
    **então** a ponte tem `REGIME_CAIXA` e não há `BASE_DIFERENTE` — *Verificação:* unit
12. **Dado** apuração confirmada e, depois, um lançamento de receita no mês, **quando** roda, **então** há
    `BASE_DIFERENTE` com os dois valores — *Verificação:* integração
13. **Dado** uma rodada com uma pendência, **quando** quem fecha período justifica com 10 caracteres ou mais,
    **então** o resultado passa a `WARN`, nunca `PASS`, e a trilha tem `four_way.divergence_justified` —
    *Verificação:* `fourWayReconciliation.acceptance.test.ts`
14. **Dado** uma pendência justificada, **quando** roda de novo com chave, motivo e valor iguais, **então** a rodada
    nova traz a justificativa com `carried: true`; com valor diferente, a pendência nasce aberta — *Verificação:* integração
15. **Dado** rodada atual `FAIL`, **quando** o checklist do fechamento roda, **então** `FOUR_WAY_RECONCILED` é `FAIL`
    com `FOUR_WAY_OPEN`; sem rodada, `FOUR_WAY_NOT_RUN`; com nota cancelada depois da rodada, `FOUR_WAY_STALE` —
    *Verificação:* `closingChecks` (unit) + integração

**Negativos e bordas**

16. **Dado** mês sem nenhuma venda, **quando** roda, **então** grava a rodada com zeros e resultado `PASS` —
    *Verificação:* integração
17. **Dado** duas chamadas de `run` ao mesmo tempo para o mesmo mês, **quando** terminam, **então** há duas rodadas
    com números diferentes e `latest` devolve a de maior número — *Verificação:* integração (`Promise.all`)
18. **Dado** uma justificativa e uma rodada nova disparadas ao mesmo tempo, **quando** terminam, **então** ou a
    justificativa está na rodada nova (copiada), ou a chamada recebeu 409 `FOUR_WAY_RUN_SUPERSEDED`; nunca fica
    gravada só na rodada velha com 200 — *Verificação:* integração (`Promise.all`)
19. **Dado** uma pendência já justificada, **quando** justificam de novo, **então** 409 `FOUR_WAY_ALREADY_JUSTIFIED`
    e o primeiro texto fica — *Verificação:* aceitação
20. **Dado** `competencia = '2026-13'`, `'2026-1'` ou um mês futuro, **quando** chama qualquer rota, **então** 400 e
    nenhuma rodada gravada — *Verificação:* aceitação
21. **Dado** uma leitura que lança no meio (vínculo com duas contas para o mesmo papel), **quando** roda, **então** a
    resposta é o erro e a contagem de rodadas do mês não muda — *Verificação:* integração
22. **Dado** um usuário sem permissão de fechar período, **quando** chama `run` ou `justify`, **então** 403 e nada
    gravado; **dado** um contador com `ownerUserId` de quem ele não atende, **então** 403
    `ACCOUNTANT_NOT_ASSIGNED`; **dado** um funcionário, **então** a recusa do `tenantMemberGate`. Nenhum caso
    responde 401 com sessão válida — *Verificação:* aceitação
23. **Dado** o contador ativo com `ownerUserId` certo, **quando** roda e justifica, **então** 201 e 200, e a rodada é
    gravada no escopo do dono — *Verificação:* aceitação
24. **Dado** duas unidades do mesmo dono, **quando** roda a unidade A, **então** nenhuma linha da B é lida na via 1, 2
    ou 3 nem gravada; **dado** apuração lida da B, **então** A tem `BASE_OUTRA_UNIDADE` — *Verificação:* integração
25. **Dado** o razão antes de `run` e de `justify`, **quando** terminam, **então** a contagem e as somas de
    `JournalEntry` e `Posting` são idênticas, e nenhum `FiscalDocument` mudou — *Verificação:* aceitação
26. **Dado** uma origem nova acrescentada à união `SaleSourceType` sem linha no registro, **quando** compila,
    **então** o `tsc` falha — *Verificação:* `npx tsc --noEmit` (o teste do registro lista as chaves)
27. **Dado** `tieOut(scope)` sem `asOf` num escopo sem estorno de venda, **quando** roda, **então** o relatório é
    igual ao de antes do QV-11; **dado** uma venda cancelada, **então** `pos_receivable` deixa de divergir —
    *Verificação:* `TieOutDiagnosticService.test.ts`

**Chave de emissão (F-QV-1 (b))**

28. **Dado** uma unidade sem linha gravada, **quando** lê a chave, **então** cada tipo vem com `source: 'DEFAULT'`, e
    `expected` é verdadeiro só nos tipos que já têm documento de produção na unidade — *Verificação:* aceitação
29. **Dado** NFSE no padrão desligado, **quando** quem fecha período faz `PUT …/NFSE` com `expected: true`, **então**
    200, `source: 'EXPLICIT'`, e NFE e NFCE não mudam; **quando** faz `expected: false`, **então** volta a não
    esperar — *Verificação:* aceitação
30. **Dado** uma rodada nº 1 gravada com NFSE não esperada, **quando** a chave liga e roda de novo, **então** a nº 2
    tem `VENDA_SEM_NOTA` para o serviço sem nota, a nº 1 lida por id é idêntica ao que era, e entre as duas `latest`
    respondeu `stale` com `EXPECTATION` — *Verificação:* integração
31. **Dado** um funcionário, **quando** chama `GET` ou `PUT` da chave, **então** 403 `MEMBER_ROUTE_NOT_ENABLED` e
    nada gravado — *Verificação:* aceitação
32. **Dado** contador ativo na unidade, **quando** o **dono** faz o `PUT`, **então** 200 e a linha é gravada (não 409,
    não proposta); **quando** o contador faz com `ownerUserId`, **então** 200; com `ownerUserId` de quem ele não
    atende, 403 `ACCOUNTANT_NOT_ASSIGNED` — *Verificação:* aceitação
33. **Dado** um `PUT` que muda o valor, **quando** termina, **então** a trilha tem um
    `fiscal_emission_expectation.changed` com unidade, tipo, valor anterior e novo — *Verificação:* integração
34. **Dado** `unitId` de outro dono, **quando** chama `GET` ou `PUT`, **então** 404 `UNIT_NOT_FOUND` e nenhuma linha
    criada — *Verificação:* aceitação
35. **Dado** a chave já em `true`, **quando** o mesmo `PUT` chega de novo, **então** 200, uma linha só e **nenhum**
    segundo evento de trilha — *Verificação:* integração
36. **Dado** instância sem adaptador real em produção para NFCE, **quando** `PUT …/NFCE` com `expected: true`,
    **então** 400 `EMISSION_NOT_AVAILABLE`; e uma linha `true` gravada antes de o adaptador sair conta como não
    esperada na rodada — *Verificação:* unit + aceitação

**Tela**

- [ ] Vazio: "Este mês ainda não foi conferido" e o botão de conferir — *Verificação:* `vitest`
- [ ] Carregando: indicador com `aria-busy`; erro: mensagem e "Tentar de novo", que refaz a chamada — *Verificação:* `vitest`
- [ ] Sem permissão (403): mensagem própria, sem botão de ação — *Verificação:* `vitest`
- [ ] Via não conferida mostra "Não conferida", nunca "R$ 0,00" — *Verificação:* `vitest`
- [ ] No modo contador, as sete chamadas levam `ownerUserId` — *Verificação:* `vitest`
- [ ] Chave de tipo que a instância não emite aparece desabilitada, com o motivo; mudar uma chave mostra "Confira de
      novo para valer" — *Verificação:* `vitest`
- [ ] A 375 px não há rolagem horizontal; tudo se alcança com Tab, Shift+Tab, Enter e Esc, com foco visível —
      *Verificação:* `vitest` (largura) + `runbook-tela`
- [ ] Toda chave `fourWay.*` existe em pt e en; cada código do §2.3 tem texto nas duas — *Verificação:* teste de paridade i18n

- [ ] **Não funcional:** `POST …/run` de um mês com 5.000 vendas, num tenant com 50 mil lançamentos, tem p95 ≤ 5 s no
      servidor; `GET /four-way-reconciliation` tem p95 ≤ 500 ms (destino §14, linhas 16-17, medido como nas linhas
      29-30). O número de consultas de `preview` é o mesmo com 10 e com 200 vendas — *Verificação:* integração
      (contagem de consultas) + medição no build de produção antes de mergear o PR-4

## Fora de escopo

- Somar unidades numa conferência só.
- Conciliação de adquirente e de extrato; tesouraria.
- Corrigir o que a conferência acha: quem corrige é o fluxo dono do fato.
- A lacuna `L-20261222-172807-4ece` (cadeia de auditoria não lê o razão).
- Códigos de ponte de fatos ainda em plano: gorjeta, devolução com crédito, cota do parceiro na nota.
- Base de IBS/CBS × notas, e base de IRPJ/CSLL trimestral.
- Abrir as rotas a funcionário.
- Rodar sozinho por agenda. O primeiro corte é por botão.
- Data-limite de amarre para a receber, a pagar e estoque (resto da `L-20261222-150454-a1d2`).

## 6. Forks e escolhas

### F-QV-1 — decidido pela sessão, por delegação do dono (22/12/2026: "Decide os outros por mim")
Não é fala do dono sobre o ponto. Pergunta: o F-PC-5 (a) diz "se a loja liga a emissão daquele tipo"; a seleção do
emissor é da instância (fato 12) e não há chave por unidade (fato 13). O que conta como "a loja liga"?

| Opção | Custo real | Situação |
|---|---|---|
| (a) evidência: a unidade já tem documento de produção do tipo | zero tabela; loja que emitiu uma vez e parou vê toda venda como pendência e só tem a justificativa | vira o **padrão** de (b) |
| **(b)** chave explícita por unidade e tipo, com o padrão de (a) quando ninguém escolheu | 1 tabela, 2 rotas, 3 chaves na tela (QV-S1 a S4) | **decidida** |
| (c) perfil fiscal com dados de emissão completos | zero tabela; os campos são da NFS-e, e NFC-e e NF-e ficam sem critério | descartada |

Fonte de (b): Odoo `20.0` em `b90af5a`, `addons/account_edi/models/account_journal.py:13-18`: `edi_format_ids` é por
diário, calculado, gravado e editável (`readonly=False, store=True`), com padrão por formato
(`_is_enabled_by_default_on_journal`, `:76`); a fatura só gera documento para os formatos do diário
(`account_move.py:240`). Lido pela sessão (skill `consulta-odoo`) e conferido pela coordenadora. ERPNext não
consultado: o Odoo respondeu. **Não olhei:** telas, `l10n_*`, Enterprise. **No Luminaris:** "diário" traduz para
(unidade, tipo de nota). Se toda venda exige nota é lei, e não foi perguntado.

### Escolhas tomadas (rotina; leitura da sessão)
1. **Via 1 pelo lançamento de abertura**, não pela conta (§2.1). Muda a letra do PRE-ADR §2.1; mantém o sentido.
2. **Sai `PARCELADA` e `RETENCAO_NA_FONTE`; entram `TITULO_SEM_RECEITA`, `SEM_EMISSAO_PELO_LUMINARIS`,
   `PACOTE_NOTA_EM_DOBRO`, `BASE_OUTRA_UNIDADE`; `COTA_PARCEIRO` entra já, só no par 2×4** (fato 21).
3. **`IBS_CBS_POR_FORA` é reconhecido pela origem `ibs_cbs_assessment`**, não pelos campos da nota (fato 20).
4. **`CANCELADA_NOS_DOIS_LADOS` vale entre meses**, com valor e sinal.
5. **Via 4 por regime:** Simples lê o DAS; Presumido e Real leem o PIS; MEI não se aplica.
6. **`outcome` derivado**; a única escrita depois do nascimento é a justificativa, uma vez.
7. **Sem método novo de policy.** Reuso de `canReadTaxAssessment` e `canClosePeriod`.
8. **Reset:** as três tabelas são `BLOCKING` (o onboarding não escreve nenhuma; regra do arquivo de classificação).
   Reclassificar a chave como `SETUP` é decisão do dono; não foi pedida.
9. **O check não dispara rodada**; sem rodada ou desatualizada é `FAIL`.
10. **Justificar só na última rodada.**
11. **Painel na aba `periodos`**, para o contador alcançar.
12. **Tolerância zero, chave = venda, nota pelo `dCompet`:** herdadas do PRE-ADR (escolhas 1, 2 e 9).
13. **A chave só tem ligado e desligado.** Não há "voltar ao padrão": quem escolheu, escolheu.
14. **`expected: true` sem adaptador real na instância é recusado** (400), e linha antiga nessa situação não conta.

## 7. Pendente de validação externa

1. **Fim do regime de caixa do Simples.** O comentário do código diz "vigente até 31/12/2026"
   (`schema.prisma:3571-3573`). Não reli a norma. `REGIME_CAIXA` entra porque há apuração gravada nesse regime; se a
   regra acabou, o código só serve a meses de 2026. Não muda o desenho.
2. **Fato gerador da nota do pacote** e **devolução de serviço × ISS:** já com o contador (PRE-ADR §7, itens 2 e 3).

## 8. Insumos ausentes e achados fora de escopo

- **Insumo ausente:** mês real de homologação para medir ruído (PRE-ADR §9: mais de 5 % das vendas em pendência manda
  rever os códigos antes de mergear o PR-4).
- **Resolvidos do PRE-ADR §8:** o campo do regime de caixa (fato 16); a base com pacote (inferido; decide o QV-13);
  nota no uso em `VENDA` (fato 15).
- **Lacunas registradas:** `L-20261222-193744-29f1` (NF-e × venda ancora em lançamento estornado),
  `L-20261222-193744-25ab` (tie-out da receita ignora o vínculo; a via 2 herda), `L-20261222-193745-a31c` (nota em
  dobro no uso de pacote em `VENDA`), `L-20261222-193745-eb1d` (write-set do fechamento sem a classificação do reset).
- **Já na caixa:** fecha `317d`; fecha parte da `a1d2`; **não** fecha a `4ece`; a `3f70` aparece como `COTA_PARCEIRO`.

## 9. Testes-guarda (falham antes da mudança)

Critério 7 (não há leitura que distinga lançamento estornado), critério 27, segunda parte (reproduz a `317d`),
critério 26 (chaves do registro) e critério 25 (contagem do razão antes e depois).

## 10. Fases e PRs

| PR | Itens | Testa junto | Arquivos | Linhas (est.) | Depende de |
|---|---|---|---|---|---|
| PR-0 | QV-1 a 4, QV-S1 | contrato compila; guardas de reset e de snapshot verdes | 9 | 450 | — |
| PR-1 | QV-5 a 8 | exemplo do §2.6 e identidade da soma | 8 | 780 | PR-0 |
| PR-2 | QV-9, S2, 10, 13 | via 4 e emissão esperada | 14 | 760 | PR-1 |
| PR-3 | QV-11, 12 | amarre do balcão por data | 7 | 350 | PR-1 |
| PR-4 | QV-14 a 17, 20 | rodar, justificar, check | 8 | 700 | PR-2, PR-3, fechamento PR-1 |
| PR-5 | QV-18, S3, 19, 21 | as sete rotas | 10 | 650 | PR-4 |
| PR-6 | QV-22 a 25, S4 | tela | 8 | 700 | PR-5, fechamento PR-4 |

O PR-3 do primeiro corte passava de 15 arquivos com a chave: virou PR-4 (serviço) e PR-5 (rotas). O amarre saiu do
PR-2 pelo mesmo motivo (16 arquivos por nome). Sem `integration/`: cada PR sozinho deixa a `main` inteira (PR-0 a
PR-4 são código sem chamador de produção, com teste). Cada PR em contexto novo; handoff ao abrir o PR.

### O que a revisão da noite deve conseguir provar
- **PR-0:** `npx tsc --noEmit`; `npx jest src/features/accounting/models/__tests__/accountingResetClassification.test.ts --selectProjects unit`.
  Invariante: nenhuma tabela existente muda (a migração só tem `CREATE TABLE` e índices).
- **PR-1:** `npx jest src/features/accounting/models/__tests__/fourWayReconciliation.test.ts --selectProjects unit`
  dá 154000 / 54000 / 51000 e a pendência de 8000. Invariantes: `computeFourWay` não importa repositório; nenhuma
  leitura por `findBySource` decide "venda existe"; a soma fecha.
- **PR-2:** os três testes do QV-13 e os cinco casos do QV-S2 verdes. Invariante: o centro não importa `paises/br` nem
  `adapters/dfe` (`npm run check:arch`).
- **PR-3:** `TieOutDiagnosticService.test.ts`: sem `asOf` e sem estorno, relatório igual ao de antes; venda cancelada
  deixa de divergir.
- **PR-4:** teste de integração do serviço com `--runInBand`: critérios 13 a 18. Invariantes: nenhuma escrita em
  `JournalEntry`, `Posting` ou `FiscalDocument`; "última rodada" e escrita na mesma transação.
- **PR-5:** `npx jest src/__tests__/fourWayReconciliation.acceptance.test.ts` e `route-spec-wiring.test.ts`.
  Invariantes: 403 e nunca 401; os sete handlers passam por `resolveGovernance`; o piso do OpenAPI não mudou.
- **PR-6:** `npx vitest run features/accounting/components/__tests__/FourWayReconciliationPanel.test.tsx`; build de
  produção. Invariante: paridade pt/en.

### Fichas
Em todas: **Destino** `main` · **Se der errado** `git revert` do PR (o efeito está na última frase de cada uma).

- **PR-0** · Branch `dev/four-way-contrato` · Sobreposição: `schema.prisma` e `accountingResetClassification.ts` com o
  PR-1 do fechamento (quem entrar depois refaz a migração) · Dependências: nenhuma · Tamanho: 9 arquivos, ~450 linhas ·
  Aprovação: `revisor-independente` (tabela contábil) · Depois de pronto: PR-1 · Revertido: três tabelas órfãs.
- **PR-1** · Branch `dev/four-way-leitura` · Sobreposição: `IJournalEntryRepository.ts` e `JournalEntryRepository.ts` com
  o PR-1 do fechamento (um método de cada lado) · Dependências: PR-0 · Tamanho: 8 arquivos, ~780 linhas · Aprovação:
  `revisor-independente` (dinheiro) · Depois de pronto: PR-2 e PR-3 · Revertido: sem dado.
- **PR-2** · Branch `dev/four-way-base` · Sobreposição: `factory.ts`; `IFiscalDocumentRepository.ts` (conferir os PRs de
  nota abertos) · Dependências: PR-1 · Tamanho: 14 arquivos, ~760 linhas · Aprovação: `revisor-independente` (lei:
  base de imposto) · Depois de pronto: PR-4 · Revertido: sem dado.
- **PR-3** · Branch `dev/four-way-amarre` · Sobreposição: `IPostingRepository.ts` e `PostingRepository.ts` com o PR-1
  do fechamento · Dependências: PR-1 · Tamanho: 7 arquivos, ~350 linhas · Aprovação: `revisor-independente`
  (dinheiro) · Depois de pronto: PR-4 · Revertido: o amarre volta à posição de hoje e a `317d` reabre.
- **PR-4** · Branch `dev/four-way-rodada` · Sobreposição: `closingChecks.ts`, `auditCanonical.ts`, `factory.ts` ·
  Dependências: PR-2, PR-3 e o PR-1 do `BE-INCR-FECHAMENTO-ASSISTIDO` · Tamanho: 8 arquivos, ~700 linhas · Aprovação:
  `revisor-independente` (dinheiro) · Depois de pronto: medir o não funcional; PR-5 · Revertido: o check volta a
  `PIECE_NOT_BUILT`; rodadas gravadas ficam.
- **PR-5** · Branch `dev/four-way-rotas` · Sobreposição: `routes/accounting.ts`, `docs.paths.ts`, `auditCanonical.ts`,
  `factory.ts`, `openapi.json` (gerado: recria, não junta à mão) · Dependências: PR-4 · Tamanho: 10 arquivos, ~650
  linhas · Aprovação: `revisor-independente` (acesso) · Depois de pronto: PR-6 · Revertido: rotas somem; linhas da
  chave ficam e continuam valendo na rodada do serviço.
- **PR-6** · Branch `dev/four-way-tela` · Sobreposição: `PeriodsPanel.tsx`, `ClosingChecklistPanel.tsx`,
  `accounting.service.ts` e os dois `accounting.json` com o PR-4 do fechamento · Dependências: PR-5 e o PR-4 do
  fechamento · Tamanho: 8 arquivos, ~700 linhas · Aprovação: verde do CI; revisor se a classe de risco pedir · Depois
  de pronto: nó concluído · Revertido: as rotas ficam sem tela.

## 11. Dependências de merge

- `docs/adr/PRE-ADR-PROVA-CONTINGENCIA.md` (`dev/pre-adr-prova`) · antes deste BRIEF · o BRIEF cita desenho fora da `main`.
- `BE-INCR-FECHAMENTO-ASSISTIDO` PR-1 · antes do PR-4 · sem `closingChecks.ts` e `periodFingerprint` o QV-16 e o
  QV-20 não têm onde ligar.
- `BE-INCR-FECHAMENTO-ASSISTIDO` PR-4 · antes do PR-6 · o botão no `ClosingChecklistPanel` não existe.
- PR-2 e PR-3 · antes do PR-4, em qualquer ordem entre si · a rodada grava a via 4 e o resíduo do balcão.
- PR de cada fato novo dos vizinhos (§12) · junto com a linha dele no `FOUR_WAY_SOURCE_ROLE` · origem sem linha que
  toque receita vira pendência falsa.

## 12. O que cada vizinho precisa mudar (não editei nenhum)

| Vizinho | Mudança |
|---|---|
| `dev/brief-fechamento` | (1) `accountingResetClassification.ts` no write-set do PR-1 (fato 25; lacuna `eb1d`); (2) a linha de `FOUR_WAY_RECONCILED` (`:228`) diz "sem nó": agora há; (3) manter a assinatura de `periodFingerprint` (FA-3); (4) o "Resolver" precisa abrir painel dentro da aba `periodos` |
| `dev/brief-pagamento-misto`, `dev/brief-estorno-pagamento` | `sale.payment`, `sale.refund` e `payment.dispute.*` entram no registro como `OUTSIDE` |
| `dev/brief-tesouraria` (`4c26c7d22`) | `treasury.transfer`, `cash.session.difference` e `netting` entram como `OUTSIDE`. A guarda de estorno por fora dele trabalha por prefixo; o registro daqui é por nome exato, então cada nome novo precisa da sua linha |
| `dev/brief-conc-adquirente` (`70258c176`) | `acquirer.fee` e `acquirer.payout` entram como `OUTSIDE` |
| `dev/brief-venda-mista` | nada no registro. A conferência por `findBySource` (`:290`) deve exigir `reversedById` nulo |
| `dev/pre-adr-receita` | `contract.cycle.billed` = `OPENS_SALE`. `sale.tip` (D banco / C `2.1.1.03`) = `OUTSIDE`; o código `GORJETA` deixa de ser preciso, salvo se a gorjeta for à nota |
| `dev/brief-venda-parcelada` (#1743) | a origem do título parcelado entra como `OUTSIDE`; `PARCELADA` não existe mais |
| `PRE-ADR-PROVA-CONTINGENCIA` | §2.5 diz que o `tenantMemberGate` "já lista" `/api/accounting`: lista como "só dono" (fato 22) |

## 13. Write-set (contado por nome)

**PR-0 (9):** `server/prisma/schema.prisma`, `server/prisma/migrations/**` (1 migração),
`ACC/models/accountingResetClassification.ts`, `ACC/models/fourWayReconciliation.ts`,
`ACC/models/__tests__/fourWayReconciliation.registry.test.ts`, `ACC/dtos/FourWayReconciliationDto.ts`,
`ACC/dtos/__tests__/__dto-shapes__.json`, `ACC/repositories/IFiscalEmissionExpectationRepository.ts`,
`ACC/repositories/FiscalEmissionExpectationRepository.ts`.

**PR-1 (8):** `ACC/models/fourWayReconciliation.ts`, `ACC/models/__tests__/fourWayReconciliation.test.ts`,
`ACC/repositories/IJournalEntryRepository.ts`, `ACC/repositories/JournalEntryRepository.ts`,
`ACC/repositories/__tests__/JournalEntryRepository.ledgerFacts.integration.test.ts`,
`ACC/services/FourWayReconciliationService.ts`,
`ACC/services/__tests__/FourWayReconciliationService.integration.test.ts`, `server/src/lib/factory.ts`.

**PR-2 (14):** `ACC/ports/FourWayCountryPort.ts`, `ACC/paises/br/services/BrFourWayCountry.ts`,
`ACC/paises/br/services/__tests__/BrFourWayCountry.test.ts`, o repositório da apuração do Simples (interface e
implementação), o do `TaxAssessment` (interface e implementação), `ACC/repositories/IFiscalDocumentRepository.ts`,
`ACC/repositories/FiscalDocumentRepository.ts`, `ACC/models/fourWayReconciliation.ts`, o teste do modelo,
`ACC/services/FourWayReconciliationService.ts`, o teste de integração dele, `server/src/lib/factory.ts`. Os nomes dos
quatro arquivos de apuração são conferidos no primeiro commit; leitura que já existir tira o arquivo da conta.

**PR-3 (7):** `ACC/services/TieOutDiagnosticService.ts`, `ACC/services/__tests__/TieOutDiagnosticService.test.ts`,
`ACC/repositories/IPostingRepository.ts`, `ACC/repositories/PostingRepository.ts`,
`ACC/models/fourWayReconciliation.ts`, `ACC/services/FourWayReconciliationService.ts`, o teste de integração dele.

**PR-4 (8):** `ACC/repositories/IFourWayReconciliationRepository.ts`,
`ACC/repositories/FourWayReconciliationRepository.ts`, `ACC/services/FourWayReconciliationService.ts`, o teste de
integração dele, `ACC/domain/audit/auditCanonical.ts`, `ACC/models/closingChecks.ts`, o teste do FA-5,
`server/src/lib/factory.ts`.

**PR-5 (10):** `server/src/controllers/fourWayReconciliationController.ts`,
`ACC/services/FiscalEmissionExpectationService.ts`,
`ACC/services/__tests__/FiscalEmissionExpectationService.integration.test.ts`, `server/src/routes/accounting.ts`,
`server/src/routes/docs/accounting.four-way.paths.ts`, `server/src/routes/docs.paths.ts`,
`server/public/openapi.json`, `ACC/domain/audit/auditCanonical.ts`, `server/src/lib/factory.ts`,
`server/src/__tests__/fourWayReconciliation.acceptance.test.ts`.

**PR-6 (8):** `my-app/lib/services/accounting.service.ts`,
`my-app/features/accounting/components/FourWayReconciliationPanel.tsx` (+ teste),
`my-app/features/accounting/components/PeriodsPanel.tsx` (+ teste),
`my-app/features/accounting/components/ClosingChecklistPanel.tsx`, `my-app/public/locales/pt/accounting.json`,
`my-app/public/locales/en/accounting.json`.

**O que as rotas novas tocam:** OpenAPI (`docs/accounting.four-way.paths.ts`, `docs.paths.ts`, `openapi.json`; o piso
de `openapi-paths.test.ts` **não** sobe) · `auditCanonical.ts` (três eventos) · `factory.ts` · guarda de reset (PR-0,
três tabelas) · snapshot de DTO (PR-0). **Não tocam:** `tenantMemberGate.ts` e `auth.ts` (família "só dono", nenhuma
rota pública), `server/src/jobs/PurgeDeletedRecords.ts` (sem `deletedAt`), `ACC/policies/*` (sem método novo),
`ACC/services/ReceitaFiscalService.ts` (reuso), `AccountingScopeSettings`.

**Registros (pontos de estrangulamento):** `server/prisma/schema.prisma`, `server/prisma/migrations/**`,
`server/src/lib/factory.ts`, `server/src/routes/accounting.ts`, `server/src/routes/docs.paths.ts`,
`server/public/openapi.json`, `ACC/domain/audit/auditCanonical.ts`, `ACC/dtos/__tests__/__dto-shapes__.json`,
`ACC/models/accountingResetClassification.ts`, `ACC/models/closingChecks.ts`.

## 14. Frase de `executa`

> executa o BE-INCR-CONCILIACAO-QUATRO-VIAS, PR-0 a PR-6, depois do PRE-ADR-PROVA-CONTINGENCIA na main; o PR-4 espera
> o PR-1 do BE-INCR-FECHAMENTO-ASSISTIDO e o PR-6 espera o PR-4 dele.

## 15. As cinco perguntas (OPS-001)

1. **Objetivo:** retrato, ponte, pendência, chave de emissão, check e tela, em sete PRs. 2. **Grau:** no §1 e no §2.4;
inferidos os fatos 15, 17, 18 e 21 e três linhas da via 4. 3. **Caso adversarial:** venda cancelada em outro mês com
nota cancelada dava pendência falsa em janeiro; virou o critério 5. 4. **Checagem que teria falhado:** o PRE-ADR dava
`/api/accounting` como aberta a funcionário e a emissão como "por unidade"; `tenantMemberGate.ts` e
`selectDfeEmissor.ts` desmentiram (fatos 12 e 22). 5. **Verdade e risco nas duas primeiras linhas:** sim.
