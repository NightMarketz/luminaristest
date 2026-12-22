# BE-INCR-REPASSE-PARCEIRO — a cota do parceiro, da venda ao pagamento (BRIEF, servidor e tela)

> **Verdade:** o BRIEF cobre o nó inteiro em 7 PRs, sem fork pendente (F-RP-1 respondido: parceiro sem CNPJ não
> fecha repasse). Hoje a venda de R$ 100,00 com contrato de parceria credita R$ 100,00 de receita do salão; a cota
> do parceiro só sai no subrazão fiscal (`ReceitaFiscalService.ts:131-136`), e não existe dívida de repasse no razão.
> **Risco:** falta o `executa`. O ponto mais delicado é a venda ter dois escritores do mesmo evento (a ponte e o
> reprocessamento montam o `sale.finalized` cada um por si): se só um passar a cota, a mesma venda lança de dois jeitos.

Sessão de planejamento. Não traz código e não é `executa`.
Graus: **V** = li o arquivo nesta sessão (base `5f015688a`) · **I** = inferido, ou lido só em outro BRIEF ou no PRE-ADR ·
**A** = assumido. `ACC/` = `server/src/features/accounting/` · `BND/` = `server/src/features/accountingBinding/` ·
`schema` = `server/prisma/schema.prisma`. Exemplo do dono: serviço de R$ 100,00, R$ 40,00 do salão e R$ 60,00 do parceiro.

## Resumo para o dono

- **O que entrega:** a venda feita por profissional-parceiro passa a registrar R$ 40,00 de receita do salão e R$ 60,00 de
  dívida com o parceiro. Uma tela mostra quanto cada parceiro tem a receber, e um botão fecha o período e cria a conta a
  pagar dele. Nada é pago sozinho.
- **Venda a prazo:** o parceiro recebe na proporção do que o cliente já pagou (padrão). O contrato pode dizer "sobre o
  vendido".
- **Desconto:** a cota é calculada sobre o que o cliente paga. Desconto de 10 % reduz as duas partes em 10 %.
- **Devolução depois de pago o repasse:** os R$ 60,00 entram negativos no fechamento seguinte. Se o parceiro já saiu,
  vira uma conta a receber dele.
- **O que a unidade já instalada vê no primeiro dia:** nada muda até alguém recompilar o vínculo contábil da unidade.
  Até lá, a venda lança como hoje e um aviso aparece. Venda antiga não é refeita.
- **Parceiro com CNPJ** (MEI ou ME): não há imposto federal a reter. **Parceiro sem CNPJ:** a lei não prevê; o
  fechamento recusa e explica como resolver (F-RP-1, sua resposta de 22/12).
- **O que vai ao contador, sem travar:** se a dívida nasce na venda ou no recebimento (P-DN-1; adotado: na venda).
- **Tamanho:** 7 PRs, todos com revisor (dinheiro e lei).

## 0. Cabeçalho

| Campo | Conteúdo |
|---|---|
| Item a planejar | Nó [`REPASSE-PARCEIRO`](../plano/nos/REPASSE-PARCEIRO.md), seção "O que o BRIEF tem de cobrir"; [`PRE-ADR-DINHEIRO`](../adr/PRE-ADR-DINHEIRO.md) §3.7 (nove pontos) |
| Autorização | Dono, chat, 22/12/2026: "Plano agora, código depois (Recomendado)" e "Passar o Odoo na régua inteira". Campo `autorizacao` do nó: "Cobre só documento: esta nota e o BRIEF". **Cobre exatamente o item?** Sim: planejar. Não cobre código |
| Forks herdados | F-DN-2 (a): "Já na venda (Recomendado)" (7º questionário). Nó próprio: "Aceitar as 8 (Recomendado)", item 8 (9º questionário). F-VP-1 (b): "Cada parcela transfere (Recomendado)". Cédula: [`D-2026-12-22-DINHEIRO-FORKS`](../plano/decisoes/D-2026-12-22-DINHEIRO-FORKS.md) |
| Insumos lidos | PRE-ADR-DINHEIRO §1 (E9, E18 a E25), §3.7, §7, §12, na ponta `c58f468c7`; revisão do #1753 (achados 1 e 4); o código da §1; BRIEFs vizinhos por `git show`: venda parcelada (`origin/main`), comissão (`origin/dev/brief-comissao`), pagamento misto, estorno e devolução de produto; `docs/accounting/pesquisa-lei-2026-10-10/parceria-consumidor-a1.md` (A-1 a A-7); dossiê novo [`repasse-parceiro-cota-e-retencao`](../../pesquisas-legais/repasse-parceiro-cota-e-retencao/relatorio.md) |
| Nós vizinhos | Consome: intérprete do vínculo (`BND/`), `PostingService`, `SimplesEntradasService.contratoEmEfeito`, `ReceitaFiscalService`, `PayableService`, `ReceivableService`, títulos da venda a prazo. É consumido por: `COMISSAO-FUNCIONARIO` (mesma regra de quem é parceiro), X14 (amarre fiscal), `TESOURARIA` (pagar e compensar o título), `ALCADA-PAGAMENTO` (o título é saída para fora) |

## 1. O que foi medido (22/12/2026)

| # | Fato | Grau | Onde |
|---|---|---|---|
| R1 | O `sale.finalized` tem três pernas no mesmo slot `amount`: débito do recebível, crédito de serviço, crédito de revenda (opcional) | V | `BND/domain/archetypes/RevenueRecognitionArchetype.ts:60-64` |
| R2 | Mais de uma perna do mesmo lado no mesmo slot só é aceita com o divisor de receita; ele decide os valores e omite a perna zerada. Perna opcional sozinha só some se o vínculo não ligou o slot; nunca pelo valor do evento | V | `BND/domain/interpreter/interpret.ts:212-242, 263-299` |
| R3 | O divisor reparte o total entre `3.1` e `3.3` em centavos inteiros, com o resto na revenda | V | `ACC/domain/mappers/revenueSplit.ts:39-70` |
| R4 | A cota do profissional já é calculada por item: receita rateada do item × (10000 − `cotaSalaoBp`) ÷ 10000, meio para cima. Só para item de serviço com responsável e contrato em efeito no dia | V | `ACC/services/ReceitaFiscalService.ts:56-89, 131-136` |
| R5 | "Contrato em efeito" = homologado até o dia, vigente no dia, por unidade e profissional. Dois contratos sobrepostos são recusados (409) | V | `ACC/services/SimplesEntradasService.ts:149-166` |
| R6 | O contrato não tem periodicidade nem base do repasse. Tem `profissionalCnpj` opcional | V | `schema:3510-3534` |
| R7 | A ponte lança a receita (commit 1) e depois grava o subrazão fiscal (commit 2). O reprocessamento monta o mesmo evento **por conta própria** | V | `ACC/services/bridges/SaleSalesAccountingBridge.ts:92-111`; `server/src/jobs/accountingSyncReconcile.job.ts:499-545` |
| R8 | Cancelar estorna o `sale.finalized` em espelho; se houver `sale.settled`, estorna também, e o espelho credita a conta do meio (no cartão, `1.1.2.02`, não o banco). Pela tela, venda paga não cancela | V para a ponte; I para a recusa do plugin (lida no PRE-ADR, E9) | `ACC/services/bridges/SaleReversalBridge.ts:78-111` |
| R9 | Devolver lança `sale.returned`: D `3.2` / C `1.1.2.01` pelo total, sem tocar o `sale.finalized` | V | `ACC/domain/mappers/SaleReturnedMapper.ts:23-24, 57-60`; `BND/domain/archetypes/ReversalArchetype.ts` |
| R10 | O subrazão fiscal grava linhas negativas no cancelamento e na devolução, espelhando item a item | V | `ACC/services/ReceitaFiscalService.ts:188-215` |
| R11 | O amarre fiscal é Σ `receitaCents` = saldo de `3.1` + `3.3` − `3.2` no mês | V | `ACC/services/ReceitaFiscalService.ts:227-244` |
| R12 | `Payable.origin` existe, mas o único valor tratado é `WITHHOLDING_TAX`: sem lançamento de reconhecimento, baixa debita `liabilityAccountId`, cancelamento recusado, fora do amarre de fornecedores. **`PARTNER_SHARE` não existe no código** (o PRE-ADR diz "campo que já existe": o campo sim, o valor não) | V (busca por `PARTNER_SHARE` e por `PARTNER` em `server/src` e no `schema`: zero) | `schema:1315-1320`; `ACC/services/PayableService.ts:783, 887-890, 970, 1402`; `ACC/services/TieOutDiagnosticService.ts:194` |
| R13 | O plano padrão tem `2.1.2.01 Fornecedores a Pagar` e não tem `2.1.2.02`. Nenhum outro BRIEF ou PR aberto usa `2.1.2.02` | V (busca em `server/src`, `docs` e nos cinco BRIEFs vizinhos) | `ACC/fixtures/ChartOfAccountsFixture.ts:59-62` |
| R14 | Unidade com vínculo anterior a um evento novo é detectada por `hasMapper`; o precedente pula a unidade e avisa | V | `ACC/services/AccountingSyncService.ts:114-121` |
| R15 | A apuração do Simples tira a cota de toda linha com contrato, **com ou sem CNPJ do parceiro**; a falta do CNPJ só gera aviso | V | `ACC/services/SimplesApuracaoService.ts:577-585`; `ACC/models/taxOptimizationAlertas.ts:83-85` |
| R16 | O DP não tem categoria de parceiro. A retenção na fonte só nasce em título de despesa de serviço | V | busca por `parceir` em `server/src/features/dp`: zero; `ACC/services/PayableService.ts:302-305` |
| R17 | Toda rota contábil é só do dono; funcionário não alcança | V | `server/src/middleware/tenantMemberGate.ts:62-97` |
| R18 | A tela de contratos de parceria existe | V | `my-app/features/accounting/components/SimplesParceriasPanel.tsx` |

