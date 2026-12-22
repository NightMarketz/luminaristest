# BE-INCR-FECHAMENTO-DEMONSTRACOES-NOTAS-ECD — BRIEF das fatias 3 a 5: DLPA/DMPL, notas explicativas e registros J210, J215 e J800 da ECD (servidor e tela)

> **Verdade:** hoje o sistema não monta a demonstração do patrimônio líquido, não guarda nota explicativa e a ECD sai
> sem J210, J215 e J800. O contador faz as três coisas fora, em planilha e em Word.
> **Risco:** os registros da ECD só se provam no programa da Receita (PVA). Duas regras do manual têm mais de uma
> leitura (§7): por isso eles nascem **desligados** e só ligam depois do teste no [[H1]]. Relatório e notas valem sem isso.

- **Nó:** [`FECHAMENTO-ASSISTIDO`](../plano/nos/FECHAMENTO-ASSISTIDO.md) · **Desenho:** [`PRE-ADR-FECHAMENTO-ASSISTIDO`](../adr/PRE-ADR-FECHAMENTO-ASSISTIDO.md) §4.2, §4.3, §6 (itens 1 a 7 e 23 a 33) e §7
- **BRIEFs irmãos:** [fatia 1, checklist](BE-INCR-FECHAMENTO-ASSISTIDO-brief.md) · [fatia 2, conciliação de contas](BE-INCR-FECHAMENTO-CONCILIACAO-CONTAS-brief.md)
- **Base lida:** `6c508e927` (fatia 1 revista; código igual ao da `origin/main` em `d0d83da9c`, 22/12/2026). Toda `arquivo:linha` é dessa base.
- **Autor:** `sessao-planejamento` (agente). Não é `executa`. Nenhum código foi escrito. **Lei e leiaute:** [`pesquisas-legais/fechamento-pecas/relatorio.md`](../../pesquisas-legais/fechamento-pecas/relatorio.md).
  Leiaute: **Manual de Orientação do Leiaute 9 da ECD, anexo ao ADE Cofis nº 01/2026, atualização de maio de 2026**
  (236 pp., sha256 `bc63f0a893ce…`), a edição vigente na página oficial em **22/12/2026**.

## Resumo para o dono

```
RESUMO PARA O DONO
O QUE MUDA:     três coisas que o contador hoje faz fora do sistema passam a sair dele:
                1) a demonstração de lucros acumulados (DLPA) ou das mutações do patrimônio líquido (DMPL);
                2) as notas explicativas, com números que vêm da contabilidade e aprovação do contador;
                3) essas duas peças dentro do arquivo da ECD (livro digital), quando o contador pedir.
POR QUÊ:        1) a norma contábil exige a DLPA de toda empresa que atendemos, e notas da pequena empresa e do
                   Lucro Real;
                2) número digitado à mão em nota fica errado quando o balanço muda; aqui a tela avisa;
                3) três itens do checklist de dezembro passam a funcionar.
VALE PARA:      toda unidade com contabilidade. A escolha DLPA ou DMPL e "nota é obrigatória?" saem do porte e do
                regime. Fica de fora: o PDF dessas peças (falta em outro item), a DFC dentro da ECD e relatórios
                montados pelo usuário.
COMO FICA:      antes:  planilha e Word → anexar à mão no programa da Receita.
                depois: Contabilidade → "Patrimônio líquido" mostra a demonstração do ano, com o ano anterior ao lado.
                        Contabilidade → "Notas explicativas" → usar os modelos → editar → o contador aprova.
                        Compliance → gerar ECD → marcar "incluir demonstração" e "incluir notas" (quando liberado).
CUSTO E RISCO:  8 PRs, 6 com revisão independente. Risco: a ECD com os registros novos ser recusada pelo programa da
                Receita. Saída: eles só ligam depois do teste; desligados, o arquivo sai idêntico ao de hoje.
VOCÊ DECIDE:    nada novo. Seguem com o contador 5 perguntas (§7); nenhuma trava o início.
```

## 0. Contexto fixo

- **Item a planejar:** DLPA/DMPL, notas explicativas e os registros J210, J215 e J800 do nó
  (`docs/plano/nos/FECHAMENTO-ASSISTIDO.md:30-35`) e as telas. Origem: lacuna `L-20261222-150452-c12b`.
