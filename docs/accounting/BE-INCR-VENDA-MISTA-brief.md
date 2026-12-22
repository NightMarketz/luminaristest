# BE-INCR-VENDA-MISTA — produto e serviço na mesma venda (BRIEF, servidor e tela)

> **Verdade:** a recusa mora num ponto só, e 38 dos 49 leitores e escritores de item e de total já tratam a venda com
> duas naturezas (receita, custo, subrazão do Simples, comissão, estoque, agenda e as duas notas). Sobram 9 que mudam e
> 2 que recusam. O BRIEF fecha esses 11 em 3 PRs, e a recusa só cai no PR-2, depois que o PR-1 prova os leitores.
> **Risco:** falta o `executa`. Três pontos ficam recusados de propósito: saldo de pacote pagando venda com produto, pacote
> junto de outro item, e conta com a tabela de itens só de serviço. Nenhum teste foi rodado: são leituras de código e
> contas no papel. O trecho de retenção da DPS não foi lido (§10).

Sessão de planejamento. Não traz código e não é `executa`.
Graus: **V** = li o arquivo nesta sessão (`2371dd9cf`) · **I** = inferido · **A** = assumido.

## Resumo para o dono

- **O que entrega:** corte e xampu na mesma venda. Uma venda, um pagamento e um comprovante. A nota de serviço sai só
  com o corte e a nota de produto só com o xampu, e as duas somadas fecham com o total da venda.
- **O que não muda:** os lançamentos, as contas, o cálculo do Simples, a comissão e o estoque. Eles já separam serviço
  de produto por item. O pacote continua em venda própria.
- **O que fica recusado, com aviso na tela:** pagar com saldo de pacote qualquer venda que tenha produto, inclusive a só de
  produto, que hoje aceita (F-VM-1, dono: "Só serviço"); pacote junto de
  outro item; venda mista em conta que nasceu só com serviços (lacuna `L-20261222-184945-8e3a`).
- **O que vai ao contador, sem travar:** o desconto no total dividido entre as duas notas (P-VM-1); o recebimento
  parcial no regime de caixa (P-VM-2); os meios de pagamento na nota de produto quando houver mais de um (P-VM-3).
- **Contradição entre os ADRs:** acertada neste PR, por emenda ao `ADR-RC-SUBLEDGER-AP-AR-reuse-sanction` (§1.4).
- **Tamanho:** 3 PRs de código (leitores e prova; liberação; tela).

## 0. Cabeçalho