**Lei** (dossiê `repasse-parceiro-cota-e-retencao`, D01 a D05; e a pesquisa de 10/10, A-1 a A-7).

| # | Regra | Fonte | Grau |
|---|---|---|---|
| L1 | O salão centraliza o recebimento, retém a própria cota e os tributos do parceiro; a cota do parceiro não entra na receita bruta do salão; a periodicidade é cláusula obrigatória | Lei 12.592, art. 1º-A §§ 2º, 3º, 5º e 10 [D01]. Texto compilado, sem alteração depois da Lei 13.352/2016 | V |
| L2 | **No Simples, a cota só sai da receita bruta se o parceiro tiver CNPJ** | Res. CGSN 140, art. 2º § 5º VI [D02]: "desde que este esteja devidamente inscrito no CNPJ" | V |
| L3 | **Em 2027 o inciso VI não muda.** As Res. CGSN 190, 196 e 198 alteram o art. 2º (incisos VII a IX do § 5º, §§ 4º, 8º e 9º) e o art. 59 (caput e § 4º); o inciso VI e os §§ 2º e 3º do art. 59 seguem iguais | [D03], [D04], [D05], lidos por inteiro nos pontos que citam os arts. 2º e 59 | V |
| L4 | A nota ao consumidor discrimina as cotas e traz o CNPJ do parceiro; o parceiro emite nota ao salão pela cota | Res. CGSN 140, art. 59 §§ 2º e 3º [D02] | V |
| L5 | Parceiro MEI ou ME: sem INSS de 11 %, sem CSRF, sem IRRF de 1,5 % (beleza fora da lista). ISS: não no MEI; no ME depende do município | pesquisa de 10/10, A-6 (Res. 140 arts. 27 e 113; Lei 10.833 arts. 30 § 2º e 32 III; RIR art. 714) | V para a regra em 10/10; **não relido** para 2027 |
| L6 | Parceiro pessoa física: INSS de 11 % descontado e IRRF pela tabela progressiva. O enquadramento dele como "contribuinte individual a serviço do salão" é inferência | pesquisa de 10/10, A-2 e A-3 (Lei 10.666 art. 4º; IN RFB 2.110 arts. 37, 41 e 165; RIR art. 685) | V para a regra; **I** para o enquadramento |
| L7 | A lei de consumo de 2027 não exige CNPJ, mas pede nota "em nome do terceiro" | dossiê `salao-sr27-base-cbs-parceiro-sem-cnpj` (LC 214 art. 12 § 2º IV) | I (lido no dossiê) |
| L8 | O profissional-parceiro é inscrito perante a Fazenda: cláusula obrigatória do contrato, e as formas citadas são pequeno empresário, ME ou MEI; empresário se inscreve antes de começar | Lei 12.592, art. 1º-A, §§ 7º e 10, VII; CC, arts. 966 e 967 (cópias do acervo em `ef-pr4-sublimite` e `ecd-presumido-real-in2003`) | V para os textos |

**ERP** (só produto). ERPNext, `frappe/erpnext@688707c`, `erpnext/controllers/selling_controller.py:275-281`: a base da
comissão do parceiro de vendas é o valor líquido dos itens, depois do desconto (V). O Odoo Community não tem repasse a
parceiro nem comissão no núcleo (I, lido no PRE-ADR §6).

## 2. Desenho

### 2.1 Quem é parceiro (uma regra, a mesma do BRIEF da comissão)

Para cada item da venda: é de **serviço**, tem `responsibleEmployeeId` e existe `contratoEmEfeito(unidade, profissional,
dia da venda)` (R5)? Então é cota-parte. Em qualquer outro caso, não é.

- É a mesma pergunta, com a mesma função, que o BRIEF `BE-INCR-COMISSAO-FUNCIONARIO` §2.1 faz no passo 1. Lá, contrato
  em efeito significa "não gera comissão". Aqui significa "gera cota". Não há campo novo no funcionário.
- **Parceiro e funcionário na mesma pessoa** (vínculo no DP e contrato em efeito no mesmo dia): vale o contrato. Gera
  cota e não gera comissão. O alerta de parceria que já existe ganha o código `PARCEIRO_COM_VINCULO` (a lei vê vínculo
  de emprego quando há funções diferentes das do contrato: Lei 12.592, art. 1º-C II).
- **Dois profissionais na mesma venda:** cada item segue o seu responsável. Um item pode gerar cota e o outro, comissão.
- **Produto vendido por parceiro:** não gera cota (a parceria é de serviço de beleza, art. 1º-A caput) nem comissão.
  Já está na caixa: `L-20261222-170949-ed6f`.
- **Pacote:** a venda só de pacote não reconhece receita (R7) e não gera cota. O serviço prestado com saldo de pacote é
  item de serviço comum e gera.

### 2.2 Conta única da cota

Uma função pura, `cotaParceiroPorItem(amount, lines, contratos)`, em `ACC/domain/mappers/partnerShare.ts`. Ela chama
`ratearReceita` (R4) e devolve, por item, a receita rateada, a cota e o contrato. A ponte da venda soma as cotas para o
razão. O subrazão fiscal usa as mesmas linhas. Não há segundo arredondamento.

- **Base:** a receita rateada do item, já com o desconto do cabeçalho repartido na proporção (R3, R4). É o que o cliente
  paga. A taxa do cartão não sai da base.
- **Conta:** `cota = arredonda(base × (10000 − cotaSalaoBp) ÷ 10000)`, centavos inteiros, meio para cima (`divHalfUp`).
- **Guarda:** Σ das cotas ≤ crédito de serviço da venda. Se passar, é erro de dado e nada é lançado.

### 2.3 Onde mora: o subrazão do repasse

`PartnerShare` (Prisma): uma linha por venda × item × tipo (`VENDA`, `CANCELAMENTO`, `DEVOLUCAO`), com profissional,
contrato, dia, base, cota (com sinal) e `entryId` (o lançamento que a levou ao razão; vazio enquanto não lançou).
É o subrazão de `2.1.2.02`. Fronteira: a lei desenha igual para todos e o fechamento precisa de atomicidade → Prisma.

### 2.4 A venda: passos, queda e quem retoma

O evento passa a ser montado por **uma função só**, `montarEventoDaVenda`, chamada pela ponte e pelo reprocessamento (R7).

| # | Passo | Onde | Se cair depois deste passo |
|---|---|---|---|
| 1 | O vínculo da unidade tem o papel `repasse-parceiro`? Se não: segue sem cota, grava a pendência `REPASSE_VINCULO_ANTIGO` e vai ao passo 3 | leitura | nada foi escrito |
| 2 | `PartnerShareService.prepararVenda`: calcula (§2.2) e grava as linhas `VENDA` numa transação, com `entryId` vazio. Se já existem, **lê** e não recalcula | Prisma | linhas sem lançamento: não contam em fechamento; o `reconcileSaleSales` refaz o passo 3 com as mesmas linhas |
| 3 | `sync` do `sale.finalized`, com `partnerShareCents` = Σ das linhas (campo ausente quando zero) | `postEntry`, transação própria | receita lançada, linhas sem `entryId`: o reprocessamento marca |
| 4 | Marca `entryId` nas linhas | Prisma | idem; o passo é idempotente |
| 5 | Subrazão fiscal (`registrarVenda`), que lê as linhas e grava `cotaNoRazaoCents` | Prisma | como hoje: `reconcileReceitaFiscal` regrava |

- **Nunca lança pela metade.** A cota entra no mesmo `postEntry` da receita. Sem o papel no vínculo, o slot não está
  ligado e o divisor recebe zero: o lançamento sai igual ao de hoje (R2).
- **O contrato é lido uma vez,** no passo 2. Editar o contrato depois não muda venda lançada.
- **Venda antiga não migra.** Venda sem linha `PartnerShare` segue cheia no razão e estorna cheia.
- **Mês fechado, sem lançamento:** o passo 3 é pulado pelo erro de período, como hoje. As linhas ficam sem `entryId` e fora
  do fechamento.
- **Mês fechado, com lançamento** (caiu entre o 3 e o 4): o `postEntry` confere o período (`PostingService.ts:386`) antes de procurar o
  lançamento já feito (`:398`). O passo 4 procura pela chave
  (`findEntryBySource`) e marca o `entryId`, também quando o 3 recusa pelo período. Vale igual para a devolução (§2.5).

