# BE-INCR-CONCILIACAO-QUATRO-VIAS — BRIEF: retrato mensal das quatro vias, ponte, pendências, check do fechamento e tela

> **Verdade:** hoje ninguém confere, no mesmo mês, o que as vendas lançaram a receber, a receita do razão, as notas e a
> base do imposto. Há três cruzamentos soltos (`TieOutDiagnosticService.ts:143`, `ReceitaFiscalService.ts:227`,
> `NfeSaleReconciliationService.ts:93`; verificado). **Risco:** a ponte pode explicar demais e esconder erro, ou explicar
> de menos e virar ruído. Três leituras da via 4 são inferidas e viram teste antes de ligar o check (item QV-13).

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
                a justificativa escrita, o item do fechamento e a tela.
                Fica de fora: somar unidades, conferir maquininha e extrato, corrigir lançamento ou nota.
COMO FICA:      antes:  Períodos → Fechar definitivo.
                depois: Períodos → Conferir quatro vias → quatro totais, o que explica a diferença e o que falta
                        resolver → resolver ou justificar → o item "Quatro vias" do fechamento fica verde ou amarelo.
RISCO:          a conferência só lê. Não lança, não cancela nota, não muda imposto.
DECISÃO SUA:    nenhuma agora. Um ponto novo (F-QV-1) vai à coordenadora com recomendação.
```

## 0. Contexto fixo

| Campo | Valor |
|---|---|
| Item a planejar | Nó `CONCILIACAO-QUATRO-VIAS`, etapas Q-0 a Q-3 do PRE-ADR §6.1 |
| Autorização | Dono, chat, 22/12/2026: *"Plano agora, código depois (Recomendado)"* e *"Passar o Odoo na régua inteira"* (`D-2026-12-22-LIDER-DE-MERCADO`). Forks: F-PC-5 (a) *"Só se emite pelo Luminaris (Recomendado)"* e F-PC-6 (a), item 5 de *"Aceitar as 7 (Recomendado)"*: *"Cada conferência do mês fica gravada com data, para servir de prova"*. Cobre documento. **Não cobre código** |
| Cobre o item? | Sim. A divergência de nome (régua × nó) já foi registrada e adotada no PRE-ADR (`:13-14`) |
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

```
leituras (centro)                         porta de país (BR na borda)
 fatos do razão no mês  ─┐                 base da apuração do mês ─┐
 documentos do mês      ─┼─► computeFourWay(entrada) ◄──────────────┤
 subrazão de receita    ─┘        │                emissão esperada ┘
                                  ▼
                 quatro totais · ponte · pendências  ──►  FourWayReconciliationRun + FourWayDivergence
