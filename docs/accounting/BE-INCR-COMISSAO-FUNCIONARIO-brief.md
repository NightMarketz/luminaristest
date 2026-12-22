# BE-INCR-COMISSAO-FUNCIONARIO — o percentual do funcionário vira comissão na venda e chega à folha uma vez (BRIEF, servidor e tela)

> **Verdade:** hoje nenhuma venda feita pela tela gera comissão. O percentual do cadastro do funcionário não é lido por
> nenhum código, e a comissão digitada no DP não tem ligação com a venda. Este BRIEF fecha as duas pontas em 6 PRs.
> **Risco:** mexe com salário. Os 3 forks foram ratificados em 22/12, todos na opção (a). A parte "por parcela" depende do código
> da venda parcelada (#1743), que ainda não existe.

Sessão de planejamento. Não traz código e não é `executa`.
Graus: **V** = li o arquivo nesta sessão (`a10cf3a37`) · **I** = inferido · **A** = assumido.

## Resumo para o dono

- **O que entrega:** o operador escolhe o profissional no item da venda, como hoje. Ao finalizar, o sistema calcula a
  comissão pelo percentual do cadastro (serviço ou produto), sobre o valor já com desconto. O dono vê, por mês e por
  profissional, quanto foi gerado, quanto já é devido e quanto foi para a folha. O valor devido entra no DP sozinho,
  como lançamento de comissão do empregado, uma vez só.
- **Parceiro não é comissão.** Profissional com contrato de parceria em vigor (Lei 12.592) recebe cota-parte, pelo nó
  `REPASSE-PARCEIRO` (ainda sem PR). Para ele o sistema não gera comissão.
- **O que a lei decidiu por nós:** devolução, cancelamento pedido pelo cliente e falta de pagamento **não** tiram a
  comissão do empregado (TST, Tema 65). Hoje o código cancela a comissão pendente; isso muda.
- **O que você já decidiu (§8):** a comissão mora em tabela própria com trava no banco (F-CM-1); só a venda lançada por
  engano anula a comissão (F-CM-2); na venda a prazo ela sai por parcela, com a opção "inteira no mês" (F-CM-3).
- **O que não muda:** venda antiga, comissão já gravada, o lançamento contábil da venda, a folha digitada à mão.
- **Tamanho:** 6 PRs (contrato, gerar, cancelar e devolver, folha, por parcela, tela).

## 0. Cabeçalho

| Campo | Conteúdo |
|---|---|
| Item a planejar | Nó novo [`COMISSAO-FUNCIONARIO`](../plano/nos/COMISSAO-FUNCIONARIO.md). Nasce das lacunas `L-20261222-123137-8b6d` (o percentual não é lido) e `L-20261121-193954-e9c8` (a comissão não chega ao DP; F-FOL-6). Nenhum nó de `docs/plano/nos/` cobria comissão (busca por "comiss": só `FIX-ESTOQUE-FINALIZE`, `PES-4` e `TESTE-ACOPLAMENTO-PRESET`, de passagem; V) |
| Autorização | Dono, chat, 22/12/2026, questionário: "Plano agora, código depois (Recomendado)" e, na onda 1, por escrito, "Buscar defeitos e features importantes nos módulos de produto e vendas" (`D-2026-12-22-LIDER-DE-MERCADO.md:22, 69`). A linha 78 da nota diz: "falta de função vira proposta de BRIEF". **Cobre exatamente o item?** Sim: planejar um achado do módulo de vendas. Não cobre código |
| Insumos lidos | Lacunas `8b6d`, `e9c8`, `0208`, `d7ee`, `fb6b`, `ef49`, `a5c1`; dossiê [`clt-466-comissao-parcelada`](../../pesquisas-legais/clt-466-comissao-parcelada/relatorio.md) (§6 escrita nesta sessão); dossiê `parecer-salao-sp-4-pessoas` (D56, D63, D66, D73); [`BE-INCR-VENDA-PARCELADA-brief.md`](BE-INCR-VENDA-PARCELADA-brief.md) (#1743); `PRE-ADR-DINHEIRO` §3.7 e nó `REPASSE-PARCEIRO` em `origin/dev/pre-adr-dinheiro`; [`PRE-ADR-FOLHA-CONTABILIZACAO`](../adr/PRE-ADR-FOLHA-CONTABILIZACAO.md) §7 e F-FOL-6; [`BE-INCR-DP-F2-brief.md`](BE-INCR-DP-F2-brief.md) itens 16 a 19; pesquisa de ERP da rodada (Odoo 20.0 e ERPNext `d227589`); o código da §1 |
| Nós vizinhos | Consome: motor de DynamicTable (só por leitura e por preset), contrato de parceria (`SimplesEntradasService`), títulos da venda a prazo (`VENDA-PARCELADA`), lançamento informado do DP (`PES-4`). É consumido por: motor da folha (F2 PR-5 do `PES-4`), telas do DP (`FE-INCR-DP`), `REPASSE-PARCEIRO` (usa a mesma regra de escolha) |

## 1. O que foi medido (22/12/2026, `a10cf3a37`)

Caminhos a partir de `server/src/`, salvo quando o caminho vem inteiro. `DT/` = `features/dynamicTables/`.

| # | Fato | Onde | Grau |
|---|---|---|---|
| M1 | `serviceCommission` e `productCommission` existem no cadastro do funcionário (percentual, 0 a 100). Nenhum código do servidor os lê | `DT/domain/presets/modules/core/EmployeesModule.ts:26-43`; `git grep -il commission` em `server/src` lista 15 arquivos, nenhum lê os dois campos | V |
| M2 | A comissão só nasce se o item trouxer `commission > 0` (valor em reais). A taxa gravada é comissão ÷ preço unitário: ignora quantidade e desconto | `DT/rules/plugins/sales/commissions.ts:38-40, 49` | V |
| M3 | A tela manda `commission: item.commission ?? undefined`, e o modal não tem o campo | `my-app/features/dashboard/category-views/finance/services/FinanceService.ts:24`; `.../finance/SALES.md:340` | V |
| M4 | Venda cancelada ou devolvida cancela toda comissão que não está `Paid` | `commissions.ts:72-95`; `DT/rules/plugins/SalesPlugin.ts:366, 375` | V |
| M5 | A tabela `commissions` é DynamicTable: `amount` em reais, `rate`, `status` `Pending → Paid \| Cancelled`, imutável depois de `Paid`. Sem unicidade de banco | `DT/domain/presets/modules/finance/CommissionsModule.ts:17-50` | V |
| M6 | O item de venda tem **um** `responsibleEmployeeId` e um `commission` em valor | `.../finance/SalesItemsMixed.ts:33-34`; `DT/domain/presets/fields/number/NumberPresets.ts:135-144` | V |
| M7 | Serviço e produto do catálogo não têm campo que diga se o item comissiona | a busca de M1 não lista `modules/service/ServiceModule.ts` nem `modules/product/ProductModule.ts` | V |
| M8 | As pontes da venda rodam **depois** do commit do motor, no controller, e leem a linha já gravada | `controllers/dynamicTablesController.ts:131-133, 156-166` | V |
| M9 | O contrato de parceria é Prisma, por unidade e profissional, com vigência. A chave do profissional é o mesmo id que o item grava em `responsibleEmployeeId`. Já existe `contratoEmEfeito(scope, profissional, dia)` | `server/prisma/schema.prisma:3506-3533`; `features/accounting/services/SimplesEntradasService.ts:149`; uso em `ReceitaFiscalService.ts:132` | V |
| M10 | Precedente de linha Prisma por item de venda, gravada depois do commit e refeita pelo reprocessamento, com unicidade de banco e sem soft-delete (o estorno vira `status`) | `schema.prisma:3566` (`@@unique([userId, unitId, saleId, itemRef])`), `:3571-3590` | V |
| M11 | `DpLancamento` tem `origem` `MANUAL \| MODULO`, `moduloKey` e `valorCents`. Não tem unicidade. O serviço só grava `MANUAL` | `schema.prisma:4278-4295`; `features/dp/services/DpLancamentoService.ts:70-88` | V |
| M12 | A rubrica `COMISSAO` é informada em valor e vale para as categorias 101 e 103 | `features/dp/models/rubricas/catalogo.ts:134-140`; `features/dp/models/lancamento.ts:23` | V |
| M13 | O lançamento informado exige valor maior que zero e competência dentro do vínculo | `features/dp/models/lancamento.ts:51-66` | V |
| M14 | Já existe o molde "manual + módulo na mesma competência vira pendência, nunca soma" | `features/dp/models/lancamento.ts:75-80` (`conflitosComPonto`) | V |
| M15 | O trabalhador do DP aponta para a linha do funcionário (`employeeRef`). O DP lê o motor por porta; o inverso é proibido | `schema.prisma:4149`; `features/dp/ports/EmployeeRowLookup.ts:1-12` | V |
| M16 | O motor da folha não existe na `main`: nenhum model `DpFolha`. "Chegar à folha" hoje é virar `DpLancamento` | `grep "^model Dp" schema.prisma` (15 models); `docs/plano/nos/PES-4.md` (`estado_detalhe`) | V |
| M17 | As famílias `dp` e `sales` são "só dono" no gate do funcionário | `middleware/tenantMemberGate.ts:80, 94` | V |
| M18 | Cancelar e devolver recebem `tableId`, `saleId` e `reason` opcional, e mudam o status com escrita de sistema | `features/sales/dtos/SalesCancellationDto.ts:12-18`; `features/sales/services/SalesCancellationService.ts:71-95` | V |
| M19 | A configuração por escopo que existe (`AccountingScopeSettings`) é parâmetro governado: com contador ativo, o `PUT` do dono responde 409 e a mudança vira proposta dele. Não serve para uma escolha do dono | `schema.prisma:2607`; `features/accounting/services/AccountingScopeSettingsService.ts:78-90` | V |
| M20 | A carga de desenvolvimento grava comissões à mão (40 % e 10 %) | `my-app/features/dev/seed/SeedService.ts:149-190` | V |
| M21 | A escrita genérica do motor lê a linha fora da transação e regrava o JSON inteiro | lacuna `L-20261222-164242-d7ee` (`DT/services/DynamicTableService.ts:799, 838`) | I (lido na lacuna) |
| M22 | Odoo Community 20.0 não tem comissão. ERPNext: base líquida do desconto, só item marcado, na fatura, vendedores somando 100 % | pesquisa da rodada (`selling_controller.py`, `calculate_commission`, `calculate_contribution`, commit `d227589`) | I (não reabri o commit) |

**O que a lei diz** (dossiê `clt-466-comissao-parcelada`, §1 e §6):

| Ponto | Regra | Fonte | Grau |
|---|---|---|---|
| L1 | A comissão é exigível depois de ultimada a transação. Venda à vista ou no cartão: inteira no mês da venda | CLT art. 466 caput; dossiê §1 | V o texto; I a aplicação ao cartão |
| L2 | Transação em prestações: exigível na proporção de cada liquidação | CLT art. 466 § 1º | V |
| L3 | Falta de pagamento ou cancelamento pelo cliente não autoriza estornar a comissão | TST, IRR Tema 65 (parecer D63) | V |
| L4 | Não se desconta do salário comissão já paga, salvo adiantamento, lei ou convenção | CLT art. 462 | V |
| L5 | A taxa da maquininha não sai da base; com juros, a base inclui os juros | parecer D73 e D66 (Tema 57) | V |
| L6 | Comissão devida depois da saída do empregado continua devida | CLT art. 466 § 2º | V |
| L7 | Cota do profissional-parceiro não é comissão nem salário | Lei 12.592 art. 1º-A (PRE-ADR-DINHEIRO §3.7) | I (lido no PRE-ADR) |

## 2. Desenho

### 2.1 Comissão ou cota-parte: como o sistema escolhe

Para cada item da venda com profissional responsável, nesta ordem:

1. Existe contrato de parceria em efeito para a unidade, o profissional e o dia da venda (`contratoEmEfeito`, M9)?
   **Sim:** não é comissão. O item fica para o `REPASSE-PARCEIRO`. Nada é gerado aqui, para serviço e para produto.
2. O item é de pacote? Não comissiona: o cadastro só tem percentual de serviço e de produto (M1). O serviço prestado
   com saldo de pacote é um item de serviço comum e comissiona pelo preço do item.
3. O serviço ou produto do catálogo está marcado como "não comissiona"? Não gera.
4. Caso contrário, é comissão de funcionário, pela §2.2.

O critério é o contrato, não um campo novo no funcionário. Assim não há dois cadastros para divergir, e a mesma regra
serve ao X14, que já lê o contrato (M9).

### 2.2 Base, taxa e arredondamento

- **Taxa:** `serviceCommission` para item de serviço, `productCommission` para item de produto, lida do funcionário no
  momento da geração e gravada na comissão (não muda depois).
- **Valor digitado no item** (`commission > 0`, M2): continua valendo e ganha da taxa. É o comportamento de hoje para
  quem grava pela API. A tela não manda esse campo.
- **Base:** valor da linha (quantidade × preço, em centavos, `lib/saleLine.ts:53`) menos o desconto do item
  (`discountCents`) menos a parte do desconto do cabeçalho que ainda não está destacada em item. Essa parte é rateada
  na proporção do valor da linha, com o resíduo de centavos na última linha pela ordem do id do item. A taxa do cartão
  não sai da base (L5).
- **Conta:** `comissão = arredonda(base × taxa)`, em centavos inteiros, meio para cima, pelo `lib/decimalMoney`. A
  taxa vira pontos-base (40 % = 4000).
- **Não gera linha:** sem responsável, taxa 0 ou vazia, base 0, item de pacote, item marcado, parceiro.

Exemplo. Venda de R$ 300,00: corte de 200,00 e xampu de 100,00, as duas linhas com a Ana (40 % serviço, 10 % produto).
Desconto de 30,00 no cabeçalho, sem destaque por item.

| Linha | Valor | Desconto rateado | Base | Taxa | Comissão |
|---|---|---|---|---|---|
| Corte | 200,00 | 20,00 | 180,00 | 40 % | 72,00 |
| Xampu | 100,00 | 10,00 | 90,00 | 10 % | 9,00 |
| **Total** | 300,00 | 30,00 | 270,00 | | **81,00** |

Hoje o mesmo caso gera R$ 0,00 (M1, M2).

### 2.3 Onde mora (F-CM-1 a)

- **Prisma, com chave de banco:** `SaleCommission` (uma linha por venda × item × funcionário) e `SaleCommissionDue`
  (uma linha por fato que torna a comissão exigível). Molde: `ReceitaFiscalLinha` (M10).
- **Espelho no DynamicTable:** a tabela `commissions` continua recebendo uma linha por comissão, para a lista genérica
  e os gráficos do preset seguirem funcionando. O espelho não é fonte de valor de folha.
- **Quem escreve:** `SaleCommissionService`, serviço de aplicação em `features/sales/services/`, chamado depois do
  commit (M8) e pelo reprocessamento. O `SalesPlugin` deixa de criar e de cancelar comissão: um escritor só.
- **Nada de Prisma dentro do motor.** O plugin só grava um carimbo na própria venda (§2.4).

### 2.4 Passos, queda entre eles e quem retoma

| # | Passo | Onde | Se cair depois deste passo |
|---|---|---|---|
| 1 | Ao passar de rascunho para `Finalized`, o `SalesPlugin` grava `commissionPolicy = 'v1'` na própria venda | motor, mesma escrita da finalização | a venda tem o carimbo e nenhuma comissão: o reprocessamento gera |
| 2 | `ensureForSale` calcula (§2.1, §2.2) e grava `SaleCommission` + a exigibilidade do dia (§2.5), numa transação | Prisma | comissão gravada, sem espelho e sem lançamento no DP: os passos 3 e 4 são refeitos pelo reprocessamento |
| 3 | Espelho na tabela `commissions` | motor, escrita de sistema | o espelho falta; o valor de folha não depende dele |
| 4 | `DpComissaoService.sincronizar` regrava o `DpLancamento` de comissão do vínculo e da competência com a soma do que é exigível | Prisma (DP) | o lançamento fica defasado até o reprocessamento; a soma é sempre recalculada, nunca somada em cima |

- **Venda antiga não ganha comissão.** Sem o carimbo, o serviço e o reprocessamento ignoram a venda. O carimbo é o
  dado que dura.
- **O serviço nunca regrava a linha da venda.** Assim ele não cai no defeito de M21 (regravar `Finalized` por cima de
  `Returned`).
- **Reprocessamento:** refaz `ensureForSale` para venda carimbada com data nos últimos 45 dias, e para venda carimbada
  com baixa de título nos últimos 45 dias. Fora da janela, o dono usa `POST /api/sales/commissions/reprocess`.
- **Repetição:** as chaves `@@unique` dos dois models fazem a segunda tentativa cair em P2002, tratado como "já existe".
- **Duas finalizações ao mesmo tempo** (lacuna `a5c1`): os dois carimbos são iguais; as duas chamadas do serviço
  disputam a mesma chave e uma perde. O espelho pode duplicar; o reprocessamento apaga o mais novo.

### 2.5 Gerada × exigível

"Gerada" é o valor da §2.2. "Exigível" é a parte que a lei já manda pagar. Só o exigível vai ao DP.

| Venda | Fato | Dia | Valor exigível |
|---|---|---|---|
| À vista, cartão (inclusive parcelado na maquininha), saldo de pacote | venda finalizada (`SALE`) | dia da venda | a comissão inteira (L1) |
| A prazo, com título por parcela (#1743), modo `ON_RECEIPT` | cada baixa de título da venda (`SETTLEMENT`) | dia da baixa | `piso(comissão × baixado acumulado ÷ total da venda)` menos o que já é exigível (L2) |
| A prazo, último título fechado | a mesma baixa | dia da baixa | o que faltar para completar a comissão |
| A prazo, modo `ON_SALE` | venda finalizada | dia da venda | a comissão inteira |

- **Toda baixa conta:** recebimento, retenção, desconto e a baixa sem caixa da devolução (`SALE_REVERSAL`, #1743 §2.4).
  A comissão não diminui porque o cliente não pagou ou devolveu (L3). Com isso a lacuna `fb6b` não nos atinge.
- **Recebimento estornado** (nó `ESTORNO-PAGAMENTO`): o exigível já criado fica (L3, L4). Quando o dinheiro voltar, a
  conta acumulada impede criar de novo: nunca nasce linha negativa.
- **Conta atômica:** ler o que já é exigível e gravar a linha nova acontecem na mesma transação. A soma do exigível
  nunca passa da comissão; passar é erro de programa e aborta a transação.
- **Modo:** `SaleCommissionSettings.dueMode`, uma linha por unidade, em tabela própria (M19); sem linha, vale
  `ON_RECEIPT`. A comissão guarda o modo do dia em que nasceu; trocar o modo vale só para venda nova.

Exemplo a prazo. A venda da §2.2 em 3 títulos de 90,00 (entrada em dezembro, parcelas em janeiro e fevereiro). A
comissão do corte é 72,00.

| Fato | Baixado acumulado | Exigível acumulado | Linha nova | Competência |
|---|---|---|---|---|
| Entrada recebida em 22/12 | 90,00 de 270,00 | 24,00 | 24,00 | 2026-12 |
| Parcela 2 recebida em 20/01 | 180,00 | 48,00 | 24,00 | 2027-01 |
| Venda devolvida em 05/02; parcela 3 baixada sem caixa | 270,00 | 72,00 | 24,00 | 2027-02 |

### 2.6 Cancelar e devolver (F-CM-2 a)

- **Devolução e cancelamento:** a comissão fica como está (L3). O espelho não muda de status.
- **Venda lançada por engano:** o cancelamento aceita `commissionEffect = 'VOID_ENTRY_ERROR'`, com `reason`
  obrigatório. A comissão e as linhas de exigível passam a `VOIDED`, o espelho a `Cancelled`, e o DP é recalculado.
- **Trava:** só vale se toda linha exigível da venda é da competência corrente (mês de hoje no fuso da unidade). Se
  alguma é de mês anterior, a resposta é 400 `COMMISSION_PERIOD_CLOSED` e **nada** muda, nem o status da venda (L4). O
  operador cancela com `KEEP` e resolve com uma pessoa.
- **Ordem:** a trava é conferida antes da troca de status da venda. O passo que pode recusar vem primeiro.
- **Devolução não aceita `VOID_ENTRY_ERROR`:** devolver é o cliente desistindo.

### 2.7 Como chega à folha, uma vez só

1. O DP declara a porta `ComissaoExigivelPort` (molde `EmployeeRowLookup`, M15). O `lib/factory.ts` a implementa sobre
   o repositório de `SaleCommissionDue`. O DP não importa `features/sales`.
2. `DpComissaoService.sincronizar(dono, competências)` soma o exigível `ACTIVE` por funcionário, unidade e competência.
3. Acha o vínculo: trabalhador com `employeeRef` igual, vínculo vivo de categoria 101 ou 103 que cruza a competência,
   de preferência na mesma unidade da venda.
4. Na mesma transação, procura o `DpLancamento` vivo `COMISSAO` com `origem = 'MODULO'` e `moduloKey = 'VENDAS'` daquele
   vínculo e competência. Existe: atualiza o valor para a soma. Não existe: cria. Soma zero: apaga (soft-delete).
5. Cada escrita audita pelos eventos `dp.lancamento.*` que já existem (`DpLancamentoService.ts:25-28`).

| Situação | O que acontece | O que o dono vê |
|---|---|---|
| Um vínculo | lançamento `MODULO` com a soma | "na folha de AAAA-MM" |
| Nenhum trabalhador ou vínculo no DP | nada é lançado | "sem vínculo no DP: pague por fora e marque como paga" |
| Mais de um vínculo vivo, sem desempate pela unidade | nada é lançado | pendência `VINCULO_AMBIGUO` |
| Competência depois do desligamento (L6) | nada é lançado (M13) | pendência `FORA_DO_VINCULO`: pagar em rescisão complementar |
| Já existe comissão `MANUAL` no mesmo vínculo e mês | o `MODULO` é gravado e a função pura acusa `LANCAMENTO_DUPLICADO_COM_VENDA` (molde M14) | pendência; o motor da folha a trata como bloqueante |

O motor da folha (F2 PR-5) já prevê marcar a folha calculada como desatualizada quando um lançamento muda
(`DpLancamentoService.ts:52-53`). Este BRIEF não cria fecho de competência próprio.

### 2.8 Lançamento contábil

**Nenhum.** A comissão do empregado chega ao razão pela folha (`BE-INCR-DP-PONTE-RAZAO-brief.md:248`: provento de
101/103 vai a `SALARIES_EXPENSE`). Não há conta nova nem evento novo. O F-FOL-6 (provisão na venda) segue pendente no
PRE-ADR da folha; a leitura por parcela o reabre, e isso foi à caixa (§12).

## 3. Checklist numerado

Cada item é um commit, com o id no título.

**PR-0 — contrato**

- **CM-0.1** Migração aditiva: models `SaleCommission`, `SaleCommissionDue` e `SaleCommissionSettings` (§4). Prólogo
  defensivo de SQLite.
- **CM-0.2** `server/src/features/sales/models/commissionCalc.ts`: funções puras `commissionBases`, `commissionAmount`
  e `dueTarget` (§2.2, §2.5), em `bigint`. Antes de escrever o rateio, conferir `alocarDescontoFiscal`
  (`features/sales/models/discountAllocation.ts:65`): se servir com peso = valor da linha, reusar.
- **CM-0.3** Presets: `commissionable` (booleano, padrão verdadeiro) em serviço e produto; `commissionPolicy` (texto,
  só leitura) em `sales`. Tabela instalada recebe por `sync-preset`.
- **CM-0.4** DTOs Zod `.strict()` da §4 e o snapshot de shape, inserindo sem reordenar. O DTO do modo
  entra no tipo gerado do `my-app`.

**PR-1 — gerar na venda**

- **CM-1.1** `SalesPlugin`: grava `commissionPolicy = 'v1'` na passagem para `Finalized`; remove as chamadas de
  `materializeCommissions` e `cancelCommissionsForSale` e apaga `sales/commissions.ts` com os testes dele.
- **CM-1.2** Portas de leitura do motor, implementadas no `lib/factory.ts`: taxa do funcionário e marca `commissionable`
  do catálogo. Para os itens, reusar `loadSaleRevenueLines` (`features/accounting/services/bridges/saleItems.ts:253`);
  faltando campo, estender o leitor, não criar outro.
- **CM-1.3** `SaleCommissionRepository` (+ interface) e `SaleCommissionService.ensureForSale(scope, saleId)`: regra da
  §2.1 com `contratoEmEfeito`, cálculo, gravação de `SaleCommission` e da linha `SALE` na mesma transação. Nesta fase
  toda comissão nasce com `dueMode = 'ON_SALE'`.
- **CM-1.4** Espelho em `commissions` por escrita de sistema, com "garante por (`saleId`, `saleItemId`,
  `employeeId`)". Sem a tabela instalada, pula o espelho e segue.
- **CM-1.5** Chamada depois do commit em todo caminho que finaliza venda: criação e atualização
  (`dynamicTablesController.ts:131-133, 163-166`), restauração de versão (`dynamicTableVersionsController.ts`) e
  registro de pagamento que finaliza. Enumerar os caminhos no PR. Falha não derruba a venda: registra e segue.
- **CM-1.6** Reprocessamento (§2.4) no job que já refaz as pontes da venda, e `POST /api/sales/commissions/reprocess`.
- **CM-1.7** A carga de desenvolvimento para de gravar comissão à mão (M20).

**PR-2 — cancelar e devolver**

- **CM-2.1** `CancelSaleSchema` ganha `commissionEffect` (§4). `ReturnSaleSchema` deixa de ser o mesmo objeto e não
  aceita o campo.
- **CM-2.2** `SaleCommissionService.voidForSale`: trava da §2.6 e escrita de `VOIDED`, na mesma transação.
  `SalesCancellationService` chama a trava **antes** de trocar o status.
- **CM-2.3** Evento de auditoria `sales.commission.voided` (ids, competência e motivo; sem valor em claro), com entrada
  na allowlist do `auditCanonical.ts` na mesma mudança.
- **CM-2.4** Espelho: `Cancelled` quando `VOIDED`. Espelho `Paid` não muda (M5) e vira pendência `PAGA_E_ANULADA`.

**PR-3 — folha**

- **CM-3.1** Porta `ComissaoExigivelPort` em `features/dp/ports/` e a implementação no `lib/factory.ts`.
- **CM-3.2** Função pura `conflitosComComissaoDeVenda` em `features/dp/models/lancamento.ts` e a constante
  `MODULO_KEY_VENDAS`.
- **CM-3.3** `DpComissaoService.sincronizar` (§2.7), com a busca e a escrita do `DpLancamento` na mesma transação, e os
  métodos novos no `DpLancamentoRepository` e no `DpVinculoRepository` (vínculos vivos por `employeeRef`).
- **CM-3.4** `SaleCommissionService` chama `sincronizar` depois de gravar ou anular exigível; o reprocessamento também.
- **CM-3.5** `GET /api/dp/comissoes?competencia=AAAA-MM`: a memória por funcionário (total, vínculo, lançamento,
  situação da §2.7). Rota registrada em `routes/dp.ts` e em `routes/docs/dp.paths.ts`, com o guarda de contagem de
  caminhos do OpenAPI.
- **CM-3.6** `PATCH` e `DELETE` de lançamento com `origem = 'MODULO'` respondem 409 `DP_LANCAMENTO_DE_MODULO`.

**PR-4 — exigível por parcela** (depende do código do #1743)

- **CM-4.1** `ensureForSale` passa a gravar o modo da configuração. Venda a prazo em `ON_RECEIPT` não ganha linha
  `SALE`.
- **CM-4.2** `SaleCommissionService.applySettlement(scope, saleId, receiptId)`: conta da §2.5 na mesma transação.
- **CM-4.3** Chamada depois do commit de todo recibo de título com `originType = 'SALE'`, inclusive o `SALE_REVERSAL`
  e o recibo da entrada, e no reprocessamento.
- **CM-4.4** `GET` e `PUT /api/sales/commission-settings` (só dono): leem e gravam `dueMode`, com ou sem contador ativo.

**PR-5 — tela**

- **CM-5.1** `GET /api/sales/commissions?month=&unitId=&employeeId=&page=` (§4) e o serviço de leitura.
- **CM-5.2** Painel "Comissões" na área financeira: por mês e profissional, colunas Gerada, Devida no mês, A vencer,
  Na folha, com as situações da §2.7; abre a lista das vendas de cada linha.
- **CM-5.3** Seletor "Comissão da venda a prazo: por parcela recebida / inteira no mês da venda", com o aviso: "Se o
  contrato do funcionário diz outra coisa, vale o contrato (CLT, art. 468)".
- **CM-5.4** No cancelamento de venda com comissão, a caixa "Esta venda foi lançada por engano" com motivo obrigatório,
  e a mensagem do 400 `COMMISSION_PERIOD_CLOSED`.
- **CM-5.5** Quatro estados (vazio, carregando, erro com "tentar de novo", sem permissão), 375 px, só teclado, chaves
  em pt e en no mesmo PR.

## 4. Contratos (esboço em Zod e Prisma)

```prisma
model SaleCommission {
  id          String   @id @default(cuid())
  userId      String   // dono
  unitId      String
  saleId      String
  itemRef     String   // id da linha de saleItems
  employeeRef String   // id da linha de employees
  saleDay     String   // YYYY-MM-DD, o dia escrito na venda
  itemKind    String   // Service | Product
  baseCents   BigInt
  rateBp      Int      // 0..10000
  amountCents BigInt   // > 0
  source      String   // EMPLOYEE_RATE | ITEM_VALUE
  dueMode     String   // ON_SALE | ON_RECEIPT (o modo do dia em que nasceu)
  status      String   @default("ACTIVE") // ACTIVE | VOIDED
  voidReason  String?
  voidedAt    DateTime?
  voidedById  String?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  dues        SaleCommissionDue[]
  @@unique([userId, unitId, saleId, itemRef, employeeRef])
  @@index([userId, unitId, saleDay])
}

model SaleCommissionSettings { // sem linha = ON_RECEIPT
  id          String   @id @default(cuid())
  userId      String
  unitId      String
  dueMode     String   // ON_SALE | ON_RECEIPT
  updatedById String
  updatedAt   DateTime @updatedAt
  @@unique([userId, unitId])
}

model SaleCommissionDue {
  id           String   @id @default(cuid())
  commissionId String
  commission   SaleCommission @relation(fields: [commissionId], references: [id], onDelete: Restrict)
  userId       String
  unitId       String
  employeeRef  String
  event        String   // SALE | SETTLEMENT
  eventRef     String   // saleId | id do recibo
  day          String   // YYYY-MM-DD
  competencia  String   // AAAA-MM do dia
  amountCents  BigInt   // > 0
  status       String   @default("ACTIVE") // ACTIVE | VOIDED
  createdAt    DateTime @default(now())
  @@unique([commissionId, event, eventRef])
  @@index([userId, competencia, employeeRef])
}
```

```ts
export const COMMISSION_DUE_MODES = ['ON_RECEIPT', 'ON_SALE'] as const;

// POST /api/sales/cancel — acrescenta
export const CancelSaleSchema = z.object({
  tableId: z.string().min(1),
  saleId: z.string().min(1),
  reason: z.string().max(500).optional(),
  commissionEffect: z.enum(['KEEP', 'VOID_ENTRY_ERROR']).default('KEEP'),
}).strict().refine((v) => v.commissionEffect === 'KEEP' || (v.reason ?? '').trim().length > 0,
  { path: ['reason'], message: 'reason é obrigatório quando a venda foi lançada por engano' });

// GET /api/sales/commissions
export const ListCommissionsQuery = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  unitId: z.string().min(1).optional(),
  employeeId: z.string().min(1).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
}).strict();

export const CommissionRowSchema = z.object({
  employeeRef: z.string(), employeeName: z.string().nullable(), unitId: z.string(),
  generatedCents: z.string(),   // nascida no mês (saleDay)
  dueCents: z.string(),         // exigível no mês (competencia)
  notYetDueCents: z.string(),   // gerada até o mês e ainda não exigível
  payroll: z.enum(['LANCADA', 'SEM_VINCULO', 'VINCULO_AMBIGUO', 'FORA_DO_VINCULO', 'CONFLITO_MANUAL']),
  lancamentoId: z.string().nullable(),
}).strict();

// POST /api/sales/commissions/reprocess
export const ReprocessCommissionsSchema = z.object({
  unitId: z.string().min(1),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
}).strict(); // resposta: { vendas: number, criadas: number, jaExistiam: number }

// GET /api/dp/comissoes?competencia=AAAA-MM
export const DpComissaoItemSchema = z.object({
  employeeRef: z.string(), unitId: z.string(), totalCents: z.string(),
  vinculoId: z.string().nullable(), lancamentoId: z.string().nullable(),
  situacao: z.enum(['LANCADA', 'SEM_VINCULO', 'VINCULO_AMBIGUO', 'FORA_DO_VINCULO', 'CONFLITO_MANUAL']),
}).strict();
```

Dinheiro sai como texto em centavos, como no DP (`DpLancamentoService.ts:34`). Datas `from` e `to` passam também por
validação de calendário (regex não valida 31/02).

### Bordas

| Borda | Resposta |
|---|---|
| Dado antigo | Venda sem `commissionPolicy`: nada é gerado, nunca. Linha antiga de `commissions`: fica como está, aparece no painel como "antiga", não vai ao DP. Unidade sem linha em `SaleCommissionSettings` lê o padrão |
| Repetição | `ensureForSale`, `applySettlement` e `sincronizar` chamados duas vezes: mesmas linhas, mesmo valor. `reprocess` duas vezes: a segunda responde `criadas: 0` |
| Concorrência | Duas chamadas ao mesmo tempo para a mesma venda ou o mesmo recibo: uma grava, a outra cai em P2002 e lê o que existe. Duas baixas diferentes ao mesmo tempo: a segunda lê o exigível já gravado pela primeira, na transação. Resto de execução anterior: o reprocessamento completa, nunca duplica |
| Uso errado | `month` ou `competencia` fora do formato: 400. `saleId` de outro dono ou unidade: 404. `commissionEffect = 'VOID_ENTRY_ERROR'` sem `reason`: 400. `from > to` ou janela maior que 366 dias: 400 `INVALID_RANGE`. Editar lançamento `MODULO`: 409 |
| Quem pode | Dono da conta, pelo `AccountingScope`. Funcionário: 403 `MEMBER_ROUTE_NOT_ENABLED` (M17); nenhuma rota abre para ele. Erro de negócio com sessão válida é 400 ou 409, nunca 401 |
| Contagem | Exigível acumulado por comissão: conta todas as linhas `ACTIVE`; nunca recomeça; nunca passa de `amountCents` |
| Limite que recusa × impresso | Recusam: `COMMISSION_PERIOD_CLOSED`, janela do `reprocess`, `pageSize > 100`. Só impressos: as pendências da §2.7 (o motor da folha é quem bloqueia) |
| Efeito ao lado | `SaleCommissionService` escreve os dois models e o espelho. `DpComissaoService` escreve o `DpLancamento`. O `SalesPlugin` escreve só o carimbo. Ninguém mais escreve |
| Formato gravado | Espelho: `amount` em reais com 2 casas e `rate` em percentual com 2 casas, como o módulo pede (M5). `moduloKey = 'VENDAS'`. `competencia` `AAAA-MM`; `day` `YYYY-MM-DD` |

## 5. Testes-guarda que falhariam hoje

1. Venda pela tela com profissional de 40 % gera 0 comissões (M1 a M3): `ensureForSale` espera 72,00 no caso da §2.2.
2. Item com quantidade 2 e desconto: a taxa gravada sai errada (M2).
3. Devolução de venda finalizada cancela a comissão pendente (M4): o esperado é mantê-la (L3).
4. Venda finalizada com empregado CLT cadastrado no DP não cria nenhum `DpLancamento` (M11).
5. Profissional com contrato de parceria em vigor e `commission` digitado no item ganha comissão (M2): o esperado é 0.

## Critérios de aceite (DoR)

1. **Dado** a venda da §2.2 em rascunho, com a Ana a 40 % e 10 % e sem contrato de parceria, **quando** ela é
   finalizada, **então** existem 2 comissões `ACTIVE` de 72,00 e 9,00, 2 linhas exigíveis `SALE` no dia da venda e 2
   linhas no espelho — *Verificação:* `*.acceptance.test.ts`
2. **Dado** essa venda e a Ana com vínculo 101 vivo no DP, **quando** a sincronização roda, **então** existe 1
   `DpLancamento` `COMISSAO`, `origem = 'MODULO'`, `moduloKey = 'VENDAS'`, de 8100 centavos na competência da venda —
   *Verificação:* `*.integration.test.ts`
3. **Dado** o critério 2, **quando** a ponte, o reprocessamento e a sincronização rodam de novo, **então** o número de
   comissões, de linhas exigíveis e de lançamentos não muda e o valor continua 8100 (repetição) — *Verificação:* `*.integration.test.ts`
4. **Dado** um profissional com contrato de parceria em efeito no dia da venda, **quando** a venda é finalizada,
   **então** nenhuma comissão nasce para ele, mesmo com `commission` digitado no item — *Verificação:* `*.integration.test.ts`
5. **Dado** uma venda finalizada antes desta entrega (sem `commissionPolicy`), **quando** o reprocessamento roda,
   **então** nenhuma comissão é criada para ela (dado antigo) — *Verificação:* `*.integration.test.ts`
6. **Dado** uma venda com comissão, **quando** ela é devolvida, ou cancelada com `commissionEffect = 'KEEP'`, **então**
   a comissão segue `ACTIVE`, o exigível não muda e o lançamento do DP não muda — *Verificação:* `*.integration.test.ts`
7. **Dado** uma venda com exigível só na competência corrente, **quando** é cancelada com `VOID_ENTRY_ERROR` e motivo,
   **então** a comissão e o exigível ficam `VOIDED`, o lançamento do DP cai pelo mesmo valor (ou é apagado se zerar) e
   a auditoria tem `sales.commission.voided` — *Verificação:* `*.integration.test.ts`
8. **Dado** uma venda com exigível em competência anterior, **quando** se pede o cancelamento com `VOID_ENTRY_ERROR`,
   **então** a resposta é 400 `COMMISSION_PERIOD_CLOSED` e o status da venda, a comissão e o DP não mudam —
   *Verificação:* `*.integration.test.ts`
9. **Dado** que a gravação do `DpLancamento` falha (falha externa simulada no repositório do DP), **quando** a venda é
   finalizada, **então** a venda fica `Finalized`, a comissão fica gravada e o reprocessamento seguinte cria o
   lançamento uma vez — *Verificação:* `*.integration.test.ts`
10. **Dado** duas chamadas simultâneas de `ensureForSale` para a mesma venda, **quando** as duas terminam, **então**
    existe 1 comissão por item e 1 linha `SALE` por comissão — *Verificação:* `*.integration.test.ts`
11. **Dado** a venda a prazo da §2.5 em `ON_RECEIPT`, **quando** a entrada, a parcela 2 e a baixa sem caixa da parcela
    3 acontecem, **então** as linhas exigíveis da comissão do corte são 24,00 em 2026-12, 24,00 em 2027-01 e 24,00 em
    2027-02, e a soma é 72,00 — *Verificação:* `*.acceptance.test.ts`
12. **Dado** duas baixas de títulos diferentes da mesma venda ao mesmo tempo, **quando** as duas terminam, **então** a
    soma do exigível é igual ao alvo da conta acumulada e não passa da comissão — *Verificação:* `*.integration.test.ts`
13. **Dado** um recebimento estornado e depois recebido de novo, **quando** os dois recibos são processados, **então**
    nenhuma linha exigível é negativa e a soma não passa da comissão — *Verificação:* `*.integration.test.ts`
14. **Dado** um funcionário sem trabalhador no DP, **quando** a sincronização roda, **então** nenhum lançamento é
    criado e `GET /api/dp/comissoes` devolve `SEM_VINCULO` com o total (vazio do lado do DP) — *Verificação:* `*.integration.test.ts`
15. **Dado** uma comissão `MANUAL` no mesmo vínculo e competência, **quando** a sincronização roda, **então** o
    `MODULO` é gravado, a situação é `CONFLITO_MANUAL` e nada é somado ao lançamento manual — *Verificação:* `*.test.ts`
16. **Dado** uma venda ou um lançamento de outra unidade ou de outro dono, **quando** se chama qualquer rota nova com
    o id dela, **então** a resposta é 404 e nenhum dado sai (multiunidade) — *Verificação:* `*.integration.test.ts`
17. **Dado** um funcionário autenticado, **quando** chama qualquer rota nova, **então** recebe 403
    `MEMBER_ROUTE_NOT_ENABLED` e nunca 401 (permissão) — *Verificação:* `*.test.ts`
18. **Dado** um lançamento `MODULO` de comissão, **quando** alguém tenta editá-lo ou apagá-lo pela rota do DP,
    **então** recebe 409 `DP_LANCAMENTO_DE_MODULO` — *Verificação:* `*.integration.test.ts`
19. **Dado** uma unidade com contador ativo, **quando** o dono troca o modo para `ON_SALE`, **então** recebe 200, a venda
    seguinte nasce em `ON_SALE` e a comissão já gravada não muda — *Verificação:* `*.integration.test.ts`

- [ ] `commissionBases` com desconto de cabeçalho de 0,01 em 3 linhas iguais: a soma das bases é o total menos 0,01 e o centavo sai da última linha — *Verificação:* `*.test.ts`
- [ ] Item de pacote, item com `commissionable = false`, taxa vazia e base zero não geram comissão — *Verificação:* `*.test.ts`
- [ ] Painel sem comissão no mês mostra o texto de vazio; carregando mostra esqueleto; erro mostra "tentar de novo"; 403 mostra "sem permissão" — *Verificação:* `vitest`
- [ ] A 375 px o painel não tem rolagem horizontal e todo controle tem alvo de toque de pelo menos 24 × 24 px (WCAG 2.2 AA, 2.5.8) — *Verificação:* `runbook-tela`
- [ ] Só com teclado dá para trocar o mês, abrir as vendas de um profissional e trocar o modo da venda a prazo — *Verificação:* `vitest`
- [ ] No cancelamento, marcar "lançada por engano" sem motivo mantém o botão desabilitado e mostra o texto do campo — *Verificação:* `vitest`
- [ ] Toda chave nova existe em pt e em en — *Verificação:* `vitest`

- [ ] **Não funcional:** `GET /api/sales/commissions` responde com p95 ≤ 500 ms no servidor, medido com 50 mil lançamentos e 20 mil comissões no tenant (alvo "Desempenho, lista" do destino §14) — *Verificação:* `*.integration.test.ts`
- [ ] **Não funcional:** diferença entre `Σ SaleCommissionDue ACTIVE` de um vínculo e competência e o `valorCents` do `DpLancamento` `MODULO` = 0 centavo depois de cada passo dos critérios 1 a 13 (alvo "Exatidão monetária" do destino §14) — *Verificação:* `*.integration.test.ts`
- [ ] **Não funcional:** 0 comissão duplicada em 100 execuções do critério 10, garantido pelo `@@unique` (alvo "Integridade" do destino §14) — *Verificação:* `*.integration.test.ts`

## Fora de escopo

- Cota-parte do profissional-parceiro, repasse e retenção (`REPASSE-PARCEIRO`).
- Mais de um profissional no mesmo item, somando 100 % (o item tem um responsável só, M6; foi à caixa).
- Comissão de produto vendido por parceiro (foi à caixa).
- Comissão na venda do pacote. Gorjeta (F-RR-7).
- Lançamento contábil da comissão e provisão na venda (F-FOL-6).
- DSR sobre comissão, hora extra do comissionista e complemento até o mínimo: são do motor da folha (F2 itens 38 e 12).
- Meta, faixa progressiva, comissão por categoria de serviço e comissão sobre recebido líquido de taxa.
- Funcionário ver a própria comissão (rota fechada; foi à caixa). Prévia da comissão no modal da venda.
- Pagamento da comissão (`DP-PAG`) e marcar o espelho como `Paid` sozinho.
- Juros na venda a prazo (a base passaria a incluir os juros, L5).
- Migração de venda ou de comissão antiga.

## 6. Fases, e o que a revisão deve conseguir provar

| PR | Itens | Prova | Invariantes | Handoff |
|---|---|---|---|---|
| **PR-0** | CM-0.1 a 0.4 | `npx jest src/features/sales/models/__tests__/commissionCalc.test.ts --selectProjects unit`; `npx tsc --noEmit`; migração aplicada num banco com dado | nenhuma tabela existente muda de forma; snapshot de DTO sem reordenar; função pura sem `number` em dinheiro | fecha com a migração e o teste puro verdes |
| **PR-1** | CM-1.1 a 1.7 | integração dos critérios 1, 3 (sem DP), 4, 5 e 10, com `--runInBand`; `npm run check:arch` | um escritor de comissão; nada de `features/sales` ou Prisma importado por `features/dynamicTables/**`; o serviço não regrava a linha da venda; venda sem carimbo intocada | fecha antes de cancelar |
| **PR-2** | CM-2.1 a 2.4 | integração dos critérios 6, 7 (sem DP) e 8 | nenhum efeito antes da trava; devolução nunca anula; `Paid` no espelho não muda | fecha com a auditoria na allowlist |
| **PR-3** | CM-3.1 a 3.6 | integração dos critérios 2, 3, 7, 9, 14, 15, 16, 17 e 18; `npm run check:arch` | `features/dp` não importa `features/sales`; `Σ exigível = valorCents` do lançamento; lançamento `MANUAL` nunca é alterado | fecha a entrega da venda à vista |
| **PR-4** | CM-4.1 a 4.4 | integração dos critérios 11, 12 e 13 | soma do exigível ≤ comissão; nenhuma linha negativa; comissão nascida antes mantém o `dueMode` | sessão curta; só depois do #1743 em código |
| **PR-5** | CM-5.1 a 5.5 | `npx vitest run` nos testes do painel e do cancelamento; build de produção | paridade pt/en; nenhuma rota aberta ao funcionário | fecha a entrega |

Todos saem da `main` e voltam para ela. Nenhum precisa de `integration/*`. O PR-1 sozinho deixa a comissão gerada e
visível na tabela `commissions`; o PR-3 sozinho não lança nada enquanto não houver exigível. PR-0 a PR-4:
`revisor-independente` obrigatório (dinheiro e lei trabalhista).

### Fichas

| Campo | PR-0 | PR-1 | PR-2 | PR-3 | PR-4 | PR-5 |
|---|---|---|---|---|---|---|
| Branch | `dev/cm-0-contrato` | `dev/cm-1-gerar` | `dev/cm-2-cancelar` | `dev/cm-3-folha` | `dev/cm-4-parcela` | `dev/cm-5-tela` |
| Destino | `main` | `main` | `main` | `main` | `main` | `main` |
| Sobreposição | quem mexer em `schema.prisma` (motor da folha, #1743 PR-0) | `SalesPlugin.ts` e controllers da venda: #1743 PR-1, lote da onda 1 (`a5c1`) | `SalesCancellationService`: #1743 PR-2, #1737 | `features/dp/**`: F2 PR-3 a PR-5 do `PES-4`; `lib/factory.ts` | `ReceivableService` e controller do recibo: #1743, `PAGAMENTO-MISTO` | área financeira do `my-app`: #1743 PR-4 |
| Dependências | nenhuma | PR-0 | PR-1 | PR-1 | PR-1; #1743 PR-1 e PR-2 em código | PR-2, PR-3; PR-4 para o seletor |
| Tamanho | cerca de 11 arquivos, 450 linhas | 15 arquivos, cerca de 800 linhas | cerca de 8 arquivos, 350 linhas | cerca de 13 arquivos, 650 linhas | cerca de 7 arquivos, 350 linhas | cerca de 13 arquivos, 700 linhas |
| Aprovação | revisor (migração em dinheiro) | revisor | revisor (lei) | revisor (folha) | revisor (lei) | verde |
| Depois de pronto | rodar a migração; nada visível | `sync-preset` de `sales`, serviço e produto; venda nova com profissional gera comissão | cancelar e devolver mantêm a comissão | o exigível aparece no DP como lançamento | venda a prazo passa a liberar por parcela | o dono vê o painel |
| Se der errado | `git revert`; tabelas vazias ficam | `git revert`; comissões gravadas ficam, sem efeito; o plugin antigo volta | `git revert`; anulações feitas ficam | `git revert`; apagar à mão os lançamentos `MODULO`/`VENDAS` pela consulta do runbook do PR | `git revert`; exigível já criado fica | `git revert` |

## 7. Dado que já existe e como reverter

- Venda antiga: sem carimbo, nunca ganha comissão. Nada é reescrito.
- Linha antiga de `commissions`: fica como está. Não vira `SaleCommission`, não vai ao DP.
- Lançamento `MANUAL` de comissão no DP: nunca é tocado. Se coincidir com o automático, aparece a pendência.
- Reverter o código não apaga comissão, exigível nem lançamento. Os lançamentos `MODULO` de `VENDAS` continuam na
  folha; para tirá-los, o PR-3 traz no corpo a consulta que os lista por competência.

## 8. Forks

Os três foram respondidos pelo dono em 22/12/2026 (`D-2026-12-22-RESPOSTAS-DOS-BRIEFS`). O BRIEF já estava escrito na opção (a) de cada um.

### F-CM-1 — onde mora a comissão calculada (arquitetura) — **RATIFICADO: (a)**

Fala do dono, em pergunta que juntava três recomendações: "Aceitar as 3 (Recomendado)".

| Opção | O que é | Custo real |
|---|---|---|
| **(a) Prisma, com espelho no DynamicTable (recomendada)** | §2.3 | 2 models e 1 migração; dois lugares com o mesmo número (o espelho pode atrasar ou duplicar, sem efeito na folha) |
| (b) Só DynamicTable, e o DP lê por porta | o plugin ou um serviço grava só em `commissions` | sem migração e sem model. Mas: dinheiro em real com ponto flutuante, sem unicidade de banco (M5), a linha exigível por parcela teria de caber em JSON, e a finalização dupla (`a5c1`) dobraria a folha |
| (c) Só Prisma, sem espelho | a tabela `commissions` vira só manual | um lugar só. Mas a lista e os gráficos do preset param de mostrar comissão nova, e quem já usa a tabela perde a continuidade |

Evidência para (a): a tabela STOP do `CLAUDE.md` manda para Prisma o que "a lei desenha igual para todos" com
imutabilidade (L1 a L4); o destino §14 pede "constraint de banco para idempotência"; o precedente é M10. Contra:
`PRE-ADR-DINHEIRO` (ainda fora da `main`) diz "venda, comissão, cadastro de funcionário: DynamicTable (como hoje)".
Por isso é fork, e não escolha de rotina. O percentual e a marca do catálogo continuam no DynamicTable nas três.

### F-CM-2 — venda cancelada e a comissão (lei) — **RATIFICADO: (a)**

Fala do dono: "Anular só o engano (Recomendado)".

| Opção | O que é | Custo real |
|---|---|---|
| **(a) Mantém; anula só venda lançada por engano, com motivo e antes de o mês virar (recomendada)** | §2.6 | um campo no cancelamento e uma trava; a exceção é leitura da sessão, não texto de lei |
| (b) Cancela a comissão pendente, como hoje | M4 | nenhum código. Contraria o Tema 65 quando o cliente é quem desiste; risco de ação trabalhista |
| (c) Mantém sempre, sem exceção | a mais segura para o empregado | venda digitada errada paga comissão indevida, e o art. 462 dificulta descontar depois |

A parte "mantém na devolução e no cancelamento pelo cliente" não é fork: é o Tema 65 (L3).

### F-CM-3 — comissão da venda a prazo: quando é devida (lei) — **RATIFICADO: (a)**

Fala do dono: "Por parcela, com opção (Recomendado)".

| Opção | O que é | Custo real |
|---|---|---|
| **(a) Por parcela recebida como padrão, com a opção "inteira no mês da venda" por unidade (recomendada)** | §2.5 | uma coluna, um seletor e o PR-4. Risco: contrato ou costume que já paga tudo no mês não muda sem acordo (CLT art. 468); o seletor avisa |
| (b) Sempre inteira no mês da venda | a mais segura no trabalhista | sem PR-4. O salão adianta comissão de venda não recebida e não pode estornar (L3) |
| (c) Sempre por parcela, sem opção | texto do art. 466 § 1º | sem seletor. Quem já paga tudo no mês não consegue manter a prática dentro do sistema |

Não há tese vinculante do TST sobre salão com crediário próprio (dossiê §6.1). A mais segura é (b). A recomendada é
(a) porque segue o texto da lei e deixa a (b) a um clique.

### Fork herdado, não decidido aqui

**F-FOL-6** (`PRE-ADR-FOLHA-CONTABILIZACAO.md:352-360`, PENDENTE): provisionar a comissão na venda ou reconhecer só
pela folha. O próprio PRE-ADR diz que a leitura por parcela faz a provisão "voltar a ser candidata". Este BRIEF não
lança nada; a coluna "A vencer" do painel dá o número para quem quiser provisionar à mão.

## 9. Pendente de validação externa

- **P-CM-1 (advogado trabalhista, só se o dono quiser):** o padrão por parcela vale para funcionário já contratado
  sem aditivo? A pergunta exata está no dossiê (§4 A1 e §6.1). Não trava: a opção (b) do F-CM-3 está a um clique.
- **P-CM-2 (contador):** comissão exigível depois do desligamento entra em rescisão complementar com que rubrica? Não
  trava: o sistema só mostra a pendência `FORA_DO_VINCULO`.

## 10. Insumos ausentes

- Código da venda a prazo (#1743 é só BRIEF). Os nomes `originType`, `originRef`, `SALE_REVERSAL` e `paymentCondition`
  vêm do BRIEF, não de código. O PR-4 confere os nomes reais antes de começar.
- BRIEF do `ESTORNO-PAGAMENTO` (a branch `dev/brief-estorno-pagamento` não existe no remoto). O critério 13 cobre o
  efeito pelo lado da comissão.
- Motor da folha (F2 PR-3 a PR-5). A pendência bloqueante é consumida lá; aqui ela é só devolvida.

## 11. Escolhas tomadas (rotina; leitura da sessão, não fala do dono)

1. O critério "parceiro" é o contrato em efeito no dia da venda, não um campo novo no funcionário.
2. Item de pacote não comissiona, porque o cadastro não tem percentual para ele.
3. O valor digitado no item continua ganhando da taxa (compatibilidade com quem grava pela API).
4. Toda baixa de título conta como liquidação, inclusive desconto e baixa sem caixa.
5. Janela de 45 dias no reprocessamento: cobre um mês inteiro mais 15 dias de atraso.
6. Enquanto o PR-4 não entra, venda a prazo libera a comissão inteira no mês (mais favorável ao empregado).
7. Sem fecho de competência próprio: vale o mecanismo do motor da folha. A trava do F-CM-2 usa o mês corrente.
8. Vínculo: mesma unidade primeiro; depois o único vínculo vivo; senão pendência.
9. Sem soft-delete nos dois models: o desfazer é `status`, como em M10.
10. Ativa para toda venda nova a partir da entrega, sem chave de liga e desliga: quem não tem percentual não gera nada.

## 12. Achados fora de escopo (na caixa)

| Id | O que é |
|---|---|
| `L-20261222-170949-5986` | Dividir a comissão de um item entre profissionais (regra já decidida pelos ERPs: soma 100 %) |
| `L-20261222-170949-ed6f` | Profissional-parceiro que vende produto: nem cota-parte nem comissão |
| `L-20261222-170950-388e` | Funcionário não vê a própria comissão |
| `L-20261222-170950-f2c1` | F-FOL-6 reaberto: comissão gerada e ainda não exigível fica fora do balanço |

As três observações do revisor do #1743 valem para quem lê o estado da venda: `d7ee` (por isso o serviço não regrava a
venda, §2.4), `fb6b` (por isso toda baixa conta, §2.5) e `ef49` (não nos atinge: não lemos o razão).

## 13. Dependências de merge

- #1743 PR-1 e PR-2 (código) · antes do PR-4 · não há título de origem venda para ler.
- #1743 PR-0 (`schema.prisma`) · antes ou depois do PR-0, nunca junto · conflito de migração.
- F2 PR-5 do `PES-4` · logo depois do PR-3 · a pendência `LANCAMENTO_DUPLICADO_COM_VENDA` não bloqueia a folha.
- `REPASSE-PARCEIRO` · depois do PR-1 · sem ordem obrigatória; ele reusa a regra da §2.1.

## 14. Write-set

| PR | Arquivos |
|---|---|
| PR-0 | `server/prisma/migrations/**`, `server/src/features/sales/models/commissionCalc.ts` (+ teste), `server/src/features/sales/dtos/**`, `server/src/features/dynamicTables/domain/presets/modules/{service,product,finance}/**`, snapshots de DTO, `my-app/types/contracts/**` |
| PR-1 | `server/src/features/dynamicTables/rules/plugins/SalesPlugin.ts`, `.../plugins/sales/commissions.ts` (apagado), `server/src/features/sales/{services,repositories,ports}/**`, `server/src/controllers/dynamicTablesController.ts`, `server/src/controllers/dynamicTableVersionsController.ts`, `server/src/controllers/salesCommissionsController.ts`, `server/src/routes/sales.ts`, `server/src/jobs/accountingSyncReconcile.job.ts`, `my-app/features/dev/seed/**` |
| PR-2 | `server/src/features/sales/dtos/SalesCancellationDto.ts`, `server/src/features/sales/services/{SalesCancellationService,SaleCommissionService}.ts`, `server/src/features/accounting/domain/audit/auditCanonical.ts` |
| PR-3 | `server/src/features/dp/{ports,models,services,repositories,dtos}/**`, `server/src/controllers/dp*Controller.ts`, `server/src/routes/dp.ts` |
| PR-4 | `server/src/features/sales/services/SaleCommissionService.ts`, `server/src/features/accounting/services/ReceivableService.ts` ou o controller do recibo, `server/src/controllers/salesCommissionsController.ts`, `server/src/features/sales/repositories/**` |
| PR-5 | `my-app/features/dashboard/category-views/finance/**`, `my-app/lib/services/**`, `my-app/public/locales/**`, `server/src/features/sales/services/SaleCommissionQueryService.ts`, `server/src/controllers/salesCommissionsController.ts` |

**Registros (PAR-001):** `server/prisma/schema.prisma`, `server/src/lib/factory.ts`, `server/src/routes/docs/sales.paths.ts`,
`server/src/routes/docs/dp.paths.ts`.

## 15. Frase de `executa`

> Executa o BRIEF `docs/accounting/BE-INCR-COMISSAO-FUNCIONARIO-brief.md` inteiro, PR-0 a PR-5, com F-CM-1 (a),
> F-CM-2 (a) e F-CM-3 (a). O PR-4 espera o código da venda parcelada.

## 16. OPS-001

1. **Objetivo sob a letra:** o percentual do cadastro gera comissão na venda da tela, o dono vê, e o valor chega à
   folha uma vez. As §2.2, §2.7 e os critérios 1 a 3 cobrem os três.
2. **Graus:** cada fato da §1 tem grau. O que não li: o commit do ERPNext (M22), o código de M21, os nomes da venda a
   prazo (§10), o caminho exato dos arquivos de tradução do `my-app` (A).
3. **Caso adversarial tentado:** venda a prazo devolvida com parcela em aberto. A primeira versão da conta deixava a
   comissão presa para sempre, porque só contava recebimento em dinheiro. Corrigido: toda baixa conta (§2.5).
4. **Checagem que teria falhado:** "nenhum código lê o percentual" foi refeita com `git grep -il commission` em
   `server/src` e no `my-app`; só a definição e a carga de desenvolvimento aparecem.
5. **Verdade e risco** estão nas duas primeiras linhas.