**No intérprete.** O divisor de receita ganha o terceiro argumento (`partnerShareCents`) e devolve a terceira perna, com
o papel `repasse-parceiro`. A cota sai só do crédito de serviço. É o mesmo mecanismo que já omite a revenda zerada (R2):
não cria regra nova de perna opcional. O arquétipo ganha o slot `partnerShare` (consultado, como `revenueByNature`) e a
perna `{ role: 'repasse-parceiro', side: 'credit', amountSlot: 'amount', optional: true }`.

### 2.5 Cancelar e devolver

- **Cancelamento:** o estorno em espelho já devolve a cota (R8). `PartnerShareService.registrarEstorno` grava as linhas
  `CANCELAMENTO`, negativas, com o `entryId` do estorno. Se o estorno do `sale.settled` rodar, ele credita a conta do
  meio (no cartão, `1.1.2.02`); a perna do repasse não depende do meio.
- **Devolução:** o `sale.returned` passa a levar `partnerShareCents` = Σ das linhas `VENDA` **lançadas** da venda. O
  arquétipo de devolução ganha a perna de débito `repasse-parceiro` no mesmo slot, repartida por um divisor novo e
  simples (`splitReturnDebit`: cota para `2.1.2.02`, o resto para `3.2`). Venda antiga, sem linha: devolve cheia em `3.2`.
- **Ordem na devolução:** (1) grava as linhas `DEVOLUCAO` sem `entryId`; (2) `sync`; (3) marca. Queda entre 1 e 2:
  `reconcileSaleReturns` refaz, lendo as linhas. Devolvida e depois cancelada (ou o contrário): a cota sai uma vez só,
  pela mesma trava do subrazão fiscal (R10).
- **Venda com cota em unidade que voltou ao vínculo antigo:** a devolução não lança e vira a pendência
  `REPASSE_VINCULO_ANTIGO`. Lançar cheio em `3.2` tiraria do salão uma receita que ele não teve.
- **Devolução parcial por item:** é do BRIEF `BE-INCR-DEVOLUCAO-POR-ITEM`. Lá, serviço com cota já lançada é recusado por item
  (`RETURN_PARTNER_SERVICE_WHOLE_ONLY`) até existir a cota por devolução (lacuna `L-20261222-191719-f304`). Quem entrar por
  último liga a recusa. Aqui, fora.

### 2.6 Lançamentos com número

Contrato: salão 40 %, parceiro 60 %. Saldos credores positivos em `3.1`, `3.3` e `2.1.2.02`; devedores em `3.2` e no ativo.

**S1. Venda à vista, serviço de R$ 100,00.**

| Passo | Lançamento | `1.1.2.01` | `3.1` | `2.1.2.02` | Meio |
|---|---|---|---|---|---|
| Finaliza | D `1.1.2.01` 100,00 / C `3.1` 40,00 / C `2.1.2.02` 60,00 | 100,00 | 40,00 | 60,00 | 0 |
| Paga em **Pix** | D `1.1.1.01` 100,00 / C `1.1.2.01` 100,00 | 0 | 40,00 | 60,00 | banco 100,00 |
| Paga em **dinheiro** | D `1.1.1.02` 100,00 / C `1.1.2.01` 100,00 | 0 | 40,00 | 60,00 | caixa 100,00 |
| Paga em **cartão** | D `1.1.2.02` 100,00 / C `1.1.2.01` 100,00 | 0 | 40,00 | 60,00 | adquirente 100,00 |
| Fecha o repasse | nenhum lançamento; nasce o título de 60,00 | 0 | 40,00 | 60,00 | — |
| Paga o título por Pix | D `2.1.2.02` 60,00 / C `1.1.1.01` 60,00 | 0 | 40,00 | **0** | banco 40,00 |

**S2. Venda a prazo, serviço de R$ 270,00 em 3 × R$ 90,00.** Cota 162,00; salão 108,00.

| Passo | Lançamento | `1.1.2.03` | `2.1.2.02` | Alvo acumulado | Já fechado |
|---|---|---|---|---|---|
| Finaliza | D `1.1.2.01` 270,00 / C `3.1` 108,00 / C `2.1.2.02` 162,00 | 0 | 162,00 | 0 | 0 |
| Abre 3 títulos | D `1.1.2.03` 90,00 / C `1.1.2.01` 90,00, três vezes | 270,00 | 162,00 | 0 | 0 |
| Parcela 1 recebida | D `1.1.1.01` 90,00 / C `1.1.2.03` 90,00 | 180,00 | 162,00 | 162 × 90 ÷ 270 = 54,00 | 0 |
| Fecha e paga | título de 54,00; D `2.1.2.02` 54,00 / C banco | 180,00 | 108,00 | 54,00 | 54,00 |
| Parcelas 2 e 3 recebidas | dois recibos de 90,00 | 0 | 108,00 | 162,00 | 54,00 |
| Fecha e paga | título de 108,00; D `2.1.2.02` 108,00 / C banco | 0 | **0** | 162,00 | 162,00 |

Centavo: R$ 100,00 em 3 × (33,33 + 33,33 + 33,34), cota 60,00. Alvos: 20,00 (19,998), 40,00 (39,996), 60,00. Cada
fechamento paga 20,00. O alvo é sempre recalculado sobre o acumulado, então o resto nunca se perde.

**S3. Desconto do salão.** Corte de 100,00 e xampu de 50,00, desconto de 15,00 no cabeçalho. Total 135,00. Rateio:
serviço 90,00, revenda 45,00. Cota = 60 % × 90,00 = 54,00.
Lançamento: D `1.1.2.01` 135,00 / C `3.1` 36,00 / C `3.3` 45,00 / C `2.1.2.02` 54,00. Soma dos créditos: 135,00.

**S4. Devolução antes do repasse pago** (S1, paga em Pix, ainda sem fechamento).

| Passo | Lançamento | `3.1` | `3.2` | Receita líquida | `2.1.2.02` | `1.1.2.01` |
|---|---|---|---|---|---|---|
| Antes | — | 40,00 | 0 | 40,00 | 60,00 | 0 |
| `sale.returned` | D `3.2` 40,00 / D `2.1.2.02` 60,00 / C `1.1.2.01` 100,00 | 40,00 | 40,00 | **0** | **0** | −100,00 |
| Reembolso (nó do estorno) | D `1.1.2.01` 100,00 / C `1.1.1.01` 100,00 | 40,00 | 40,00 | 0 | 0 | 0 |

`3.1` **não volta a zero**: a devolução debita `3.2`. O que zera é a receita líquida e a dívida com o parceiro.
Fechamento: alvo 0 (60,00 − 60,00), já fechado 0. Nada a pagar.

**S5. Devolução depois do repasse pago** (S1 completo: `2.1.2.02` = 0).

| Passo | Lançamento | Receita líquida | `2.1.2.02` |
|---|---|---|---|
| `sale.returned` | D `3.2` 40,00 / D `2.1.2.02` 60,00 / C `1.1.2.01` 100,00 | 0 | **−60,00** (o parceiro deve) |
| Venda nova, serviço de 200,00 | D `1.1.2.01` 200,00 / C `3.1` 80,00 / C `2.1.2.02` 120,00 | 80,00 | 60,00 |
| Fecha: 120,00 − 60,00 | título de 60,00 | 80,00 | 60,00 |
| Paga o título | D `2.1.2.02` 60,00 / C banco 60,00 | 80,00 | **0** |

Se o parceiro saiu e não há venda nova: o fechamento dá −60,00 e gera um **título a receber** dele:
D `1.1.2.03` 60,00 / C `2.1.2.02` 60,00. `2.1.2.02` zera e o crédito fica em clientes a receber até ele pagar.

**S6. Cancelamento** (S1 antes de pagar; pela tela, venda paga não cancela).
Estorno em espelho: D `3.1` 40,00 / D `2.1.2.02` 60,00 / C `1.1.2.01` 100,00. `3.1` = 0, `2.1.2.02` = 0, `1.1.2.01` = 0.

### 2.7 Fechamento do repasse

Sempre por uma pessoa. Nada fecha nem paga sozinho.

- **Quanto é devido, por venda e parceiro:** `cotaEfetiva` = Σ das linhas lançadas (venda menos estornos).
  Base `RECEBIDO` (padrão): `alvo = arredonda(cotaEfetiva × recebido ÷ total da venda)`, com `recebido` limitado ao total.
  Base `VENDIDO`: `alvo = cotaEfetiva`. A linha do fechamento leva `alvo − já fechado`. Pode ser negativa.
- **"Recebido" até a data de corte**, lido por `SaleReceivedReader`: venda com `sale.settled` lançado = total; venda a
  prazo = Σ dos recibos com dinheiro dos títulos da venda (recibo `SALE_REVERSAL` não conta). Cartão conta como recebido
  na liquidação da venda, não no depósito da adquirente (leitura da sessão, §11).
- **Um passo, uma transação:** lê o número do último fechamento do parceiro na unidade (`seq`), as linhas e o já
  fechado; grava o fechamento com `seq + 1`, as linhas e o título a pagar (`origin = 'PARTNER_SHARE'`, `liabilityAccountId` =
  `2.1.2.02`, documento `REPASSE-<id>`). O título não tem lançamento de reconhecimento (R12): a dívida já está no razão.
  Não há queda entre passos, porque não há `postEntry` aqui. Dois fechamentos ao mesmo tempo disputam o mesmo `seq`
  (chave única): um grava, o outro recebe 409 `PARTNER_PAYOUT_STALE` e refaz a prévia.