```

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

`emissionExpected(scope, kind)` → `{ expected: boolean, reason }`. Regra base (F-QV-1, §6): instância com adaptador
real (`sefaz`) em `producao` para o tipo **e** a unidade já tem pelo menos um documento de produção daquele tipo, em
qualquer status e mês. `manual`, `null`, desligado ou homologação: não espera (PRE-ADR `:314-317`).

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

### PR-2 — Via 4, emissão esperada e amarre por data

- **QV-9.** Porta `ACC/ports/FourWayCountryPort.ts` e `BrFourWayCountry.ts` (§2.4): `taxBase` e `emissionExpected`.
  Leituras novas, só de leitura: `ISimplesApuracaoRepository` (a confirmada da unidade e do mês),
  `ITaxAssessmentRepository` (a linha de PIS `CONFIRMED` do período) e `IFiscalDocumentRepository.existsProductionByKind`.
- **QV-10.** `computeFourWay` ganha o par 2×4: `REGIME_CAIXA`, `COTA_PARCEIRO`, `BASE_DIFERENTE`, `SEM_APURACAO`,
  `BASE_OUTRA_UNIDADE`. Um caso por código.
- **QV-11.** `TieOutDiagnosticService.tieOut(scope, { asOf? })`: com `asOf`, o check `pos_receivable` usa o razão até a
  data; os outros três continuam na posição de hoje e respondem `asOfSupported: false`. Estorno de lançamento de origem
  de venda passa a contar como origem de venda. Fecha `L-20261222-140514-317d`; fecha `L-20261222-150454-a1d2` só para a
  conta do balcão. Sem `asOf` e sem estorno, o resultado de hoje não muda (teste de regressão).
- **QV-12.** O retrato grava o resíduo do balcão no fim do mês (`posResidualCents`), lido do QV-11. Resíduo ≠ 0 não é
  pendência: aparece na tela como aviso com link para o amarre.
- **QV-13.** Três testes de integração que **decidem** as leituras inferidas, com dado real do Prisma: (a) Simples por
  competência com devolução: Σ atividades = via 2; (b) PIS/Cofins com devolução: as duas linhas somadas = via 2;
  (c) contrato de parceria em vigor: base = via 2 − cota. Teste vermelho corrige a tabela do §2.4 no mesmo PR e, se a
  regra mudar de sentido, para e sobe à coordenadora.

### PR-3 — Rodar, justificar, rotas, trilha, check do fechamento

- **QV-14.** `FourWayReconciliationRepository` (+ interface): `createRun` (rodada e pendências na mesma transação,
  número = maior + 1 dentro dela), `findLatest`, `findRunById`, `listRuns`, `justifyDivergence` (CAS: só grava com
  `justifiedAt` nulo).
- **QV-15.** `FourWayReconciliationService.run(scope, competencia)`: policy de escrita, `preview` completo, grava,
  copia a justificativa da rodada anterior quando chave, motivo e valor são iguais (`carriedFromId`), audita
  `four_way.ran`. `P2002` no número: uma nova tentativa; persistindo, 409 `FOUR_WAY_RUN_CONFLICT`.
- **QV-16.** `latest(scope, competencia)`: última rodada, `outcome` derivado (§2.5) e `stale` (§5.3).
- **QV-17.** `justify(scope, divergenceId, text)`: na mesma transação confere que a pendência é da **última** rodada do
  mês e que está aberta, e grava. Rodada superada: 409 `FOUR_WAY_RUN_SUPERSEDED`. Já justificada: 409
  `FOUR_WAY_ALREADY_JUSTIFIED`. Audita `four_way.divergence_justified`.
- **QV-18.** Rotas (§5.4): Route → Controller novo `fourWayReconciliationController.ts` → Service. Todas aceitam
  `ownerUserId` e resolvem o escopo por `resolveGovernance` (`read` nos `GET`, `write` nos `POST`). Nenhuma é pública:
  não entram em `publicApiRoutes` (`server/src/middleware/auth.ts:43`). Não abrem a funcionário: não tocam
  `tenantMemberGate.ts`.
- **QV-19.** Registros: `server/src/routes/accounting.ts`, `routes/docs/accounting.four-way.paths.ts` +
  `routes/docs.paths.ts`, `server/public/openapi.json` regenerado (guard `server/src/__tests__/openapi-paths.test.ts`),
  `auditCanonical.ts` com os dois eventos (só ids, competência, número, contagens; o texto da justificativa entra como o
  `reason` do período, `auditCanonical.ts:41-43`), snapshot de DTO dos schemas de rota.
- **QV-20.** `ACC/models/closingChecks.ts`: `FOUR_WAY_RECONCILED` deixa `PIECE_NOT_BUILT` e passa a ler `latest`
  (§5.5). O teste do item FA-5 do fechamento perde um id.
- **QV-21.** Teste de aceitação HTTP + banco: rodar, ler, justificar, rodar de novo; razão idêntico antes e depois.

### PR-4 — Tela

- **QV-22.** `my-app/lib/services/accounting.service.ts`: `getFourWay`, `runFourWay`, `listFourWayRuns`,
  `getFourWayRun`, `justifyFourWayDivergence`; todos levam `ownerUserId` no modo contador; tipos espelham os DTOs.
- **QV-23.** `FourWayReconciliationPanel` dentro da aba `periodos` (fato 24), com o conteúdo do §5.6.
- **QV-24.** `PeriodsPanel`: botão "Conferir quatro vias" em cada mês criado. `ClosingChecklistPanel`: o "Resolver" do
  item `FOUR_WAY_RECONCILED` abre o painel.
- **QV-25.** Quatro estados, 375 px, só teclado, e as chaves `fourWay.*` em
  `my-app/public/locales/pt/accounting.json` e `en/accounting.json` no mesmo commit (um texto por código do §2.3).

### Condicionais a F-QV-1 (b) — só entram se a coordenadora escolher a chave explícita

- **QV-S1.** (PR-0) tabela `FiscalEmissionExpectation` (dono, unidade, tipo, `expected`, quem, quando); classificação
  de reset `SETUP`. **QV-S2.** (PR-2) `emissionExpected` lê a linha e cai na regra base se não houver.
  **QV-S3.** (PR-3) `GET` e `PUT /api/accounting/four-way-reconciliation/emission-expectation`; grava o dono ou o
  contador; com contador ativo, **o dono grava e recebe 200** (não é `AccountingScopeSettings`); audita.
  **QV-S4.** (PR-4) três chaves no painel.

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

```prisma
model FourWayReconciliationRun {        // retrato: sem update, sem deletedAt
  id                String   @id @default(cuid())
  userId            String                         // + relação User, onDelete: Cascade, como as demais
  unitId            String
  competencia       String                         // AAAA-MM
  number            Int                            // 1, 2, 3… por (dono, unidade, mês)
  via1Cents         BigInt
  via2Cents         BigInt
  via3Cents         BigInt?                        // null = nenhum tipo conferido
  via4Cents         BigInt?
  via3Status        String                         // COMPARED | PARTIAL | NOT_APPLICABLE
  via4Status        String                         // CONFIRMED | NO_ASSESSMENT | NOT_APPLICABLE | OTHER_UNIT
  regime            String?
  bridge            Json                           // FourWayBridgeLine[] (explicadas)
  posResidualCents  BigInt
  openCount         Int                            // pendências abertas no nascimento
  inputsFingerprint String                         // §5.3
  registryVersion   Int
  ranById           String
  ranAt             DateTime @default(now())
  divergences       FourWayDivergence[]
  @@unique([userId, unitId, competencia, number])
  @@map("four_way_reconciliation_runs")
}