| Campo | Conteúdo |
|---|---|
| Item a planejar | Nó [`VENDA-MISTA`](../plano/nos/VENDA-MISTA.md) (novo). Lacuna `L-20261222-182412-9948` |
| Autorização | Dono, chat, 22/12/2026, 13º questionário, sobre a lacuna `9948`. Pergunta: "Planejo liberar?". Resposta: **"Sim, nesta rodada (Recomendado)"** — "uma venda, um pagamento e um comprovante, com nota de serviço e nota de produto saindo separadas. O pacote continua em venda própria." **Cobre exatamente o item?** Sim: nó e BRIEF. Não cobre código. No mesmo dia o dono pediu que a contradição entre os ADRs fosse acertada aqui (pedido repassado pela sessão que coordena) |
| Insumos lidos | [`ADR-INCR-REVENUE-SPLIT-by-nature.md`](../adr/ADR-INCR-REVENUE-SPLIT-by-nature.md) (:54, :75); [`ADR-INCR-DFE-EMISSAO-PARCEIRO.md`](../adr/ADR-INCR-DFE-EMISSAO-PARCEIRO.md) (:174, :279-280); [`BE-INCR-NFCE-brief.md`](BE-INCR-NFCE-brief.md) (:235-236); [`ADR-RC-SUBLEDGER-AP-AR-reuse-sanction.md`](../adr/ADR-RC-SUBLEDGER-AP-AR-reuse-sanction.md) (:51-54); [`BE-INCR-VENDA-BALCAO-brief.md`](BE-INCR-VENDA-BALCAO-brief.md) e [`BE-INCR-PAGAMENTO-MISTO-brief.md`](BE-INCR-PAGAMENTO-MISTO-brief.md) (base desta branch); os BRIEFs da comissão, do repasse, do estorno, do cadastro de produto e do E1 de produto, por busca de termos nas branches deles; dossiê [`venda-mista`](../../pesquisas-legais/venda-mista/relatorio.md) (novo); Odoo 20.0 `b90af5a` (§8.2); o código do §1 |
| Nós vizinhos | Consome: `X10a` (NFC-e) e a emissão da NFS-e, a subrazão do Simples (`X14`), [[EFICIENCIA-FISCAL]] (desconto por item, kit). É consumido por: [[VENDA-BALCAO]] (tela e comprovante), [[PAGAMENTO-MISTO]] (meios na nota), `COMISSAO-FUNCIONARIO`, `REPASSE-PARCEIRO`, `E1-DEVOLUCAO` (#1737) e a devolução por item (BRIEF próprio) |

## 1. O que foi medido (22/12/2026, `2371dd9cf`)

Caminhos a partir de `server/src/`, salvo quando o caminho vem inteiro. `DT/` = `features/dynamicTables/`.
`ACC/` = `features/accounting/`. `FIN/` = `my-app/features/dashboard/category-views/finance/`.
Classe: **já trata** · **muda** (item do checklist) · **recusa** (fica recusado, com erro nomeado).

### 1.1 Quem escreve a venda e o item

| # | Leitor ou escritor | Onde | Classe | Grau |
|---|---|---|---|---|
| E1 | Recusa de misturar na **inclusão** do item. Lê os itens da venda e recusa com mais de um tipo. Pula a regra com `isSystem` | `DT/rules/plugins/sales/saleItems.ts:141-170`; chamada em `DT/rules/plugins/SalesPlugin.ts:246` | **muda** (VM-2.1) | V |
| E2 | **Edição** do item: confere o "exatamente um" e o agendamento, mas **não** a composição. Hoje dá para trocar `productId` por `packageId` num item de venda de serviço | `SalesPlugin.ts:78-97` | **muda** (VM-2.2) | V |
| E3 | **Finalização**: confere itens, desconto, cliente, pacote sem cliente, agenda e estoque. Não confere a composição | `SalesPlugin.ts:152-199` (antes da transação) e `:360-367` (dentro dela) | **muda** (VM-1.2) | V |
| E4 | "Exatamente um entre produto, serviço e pacote" e tipo coerente com o id | `saleItems.ts:108-135` | já trata (por item) | V |
| E5 | Subtotal e total: soma das linhas em centavos, menos o desconto | `SalesPlugin.ts:163, 344-347` | já trata | V |
| E6 | Desconto por item: Σ dos itens = desconto da venda, faixa e preço de catálogo | `DT/rules/plugins/sales/discountGuard.ts:28-82` | já trata (por item) | I (li só a :32; o resto é o B5 do BRIEF do balcão) |
| E7 | Reserva e baixa de estoque: só linhas de produto | `SalesPlugin.ts:186-199, 285-302`; `DT/rules/plugins/sales/stockSync.ts:143-144, 221-222` | já trata | V |
| E8 | Agendamento: só linhas de serviço | `SalesPlugin.ts:253-276, 318-321`; `DT/rules/plugins/sales/appointmentSync.ts:64-65, 103-104` | já trata | V |
| E9 | Comissão: uma por item com responsável e valor | `DT/rules/plugins/sales/commissions.ts:20-50` | já trata | V |
| E10 | Métricas do cliente: pelo total da venda | `DT/rules/plugins/sales/customerMetrics.ts` | já trata | I |
| E11 | **Pagamento com saldo de pacote**: debita o **total** da venda do saldo, sem olhar os itens | `features/sales/services/RegisterPaymentService.ts:69-108, 144-154` | **recusa** (VM-1.1) | V |
| E12 | Guarda fiscal da venda: natureza por item; já prevê kit com naturezas diferentes | `features/sales/services/SaleFiscalGuardService.ts:45-46, 262-290, 323-331`; `features/sales/models/fiscalGuard.ts:62-76, 111, 176-187` | já trata | V |
| E13 | Variante da tabela de itens: escolhida na instalação. Conta só com serviços recebe a tabela sem `productId`, `type` e `quantity` | `DT/services/DynamicTableService.ts:420-435`; `DT/domain/presets/modules/finance/SalesItemsServicesOnly.ts` | **recusa** (não alcança; lacuna `8e3a`) | V |
| E14 | Cancelar e devolver: sempre a venda inteira | `features/sales/services/SalesCancellationService.ts:41-110` | já trata | I (B15 do balcão) |
| E15 | Aceite da validade do pacote: exige venda só de um pacote | `features/packages/services/PackageAcceptanceService.ts:196-199` | já trata | V |

### 1.2 Quem lê para o razão, o Simples e as notas

| # | Leitor | Onde | Classe | Grau |
|---|---|---|---|---|
| L1 | Classificador dos itens: devolve `kind` (`Mixed` quando há mais de um tipo), subtotais por natureza e linhas de produto. O peso da linha é quantidade × preço, e **quantidade ausente pesa 0** | `ACC/services/bridges/saleItems.ts:65-68, 84-125`; `lib/saleLine.ts` | já trata, **com a guarda do VM-1.2** | V |
| L2 | Lançamento da venda: só pula a venda de pacote; a mista segue | `ACC/services/bridges/SaleSalesAccountingBridge.ts:60-66, 92-112` | já trata | V |
| L3 | Divisão do crédito entre `3.1` e `3.3`, em centavos, resto no produto | `ACC/domain/mappers/revenueSplit.ts`; `SaleFinalizedMapper.ts:53` | já trata | V |
| L4 | Custo (`sale.cogs`): só linhas com `productId` | `SaleSalesAccountingBridge.ts:106-109`; `saleItems.ts:102-107` | já trata | V |
| L5 | Subrazão fiscal: rateio dentro de cada natureza; cota do parceiro só em linha de serviço; exclusão do monofásico por produto | `ACC/services/ReceitaFiscalService.ts:56-88, 118-165` | já trata | V |
| L6 | Venda de pacote (`sale.package.sold`): só `kind = Package` | `ACC/services/bridges/SalePackageSoldBridge.ts:56-57` | já trata | V |
| L7 | Liquidação: a abertura é `sale.finalized` para tudo que não é só pacote | `ACC/services/bridges/SaleSettlementBridge.ts:94-96` | já trata | V |
| L8 | Devolução: D `3.2` pelo total, sem separar natureza (igual à venda de um tipo); estorno da subrazão por linha | `ACC/services/bridges/SaleReversalBridge.ts:110, 135-173`; `SaleReturnedMapper.ts:23-24`; `ReceitaFiscalService.ts:188` | já trata | V (a :188 só o cabeçalho) |
| L9 | Guarda da devolução de venda paga: barra pacote | `ACC/services/bridges/SaleReturnGuard.ts:27-33` | já trata | V |
| L10 | Recebimento do regime de caixa: grava o total; a apuração o divide na proporção das linhas da venda | `ACC/services/ReceitaFiscalRecebimentoService.ts:37-56`; `ACC/services/SimplesApuracaoService.ts:206-225` | já trata (P-VM-2) | V |
| L11 | Reprocessamento: usa as mesmas funções de L1 e L5 | `jobs/accountingSyncReconcile.job.ts:2019, 2111, 2199-2245, 2521-2640` | já trata | V (as chamadas; não o corpo de cada passada) |
| L12 | Registro de caixa do Simples: lista **todos** os documentos da venda | `ACC/services/SimplesRegistroCaixaService.ts:76-79` | já trata | V |
| L13 | Desconto incondicional do período: lê o cabeçalho | `saleItems.ts:281-294` | já trata | V |
| N1 | NFS-e: só linhas de serviço; o valor vem do crédito `3.1` do lançamento | `ACC/services/FiscalDocumentEmissionService.ts:801-832, 930-990` | já trata | V |
| N2 | NFC-e e NF-e: só linhas de produto; Σ `vProd` = crédito `3.3`; `vPag` = `vProd` | `FiscalDocumentEmissionService.ts:1096-1097, 1158-1162`; `ACC/models/nfeMontagem.ts:323` | já trata | V |
| N3 | Um documento por (venda, tipo, código de serviço): NFS-e e NFC-e convivem | `server/prisma/schema.prisma:2450` | já trata | V |
| N4 | Venda cancelada com nota viva: pendência **por documento** | `FiscalDocumentEmissionService.ts:658-671` | já trata | V |
| N5 | NFC-e recusa `Package Balance` como meio, com nome | `ACC/models/nfeMontagem.ts:44-56` | recusa que já existe; sustenta o VM-1.1 | V |
| N6 | **Ninguém diz que falta a outra nota.** A lista mostra os documentos que existem; venda mista só com NFS-e parece completa | `FiscalDocumentEmissionService.ts:597-612`; `FIN/components/sales/SaleDetailPanel.tsx:149-156, 227` | **muda** (VM-1.3, VM-3.4) | V |
| N7 | Guarda fiscal antes de emitir: roda sobre a venda inteira | `FiscalDocumentEmissionService.ts:913, 1153` | já trata | I |
| N8 | Retenção na DPS (ISS retido e federais) | `FiscalDocumentEmissionService.ts` (trecho não lido) | já trata? **não verificado** (§10; o VM-1.4 prova) | A |

### 1.3 Indicadores e tela

| # | Leitor | Onde | Classe | Grau |
|---|---|---|---|---|
| K1 | "Serviços x Produtos": por tipo do item, quantidade × preço, sem o desconto do cabeçalho (igual hoje) | `DT/domain/presets/modules/finance/SalesItemsMixed.ts:38-70` | já trata | V |
| K2 | Lucro por produto e custo variável: só itens com `productId` | `features/analytics/domain/kpis/sales/SalesProfitByProductProcessor.ts:139-147`; `kpis/cost/ProductCostKpiProcessor.ts:117-126` | já trata | V |
| K3 | Receita, lucro e caixa: pelo `totalAmount`, sem tipo | `kpis/revenue/RevenueKpiProcessor.ts:52`; `kpis/profit/ProfitKpiProcessor.ts:49`; `kpis/profit/ProfitByDimensionProcessor.ts:23` | já trata | V (só a linha do campo) |
| T1 | Modal Nova Venda: "Tipo de Venda" vale para a venda toda | `FIN/components/sales/SalesCreateModal.tsx:51, 212-214, 365-366` | **muda** (VM-3.1) | V |
| T2 | Trocar o tipo **apaga os itens**; item novo herda o tipo da venda; validação usa um campo de id só | `FIN/hooks/sales/useSalesCreateForm.ts:164-171, 181, 239` | **muda** (VM-3.1) | V |
| T3 | Lista de itens: seletor, estoque e profissional decididos pelo tipo da venda | `FIN/components/sales/create/SaleItemsManager.tsx:78-80, 173-209, 236` | **muda** (VM-3.2) | V |
| T4 | Tipo e comentário "o servidor exige venda homogênea" | `FIN/types/sales.types.ts:13-15` | **muda** (VM-3.5) | V |
| T5 | Modal de pagamento: oferece "Saldo de pacote" sem olhar os itens | `FIN/components/sales/SaleActionModals.tsx:79, 144-148` | **muda** (VM-3.3) | V |
| T6 | Painel da venda: rótulo do tipo por item; "venda de pacote" só quando todos são pacote | `FIN/components/sales/SaleDetailPanel.tsx:102, 295-299` | já trata | V |
| T7 | Gráficos da tela: por item | `FIN/hooks/analytics/useSalesAnalytics.ts:66` | já trata | V |
| T8 | Envio do item: manda os três ids e o tipo do item | `FIN/services/FinanceService.ts:15-29` | já trata | V |
| T9 | Botão "Emitir NFS-e": sempre pede `NFSE`; o servidor recusa venda sem serviço | `my-app/features/accounting/components/dfe/EmitNfseButton.tsx:50, 63` | já trata | V |
| T10 | Pacote pago na tela: acha o pacote pelos itens | `FIN/views/SalesView.tsx:141-144` | já trata | V |

**Conta:** 49 linhas. Já trata: 38 (N5 e N8 contados aqui; N8 com a ressalva). Muda: 9 (E1, E2, E3, N6, T1 a T5).
Recusa: 2 (E11, E13). **Gorjeta** não existe no código (buscas `gorjeta`, `caixinha`, `tipAmount`, `gratuity` em
`server/src` e `my-app/features` = 0 arquivos, **V**). ICMS, PIS/Cofins monofásico e anexos do Simples são lidos
por linha (L5, N2). O comprovante de venda ainda não existe (é do balcão, VB-3).

### 1.4 Textos que afirmam a proibição

| Texto | Onde | Quem corrige |
|---|---|---|
| "A venda mista produto+serviço é PROIBIDA (`post-d1-efg-discovery`)" | `docs/adr/ADR-RC-SUBLEDGER-AP-AR-reuse-sanction.md:52` | **este PR**, por emenda. A conclusão do ponto 2 fica igual: um recebimento nunca gera entrada de estoque (`ReceivableService.ts` não cita estoque, **V**) |
| Emenda de 30/10 ao passo 8: "proibida por regra de negócio" | `docs/accounting/RUNBOOK-H2-BROWSER-SIGNOFF.md:371-375` | PR-2 (VM-2.4) |
| Comentário e mensagem da recusa | `saleItems.ts:137-139, 160`; `SalesPlugin.ts:245` | PR-2 (VM-2.1) |
| Teste que espera a mensagem | `DT/rules/plugins/sales/__tests__/saleItemsPackage.test.ts` | PR-2 (VM-2.3) |
| "o servidor exige venda homogênea" e "enforce type homogeneity" | `FIN/types/sales.types.ts:15`; `FIN/hooks/sales/useSalesCreateForm.ts:164` | PR-3 (VM-3.5) |
| Rótulo "Tipo de Venda" / "Sale Type" | `my-app/public/locales/{pt,en}/finance_view.json:238` | PR-3 (VM-3.5) |
| B10 e a linha "produto e serviço na mesma venda → 400" | `BE-INCR-VENDA-BALCAO-brief.md:51, 378` | BRIEF vizinho (§13; não editado aqui) |
| V1: "o servidor exige venda homogênea" | `FE-INCR-VENDA-PACOTE-brief.md:24` | não muda: é a medição de um BRIEF já entregue |

`post-d1-efg-discovery` só aparece no ADR (busca em `*.md`, `*.ts`, `*.tsx` e `*.json` do repositório, **V**).

## 2. Desenho

### 2.1 A regra nova

- **Aceita:** itens de produto e de serviço na mesma venda, em qualquer ordem e quantidade.
- **Recusa:** pacote junto de qualquer outro tipo, e mais de um pacote por venda (regra de hoje, `saleItems.ts:162-169`).
- A regra vira uma função pura em `lib/saleLine.ts`, `saleComposition(itens)`, usada em três momentos: inclusão do
  item, edição do item e finalização. Hoje só a inclusão confere (E1, E2, E3).
- **Venda com as duas naturezas exige `quantity` gravada em toda linha.** Motivo: o peso da linha no rateio conta
  quantidade ausente como 0 (L1), e o total conta como 1. Numa venda mista, um serviço sem quantidade mandaria a
  receita dele para a conta de revenda. A tabela mista grava a quantidade sempre (obrigatória, padrão 1, **V**:
  `DT/domain/presets/fields/number/NumberPresets.ts:173-181`); a guarda cobre linha antiga ou gravada por sistema.
- **Linha sem tipo** (sem id e sem `type`) recusa a finalização. Ela entraria no total e ficaria fora dos pesos.
- A exceção de `isSystem` continua como hoje na inclusão e na edição (**A**: quem a usa são testes e cargas). A
  guarda da finalização dentro da transação **não** tem exceção.

### 2.2 Ordem, transação e repetição

| Momento | Onde roda | Pode recusar? |
|---|---|---|
| Incluir item | `beforeCreate`, antes da transação (`DT/services/DynamicTableService.ts:602`) | sim: 400. Nada gravado |
| Editar item | `beforeUpdate`, antes da transação (`:814-820`) | sim: 400. Nada gravado |
| Finalizar | (1) `beforeUpdate`, para o erro sair cedo; (2) **`afterUpdate`, dentro da transação da escrita** (`:822-845`), ao lado de `assertServiceAppointmentsReady` (`SalesPlugin.ts:361`), relendo os itens | sim nos dois. O (2) é a checagem que vale: se recusar, a transação desfaz o `Finalized`, o estoque e a comissão |

- **Duas inclusões ao mesmo tempo** (um pacote e um serviço): as duas podem passar, porque a conferência roda antes
  da transação. A finalização recusa a venda (passo 2). É por isso que a guarda da finalização existe.
- **Incluir item e finalizar ao mesmo tempo:** o item pode entrar depois da finalização. O furo já existe para venda de
  um tipo só e não é deste BRIEF (lacuna `L-20261222-184946-eefc`); a trava do rascunho do balcão o fecha na rota dela.
- **Pedido repetido:** incluir o mesmo item duas vezes cria dois itens (igual hoje). Finalizar de novo não refaz nada
  (`SalesPlugin.ts:356-358`).
- **Nenhum efeito novo em mais de um lugar.** A venda mista dispara os mesmos passos de hoje: `sale.finalized`,
  `sale.cogs` e a subrazão, cada um com seu commit, e o reprocessamento refaz o que faltar (L11).

### 2.3 Pagamento

- Um pagamento, pelo total, como hoje. Vários meios, troco e crédito do cliente são do [[PAGAMENTO-MISTO]].
- **Saldo de pacote só paga serviço** (F-VM-1, dono; VM-1.1): se algum item não for serviço, 400
  `PACKAGE_BALANCE_SERVICE_ONLY`, antes de gravar. Vale para a venda mista, para a só de produto e para a de pacote. Motivos lidos: o débito do saldo é pelo total (E11), a NFC-e recusa esse meio (N5), e o saldo é um
  adiantamento de serviço (`2.1.1.01`). A conferência é estável: só venda `Finalized` é paga
  (`RegisterPaymentService.ts:63`) e item de venda finalizada não muda (`saleItems.ts:173-180`).
- **Muda o que hoje é aceito:** a venda só de produto deixa de aceitar o saldo. Venda já paga assim não é tocada, e
  repetir o pedido dela continua devolvendo sucesso (`RegisterPaymentService.ts:78-93`).

### 2.4 Notas e cobertura

- A venda mista pede duas notas. Cada uma é emitida pelo caminho que já existe (N1, N2). Nenhuma é automática.
- **A venda nunca é barrada por falta de nota** (regra de hoje, `FiscalDocumentEmissionService.ts:912`).
- **Leitura nova, `cobertura fiscal da venda`** (VM-1.3): diz, por parte, quanto a nota deve somar e em que situação
  está. O valor esperado sai do mesmo lugar que a emissão usa: o crédito `3.1` e o crédito `3.3` do `sale.finalized`.
  Assim a tela mostra "falta a nota de produto" e o fecho `Σ NFS-e + Σ NFC-e = total` (ADR-DFE, :280).
- **Uma autorizada e a outra recusada:** a venda continua `Finalized`. A cobertura mostra as duas situações. A
  recusada se corrige e se reenvia pelo fluxo que já existe.
- **Unidade sem emissão configurada para uma das notas:** a venda finaliza; a parte fica `PENDENTE`; a tentativa de
  emitir devolve os faltantes de hoje.
- **Cancelar com NFS-e fora do prazo e NFC-e dentro:** o cancelamento da venda não lê nota (regra de hoje). Cada nota
  viva ganha a pendência `sale_cancelled_with_live_document` (N4) e é cancelada, ou não, pelo fluxo dela.

### 2.5 Desconto

- Por item: nada muda. No total: o razão e a subrazão já dividem na proporção do valor de cada natureza, em centavos,
  com o resto no produto (L3, L5). Com o desconto por item do balcão, a divisão é gravada em cada linha.
- A lei lida não diz como dividir um desconto único entre serviço e mercadoria (dossiê, §4). Vai ao contador como
  P-VM-1; a divisão proporcional é a leitura mais segura e é a que já vale.

### 2.6 Devolução e troca

- Devolução e cancelamento continuam da venda inteira (E14, L8). Devolver só o xampu é da devolução por item.
- O estoque e o custo na devolução são do `E1-DEVOLUCAO` (#1737), que age por linha de produto.

### 2.7 Tela

- No modal Nova Venda, o tipo passa a ser **do item**: "Adicionar serviço" e "Adicionar produto". Trocar de um para
  o outro não apaga nada. "Pacote" continua um modo à parte: entrar nele com itens pede confirmação e limpa.
- Em conta com tabela só de produto ou só de serviço, a tela fica como hoje.
- No pagamento, "Saldo de pacote" fica desligado na venda mista, com o motivo escrito.
- No painel da venda, o bloco "Notas desta venda" mostra as duas partes, o valor de cada uma e a situação.

## 3. Lançamentos, com números

**Nenhum tipo de lançamento novo e nenhuma conta nova.** Venda de exemplo: corte R$ 60,00 e xampu R$ 40,00, com
desconto incondicional de R$ 6,00 no corte e R$ 4,00 no xampu. Total R$ 90,00. Custo do xampu R$ 15,00.

| # | Fato | Lançamento | Fonte |
|---|---|---|---|
| S1 | Finalizar | D `1.1.2.01` 90,00 / C `3.1` 54,00 / C `3.3` 36,00 | L2, L3 |
| S2 | Custo | D `4.2` 15,00 / C Estoques 15,00 | L4; `SaleCogsMapper.ts:30-31` |
| S3 | Pagar em dinheiro | D `1.1.1.02` 90,00 / C `1.1.2.01` 90,00 | `SaleSettledMapper.ts:38-44` |
| S4 | Pagar em Pix | D `1.1.1.01` 90,00 / C `1.1.2.01` 90,00 | idem |
| S5 | Pagar no cartão | D `1.1.2.02` 90,00 / C `1.1.2.01` 90,00 | idem (o débito é a adquirente, não o banco) |
| S6 | Pagar com saldo de pacote | **recusado** (VM-1.1). Nenhum lançamento | §2.3 |
| S7 | Devolver a venda inteira | D `3.2` 90,00 / C `1.1.2.01` 90,00 | L8 |

- **Notas de S1:** NFS-e com `vServ` 60,00 e desconto incondicional 6,00 (líquido 54,00 = crédito `3.1`); NFC-e com
  Σ `vProd` 36,00 e `vPag` 36,00 (= crédito `3.3`). 54,00 + 36,00 = 90,00.
- **Subrazão de S1:** uma linha `SERVICO` de 54,00 (com a cota do parceiro, se o profissional for parceiro) e uma
  linha `REVENDA` de 36,00 (com a exclusão do monofásico, se o produto tiver).
- **Desconto que não divide exato:** corte 50,00 e xampu 25,00, com 10,00 no total sem itemizar. Total 65,00. Serviço
  = 65,00 × 50 ÷ 75 = 43,33; produto = 65,00 − 43,33 = 21,67. Soma 65,00 (`revenueSplit.ts`, resto no produto).
- **Regime de caixa, S4 recebido no mês:** recebimento de 90,00, composto em 54,00 de serviço e 36,00 de revenda (L10).

## 4. Contratos (esboço)

```ts
// lib/saleLine.ts (função pura; o motor, as pontes e o serviço de pagamento usam a mesma)
export type SaleCompositionError =
  | 'PACKAGE_WITH_OTHER_ITEMS'      // pacote junto de produto ou serviço
  | 'MORE_THAN_ONE_PACKAGE'         // regra de hoje
  | 'MIXED_SALE_LINE_WITHOUT_QUANTITY'
  | 'SALE_ITEM_WITHOUT_KIND';
export function saleComposition(itens: ReadonlyArray<Record<string, unknown>>): {
  kinds: ReadonlyArray<'Product' | 'Service' | 'Package' | 'Unknown'>;
  mixed: boolean;                   // tem Product e Service
  error: SaleCompositionError | null;
};

// ACC/dtos/SaleFiscalCoverageDto.ts
export const SaleFiscalCoverageQuerySchema = z.object({ unitId: z.string().min(1), saleId: z.string().min(1) }).strict();
const Parte = z.object({
  parte: z.enum(['SERVICO', 'REVENDA']),
  esperadoCents: z.string(),                       // crédito 3.1 ou 3.3 do sale.finalized; "0" = parte não existe
  situacao: z.enum(['NAO_ESPERADA', 'PENDENTE', 'EM_ANDAMENTO', 'AUTORIZADA', 'RECUSADA', 'CANCELADA']),
  autorizadoCents: z.string(),                     // Σ dos documentos autorizados da parte
  documentos: z.array(z.object({ id: z.string(), kind: z.enum(['NFSE', 'NFE', 'NFCE']), status: z.string(), valorCents: z.string() })),
}).strict();
export const SaleFiscalCoverageResponseSchema = z.object({
  saleId: z.string(),
  vendaDePacote: z.boolean(),                      // true ⇒ partes = [] (o pacote tem regra própria)
  lancamentoPendente: z.boolean(),                 // true ⇒ sem sale.finalized ainda; partes = []
  partes: z.array(Parte),
  fecho: z.object({ esperadoCents: z.string(), totalVendaCents: z.string(), confere: z.boolean() }).strict(),
}).strict();
// GET /api/nfe/dfe/sale-coverage?unitId=&saleId=   → 200 · 400 VALIDATION_ERROR · 403 · 404
// POST /api/sales/pay com Package Balance em venda com item que não é serviço → 400 PACKAGE_BALANCE_SERVICE_ONLY
```

Os nomes dos status de `FiscalDocument` que caem em cada `situacao` saem dos grupos que o serviço de emissão já usa
(`AUTHORIZED_STATUSES` e vizinhos): **A**, a conferir no PR-1. Nenhuma tabela, coluna ou migração nova.

### Bordas

| Borda | Inclusão e edição do item | Finalização | Pagamento com saldo | Cobertura |
|---|---|---|---|---|
| Dado antigo | venda de um tipo só: segue igual; rascunho antigo aceita o outro tipo depois do PR-2 | venda mista criada por sistema antes do PR-1 e já finalizada: não é revista | venda mista já paga com saldo (se existir): fica como está; não há reprocessamento | venda sem `sale.finalized`: `lancamentoPendente: true` |
| Repetição | cria outro item (igual hoje) | sem efeito (`SalesPlugin.ts:356-358`) | venda já paga: caminho idempotente de hoje, sem a guarda (`RegisterPaymentService.ts:78-93`) | leitura pura |
| Concorrência | duas inclusões passam; a finalização decide (§2.2) | a checagem que vale roda na transação da escrita | venda `Finalized` não muda de itens | — |
| Uso errado | item com dois ids → 400 de hoje; pacote com outro → 400 `PACKAGE_WITH_OTHER_ITEMS` | venda vazia → 400 de hoje | sem `packageId` → 400 de hoje | venda de outra conta ou unidade → 404; `saleId` vazio → 400 |
| Quem pode | dono (família `dynamic-tables`, só dono) | dono | dono (família `sales`, só dono) | dono e contador com leitura fiscal (`canReadFiscalDocument`); família `nfe`, só dono (`middleware/tenantMemberGate.ts:85`). **O gate não muda** |
| Contagem e limite | nenhum limite novo | — | — | — |
| Efeito ao lado | reserva (produto) e agendamento (serviço), como hoje | estoque, comissão, lançamentos: como hoje | nenhum quando recusa | nenhum |
| Formato gravado | nada novo | nada novo | nada novo | nada gravado |

Erro de regra é sempre 400, nunca 401. Multiunidade: a venda tem uma unidade; item de produto usa o estoque dela e a
cobertura lê o razão dela.

## 5. Checklist numerado

**PR-1 — leitores e prova (a recusa continua)**
- **VM-1.1** `RegisterPaymentService`: com `Package Balance`, lê os itens pela porta `ACC/public/saleItems` e recusa
  a venda em que algum item não é `Service`: 400 `PACKAGE_BALANCE_SERVICE_ONLY`, antes de qualquer escrita. O caminho
  da venda já paga não muda.
- **VM-1.2** `saleComposition` em `lib/saleLine.ts` e a guarda da finalização no `SalesPlugin`, nos dois pontos do
  §2.2. A função já traz a regra final (produto com serviço é composição válida). Neste PR a recusa continua de pé
  porque a **inclusão** ainda usa a função antiga (E1); só a finalização usa a nova.
- **VM-1.3** `SaleFiscalCoverageService`, com Policy, DTO Zod `.strict()`, controller, rota e Factory. Lê o
  `sale.finalized` (`findBySource`) e os documentos da venda (`listBySale`). Entra no OpenAPI (`routes/docs/nfe.paths.ts`,
  guarda de contagem de caminhos) e no snapshot de forma dos DTOs. Sem evento de auditoria: é leitura.
- **VM-1.4** Teste-guarda de ponta a ponta (integração, `--runInBand`): venda com um serviço de parceiro, um serviço
  comum e um produto com custo, criada por sistema. Confere S1, S2, a subrazão por linha, a comissão por item, o
  estoque, o agendamento, o pagamento, o recebimento de caixa, a devolução e a cobertura. Confere também a prévia da
  NFS-e e da NFC-e no arnês dos testes de emissão que já existem, com o fecho e a base da retenção (N8).

**PR-2 — libera**
- **VM-2.1** A inclusão troca a função antiga por `saleComposition`: é aqui que a recusa cai. Mensagem nova para pacote
  com outro item: "Pacote é vendido em venda própria. Crie outra venda para o pacote." Comentários de
  `saleItems.ts:137-139` e `SalesPlugin.ts:245` reescritos.
- **VM-2.2** A edição do item passa a conferir a composição (fecha o E2).
- **VM-2.3** O teste do VM-1.4 passa a criar a venda pela API comum, sem `isSystem`. `saleItemsPackage.test.ts` troca
  a mensagem antiga pelos casos novos.
- **VM-2.4** Emenda ao `RUNBOOK-H2-BROWSER-SIGNOFF.md`: a frase da proibição sai; o passo 8 continua valendo como
  venda só de produto; entra um passo de venda mista com os números do §3. Runbook é roteiro humano: a emenda não o executa.
- **VM-2.5** Varredura de fecho no corpo do PR: o comando do critério 19 com saída vazia.

**PR-3 — tela**
- **VM-3.1** Modal Nova Venda e `useSalesCreateForm`: tipo por item; trocar entre serviço e produto não apaga; pacote
  é modo à parte, com confirmação; validação por item.
- **VM-3.2** `SaleItemsManager`: seletor, estoque disponível, profissional e "agendar agora" decididos por linha.
- **VM-3.3** Modal de pagamento: "Saldo de pacote" desligado quando a venda tem item que não é serviço, com o motivo; o 400 do servidor aparece
  como texto, sem deslogar.
- **VM-3.4** Painel da venda: bloco "Notas desta venda" com a cobertura. Estados: carregando, vazio (venda sem
  lançamento ainda), erro com "tentar de novo", sem permissão. O botão "Emitir NFS-e" fica na linha do serviço. A
  linha do produto mostra a situação; o botão de emitir NFC-e é do `FE-INCR-NFCE`.
- **VM-3.5** Textos em pt e en (rótulos novos, sai "Tipo de Venda" como rótulo da venda); tipo e comentários de
  `sales.types.ts:13-15` e `useSalesCreateForm.ts:164`; 375 px e só teclado.

## 6. Testes-guarda que falhariam hoje

| Teste | Por que falha hoje |
|---|---|
| Incluir produto em venda com serviço pela API responde 201 (critério 1) | `saleItems.ts:159-161` recusa |
| Editar item trocando serviço por pacote em venda com outro serviço responde 400 (critério 6) | a edição não confere (E2) |
| Finalizar venda com pacote e serviço (duas inclusões ao mesmo tempo) responde 400 e nada muda (critério 7) | a finalização não confere (E3) |
| Pagar venda mista com saldo de pacote responde 400 (critério 9) | `RegisterPaymentService.ts:99-108` só confere o saldo |
| Cobertura de venda mista só com NFS-e diz `REVENDA: PENDENTE` (critério 12) | a leitura não existe (N6) |
| No modal, incluir serviço depois de produto mantém o produto (critério 20) | `useSalesCreateForm.ts:166-171` apaga os itens |

O VM-1.4 **passa** hoje nos leitores "já trata": esse é o papel dele, provar a classe antes de liberar.

## Critérios de aceite (DoR)

**Regra e finalização**
1. **Dado** um rascunho com um serviço (corte, R$ 60,00), **quando** o operador inclui um produto (xampu, R$ 40,00)
   pela API comum, **então** o item é criado, o estoque reserva 1 xampu e o total do rascunho vai a R$ 100,00 —
   *Verificação:* `*.integration.test.ts`
2. **Dado** essa venda com desconto incondicional de R$ 6,00 no corte e R$ 4,00 no xampu, **quando** ela é finalizada,
   **então** o razão tem D `1.1.2.01` 90,00, C `3.1` 54,00 e C `3.3` 36,00, e o `sale.cogs` tem D `4.2` 15,00 —
   *Verificação:* `*.integration.test.ts`
3. **Dado** a venda do critério 2 com o corte feito por profissional-parceiro, **quando** a subrazão é gravada,
   **então** há uma linha `SERVICO` de 54,00 com a cota do parceiro e uma linha `REVENDA` de 36,00 sem cota, e a
   comissão nasce só nos itens que têm responsável e valor — *Verificação:* `*.integration.test.ts`
4. **Dado** corte de R$ 50,00 e xampu de R$ 25,00 com R$ 10,00 de desconto no total, **quando** a venda é finalizada,
   **então** C `3.1` = 43,33 e C `3.3` = 21,67, e a soma é 65,00 — *Verificação:* `*.test.ts`
5. **Dado** um rascunho com um serviço, **quando** o operador inclui um pacote, **então** responde 400
   `PACKAGE_WITH_OTHER_ITEMS` e nada é gravado — *Verificação:* `*.integration.test.ts`
6. **Dado** um rascunho com dois serviços, **quando** o operador edita um deles trocando o serviço por um pacote,
   **então** responde 400 `PACKAGE_WITH_OTHER_ITEMS` e o item fica como estava — *Verificação:* `*.integration.test.ts`
7. **Dado** um rascunho em que um pacote e um serviço foram incluídos ao mesmo tempo e os dois passaram, **quando** o
   operador finaliza, **então** responde 400, a venda continua `Draft`, e não há baixa de estoque, comissão nem
   lançamento — *Verificação:* `*.integration.test.ts`
8. **Dado** uma venda com produto e serviço em que a linha do serviço não tem `quantity` gravada, **quando** o
   operador finaliza, **então** responde 400 `MIXED_SALE_LINE_WITHOUT_QUANTITY` e a venda continua `Draft` —
   *Verificação:* `*.integration.test.ts`

**Pagamento**
9. **Dado** um cliente com saldo de pacote suficiente e três vendas finalizadas (só serviço, só produto e mista),
   **quando** o operador paga cada uma com `Package Balance`, **então** a de serviço fica paga e as outras duas
   respondem 400 `PACKAGE_BALANCE_SERVICE_ONLY`, continuam sem pagamento e o saldo não muda — *Verificação:* `*.integration.test.ts`
10. **Dado** a venda do critério 2, **quando** é paga em Pix, **então** o razão tem D `1.1.1.01` 90,00 / C `1.1.2.01`
    90,00; **e** paga no cartão, o débito é `1.1.2.02` — *Verificação:* `*.integration.test.ts`
11. **Dado** a venda do critério 2 paga em Pix numa conta no regime de caixa, **quando** a apuração do mês é montada,
    **então** a base tem 54,00 de serviço e 36,00 de revenda — *Verificação:* `*.integration.test.ts`

**Notas**
12. **Dado** a venda do critério 2 só com a NFS-e autorizada, **quando** a cobertura é lida, **então** `SERVICO` está
    `AUTORIZADA` com 54,00, `REVENDA` está `PENDENTE` com 36,00 esperados e `fecho.confere` é verdadeiro —
    *Verificação:* `*.integration.test.ts`
13. **Dado** a venda do critério 2, **quando** as prévias da NFS-e e da NFC-e são montadas, **então** a NFS-e soma
    54,00 líquidos, a NFC-e soma 36,00 com `vPag` 36,00, a soma das duas é 90,00, e a base de toda retenção da DPS é o
    valor do serviço, nunca 90,00 — *Verificação:* `*.test.ts` (arnês de `FiscalDocumentEmissionService.test.ts` e `.nfce.test.ts`)
14. **Dado** a NFS-e autorizada e a NFC-e recusada, **quando** a cobertura é lida, **então** as situações são
    `AUTORIZADA` e `RECUSADA` e a venda continua `Finalized` — *Verificação:* `*.integration.test.ts`
15. **Dado** uma unidade sem a emissão de NFC-e configurada, **quando** a venda mista é finalizada, **então** a venda
    finaliza, a cobertura diz `REVENDA: PENDENTE` e a emissão devolve 400 com os faltantes — *Verificação:* `*.integration.test.ts`
16. **Dado** a venda mista com as duas notas autorizadas, **quando** a venda é cancelada, **então** cada nota aparece
    com a pendência `sale_cancelled_with_live_document` — *Verificação:* `*.integration.test.ts`
17. **Dado** um funcionário (não dono), **quando** chama a cobertura, **então** recebe 403; **e** venda de outra conta
    responde 404 — *Verificação:* `*.integration.test.ts`

**Devolução e fecho**
18. **Dado** a venda do critério 2 paga, **quando** é devolvida inteira, **então** o razão tem D `3.2` 90,00 /
    C `1.1.2.01` 90,00, a subrazão ganha o estorno das duas linhas e o xampu volta ao estoque do plugin —
    *Verificação:* `*.integration.test.ts`
19. - [ ] Depois do PR-2, `grep -rnE "mesclar produtos|vendas separadas|venda homog|homogeneous sale|type homogeneity" server/src my-app/features` devolve só o que o PR-3 ainda vai trocar; depois do PR-3, devolve vazio — *Verificação:* `auditoria-codigo`

**Tela**
20. **Dado** o modal Nova Venda numa conta com produtos e serviços, **quando** o operador inclui um produto e depois
    um serviço, **então** os dois itens ficam na lista, cada um com seu seletor, e o total soma os dois — *Verificação:* `*.test.tsx`
21. **Dado** itens na lista, **quando** o operador escolhe "Pacote", **então** a tela pede confirmação antes de limpar;
    **e** numa conta com tabela só de serviço não há botão de produto — *Verificação:* `*.test.tsx`
22. **Dado** uma venda mista ou só de produto finalizada, **quando** o modal de pagamento abre, **então** "Saldo de pacote" está
    desligado com o motivo escrito; **e** um 400 do servidor aparece como texto e a sessão continua —
    *Verificação:* `*.test.tsx`
23. **Dado** o painel de uma venda mista, **quando** a cobertura responde, **então** a tela mostra as duas partes com
    valor e situação; **e** com a API fora do ar mostra o erro com "tentar de novo"; carregando mostra o esqueleto;
    venda sem lançamento mostra o vazio; sem permissão mostra o aviso — *Verificação:* `*.test.tsx`
24. **Dado** o modal a 375 px, **quando** o operador usa só o teclado para incluir um serviço e um produto e
    finalizar, **então** a venda é finalizada sem mouse e sem rolagem horizontal, com os textos em pt e em en —
    *Verificação:* `*.test.tsx`

- [ ] **Não funcional:** `GET /api/nfe/dfe/sale-coverage` responde com p95 ≤ 500 ms no servidor, com 50 mil lançamentos no tenant, em 20 leituras seguidas (alvo "Desempenho, lista" do destino §14; o p95 é o 19º valor) — *Verificação:* `*.integration.test.ts`
- [ ] **Não funcional:** a guarda da finalização acrescenta 0 leituras de itens fora da transação além das que já existem (`loadSaleItems` em `SalesPlugin.ts:154` e `:340`) — *Verificação:* `auditoria-codigo`

## Fora de escopo

- Pacote junto de produto ou serviço: continua recusado (fala do dono).
- Saldo de pacote pagando só os serviços da venda, com outro meio nos produtos: fica para quando o
  [[PAGAMENTO-MISTO]] aceitar o saldo junto de outro meio (lacuna `L-20261222-164537-9ec4`).
- Devolver ou trocar só um item da venda mista: BRIEF próprio da devolução por item (lacuna `L-20261222-123806-6f79`).
- Vários meios, troco, parcela e sinal: [[PAGAMENTO-MISTO]] e [[VENDA-PARCELADA]].
- Botão de emitir NFC-e a partir da venda: `FE-INCR-NFCE`.
- Levar a conta que nasceu só com serviços para a tabela mista: lacuna `L-20261222-184945-8e3a`.
- Comprovante de venda: [[VENDA-BALCAO]] (VB-3).
- Mudar o peso de quantidade ausente nas pontes: lacuna `L-20261222-184945-c3a7`.

## 7. Fases, e o que a revisão deve conseguir provar

| PR | Itens | Prova | Invariantes | Handoff |
|---|---|---|---|---|
| PR-1 | VM-1.1 a 1.4 | `npx jest src/controllers/__tests__/vendaMista.integration.test.ts --runInBand`; `npx jest src/features/accounting/services/__tests__/FiscalDocumentEmissionService --selectProjects unit`; critérios 2 a 4, 7 a 18 (com a venda criada por sistema) | a inclusão de produto em venda de serviço **ainda responde 400**; Σ créditos `3.1` + `3.3` = total; Σ das duas prévias = total; venda de um tipo só tem o mesmo razão de antes (os testes atuais passam sem mudança) | fecha quando o teste de ponta a ponta está verde; sessão nova para o PR-2 |
| PR-2 | VM-2.1 a 2.5 | o mesmo teste, agora criando a venda pela API comum; `npx jest src/features/dynamicTables/rules/plugins/sales --selectProjects unit`; critérios 1, 5, 6 e 19 | pacote com outro item continua 400; nenhuma linha do teste do PR-1 muda de valor; `isSystem` não aparece no teste | fecha com o runbook emendado; sessão nova para o PR-3 |
| PR-3 | VM-3.1 a 3.5 | `npx vitest run features/dashboard/category-views/finance/components/sales`; build de produção (tela com `withAuth`); critérios 20 a 24 e o 19 vazio | conta com tabela de um tipo só vê a tela de hoje; venda de pacote segue com os avisos de hoje (`vendaPacote.avisos.test.tsx` sem mudança) | fecha com o PR; nada depois |

Todos saem da `main` e voltam para ela. **Não há `integration/`**: o PR-1 sozinho só aperta guardas e acrescenta uma
leitura; o PR-2 sozinho libera pela API uma venda que todos os leitores já tratam; o PR-3 é só tela.

### Fichas

| Campo | PR-1 | PR-2 | PR-3 |
|---|---|---|---|
| Branch | `dev/vm-1-leitores` | `dev/vm-2-libera` | `dev/vm-3-tela` |
| Destino | `main` | `main` | `main` |
| Sobreposição | `PAGAMENTO-MISTO` PR-1 (`RegisterPaymentService.ts`, `factory.ts`); `VENDA-BALCAO` PR-2 e o lote da onda 1 (`5933`, `0e91`, `a5c1`) em `SalesPlugin.ts` | onda 1 (`5933`, `0e91`) em `saleItems.ts`; `VENDA-BALCAO` PR-2 em `SalesPlugin.ts` | `VENDA-BALCAO` PR-5 e PR-6 e `PAGAMENTO-MISTO` PR-6 (pasta `components/sales`, `finance_view.json`) |
| Dependências | nenhuma | PR-1 | PR-2 (a tela só mistura depois que o servidor aceita) |
| Tamanho | cerca de 13 arquivos, 700 linhas | cerca de 6 arquivos, 300 linhas | cerca de 13 arquivos, 650 linhas |
| Aprovação | revisor (dinheiro e nota) | revisor (dinheiro e nota) | CI verde; revisor se `classe-risco` pedir |
| Depois de pronto | nada visível; a leitura de cobertura responde; venda com produto deixa de aceitar saldo de pacote (**muda para quem usa hoje**: avisar na nota da versão) | a API aceita produto e serviço juntos; a tela ainda não mistura | o operador mistura no modal e vê as duas notas no painel |
| Se der errado | `git revert`; nada gravado em formato novo | `git revert`; vendas mistas já gravadas continuam válidas e lidas (o PR-1 fica) | `git revert`; a API continua aceitando |

## 8. Forks

### 8.1 Respondido pelo dono

| Fork | Resposta | Fonte |
|---|---|---|
| Liberar produto e serviço na mesma venda | Sim. Uma venda, um pagamento, um comprovante, duas notas | 13º questionário, 22/12/2026 |
| Pacote na venda mista | Não. Pacote continua em venda própria | idem |

### 8.2 Consulta ao Odoo

**Dúvida:** (1) desconto no total de venda com linhas de naturezas diferentes; (2) saldo pré-pago pagando venda com
item que ele não deveria pagar; (3) pacote pré-pago junto de outros itens.
**Fonte:** (1) e (3) não foram à consulta: já há decisão nossa (ADR-INCR-REVENUE-SPLIT, D5; fala do dono). (2) Odoo.
**Regra adotada (D-2026-12-03-ODOO):** nenhuma. Na parte (2) o comportamento implementado nosso vencia (skill, §1): hoje
o saldo paga o total de qualquer venda. A mudança foi ao dono (F-VM-1).
**Sem resposta:** nenhuma.
**Contexto (não é regra):** no Odoo, a carteira pré-paga (`ewallet`) nasce com o desconto aplicável ao **pedido
inteiro** e é tratada como pagamento, aplicada por último e limitada ao total do pedido.
**Opções configuráveis:** `discount_applicability` da recompensa (padrão de fábrica da carteira: `order`), com
restrição por produto ou categoria (`discount_product_ids`, `discount_product_category_id`).
**Onde vi:** odoo/odoo@b90af5a (20.0) — `addons/loyalty/models/loyalty_program.py` (modelo de fábrica `ewallet`,
linhas 411-436), `addons/loyalty/models/loyalty_reward.py` (81-100, 162-177), `addons/sale_loyalty/models/sale_order.py`
(708-750, 1370-1380).
**Busca negativa:** não se aplica.
**Configurações e ligações varridas:** `varrer` em `addons/(loyalty|sale_loyalty)/models/`, 20 de 20 arquivos, termos
`ewallet|gift_card|discount_applicability|discount_product_ids|payment_program`. Telas e `pos_loyalty`: não varri.
**Não olhei:** ponto de venda (`pos_loyalty`), ERPNext, a parte fiscal.
**No Luminaris:** tradução usada: saldo de pacote ≈ carteira pré-paga. Ela é imperfeita: o nosso saldo é adiantamento
de **serviço** (`2.1.1.01`), com nota no consumo. O efeito fiscal não é dúvida de produto e não vem do Odoo.

### 8.3 Respondido pelo dono depois do BRIEF

| Fork | Opções e custo | Recomendada | Status |
|---|---|---|---|
| **F-VM-1** — saldo de pacote em venda que tem produto | **(a)** recusar sempre que a venda tiver produto: muda o que hoje é aceito na venda só de produto; quem usava perde o meio. **(b)** deixar pagar tudo, como o Odoo de fábrica: a NFC-e dessa venda é recusada até o contador dizer o `tPag` (N5), e um adiantamento de serviço quita mercadoria. **(c)** o saldo paga só os serviços e outro meio paga os produtos: depende de o `PAGAMENTO-MISTO` aceitar saldo com outro meio, que ele hoje deixa fora (linha 533 de lá) | **(a)** agora e **(c)** quando o pagamento misto aceitar | **RATIFICADO** pelo dono, chat, 22/12/2026: "Só serviço". Vale (a) já no PR-1; (c) espera o `PAGAMENTO-MISTO` |

## 9. Pendente de validação externa

| # | Pergunta ao contador | Fonte lida | Até a resposta | Trava? |
|---|---|---|---|---|
| P-VM-1 | "Numa venda única com corte e xampu e R$ 10 de desconto no total, dividir o desconto na proporção do preço de cada item e destacar cada parte na sua nota é aceito pelo município e pelo Estado? O desconto digitado por item (todo no serviço, por exemplo) também é aceito?" | LC 116/2003, art. 7º; LC 87/1996, art. 13, § 1º, II, "a"; LC 123/2006, art. 3º, § 1º (dossiê, §4). Não achei regra de rateio | vale a divisão proporcional, que já é a do razão | não |
| P-VM-2 | "Venda de R$ 100 (R$ 60 de serviço e R$ 40 de produto) com R$ 50 recebidos no mês: a base de caixa do mês é R$ 30 de serviço e R$ 20 de revenda?" | Res. CGSN 140/2018, arts. 16 a 20 (dossiê, §4). Não diz | vale a proporção das linhas (L10) | não; só importa com recebimento parcial, que é do `PAGAMENTO-MISTO` |
| P-VM-3 | "Na NFC-e de uma venda mista paga com dois meios (dinheiro e Pix), quais meios e valores vão no grupo de pagamento, se a nota só cobre a parte de produto?" | não pesquisado além do `vPag` = `vProd` de hoje (N2) | com um meio só, `vPag` = valor dos produtos (já é assim). Com mais de um, a nota deve recusar com nome até a resposta (mudança no BRIEF vizinho, §13) | não trava este BRIEF |

## 10. Insumos ausentes

- **Retenção na DPS (N8):** não li o trecho que calcula ISS retido e retenções federais na NFS-e. O critério 13 exige
  que a base seja o valor do serviço. Se o teste do VM-1.4 falhar nisso, o leitor passa a "muda" e o PR-2 espera.
- **Nomes dos status de `FiscalDocument`** por situação da cobertura: a conferir no PR-1 (§4).
- **Quem cria item com `isSystem`** fora de teste: não listei. Se houver um caminho de produção, a guarda da
  finalização o cobre, mas a inclusão não.
- **`discountGuard.ts`, `customerMetrics.ts`, `SalesCancellationService.ts`:** classificados por leitura parcial (E6,
  E10, E14). O VM-1.4 passa por eles.
- **`CrmReportService` e os processadores genéricos de analytics** citam "mixed" em outro sentido (busca `mixed`);
  não abri cada um. Não leem `saleItems` (busca `saleItems` = 0 neles, **V**).
- **Lei municipal de ISS e RICMS/SP** sobre desconto em venda com dois documentos: não lidos (P-VM-1).

## 11. Escolhas tomadas (rotina; leitura da sessão, não fala do dono)

1. A regra vira função pura em `lib/saleLine.ts`, onde já mora o classificador, para o motor e as pontes usarem a mesma.
2. A checagem que vale na finalização roda no `afterUpdate`, dentro da transação, e não só no `beforeUpdate`.
3. Venda mista exige quantidade gravada em toda linha, em vez de mudar o peso de quantidade ausente nas pontes
   (isso mexeria no Simples de contas só de serviço; foi à caixa).
4. "Só serviço" (F-VM-1) é lido ao pé da letra: a venda de pacote também não se paga com saldo de outro pacote.
5. A cobertura é leitura nova e pequena, fora do `FiscalDocumentEmissionService`, e lê o valor esperado do razão.
6. A tela muda o modal de hoje, sem esperar a tela de balcão. Pacote continua um modo à parte.
7. Três PRs em vez de dois: liberar o servidor e mudar a tela juntos passaria de 15 arquivos.
8. O PR-1 entra antes da liberação, com a venda criada por sistema, para provar os leitores com a recusa ainda de pé.
9. A emenda ao ADR-RC entra neste PR de documento; a do runbook H2 entra no PR-2, quando a recusa cai de fato.

## 12. Achados fora de escopo (na caixa)

| Lacuna | O que é |
|---|---|
| `L-20261222-184945-c3a7` | Na tabela só de serviço, o peso da linha é 0 e a subrazão perde o serviço e o profissional por linha (inferido) |
| `L-20261222-184945-8e3a` | Conta que nasceu só com serviços e instala Produtos depois: a sincronização da tabela de itens aborta (inferido) |
| `L-20261222-184946-eefc` | Incluir item e finalizar ao mesmo tempo: o item pode entrar em venda finalizada (inferido) |

A lacuna de origem, `L-20261222-182412-9948`, foi marcada como coberta por este nó.
O saldo pagar só a parte de serviço está na `L-20261222-164537-9ec4`.

## 13. Dependências de merge

- PR-1 · antes do PR-2 · a recusa cairia sem a guarda da finalização, sem a recusa do saldo e sem a prova.
- PR-2 · antes do PR-3 · a tela mandaria itens mistos e receberia 400.
- `PAGAMENTO-MISTO` PR-1 · antes ou depois do PR-1, nunca junto · os dois mexem em `RegisterPaymentService.ts`; quem
  entrar depois leva a recusa do saldo para o caminho que sobrar.
- `VENDA-BALCAO` PR-5 · depois do PR-2 · a tela de balcão já aceita produto e serviço por item; antes do PR-2 ela
  recebe o 400 antigo.
- Lote da onda 1 (`5933`, `0e91`) · sem ordem · mesmo arquivo (`saleItems.ts`), funções diferentes.

**Ordem com o balcão:** a venda mista entra **antes**. Ela não precisa de nada do balcão nem do pagamento misto, é
menor (3 PRs, sem migração) e tira do balcão uma recusa que ele teria de explicar na tela.

**O que muda nos BRIEFs vizinhos:**
- `BE-INCR-VENDA-BALCAO`: **já ajustado em 22/12** (B10, a borda do §4, o comprovante com duas chaves e a troca, que
  recusa venda com serviço até a devolução por item).
- `BE-INCR-PAGAMENTO-MISTO`: **já ajustado em 22/12**. A NFC-e de venda mista com mais de um meio recusa com
  `MIXED_SALE_MULTIPLE_PAYMENTS` até a P-VM-3 (PM-5.1, critério 17); a recusa do saldo de pacote acompanha o
  `/api/sales/pay` (PM-1.6).
- `BE-INCR-E1-DEVOLUCAO-PRODUTO` (#1737): nenhuma mudança de regra (age por linha de produto). A prova é o critério 18
  daqui; quem entrar depois acrescenta a ele o estoque contábil e o custo.
- `BE-INCR-COMISSAO-FUNCIONARIO` e `BE-INCR-REPASSE-PARCEIRO`: nenhuma mudança de regra (a base é a linha). A prova é o
  critério 3 daqui.
- `BE-INCR-ESTORNO-PAGAMENTO` e `BE-INCR-CADASTRO-PRODUTO`: nada.

## 14. Write-set

| PR | Arquivos |
|---|---|
| PR-1 | `server/src/lib/saleLine.ts`, `server/src/features/dynamicTables/rules/plugins/SalesPlugin.ts`, `server/src/features/dynamicTables/rules/plugins/sales/saleItems.ts`, `server/src/features/sales/services/RegisterPaymentService.ts`, `server/src/features/accounting/services/SaleFiscalCoverageService.ts`, `server/src/features/accounting/dtos/SaleFiscalCoverageDto.ts`, `server/src/features/accounting/policies/**`, `server/src/controllers/fiscalDocumentController.ts`, `server/src/routes/**`, `server/src/controllers/__tests__/vendaMista.integration.test.ts`, `server/src/features/accounting/services/__tests__/**` |
| PR-2 | `server/src/lib/saleLine.ts`, `server/src/features/dynamicTables/rules/plugins/SalesPlugin.ts`, `server/src/features/dynamicTables/rules/plugins/sales/**`, `server/src/controllers/__tests__/vendaMista.integration.test.ts`, `docs/accounting/RUNBOOK-H2-BROWSER-SIGNOFF.md` |
| PR-3 | `my-app/features/dashboard/category-views/finance/components/sales/**`, `my-app/features/dashboard/category-views/finance/hooks/sales/**`, `my-app/features/dashboard/category-views/finance/types/sales.types.ts`, `my-app/features/accounting/components/dfe/**`, `my-app/lib/services/**`, `my-app/public/locales/**/finance_view.json` |

**Registros (PAR-001):** `server/src/lib/factory.ts`, `server/src/routes/docs/nfe.paths.ts`. `schema.prisma`,
`routes/index.ts`, `tenantMemberGate.ts` e `auditCanonical.ts` **não mudam**. Nada entra em `DynamicTableService.ts`.

## 15. Frase de `executa`

> "Executa o BRIEF `BE-INCR-VENDA-MISTA`, PR-1 a PR-3, na ordem do §7."

## 16. OPS-001

1. **Responde ao objetivo sob a letra?** Sim: o pedido é tirar o risco de número errado, não só apagar a recusa. A
   varredura (§1) vem antes da liberação, e o PR-1 prova os leitores com a recusa ainda de pé.
2. **Graus:** cada linha do §1 tem V, I ou A. O que sustenta o desenho e não foi lido está no §10.
3. **Caso adversarial tentado:** serviço sem quantidade numa venda mista (a receita iria para revenda: critério 8);
   pacote e serviço incluídos ao mesmo tempo (critério 7); troca de tipo na edição (critério 6); venda mista paga com
   saldo de pacote (critério 9); uma nota autorizada e a outra recusada (critério 14).
4. **Checagem que teria falhado:** a leitura de `lineValueCents` derrubou "o rateio já trata tudo" (quantidade ausente
   pesa 0); a leitura do `beforeUpdate` de item derrubou "a recusa mora num ponto só e cobre tudo" (a edição não
   confere); a leitura do `RegisterPaymentService` derrubou "o pagamento não olha o tipo, então não importa"; a
   leitura do modelo de fábrica do Odoo derrubou "o Odoo restringe a carteira por produto".
5. **Duas primeiras linhas:** verdade (38 de 49 já tratam; 3 PRs; a recusa cai no PR-2) e risco (sem `executa`, três
   recusas de propósito, nada rodado, retenção da DPS não lida).