- **Total ≤ 0 com contrato em efeito:** 400 `PARTNER_PAYOUT_NOTHING_DUE`; nada é gravado e o negativo segue para o próximo.
- **Total < 0 sem contrato em efeito hoje (parceiro saiu):** o fechamento é do tipo `RECEIVABLE`. A transação grava o
  fechamento e o título a receber `OPEN`; a abertura (`ar.receivable`, D `1.1.2.03` / C `2.1.2.02`) sai em seguida. Se
  cair entre os dois, o `reconcileReceivables` relança a abertura, como faz com todo título sem abertura.
- **Parceiro que sai com saldo a receber:** fecha normalmente; o contrato encerrado não impede pagar o que é dele.
- **Pagar:** pelo contas a pagar, como qualquer título. A baixa debita `2.1.2.02`. Aceita pagamento parcial, conta da
  tesouraria e alçada. Não calcula CSRF.
- **Desfazer:** só com o título `OPEN` e sem baixa. Uma transação cancela o título e o fechamento; as linhas deixam de
  contar em "já fechado". Cancelar o título direto no contas a pagar é recusado (400
  `TITULO_REPASSE_GERIDO_PELO_FECHAMENTO`).
- **Parceiro sem CNPJ (F-RP-1):** o fechamento recusa com 400 `PARTNER_WITHOUT_CNPJ` e a tela explica (§8). A venda continua
  separando a cota.

### 2.8 Amarres

1. **Fiscal** (R11 muda no mesmo PR da venda): Σ (`receitaCents` − `cotaNoRazaoCents`) = saldo de `3.1` + `3.3` − `3.2`.
   O valor da linha fiscal continua **cheio**: a nota mostra o total com as cotas discriminadas (L4), e no Simples a
   cota do parceiro sem CNPJ fica na receita (L2). `cotaNoRazaoCents` é zero em venda antiga e em unidade sem o papel.
2. **Repasse:** saldo de `2.1.2.02` = Σ `PartnerShare` lançadas − Σ baixas de títulos `PARTNER_SHARE` + Σ aberturas de
   títulos a receber de parceiro. Entra no `TieOutDiagnosticService`.
3. **Fornecedores:** o amarre de `2.1.2.01` passa a excluir `PARTNER_SHARE`, como já exclui `WITHHOLDING_TAX` (R12).

### 2.9 Conta, vínculo e unidade já instalada

- **Conta nova:** `2.1.2.02 Repasses a Profissionais-Parceiros`, passivo, folha. Livre (R13). Unidade que criou conta
  própria nesse código: a criação confere nome e natureza; se não bater, não cria, e a recompilação pede a conta à mão.
- **Vínculo:** o kit do salão ganha o papel e o slot numa versão nova. Unidade instalada recompila pelo caminho que já
  existe (versão nova, ativada por uma pessoa). Até lá: lançamento antigo, pendência `REPASSE_VINCULO_ANTIGO` e aviso
  na tela. A recompilação não refaz venda.

### 2.10 Permissão e rotas

Família nova `partner-payouts`, só dono (entra na lista do `tenantMemberGate`, R17). Política: `canReadPartnerPayout` e
`canManagePartnerPayout`, com a mesma regra de `canManagePayable`. Erro de negócio é 400 ou 409, nunca 401.

### 2.11 Tela

Aba "Repasses" na contabilidade. Lista por parceiro: a pagar hoje, ainda não recebido do cliente, último fechamento.
Detalhe: vendas que compõem o valor, com a cota e o que já foi fechado. Botão "Fechar repasse até <data>": mostra a
prévia e pede confirmação. Histórico com o estado do título e o atalho para pagar. O painel de contratos (R18) ganha
"Periodicidade do repasse" e "Repasse sobre". Estados: vazio, carregando, erro com "Tentar de novo", sem permissão.

## 3. Checklist numerado

Cada item é um commit, com o id no título.

**PR-0 — contrato**

- **RP-0.1** Migração: `PartnerShare`, `PartnerPayoutClosing`, `PartnerPayoutClosingLine`; em `SalaoParceriaContrato`,
  `periodicidadeRepasse` e `baseRepasse` (anuláveis); em `ReceitaFiscalLinha`, `cotaNoRazaoCents` (padrão 0). Só colunas
  anuláveis ou com padrão; prólogo defensivo (a migração do SQLite não é transacional).
- **RP-0.2** Constantes e tipos: `PAYABLE_ORIGIN_PARTNER_SHARE`, papel `repasse-parceiro` em `AccountRole`, campo
  opcional `partnerShareCents` no `AccountingEvent`, conta `2.1.2.02` na fixture do plano.
- **RP-0.3** DTOs Zod `.strict()` da §4 e snapshot de shape; tipos de evento na lista do `auditCanonical.ts`.

**PR-1 — a perna no motor (sem ninguém mandando a cota)**

- **RP-1.1** `splitRevenueCredit` aceita `partnerShareCents` e devolve a perna do repasse; recusa cota maior que o
  crédito de serviço. Sem o argumento, saída idêntica à de hoje.
- **RP-1.2** `splitReturnDebit(totalCents, partnerShareCents)`: divisor do débito da devolução.
- **RP-1.3** Arquétipos `revenue_recognition` e `reversal`: slot `partnerShare` e perna `repasse-parceiro` (§2.4, §2.5).
- **RP-1.4** Intérprete: o grupo do mesmo lado escolhe o divisor declarado pelo arquétipo e mapeia o terceiro papel.
  Teste de balanço simbólico e golden atualizados.
- **RP-1.5** Vínculo do salão (`saleBinding.ts`) e kit: papel e slot na versão nova. `AccountingSyncService` ganha
  `hasRole(unitId, sourceType, role)`.

**PR-2 — a venda**

- **RP-2.1** `cotaParceiroPorItem` (pura) e seus testes de centavo (S3 e o caso 33,33).
- **RP-2.2** `PartnerShareRepository` e `PartnerShareService.prepararVenda` e `marcarLancada` (§2.4, passos 2 e 4).
- **RP-2.3** `montarEventoDaVenda`: a ponte e o `reconcileSaleSales` passam a chamar a mesma função (R7).
- **RP-2.4** Pendência `REPASSE_VINCULO_ANTIGO` quando há contrato em efeito e o vínculo não tem o papel.
- **RP-2.5** `registrarVenda` lê as linhas do repasse e grava `cotaNoRazaoCents`; `tieOut` usa a fórmula da §2.8 item 1.
- **RP-2.6** Alerta `PARCEIRO_COM_VINCULO` (§2.1).

**PR-3 — cancelar e devolver**

- **RP-3.1** `PartnerShareService.registrarEstorno` (linhas negativas, uma vez só).
- **RP-3.2** `SaleReversalBridge`: cancelamento grava as linhas; devolução segue a ordem da §2.5.
- **RP-3.3** `reconcileSaleReturns` e `reconcileSaleCancellations` leem as linhas, sem recalcular.
- **RP-3.4** `registrarEstorno` do subrazão fiscal espelha `cotaNoRazaoCents`.

**PR-4 — fechamento e título**

- **RP-4.1** `PayableService`: "título sem reconhecimento" passa a ser uma lista (`WITHHOLDING_TAX`, `PARTNER_SHARE`) nos
  quatro pontos de R12; cancelamento direto recusado; sem CSRF na baixa.
- **RP-4.2** `SaleReceivedReader` (§2.7).
- **RP-4.3** `PartnerPayoutService`: saldo por parceiro, prévia e confirmação numa transação, com o `seq` por unidade
  e parceiro como trava de concorrência (§2.7).
- **RP-4.4** Rotas, controller, política, `tenantMemberGate`, OpenAPI (guard de contagem de caminhos), auditoria.
- **RP-4.5** Contrato de parceria aceita e devolve os dois campos novos.
- **RP-4.6** `TieOutDiagnosticService`: amarres 2 e 3 da §2.8.

**PR-5 — saldo negativo e desfazer**

- **RP-5.1** Fechamento `RECEIVABLE` para parceiro sem contrato em efeito (§2.7).
- **RP-5.2** Desfazer o fechamento.
- **RP-5.3** Passe `reconcilePartnerPayouts` no job: marca `entryId` que faltou, achando o lançamento pela chave (§2.4), e confere fechamento `RECEIVABLE` sem
  título.

**PR-6 — tela**

- **RP-6.1** Cliente de API e hooks.
- **RP-6.2** Aba "Repasses": lista, detalhe e os quatro estados.
- **RP-6.3** Prévia, confirmação e desfazer.
- **RP-6.4** Campos novos no painel de contratos; aviso de vínculo antigo.
- **RP-6.5** Textos em `pt` e `en` (`accounting.json`), no mesmo PR.

## 4. Contratos (esboço em Zod e Prisma)