model FourWayDivergence {               // nasce com a rodada; só os 3 campos de justificativa mudam, uma vez
  id             String    @id @default(cuid())
  runId          String                            // FK, onDelete: Cascade
  userId         String
  unitId         String
  keyType        String                            // SALE | FISCAL_DOCUMENT | JOURNAL_ENTRY | PERIOD
  keyId          String
  reason         String                            // código de pendência do §2.3
  pair           String                            // 1x2 | 2x3 | 2x4
  amountCents    BigInt
  otherCents     BigInt?                           // o "R$ Y" de VALOR_DIFERENTE e BASE_DIFERENTE
  justification  String?
  justifiedById  String?
  justifiedAt    DateTime?
  carriedFromId  String?
  @@unique([runId, keyType, keyId, reason])
  @@index([userId, unitId, runId])
  @@map("four_way_divergences")
}
```

`PurgeDeletedRecords.ts` **não** é tocado: nenhuma das duas tem `deletedAt` (fato 26). Dado pessoal: nenhum; as chaves
são ids.

### 5.2 DTOs (`FourWayReconciliationDto.ts`)

```ts
const Competencia = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const Cents = z.string().regex(/^-?\d+$/);               // BigInt como string, convenção INCR-4
export const FourWayQuerySchema = z.object({
  unitId: z.string().min(1), competencia: Competencia, ownerUserId: z.string().min(1).optional(),
}).strict();
export const RunFourWaySchema = FourWayQuerySchema;       // corpo do POST
export const JustifyDivergenceSchema = z.object({
  unitId: z.string().min(1), ownerUserId: z.string().min(1).optional(),
  text: z.string().trim().min(10).max(1000),
}).strict();
export const FourWayBridgeLineSchema = z.object({
  code: FourWayBridgeCode, pair: z.enum(['1x2', '2x3', '2x4']), amountCents: Cents, count: z.number().int().min(0),
}).strict();
export const FourWayDivergenceViewSchema = z.object({
  id: z.string(), keyType: FourWayKeyType, keyId: z.string(), reason: FourWayDivergenceCode,
  pair: z.enum(['1x2', '2x3', '2x4']), amountCents: Cents, otherCents: Cents.nullable(),
  justification: z.string().nullable(), justifiedAt: z.string().nullable(), carried: z.boolean(),
}).strict();
export const FourWayRunViewSchema = z.object({
  id: z.string(), competencia: Competencia, number: z.number().int(), ranAt: z.string(), ranById: z.string(),
  vias: z.object({ v1: Cents, v2: Cents, v3: Cents.nullable(), v4: Cents.nullable() }).strict(),
  via3Status: z.enum(['COMPARED', 'PARTIAL', 'NOT_APPLICABLE']),
  via4Status: z.enum(['CONFIRMED', 'NO_ASSESSMENT', 'NOT_APPLICABLE', 'OTHER_UNIT']),
  regime: z.string().nullable(), bridge: z.array(FourWayBridgeLineSchema), posResidualCents: Cents,
  outcome: z.enum(['PASS', 'WARN', 'FAIL']), openCount: z.number().int(), justifiedCount: z.number().int(),
  divergences: z.array(FourWayDivergenceViewSchema),       // página de 50; `?page=`
  divergencesTotal: z.number().int(),
}).strict();
export const FourWayLatestViewSchema = z.object({
  run: FourWayRunViewSchema.nullable(),                    // null = mês nunca conferido
  stale: z.boolean(), staleReason: z.enum(['LEDGER', 'DOCUMENTS', 'ASSESSMENT', 'REGISTRY']).nullable(),
  canRun: z.boolean(), canJustify: z.boolean(),
}).strict();
```

### 5.3 "Atual" e "desatualizada"

`inputsFingerprint` = sha256 de: contagem e somas de débito e crédito do razão no mês (`periodFingerprint`, leitura que
o FA-3 do fechamento cria); contagem e Σ `vServCents` dos documentos de produção do mês por status; id da apuração
confirmada (ou vazio); `registryVersion`. `latest` recalcula e compara. Diferente = `stale: true`, com o primeiro motivo
que mudou. Cobre o caso em que só a nota muda (cancelamento em outro mês não mexe no razão do mês da venda).

### 5.4 Rotas (todas sob `/api/accounting`, autenticadas, família "só dono")

| Rota | Acesso de governança | Policy | Resposta |
|---|---|---|---|
| `GET /four-way-reconciliation?unitId&competencia[&ownerUserId][&page]` | `read` | `canReadTaxAssessment` | `FourWayLatestView` |
| `GET /four-way-reconciliation/runs?unitId&competencia[&ownerUserId]` | `read` | idem | lista (número, data, quem, totais, contagens) |
| `GET /four-way-reconciliation/runs/:id?unitId[&ownerUserId][&page]` | `read` | idem | `FourWayRunView` (o retrato como nasceu, mais as justificativas) |
| `POST /four-way-reconciliation/run` | `write` | `canClosePeriod` | 201, `FourWayLatestView` |
| `POST /four-way-reconciliation/divergences/:id/justify` | `write` | `canClosePeriod` | 200, a pendência |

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
- **Configuração:** este BRIEF não grava nada em `AccountingScopeSettings`.
- **Contador ativo, efeito declarado:** cinco handlers aceitam `ownerUserId`. Nenhum escreve no razão.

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

**Tela**

- [ ] Vazio: "Este mês ainda não foi conferido" e o botão de conferir — *Verificação:* `vitest`
- [ ] Carregando: indicador com `aria-busy`; erro: mensagem e "Tentar de novo", que refaz a chamada — *Verificação:* `vitest`
- [ ] Sem permissão (403): mensagem própria, sem botão de ação — *Verificação:* `vitest`
- [ ] Via não conferida mostra "Não conferida", nunca "R$ 0,00" — *Verificação:* `vitest`
- [ ] No modo contador, as cinco chamadas levam `ownerUserId` — *Verificação:* `vitest`
- [ ] A 375 px não há rolagem horizontal; tudo se alcança com Tab, Shift+Tab, Enter e Esc, com foco visível —
      *Verificação:* `vitest` (largura) + `runbook-tela`
- [ ] Toda chave `fourWay.*` existe em pt e en; cada código do §2.3 tem texto nas duas — *Verificação:* teste de paridade i18n

- [ ] **Não funcional:** `POST …/run` de um mês com 5.000 vendas, num tenant com 50 mil lançamentos, tem p95 ≤ 5 s no
      servidor; `GET /four-way-reconciliation` tem p95 ≤ 500 ms (destino §14, linhas 16-17, medido como nas linhas
      29-30). O número de consultas de `preview` é o mesmo com 10 e com 200 vendas — *Verificação:* integração
      (contagem de consultas) + medição no build de produção antes de ligar o QV-20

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

### Fork novo — `PENDENTE` (para a coordenadora; não é fala do dono)

| Fork | Pergunta | Opções e custo real | Recomendação | Fonte |
|---|---|---|---|---|
| **F-QV-1** | O F-PC-5 (a) diz "se a loja liga a emissão daquele tipo". A seleção do emissor é da instância (fato 12) e não há chave por unidade (fato 13). O que conta como "a loja liga"? | **(a)** evidência: instância com adaptador real em produção e a unidade já tem documento de produção do tipo. Custo: zero tabela; loja que emitiu uma vez e parou vê toda venda como pendência e só tem a justificativa. **(b)** chave explícita por unidade e tipo, com o padrão de (a) quando não houver escolha. Custo: 1 tabela, 2 rotas, 3 chaves na tela (QV-S1 a S4, cerca de 200 linhas). **(c)** perfil fiscal com dados de emissão completos. Custo: zero tabela; os campos são da NFS-e, então NFC-e e NF-e ficam sem critério | **(b)**. É o que o Odoo faz: formato eletrônico ligado por diário, com padrão por formato e edição pelo usuário. O BRIEF já roda com (a) como regra base; (b) soma os itens QV-S | Odoo `20.0` em `b90af5a`: `addons/account_edi/models/account_journal.py:13-18, 75-77`; `account_edi_format.py:79-96`; `account_move.py:240`. ERPNext não consultado: o Odoo respondeu |

Consulta pela skill `consulta-odoo`, feita pela própria sessão. Só a parte de produto (como se liga). Se toda venda
exige nota é lei, e não foi perguntado. **Não olhei:** telas, módulos de localização (`l10n_*`), Enterprise.
**No Luminaris:** "diário" traduz para (unidade, tipo de nota); a chave não liga nem desliga a emissão, só diz à
conferência o que esperar.

### Escolhas tomadas (rotina; leitura da sessão)

1. **Via 1 pelo lançamento de abertura**, não pela conta (§2.1). Muda a letra do PRE-ADR §2.1; mantém o sentido.
2. **Sai `PARCELADA` e `RETENCAO_NA_FONTE`; entram `TITULO_SEM_RECEITA`, `SEM_EMISSAO_PELO_LUMINARIS`,
   `PACOTE_NOTA_EM_DOBRO`, `BASE_OUTRA_UNIDADE`; `COTA_PARCEIRO` entra já, só no par 2×4** (fato 21).
3. **`IBS_CBS_POR_FORA` é reconhecido pela origem `ibs_cbs_assessment`**, não pelos campos da nota (fato 20).
4. **`CANCELADA_NOS_DOIS_LADOS` vale entre meses**, com valor e sinal.
5. **Via 4 por regime:** Simples lê o DAS; Presumido e Real leem o PIS; MEI não se aplica.
6. **`outcome` derivado**; a única escrita depois do nascimento é a justificativa, uma vez.
7. **Sem método novo de policy.** Reuso de `canReadTaxAssessment` e `canClosePeriod`.
8. **Reset:** as duas tabelas são `BLOCKING`.
9. **O check não dispara rodada**; sem rodada ou desatualizada é `FAIL`.
10. **Justificar só na última rodada.**
11. **Painel na aba `periodos`**, para o contador alcançar.
12. **Tolerância zero, chave = venda, nota pelo `dCompet`:** herdadas do PRE-ADR (escolhas 1, 2 e 9).

## 7. Pendente de validação externa

1. **Fim do regime de caixa do Simples.** O comentário do código diz "vigente até 31/12/2026"
   (`schema.prisma:3571-3573`). Não reli a norma nesta sessão. `REGIME_CAIXA` entra porque há apuração gravada nesse
   regime; se a regra acabou, o código só serve a meses de 2026. Não muda o desenho.
2. **Fato gerador da nota do pacote** e **devolução de serviço × ISS:** já estão com o contador (PRE-ADR §7, itens 2 e
   3). A conciliação trata os dois valores de `pacoteFatoGerador`; a ponte `DEVOLUCAO` de serviço segue a resposta.

## 8. Insumos ausentes e achados fora de escopo

- **Insumo ausente:** mês real de homologação para medir ruído (PRE-ADR §9: mais de 5 % das vendas em pendência manda
  rever os códigos antes de ligar o QV-20).
- **Resolvidos do PRE-ADR §8:** o campo do regime de caixa (fato 16); a base com pacote (subrazão, gravado no
  `sale.finalized`; inferido, decide o QV-13); nota no uso em `VENDA` (fato 15).
- **Lacunas registradas nesta sessão:** `L-20261222-193744-29f1` (NF-e × venda ancora em lançamento estornado),
  `L-20261222-193744-25ab` (tie-out da receita ignora o vínculo de contas; a via 2 herda até corrigir),
  `L-20261222-193745-a31c` (nota em dobro no uso de pacote em `VENDA`), `L-20261222-193745-eb1d` (write-set do
  fechamento sem a classificação do reset).
- **Lacunas já na caixa que este BRIEF toca:** fecha `317d`; fecha parte da `a1d2`; **não** fecha a `4ece`; a `3f70`
  aparece como `COTA_PARCEIRO`.

## 9. Testes-guarda (falham antes da mudança)

- Critério 7: hoje não há leitura que distinga lançamento estornado; o teste nasce vermelho.
- Critério 27, segunda parte: reproduz a `317d` (vermelho hoje).
- Critério 26: o teste de chaves do registro.
- Critério 25: contagem do razão antes e depois.

## 10. Fases e PRs

| PR | Itens | Testa junto | Arquivos (est.) | Linhas (est.) | Handoff |
|---|---|---|---|---|---|
| PR-0 | QV-1 a 4 | contrato compila; guardas de reset e de snapshot verdes | 7 | 350 | ao abrir o PR |
| PR-1 | QV-5 a 8 | exemplo do §2.6 e identidade da soma | 9 | 780 | depois do QV-7 |
| PR-2 | QV-9 a 13 | via 4, emissão esperada, amarre por data | 13 | 750 | depois do QV-11 |
| PR-3 | QV-14 a 21 | rodar, justificar, rotas, check | 15 | 790 | depois do QV-18 |
| PR-4 | QV-22 a 25 | tela | 9 | 600 | ao abrir o PR |

Sem `integration/`: cada PR sozinho deixa a `main` inteira (PR-0 a PR-2 são código sem chamador de produção, com
teste). Se F-QV-1 for (b), os itens QV-S entram nos PRs indicados; o PR-3 passa de 15 arquivos e vira dois (rotas da
chave num PR próprio). Cada PR é implementado em contexto novo.

### O que a revisão da noite deve conseguir provar

- **PR-0:** `npx tsc --noEmit`; `npx jest src/features/accounting/models/__tests__/accountingResetClassification.test.ts --selectProjects unit`.
  Invariante: nenhuma tabela existente muda (a migração só tem `CREATE TABLE` e índices).
- **PR-1:** `npx jest src/features/accounting/models/__tests__/fourWayReconciliation.test.ts --selectProjects unit`
  dá 154000 / 54000 / 51000 e a pendência de 8000. Invariantes: `computeFourWay` não importa repositório; nenhuma
  leitura por `findBySource` decide "venda existe"; a soma fecha.
- **PR-2:** os três testes do QV-13 verdes; `TieOutDiagnosticService.test.ts` com a regressão. Invariante: o centro não
  importa `paises/br` nem `adapters/dfe` (`npm run check:arch`).
- **PR-3:** `npx jest src/__tests__/fourWayReconciliation.acceptance.test.ts`. Invariantes: nenhuma escrita em
  `JournalEntry`, `Posting` ou `FiscalDocument`; checagem "última rodada" e escrita na mesma transação; 403 e nunca 401;
  os cinco handlers passam por `resolveGovernance`.
- **PR-4:** `npx vitest run features/accounting/components/__tests__/FourWayReconciliationPanel.test.tsx`; build de
  produção. Invariante: paridade pt/en.

### Fichas

**PR-0** · Branch: `dev/four-way-contrato` · Destino: `main` · Sobreposição: `schema.prisma` e
`accountingResetClassification.ts` com o PR-1 do fechamento (linhas diferentes; quem entrar depois refaz a migração) ·
Dependências: nenhuma · Tamanho: 7 arquivos, ~350 linhas · Aprovação: `revisor-independente` (tabela nova em
contabilidade) · Depois de pronto: PR-1 · Se der errado: `git revert`; tabelas órfãs.

**PR-1** · Branch: `dev/four-way-leitura` · Destino: `main` · Sobreposição: `IJournalEntryRepository.ts` e
`JournalEntryRepository.ts` com o PR-1 do fechamento (método novo de cada lado) · Dependências: PR-0 · Tamanho: 9
arquivos, ~780 linhas · Aprovação: `revisor-independente` (dinheiro) · Depois de pronto: PR-2 · Se der errado: `git
revert`; sem dado.

**PR-2** · Branch: `dev/four-way-base` · Destino: `main` · Sobreposição: `TieOutDiagnosticService.ts` (ninguém mais
edita nesta rodada; conferir antes de abrir) · Dependências: PR-1 · Tamanho: 13 arquivos, ~750 linhas · Aprovação:
`revisor-independente` (lei: base de imposto) · Depois de pronto: PR-3 · Se der errado: `git revert`; o amarre volta à
posição de hoje e a `317d` reabre.

**PR-3** · Branch: `dev/four-way-rodada` · Destino: `main` · Sobreposição: `closingChecks.ts`, `factory.ts`,
`routes/accounting.ts`, `auditCanonical.ts`, `openapi.json` (gerado: recria, não junta à mão) · Dependências: PR-2 e
o PR-1 do `BE-INCR-FECHAMENTO-ASSISTIDO` (registro de checks e `periodFingerprint`) · Tamanho: 15 arquivos, ~790 linhas ·
Aprovação: `revisor-independente` (acesso e dinheiro) · Depois de pronto: PR-4; medir o não funcional · Se der errado:
`git revert`; o check volta a `PIECE_NOT_BUILT`.

**PR-4** · Branch: `dev/four-way-tela` · Destino: `main` · Sobreposição: `PeriodsPanel.tsx`,
`ClosingChecklistPanel.tsx`, `accounting.service.ts` e os dois `accounting.json` com o PR-4 do fechamento ·
Dependências: PR-3 e o PR-4 do fechamento · Tamanho: 9 arquivos, ~600 linhas · Aprovação: verde do CI; revisor se a
classe de risco pedir · Depois de pronto: nó concluído · Se der errado: `git revert`; as rotas ficam sem tela.

## 11. Dependências de merge

- `docs/adr/PRE-ADR-PROVA-CONTINGENCIA.md` (branch `dev/pre-adr-prova`) · antes deste BRIEF · o BRIEF cita um desenho
  que não está na `main`.
- `BE-INCR-FECHAMENTO-ASSISTIDO` PR-1 · antes do PR-3 · sem `closingChecks.ts` e `periodFingerprint` o QV-16 e o
  QV-20 não têm onde ligar.
- `BE-INCR-FECHAMENTO-ASSISTIDO` PR-4 · antes do PR-4 · o botão no `ClosingChecklistPanel` não existe.
- PR de cada fato novo (pagamento por linha, estorno de pagamento, gorjeta, contrato recorrente, tesouraria,
  adquirente) · junto com a linha dele no `FOUR_WAY_SOURCE_ROLE` · origem sem linha que toque receita vira pendência
  falsa.

## 12. O que cada vizinho precisa mudar (não editei nenhum)

| Vizinho | Mudança |
|---|---|
| `dev/brief-fechamento` | (1) pôr `accountingResetClassification.ts` no write-set do PR-1 (fato 25; lacuna `eb1d`); (2) a linha de `FOUR_WAY_RECONCILED` (`:228`) diz "sem nó": agora há nó e este BRIEF; (3) manter a assinatura de `periodFingerprint` (FA-3), que o §5.3 reusa; (4) o "Resolver" precisa abrir um painel dentro da aba `periodos` |
| `dev/brief-pagamento-misto` | `sale.payment` entra no registro como `OUTSIDE` |
| `dev/brief-estorno-pagamento` | `sale.refund` e `payment.dispute.*` entram como `OUTSIDE` |
| `dev/brief-conc-adquirente`, `dev/brief-tesouraria` | as origens novas (repasse, taxa, `treasury.transfer`) entram como `OUTSIDE` |
| `dev/brief-venda-mista` | nada no registro (a venda mista usa `sale.finalized`). A conferência que ele cria por `findBySource` (`:290`) deve exigir `reversedById` nulo |
| `dev/pre-adr-receita` | `contract.cycle.billed` entra como `OPENS_SALE`. `sale.tip` (D banco / C `2.1.1.03`) não toca a receber nem receita: entra como `OUTSIDE`, e o código `GORJETA` do PRE-ADR da prova deixa de ser preciso, salvo se a gorjeta for à nota |
| `dev/brief-venda-parcelada` (#1743) | a origem do título parcelado entra como `OUTSIDE`; `PARCELADA` não existe mais |
| `PRE-ADR-PROVA-CONTINGENCIA` | §2.5 diz que o `tenantMemberGate` "já lista" `/api/accounting`: lista como "só dono" (fato 22) |

## 13. Write-set

**PR-0:** `server/prisma/schema.prisma`, `server/prisma/migrations/**`,
`ACC/models/fourWayReconciliation.ts`, `ACC/models/accountingResetClassification.ts`,
`ACC/dtos/FourWayReconciliationDto.ts`, `ACC/dtos/__tests__/__dto-shapes__.json`,
`ACC/models/__tests__/fourWayReconciliation.registry.test.ts`.

**PR-1:** `ACC/models/fourWayReconciliation.ts` (+ `__tests__/fourWayReconciliation.test.ts`),
`ACC/repositories/IJournalEntryRepository.ts`, `ACC/repositories/JournalEntryRepository.ts` (+ teste de integração),
`ACC/services/FourWayReconciliationService.ts` (+ `__tests__/FourWayReconciliationService.integration.test.ts`),
`server/src/lib/factory.ts`.

**PR-2:** `ACC/ports/FourWayCountryPort.ts`, `ACC/paises/br/services/BrFourWayCountry.ts` (+ teste),
`ACC/repositories/ISimplesApuracaoRepository.ts` e a implementação, `ACC/repositories/ITaxAssessmentRepository.ts` e a
implementação, `ACC/repositories/IFiscalDocumentRepository.ts`, `ACC/repositories/FiscalDocumentRepository.ts`,
`ACC/models/fourWayReconciliation.ts`, `ACC/services/FourWayReconciliationService.ts`,
`ACC/services/TieOutDiagnosticService.ts` (+ `__tests__/TieOutDiagnosticService.test.ts`), `server/src/lib/factory.ts`.
Os nomes dos dois repositórios de apuração são conferidos no primeiro commit; se a leitura já existir, o arquivo sai.

**PR-3:** `ACC/repositories/IFourWayReconciliationRepository.ts`, `ACC/repositories/FourWayReconciliationRepository.ts`,
`ACC/services/FourWayReconciliationService.ts`, `server/src/controllers/fourWayReconciliationController.ts`,
`server/src/routes/accounting.ts`, `server/src/routes/docs/accounting.four-way.paths.ts`,
`server/src/routes/docs.paths.ts`, `server/public/openapi.json`, `server/src/__tests__/openapi-paths.test.ts`,
`ACC/domain/audit/auditCanonical.ts`, `ACC/models/closingChecks.ts` (+ o teste do FA-5),
`ACC/dtos/__tests__/__dto-shapes__.json`, `server/src/lib/factory.ts`,
`server/src/__tests__/fourWayReconciliation.acceptance.test.ts`.

**PR-4:** `my-app/lib/services/accounting.service.ts`,
`my-app/features/accounting/components/FourWayReconciliationPanel.tsx` (+ teste),
`my-app/features/accounting/components/PeriodsPanel.tsx` (+ teste),
`my-app/features/accounting/components/ClosingChecklistPanel.tsx`, `my-app/public/locales/pt/accounting.json`,
`my-app/public/locales/en/accounting.json`.

**Registros (pontos de estrangulamento):** `server/prisma/schema.prisma`, `server/prisma/migrations/**`,
`server/src/lib/factory.ts`, `server/src/routes/accounting.ts`, `server/src/routes/docs.paths.ts`,
`server/public/openapi.json`, `ACC/domain/audit/auditCanonical.ts`, `ACC/dtos/__tests__/__dto-shapes__.json`,
`ACC/models/accountingResetClassification.ts`, `ACC/models/closingChecks.ts`.

**Não tocados, de propósito:** `server/src/jobs/PurgeDeletedRecords.ts` (sem `deletedAt`),
`server/src/middleware/tenantMemberGate.ts` e `auth.ts` (não abre nem publica rota),
`ACC/policies/*` (sem método novo), `ACC/services/ReceitaFiscalService.ts` (reuso sem mudança).

## 14. Frase de `executa`

> executa o BE-INCR-CONCILIACAO-QUATRO-VIAS, PR-0 a PR-4, com o F-QV-1 na opção ( ), depois do PRE-ADR-PROVA-CONTINGENCIA
> na main e do PR-1 do BE-INCR-FECHAMENTO-ASSISTIDO mergeado antes do PR-3.

## 15. As cinco perguntas (OPS-001)

1. **Responde ao objetivo?** Sim: o retrato, a ponte, a pendência, o check e a tela, com o corte em cinco PRs.
2. **Grau em cada afirmação?** Sim, no §1 e no §2.4. Inferidos: fatos 15, 17, 18 e 21, e três linhas da via 4.
3. **Caso adversarial tentado:** venda cancelada em outro mês e nota cancelada sem estorno. O primeiro desenho dava
   pendência falsa em janeiro; virou o critério 5.
4. **Checagem que teria falhado:** o PRE-ADR dava `/api/accounting` como aberta a funcionário e a emissão como "por
   unidade". A leitura do `tenantMemberGate.ts` e do `selectDfeEmissor.ts` desmentiu as duas (fatos 12 e 22).
5. **Verdade e risco nas duas primeiras linhas:** sim.
