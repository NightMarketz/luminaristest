# Inventário de regras de domínio regulado e linhagem — parte: classificação contábil (descoberta)

> **Retrato de 10/11/2026 (commit `d3cf331e7`).** O estado atual de cada achado é o do [CORRECOES.md](CORRECOES.md); executar qualquer correção exige autorização própria do dono.

> **Complemento do `INVENTARIO-REG.md`.** Cobre só a parte "classificação contábil": plano de contas, pontes venda → lançamento,
> estoque e CMV, vínculo contábil e kits do setor. Faixas de ID reservadas: `REG-401…`, `LIN-401…`, achados `F-4nn.k`. As outras
> três partes do complemento (folha e DP; imobilizado, JCP, lucros e e-Lalur; fechamento, SPED e demonstrativos) estão em arquivos
> próprios. A cobertura desta parte está no item 1 do fechamento, por arquivo.

- **Tema:** G, regras de domínio regulado e linhagem de dados. **Prefixo:** REG.
- **Data:** 2026-11-10. **Commit analisado:** `d3cf331e7` (`main` no #1148; branch `claude/implicit-state-machines-inventory-e766ea`).
- **Forma-alvo** (bloco de tema G, copiada por inteiro; o tema não tem campo por repositório): Cada regra em um ponto único,
  identificada pelo ID, com a vigência como dado e não como condicional espalhada; cada valor calculado guarda a regra e a versão
  que o produziram. Tornar explícita uma regra que o código já aplica, sem mudar resultado, é Representação. Mudar qualquer
  resultado calculado é Correção em domínio regulado: só recomendar, com a marca "exige validador e cenário de referência externo".
- **Piso** (bloco de tema G): (a) toda regra aplicada no código que calcula, classifica ou decide algo com efeito contábil, fiscal
  ou legal (alíquota, base de cálculo, adição, exclusão, dedução, compensação, arredondamento, classificação de conta ou de
  natureza, regra que varia por regime ou por período); (b) todo valor calculado que aparece em apuração, relatório, obrigação ou
  documento emitido. Formatação e apresentação ficam abaixo do piso.
- **Natureza:** somente leitura. Este arquivo é o único artefato. Nenhum código, teste, configuração ou dependência foi alterado.
  Nenhum teste, build ou lint foi executado.
- **Limite desta execução:** o inventário registra o que o código **aplica**. Não afirma o que a norma exige, não julga se a conta
  de destino está certa e não usou pesquisa legal (nem `legal.py`, nem web, nem acervo de leis). "Fonte normativa" é cópia do que o
  código ou um documento do repositório cita, com o local: **a citação não foi conferida contra a norma**. Suspeita de divergência
  está em "Questões abertas" como "suspeita a validar", nunca como achado.

## Legenda e método

- `S/` = `server/src/`; `SA/` = `server/src/features/accounting/`; `SB/` = `server/src/features/accountingBinding/`;
  `SK/` = `server/src/features/sectorKits/`; `schema` = `server/prisma/schema.prisma`.
- Abreviações de arquivo: `plano` = `SA/fixtures/ChartOfAccountsFixture.ts`; `PS` = `SA/services/PostingService.ts`;
  `INVS` = `SA/services/InventoryService.ts`; `mp/` = `SA/sync/mappers/`; `br/` = `SA/sync/bridges/`; `split` = `mp/revenueSplit.ts`;
  `interp` = `SB/interpreter/interpret.ts`; `IEM` = `SB/interpreter/InterpretedEventMapper.ts`; `BVS` =
  `SB/services/BindingValidationService.ts`; `BCS` = `SB/services/BindingCompileService.ts`; `BAS` =
  `SB/services/BindingActivationService.ts`; `feeder` = `SB/services/AccountingBindingFeederService.ts`; `factory` = `S/lib/factory.ts`;
  `RBA` = `SA/services/receitaBrutaPorAtividade.ts`.
- **[OBS ✔] arquivo:linha**: a sessão principal leu a linha. **[OBS]** sem ✔: a linha veio da coleta (leitores só com
  `Read`/`Grep`/`Glob`, instruídos a copiar o que está escrito, sem classificar) e **não foi reaberta**. **[INF]**: inferido, com a
  base declarada. "não localizado" = busca feita sem achado; não prova inexistência fora do que foi varrido (ver Cobertura).
- **Estado da regra:** *validada* = fonte citada no repositório **e** registro de validação no repositório; *assumida* = qualquer
  outro caso. Registro de validação aceito: o mesmo critério do `INVENTARIO-REG.md` (nota de gate em `docs/plano/gates/` com
  `estado: "done"` fechada pelo dono). Runbook com desfecho em branco, ou com passo assinado só por agente, **não** conta.
- **Registros de validação conferidos para esta parte** (lidos pela sessão principal):
  - gate **X2** `done` [OBS ✔] `docs/plano/gates/X2.md:6`: alcance descrito no `INVENTARIO-REG.md` (legenda): o catálogo do plano
    referencial da RFB importado, não a escolha de conta de cada lançamento nem o de-para conta → código referencial.
  - gate **H1** (`human-open`) [OBS ✔] `docs/plano/gates/H1.md:6`: o plano de 4 níveis nasceu de um passo dele ("L8 do
    RUNBOOK-H1", `plano:21`). Aberto: **não conta**.
  - decisão `D-2026-10-10-TRIAGEM-CONTADOR-DELEGACAO` [OBS ✔] `docs/plano/decisoes/D-2026-10-10-TRIAGEM-CONTADOR-DELEGACAO.md:7`,
    `:24`, `:35`: os códigos referenciais das contas foram propostos pelo agente "como delegação do contador" (D-1) e a linha
    "Proveniência" registra as confirmações do contador "**sem assinatura**; pedir assinatura". É decisão do dono, **não** é
    registro de validação por profissional.
  - Nenhum gate ou nota com `estado: "done"` cujo objeto seja a conta de débito e crédito dos lançamentos de venda foi localizado
    (busca: lista de `estado:` em `docs/plano/gates/*.md`, 21 notas).
- Ficha de regra, campos: Enunciado · Condições e exceções · Vigência · Entradas · Classe · Fonte normativa · Validador · Estado ·
  Cenários de referência. Regras vizinhas estão agrupadas numa ficha, com as sub-regras numeradas (`REG-4nn.k`).
- Ficha de linhagem (`LIN-4nn`), campos: Valor · Origem · Transformações (Etapa | Regra | Local | Evidência) · Dependentes ·
  Recálculo · Registro.
- Itens já fichados em outros inventários são citados pelo ID de lá (`REG-01…25`, `LIN-01…06`, `SM-`, `INV-`, `SOT-`, `EFX-`, e os
  achados `F-` com o nome do inventário), sem ficha nova para o mesmo fato. Em especial: a **duplicação** dos códigos de conta é a
  SOT-16; a **ordem e a falha** dos eventos de venda são a EFX-21 e a EFX-22; aqui fica só a regra de classificação.
- **Campos comuns** (valem para toda ficha de regra, salvo o que a ficha disser): *Classe* contábil; *Vigência* "sem vigência"
  (conta e regra fixas no código ou no vínculo, sem data); *Validador* nenhum; *Estado* assumida; *Cenários de referência* nenhum.
  A coluna "Fonte citada" é cópia do comentário do código ou do documento, com o local; "—" = não informada.

---

# Parte A: plano de contas

## REG-401 Plano de contas padrão: natureza, analítica × sintética e nível

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | toda conta tem uma de 5 naturezas: `Asset`, `Liability`, `Equity`, `Revenue`, `Expense` | a natureza é atributo da conta, não derivada do código | — | [OBS ✔] `plano:11-18` |
| 2 | a hierarquia é só o código pontuado (sem `parentId`); `acceptsEntries: false` nas raízes e ramos, `true` só nas folhas que recebem partida | — | "Contract §2.1" `plano:7-9` | [OBS ✔] `plano:5-9`; a trava "só analítica recebe partida" é a INV-06 |
| 3 | folha de natureza `Asset`, `Liability` ou `Equity` fica no 4º nível do código (`1.1.1.01`); grupos 1.1 ativo circulante, 2.1 passivo circulante, 2.3 patrimônio líquido | contas de resultado (3.x, 4.x) ficam fora da regra e têm folha no 2º ou 3º nível (`3.1`, `4.2`, `3.5.1`) | "Manual da ECD L9 (maio/2026) p. 120, REGRA_VALIDA_NIVEL_CONTAS: analítica de natureza 01/02/03 … com NIVEL >= 4"; "art. 178 da Lei 6.404/1976 (redação da Lei 11.941/2009)" `plano:22-24`; "a mensagem do PVA cita a Res. CFC 1.299/2010" `plano:195`; `docs/adr/ADR-PLANO-CONTAS-4-NIVEIS.md` (não lido) | [OBS ✔] `plano:21-26`, `:85`, `:192-196` |
| 4 | o patrimônio líquido (`2.3`, natureza `Equity`) fica debaixo da raiz `2 Passivo` (natureza `Liability`) | — | "COD_NAT is per-account in I050, so a PL leaf under Passivo is conforme" `plano:76` | [OBS ✔] `plano:74-79` |
| 5 | `3.2 Devoluções de Vendas` tem natureza `Revenue` e recebe débito (contra-receita) | — | "Incremento D / D2-Q5a" `plano:91-92` | [OBS ✔] `plano:91-93` |
| 6 | receita separada por atividade em folhas distintas: `3.1` serviços, `3.3` revenda, `3.4` pacote não utilizado | "`3.1` keeps its stable code" | "ADR-INCR-REVENUE-SPLIT: the ECF-Presumido Bloco P applies a per-activity presumption (services 32/32 vs resale 8/12)" `plano:87-89`; 3.4: "F-PV-4 a" `plano:95-97` | [OBS ✔] `plano:86-98` |
| 7 | `4.1 Despesas Operacionais` é folha única no 2º nível; `4.4 Multas Indedutíveis` tem "nome e grupo provisórios até o contador" | — | "IN 1.700 arts. 132 e 133; Lei 8.981 art. 41 § 5º; RIR/2018 art. 352 § 5º"; "BRIEF §6.2" `plano:120-121` | [OBS ✔] `plano:106-107`, `:120-124` |
| 8 | de-para de 9 códigos do plano antigo (3 níveis) para o de 4 (`RENOMEACAO_CANONICA_L8`, `codigoPosL8`); o plano antigo fica congelado só para validar kits publicados nele | "Nunca edite uma linha publicada: a migração já rodou em tenant com ela" | "F-L8-1 a", "F-L8-9 a, dono 13/10" `plano:25`, `:149` | [OBS ✔] `plano:130-145`, `:147-190` |

- **Entradas:** nenhuma em tempo de execução; a lista é constante de código. A criação por unidade está em REG-413.1.
- **Vigência:** sem vigência. A troca de 3 para 4 níveis foi feita por migração de dado (`S/jobs/migratePlano4NiveisCli.ts`, não
  lido), e o plano anterior ficou como segunda constante; não há data de início em nenhuma das duas listas [OBS ✔] `plano:130-151`.
- **Classe:** contábil (k=1, 2, 4 a 8); fiscal (k=3: a regra é citada como validação do arquivo da ECD).
- **Cenários de referência:** nenhum localizado nesta parte. A regra k=3 é a de um validador externo (PVA); o passo do runbook que
  a exercita pertence ao gate H1, aberto.

## REG-402 Contas escolhidas por código fixo (constantes `*_CODE`)

A lista e a duplicação dos códigos estão na **SOT-16** (e o comentário desatualizado, no achado de lá). Aqui, só a regra de
classificação que cada constante carrega e que não está em outra ficha desta parte:

| k | O que o código faz | Fonte citada | Evidência |
|---|---|---|---|
| 1 | o resultado do exercício é lançado contra `2.3.1.01` (`RETAINED_EARNINGS_CODE`) | "BE-INCR-SPED-APURACAO" | [OBS ✔] `plano:198-203`; o lançamento em si é da parte "fechamento" |
| 2 | "lucros acumulados" e "reservas de lucros" são tudo que está debaixo de `2.3.1` e de `2.3.3` (aviso de distribuição acima do lucro) | "dono, questionário de 2026-10-23: 'Plano padrão'" | [OBS ✔] `plano:205-211`; consumidor na parte "imobilizado, JCP, lucros" |
| 3 | "caixa" do fluxo de caixa é o prefixo `1.1.1` (`DISPONIVEL_CODE`) | — | [OBS ✔] `plano:256-257` |
| 4 | juros, multas e descontos (recebidos e pagos), multas indedutíveis e tarifa bancária têm folha fixa por código (`3.5.1`…`4.6`); "quem as usa re-lê a conta e confere natureza e `acceptsEntries`" | "IN 1.700 art. 144; RIR/2018 art. 397" `plano:100`; "IN 1.700 art. 132" `plano:113`; "F-ENC-1 a", "dono, 13/10" | [OBS ✔] `plano:99-127`, `:258-271`; o consumidor (`BankSettlement.model.ts`) não foi lido |
| 5 | contas de IBS/CBS a recuperar (`1.1.9.0x`) e a recolher (`2.1.8.0x`), dividendos, JCP e IRRF a recolher (`2.1.7.0x`) entram no plano padrão por decisão registrada em comentário | "dono 21/10", "dono 22/10: 'Folhas + 1.01.02.03.40 provisório'" | [OBS ✔] `plano:48-52`, `:63-73` |

## REG-403 Código referencial da RFB e conta-padrão do perfil fiscal das folhas do plano padrão

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | 10 folhas do plano padrão têm código referencial fixo (`REFERENCIAL_PLANO_PADRAO`), gravado em todo escopo por `ReferentialMappingService.ensureCanonicalMappings`; o mesmo código vale para Presumido e Real | "PROVISÓRIO por decisão do dono (21/10): a revisar com usuários e contador"; "Lacuna conhecida: capital de sócio no exterior" | "tabela dinâmica oficial da ECF (leiaute 12, AC 2025; dossiê pesquisas-legais/irrf-referencial-sped [D01])" `plano:277-278` | [OBS ✔] `plano:273-300` |
| 2 | IBS e CBS a recolher usam os dois o código `2.01.01.09.28`; IBS e CBS a recuperar, os dois `1.01.02.03.40` | "PROVISÓRIO: revisar com a tabela do ano-calendário 2027" | "a tabela da ECF (AC 2025) não tem conta própria de IBS/CBS (dossiê pesquisas-legais/ibs-cbs-referencial-sped [D01])" `plano:289-291`, `:294-297` | [OBS ✔] `plano:289-299` |
| 3 | 5 papéis do perfil fiscal são preenchidos com folhas do plano padrão (`PERFIL_FISCAL_PLANO_PADRAO`): só campo nulo; unidade sem a folha fica manual | os outros 6 papéis de retenção ficam fora "até o contador conferir o referencial (P-RET-4)" | "dono, chat, 2026-10-24: 'Folhas fora até o P-RET-4'" `plano:316-319` | [OBS ✔] `plano:302-321` |
| 4 | o referencial das demais folhas vem do kit do setor (REG-414.3) | — | — | [OBS ✔] `SK/kits/beautySalon/kit.v6.ts:8`, `:39-42` |

- **Vigência:** o kit grava `mappingVersion: '2025'` por regime [OBS ✔] `kit.v6.ts:40-41`; a constante do plano padrão não tem
  versão nem ano no dado (o ano está só no comentário) [OBS ✔] `plano:282`.
- **Classe:** fiscal. **Estado:** assumida (fonte citada; o próprio código declara "provisório"; validação: ver legenda, X2 cobre
  o catálogo, não este de-para).
- O serviço que grava e a cobertura do referencial pertencem à parte "fechamento, SPED e demonstrativos"; não foram lidos aqui.

---

# Parte B: da venda ao lançamento

Para as fichas REG-404 a REG-411: **Cenários de referência:** nenhum. Os cabeçalhos dos 12 testes de `br/__tests__/` e
`mp/__tests__/` não declaram esperado de origem externa: citam o próprio plano ("4.2 debit / 1.1.6 credit"), ADR interno ou
números escritos à mão [OBS] (coleta, linhas 1-30 de cada teste). O "golden" do vínculo compara o intérprete com os mappers à mão
do próprio repositório ("o mapper-à-mão É a referência") [OBS] `SB/__tests__/goldenPhase1.test.ts:14-30`. **Validador:** nenhum.
**Estado:** assumida.

## REG-404 Onde vive a regra de classificação da venda

| k | O que o código faz | Condições e exceções | Evidência |
|---|---|---|---|
| 1 | em produção, o lançamento de cada evento de venda sai do **vínculo ativo da unidade**, interpretado (`InterpretedEventMapper` + arquétipo do catálogo); a lista é montada no boot, antes do `listen`, e recarregada depois de compilar | zero vínculo ativo no banco, ou colisão de evento na unidade → o processo sai com código 1 | [OBS ✔] `factory:2689-2691`; `S/server.ts:34-42`; `IEM:25-58` |
| 2 | unidade sem vínculo para o evento → `NO_MAPPER_FOR_UNIT` ou `UNKNOWN_EVENT_KEY`, pulado com pendência | — | EFX-21; [OBS] `SA/sync/AccountingSyncService.ts:137-144` |
| 3 | os 5 mappers escritos à mão (`mp/Sale*Mapper.ts`) não são instanciados fora de teste; servem de referência do golden | os códigos de conta nos comentários deles são os do plano antigo (SOT-16) | [OBS ✔] busca `new Sale…Mapper` em `S/`: 23 ocorrências, todas em `__tests__`; `factory:444-466` |
| 4 | o conjunto de bootstrap da fábrica (`SALE_BINDING_V2`, sem `bindingRef`) "nunca tem `sync()` chamado nele em produção" | a garantia depende de o agendador só iniciar dentro do `listen` (comentário) | [OBS ✔] `factory:2669-2681` |
| 5 | a técnica de rateio da receita por atividade fica **fora** do vínculo, em código (`split`), e o intérprete a chama; o vínculo só troca a conta de cada papel | o intérprete reconhece o papel pela conta literal `3.1`/`3.3` que o rateador devolve | [OBS ✔] `interp:198-237`; `split:22-23` |

## REG-405 Reconhecimento de receita na venda finalizada (`sale.finalized`)

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | emite quando `status === 'Finalized'`, na tabela `sales` de categoria `finance`, com `unitId` e total finito > 0 | `paymentStatus` é ignorado (venda paga também passa por A Receber); venda só de pacote não emite receita (REG-408) | "ADR-C01" | [OBS] `br/SaleSalesAccountingBridge.ts:47-85`; [OBS ✔] `mp/SaleFinalizedMapper.ts:16-17` |
| 2 | débito no papel `controle-recebível` (A Receber, `1.1.2.01`) pelo total; crédito nos papéis `receita-serviço` (`3.1`) e `receita-revenda` (`3.3`) | — | "ADR-INCR-REVENUE-SPLIT … so the ECF-Presumido Bloco P can read per-activity revenue by account" `mp/SaleFinalizedMapper.ts:14-15` | [OBS ✔] `mp/SaleFinalizedMapper.ts:9-23`, `:60-63`; [OBS] `SB/archetypes/RevenueRecognitionArchetype.ts:60-63`; `SB/fixtures/saleBinding.ts:83-101` |
| 3 | o valor é o `totalAmount` da venda (número em reais), convertido uma vez: `Math.round(reais × 100)`, com recusa de não finito, de inteiro inseguro e de valor ≤ 0 | a conversão em si é a SOT-11 | "Contract §2.1 / AC-2.2-1" | [OBS ✔] `mp/SaleFinalizedMapper.ts:26-48`; [OBS] `SB/interpreter/money.ts:35-47` |
| 4 | rateio: `serviço = Math.round(total × subtotalServiço ÷ (subtotalServiço + subtotalProduto))`; `revenda = total − serviço` (o resto de centavo cai na revenda); linha de valor zero não é emitida | sem decomposição, ou base ≤ 0 → tudo em `3.1` | "ADR-INCR-REVENUE-SPLIT D5" `split:2` | [OBS ✔] `split:32-55` |
| 5 | subtotal de cada atividade = Σ `quantity × unitPrice` dos itens `Service` e `Product`; quando a venda tem `discountKind === 'UNCONDITIONAL'`, cada item entra líquido do `discountCents` dele (piso zero) | desconto condicional e venda antiga seguem pelo bruto; item de pacote fica fora das duas somas; item de tipo desconhecido não soma | "LC 87 art. 13 § 1º II 'a'; LC 214 art. 12 § 3º"; "F-EF-15 a" `br/saleItems.ts:55-58` | [OBS] `br/saleItems.ts:63-65`, `:73-78`, `:100-122` |
| 6 | não há conferência entre a soma dos itens e o `totalAmount`: o que sobra (desconto ou acréscimo de cabeçalho) é repartido pela proporção dos subtotais | — | — | [OBS ✔] `split:12-14`; [OBS] `br/SaleSalesAccountingBridge.ts:79`, `:99` |
| 7 | a data do lançamento é o dia da venda "como escrito" (sem recuo de fuso) | — | — | [OBS] `br/SaleSalesAccountingBridge.ts:88-91` |
| 8 | depois da receita, em passos separados que não a desfazem: CMV (REG-409) e subrazão da receita fiscal (LIN-03 do `INVENTARIO-REG.md`), que refaz o mesmo rateio por item | — | "BE-INCR-SIMPLES-NACIONAL PR-2, item 15" | [OBS ✔] `br/SaleSalesAccountingBridge.ts:101-111`; `SA/services/ReceitaFiscalService.ts:46-58` |

- **Entradas:** linha da tabela dinâmica `sales` (`status`, `totalAmount`, `date`, `currency`, `unitId`, `discountKind`) e linhas de
  `saleItems` (`quantity`, `unitPrice`, `discountCents`, tipo, `productId`); o vínculo ativo da unidade (contas por papel).
- **Vigência:** sem vigência. Nenhuma condicional por regime tributário nas pontes nem no motor [OBS] (coleta: 7 pontes e `PS`
  lidos por inteiro, sem ramo por regime).
- **Classe:** contábil (k=2, 3, 7); fiscal (k=4 a 6: a conta de crédito é o que a apuração do Presumido lê, REG-04 do
  `INVENTARIO-REG.md`).

## REG-406 Recebimento (`sale.settled`): conta de débito por meio de pagamento

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | emite quando a venda está `Finalized` **e** `Paid`; exige o lançamento de abertura (`sale.finalized`, ou `sale.package.sold` se a venda é só de pacote) | sem abertura: não lança e fica para o reconcile (EFX-21) | "D1-Q1, D1-Q2" | [OBS] `br/SaleSettlementBridge.ts:54`, `:94-106` |
| 2 | débito pelo meio: `Cash` → Caixa; `Pix` → Banco; `Debit Card` e `Credit Card` → A Receber Cartão / Adquirente; `Package Balance` → Pacotes Pré-pagos (passivo). Crédito em A Receber | cartão pelo **bruto**: a taxa da adquirente "is a separate Incremento F" | "Chart mapping (D1-QMAP, ratified in D0)"; "D1-Q5/Q6"; "D1-Q10" `mp/SaleSettledMapper.ts:17-22` | [OBS ✔] `mp/SaleSettledMapper.ts:37-43`, `:98-101`; `SB/fixtures/saleBinding.ts:120-126`; `plano:35-37` |
| 3 | meio ausente, vazio ou fora dos 5 → `ValidationError`, sem conta padrão | a lista de meios e quem mais a escreve é a SOT-15 | — | [OBS ✔] `mp/SaleSettledMapper.ts:70-83`; [OBS] `interp:179-188` |
| 4 | valor = `totalAmount` inteiro; não há recebimento parcial nem mais de um `sale.settled` por venda | — | — | [OBS] `br/SaleSettlementBridge.ts:111` |
| 5 | data = `paidAt` convertido para o dia no fuso do escopo; sem `paidAt`, o dia da venda | — | — | [OBS] `br/SaleSettlementBridge.ts:118-121` |
| 6 | o papel `caixa-por-metodo` aceita conta de natureza `Asset` **ou** `Liability`, para qualquer meio | a tolerância existe por causa do `Package Balance` | "F-BP-5" | [OBS ✔] `BVS:65-75`, `:92` |
| 7 | a guarda "Package Balance nunca resolve para caixa": no mapper à mão compara com constante; no intérprete só roda se o vínculo declarar o papel `passivo-adiantamento`, e o vínculo publicado não declara: "é NO-OP estrutural para o binding do salão como compilado hoje" | — | "D1-Q10"; "GAP REGISTRADO" `interp:349-358` | [OBS ✔] `mp/SaleSettledMapper.ts:84-90`; `interp:349-373`; `SB/fixtures/saleBinding.ts:113-127` |
| 8 | depois do lançamento, grava o recebimento do regime de caixa (REG-12 e LIN-03 do `INVENTARIO-REG.md`) | passo separado, não fatal | "X14-CAIXA PR-1 item 3"; "Res. CGSN 140 art. 16 § 1º" `br/ReceitaFiscalRecebimentoBridge.ts:2-4` | [OBS] `br/SaleSettlementBridge.ts:126-127` |

- **Entradas:** `sales.paymentStatus`, `paymentMethod`, `paidAt`, `totalAmount`; vínculo ativo.

## REG-407 Devolução e cancelamento da venda

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | `Returned`: lançamento **novo**, débito em `contra-receita` (`3.2 Devoluções de Vendas`), crédito em A Receber; o lançamento de receita original continua `Posted` | — | "D2-Q5: distinct effect" `mp/SaleReturnedMapper.ts:12` | [OBS ✔] `mp/SaleReturnedMapper.ts:8-23`, `:56-59`; `br/SaleReversalBridge.ts:133-158` |
| 2 | `Returned`: valor = `totalAmount` inteiro (não há devolução parcial); data = `returnedAt` no fuso do escopo, senão o dia da venda | total não finito ou ≤ 0: avisa e não lança | — | [OBS ✔] `br/SaleReversalBridge.ts:135-155` |
| 3 | `Returned` não olha se a venda foi recebida, se teve CMV e baixa de estoque, nem se é venda de pacote: só o lançamento de `3.2` e a linha negativa do subrazão fiscal | devolução de pacote está aberta no `GAP-MAP.md:201` ("Devolução e pacote parcialmente consumido seguem abertos") | — | [OBS ✔] `br/SaleReversalBridge.ts:133-160`; `docs/operating-manual/GAP-MAP.md:201` |
| 4 | `Cancelled`: estorna, nesta ordem e se existirem, `sale.finalized`, `sale.settled`, `sale.cogs`, o crédito de saldo do pacote e `sale.package.sold`; a **data do estorno é hoje** no fuso do escopo, não a data da venda | pacote já consumido: avisa e sai antes de estornar o passivo | "D2-Q4"; "E-1 / GAP-MAP N5"; "owner, 22/10/2026: out of scope" | [OBS ✔] `br/SaleReversalBridge.ts:78-130` |
| 5 | o estorno espelha as partidas (débito vira crédito), exige motivo e marca o original `Reversed` | motivo vazio → erro | "ITG 2000, item 32" `PS:585` | [OBS] `PS:582-586`, `:688-717`; INV-04; SM-16 |
| 6 | o cancelamento estorna o lançamento de CMV e **não** devolve a quantidade nem o valor ao estoque valorado: `reverseStockForSale` existe e não tem chamador fora de teste | já anotado: "o subrazão `InventoryItem` não volta (achado fora de escopo do #849)" | "D8" `INVS:284-291` | [OBS ✔] `br/SaleReversalBridge.ts:113-117`; `INVS:284-295`; busca `reverseStockForSale` em `S/` (só a definição e dois comentários); `GAP-MAP.md:202` |
| 7 | a conta `3.2` com movimento no período reprova o gate de exaustividade da receita (`unmappedRevenueAccounts`) da apuração do Presumido e da ECF, que só aceita `3.1`, `3.3` e `3.4` | as contas de dedução de PIS/COFINS do perfil fiscal saem do gate; `3.2` não | o comentário do gate diz "Receita bruta = crédito líquido (devoluções/descontos entram como débito)" `RBA:51` | [OBS ✔] `RBA:22`, `:49-51`, `:69-85`; teste "3.2 Devoluções com movimento continua reprovando o gate" `SA/services/__tests__/SpedEcfGenerationService.test.ts:204-210` (busca) |

- **Entradas:** `sales.status`, `totalAmount`, `returnedAt`, `reason`; lançamentos já feitos para a venda (por `sourceType` + id).
- **Classe:** contábil; fiscal em k=7 (a regra da apuração é a REG-04 e a REG-08 do `INVENTARIO-REG.md`; aqui está só o encontro
  dela com a conta que a devolução usa).

## REG-408 Pacote pré-pago: venda, consumo e vencimento

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | venda **só** de pacote: débito em A Receber, crédito em `passivo-diferido` (Pacotes Pré-pagos); não reconhece receita | o roteamento é pelo tipo dos itens (`kind === 'Package'`), não pelo cabeçalho | "Incremento G P4"; "Selling a prepaid package is NOT revenue" `mp/SalePackageSoldMapper.ts:12` | [OBS ✔] `mp/SalePackageSoldMapper.ts:8-23`, `:52-55`; [OBS] `br/SalePackageSoldBridge.ts:46-56` |
| 2 | venda com pacote **e** outro tipo de item (`kind === 'Mixed'`) segue pelo caminho da receita com o total inteiro; o item de pacote não entra nas somas por atividade | um comentário diz que a venda mista é barrada na validação dos itens; a validação não foi localizada (Q-C5) | — | [OBS] `br/saleItems.ts:109-121`; `br/SaleSalesAccountingBridge.ts:60-66`; `br/SalePackageSoldBridge.ts:14-16` |
| 3 | crédito de saldo do cliente = `Math.round(totalAmount × 100)`, só com exatamente um pacote e um cliente; a validade é copiada do catálogo | senão avisa | "F-PV-1 a" | [OBS] `br/SalePackageSoldBridge.ts:94-106`; SOT-04; INV-14 |
| 4 | consumo: a venda paga com `Package Balance` reconhece receita normalmente (REG-405) e o recebimento debita o passivo (REG-406.2) | — | "D1-Q10" | [OBS ✔] `mp/SaleSettledMapper.ts:22`, `:42` |
| 5 | vencimento: débito em `passivo-diferido`, crédito em `receita-nao-uso` (`3.4`) pelo saldo liberado (já em centavos); data = validade + 1 dia; só o job emite | "3.4 provisória até PE-1" | "F-PV-4 a"; "F-PV-5 a" | [OBS] `SB/archetypes/PerformanceLiabilityReleaseArchetype.ts:19-25`; `SB/fixtures/saleBinding.ts:180-197`; `SA/sync/AccountingSyncPort.ts:275-299`; EFX-21 |
| 6 | a `3.4` entra na base de presunção como serviço | — | "decisão (b) do dono 2026-10-11 — receita bruta da atividade, DL 1.598 art. 12 IV; F-HR-3 b" `RBA:16-17` | [OBS ✔] `RBA:12-22` |

## REG-409 CMV e estoque valorado

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | CMV da venda: débito em `custo-mercadoria-vendida` (`4.2`), crédito em `estoque` (Mercadorias para Revenda), pelo custo já em centavos | custo não inteiro, ≤ 0 ou acima do teto → erro | "INCR-INVENTORY, Body 2 / O-2" | [OBS ✔] `mp/SaleCogsMapper.ts:8-31`, `:37-63` |
| 2 | custo da baixa, por produto: `Math.round(valorTotalDoItem × quantidade ÷ quantidadeEmMão)`. Não há custo unitário gravado: o custo médio é derivado na hora do valor total e da quantidade | baixar todo o saldo leva o valor total inteiro [INF: pela fórmula, quantidade = saldo] | "Moving average derived in-tx; residue absorbed (D6)" | [OBS ✔] `INVS:254-255`; schema:1579 [OBS] |
| 3 | produto sem linha de estoque valorado, ou saldo menor que a quantidade → erro "Estoque insuficiente" (não custo zero); a receita já lançada fica e o CMV vai para o reconcile | — | "D4" | [OBS ✔] `INVS:235-238`, `:251-262`; `br/SaleSalesAccountingBridge.ts:150-200` |
| 4 | só item `Product` com `productId` gera CMV; item de produto sem `productId` entra na receita de revenda e fica sem custo | — | — | [OBS] `br/saleItems.ts:100-105` |
| 5 | custo total zero → nenhum lançamento de CMV | — | — | [OBS ✔] `br/SaleSalesAccountingBridge.ts:177` |
| 6 | entrada: soma a quantidade e o **valor total** informado (sem preço unitário); chamada pelo contas a pagar | o custo de entrada da NF-e de compra é a REG-25 e a LIN-06 do `INVENTARIO-REG.md` | "D3(b)" | [OBS] `INVS:140-203`; [OBS ✔] chamadas em `SA/services/PayableService.ts:453`, `:659`, `:1166` (busca) |
| 7 | estorno de compra: retira ao custo **original** da entrada; falha se a mercadoria já foi baixada | — | "D8" | [OBS] `INVS:402-440`; chamada `PayableService.ts:944` (busca ✔) |
| 8 | devolução ao estoque de venda cancelada ou devolvida, ao custo original da baixa: o método existe e não é chamado (REG-407.6) | — | "D8/Gate 6" | [OBS ✔] `INVS:284-295` |
| 9 | ajuste de estoque (`ADJUSTMENT`) está na lista de tipos do schema e não tem método | — | — | [OBS] schema:1602; `INVS` lido por inteiro pela coleta |
| 10 | o serviço de estoque não confere período contábil: a baixa do subrazão é gravada mesmo com o período fechado, e só o lançamento fica pendente | — | — | [OBS] `INVS` (sem `periodRepo`); [OBS ✔] `br/SaleSalesAccountingBridge.ts:188-196` |
| 11 | `reconcileInventory` refaz quantidade e valor da posição pela soma dos movimentos e corrige a diferença | — | "D6/Gate 2" | [OBS ✔] `INVS:482-510` |

- **Entradas:** `InventoryItem.qtyOnHand`, `totalValueCents`; `StockMovement`; itens da venda (`productId`, `quantity`).
- **Nota para a SOT-03:** aquela ficha registra "Conferência posição contra Σ movimentos: não localizada"; ela existe em
  `INVS:489-510` (k=11). Quem a chama não foi verificado aqui.

## REG-410 Oportunidade ganha no CRM → título a receber

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | cria um título a receber com a conta de receita fixa `3.1` (`CRM_REVENUE_ACCOUNT_CODE`), sem rateio por atividade e sem passar pelo vínculo da unidade | o arquétipo de subrazão do catálogo (`crm.opportunity.won`) "é consumida por outro ponto de wiring, fora de escopo desta fase" | "ADR-CRM-AR-SEAM" | [OBS] `br/CrmReceivableBridge.ts:50`, `:123-134`, `:226-236`; [OBS ✔] `IEM:19-23`; EFX-22 |
| 2 | valor = `Math.round(valor da oportunidade × 100)`; emissão e vencimento no mesmo dia (o do fechamento, no fuso do escopo) | sem valor, ≤ 0 ou acima do teto → erro, nada é criado | — | [OBS] `br/CrmReceivableBridge.ts:131-133`, `:242-257`, `:270-283` |

O lançamento do título (débito em Clientes a Receber, crédito na receita) é do ciclo de contas a receber, fora desta parte.

## REG-411 Motor de lançamento: o que ele confere sobre conta e valor

As invariantes do motor estão no `INVENTARIO-INV.md` (INV-01 partidas dobradas, INV-02 imutável, INV-04 um por origem, INV-05
período aberto, INV-06 só analítica). Aqui, só o que decide classificação:

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | todo lançamento (e a listagem de contas) antes garante o plano padrão da unidade: cria por código as contas da REG-401 que faltam | unidade apagada lê sem criar | — | [OBS] `PS:202-237`, `:348`, `:930-936` |
| 2 | a conta da partida é achada por **código** no escopo; conta sintética é recusada; **a natureza da conta não é lida** | a única conferência papel × natureza está na compilação do vínculo (REG-413.3) | — | [OBS] `PS:240-251` (coleta: `nature` só aparece em `:215`, `:998`, `:1006`) |
| 3 | o período é o ano e o mês **em UTC** da data; período já fechado e reaberto exige razão de registro extemporâneo, e o gravador automático recebe uma razão padrão | — | "ITG 2000 (R1) item 36" `PS:157`, `:175` | [OBS] `PS:103-107`, `:153-179` |
| 4 | origem repetida (`sourceType` + `sourceId`) devolve o lançamento que já existe, **sem comparar** valor nem contas | — | — | [OBS ✔] `PS:354-366` |
| 5 | grava no lançamento `sourceType`, `sourceId`, `bindingId` e `bindingVersion`; a partida não guarda nada sobre a regra | — | "dono, chat, 13/10: 'Gravar a versão'" `SK/services/KitTraceService.ts:12` | [OBS ✔] busca `PS:410-411`; schema:846-847 (busca); `SK/services/KitTraceService.ts:11-14` |
| 6 | conta criada à mão: analítica patrimonial só a partir do 4º nível; a conta superior tem de existir e ser sintética; conta padrão e conta com partida não são excluídas | — | "Manual da ECD, REGRA_VALIDA_NIVEL_CONTAS"; "I050.COD_CTA_SUP" `PS:957-975` | [OBS] `PS:955-978`, `:1029-1076` |
| 7 | nenhuma condicional por regime tributário no motor | — | — | [OBS] coleta, `PS` lido por inteiro |

---

# Parte C: vínculo contábil e kit do setor

Para as fichas REG-412 a REG-418: nos arquivos de `SB/` (fora de teste) a coleta não achou nenhuma citação de lei, NBC, CPC ou
ITG; as fontes citadas são ADR, forks (`F-…`) e decisões do dono [OBS]. **Validador:** nenhum. **Estado:** assumida.

## REG-412 Vínculo contábil: papéis, arquétipos e intérprete

| k | O que o código faz | Condições e exceções | Evidência |
|---|---|---|---|
| 1 | o vínculo é dado: por setor e unidade, uma lista `evento → arquétipo`, com a conta (código literal) de cada papel e o campo do evento de cada valor | papel com sub-chave se escreve `caixa-por-metodo:<meio>` | [OBS] `SB/dtos/AccountingBindingDto.ts:55-60`, `:90-110`, `:129-137` |
| 2 | o **arquétipo** é código e fixa lado e valor: `revenue_recognition` (D `controle-recebível`; C `receita-serviço`, `receita-revenda`); `settlement` (D `caixa-por-metodo`; C `controle-recebível`); `reversal` (D `contra-receita`; C `controle-recebível`); `performance_liability` (D `controle-recebível`; C `passivo-diferido`); `performance_liability_release` (D `passivo-diferido`; C `receita-nao-uso`); `cogs` (D `custo-mercadoria-vendida`; C `estoque`); `subledger_create_receivable` (sem partidas) | catálogo fechado de 7 chaves | [OBS] `SB/archetypes/*.ts` (linhas na coleta); `SB/archetypes/catalog.ts:28-41` |
| 3 | 10 papéis, cada um com a natureza de conta que aceita: `controle-recebível` e `estoque` Asset; as quatro receitas (inclui `contra-receita`) Revenue; os dois passivos Liability; `custo-mercadoria-vendida` Expense; `caixa-por-metodo` Asset ou Liability | a tabela foi "construída por leitura REAL dos 5 mappers de produção" | [OBS ✔] `BVS:50-99` |
| 4 | salão e clínica têm os mesmos 6 eventos, arquétipos e contas; muda o setor e o texto do histórico | — | [OBS] `SB/fixtures/saleBinding.ts:81-198`; `SB/fixtures/clinicBinding.ts:63-159` |
| 5 | a versão 2 do vínculo do kit é a versão 1 com as contas patrimoniais traduzidas pelo de-para da REG-401.8; as contas de resultado não mudam | — | [OBS] `SB/fixtures/bindingPosL8.ts:12-29`; [OBS ✔] `plano:188-190` |
| 6 | o intérprete acha a conta pelo papel no vínculo (papel sem conta → erro), não consulta o plano e não compara débito com crédito (isso é do motor, INV-01); a data é a do evento | conta inexistente só é pega na compilação | [OBS] `interp:158-160`, `:191-194`, `:413-418` |
| 7 | dois tetos de valor: reais → centavos só exige inteiro seguro; centavos exatos exigem também `MAX_CENTS` | "NÃO unificar sem decisão do dono" (F-BP-4) | [OBS] `SB/interpreter/money.ts:20-24`, `:35-61` |

## REG-413 Compilação, validação, ativação e versão do vínculo

| k | O que o código faz | Condições e exceções | Evidência |
|---|---|---|---|
| 1 | cada compilação grava uma linha nova com `bindingVersion = maior + 1` por (usuário, unidade, setor); linha gravada nunca é editada; o conteúdo fica em `payload` (JSON) | a contagem inclui linhas apagadas | [OBS] `BCS:185-186`, `:217-218`, `:240`; schema:1633 (busca ✔) |
| 2 | a versão nasce `Active` só se a validação passa **e** todo evento emitível tem vínculo; senão `Draft`. A `Active` anterior vira `Superseded` | outro setor ativo na unidade → 409 | [OBS] `BCS:213-214`, `:231`, `:336-349`; SM-20; INV-35 |
| 3 | por papel: a conta existe, é analítica e tem natureza da tabela da REG-412.3 (`ACCOUNT_NOT_FOUND`, `ACCOUNT_NOT_LEAF`, `NATURE_MISMATCH`) | é a única conferência papel × natureza do sistema (REG-411.2) | [OBS] `BVS:270-310` |
| 4 | ensaio: um evento sintético de valor mínimo passa pelo intérprete real e pelo `validateOnly` do motor | exige o mês aberto | [OBS] `BVS:319-349`, `:382-422` |
| 5 | ativar uma versão só troca status: **nenhum** reprocessamento, estorno, reclassificação ou aviso dos lançamentos feitos pela versão anterior | busca da coleta em `SB/` e `SK/` por reprocess, reclassif, estorn, reverseEntry, backfill: sem resultado | [OBS] `BCS:336-349`; "não localizado" (coleta) |
| 6 | os mappers em memória são relidos no boot e depois de compilar por três caminhos: a rota do vínculo, o painel de implantação e a CLI do kit. "O teto é um processo" | o ajuste de papel, o upgrade do kit e a pendência aceita compilam e **não** recarregam | [OBS ✔] busca `reloadAccountingMappersSerialized` em `S/`: `S/routes/accounting-binding.ts:19`, `S/controllers/dashboardController.ts:155`, `S/jobs/installSectorKitCli.ts:137`; nenhuma ocorrência de recarga em `SK/` fora de `SK/services/KitTraceService.ts:13`; [OBS] `SB/runtime/mapperReload.ts:8-28` |
| 7 | auditoria da compilação: `binding.compiled`, `binding.activated`, `binding.validation_failed` com id, setor e versão | — | [OBS] `BCS:250-275` |

## REG-414 Kit do setor: contas, perfil fiscal e referencial

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | o kit é um pacote versionado em código (salão e clínica, v1 a v6): contas extras, vínculo, contas-padrão do perfil fiscal, sugestões por serviço e referencial. Versão publicada não se edita; a vigente é a última | versões 1 a 5 são validadas contra o plano antigo | "F-L8-9 a" | [OBS ✔] `SK/registry.ts:16-30`; `SK/kits/beautySalon/kit.v6.ts:10-43`; [OBS] `SK/dtos/SectorKitDto.ts:106-113` |
| 2 | contas extras (iguais nos dois setores): a recolher de IRPJ, CSLL, PIS e COFINS (passivo, `2.1.3.01` a `.04`); **PIS e COFINS sobre a receita com natureza `Revenue`** (`3.6.1`, `3.6.2`, dedução da receita bruta); IRPJ e CSLL como despesa (`4.5.1`, `4.5.2`) | nomes das sintéticas "provisórios até o contador" | "DL 1.598/77 art. 12 §1º III; Lei 6.404/76 art. 187 I"; "F-KE-1 (a)", "F-KE-2 (a)", "F-PCB-1R (a)" `:7-11` | [OBS ✔] `SK/kits/_shared/conteudoFiscalCanonico.ts:3-22`, `:57-88` |
| 3 | referencial 2025: cada conta → um código da tabela da RFB, o mesmo em Presumido e Real; três contas a receber no mesmo código; `3.2` → "(-) Vendas Canceladas e Devoluções de Vendas"; `3.4` → `3.01.01.01.01.98` | "3.4 → `.98`, delegação do contador via dono" | "PROPOSTA-REFERENCIAL-D1-2026-10-10 §0 e §1.1"; "descrição oficial da linha (`referential_accounts`, leiaute 2025)" | [OBS ✔] `SK/kits/_shared/referencial2025Canonico.ts:2-28`; `conteudoFiscalCanonico.ts:36-55`; [OBS] `referencialEmenda33.ts:9-17` |
| 4 | contas-padrão do perfil fiscal (8 campos → conta); o campo `pisDespesaAccountCode` aponta a conta de dedução da receita ("o nome do campo é histórico") | a instalação só preenche campo nulo | "F-PCB-1R" | [OBS ✔] `conteudoFiscalCanonico.ts:24-34`, `:90-97` |

- **Vigência:** o referencial tem `mappingVersion` (ano) por regime [OBS ✔] `kit.v6.ts:39-42`; as contas e o vínculo, só a versão do kit.
- **Classe:** fiscal. **Cenários de referência:** parcial e só de existência: um teste roda todo kit contra o catálogo de 2025 de
  `SK/__tests__/fixtures/referential-catalog-2025.json` ("1.123 contas … gate X2 #372"), conferindo `code` e `isAnalytic`
  [OBS] `SK/__tests__/kitReferentialCatalog.test.ts:1-14`. Ele prova que o código existe e é analítico no catálogo, não que é o
  código certo para a conta. **Estado:** assumida.

## REG-415 Sugestão de código de serviço (cTribNac e NBS) do kit

| k | O que o código faz | Condições e exceções | Fonte citada | Evidência |
|---|---|---|---|---|
| 1 | casa o nome do serviço com sinônimos de um catálogo de 7 entradas (texto normalizado, sequência de palavras) e devolve até 3 sugestões de `cTribNac` e `cNBS` | sem casamento e com classificador ligado, uma IA escolhe uma **chave** do catálogo; os códigos vêm do catálogo | "LC 116 6.01", "6.02", "4.01" (por entrada) | [OBS] `SK/models/suggestFromCatalog.ts:13-59`; `SK/services/ServiceFiscalSuggestionService.ts:42-102`; `SK/kits/_shared/catalogoServicosFiscais.ts:15-76` |
| 2 | o `cNBS` é "casado por descrição"; "a correlação oficial item ↔ NBS não foi baixada" | — | declarado em comentário | [OBS] `catalogoServicosFiscais.ts:6-8` |
| 3 | nada é gravado pela sugestão; o passo de instalação correspondente é vazio | — | "F-KE-3 b" | [OBS] `ServiceFiscalSuggestionService.ts:19-35`; `SK/services/KitInstallService.ts:302-309` |

O uso do código escolhido no documento é a REG-22 e a REG-24 do `INVENTARIO-REG.md`. **Classe:** fiscal.

## REG-416 Instalação e upgrade do kit

| k | O que o código faz | Condições e exceções | Evidência |
|---|---|---|---|
| 1 | instalação em 7 passos retomáveis: plano padrão, contas extras (cria só as que faltam), contas-padrão (só campo nulo), período, compilação do vínculo (só se não há `Active`), sugestões (vazio), referencial (só conta sem mapeamento no ano) | conta que já existe com nome ou natureza diferente fica como está | [OBS] `SK/services/KitInstallService.ts:182-207`, `:243-330`; SM-21; INV-34 |
| 2 | o regime que escolhe o bloco do referencial vem do pedido, senão do regime da empresa no ano, senão da unidade; sem regime, avisa e não mapeia | — | [OBS] `KitInstallService.ts:312-337` |
| 3 | upgrade compara o kit alvo com o **estado real** da unidade e separa: `additive` (aplica sozinho), `forward` (aplica com aviso, "só muda o futuro": vínculo novo ou alterado, conta sem partida alterada), `conflict` (vira pendência, 6 motivos) e avisos. Nada é removido | conta com partida nunca muda de natureza; ano com recibo da ECF ou fechado não é remapeado | [OBS] `SK/services/classifyKitDiff.ts:60-253`; `SK/models/kitUpgradeTypes.ts:10-24`; SM-22; SM-23 |
| 4 | vínculo novo ou alterado no upgrade dispara uma compilação (nova `bindingVersion`); os lançamentos anteriores ficam como estão (REG-413.5) e os mappers não são recarregados (REG-413.6) | — | [OBS] `SK/services/KitUpgradeService.ts:257-281` |
| 5 | aceitar a pendência `field_set_by_user` é o único caso em que o valor do kit sobrescreve um campo do usuário; `referential_mapped_differently` troca o mapeamento se o ano não está congelado | — | [OBS] `SK/services/KitPendingService.ts:189-207` |
| 6 | upgrade de versão ≤ 5 para ≥ 6 exige antes a migração do plano de 4 níveis (409) | — | [OBS] `KitUpgradeService.ts:147-150` |

## REG-417 Ajuste papel → conta

| k | O que o código faz | Condições e exceções | Evidência |
|---|---|---|---|
| 1 | qualquer papel do vínculo do kit instalado pode ser apontado para outra conta: os 13 papéis do vínculo vigente, incluídas as receitas, o estoque, a contra-receita e cada meio de pagamento | — | [OBS] `SK/services/RoleAccountOverrideService.ts:54-61`, `:172-176`; [OBS ✔] `SK/services/applyRoleOverrides.ts:16-35` |
| 2 | a conta nova tem de estar viva no escopo, ser analítica e ter natureza da tabela do papel-base (REG-412.3) | para `caixa-por-metodo:<qualquer meio>`: Asset ou Liability | [OBS] `RoleAccountOverrideService.ts:104-108`; [OBS ✔] `BVS:86-99` |
| 3 | grava o ajuste (um vivo por papel), audita e **recompila**: nova versão `Active`. Compilação reprovada desfaz o ajuste (422) | `motivo` fica na linha, fora da auditoria | [OBS] `RoleAccountOverrideService.ts:110-128`, `:183-208`; INV-34 |
| 4 | o ajuste não tem data de início (o pedido leva só unidade, conta e motivo); os lançamentos anteriores não são tocados | — | [OBS] `SK/dtos/RoleAccountOverrideDto.ts:12-18`; schema:1677-1693; "não localizado" (coleta) |
| 5 | depois do ajuste a recarga dos mappers não é chamada (REG-413.6): o processo em execução segue com a versão anterior do vínculo até a próxima recarga | o rastro grava a versão que de fato lançou: "os mappers só recarregam no boot (F9), então a versão ativa num instante não é necessariamente a que lançou" | [OBS ✔] `SK/services/KitTraceService.ts:11-14`; busca de REG-413.6 |

## REG-418 Quem lê a conta pelo papel e quem lê por código fixo

A venda grava na conta do **papel** (REG-404.1), e o papel pode ser ajustado (REG-417). Os leitores:

| k | Leitor | Como acha a conta | Evidência |
|---|---|---|---|
| 1 | reclassificação mensal de IBS/CBS (REG-17 do `INVENTARIO-REG.md`) | pelos papéis `receita-serviço` e `receita-revenda` dos vínculos ativos; sem vínculo, `3.1` e `3.3`; dois vínculos divergentes → 400 | [OBS ✔] `factory:504-529`; busca `SA/services/IbsCbsAssessmentService.ts:333-337` |
| 2 | receita bruta por atividade do Presumido e da ECF (REG-04, REG-08) | códigos fixos `3.1`, `3.3`, `3.4`; qualquer outra conta `Revenue` analítica com movimento → 400 | [OBS ✔] `RBA:20-22`, `:69-85`, `:108-116` |
| 3 | montagem da NFS-e, da NF-e/NFC-e e da nota de pacote vencido (REG-23, REG-24) | soma o crédito do lançamento da venda na conta fixa `3.1`, `3.3` ou `3.4` | [OBS ✔] `SA/services/FiscalDocumentEmissionService.ts:913-915`, `:1139-1143`; busca `:1324` |
| 4 | subrazão da receita fiscal (LIN-03) | refaz o rateio e lê o resultado pelos códigos `3.1` e `3.3` do rateador | [OBS ✔] `SA/services/ReceitaFiscalService.ts:50-63` |
| 5 | conferência de estoque (posição × razão) | código fixo `ESTOQUES_CODE` | SOT-03 |
| 6 | DRE: devoluções e CMV | prefixos fixos `3.2` e `4.2` | busca `SA/services/StatementMappingFixture.ts:27`, `:41` (parte "fechamento") |
| 7 | título do CRM (REG-410) | código fixo `3.1` | [OBS] `br/CrmReceivableBridge.ts:50` |

- **Consequência lida no código:** unidade que ajusta `receita-serviço` para outra conta de receita passa a ter movimento numa
  conta fora do conjunto de k=2: a apuração do Presumido responde 400 [INF: do filtro de `RBA:69-85`, não executado]; a montagem
  da NFS-e passa a somar zero na `3.1` [INF: de `:913-915`]; o IBS/CBS segue o ajuste (k=1).

---

# Parte D: linhagem

"Baixa" foi lida como a baixa do A Receber pelo recebimento (LIN-402) e a baixa de estoque (LIN-404). Para LIN-401 a LIN-404:

- **Registro (comum):** o lançamento guarda `sourceType`, `sourceId`, `bindingId` e `bindingVersion` [OBS ✔] busca `PS:410-411`;
  schema:846-847. Em produção todo mapper nasce do vínculo com `bindingRef` (`feeder:94-95` [OBS]; `IEM:57` [OBS ✔]), e a linha
  do vínculo é imutável e guarda as contas por papel (REG-413.1): **as contas usadas se reconstroem**. A rota de rastro devolve
  evento, arquétipo e versão [OBS ✔] `SK/services/KitTraceService.ts:23-43`. **Não fica guardado:** a versão do código do
  arquétipo, do intérprete e do rateador; a decomposição por atividade usada no rateio; a versão do kit. Lançamento manual, de
  subrazão (AP, AR, CRM) e anterior ao registro tem os dois campos nulos [OBS] `S/routes/docs/accounting-kit.paths.ts:166`
  (busca). A partida não guarda nada sobre a regra [OBS] schema:1018-1038.
- **Recálculo (comum):** nada recalcula. Reemitir o mesmo evento devolve o lançamento que já existe, sem comparar (REG-411.4).
  Trocar o vínculo, ajustar um papel ou atualizar o kit não toca lançamento feito (REG-413.5). Em período fechado o evento é
  pulado com pendência e o reconcile tenta de novo (EFX-21).

## LIN-401 Lançamento de receita da venda (`sale.finalized`)

- **Onde aparece:** razão, balancete e DRE; base do Presumido e da ECF (k=2 da REG-418); valor das notas (k=3); subrazão fiscal.
- **Origem:** `sales.totalAmount`, `date`, `unitId`, `discountKind`; `saleItems.quantity`, `unitPrice`, `discountCents`, tipo.

| Etapa | Regra | Local | Evidência |
|---|---|---|---|
| decidir se emite (status, tabela, total) | REG-405.1 | `br/SaleSalesAccountingBridge.ts:47-85` | [OBS] |
| somar subtotais por atividade | REG-405.5 | `br/saleItems.ts:63-122` | [OBS] |
| montar o evento (total em reais, dia da venda) | REG-405.7 | `br/SaleSalesAccountingBridge.ts:88-100` | [OBS] |
| achar o mapper da unidade | REG-404.1 | `SA/sync/AccountingSyncService.ts:137` | [OBS] |
| reais → centavos; ratear; trocar a conta do rateador pela do papel | REG-405.3, .4; REG-404.5 | `SB/interpreter/money.ts:35-47`; `split:32-55`; `interp:212-237` | [OBS ✔] nos dois últimos |
| conferir conta, período, equilíbrio, idempotência; numerar e gravar | REG-411 | `PS:340-429` | [OBS] |

- **Dependentes:** recebimento (exige este lançamento), devolução, cancelamento, CMV (mesmo gatilho), subrazão fiscal, notas,
  apuração.
- **Recálculo:** o comum. Venda já lançada cujo total ou itens mudam: a reemissão cai na idempotência e o lançamento fica com o
  valor antigo, sem aviso [INF: de `PS:354-366` com a reemissão na atualização registrada na EFX-21; a edição de venda finalizada
  não foi exercitada].

## LIN-402 Lançamento de recebimento (`sale.settled`)

- **Origem:** `sales.paymentStatus`, `paymentMethod`, `paidAt`, `totalAmount`; existência do lançamento de abertura.

| Etapa | Regra | Local | Evidência |
|---|---|---|---|
| decidir se emite e achar a abertura | REG-406.1 | `br/SaleSettlementBridge.ts:54-106` | [OBS] |
| valor cheio, dia do pagamento, meio como texto | REG-406.4, .5 | `:111-122` | [OBS] |
| conta de débito pela sub-chave do meio no vínculo | REG-406.2, .3 | `interp:179-188` | [OBS] |
| guarda do pacote (sem efeito no vínculo publicado) | REG-406.7 | `interp:360-373` | [OBS ✔] |
| gravar | REG-411 | `PS` | [OBS] |

- **Dependentes:** recebimento do regime de caixa (REG-12, LIN-03); conciliação; saldo de pacote quando o meio é `Package Balance`.

## LIN-403 Lançamentos de devolução e de estorno por cancelamento

- **Origem:** `sales.status`, `totalAmount`, `returnedAt`, `reason`; os lançamentos da venda achados por origem.

| Etapa | Regra | Local | Evidência |
|---|---|---|---|
| devolução: evento pelo total, dia da devolução | REG-407.1, .2 | `br/SaleReversalBridge.ts:133-158` | [OBS ✔] |
| devolução: D `contra-receita` / C `controle-recebível` | REG-412.2 | `SB/archetypes/ReversalArchetype.ts:35-38` | [OBS] |
| cancelamento: estornar cada lançamento da venda, com a data de hoje | REG-407.4, .5 | `br/SaleReversalBridge.ts:78-130`; `PS:582-717` | [OBS ✔] ponte; [OBS] motor |

- **Registro:** o estorno guarda `sourceType 'reversal'`, o id do original e o motivo no histórico [OBS] `PS:659-683`; os campos de
  vínculo do estorno não foram conferidos.
- **Dependentes:** subrazão fiscal (linha negativa no dia do estorno ou da devolução); apuração (REG-407.7); estoque (não é
  tocado, REG-407.6).

## LIN-404 Lançamento de custo (`sale.cogs`) e a baixa de estoque

- **Origem:** itens `Product` com `productId` e `quantity`; `InventoryItem.totalValueCents` e `qtyOnHand` no momento da baixa.

| Etapa | Regra | Local | Evidência |
|---|---|---|---|
| agregar quantidade por produto | REG-409.4 | `INVS:229`, `:531-538` | [OBS] |
| custo = arredondar(valor total × quantidade ÷ saldo); baixar posição e gravar o movimento `COGS` | REG-409.2, .3 | `INVS:251-276` | [OBS ✔] até `:262` |
| somar o custo da venda e emitir `sale.cogs` | REG-409.5 | `br/SaleSalesAccountingBridge.ts:169-187` | [OBS ✔] |
| D `custo-mercadoria-vendida` / C `estoque` pelo vínculo | REG-409.1 | `SB/archetypes/CogsArchetype.ts:37-40` | [OBS] |

- **Registro:** o movimento guarda quantidade, valor, data e origem; não guarda o custo médio nem o saldo de que o valor saiu
  [OBS] schema:1598-1614. Repetir a baixa reusa o valor do movimento gravado [OBS ✔] `INVS:240-249`.
- **Recálculo:** o custo de uma baixa depende do valor e do saldo naquele instante; entrada de compra lançada depois, ou estorno
  de compra, não refaz baixas já feitas [INF: nenhum caminho de recálculo na leitura integral de `INVS` pela coleta]. Cancelar a
  venda estorna o lançamento e deixa a baixa (REG-407.6).

---

# Achados

Escala: Impacto (I), Risco (R) e Esforço (E) de 1 a 3; Score = I × R ÷ E. D = reversibilidade da **ação recomendada**, pelo que o
diff tocaria. Status inicial de todos: **aberto**. Nenhum achado afirma que uma conta ou regra diverge da norma: isso está em
Questões abertas.

| ID | Tipo | Descrição | Evidência | Dimensão: sintoma | Classe | D | I | R | E | Score | Ação recomendada | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| F-418.1 | mesma regra aplicada de formas diferentes | a conta de receita, de estoque e de devolução é lida pelo papel do vínculo num leitor e por código fixo em seis, e nada no código avisa quem ajusta um papel | [OBS ✔] REG-418 k=1 a 4; REG-417.1 | AX/DX: quem lê a tabela de papéis ou a tela de ajuste não descobre que a apuração e a nota leem `3.1`/`3.3` fixos | Representação | D1: só comentário | 2 | 3 | 1 | 6.00 | JSDoc em `ROLE_ALLOWED_NATURES` com a lista "papel → leitores que usam código fixo", como está hoje | aberto |
| F-417.1 | regra sem vigência | o ajuste papel → conta, a pendência aceita e o upgrade do kit gravam uma versão `Active` nova e não recarregam os mappers: o processo segue lançando pela versão anterior até a próxima recarga (boot, ou a ativação de qualquer unidade), e o ajuste não tem data de início | [OBS ✔] REG-413.6; REG-417.4, .5 | UX: a resposta diz `Active` com a versão nova e a venda seguinte ainda cai na conta antiga; o instante em que passa a valer depende de reinício | Correção | D3: muda a conta dos lançamentos seguintes, visível ao usuário | 3 | 3 | 2 | 4.50 | depois de Q-C1: recarregar depois dessas três compilações, como a rota do vínculo já faz. Muda conta de destino: **exige validador e cenário de referência externo** | aberto |
| F-407.1 | dependente que não recalcula | cancelar a venda estorna o CMV no razão e não devolve quantidade nem valor ao estoque valorado; `reverseStockForSale` não tem chamador | [OBS ✔] REG-407.6; `GAP-MAP.md:202` (anotado como fora de escopo do #849) | UX: a conta de estoque e a posição valorada passam a diferir [INF]; o custo das baixas seguintes sai de uma posição menor [INF] | Correção | D4: escreve posição e movimento de estoque; cancelamentos antigos pedem reparo de dado | 3 | 3 | 2 | 4.50 | depois de Q-C4: o cancelamento chama a devolução ao estoque ao custo original. Muda valor calculado: **exige validador e cenário de referência externo** | aberto |
| F-404.1 | mesma regra aplicada de formas diferentes | a classificação da venda está escrita duas vezes: nos 5 mappers à mão (só teste) e no vínculo com os arquétipos (produção); o cabeçalho de cada mapper o descreve como a regra viva | [OBS ✔] REG-404.3 | DX/AX: quem quer mudar a conta de um evento edita o mapper e nada muda em produção (o golden acusa a diferença, não o motivo) | Representação | D1: só comentário | 2 | 2 | 1 | 4.00 | cabeçalho dos 5 mappers: "referência do golden; em produção a conta vem do vínculo ativo da unidade" | aberto |
| F-406.1 | mesma regra aplicada de formas diferentes | "Package Balance nunca resolve para caixa" é guarda no mapper à mão e não tem efeito no intérprete com o vínculo publicado; o ajuste aceita conta `Asset` para `caixa-por-metodo:Package Balance` | [OBS ✔] REG-406.6, .7; REG-417.2 | UX: um ajuste manda o consumo de pacote para conta de ativo sem erro | Correção | D3: recusa nova (422) visível no ajuste e na compilação | 3 | 1 | 1 | 3.00 | natureza permitida por sub-chave: `Package Balance` só `Liability`. Decide conta de destino permitida: **exige validador e cenário de referência externo** | aberto |
| F-407.2 | mesma regra aplicada de formas diferentes | a devolução debita `3.2`; a apuração do Presumido e a ECF recusam `3.2` com movimento (teste afirma), o referencial do kit a classifica como dedução da receita e o comentário do gate diz que devoluções entram como débito | [OBS ✔] REG-407.7; REG-414.3 | UX: unidade com uma devolução no período recebe 400 ao apurar ou gerar a ECF | Produto | D1: nenhuma mudança de código | 3 | 2 | 2 | 3.00 | nenhuma no código; Q-C2 | aberto |
| F-405.2 | regra sem cenário de referência | REG-404 a REG-418: nenhum caso com esperado de origem externa para conta de débito e crédito; o golden compara o intérprete com os mappers do próprio repositório | [OBS] cabeçalhos de teste (coleta); REG-414 (catálogo: só existência) | AX: não há como dizer que a conta está certa sem um profissional | Produto | D1 | 3 | 3 | 3 | 3.00 | nenhuma no código; Q-C6 | aberto |
| F-412.1 | mesma regra aplicada de formas diferentes | o comentário do alimentador diz "ninguém chama este serviço ainda"; a fábrica o chama no boot e a cada recarga | [OBS] `feeder:46-49` × [OBS ✔] `factory:2690` | AX: o comentário nega o caminho de produção da REG-404.1 | Representação | D1 | 1 | 2 | 1 | 2.00 | corrigir o comentário | aberto |
| F-418.2 | mesma regra aplicada de formas diferentes | todo papel é ajustável, e seis leitores dependem do código padrão (F-418.1) | [OBS ✔] REG-417.1; REG-418 | UX: ajuste aceito que depois bloqueia a apuração ou zera a nota [INF] | Produto | D3 | 3 | 2 | 3 | 2.00 | Q-C3 | aberto |
| F-411.1 | dependente que não recalcula | origem repetida devolve o lançamento antigo sem comparar valor nem contas | [OBS ✔] `PS:354-366`; EFX-21 | UX: venda alterada depois de lançada fica com o valor antigo no razão, sem aviso [INF] | Produto | D3 | 3 | 2 | 3 | 2.00 | Q-C8 | aberto |
| F-407.3 | dependente que não recalcula | a devolução lança só `3.2` contra A Receber: não olha recebimento, CMV, estoque nem pacote | [OBS ✔] REG-407.3; `GAP-MAP.md:201` (pacote aberto, BRIEF pendente) | UX: venda recebida e devolvida deixa A Receber com saldo credor e o custo no resultado [INF] | Produto | D3 | 3 | 2 | 3 | 2.00 | Q-C4 | aberto |
| F-403.1 | regra sem validador | o de-para conta → código referencial (plano padrão e kits) está marcado "provisório" no código, e a decisão que o originou registra as confirmações "sem assinatura" | [OBS ✔] `plano:278`, `:290`; decisão `:24`, `:35` | AX: o que vai para a ECD e a ECF não tem validação registrada | Produto | D1 | 3 | 2 | 3 | 2.00 | nenhuma no código; Q-C6 | aberto |
| F-415.1 | regra sem fonte | o `cNBS` sugerido é "casado por descrição"; "a correlação oficial item ↔ NBS não foi baixada" | [OBS] `catalogoServicosFiscais.ts:6-8` | UX: sugestão de NBS sem fonte oficial por trás | Produto | D1 | 2 | 2 | 2 | 2.00 | nenhuma no código; Q-C6 | aberto |
| F-405.1 | regra sem fonte | regras de rateio sem fonte citada: venda sem decomposição vai inteira para serviço; diferença entre itens e total é rateada pela proporção; o resto de centavo cai na revenda | [OBS ✔] REG-405.4, .6 | AX: não há de onde conferir essas três escolhas | Produto | D1 | 2 | 2 | 3 | 1.33 | nenhuma no código; Q-C7 | aberto |
| F-L401.1 | resultado sem registro da regra usada | o lançamento guarda a versão do vínculo (contas), não a do código que o interpretou (arquétipo, rateador) nem a decomposição por atividade usada | [OBS ✔] Parte D, Registro | AX: dois lançamentos da mesma versão de vínculo podem ter saído de rateadores diferentes sem marca | Produto | D4: campo novo (zona proibida) | 1 | 2 | 3 | 0.67 | nenhuma agora | aberto |

Total: **15 achados**: 3 de Correção, 3 de Representação e 9 de Produto. **18 fichas de regra e 4 fichas de linhagem.**
Estado das 18 fichas de regra: **0 validadas, 18 assumidas**. Registro parcial: REG-401.3 e REG-414.3 têm fonte citada e teste
contra dado de origem externa (a regra de nível "literal" do manual e o catálogo do gate X2), sem validador nomeado.

---

# Fechamento

## 1. Cobertura

**Caminhos do pedido:** todos existem (conferidos com Glob). Nenhum ausente.

**Lido por inteiro pela sessão principal:** `plano`; `mp/SaleFinalizedMapper.ts`, `SaleSettledMapper.ts`, `SaleReturnedMapper.ts`,
`SalePackageSoldMapper.ts`, `SaleCogsMapper.ts`, `split`; `IEM`; `RBA`; `SK/registry.ts`, `SK/models/kitTypes.ts`,
`SK/services/applyRoleOverrides.ts`, `KitTraceService.ts`, `SK/kits/beautySalon/kit.v6.ts`,
`SK/kits/_shared/conteudoFiscalCanonico.ts`, `referencial2025Canonico.ts`.

**Lido em trechos pela sessão principal** (as linhas com ✔): `factory` (444-529, 2656-2692), `S/server.ts` (24-47), `PS` (352-367),
`INVS` (234-263, 282-295, 476-511), `br/SaleSalesAccountingBridge.ts` (96-201), `br/SaleReversalBridge.ts` (76-163), `interp`
(196-237, 330-392), `BVS` (50-101), `SB/fixtures/saleBinding.ts` (102-129), `FiscalDocumentEmissionService.ts` (906-919,
1136-1149), `ReceitaFiscalService.ts` (44-69), `GAP-MAP.md` (linhas 201 e 202), a decisão de 10/10 (1-40).

**Lido por inteiro só pela coleta** (4 leitores; nada reaberto além das linhas ✔): `PS`, `INVS`, `SA/sync/AccountingSyncPort.ts`,
`AccountingSyncService.ts`; os 7 arquivos de `br/`; em `SB/`: `models/`, `dtos/AccountingBindingDto.ts`, `archetypes/` (8),
`fixtures/` (4), `interpreter/` (3), os 4 serviços, `repositories/AccountingBindingRepository.ts`, `runtime/mapperReload.ts`,
`scope/BindingScope.ts`; em `SK/`: `dtos/SectorKitDto.ts`, `KitUpgradeDto.ts`, `RoleAccountOverrideDto.ts`, `models/` (5),
`kits/` (16), os serviços de instalação, upgrade, pendência, ajuste, sugestão e `classifyKitDiff.ts`, 3 repositórios; no `schema`,
os models `Account`, `JournalEntry`, `Posting`, `InventoryItem`, `StockMovement`, `AccountingBinding`, `KitInstallation`,
`KitUpgradeRun`, `KitUpgradePending`, `RoleAccountOverride`.

A coleta bruta dos 4 leitores (cerca de 620 linhas de tabela, **não conferida** além das linhas ✔) ficou fora do repositório, na
pasta de notas das sessões: `REG-coleta-bruta-classificacao-1-posting-estoque.md`, `-2-pontes.md`, `-3-vinculo.md` e `-4-kits.md`.
Ela tem mais regras do que as fichadas aqui (por exemplo, o detalhe de cada passo de instalação e cada motivo de pendência).

**Não lido:**
- `SB/`: `controllers/accountingBindingController.ts`, `policies/`, `repositories/IAccountingBindingRepository.ts`,
  `dtos/CompileBindingDto.ts`, `ActivateDefaultBindingDto.ts`.
- `SK/`: `controllers/` (2), `policies/`, `dtos/KitInstallationDto.ts`, `KitTraceDto.ts`, `ServiceFiscalSuggestionDto.ts`, as 3
  interfaces de repositório, `kitTracePorts.ts`, `serviceFiscalSuggestionPorts.ts`, `kits/*/published.json`.
- Adaptadores das portas do kit na `factory` (`createAccountIfAbsent`, `fillNull*`, `updateAccountIfUnused`): a regra "só campo
  nulo" e "só conta sem partida" consta só do contrato da porta.
- Chamados pelas pontes e não lidos: `S/lib/saleLine` (`classifyItem`, que decide serviço × produto × pacote), `SA/models/dates`
  (`saleDayAsWritten`, `scopeDay`, `scopeToday`), `SA/models/money.ts`, `PackageBalanceService`, `ReceivableService`,
  `RegisterPaymentService`, `SalesCancellationService`, `S/sales/stockSync.ts` (estoque da tabela dinâmica).
- `S/jobs/accountingSyncReconcile.job.ts` (o reconcile reemite os mesmos eventos; se aplica as mesmas regras não foi conferido),
  `S/jobs/migratePlano4NiveisCli.ts`, `S/jobs/seedAccountingFixtureCli.ts`, `S/jobs/installSectorKitCli.ts`.
- Contas a pagar e a receber formais, liquidação bancária, encargos e descontos (`PayableService`, `Receivable*`,
  `BankSettlement.model.ts`): a classificação desses lançamentos **não** foi fichada; só as chamadas de estoque do AP foram vistas.
- `SA/services/StatementMappingFixture.ts`, `ReferentialMappingService.ts`, `TieOutDiagnosticService.ts`: só por busca (pertencem à
  parte "fechamento").
- Testes: só cabeçalhos (25 a 35 linhas) de 19 arquivos; nenhum corpo de teste lido. `docs/adr/ADR-P1-binding-press.md`,
  `ADR-INCR-REVENUE-SPLIT-by-nature.md`, `ADR-INCR-INVENTORY-stock-subledger.md`, `ADR-PLANO-CONTAS-4-NIVEIS.md`: não lidos.
- `my-app/**`: não varrido.

**Proporção de evidência:** dos 7 achados de Score ≥ 3, seis têm a linha de sustentação reaberta (F-418.1, F-417.1, F-407.1,
F-404.1, F-406.1, F-407.2); F-405.2 se apoia em cabeçalhos de teste lidos só pela coleta. F-417.1 e F-407.1 se apoiam em
**ausência** de chamada, conferida por busca em `server/src` fora de `__tests__`; os efeitos marcados [INF] não foram executados.

**Fora do tema, visto de passagem e não conferido** (para a sessão que coordena): a coleta relata que a busca de estorno já
existente em `PS:609-616` usa `'reversal'` fixo e o estorno de encerramento grava `'closing'` (`:642-643`); e o `catch` do CMV em
`br/SaleSalesAccountingBridge.ts:189-190` lê `.code`, enquanto o comentário de `:113-115` diz que o campo certo é `errorCode`
[OBS ✔ nesta última].

## 2. Abaixo do piso

Contagem **parcial**, só do que foi visto:

| Diretório | O quê | Quantos |
|---|---|---|
| `SB/fixtures` | textos de histórico por evento (`descriptionTemplate`) | 12 |
| `SB/`, `SK/` | cargas de auditoria e mensagens de erro | não contado |
| `SK/models` | normalização de texto da sugestão por serviço (stopwords, plural) | 1 |
| `SA/sync` | parâmetros de retentativa (3 tentativas, 50 ms) e lista de erros transitórios | 2 |
| `br/` | tipo do tomador pelo documento do cliente (usado pela nota, não pelo lançamento) | 1 |

**Total contado: 16.**

## 3. As 10 ações de maior score com Classe = Representação e D ≤ D2

Só três achados atendem ao critério. Nenhuma muda resultado calculado nem conta de destino.

| # | ID | Ação | Score | D |
|---|---|---|---|---|
| 1 | F-418.1 | JSDoc em `ROLE_ALLOWED_NATURES`: papel → leitores que usam código fixo | 6.00 | D1 |
| 2 | F-404.1 | cabeçalho dos 5 mappers à mão: referência do golden; produção usa o vínculo | 4.00 | D1 |
| 3 | F-412.1 | corrigir o comentário do alimentador ("ninguém chama") | 2.00 | D1 |

## 4. Achados de Classe = Correção, por score

Os três mudam conta de destino ou valor calculado: **só recomendação; exigem validador e cenário de referência externo.**

| # | ID | Defeito | Ação recomendada | Score | D | Depende de |
|---|---|---|---|---|---|---|
| 1 | F-417.1 | ajuste de papel, pendência aceita e upgrade do kit ativam versão nova do vínculo sem recarregar os mappers; a conta nova só vale depois de reinício ou da ativação de outra unidade | recarregar depois dessas compilações | 4.50 | D3 | Q-C1 |
| 2 | F-407.1 | cancelamento estorna o CMV no razão e não devolve ao estoque valorado | o cancelamento chama a devolução ao estoque ao custo original; reparo dos cancelamentos antigos | 4.50 | D4 | Q-C4 |
| 3 | F-406.1 | guarda "Package Balance nunca caixa" sem efeito no intérprete; ajuste aceita conta de ativo | natureza permitida por sub-chave do meio | 3.00 | D3 | Q-C3 |

F-417.1 e F-407.1 são [OBS] de ausência de chamada; nenhum dos três foi reproduzido em execução.

## 5. Questões abertas

**Q-C1: quando o ajuste de papel e o upgrade do kit passam a valer? (F-417.1)**
- Alternativas: (a) recarregar logo depois da compilação; (b) data de início gravada no ajuste; (c) manter como está e dizer na
  resposta que vale a partir da próxima recarga.
- Recomendação: (a). Fecha a diferença entre o que a resposta diz e o que o processo faz. Custo: muda a conta dos lançamentos
  seguintes na hora; com mais de um processo a recarga continua local. (b) pede campo novo (zona proibida).
- Bloqueado: F-417.1.

**Q-C2: suspeita a validar — devolução e a base do Presumido (F-407.2)**
- O código: a devolução debita `3.2`; a apuração só aceita movimento em `3.1`, `3.3` e `3.4` e responde 400 para `3.2`; o
  referencial do kit põe `3.2` em "(-) Vendas Canceladas e Devoluções de Vendas". Pelo mesmo filtro, as contas `3.5.x` (juros,
  multas e descontos recebidos, natureza `Revenue`) com movimento também reprovariam [INF: de `RBA:69-78` e `plano:102-105`; sem
  teste localizado].
- Alternativas: (a) manter o bloqueio; (b) a apuração trata `3.2` como redutora; (c) a devolução debita a própria conta de receita.
- Recomendação: nenhuma sem validador; o default é o comportamento de hoje. Custo de (b) e (c): mudam resultado calculado.
- Bloqueado: F-407.2.

**Q-C3: quais papéis podem ser ajustados enquanto seis leitores usam o código padrão? (F-418.2, F-406.1)**
- Alternativas: (a) restringir o ajuste aos papéis que nenhum leitor fixo usa; (b) os leitores passam a seguir o papel, como o
  IBS/CBS; (c) manter e avisar na tela.
- Recomendação: (b) é a que elimina a segunda fonte; custo alto (toca apuração, notas e conferência de estoque, todas sem cenário
  de referência). Até lá, (a) para receita, estoque e `Package Balance`.
- Bloqueado: F-418.2, F-406.1.

**Q-C4: o que a devolução e o cancelamento devem desfazer? (F-407.1, F-407.3)**
- Suspeitas a validar: devolução de venda já recebida deixa A Receber credor; devolução não desfaz CMV nem estoque; cancelamento
  desfaz o CMV no razão e não o estoque; estorno do cancelamento sai com a data de hoje, não a da venda.
- Alternativas para o estoque: (a) cancelamento e devolução devolvem ao custo original (o método existe); (b) só o cancelamento.
- Recomendação: decidir junto com o BRIEF de devolução de pacote que o `GAP-MAP.md:201` cita. Bloqueado: F-407.1, F-407.3.

**Q-C5: venda com pacote e outro item (REG-408.2)**
- A ponte trata como venda comum e reconhece receita pelo total. O comentário diz que a venda mista é barrada antes; a validação
  não foi localizada (`SalesPlugin` não lido). Verificar antes de qualquer conclusão. Nada bloqueado.

**Q-C6: quem valida as contas de destino e o de-para referencial? (F-405.2, F-403.1, F-415.1)**
- Alternativas: (a) cenário de referência assinado por contador para cada evento de venda e para o referencial; (b) aceitar a
  delegação registrada em 10/10 como validação.
- Recomendação: (a). (b) contradiz a própria decisão, que pede assinatura. Bloqueado: a passagem de qualquer ficha a "validada".

**Q-C7: suspeitas a validar no rateio e na liquidação (F-405.1)**
- Venda sem itens classificados vai inteira para serviço; desconto de cabeçalho rateado pela proporção dos itens; cartão lançado
  pelo bruto, sem taxa; custo médio arredondado a cada baixa; período pelo mês em UTC da data.
- Recomendação: levar como lista ao validador; nenhum vira achado sem resposta.

**Q-C8: venda alterada depois de lançada (F-411.1)**
- Alternativas: (a) impedir a alteração de valor de venda já lançada; (b) estornar e relançar; (c) comparar e gravar aviso.
- Recomendação: (c) primeiro (aditivo), depois decidir entre (a) e (b). Antes, confirmar que a edição é possível (não exercitado).