```prisma
model PartnerShare {
  id                    String  @id @default(cuid())
  userId                String
  unitId                String
  saleId                String
  itemRef               String
  tipo                  String  // VENDA | CANCELAMENTO | DEVOLUCAO
  profissionalContactId String
  parceriaContratoId    String
  dia                   String  // YYYY-MM-DD do lançamento
  baseCents             BigInt  // receita rateada do item, com sinal
  cotaCents             BigInt  // com sinal
  entryId               String? // lançamento que a levou ao razão
  createdAt             DateTime @default(now())
  @@unique([userId, unitId, saleId, itemRef, tipo])
  @@index([userId, unitId, profissionalContactId, dia])
}
model PartnerPayoutClosing {
  id                    String  @id @default(cuid())
  userId                String
  unitId                String
  profissionalContactId String
  ate                   String  // data de corte, inclusive
  kind                  String  // PAYABLE | RECEIVABLE
  status                String  // CONFIRMED | CANCELLED
  totalCents            BigInt
  payableId             String?
  receivableId          String?
  seq                   Int     // 1, 2, 3… por unidade e parceiro; conta também os cancelados
  requestKey            String  // do cliente; repetição devolve o mesmo fechamento
  createdById           String
  cancelledById         String?
  createdAt             DateTime @default(now())
  @@unique([userId, unitId, requestKey])
  @@unique([userId, unitId, profissionalContactId, seq])
}
model PartnerPayoutClosingLine {
  id         String @id @default(cuid())
  closingId  String
  saleId     String
  alvoCents  BigInt
  valorCents BigInt // alvo − já fechado
  @@unique([closingId, saleId])
}
```

```ts
const Dia = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(ehDataDeCalendario);
export const PartnerPayoutPreviewQuery = z.object({
  unitId: z.string().min(1), profissionalContactId: z.string().min(1), ate: Dia,
}).strict();
export const PartnerPayoutConfirmSchema = z.object({
  unitId: z.string().min(1), profissionalContactId: z.string().min(1), ate: Dia,
  dueDate: Dia, requestKey: z.string().uuid(),
  expectedTotalCents: z.string().regex(/^-?\d+$/), // o total que a pessoa viu na prévia
}).strict();
export const ParceriaRepasseFields = z.object({
  periodicidadeRepasse: z.enum(['SEMANAL', 'QUINZENAL', 'MENSAL']).nullable().optional(),
  baseRepasse: z.enum(['RECEBIDO', 'VENDIDO']).nullable().optional(), // null lê como RECEBIDO
});
```

| Rota | Quem | Resposta |
|---|---|---|
| `GET /api/partner-payouts/balances?unitId` | `canReadPartnerPayout` | por parceiro: `dueCents`, `notReceivedCents`, `lastClosingAt`, `cnpjMissing`, `bindingOutdated` |
| `GET /api/partner-payouts/preview` | `canReadPartnerPayout` | linhas por venda e `totalCents`; não grava |
| `POST /api/partner-payouts/closings` | `canManagePartnerPayout` | 201 com o fechamento e o id do título |
| `GET /api/partner-payouts/closings?unitId&profissionalContactId` | `canReadPartnerPayout` | histórico paginado |
| `POST /api/partner-payouts/closings/:id/cancel` | `canManagePartnerPayout` | 200 |

Dinheiro sai como string de centavos. Datas são dias, lidos como escritos.

### Bordas

| Borda | Resposta |
|---|---|
| Dado antigo | Venda sem `PartnerShare`: cheia no razão, estorna e devolve cheia, fora do saldo. Contrato sem os campos novos: base `RECEBIDO`, sem periodicidade (a tela não sugere data). Linha fiscal antiga: `cotaNoRazaoCents` = 0 |
| Repetição | `prepararVenda` e `registrarEstorno`: `@@unique`, a 2ª lê. `POST closings` com o mesmo `requestKey`: devolve o mesmo fechamento, 200. Cancelar fechamento já cancelado: 200 |
| Concorrência | Dois `POST closings` com chaves diferentes para o mesmo parceiro: a leitura do `seq` e do "já fechado" e a escrita ficam na mesma transação; os dois tentam o mesmo `seq + 1`, a chave única deixa passar um, e o outro responde 409 `PARTNER_PAYOUT_STALE`. O mesmo 409 sai quando o total calculado difere de `expectedTotalCents`. Baixa do título e desfazer ao mesmo tempo: o desfazer confere `OPEN` e `paidCents = 0` dentro da transação; quem perde recebe 409 |
| Uso errado | Parceiro sem contrato algum na unidade: 404. `ate` no futuro: 400. `dueDate` antes de `ate`: 400. Total diferente do esperado: 409. Nada a pagar: 400 `PARTNER_PAYOUT_NOTHING_DUE`. Sem CNPJ: 400 `PARTNER_WITHOUT_CNPJ` (F-RP-1) |
| Quem pode | Só o dono. Funcionário: 403 pelo gate. Outra conta: 404 |
| Contagem | "Já fechado" soma só linhas de fechamento `CONFIRMED`. "Recebido" soma só recibo com dinheiro até `ate` |
| Limite que recusa × impresso | Recusam: cota maior que o serviço (nada lança), total ≤ 0, sem CNPJ. Só avisam: vínculo antigo, periodicidade vencida, parceiro com vínculo de emprego |
| Efeito ao lado | `PartnerShare` é escrita só pelo `PartnerShareService`. O título, só pelo `PartnerPayoutService`. O razão, só pelo `sync` e pelo `PayableService` |
| Formato gravado | Documento do título: `REPASSE-<closingId>`. Auditoria: `partner_payout.closed`, `partner_payout.cancelled` |

## 5. Testes-guarda que falhariam hoje

1. Venda de serviço de 100,00 com contrato 40/60: hoje `3.1` = 100,00 e `2.1.2.02` não existe.
2. A mesma venda devolvida: hoje `3.2` = 100,00.
3. Amarre fiscal com a cota no razão: hoje a fórmula antiga acusaria `TIEOUT_DIVERGENTE`.
4. Título `PARTNER_SHARE` pago: hoje a baixa debitaria `2.1.2.01` e o reprocessamento tentaria lançar reconhecimento.
5. Ponte e reprocessamento com a mesma venda: hoje montam o evento em dois lugares (R7).

## Critérios de aceite (DoR)

Venda:

1. **Dado** uma unidade com o vínculo novo e um contrato 40/60 em efeito, **quando** uma venda de serviço de R$ 100,00 é
   finalizada, **então** o lançamento é D `1.1.2.01` 100,00 / C `3.1` 40,00 / C `2.1.2.02` 60,00 e existe uma linha
   `PartnerShare` `VENDA` de 60,00 com `entryId` — *Verificação:* `*.integration.test.ts`
2. **Dado** corte de 100,00 e xampu de 50,00 com desconto de 15,00, **quando** finaliza, **então** os créditos são `3.1`
   36,00, `3.3` 45,00 e `2.1.2.02` 54,00, e somam 135,00 — *Verificação:* `*.integration.test.ts`
3. **Dado** uma venda com um item do parceiro e um item de funcionário sem contrato, **quando** finaliza, **então** só o
   item do parceiro gera `PartnerShare`, e a soma de cota e comissão por item nunca tem os dois —
   *Verificação:* `*.integration.test.ts`
4. **Dado** um profissional com vínculo no DP e contrato em efeito no dia, **quando** vende um serviço, **então** nasce
   a cota, e a apuração lista o alerta `PARCEIRO_COM_VINCULO` — *Verificação:* `*.integration.test.ts`
5. **Dado** um contrato homologado no dia seguinte ao da venda, **quando** a venda finaliza, **então** o lançamento é o
   de hoje (cheio em `3.1`) e não há `PartnerShare` — *Verificação:* `*.integration.test.ts`
6. **Dado** uma unidade com o vínculo antigo e contrato em efeito, **quando** a venda finaliza, **então** o lançamento é
   o de hoje, não há `PartnerShare`, e existe a pendência `REPASSE_VINCULO_ANTIGO` — *Verificação:* `*.integration.test.ts`
7. **Dado** a venda do critério 1 com falha injetada depois de gravar as linhas e antes do `sync`, **quando** o contrato
   é editado para 50/50 e o `reconcileSaleSales` roda, **então** o lançamento credita `2.1.2.02` em 60,00 (as linhas
   gravadas), uma vez só — *Verificação:* `*.integration.test.ts`
8. **Dado** uma venda com dia em período fechado, **quando** finaliza, **então** nada é lançado, as linhas ficam sem
   `entryId` e o saldo do parceiro não muda — *Verificação:* `*.integration.test.ts`
9. **Dado** um evento com cota maior que o crédito de serviço, **quando** o intérprete monta o lançamento, **então**
   lança `ValidationError` e nenhuma linha vai ao razão — *Verificação:* `*.test.ts` (unit)
10. **Dado** um evento sem `partnerShareCents`, **quando** o intérprete roda com o vínculo novo, **então** o lançamento
    é byte a byte o de hoje (golden) — *Verificação:* `*.test.ts` (unit)

Cancelar e devolver:

11. **Dado** a venda do critério 1, não paga, **quando** é cancelada, **então** `3.1` = 0, `2.1.2.02` = 0 e existe a
    linha `CANCELAMENTO` de −60,00 — *Verificação:* `*.integration.test.ts`