- **Autorização:** dono, chat, 22/12/2026, questionário: *"Aceitar as recomendações, com reconferência (Recomendado)"*
  (ratifica F-FA-0..13) e *"Plano agora, código depois (Recomendado)"*. Fonte: `D-2026-12-22-LIDER-DE-MERCADO` (#1731) e
  `docs/plano/decisoes/D-2026-12-22-FECHAMENTO-ASSISTIDO-FORKS.md`. O campo `autorizacao` do nó diz: "Cobre o PRE-ADR,
  esta nota e o BRIEF. Não cobre código". **Cobre exatamente este documento.**
- **Forks já ratificados que este BRIEF aplica, sem reabrir:** F-FA-6 (c) (classificação por regra, com troca manual
  por partida), F-FA-7 (a) (porte pela receita do ano anterior, com troca manual no perfil fiscal), F-FA-8 (b) (ECD
  atrás de flag desligada até o PVA), F-FA-9 (c) (texto com variáveis **e** `.rtf` enviado), F-FA-10 (a) (só o contador
  ativo aprova nota; sem contador, o dono), F-FA-12 (a) (modelos em código), e o ajuste "país na borda" de cada um.
- **Nós vizinhos:** consome [[CONT-02]], [[C11]], [[C12]] (ECD), [[PAIS-NA-BORDA]] e o `PRESUMIDO-TETO-78MI` (medida da
  receita do ano anterior). É consumido pela fatia 1 (ids `EQUITY_STATEMENT_TIES_OUT`, `NOTES_APPROVED` e
  `MANAGEMENT_LETTER_ATTACHED`) e pelo `EXPORT-RELATORIOS` (PDF; ver §8).

## 1. O que o código e a norma dizem hoje

Caminhos a partir de `server/src/features/accounting/`, salvo quando começam em `server/` ou `my-app/`.

| # | Fato | Onde | Grau |
|---|---|---|---|
| 1 | Não existe `EquityStatement`, `FinancialStatementNote`, `buildJ210`, `buildJ215` nem `buildJ800` | buscas pelos cinco nomes em `server/src`; `J800` só aparece como tag proibida (`server/src/lib/sped.ts:581`) | verificado |
| 2 | Contas de PL do plano padrão: `2.3.1.01` lucros ou prejuízos acumulados, `2.3.2.01` capital, `2.3.3.01` reserva legal. Há constante para os grupos `2.3.1` e `2.3.3`; **não há** para `2.3.2` | `fixtures/ChartOfAccountsFixture.ts:77-84,235-236` | verificado |
| 3 | Encerramento do exercício: lançamento `closing`, chave = o ano, data 31/12, contra `2.3.1.01`. Estornado, a chave é liberada e `findBySource` deixa de achá-lo (só o `closing` faz isso; nas outras origens a busca **não** filtra estorno) | `services/ExerciseClosingService.ts:5,123-131`; `fixtures/ChartOfAccountsFixture.ts:228`; fatia 1, item `EXERCISE_CLOSING_POSTED` (`PostingService.ts:780`) | verificado (serviço); lido na fatia 1 (liberação da chave) |
| 4 | Distribuição de lucros lança `profit.distribution`: debita a conta de PL escolhida (lucros acumulados ou reserva) e credita o passivo do sócio e o IRRF | `services/ProfitDistributionService.ts:53,58,317,437-448` | verificado |
| 5 | JCP lança `jcp.credit`. Só toca o PL quando a forma é `PL`; na forma despesa, chega ao PL pelo encerramento | `services/InterestOnEquityService.ts:81,297-328` | verificado |
| 6 | Outras origens que podem tocar o PL: `manual`, `reversal`, `IMPORT_JOURNAL_ENTRIES`, `ACCOUNTING_OPENING_BALANCE_IMPORT`, `review_adjustment` | busca por `sourceType:` e `SOURCE_TYPE =` em `server/src/features/accounting` | verificado (lista); inferido (quais tocam PL no dado real) |
| 7 | O lançamento estornado aponta o estorno (`reversedById`), e o estorno alcança o original (`reverses`) | `server/prisma/schema.prisma:837-873` | verificado |
| 8 | A ECD calcula o saldo inicial de janeiro por `groupByAccount(até 31/12 do ano anterior)`, débito − crédito | `services/SpedGenerationService.ts:400-403` | verificado |
| 9 | Aglutinação da ECD é 1:1 com a conta analítica (`aglCode = code`) | `services/SpedGenerationService.ts:394` | verificado |
| 10 | J100 e J150 já têm o campo `notaExpRef`, hoje vazio | `server/src/lib/sped.ts:456-466,490-509` | verificado |
| 11 | Bloco J sai na ordem J005, J100, J150, (J801), J900, J930, (J932). A contagem do 9900 é feita sobre as linhas prontas | `server/src/lib/sped.ts:954-966,109-116` | verificado |
| 12 | O J801 usa `sanitizeRtfForSped` (recusa `\bin`, tag proibida e `|`) e `HASH_RTF` = sha1 em hexadecimal do texto já limpo | `server/src/lib/sped.ts:645-676`; `services/SpedGenerationService.ts:370,592` | verificado |
| 13 | A geração da ECD recusa DRE inválida antes de criar o job. O pedido é `.strict()` e traz `unitId` e `year` | `services/SpedGenerationService.ts:522-528`; `dtos/SpedEcdDto.ts:316-327` | verificado |
| 14 | O `.rtf` do termo chega por multipart na mesma rota (`spedEcdRtfUpload`) | `server/src/routes/accounting.ts:344-346` | verificado |
| 15 | Perfil fiscal da empresa é por ano: `regime`, `grandePorte`, `declarante` (nome, CNPJ…), `contadorContactId`; o DTO traz `cnaeFiscal` de 7 dígitos. **Não guarda porte micro × pequena** nem a atividade por extenso | `server/prisma/schema.prisma:1919-1952`; `dtos/CompanyFiscalProfileDto.ts:75` | verificado (colunas); inferido (o que há dentro de `declarante`) |
| 16 | Receita do ano anterior da pessoa jurídica (todas as unidades), com a regra de quando o razão vale e a receita declarada no perfil | `services/PresumidoTetoService.ts:25-50`; `repositories/IPostingRepository.ts:118` | verificado |
| 17 | Contador ativo traz CRC e UF gravados e aponta o contato (`accountingContactId`) | `server/prisma/schema.prisma:3198-3212` | verificado; inferido (o nome está no contato) |
| 18 | O contador só alcança o escopo do dono em rota com `ownerUserId` e `resolveGovernance` (dono que ele não atende: 403 `ACCOUNTANT_NOT_ASSIGNED`); no modo cliente a tela só abre as abas de `DELEGATED_TABS`: `periodos`, `compliance` e `politica`. A aba `perfil-fiscal` **não** está nelas | `services/AccountantAssignmentService.ts:72-83`; `server/src/controllers/accountingController.ts:714`; `my-app/features/accounting/AccountingView.tsx:114,192` | verificado |
| 19 | Anexo de documento tem lista fechada de alvos: `JOURNAL_ENTRY`, `FISCAL_DOCUMENT`, `FISCAL_DOCUMENT_ATTEMPT`, `SOURCE_DOCUMENT` | `models/DocumentAttachment.model.ts:9` | verificado |
| 20 | `AccountantRequiredError` aceita três ações fixas | `server/src/lib/errors.ts:279-288` | verificado |

**O que a norma diz** (dossiê `fechamento-pecas`; trechos no relatório):

| Ponto | Norma | Grau |
|---|---|---|
| Microentidade: receita bruta até R$ 4,8 milhões por ano. Conjunto: balanço, resultado e **DLPA**. Notas não obrigatórias, mas a declaração de conformidade é | NBC TG 1002, P2, itens 3.6, 3.7 e 3.2 | verificado |
| Quem passa do limite por **2 anos seguidos** muda de norma "a partir do ano seguinte"; quem fica abaixo por 2 anos seguidos **pode** voltar | NBC TG 1002, P3 e P4; NBC TG 1001, P3 | verificado |
| Mas a classificação do porte olha "a receita bruta do exercício anterior" | ITG 1000 (2022), item 5 | verificado (as duas regras convivem: ver P7 na §7) |
| Pequena empresa: DMPL e notas; só a DLPA se o PL só mexeu em lucros acumulados | NBC TG 1001, itens 3.5 e 6.2; ITG 1000, item 18 | verificado |
| Lucro Real ou companhia fechada: Lei 6.404 (DLPA obrigatória, pode ir na DMPL; notas obrigatórias) | ITG 1000, item 10; Lei 6.404, arts. 176 e 186 | verificado |
| Linhas mínimas: saldo inicial, ajustes de exercícios anteriores, reversão de reservas, resultado, lucros distribuídos (pagos e a pagar), aumento ou redução de capital, saldo final. A 6.404 soma transferência para reservas e lucro incorporado ao capital | NBC TG 1002, item 6.1; NBC TG 1001, item 6.1; Lei 6.404, art. 186 | verificado |
| Demonstrações comparativas com o ano anterior | NBC TG 1002, P11; NBC TG 1001, P12 | verificado |
| Notas: referência cruzada em cada item; 1ª nota = a entidade; 2ª = declaração de conformidade; ordem sistemática | NBC TG 1001, itens 8.3 e 8.5; ITG 1000, Anexo 6, A6.7 a A6.10 | verificado |
| Carta de responsabilidade da administração ao fim de cada exercício, modelo no Anexo 1 | ITG 1000, itens 12 a 15 | verificado |
| As demonstrações são transcritas no Diário, com as assinaturas | ITG 2000 (R1), item 13 | verificado |
| Limites de R$ 4,8 mi e R$ 78 mi seguem a LC 123, art. 3º, II, e a Lei 9.718, art. 13, se mudarem | NBC TG 1001, P9; ITG 1000, item 11 | verificado |

## 2. Desenho em uma página

1. **Movimentação do patrimônio líquido (centro).** Leitura do razão: por conta analítica de natureza `Equity`, saldo
   em 31/12 do ano anterior, fatos do ano agrupados por **tipo** e saldo em 31/12. O tipo sai de uma tabela de regra
   (origem do lançamento e conta da outra ponta). Quem lança pode trocar o tipo de uma partida; a troca fica **ao lado**
   do lançamento, que não muda. O que a regra não reconhece cai em "Outras mutações", com contagem.
2. **Fecha com o razão ou não sai.** Saldo inicial + fatos = saldo final, por conta, conferido em toda leitura.
3. **Qual demonstração e se há nota obrigatória (Brasil).** O centro pergunta a uma porta. A resposta mora em
   `paises/br/`: regime, porte pela receita do ano anterior e a troca manual do contador, gravada no perfil fiscal do ano.
4. **Notas (centro).** Por unidade e exercício. Texto com variáveis de lista fechada, ou um `.rtf` enviado. Versões:
   rascunho e aprovada. Aprovar congela o texto com os números do dia. Se o razão mudar depois, a nota aparece
   **desatualizada** e mostra qual número mudou; para valer de novo, o contador aprova outra versão.
5. **Modelos e carta (Brasil).** Notas-modelo por porte e a carta de responsabilidade da ITG 1000 vêm de `paises/br/`.
6. **ECD (Brasil).** J210, J215 e J800 nascem em `paises/br/` e entram no arquivo por uma porta. Só com os pedidos
   `includeEquityStatement` e `includeNotes`, e só quando o servidor tem a capacidade ligada. Pedido que não pode ser
   atendido responde 400; nunca é ignorado.
7. **Nada lança.** Nenhum item chama `postEntry`. Cada comando grava em uma transação; não há efeito em dois lugares.
   A exceção é o `.rtf` enviado (arquivo + linha): o arquivo é gravado antes e a linha depois; se cair no meio, sobra
   arquivo sem linha, que ninguém lê (mesmo trato do termo do J801, `SpedGenerationService.ts:239-250`).

## 3. Checklist de comportamentos

Cada item numerado é **um commit**, com o id `DN-<n>` no título.

### PR-1 — Patrimônio líquido: núcleo (centro, sem rota)

- **DN-1.** Migração `CREATE TABLE EquityFactOverride` (§5.1). `fixtures/ChartOfAccountsFixture.ts` ganha
  `CAPITAL_SOCIAL_GRUPO_CODE = '2.3.2'` (fato 2).
- **DN-2.** `models/equityFacts.ts`: os tipos de fato, a ordem de apresentação e a tabela de regra da §4.1, num
  `Record` exaustivo por origem conhecida. Função pura `classify(partida, lançamento, contas da outra ponta, troca)`.
- **DN-3.** Leitura nova `IPostingRepository.findByAccountsInWindow(scope, accountIds, statuses, de, até)`: cada partida
  com a origem do lançamento, a data, o id do lançamento que ele estorna (se houver) e as contas das outras partidas.
- **DN-4.** `EquityFactOverrideRepository` (+ interface): gravar ou atualizar por partida, ler por lista de partidas.
- **DN-5.** `EquityStatementService.statement(scope, year, { comparative })`: colunas, saldo inicial, fatos por tipo,
  saldo final, `unclassified`, `closingState` e `tieOut`, em centavos no sinal natural (crédito − débito). O
  `closingState` sai da **mesma leitura** do item `EXERCISE_CLOSING_POSTED` da fatia 1 (§5.3), não de uma segunda regra.
- **DN-6.** `EquityStatementService.setFactKind(scope, postingId, kind)`: exige `canPost`, partida do escopo em conta de
  PL, grava a troca e audita `equity_fact.classified`. `kind = 'AUTO'` volta à regra.
- **DN-7.** Porta `ports/FinancialStatementsCountryPort.ts` (§5.2) com implementação neutra no centro (sempre a
  demonstração completa, nota não obrigatória, rótulos pelo nome do tipo). Fábrica e allowlist do `auditCanonical.ts`.

### PR-2 — Patrimônio líquido: Brasil e rota

- **DN-8.** Migração `ADD COLUMN company_fiscal_profiles.porteContabil` (nulo = derivar) e leitura e gravação só desse
  campo no repositório do perfil. A tela `perfil-fiscal` não muda: o contador não a alcança no modo cliente (fato 18).
- **DN-9.** `paises/br/services/BrFinancialStatementRules.ts`: implementa a porta pela tabela da §4.2. A receita do ano
  anterior vem de `PresumidoTetoService.avaliar` (fato 16); os limites vêm dos parâmetros legais, não de número fixo.
- **DN-10.** `paises/br/models/equityFactsBr.ts`: rótulo em português e `COD_HIST_FAT` de cada tipo (§4.1).
- **DN-11.** `GET /api/accounting/reports/equity-statement`, `PUT …/equity-statement/facts/:postingId` e
  `PUT /api/accounting/reports/statement-requirements/override` (controller novo `accountingStatementsController.ts`; DTO
  `.strict()`). Toda rota deste BRIEF aceita `ownerUserId` e resolve o escopo por `resolveGovernance` (fato 18).
- **DN-12.** Registros: `docs.paths.ts`, `openapi.json`, snapshot de DTO e teste de aceitação HTTP + banco.

### PR-3 — Patrimônio líquido: tela

- **DN-13.** `accounting.service.ts`: `getEquityStatement`, `setEquityFactKind`. Aba nova `patrimonio-liquido`, também
  em `DELEGATED_TABS` (fato 18).
- **DN-14.** `EquityStatementPanel` (§5.5): demonstração do ano com o ano anterior ao lado, selo do motivo da escolha,
  seletor "Porte para as demonstrações" (só para quem pode aprovar nota), alerta de "Outras mutações" com a lista de
  partidas e o seletor de tipo, quatro estados, 375 px, teclado e i18n.

### PR-4 — Notas: núcleo (centro, sem rota)

- **DN-15.** Migração `CREATE TABLE FinancialStatementNote` e `FinancialStatementNoteVersion` (§5.1).
- **DN-16.** `models/noteVariables.ts`: lista fechada, leitor de `{{…}}`, validação (variável desconhecida ou conta que
  não existe = erro) e resolvedor (§4.3).
- **DN-17.** `services/noteRendering.ts`: texto final e RTF **determinístico** (mesma entrada, mesmos bytes), só ASCII,
  com `|` escrito como `\'7c`. O resultado passa pelo `sanitizeRtfForSped` como guarda.
- **DN-18.** `FinancialStatementNoteRepository` (+ interface) e `FinancialStatementNoteService`: criar, editar
  rascunho, abrir rascunho a partir de aprovada (um rascunho por nota, por CAS), apagar nota nunca aprovada, listar com
  `stale` e os números que mudaram.
- **DN-19.** `.approve`: na transação relê quem é o contador ativo, faz o CAS `DRAFT → APPROVED`, congela texto e
  números e passa a aprovada anterior a `SUPERSEDED`. Recusa variável sem valor e marcador `[[preencher`.
- **DN-20.** `.archive` (retira uma nota aprovada do conjunto do ano, com motivo). Policy
  `canApproveStatementNote(scope, active)` (corpo de `canReopenPeriod`), ação nova no `AccountantRequiredError`
  (fato 20), eventos `statement_note.approved` e `statement_note.archived` na allowlist. Fábrica.

### PR-5 — Notas: rotas, envio de `.rtf`, modelos e carta (Brasil)

- **DN-21.** Rotas da §5.4 no `accountingStatementsController.ts`, com `ownerUserId` opcional.
- **DN-22.** Envio de `.rtf` (F-FA-9 c): multipart, teto de 30 MB (manual, p. 191), limpo pelo `sanitizeRtfForSped` no
  envio. O `.rtf` enviado é o documento **inteiro** das notas do ano: não convive com nota em texto (409).
- **DN-23.** `docs/accounting/fontes-oficiais/TRANSCRICAO-ITG1000-NBCTG1002-notas-carta-2026-12-22.md`: transcrição, com
  sha do PDF e página, de NBC TG 1002 item 3.2 e ITG 1000 itens A6.7, A6.8, A6.11 e Anexo 1.
- **DN-24.** `paises/br/fixtures/notasModelo.ts`: modelos por porte (§4.4) e a carta. `POST …/apply-templates` cria os
  rascunhos só se o ano não tem nota.
- **DN-25.** Carta: `GET …/management-letter` devolve o `.rtf` preenchido; alvo novo `MANAGEMENT_LETTER` no anexo de
  documento (fato 19), com `targetId` = o ano e validador próprio.
- **DN-26.** Registros: `docs.paths.ts`, `openapi.json`, snapshot de DTO e teste de aceitação com contador ativo.

### PR-6 — Liga os três itens do checklist

- **DN-27.** `EQUITY_STATEMENT_TIES_OUT`, `NOTES_APPROVED` e `MANAGEMENT_LETTER_ATTACHED` trocam a leitura reservada
  pela regra da §4.5 e saem do teste dos reservados da fatia 1. **Só depois do PR-1 da fatia 1 na `main`.**

### PR-7 — ECD: J210, J215 e J800 (Brasil, atrás de flag)

- **DN-28.** `paises/br/sped/ecdEquityRegisters.ts`: `buildJ210` e `buildJ215`, campo a campo pela §4.6, com teste
  contra os dois exemplos do manual (pp. 189 e 190).
- **DN-29.** `paises/br/sped/ecdNotesRegister.ts`: `buildJ800` (6 campos) e o cálculo do `NOTA_EXP_REF` por conta.
- **DN-30.** Porta `ports/EcdExtraRegistersPort.ts` e `paises/br/services/BrEcdStatementRegisters.ts`: monta as linhas e
  o mapa conta → referência. `server/src/lib/sped.ts`: `EcdFileInput.blockJExtras` (linhas prontas depois do J150 e
  antes do J801); o `lib` não conhece J210 nem J800.
- **DN-31.** `SpedEcdRequestSchema` ganha `includeEquityStatement` e `includeNotes` (padrão `false`).
  `SpedGenerationService` aplica as recusas da §5.6 **antes** de criar o job e preenche `notaExpRef` no J100 e no J150.
- **DN-32.** Capacidade `ECD_J210_J800` (variável de ambiente do servidor, padrão desligada) e
  `GET /api/accounting/sped/ecd/capabilities`. Com ela desligada, pedir `true` responde 400.
- **DN-33.** Teste de igualdade: com os dois pedidos `false`, o arquivo é byte a byte o de hoje (o sha256 já fixado).

### PR-8 — Tela das notas e das opções da ECD

- **DN-34.** `accounting.service.ts`: funções das rotas de nota, da carta e das capacidades. Aba nova
  `notas-explicativas`, também em `DELEGATED_TABS`.
- **DN-35.** `StatementNotesPanel` e `StatementNoteEditor` (§5.5), com a seção da carta.
- **DN-36.** `SpedGenerationPanel`: as duas caixas só aparecem quando a capacidade está ligada; cada recusa 400 da
  §5.6 vira texto com link para a aba que resolve.
- **DN-37.** Quatro estados, 375 px, só teclado e chaves `equityStatement.*`, `statementNotes.*` e `sped.ecd.extras.*`
  em `pt` e `en` no mesmo commit de cada tela.

## 4. As regras

### 4.1 Tipos de fato, regra e tradução para o J215

A regra olha, nesta ordem: troca manual → origem do lançamento → conta da outra ponta. Grupos: lucros acumulados
(`2.3.1`), capital (`2.3.2`), reservas de lucros (`2.3.3`) (fato 2). Plano com outros códigos cai em "Outras" e na troca manual.

| Tipo (centro) | Quando a regra escolhe | Linha da norma | `COD_HIST_FAT` e rótulo (Brasil) |
|---|---|---|---|
| `OPENING_IMPORT` | origem `ACCOUNTING_OPENING_BALANCE_IMPORT` com data no ano | — (carga inicial) | `05` Saldos de abertura importados |
| `PRIOR_PERIOD_ADJUSTMENT` | só por troca manual | 1002 6.1 (b); 6.404 art. 186, I e §1º | `10` Ajustes de exercícios anteriores |
| `RESERVE_REVERSAL` | partida em reservas, a débito, com a outra ponta em lucros acumulados (e a ponta espelho) | 1002 6.1 (c); 6.404 art. 186, II | `20` Reversão de reservas |
| `NET_INCOME` | origem `closing` | 1002 6.1 (d) | `30` Resultado líquido do exercício |
| `RESERVE_APPROPRIATION` | partida em reservas, a crédito, com a outra ponta em lucros acumulados (e a ponta espelho) | 6.404 art. 186, III | `40` Transferências para reservas |
| `PROFIT_DISTRIBUTION` | origem `profit.distribution` | 1002 6.1 (e) e (f) | `50` Lucros distribuídos |
| `INTEREST_ON_EQUITY` | origem `jcp.credit` em conta de PL | 6.404 art. 186, III (dividendos) | `55` Juros sobre o capital próprio |
| `PROFIT_CAPITALIZATION` | partida em capital, a crédito, com a outra ponta em lucros acumulados ou reservas (e a ponta espelho) | 6.404 art. 186, III | `60` Lucros incorporados ao capital |
| `CAPITAL_INCREASE` | partida em capital, a crédito, com a outra ponta fora do PL | 1002 6.1 (g) | `70` Aumento de capital |
| `CAPITAL_DECREASE` | partida em capital, a débito, com a outra ponta fora do PL | 1002 6.1 (g) | `75` Redução de capital |
| `OTHER` | o resto | — | `90` Outras mutações |

- **Estorno** (`reversal`): herda o tipo do lançamento estornado, com o sinal trocado (fato 7). No mesmo ano os dois se anulam na linha.
- **Saldo inicial e saldo final** não são fatos: são linhas próprias (`00` e `99` no J215, §4.6).
- Lançamento com mais de duas contas fora do padrão acima cai em `OTHER`. A tela mostra a contagem e a lista.

### 4.2 Qual demonstração e se há nota obrigatória (Brasil)

`rb(Y−1)` = receita do ano anterior da pessoa jurídica (fato 16). Primeira regra que casar:

| # | Condição | Porte | Demonstração | Notas obrigatórias | `reasonCode` |
|---|---|---|---|---|---|
| 1 | regime `REAL`, ou `grandePorte = true` | — | DMPL | sim | `LAW_6404` |
| 2 | troca manual do ano = pequena (`porteContabil = 'PEQUENA'`) | pequena | regra 6 | sim | `OVERRIDE` |
| 3 | troca manual do ano = micro (`porteContabil = 'MICRO'`) | micro | DLPA | não | `OVERRIDE` |
| 4 | sem perfil fiscal do ano, ou `rb(Y−1)` desconhecida | desconhecido | DLPA | **não sei** (`null`) | `SIZE_UNKNOWN` |
| 5 | `rb(Y−1)` ≤ limite da microentidade | micro | DLPA | não | `MICRO` |
| 6 | `rb(Y−1)` ≤ limite do Presumido | pequena | DLPA se o PL só mexeu em lucros acumulados no ano; senão DMPL | sim | `SMALL_ONLY_RETAINED` ou `SMALL_EQUITY_MOVED` |
| 7 | acima | média ou maior | DMPL | sim | `ABOVE_SMALL` |

- A resposta traz também `firstYearAbove: true` quando `rb(Y−1)` passou do limite da microentidade e `rb(Y−2)` não.
  A tela então diz: "pela NBC TG 1002, P3, a mudança de norma só é obrigatória depois de dois anos seguidos acima do
  limite; para seguir como microentidade neste ano, o contador escolhe o porte aqui". É a P7 da §7.
- DLPA com mais de uma conta analítica em lucros acumulados com saldo ou movimento: sai DMPL, motivo
  `MULTIPLE_RETAINED_ACCOUNTS` (o J210 de DLPA aceita um registro só, `REGRA_UNICO_DLPA`).
- Porte que muda de um ano para o outro: a pergunta é feita por ano. O ano anterior, mostrado ao lado, usa as
  colunas do ano corrente; cada exercício gera a própria ECD com a escolha dele.

### 4.3 Variáveis das notas (lista fechada)

| Variável | De onde vem | Sem valor |
|---|---|---|
| `{{empresa.razaoSocial}}`, `{{empresa.cnpj}}` | `declarante` do perfil fiscal do ano (fato 15) | prévia mostra a falta; aprovar recusa |
| `{{contador.nome}}`, `{{contador.crc}}` | contador ativo (CRC e UF gravados + nome do contato); sem contador ativo, o contato do perfil fiscal (fato 17) | igual |
| `{{exercicio}}` | o ano da nota | nunca falta |
| `{{conta:<código>.saldoInicial}}`, `.saldoFinal`, `.movimento` | razão: 31/12 do ano anterior, 31/12 do ano e a diferença, no sinal natural, formato `R$ 1.234,56` | conta sem partida = `R$ 0,00` |

`empresa.atividade` do PRE-ADR §7 **sai**: o perfil só guarda o código CNAE (fato 15); a atividade é texto do contador.

### 4.4 Modelos (Brasil)

| Porte | Notas criadas como rascunho | Base |
|---|---|---|
| Micro e desconhecido | 1. "Declaração de conformidade e atividade" | NBC TG 1002, item 3.2 |
| Pequena e acima | 1. "A entidade" · 2. "Declaração de conformidade" · 3. "Resumo das práticas contábeis" | ITG 1000, A6.7, A6.8 e A6.11 |
| Lei 6.404 (regra 1 da §4.2) | 1. "A entidade" · 2. "Base de preparação" (norma a informar pelo contador) | ITG 1000, item 10; Lei 6.404, art. 176, §5º |

Trecho que o contador precisa escrever vem como `[[preencher: …]]`, e nota com o marcador não é aprovada. O texto é
nosso; o que a norma manda declarar está na transcrição do DN-23, e o teste do DN-24 confere a norma citada por porte.

### 4.5 Os três itens do checklist (anuais, só no mês 12)

| Id | Ok | Pendente | Não se aplica | Resolver em |
|---|---|---|---|---|
| `EQUITY_STATEMENT_TIES_OUT` | `tieOut` verdadeiro e nenhuma partida em "Outras mutações" | **Avisa** se há partida em "Outras" (contagem). **Recusa** se `tieOut` é falso (não deve acontecer; é erro de leitura) | `closingState` diferente de `CLOSED` (`NO_DATA`; quem cobra o encerramento é `EXERCISE_CLOSING_POSTED`) | `patrimonio-liquido` |
| `NOTES_APPROVED` | notas obrigatórias e todas as notas do ano aprovadas, não desatualizadas, e ao menos uma | **Avisa** se obrigatórias e falta aprovar, há desatualizada ou não há nenhuma; **avisa** se a obrigatoriedade é "não sei" | notas não obrigatórias (`NOT_REQUIRED`) | `notas-explicativas` |
| `MANAGEMENT_LETTER_ATTACHED` | há anexo `MANAGEMENT_LETTER` do ano, não apagado (`deletedAt` nulo) | **Avisa** se não há | nunca | `notas-explicativas` |

Só avisam porque nenhum deles se resolve com lançamento no mês (regra da escolha 2 da fatia 1).

### 4.6 J210, J215 e J800, campo a campo (Manual L9, maio/2026, pp. 187-193)

| Registro | Campos, na ordem | Como preenchemos |
|---|---|---|
| J210 (9) | `REG`, `IND_TIP`, `COD_AGL`, `DESCR_COD_AGL`, `VL_CTA_INI`, `IND_DC_CTA_INI`, `VL_CTA_FIN`, `IND_DC_CTA_FIN`, `NOTAS_EXP_REF` | `IND_TIP` 0 (DLPA) ou 1 (DMPL), o mesmo em todos. `COD_AGL` = código da conta analítica (fato 9). Valores com 2 decimais e `D`/`C` pelo sinal. DLPA: um J210 só. `NOTAS_EXP_REF` até 12 caracteres |
| J215 (5) | `REG`, `COD_HIST_FAT`, `DESC_FAT`, `VL_FAT_CONT`, `IND_DC_FAT` | Filhos de cada J210, nesta ordem: `00` saldo inicial (`P` ou `N`), um por tipo com valor (`D` ou `C`), `99` saldo final (`P` ou `N`). Código único por J210 |
| J800 (6) | `REG`, `TIPO_DOC`, `DESC_RTF`, `HASH_RTF`, `ARQ_RTF`, `IND_FIM_RTF` | Um só, `TIPO_DOC = 010`, `DESC_RTF = "Notas Explicativas"`, hash como o do J801 (fato 12), `IND_FIM_RTF = "J800FIM"`. Entra depois do último J215 e antes do J801 |

Regras do programa que o gerador cumpre por construção: mesmo `IND_TIP` em todos (`REGRA_EXISTE_DLPA_OU_DMPL`, erro);
`COD_AGL` sem repetição (erro); conta analítica de PL com I052 (`REGRA_EXISTE_AGLUTINACAO_J210` e
`REGRA_EXISTE_AGL_J210_MESMO_GRUPO`, erro); saldo inicial = I155 de janeiro (aviso) e saldo final = I155 de dezembro
(erro), porque usam a mesma leitura do fato 8; `NOTA_EXP_REF` só com J800 `010` no arquivo
(`REGRA_EXISTE_NOTA_EXPLICATIVA`, erro). **A soma dos J215 é a hipótese H-1 da §7.**

`NOTA_EXP_REF` de uma conta = números das notas aprovadas ligadas a ela, em ordem, separados por vírgula. O número da
nota é a posição dela entre as aprovadas do ano. Vale para o J100 e o J150 nas linhas de detalhe e para o J210.

## 5. Contratos (esboço) e bordas

### 5.1 Tabelas (Prisma first-class; `userId` + `unitId` como as demais)

```prisma
// CompanyFiscalProfile ganha:  porteContabil String?   // MICRO | PEQUENA | null = derivar
model EquityFactOverride {              // ao lado do lançamento; atualizada no lugar (sem deletedAt: @@unique livre)
  id String @id @default(cuid())
  userId String
  unitId String
  postingId String @unique
  kind String                           // tipo da §4.1, ou AUTO
  setById String
  updatedAt DateTime @updatedAt
}
model FinancialStatementNote {
  id String @id @default(cuid())
  userId String
  unitId String
  year Int
  draftVersionId String?                // no máximo um rascunho por nota (CAS null → id)
  approvedVersionId String?
  archivedAt DateTime?
  archivedById String?
  archiveReason String?
  createdById String
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  deletedAt DateTime?                   // só nota que nunca foi aprovada
  @@index([userId, unitId, year, deletedAt])
}
model FinancialStatementNoteVersion {   // aprovada não muda mais, só passa a SUPERSEDED
  id String @id @default(cuid())
  userId String
  unitId String
  noteId String
  versionNumber Int
  kind String                           // TEXT | RTF_UPLOAD
  order Int
  title String
  body String?                          // TEXT: com {{variáveis}}
  rtfStorageKey String?                 // RTF_UPLOAD
  rtfSha256 String?
  accountIds Json                       // contas ligadas (referência cruzada)
  status String                         // DRAFT | APPROVED | SUPERSEDED
  renderedText String?                  // congelado ao aprovar
  variableSnapshot Json?                // { variável: valor } do dia da aprovação
  approvedById String?
  assignmentId String?
  approvedAt DateTime?
  createdById String
  createdAt DateTime @default(now())
  @@unique([noteId, versionNumber])
}
```

### 5.2 Porta e DTOs (todos `.strict()`)

```ts
// ports/FinancialStatementsCountryPort.ts
export interface FinancialStatementsCountryPort {
  requirements(scope: AccountingScope, year: number, equityMovedOutsideRetained: boolean): Promise<{
    statement: 'RETAINED_EARNINGS' | 'CHANGES_IN_EQUITY';       // DLPA | DMPL, no Brasil
    notesRequired: boolean | null; sizeClass: 'MICRO' | 'SMALL' | 'ABOVE_SMALL' | 'UNKNOWN' | null;
    reasonCode: string; firstYearAbove: boolean; sizeOverride: string | null; sizeOverrideOptions: string[] }>;
  setSizeOverride(scope: AccountingScope, year: number, value: string | null): Promise<void>;   // Brasil: porteContabil
  factLabel(kind: EquityFactKind): { code: string; label: string };
  noteTemplates(scope: AccountingScope, year: number): Promise<NoteTemplate[]>;
  managementLetterTemplate(): NoteTemplate;
}
// dtos/EquityStatementDto.ts
export const EquityStatementQuerySchema = z.object({ unitId: z.string().min(1),
  year: z.coerce.number().int().min(2000).max(2100), comparative: z.enum(['true', 'false']).default('true'),
  ownerUserId: z.string().min(1).optional() }).strict();    // enum, não coerce.boolean (a string "false" viraria true)
export const SetEquityFactKindSchema = z.object({ unitId: z.string().min(1),
  kind: z.enum([...EQUITY_FACT_KINDS, 'AUTO']), ownerUserId: z.string().min(1).optional() }).strict();
export interface EquityStatementYear {
  year: number; closingState: 'CLOSED' | 'MISSING' | 'RESULT_AFTER_CLOSING' | 'NO_RESULT';
  openingCents: Record<string, string>;                     // accountId → centavos (BigInt em string)
  rows: Array<{ kind: EquityFactKind; code: string; label: string; amountsCents: Record<string, string> }>;
  closingCents: Record<string, string>;
  unclassified: Array<{ postingId: string; entryNumber: number | null; date: string; accountCode: string; amountCents: string }>;
  tieOut: { perColumn: boolean; total: boolean };
}
export interface EquityStatementView {
  statement: 'RETAINED_EARNINGS' | 'CHANGES_IN_EQUITY'; notesRequired: boolean | null; sizeClass: string | null;
  reasonCode: string; firstYearAbove: boolean; canClassify: boolean;
  columns: Array<{ accountId: string; code: string; name: string }>;
  current: EquityStatementYear; previous: EquityStatementYear | null;
}
// dtos/FinancialStatementNoteDto.ts
const NoteBase = { unitId: z.string().min(1), ownerUserId: z.string().min(1).optional() };
export const UpsertNoteSchema = z.object({ ...NoteBase, year: z.number().int().min(2000).max(2100),
  order: z.number().int().min(1).max(999), title: z.string().trim().min(1).max(200),
  body: z.string().max(200_000), accountIds: z.array(z.string().min(1)).max(500) }).strict();
export const ApproveNoteSchema = z.object({ ...NoteBase, versionId: z.string().min(1) }).strict();
export const ArchiveNoteSchema = z.object({ ...NoteBase, reason: z.string().trim().min(10).max(500) }).strict();
export interface StatementNoteView { id: string; year: number; number: number | null; order: number; title: string;
  kind: 'TEXT' | 'RTF_UPLOAD'; status: 'DRAFT' | 'APPROVED' | 'APPROVED_WITH_DRAFT' | 'ARCHIVED';
  stale: boolean | null;                                    // null = .rtf enviado (não acompanha o razão)
  changedVariables: Array<{ variable: string; approved: string; current: string }>;
  approvedBy: string | null; approvedAt: string | null; draft: null | { versionId: string; body: string | null; title: string;
  order: number; accountIds: string[]; missingVariables: string[]; hasPlaceholder: boolean }; }
// SpedEcdRequestSchema (extensão): includeEquityStatement e includeNotes, ambos z.boolean().default(false)
```

### 5.3 "Desatualizada", versões e reabertura

- **Nota desatualizada (calculado na leitura):** versão aprovada cujo `variableSnapshot` difere do valor de agora. A
  aprovada **não** é reescrita. Nota em `.rtf` enviado não tem variável: `stale = null`, e a tela diz "não acompanha a
  contabilidade".
- **Demonstração com mês reaberto:** a demonstração não é gravada; cada leitura refaz a conta. Reabrir um mês e lançar
  muda a demonstração na leitura seguinte e deixa desatualizada a nota que cita o número. ECD já gerada é arquivo
  antigo: a tela da ECD não muda (a substituição segue o rito do J801, fora daqui).
- **`closingState`**, pela leitura da fatia 1 (saldo por conta de resultado no ano, sem e com os `closing`): `CLOSED` =
  há encerramento com `reversedById` nulo e, contando ele, toda conta de resultado zera; `MISSING` = há saldo e não há
  encerramento válido; `RESULT_AFTER_CLOSING` = sobrou saldo depois dele; `NO_RESULT` = nada a encerrar. Encerramento
  estornado e refeito: os três lançamentos se somam e a linha do resultado mostra o líquido.
- **Reabrir o mês não desatualiza nada aqui.** Só o razão desatualiza (nota) ou muda a leitura (demonstração). Não há
  estado `PERIOD_REOPENED` nestas peças. **Troca de tipo** vale em qualquer situação do período: é apresentação.

### 5.4 Rotas (todas em `/api/accounting`, família "só dono"; **não abrem** para funcionário)

| Rota | O que faz | Quem |
|---|---|---|
| `GET /reports/equity-statement?unitId&year&comparative` | a demonstração e a resposta da porta | `canRead` |
| `PUT /reports/equity-statement/facts/:postingId` | troca o tipo de uma partida | `canPost` |
| `PUT /reports/statement-requirements/override` | troca manual do porte do ano (`{ year, value }`; `null` = derivar). Sem perfil fiscal do ano: 409 `FISCAL_PROFILE_MISSING`. Valor fora das opções da porta: 400 | `canApproveStatementNote` |
| `GET /statement-notes?unitId&year` | notas do ano, `requirements` e `canApprove` | `canRead` |
| `POST /statement-notes` · `PUT /statement-notes/:id` | cria nota; edita o rascunho (ou abre um a partir da aprovada) | `canPost` |
| `DELETE /statement-notes/:id` | apaga nota que nunca foi aprovada | `canPost` |
| `POST /statement-notes/:id/approve` · `POST /statement-notes/:id/archive` | aprova a versão; retira a nota do ano | `canApproveStatementNote` |
| `POST /statement-notes/upload-rtf` | envia o `.rtf` do ano (multipart) | `canPost` |
| `POST /statement-notes/apply-templates` | cria os rascunhos-modelo | `canPost` |
| `GET /statement-notes/preview?unitId&year&format=text\|rtf` | o conjunto aprovado, como vai para a ECD | `canRead` |
| `GET /statement-notes/management-letter?unitId&year` | a carta preenchida, em `.rtf` | `canRead` |
| `GET /sped/ecd/capabilities` | `{ equityStatement: boolean, notes: boolean }` | `canRead` |

### 5.5 Telas

**`EquityStatementPanel` (aba `patrimonio-liquido`)**

- [ ] Seletor de ano. Título "Demonstração de Lucros ou Prejuízos Acumulados" ou "…das Mutações do Patrimônio Líquido",
      com o selo do motivo (`reasonCode` traduzido) e, se `firstYearAbove`, o aviso da §4.2.
- [ ] Tabela: linhas = saldo inicial, fatos, saldo final; colunas = contas (uma na DLPA) e total; o ano anterior logo
      abaixo, no mesmo formato. Linha "Outras mutações" em destaque, com a contagem.
- [ ] "Ver partidas não classificadas": lista com data, número do lançamento, conta e valor; com `canClassify`, um
      seletor de tipo por linha. Gravou, a demonstração recarrega.
- [ ] `closingState` diferente de `CLOSED`: faixa com o motivo ("o resultado do ano ainda não foi transferido" ou "houve
      lançamento de resultado depois do encerramento") e link para `periodos`.
- [ ] "Porte para as demonstrações": derivar, micro ou pequena; aparece só com `canApprove = true`.
- [ ] **Onde o contador vê:** as abas `patrimonio-liquido` e `notas-explicativas` entram em `DELEGATED_TABS`; as caixas
      da ECD ficam em `compliance`, que já está lá. Nada destas peças fica só em aba que ele não abre.
- [ ] Estados: vazio (ano sem movimento de PL), carregando, erro com "Tentar de novo", sem permissão.
- [ ] 375 px: uma coluna por vez, com seletor de conta; sem rolagem horizontal. Teclado: Tab, Enter e Espaço.

**`StatementNotesPanel` e `StatementNoteEditor` (aba `notas-explicativas`)**

- [ ] Cabeçalho: ano, "Notas obrigatórias: sim / não / não sei" com o motivo, e "Usar modelos" quando o ano está vazio.
- [ ] Lista na ordem: número, título, situação (rascunho, aprovada, aprovada com rascunho, retirada) e o selo
      "Desatualizada" com os números que mudaram (aprovado → atual).
- [ ] Editor: título, ordem, texto, botão "Inserir variável" (lista da §4.3), contas ligadas e a prévia com os números
      de agora. Variável sem valor e `[[preencher` aparecem marcados na prévia.
- [ ] "Aprovar" só com `canApprove = true`. "Enviar .rtf" explica que substitui as notas em texto do ano.
- [ ] Seção "Carta de responsabilidade": "Baixar modelo preenchido" e "Anexar carta assinada" (lista o anexo do ano).
- [ ] Estados: vazio, carregando, erro com "Tentar de novo", sem permissão. 375 px e teclado como acima.

**`SpedGenerationPanel`:** duas caixas ("Incluir DLPA/DMPL", "Incluir notas explicativas") só com a capacidade ligada,
cada uma com o texto "ainda em validação no programa da Receita" enquanto o [[H1]] não fechar.

### 5.6 Recusas da geração da ECD (todas 400, antes de criar o job)

| Pedido | Situação | Código |
|---|---|---|
| qualquer `true` | capacidade desligada no servidor | `ECD_REGISTER_NOT_ENABLED` |
| `includeEquityStatement` | `closingState` diferente de `CLOSED` | `EQUITY_STATEMENT_EXERCISE_NOT_CLOSED` (diz qual) |
| `includeEquityStatement` | `tieOut` falso | `EQUITY_STATEMENT_DOES_NOT_TIE` |
| `includeNotes` | nenhuma nota aprovada no ano | `NOTES_NONE_APPROVED` |
| `includeNotes` | alguma aprovada está desatualizada | `NOTES_STALE` |
| `includeNotes` | referência de uma conta passa de 12 caracteres | `NOTE_REF_TOO_LONG` (diz a conta) |
| `includeNotes` | RTF final passa de 30 MB | `NOTES_RTF_TOO_LARGE` |

Com `includeNotes = false`, nenhum J100, J150 ou J210 leva `NOTA_EXP_REF`, mesmo havendo nota aprovada.

### 5.7 Bordas, comando a comando

| Borda | `PUT …/facts/:postingId` | `PUT /statement-notes/:id` | `POST …/approve` | `POST …/upload-rtf` e `…/apply-templates` |
|---|---|---|---|---|
| Dado antigo | Partida de antes deste BRIEF: classificada pela regra, sem linha de troca | Ano sem nota: lista vazia | — | Ano com nota criada antes dos modelos: `apply-templates` não cria nada |
| Repetição | Mesmo tipo duas vezes: 200, uma linha, dois eventos | Mesmo corpo: 200, mesmo rascunho | Segunda chamada: 409 `NOTE_VERSION_NOT_DRAFT` | `apply-templates` de novo: 200 com `created: 0`. Mesmo `.rtf` de novo: nova versão |
| Concorrência | Última gravação vale | Dois "abrir rascunho" da mesma aprovada: CAS em `draftVersionId`; o segundo recebe o rascunho do primeiro | Duas aprovações: CAS `DRAFT → APPROVED`, uma vence, a outra 409. Aprovar × editar o mesmo rascunho: a edição relê o status na transação e recebe 409 | Dois envios: cada um vira uma versão; vale a última |
| Uso errado | Partida de outro escopo: 404. Partida fora de conta de PL: 400 `NOT_AN_EQUITY_POSTING`. Tipo fora do enum: 400 | Variável desconhecida: 400 `NOTE_UNKNOWN_VARIABLE` (diz qual). Conta de variável ou de vínculo que não existe: 400. Nota retirada: 409 | Variável sem valor: 409 `NOTE_VARIABLE_UNRESOLVED`. Marcador `[[preencher`: 409 `NOTE_HAS_PLACEHOLDER`. Versão de outra nota: 404 | Arquivo que não é RTF, com `\bin`, tag proibida ou `|`: 400 com o código do sanitizador. Acima de 30 MB: 413. Ano com nota em texto ativa: 409 `NOTES_MODE_MIXED` |
| Quem pode | `canPost`; recusa = 403 | `canPost` | `canApproveStatementNote`; com contador ativo e ator que não é ele: 403 `ACCOUNTANT_REQUIRED`. Nunca 401 | `canPost` |
| Contagem e limite | — | 999 notas por ano; 200 mil caracteres por nota | — | 30 MB |
| Recusa × só impresso | "Outras mutações" só aparece | Variável sem valor só aparece na prévia | Variável sem valor e marcador recusam | — |
| Efeito ao lado | 1 linha e `equity_fact.classified` (partida, tipo antigo, tipo novo) | versão `DRAFT` | versão `APPROVED`, anterior `SUPERSEDED`, `statement_note.approved` (nota, versão, `assignmentId`; **sem** o texto) | arquivo no depósito + versão `DRAFT` |
| Formato gravado | `kind` = valor do enum | `body` como digitado | `renderedText` em texto puro; `variableSnapshot` com os valores já formatados | `rtfSha256` do arquivo já limpo |

- **Multiunidade:** demonstração e notas são por unidade, como o balanço e a ECD de hoje (fato 13). O porte é da pessoa
  jurídica inteira (fato 16): dá a mesma resposta em toda unidade.
- **`AccountingScopeSettings` não é tocado.** O porte mora no perfil fiscal da empresa, que não responde 409 por
  contador ativo (`services/CompanyFiscalProfileService.ts:515-519`, verificado), e é gravado por rota própria.

## Critérios de aceite (DoR)

1. **Dado** um ano com saldo inicial de R$ 10.000,00 em lucros acumulados, encerramento de R$ 5.000,00 e distribuição de
   R$ 2.000,00, **quando** pede a demonstração, **então** vêm as linhas "Resultado líquido" R$ 5.000,00 e "Lucros
   distribuídos" −R$ 2.000,00, saldo final R$ 13.000,00 e `tieOut` verdadeiro — *Verificação:*
   `EquityStatementService.integration.test.ts`
2. **Dado** um lançamento manual de R$ 1.000,00 a débito de lucros acumulados contra banco, **quando** pede a
   demonstração, **então** ele vem em "Outras mutações" e na lista de não classificados; **quando** quem lança troca o
   tipo para ajuste de exercícios anteriores, **então** a linha muda e o lançamento não foi alterado — *Verificação:* integration
3. **Dado** uma distribuição lançada e estornada no mesmo ano, **quando** pede a demonstração, **então** a linha de
   lucros distribuídos soma zero e `tieOut` segue verdadeiro — *Verificação:* integration
4. **Dado** regime Simples e receita do ano anterior de R$ 3 milhões, **quando** pergunta à porta, **então** responde
   DLPA, notas não obrigatórias e `MICRO`; **dado** R$ 6 milhões e aumento de capital no ano, **então** DMPL, notas
   obrigatórias e `SMALL_EQUITY_MOVED`; **dado** regime `REAL`, **então** DMPL e `LAW_6404` — *Verificação:*
   `BrFinancialStatementRules.test.ts`
5. **Dado** receita de R$ 6 milhões no ano anterior e R$ 3 milhões no ano antes dele, **quando** pergunta à porta,
   **então** vem `firstYearAbove = true`; **quando** o contador ativo grava a troca manual `MICRO` pela rota, com
   `ownerUserId` do dono, **então** a resposta passa a DLPA com `OVERRIDE`; **quando** o dono tenta, com contador ativo,
   **então** 403 `ACCOUNTANT_REQUIRED` — *Verificação:* unit e acceptance
6. **Dado** uma nota com `{{conta:2.3.2.01.saldoFinal}}` e `{{abc}}`, **quando** grava, **então** 400
   `NOTE_UNKNOWN_VARIABLE` citando `abc` e nada é gravado — *Verificação:* `FinancialStatementNoteService.test.ts`
7. **Dado** um escopo com contador ativo e uma nota em rascunho, **quando** o dono aprova, **então** 403
   `ACCOUNTANT_REQUIRED`; **quando** o contador aprova com `ownerUserId` do dono, **então** a versão vira `APPROVED`
   com `assignmentId` e o texto congelado; **quando** o mesmo contador, logado na conta dele, manda `ownerUserId` de um
   dono que não atende, em qualquer rota deste BRIEF, **então** 403 `ACCOUNTANT_NOT_ASSIGNED` e nada é lido nem gravado
   — *Verificação:* `accountingStatements.acceptance.test.ts` (HTTP, com o login do contador)
8. **Dado** uma nota aprovada que cita o saldo final do capital, **quando** entra um aumento de capital de R$ 500,00 no
   ano, **então** a lista traz `stale = true` e `changedVariables` com o valor aprovado e o atual, e o
   `renderedText` da aprovada não mudou — *Verificação:* integration
9. **Dado** duas aprovações da mesma versão ao mesmo tempo, **quando** as duas terminam, **então** há uma versão
   `APPROVED`, um evento na trilha e a outra chamada recebeu 409 — *Verificação:* integration (duas promessas)
10. **Dado** um rascunho com `[[preencher: atividade]]`, **quando** aprova, **então** 409 `NOTE_HAS_PLACEHOLDER` —
    *Verificação:* unit
11. **Dado** o mesmo conjunto de notas aprovadas, **quando** gera o RTF duas vezes, **então** o sha256 é igual, o texto
    não tem `|` nem byte acima de 127 — *Verificação:* `noteRendering.test.ts`
12. **Dado** os dois pedidos `false`, **quando** gera a ECD, **então** o arquivo é byte a byte o de hoje —
    *Verificação:* `SpedGenerationService.test.ts` (sha256 fixado)
13. **Dado** a capacidade ligada, `closingState = CLOSED` e DLPA, **quando** gera com `includeEquityStatement = true`,
    **então** há um J210 com `IND_TIP = 0`, o primeiro J215 é `00`, e saldo inicial + créditos − débitos dos J215 de
    fato = `VL_CTA_FIN` — *Verificação:* `ecdEquityRegisters.test.ts`
14. **Dado** a capacidade desligada, **quando** pede `includeNotes = true`, **então** 400
    `ECD_REGISTER_NOT_ENABLED` e nenhum job é criado — *Verificação:* acceptance
15. **Dado** `includeNotes = true` e uma nota aprovada ligada à conta `2.3.2.01`, **quando** gera, **então** há um J800
    `010` terminado em `J800FIM`, e as linhas de detalhe de J100 e de J210 dessa conta trazem `NOTA_EXP_REF = "1"`;
    **dado** a mesma nota desatualizada, **então** 400 `NOTES_STALE` — *Verificação:* integration
16. **Dado** outro tenant, **quando** pede as notas ou a demonstração de uma unidade que não é dele, **então** recebe a
    resposta de unidade inexistente — *Verificação:* acceptance (isolamento)

- [ ] `buildJ210` e `buildJ215` reproduzem os exemplos do manual (pp. 189 e 190), campo a campo — *Verificação:* unit
- [ ] Notas obrigatórias sem nenhuma aprovada: `NOTES_APPROVED` vem `WARN`; microentidade: `NOT_APPLICABLE` com
      `NOT_REQUIRED` — *Verificação:* `ClosingChecklistService.integration.test.ts`
- [ ] Centro sem `import` de `paises/br/` nos arquivos novos — *Verificação:* `npm run check:arch`
- [ ] Os eventos novos passam pela allowlist sem o texto da nota — *Verificação:* `auditCanonical.test.ts`
- [ ] `.rtf` com `\bin` responde 400 com o código do sanitizador — *Verificação:* acceptance
- [ ] Telas: os quatro estados aparecem em cada painel; sem `canApprove` não há botão de aprovar — *Verificação:* vitest
- [ ] Telas: a 375 px não há rolagem horizontal e todo controle é alcançado por Tab — *Verificação:* runbook-tela
      (Playwright headless, `--device="iPhone 13"`, asserção de `scrollWidth <= clientWidth`)
- [ ] Toda chave `equityStatement.*`, `statementNotes.*` e `sped.ecd.extras.*` existe em `pt` e em `en` —
      *Verificação:* paridade pt/en
- [ ] **Não funcional:** `GET /reports/equity-statement` com comparativo tem p95 ≤ 3 s no servidor com 50 mil
      lançamentos no tenant (linha "Desempenho, relatório" do destino §14; 20 chamadas, 19º valor), e
      `GET /statement-notes` tem p95 ≤ 500 ms com 30 notas (linha "Desempenho, lista") — *Verificação:* medição colada
      no PR-2 e no PR-5

## Fora de escopo

- PDF e planilha da demonstração e das notas, com a declaração da microentidade ao pé (`L-20261222-191215-e56a`).
- DFC, DRA e DVA no J800; históricos padronizados (I075) (`L-20261222-191217-1f79`).
- Ligar a capacidade `ECD_J210_J800` em produção (resultado do [[H1]], em PR próprio) e substituir ECD já entregue (J801).
- Dividendo por ação (Lei 6.404, art. 186, §2º) e consolidação de unidades numa demonstração só.
- Assinatura da carta dentro do sistema (guarda-se o arquivo assinado); nota criada por job ou escrita por IA.
- Relatório montado pelo usuário (`RB-CONTABIL`, F-FA-1) e abrir qualquer rota para funcionário.

## 6. Forks e escolhas

**Nenhum fork novo.** O que tinha mais de um caminho saiu da norma lida (§1) ou vai ao contador com comportamento
seguro (§7). A skill `consulta-odoo` não se aplica: demonstração, nota e leiaute são regra contábil brasileira.

### Escolhas tomadas (rotina; leitura da sessão)

1. **F-FA-6 reescrito com as origens de hoje.** O PRE-ADR `:110` dizia não haver distribuição automática; há
   `profit.distribution` e `jcp.credit` (fatos 4 e 5). A regra da §4.1 já nasce com elas.
2. **Onze tipos de fato**, e não os nove do PRE-ADR §7: entram `OPENING_IMPORT`, `INTEREST_ON_EQUITY` e
   `PROFIT_CAPITALIZATION` (Lei 6.404, art. 186, III); `OPENING_BALANCE` deixa de ser tipo e vira linha própria.
3. **Nomes neutros no centro** (`RETAINED_EARNINGS`, `CHANGES_IN_EQUITY`); "DLPA" e "DMPL" são rótulos do Brasil.
4. **Porte pelo ano anterior (ITG 1000, item 5), com o aviso dos dois anos (NBC TG 1002, P3).** É o F-FA-7 (a) como
   ratificado, mais a informação que a norma dá. A troca manual fica no perfil fiscal do ano, mas é gravada por rota
   própria, na aba que o contador abre; só ele a grava (sem contador, o dono).
5. **Receita pela medida do `PRESUMIDO-TETO-78MI`**, que já trata regime de caixa e receita declarada. Não nasce
   segunda medida de receita bruta.
6. **Porte desconhecido → DLPA e "não sei"**, com aviso. A DLPA é o mínimo de todo porte.
7. **Comparativo com o ano anterior na mesma resposta** (NBC TG 1002, P11; NBC TG 1001, P12).
8. **Troca de tipo pede `canPost`**, a mesma régua de quem escreve o histórico do lançamento.
9. **Aprovar congela texto e números; "desatualizada" é calculado.** Mesmo princípio do F-FA-3 da conciliação.
10. **Pedido da ECD que não pode ser atendido responde 400**, em vez de "sem nota aprovada, o J800 não sai"
    (PRE-ADR §4.3): parâmetro aceito e ignorado é defeito.
11. **`.rtf` enviado = documento inteiro do ano.** Juntar dois RTF num só não é confiável; um J800 só é o que o
    PRE-ADR desenhou.
12. **Capacidade por variável de ambiente**, para o teste do [[H1]] poder ligar no ambiente de teste sem expor a
    produção. A flag do DTO sozinha deixaria qualquer chamada ligar.
13. **Os três itens do checklist só avisam** (§4.5), e ligam num PR separado, para as fatias não esperarem a fatia 1.

## 7. Pendente de validação externa

**No programa da Receita (PVA), pelo [[H1]], com a capacidade ligada numa ECD de teste.** Até lá: desligada.

| # | O que só o PVA responde | Hipótese que o código assume |
|---|---|---|
| H-1 | `REGRA_VALIDA_TOT_AGLUTINACAO_J215`: o manual diz que o saldo final é "a soma de todos os valores dos fatos… subtraída do saldo inicial" (p. 189). Não diz se as linhas `P`/`N` entram nem o sentido da conta | Saldo final = saldo inicial + créditos − débitos das linhas `D`/`C`; `00` e `99` são `P`/`N` e não somam |
| H-2 | Se o `99` (saldo final) é aceito, exigido ou estranho; e se `COD_HIST_FAT` repetido em J210 diferentes dispara o aviso de duplicidade | Emite `00` e `99`; mesmo código em J210 diferentes |
| H-3 | `HASH_RTF` do J800: o campo tem tamanho 041 e o exemplo, 40 caracteres; o manual não diz o algoritmo | sha1 em hexadecimal, como no J801 |
| H-4 | "999" × "099" na `REGRA_EXISTE_NOTA_EXPLICATIVA` e J800 "1:N" × "facultativo" (PRE-ADR §8, itens 2 e 3) | Só `TIPO_DOC = 010`; sem J800 quando não pedido |
| H-5 | Se o sanitizador do J801 (tags proibidas) vale igual para o J800; o registro J800 não lista regra de tag | Aplica o mesmo sanitizador |

**Com o contador** (nenhuma trava o `executa`):

| # | Pergunta exata | Comportamento seguro até a resposta |
|---|---|---|
| P1 (PRE-ADR §9) | "Para microentidade sem notas explicativas, você coloca a declaração de conformidade da NBC TG 1002 item 3.2 num J800 da ECD ou só nas demonstrações impressas?" | O modelo da microentidade é uma nota só com a declaração. Ela vai ao J800 se o contador aprovar e pedir |
| P2 (PRE-ADR §9) | "Uma Ltda. microentidade no Presumido, cujo contrato social adota a Lei das S.A. supletivamente, precisa de notas explicativas?" | O contador escolhe o porte "pequena" e as notas passam a obrigatórias |
| P7 (nova) | "Uma microentidade que passou de R$ 4,8 milhões num ano só: no ano seguinte você já aplica a NBC TG 1001 (ITG 1000, item 5) ou espera o segundo ano seguido (NBC TG 1002, P3)?" | Aplica a mais exigente (pequena: DMPL e notas), com o aviso e a troca manual. Os itens do checklist só avisam |
| P8 (nova) | "Na DLPA, lucro distribuído e pago no ano e lucro a pagar no ano seguinte saem numa linha só ('Lucros distribuídos', como no Anexo 10 da ITG 1000) ou em duas (itens (e) e (f) da NBC TG 1002, 6.1)?" | Uma linha |
| P9 (nova) | "Saldos de abertura importados no meio do primeiro ano aparecem como linha própria ('Saldos de abertura importados') ou dentro do saldo inicial?" | Linha própria: o saldo inicial fica igual ao do I155 de janeiro |

**Não conferido:** o status "em vigor" das NBC TG 1001 e 1002 e da ITG 1000 no sistema de normas do CFC (dossiê §3).

## 8. Insumos ausentes, vizinhos e achados fora de escopo

**Insumos ausentes**

1. O nome exato da chave dos limites (R$ 4,8 mi e R$ 78 mi) nos parâmetros legais. O 78 mi está em
   `models/presumidoTeto.ts:7` (verificado); o 4,8 mi, inferido em `paises/br/domain/limitesDoSimples.ts`. DN-9 confere.
2. Quais origens tocam o PL no dado real do primeiro tenant (fato 6). O alerta de "Outras mutações" é a rede.
3. Se o validador de alvo do anexo de documento aceita alvo sem linha própria (o ano). DN-25 escreve o validador.
4. O teto do multer de hoje em `spedEcdRtfUpload` (`server/src/controllers/spedController.ts:28`). DN-22 usa 30 MB.
5. Se o CNPJ do `declarante` está gravado com ou sem máscara. O resolvedor formata para exibir; DN-16 lê o DTO.

**O que muda nos vizinhos (não editados aqui)**

- **Fatia 1 (#1758):** três ids deixam de ser reservados (DN-27) e a contagem do teste dos reservados (FA-5) cai;
  `resolveTab` ganha `patrimonio-liquido` e `notas-explicativas`. A §13 dela ("fatias seguintes") fica velha.
- **`EXPORT-RELATORIOS`** (`origin/dev/brief-export-relatorios`): cobre 8 relatórios e nenhum é a DLPA/DMPL ou as
  notas. Faltam dois tipos (`EXPORT_EQUITY_STATEMENT`, `EXPORT_STATEMENT_NOTES`) lendo `EquityStatementService` e a
  prévia das notas; o PRE-ADR (`:152`) dava esse PDF como dele (`L-20261222-191215-e56a`).
- **`CICLO-FISCAL`:** o rascunho anual da ECD (item 21 dele) pode pedir os dois `include…`; sem pedir, nada muda.
  **[[H1]]** ganha um passo: gerar a ECD de teste com a capacidade ligada e registrar H-1 a H-5.
- **`PROVISOES-AGENDADAS`:** sem BRIEF publicado em 22/12; nada aqui depende dele (PRE-ADR §5, F-FA-2).
- **Estoque com valor (#1738, F-EV-8):** a conta provisória do estoque inicial fica no PL. Ela aparece como coluna na
  DMPL e os fatos dela caem em "Outras mutações" até aquele BRIEF acrescentar a origem dele à tabela da §4.1.

**Achados fora de escopo (na caixa):** `L-20261222-191215-e56a` (PDF) e `L-20261222-191217-1f79` (DFC no J800 e I075).

## 9. Dado que já existe e como reverter

- **Lançamentos antigos:** são classificados pela regra na leitura. Nada é gravado para trás.
- **Perfis fiscais:** `porteContabil` nasce nulo (derivar). **ECDs já geradas:** não mudam.
- **Reverter:** `git revert` do PR-7 devolve a ECD de hoje (com os pedidos `false` ela já é a de hoje). O do PR-4 pede
  `DROP TABLE` das duas tabelas de nota; perde-se o texto das notas e a prova de quem aprovou — antes de reverter em
  produção, exportar a prévia `.rtf` de cada ano. O do PR-1 pede `DROP TABLE` das trocas de tipo. O do PR-2 pede
  `DROP COLUMN`. Nenhum lançamento muda em nenhum momento.

## 10. Testes-guarda (falham antes da mudança)

1. `GET /api/accounting/reports/equity-statement` responde 200. Hoje responde 404.
2. `GET /api/accounting/statement-notes` responde 200. Hoje responde 404.
3. Gerar a ECD com `includeNotes: true` responde 400 com código próprio. Hoje o `.strict()` recusa a chave (fato 13).
4. O checklist de dezembro com notas obrigatórias e nenhuma aprovada devolve `NOTES_APPROVED = WARN`. Com a fatia 1
   sozinha devolve "não se aplica".
5. Tela: as abas "Patrimônio líquido" e "Notas explicativas" aparecem no modo cliente (fato 18).

## 11. Fases e PRs

| PR | Itens | Testa junto | Arquivos (previsão) | Handoff |
|---|---|---|---|---|
| PR-1 PL núcleo | DN-1 a DN-7 | Demonstração e troca de tipo pelo serviço | 14 | Fecha com unit e integration verdes; cada PR seguinte começa em contexto novo |
| PR-2 PL Brasil e rota | DN-8 a DN-12 | Regra de porte, rótulos, rotas e medição | 13 | Fecha com aceitação verde e a medição no PR |
| PR-3 PL tela | DN-13, DN-14 | Painel e seletor de tipo | 7 | Fecha com vitest e build de produção |
| PR-4 notas núcleo | DN-15 a DN-20 | Variáveis, versões, aprovar, desatualizar | 14 | Fecha com unit e integration verdes |
| PR-5 notas rotas e Brasil | DN-21 a DN-26 | Rotas, envio de `.rtf`, modelos, carta | 15 | Fecha com aceitação verde e a medição no PR |
| PR-6 checklist | DN-27 | Os três itens na rodada | 5 | Fecha com o teste de integração do checklist |
| PR-7 ECD | DN-28 a DN-33 | Registros, recusas e arquivo idêntico com os pedidos desligados | 13 | Fecha com o sha256 de hoje intacto |
| PR-8 telas de nota e ECD | DN-34 a DN-37 | Painel, editor, carta e caixas da ECD | 11 | Fecha com vitest e build de produção |

Ordem: 1 → 2 → 3; 4 → 5; depois 6, 7 e 8. As duas primeiras cadeias são independentes e podem andar em paralelo.
Cada PR sai da `main` e volta para ela. **Não precisa de `integration/`:** tudo acrescenta; o único arquivo de
comportamento existente que muda é a geração da ECD, e o DN-33 prova que, sem pedir, ela sai igual.

### O que a revisão da noite deve conseguir provar

| PR | Comportamento | Comando | Invariantes que não podem quebrar |
|---|---|---|---|
| PR-1 | Saldo inicial + fatos = saldo final; estorno anula; troca de tipo não toca o lançamento | `cd server && npx jest src/features/accounting/services/__tests__/EquityStatementService --selectProjects unit` e o mesmo com `--selectProjects integration --runInBand` | Nenhum `postEntry`; nenhuma escrita em `Posting` ou `JournalEntry`; centro sem `import` de `paises/br/`; valores em BigInt, sem `Number` em soma |
| PR-2 | Tabela da §4.2 linha a linha; rota por escopo | `cd server && npx jest src/features/accounting/paises/br/services/__tests__/BrFinancialStatementRules src/controllers/__tests__/accountingStatements --selectProjects unit acceptance` | Limite lido de parâmetro legal, não de literal; `openapi-paths` e snapshot sem reordenar; perfil fiscal sem outra mudança |
| PR-3 | Tabela com comparativo e classificação | `cd my-app && npx vitest run features/accounting/components/__tests__/EquityStatementPanel.test.tsx` | Paridade pt/en; a tela não soma: mostra o que o servidor mandou |
| PR-4 | Variável desconhecida recusa; aprovar congela; razão muda → desatualizada; duas aprovações dão uma | `cd server && npx jest src/features/accounting/services/__tests__/FinancialStatementNote src/features/accounting/services/__tests__/noteRendering --selectProjects unit` e `--selectProjects integration --runInBand` | Versão aprovada sem `update` de texto; quem aprova relido **dentro** da transação; recusa 403 ou 409, nunca 401; RTF só ASCII e sem `|` |
| PR-5 | Rotas, modelos por porte, `.rtf` limpo no envio, carta | `cd server && npx jest src/controllers/__tests__/accountingStatements --selectProjects acceptance` | Modelo cita a norma do porte (teste contra a transcrição); `.rtf` nunca gravado sem passar pelo sanitizador; nada novo no `tenantMemberGate` |
| PR-6 | Três itens seguem a §4.5 | `cd server && npx jest src/features/accounting/services/__tests__/ClosingChecklistService --selectProjects integration --runInBand` | Nenhum dos três recusa por falta de nota ou carta; só `tieOut` falso recusa |
| PR-7 | Exemplos do manual; recusas 400; arquivo idêntico sem pedir | `cd server && npx jest src/features/accounting/paises/br/sped src/features/accounting/services/__tests__/SpedGenerationService --selectProjects unit` | sha256 de hoje intacto; capacidade desligada por padrão; `lib/sped.ts` sem a palavra J210; recusa antes de criar o job |
| PR-8 | Editor, aprovação, carta, caixas só com a capacidade | `cd my-app && npx vitest run features/accounting/components/__tests__/StatementNotesPanel.test.tsx features/accounting/components/__tests__/SpedGenerationPanel.test.tsx` | Paridade pt/en; sem `canApprove` não há botão; caixas ausentes com a capacidade desligada |

### Fichas (os 8 campos do `.github/pull_request_template.md`, na ordem das colunas)

| PR | Branch | Destino | Sobreposição (conferir no dia com `gh pr list`) | Dependências | Tamanho | Aprovação | Depois de pronto | Se der errado |
|---|---|---|---|---|---|---|---|---|
| PR-1 | `dev/dn-1-pl-nucleo` | `main` | `schema.prisma`, `factory.ts`, `auditCanonical.ts`, `IPostingRepository.ts`, `ChartOfAccountsFixture.ts` | nenhuma | 14 arquivos, ~750 linhas | revisor (contábil) | Nada muda para quem usa. Migração antes do código | `git revert`; `DROP TABLE` da troca de tipo |
| PR-2 | `dev/dn-2-pl-br-rota` | `main` | `schema.prisma`, repositório do perfil fiscal, `routes/accounting.ts`, `docs.paths.ts`, `openapi.json`, `factory.ts` | PR-1 mergeado | 13 arquivos, ~720 linhas | revisor (lei: NBC TG e ITG 1000; acesso do contador) | A API responde a demonstração e a troca manual do porte | `git revert`; `DROP COLUMN` |
| PR-3 | `dev/dn-3-pl-tela` | `main` | `AccountingView.tsx`, `accounting.service.ts`, os dois `accounting.json` | PR-2 mergeado | 7 arquivos, ~600 linhas | verde (tela) | Aba "Patrimônio líquido" para o dono e o contador. Build de produção | `git revert` |
| PR-4 | `dev/dn-4-notas-nucleo` | `main` | `schema.prisma`, `factory.ts`, `auditCanonical.ts`, `AccountingPolicy.ts`, `errors.ts` | nenhuma | 14 arquivos, ~790 linhas | revisor (acesso: quem aprova) | Nada muda para quem usa. Migração antes do código | `git revert`; `DROP TABLE` das duas |
| PR-5 | `dev/dn-5-notas-rotas-br` | `main` | `routes/accounting.ts`, `docs.paths.ts`, `openapi.json`, `factory.ts`, `DocumentAttachment.model.ts` | PR-4 e PR-2 mergeados (a porta nasce no PR-1 e a regra de porte no PR-2) | 15 arquivos, ~780 linhas | revisor (lei e acesso) | A API das notas responde | `git revert` |
| PR-6 | `dev/dn-6-checklist-anuais` | `main` | `models/closingChecks.ts`, `ClosingChecklist*.ts` | PR-2, PR-5 e `dev/fa-1-checklist-nucleo` mergeados | 5 arquivos, ~300 linhas | revisor (contábil) | Três itens de dezembro passam a avisar | `git revert`: voltam a "não se aplica" |
| PR-7 | `dev/dn-7-ecd-j210-j800` | `main` | `lib/sped.ts`, `SpedGenerationService.ts`, `SpedEcdDto.ts`, `factory.ts`, `routes/accounting.ts` | PR-2 e PR-5 mergeados | 13 arquivos, ~760 linhas | revisor (leiaute fiscal) | Nada muda: capacidade desligada. O [[H1]] ganha o passo do teste | `git revert`: a ECD volta a não conhecer os pedidos |
| PR-8 | `dev/dn-8-notas-ecd-tela` | `main` | `AccountingView.tsx`, `SpedGenerationPanel.tsx`, `accounting.service.ts`, os dois `accounting.json` | PR-5 e PR-7 mergeados | 11 arquivos, ~790 linhas | verde (tela) | Aba "Notas explicativas". Build de produção | `git revert`; a API continua valendo |

## 12. Dependências de merge

- PR-1 · antes · do PR-2 · antes · do PR-3: a regra do Brasil implementa a porta do PR-1, e a tela chama a rota do PR-2.
- PR-4 · antes · do PR-5: as rotas chamam o serviço das notas.
- PR-2 · antes · do PR-5: os modelos por porte usam a regra de porte.
- `dev/fa-1-checklist-nucleo` (fatia 1, PR-1) · antes · do PR-6: `models/closingChecks.ts` nasce lá; invertendo, não compila.
- PR-2 e PR-5 · antes · do PR-6 e do PR-7: os leitores e os registros leem demonstração e notas.
- PR-7 · antes · do PR-8: as caixas leem a rota de capacidades.
- Migrações dos PR-1, PR-2 e PR-4 · antes · do código de cada um no deploy.
- [[H1]] · logo depois · do PR-7: sem o teste no PVA a capacidade fica desligada; nada quebra se demorar.
- `EXPORT-RELATORIOS` · sem ordem · o PDF destas peças é item a acrescentar lá (`L-20261222-191215-e56a`).

## 13. Write-set

**PR-1:** `server/prisma/schema.prisma`, `server/prisma/migrations/**`,
`server/src/features/accounting/models/equityFacts.ts`, `…/fixtures/ChartOfAccountsFixture.ts`,
`…/repositories/*EquityFactOverride*.ts`, `…/repositories/IPostingRepository.ts`, `…/PostingRepository.ts`,
`…/services/EquityStatementService.ts`, `…/dtos/EquityStatementDto.ts`,
`…/ports/FinancialStatementsCountryPort.ts`, `…/services/__tests__/EquityStatementService*.test.ts`.

**PR-2:** `server/prisma/schema.prisma`, `server/prisma/migrations/**`,
`…/paises/br/services/BrFinancialStatementRules.ts` (+ teste), `…/paises/br/models/equityFactsBr.ts`,
`…/repositories/ICompanyFiscalProfileRepository.ts`, `…/CompanyFiscalProfileRepository.ts`,
`server/src/controllers/accountingStatementsController.ts` (+ teste de aceitação), `…/dtos/__tests__/__dto-shapes__.json`.

**PR-3:** `my-app/features/accounting/components/EquityStatementPanel.tsx` (+ teste), `…/AccountingView.tsx`,
`my-app/lib/services/accounting.service.ts`, `my-app/public/locales/pt/accounting.json`, `…/en/accounting.json`.

**PR-4:** `server/prisma/schema.prisma`, `server/prisma/migrations/**`, `…/models/noteVariables.ts`,
`…/services/noteRendering.ts`, `…/services/FinancialStatementNoteService.ts`,
`…/repositories/*FinancialStatementNote*.ts`, `…/dtos/FinancialStatementNoteDto.ts`,
`…/policies/AccountingPolicy.ts`, `…/IAccountingPolicy.ts`, `server/src/lib/errors.ts`, testes dos três serviços.

**PR-5:** `server/src/controllers/accountingStatementsController.ts`, `…/paises/br/fixtures/notasModelo.ts`,
`…/paises/br/services/BrFinancialStatementRules.ts`, `…/models/DocumentAttachment.model.ts`,
`…/services/FinancialStatementNoteService.ts`, `…/dtos/FinancialStatementNoteDto.ts`,
`docs/accounting/fontes-oficiais/TRANSCRICAO-ITG1000-NBCTG1002-notas-carta-2026-12-22.md`,
`docs/accounting/fontes-oficiais/MANIFEST.md`, `…/dtos/__tests__/__dto-shapes__.json`, testes.

**PR-6:** `…/models/closingChecks.ts`, `…/services/ClosingChecklist*.ts` e os testes deles.

**PR-7:** `…/paises/br/sped/ecdEquityRegisters.ts`, `…/paises/br/sped/ecdNotesRegister.ts`,
`…/paises/br/services/BrEcdStatementRegisters.ts`, `…/ports/EcdExtraRegistersPort.ts`, `server/src/lib/sped.ts`,
`…/services/SpedGenerationService.ts`, `…/dtos/SpedEcdDto.ts`, `server/src/controllers/spedController.ts`, testes.

**PR-8:** `my-app/features/accounting/components/StatementNotesPanel.tsx`, `…/StatementNoteEditor.tsx` e
`…/SpedGenerationPanel.tsx` (+ teste de cada), `my-app/features/accounting/AccountingView.tsx`,
`my-app/lib/services/accounting.service.ts`, `my-app/public/locales/pt/accounting.json`, `…/en/accounting.json`.

**Registros (pontos de estrangulamento):** `server/src/lib/factory.ts`, `server/src/routes/accounting.ts`,
`server/src/routes/docs.paths.ts`, `server/public/openapi.json`,
`server/src/features/accounting/domain/audit/auditCanonical.ts`, `server/prisma/schema.prisma`.

## 14. Frase de `executa`

> Executa o BRIEF `docs/accounting/BE-INCR-FECHAMENTO-DEMONSTRACOES-NOTAS-ECD-brief.md`, PRs 1 a 8, na ordem da §11.

## 15. As cinco perguntas (OPS-001)

1. **Responde ao objetivo sob a letra?** O objetivo é o contador revisar e assinar em vez de montar (PRE-ADR §1, itens
   2 e 3). A demonstração sai do razão e fecha com ele; a nota é escrita uma vez e avisa quando o número muda; quem
   aprova continua sendo o contador (ITG 2000 (R1), item 12).
2. **Grau:** as tabelas da §1 trazem o grau por linha. Inferido: fato 6 (dado real) e insumo 1. Hipótese: H-1 a H-5.
3. **Caso adversarial tentado:** "uma microentidade que cresceu num ano só é obrigada a notas?" O F-FA-7 dizia "receita
   do ano anterior". A NBC TG 1002, P3, só obriga depois de dois anos seguidos. A ITG 1000, item 5, classifica pelo ano
   anterior. As duas convivem: virou aviso, troca manual e a pergunta P7.
4. **Checagem que teria falhado:** o PRE-ADR citava só a regra do saldo final do J210 e dava a soma dos J215 como
   certa. Lido o manual de novo, o J210 lista nove regras de registro e duas de campo (contadas nos nomes, dossiê §1
   item 2), e a da soma tem texto com duas leituras (H-1). Sem isso o
   teste do PR-7 fixaria uma fórmula como se fosse a do programa.
5. **Verdade e risco nas duas primeiras linhas:** no topo.