12. **Dado** a venda do critério 1, paga, **quando** é devolvida, **então** o lançamento é D `3.2` 40,00 / D `2.1.2.02`
    60,00 / C `1.1.2.01` 100,00; `3.1` segue em 40,00, a receita líquida (`3.1` − `3.2`) é 0 e `2.1.2.02` é 0 —
    *Verificação:* `*.integration.test.ts`
13. **Dado** uma venda antiga com contrato, lançada cheia, **quando** é devolvida depois da entrega, **então** o débito
    é `3.2` 100,00 e `2.1.2.02` não é tocada — *Verificação:* `*.integration.test.ts`
14. **Dado** uma venda devolvida e depois cancelada, **quando** os dois eventos rodam, **então** a cota sai uma vez só
    (Σ `PartnerShare` = 0, não −60,00) — *Verificação:* `*.integration.test.ts`
15. **Dado** as linhas `DEVOLUCAO` gravadas e falha antes do `sync`, **quando** `reconcileSaleReturns` roda duas vezes,
    **então** há um `sale.returned` só, com a perna de 60,00 — *Verificação:* `*.integration.test.ts`
16. **Dado** o mês com as vendas dos critérios 1, 11 e 12, **quando** o amarre fiscal roda, **então** `ok = true`, e Σ
    (`receitaCents` − `cotaNoRazaoCents`) = saldo de `3.1` + `3.3` − `3.2` — *Verificação:* `*.integration.test.ts`

Fechamento:

17. **Dado** a venda do critério 1 paga em Pix, **quando** o dono fecha o repasse até hoje, **então** nasce um título
    `PARTNER_SHARE` de 60,00, sem lançamento novo, e o saldo de `2.1.2.02` segue em 60,00 —
    *Verificação:* `*.acceptance.test.ts`
18. **Dado** o título do critério 17, **quando** é pago por Pix, **então** o lançamento é D `2.1.2.02` 60,00 / C
    `1.1.1.01` 60,00, sem CSRF, e o reprocessamento do contas a pagar não lança reconhecimento —
    *Verificação:* `*.integration.test.ts`
19. **Dado** uma venda de 270,00 em 3 parcelas com a 1ª recebida e base `RECEBIDO`, **quando** fecha, **então** o título
    é de 54,00; recebidas as outras duas, o fechamento seguinte é de 108,00 — *Verificação:* `*.integration.test.ts`
20. **Dado** a mesma venda com base `VENDIDO`, **quando** fecha sem nenhuma parcela recebida, **então** o título é de
    162,00 — *Verificação:* `*.integration.test.ts`
21. **Dado** uma venda de 100,00 em 3 parcelas (33,33, 33,33 e 33,34) e cota de 60,00, **quando** se fecha depois de
    cada parcela, **então** os títulos são 20,00, 20,00 e 20,00 — *Verificação:* `*.integration.test.ts`
22. **Dado** o repasse pago e a venda devolvida depois, e uma venda nova de 200,00 paga, **quando** fecha, **então** o
    título é de 60,00 (120,00 − 60,00) — *Verificação:* `*.integration.test.ts`
23. **Dado** o repasse pago, a venda devolvida e o contrato ainda em efeito, sem venda nova, **quando** tenta fechar,
    **então** 400 `PARTNER_PAYOUT_NOTHING_DUE` e nenhuma linha é gravada — *Verificação:* `*.acceptance.test.ts`
24. **Dado** o mesmo caso com o contrato encerrado ontem, **quando** fecha, **então** nasce um título a receber de
    60,00 do parceiro, a abertura é D `1.1.2.03` 60,00 / C `2.1.2.02` 60,00 e `2.1.2.02` zera —
    *Verificação:* `*.integration.test.ts`
25. **Dado** o critério 24 com falha depois da transação e antes da abertura, **quando** `reconcileReceivables` roda,
    **então** a abertura é lançada uma vez — *Verificação:* `*.integration.test.ts`
26. **Dado** um parceiro com contrato encerrado e 60,00 a receber, **quando** fecha, **então** o título a pagar nasce
    normalmente — *Verificação:* `*.integration.test.ts`
27. **Dado** dois `POST closings` ao mesmo tempo para o mesmo parceiro, com chaves diferentes, **quando** os dois
    terminam, **então** existe um fechamento e um título, e o outro recebeu 409 `PARTNER_PAYOUT_STALE` —
    *Verificação:* `*.integration.test.ts`
28. **Dado** o mesmo `POST closings` repetido com o mesmo `requestKey`, **quando** chega a 2ª vez, **então** 200 com o
    mesmo fechamento e nenhum título novo — *Verificação:* `*.acceptance.test.ts`
29. **Dado** um título de repasse `OPEN` sem baixa, **quando** o fechamento é desfeito, **então** o título e o fechamento
    ficam `CANCELLED` e a prévia volta a mostrar 60,00 — *Verificação:* `*.integration.test.ts`
30. **Dado** um título de repasse com baixa parcial, **quando** se tenta desfazer, **então** 409 e nada muda; **e**
    cancelar o título direto no contas a pagar responde 400 `TITULO_REPASSE_GERIDO_PELO_FECHAMENTO` —
    *Verificação:* `*.acceptance.test.ts`
31. **Dado** um desfazer e uma baixa do mesmo título ao mesmo tempo, **quando** os dois terminam, **então** vale um só:
    ou o título está pago e o fechamento `CONFIRMED`, ou os dois `CANCELLED` — *Verificação:* `*.integration.test.ts`
32. **Dado** um contrato sem CNPJ do parceiro, **quando** tenta fechar, **então** 400 `PARTNER_WITHOUT_CNPJ` e a venda
    dele continua com a cota em `2.1.2.02`; preenchido o CNPJ, o fechamento seguinte leva essa venda (F-RP-1) — *Verificação:* `*.acceptance.test.ts`
33. **Dado** um parceiro com contrato em duas unidades, **quando** fecha na unidade A, **então** só as vendas de A entram
    e o título nasce em A — *Verificação:* `*.integration.test.ts`
34. **Dado** o mês com vendas, devoluções, fechamento pago e título a receber de parceiro, **quando** o diagnóstico de
    amarre roda, **então** o saldo de `2.1.2.02` bate com o subrazão e o amarre de `2.1.2.01` ignora os títulos de
    repasse — *Verificação:* `*.integration.test.ts`
35. **Dado** um funcionário autenticado, **quando** chama qualquer rota `partner-payouts`, **então** 403; **e** o dono
    de outra conta recebe 404 — *Verificação:* `*.acceptance.test.ts`
36. **Dado** `ate` no futuro, `dueDate` antes de `ate` ou `expectedTotalCents` diferente do calculado, **quando**
    confirma, **então** 400, 400 e 409, sem gravar — *Verificação:* `*.acceptance.test.ts`
37. **Dado** uma venda com cota de R$ 60,00 já lançada, queda antes de marcar as linhas (falha injetada) e o mês fechado em
    seguida, **quando** o passe roda, **então** as linhas ganham o `entryId`, há um lançamento só e o saldo do parceiro é
    R$ 60,00 — *Verificação:* `*.integration.test.ts`

Tela (checklist binário):

- [ ] Sem contrato de parceria na unidade, a aba mostra "Nenhum contrato de parceria" e o atalho para o painel de
  contratos — *Verificação:* `vitest`
- [ ] Enquanto carrega, mostra esqueleto e nenhum valor em reais — *Verificação:* `vitest`
- [ ] Erro de rede mostra a mensagem e o botão "Tentar de novo", que refaz a chamada — *Verificação:* `vitest`
- [ ] Resposta 403 mostra "Você não tem permissão para ver os repasses" e nenhum botão de ação — *Verificação:* `vitest`
- [ ] Em 375 px de largura não há rolagem horizontal na lista nem na prévia — *Verificação:* `Playwright headless`
- [ ] Lista, prévia, confirmação e desfazer funcionam só com Tab, Enter e Esc — *Verificação:* `Playwright headless`
- [ ] A confirmação mostra o total da prévia e envia esse mesmo valor em `expectedTotalCents` — *Verificação:* `vitest`
- [ ] Parceiro sem CNPJ aparece com o texto da §8 e sem o botão de fechar; o contrato salvo sem CNPJ mostra o mesmo texto — *Verificação:* `vitest`
- [ ] Unidade com vínculo antigo mostra o aviso "Recompile o vínculo contábil" — *Verificação:* `vitest`
- [ ] Todo texto novo existe em `pt` e em `en` (teste de paridade) — *Verificação:* `vitest`

- [ ] **Não funcional:** `GET /api/partner-payouts/balances` com p95 ≤ 500 ms no servidor, com 50 mil lançamentos no
  tenant e 20 parceiros (destino §14, "Desempenho, lista"), medido com 20 chamadas seguidas contra o build de produção —
  *Verificação:* medição registrada no PR-4
- [ ] **Não funcional:** diferença de 0 centavo entre Σ das pernas `2.1.2.02` e Σ `PartnerShare` em 1.000 vendas geradas
  com preços e descontos aleatórios (destino §14, "Exatidão monetária") — *Verificação:* `*.test.ts` (unit, propriedade)

## Fora de escopo

- Reter INSS e imposto de renda de profissional sem CNPJ: a lei não o trata como parceiro (F-RP-1).
- Corrigir a apuração do Simples para o parceiro sem CNPJ (R15, L2). Está na caixa: `L-20261222-175126-067c`.
- Gorjeta do parceiro "junto com a cota dele" (F-RR-8): nó da gorjeta.
- Nota ao consumidor com as cotas discriminadas e nota do parceiro ao salão (L4): emissão fiscal.
- Cota sobre produto vendido por parceiro (`L-20261222-170949-ed6f`) e devolução parcial por item.
- Fechamento automático por agenda, e pagar o título sozinho.
- Compensar o título de repasse com o que o parceiro deve: usa a compensação do `TESOURARIA` (PR-7 de lá).
- Refazer venda antiga, lançada cheia.
- Abrir as rotas ao funcionário (espera o `UT-3`).

## 6. Fases, e o que a revisão deve conseguir provar

Integração: `npx jest <caminho> --selectProjects integration --runInBand` (caminho antes da flag). Em todo PR:
`cd server && npx tsc --noEmit`; no de tela, `cd my-app && npx tsc --noEmit` e build de produção.

| PR | Itens | Prova | Invariantes | Handoff |
|---|---|---|---|---|
| **PR-0** | RP-0.1 a 0.3 | migração aplicada duas vezes num banco com vendas, contratos e linhas fiscais antigas; snapshot de DTO | nenhuma linha antiga muda; `cotaNoRazaoCents` = 0 em toda linha existente | fecha com a migração verde |
| **PR-1** | RP-1.1 a 1.5 | critérios 9 e 10; teste de balanço dos arquétipos; propriedade de centavo | sem a cota no evento, lançamento idêntico ao de hoje; débito = crédito em toda combinação | fecha antes de tocar na ponte |
| **PR-2** | RP-2.1 a 2.6 | critérios 1 a 8 e 16 (parte da venda); `grep` sem `buildSaleFinalizedEvent` fora de `montarEventoDaVenda` | a cota do razão é a soma das linhas gravadas; contrato lido uma vez; nunca lança pela metade | sessão própria: é o PR que muda a venda |
| **PR-3** | RP-3.1 a 3.4 | critérios 11 a 16 | devolvida: receita líquida 0 e `2.1.2.02` 0; cancelada: `3.1` 0 e `2.1.2.02` 0; cota sai uma vez | fecha o razão |
| **PR-4** | RP-4.1 a 4.6 | critérios 17 a 23, 27, 28, 32 a 36; medição do p95; teste de inventário do gate | fechamento não lança; título de retenção (`WITHHOLDING_TAX`) sem mudança de comportamento | sessão própria: mexe no `PayableService` |
| **PR-5** | RP-5.1 a 5.3 | critérios 24 a 26 e 29 a 31 | um título por fechamento; "já fechado" só de `CONFIRMED` | fecha o servidor |
| **PR-6** | RP-6.1 a 6.5 | `npx vitest run my-app/features/accounting`; build; checklist de tela | paridade pt/en; painel de contratos sem regressão | fecha a entrega |

### Fichas

| PR | Branch | Destino | Sobreposição | Dependências | Tamanho | Aprovação | Depois de pronto | Se der errado |
|---|---|---|---|---|---|---|---|---|
| PR-0 | `dev/rp-0-contrato` | `main` | quem mexer em `schema.prisma`, `Payable.model.ts`, `ChartOfAccountsFixture.ts`, snapshot de DTO | PRE-ADR-DINHEIRO e este BRIEF na `main` | cerca de 10 arquivos, 450 linhas | revisor (migração em dinheiro) | rodar a migração; nada visível | `git revert`; tabelas e colunas ficam vazias |
| PR-1 | `dev/rp-1-perna-no-motor` | `main` | `interpret.ts`, `revenueSplit.ts`, `saleBinding.ts`, kits | PR-0 | cerca de 11 arquivos, 600 linhas | revisor (arquitetura) | nada visível; nenhuma venda muda | `git revert` |
| PR-2 | `dev/rp-2-venda` | `main` | venda parcelada e pagamento misto (`SaleSalesAccountingBridge.ts`, `accountingSyncReconcile.job.ts`); `ReceitaFiscalService.ts`; `factory.ts` | PR-1; PRs da venda parcelada na `main` | cerca de 14 arquivos, 750 linhas | revisor (dinheiro e lei) | recompilar o vínculo de uma unidade de teste; a venda com parceiro passa a separar a cota | `git revert`; vendas já lançadas com a cota ficam certas no razão e fora do saldo de repasse |
| PR-3 | `dev/rp-3-cancelar-devolver` | `main` | devolução de produto (#1737) e estorno (`SaleReversalBridge.ts`, job) | PR-2 | cerca de 10 arquivos, 550 linhas | revisor | devolução e cancelamento devolvem a cota | `git revert` só se nenhuma devolução com cota foi lançada; senão, corrigir para a frente |
| PR-4 | `dev/rp-4-fechamento` | `main` | `PayableService.ts` (TESOURARIA PR-2, PR-6 e PR-7), `tenantMemberGate.ts`, `docs.paths.ts`, `auditCanonical.ts`, `factory.ts`, `SimplesDto.ts` | PR-3 | 15 arquivos, cerca de 800 linhas; se passar, RP-4.6 sai em PR próprio | revisor | fechar e pagar pela API | `git revert` depois de desfazer os fechamentos abertos; título pago fica |
| PR-5 | `dev/rp-5-negativo-desfazer` | `main` | `accountingSyncReconcile.job.ts`, `ReceivableService.ts` | PR-4 | cerca de 9 arquivos, 500 linhas | revisor | título a receber de ex-parceiro e desfazer pela API | `git revert`; títulos criados ficam |
| PR-6 | `dev/rp-6-tela` | `main` | `AccountingView.tsx`, `accounting.json`, `SimplesParceriasPanel.tsx` | PR-5 | cerca de 13 arquivos, 750 linhas | revisor (tela com dinheiro) | o dono vê, fecha e desfaz o repasse pela tela | `git revert` |

Sem `integration/<nome>`: nenhuma peça sozinha quebra a `main`. O PR-1 entra sem que ninguém mande a cota.

## 7. Dado que já existe e como reverter

- Venda, lançamento e linha fiscal antigos não mudam. `cotaNoRazaoCents` nasce 0 em tudo o que existe.
- Contrato antigo: os dois campos ficam vazios; a leitura assume `RECEBIDO`.
- Unidade instalada: nada muda até a recompilação do vínculo, feita por uma pessoa. Para voltar, reativa-se a versão
  anterior do vínculo: as vendas seguintes lançam cheias; as lançadas com cota ficam certas e seguem no saldo.
- Conta `2.1.2.02`: criada só se faltar. Reverter não apaga conta com lançamento.

## 8. Forks

### F-RP-1 — parceiro sem CNPJ: o fechamento recusa e explica — **RESPONDIDO** (dono, 22/12/2026)

**Fala do dono:** "Pesquise na lei se existe parceiro do salão sem cnpj, se não tiver, recusar e explicar".

**O que a lei diz** (L2, L4, L8). O contrato de parceria tem de obrigar o profissional a manter regular a inscrição dele
perante a Fazenda (Lei 12.592, art. 1º-A, § 10, VII), e as três formas que a lei cita são de empresário: pequeno
empresário, microempresário ou MEI (§ 7º). Empresário se inscreve antes de começar (CC, art. 967). No Simples, a nota
da parceria leva o CNPJ do parceiro e a cota só sai da receita do salão com ele inscrito no CNPJ (Res. CGSN 140, arts.
59 § 2º e 2º § 5º VI). **Conclusão: a lei não prevê parceiro sem inscrição.** Nenhum artigo diz "é proibido" com essas
palavras, e o § 9º ("mesmo que inscrito como pessoa jurídica") é o trecho que alguém citaria do outro lado; ele trata da
assistência do sindicato, não dispensa a inscrição. Grau: V para os textos, I para a conclusão.

**Consequência:** vale a recusa. Reter INSS e IRRF de parceiro pessoa física saiu do plano, porque o sistema não trata
como parceria o que a lei não trata. Sem contrato na forma da lei, o caso é de vínculo de emprego (art. 1º-C, I).

**Texto da tela:** "Falta o CNPJ deste parceiro. A lei do salão-parceiro pede inscrição ativa (Lei 12.592/2012, art.
1º-A), e a nota da parceria leva o CNPJ dele. Ele pode abrir MEI. Depois, preencha o CNPJ no contrato e feche o repasse.
As vendas continuam separando a parte dele." O contrato sem CNPJ mostra o mesmo aviso ao ser salvo.

**Depois de preencher o CNPJ:** o fechamento seguinte leva as vendas anteriores que já separaram a cota.

## 9. Pendente de validação externa

- **P-DN-1 (contador):** a dívida com o parceiro nasce na venda ou no recebimento? Adotado: na venda. Se for no
  recebimento, a perna da venda credita uma conta de espera e um lançamento na liquidação leva o valor a `2.1.2.02`; o
  fechamento não muda, porque a base padrão já é o recebido.
- **P-RP-2 (contador):** ISS do parceiro ME de alíquota variável: o salão retém no município da unidade?
- **P-RP-3 (contador):** parceiro sem CNPJ no Simples: o balanço tira a cota da receita (Lei 12.592, § 5º) e o DAS a
  mantém (Res. 140, art. 2º § 5º VI). O escritório aceita essa diferença, com a conciliação na apuração?

## 10. Insumos ausentes

- IN RFB 2.110/2022 e RIR, arts. 685 e 714, na redação de 2027: o acervo não tem a IN (`L-20261212-133535-9546`). As
  regras de L5 e L6 foram lidas em 10/10/2026 e não relidas.
- O caminho exato de recompilar e ativar o vínculo de uma unidade instalada (serviço e rota): não li. O RP-1.5 começa
  lendo.
- `ReceivableService`: aceitar `2.1.2.02` como contrapartida da abertura. Lido só no BRIEF da venda parcelada (§2.2), que
  usa o mesmo truque com `1.1.2.01`. O RP-5.1 confirma no código antes de usar.
- `SalePayment` do pagamento misto: se entrar antes do PR-4, o `SaleReceivedReader` soma também as linhas dele.

## 11. Escolhas tomadas (rotina; leitura da sessão, não fala do dono)

1. A perna entra pelo divisor de receita, não por uma regra nova de perna opcional (§2.4).
2. A linha fiscal continua com o valor cheio; o amarre ganha a coluna `cotaNoRazaoCents` (§2.8).
3. A cota é calculada sobre o valor depois do desconto, como o subrazão fiscal já faz (R4) e como o ERPNext faz.
4. Base padrão do repasse: o recebido (PRE-ADR §3.7, item 8). Cartão conta como recebido na liquidação da venda; a taxa
   do cartão não reduz a cota.
5. O fechamento é sempre manual. A periodicidade do contrato só sugere a data e gera o aviso de atraso.
6. Linha de fechamento por venda e parceiro, com o alvo acumulado; assim devolução depois de pago vira negativo sem
   regra à parte.
7. Nomes em inglês nos modelos novos (`PartnerShare`, `PartnerPayoutClosing`): o conceito é universal; o que é do
   Brasil (homologação, CNPJ) continua no `SalaoParceriaContrato`.
8. Saldo negativo com contrato em efeito não vira título: espera o próximo fechamento.
9. Rotas só para o dono.

## 12. Achados fora de escopo (na caixa)

| Lacuna | O quê |
|---|---|
| `L-20261222-175126-067c` | defeito fiscal: a apuração do Simples tira a cota do parceiro sem CNPJ (R15 × L2) |
| `L-20261222-175127-08fd` | descartada em 22/12: retenção de parceiro pessoa física; a lei não prevê esse parceiro (F-RP-1) |
| `L-20261222-175128-91e8` | nit (G5): o PRE-ADR diz que `PARTNER_SHARE` "já existe"; só o campo existe (R12) |

Já estavam na caixa e seguem valendo: `L-20261222-151253-3f70` (fecha com o PR-2), `L-20261120-200002-5fda` (a conta de
repasse fecha com o PR-0; o resto da lacuna é da folha), `L-20261222-170949-ed6f`, `L-20261222-123806-6f79`.

## 13. Dependências de merge

- PRE-ADR-DINHEIRO (#1753) · antes · o BRIEF cita seções que só existem nele.
- PRs da venda parcelada · antes do PR-2 · os dois mexem na ponte da venda e no job; o `SaleReceivedReader` lê os
  títulos que ela cria.
- `BE-INCR-COMISSAO-FUNCIONARIO` PR-1 · sem ordem · a regra de quem é parceiro é a mesma função; o critério 3 só fica
  completo com os dois na `main`.
- Devolução de produto (#1737) PR-1 · sem ordem · conflito de texto em `SaleReversalBridge.ts`; mantém as duas intenções.
- `PAGAMENTO-MISTO` · sem ordem · quem entrar depois acrescenta o ramo de `SalePayment` no leitor de recebido.
- `TESOURARIA` PR-2 · sem ordem · a conta da tesouraria na baixa vale também para o título de repasse.
- `ESTORNO-PAGAMENTO` · sem ordem · o reembolso ao cliente (S4) é de lá.

## 14. Write-set

- **PR-0:** `server/prisma/schema.prisma`, `server/prisma/migrations/*repasse_parceiro*/**`,
  `ACC/models/Payable.model.ts`, `ACC/models/PartnerShare.model.ts`, `ACC/dtos/PartnerPayoutDto.ts`,
  `ACC/dtos/SimplesDto.ts`, `ACC/ports/AccountingSyncPort.ts`, `ACC/fixtures/ChartOfAccountsFixture.ts`,
  `BND/models/types.ts`, `ACC/domain/audit/auditCanonical.ts`, snapshot de DTO.
- **PR-1:** `ACC/domain/mappers/revenueSplit.ts`, `ACC/domain/mappers/partnerShareSplit.ts`, `ACC/public/revenueSplit.ts`,
  `BND/domain/archetypes/RevenueRecognitionArchetype.ts`, `BND/domain/archetypes/ReversalArchetype.ts`,
  `BND/domain/interpreter/interpret.ts`, `BND/domain/fixtures/saleBinding.ts`, `server/src/features/sectorKits/**` (o kit
  do salão), `ACC/services/AccountingSyncService.ts`, testes.
- **PR-2:** `ACC/domain/mappers/partnerShare.ts`, `ACC/repositories/IPartnerShareRepository.ts`,
  `ACC/repositories/PartnerShareRepository.ts`, `ACC/services/PartnerShareService.ts`,
  `ACC/services/bridges/saleEvent.ts`, `ACC/services/bridges/SaleSalesAccountingBridge.ts`,
  `server/src/jobs/accountingSyncReconcile.job.ts`, `ACC/services/ReceitaFiscalService.ts`,
  `ACC/repositories/ReceitaFiscalRepository.ts`, `ACC/models/taxOptimizationAlertas.ts`, `server/src/lib/factory.ts`, testes.
- **PR-3:** `ACC/services/bridges/SaleReversalBridge.ts`, `ACC/services/PartnerShareService.ts`,
  `ACC/services/ReceitaFiscalService.ts`, `server/src/jobs/accountingSyncReconcile.job.ts`, testes.
- **PR-4:** `ACC/services/PayableService.ts`, `ACC/repositories/PayableRepository.ts`,
  `ACC/services/SaleReceivedReader.ts`, `ACC/services/PartnerPayoutService.ts`,
  `ACC/repositories/PartnerPayoutRepository.ts`, `ACC/policies/*AccountingPolicy.ts`,
  `server/src/controllers/partnerPayoutController.ts`, `server/src/routes/partnerPayouts.ts`,
  `server/src/routes/docs/accounting.partnerPayouts.paths.ts`, `ACC/services/SimplesEntradasService.ts`,
  `ACC/services/TieOutDiagnosticService.ts`, testes.
- **PR-5:** `ACC/services/PartnerPayoutService.ts`, `ACC/services/ReceivableService.ts`,
  `server/src/jobs/accountingSyncReconcile.job.ts`, testes.
- **PR-6:** `my-app/features/accounting/components/PartnerPayouts*.tsx`, `my-app/features/accounting/hooks/usePartnerPayouts.ts`,
  `my-app/features/accounting/lib/partnerPayoutsApi.ts`, `my-app/features/accounting/AccountingView.tsx`,
  `my-app/features/accounting/components/SimplesParceriasPanel.tsx`, `my-app/features/accounting/lib/simplesForms.ts`,
  `my-app/public/locales/pt/accounting.json`, `my-app/public/locales/en/accounting.json`, testes.
- **Choke points (PAR-001):** `server/prisma/schema.prisma`, `server/src/lib/factory.ts`, `server/src/routes/index.ts`,
  `server/src/routes/docs.paths.ts`, `server/src/middleware/tenantMemberGate.ts`,
  `ACC/domain/audit/auditCanonical.ts`.

## 15. Frase de `executa`

> Executa o BE-INCR-REPASSE-PARCEIRO, do PR-0 ao PR-6, um PR por vez, da `main` para a `main`.

## 16. OPS-001

1. **Objetivo sob a letra:** o dono quer que o balanço não conte como dele o dinheiro do parceiro, e saber quanto deve a
   cada um. A dívida nasce no mesmo lançamento da receita e o saldo vem do subrazão, amarrado ao razão.
2. **Graus:** cada fato da §1 traz o grau e o lugar. O que não li está nas §9 e §10.
3. **Caso adversarial tentado:** contrato editado entre a gravação das linhas e o lançamento (critério 7); devolvida e
   depois cancelada (critério 14); duas pessoas fechando ao mesmo tempo (critério 27); centavo em três parcelas
   (critério 21); devolução depois de pago com o parceiro já fora (critério 24).
4. **Checagem que teria falhado:** buscar `PARTNER_SHARE` no código derruba a frase do PRE-ADR "campo que já existe"
   (R12): o valor não existe e a baixa debitaria `2.1.2.01`. Ler o job derruba "a ponte calcula a cota" (R7): há dois
   lugares montando o evento. O achado 4 da revisão do #1753 está no critério 12: `3.1` não zera na devolução.
5. **Verdade e risco:** nas duas primeiras linhas.
