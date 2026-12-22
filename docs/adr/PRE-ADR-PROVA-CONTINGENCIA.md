# PRE-ADR-PROVA-CONTINGENCIA — Conciliação em quatro vias e queda do autorizador

- **Data:** 2026-12-22
- **Status:** **Proposed.** Nenhum fork aqui está ratificado. Não é `executa`: nenhum código está autorizado.
- **Nós propostos (ainda sem nota):** `CONCILIACAO-QUATRO-VIAS` e `CONTINGENCIA-EMISSOR`
  (`docs/plano/PROPOSTA-COMPLEMENTO-FIN-CTB-FIS-2026-10-20.md:320-321`). A nota de cada um só nasce depois da resposta do
  dono (`docs/plano/README.md` §Fold). Este documento não cria nó nem BRIEF.
- **Autorização:** dono, chat, 22/12/2026, questionário: *"Plano agora, código depois (Recomendado)"* e *"Passar o Odoo
  na régua inteira"* (`D-2026-12-22-LIDER-DE-MERCADO`, na `main`). Cobre PR só de documento para as linhas 26 e 29 da
  régua (`docs/mercado/REGUA-32-2026-12.md:70` e `:78`). Não cobre código.
- **Divergência registrada (passo 1 da `sessao-planejamento`):** a autorização fala da régua, não destes dois nomes. Os
  dois nós são as linhas 26 e 29 dela (`PROPOSTA…:303`). Leitura da sessão, a confirmar: está coberto.
- **Autor:** `sessao-planejamento` (agente). Os forks são do dono.
- **Base:** `origin/main` = `338685969`.
- **Dossiê legal:** [`pesquisas-legais/contingencia-emissor-nfe-nfse/relatorio.md`](../../pesquisas-legais/contingencia-emissor-nfe-nfse/relatorio.md)
  (fontes oficiais baixadas em 22/12/2026; as cópias das normas ficam fora do versionamento).

**Em duas linhas.** A contingência da NFC-e com a SEFAZ fora **já existe no servidor** (`NfceContingenciaService`); o nó
`CONTINGENCIA-EMISSOR` encolhe para o que sobra: aviso a quem vende, NF-e 55, NFS-e nacional e o prazo do RPS de São
Paulo. A conciliação em quatro vias não existe: há três cruzamentos soltos, e este documento desenha um retrato por mês
que estende o que já há, sem lançar nada no razão.

**Risco principal.** Para a NFS-e nacional, **não achei norma que fixe o recibo e o prazo** da contingência (§3.2). O
desenho usa um limite interno, que não é lei. Na conciliação, o risco é a tela virar ruído: por isso toda diferença
esperada tem código e conta de ponte (§2.3), e só a que sobra vira pendência.

---

## 1. O que existe hoje

Caminhos abreviados: `ACC` = `server/src/features/accounting`.

### 1.1 Contingência

| Fato | Onde | Grau |
|---|---|---|
| NFC-e com a SEFAZ fora: a venda sai `tpEmis=9`, com número novo; a nota normal vira órfã | `ACC/services/NfceContingenciaService.ts:142` | verificado |
| A entrada automática só vale para NFC-e, em falha de **comunicação** (rejeição não liga) | `ACC/services/dfeEnvio.ts:61` | verificado |
| Um job transmite as notas em contingência, confere o prazo e resolve as órfãs | `NfceContingenciaService.ts:195` | verificado |
| Prazo: 23:59:59 de Brasília do primeiro dia útil seguinte; aviso faltando 4 h | `ACC/models/nfceContingencia.ts:15` e `:24` | verificado |
| Entrada e saída manuais por rota (`PUT`/`GET /nfce-contingencia/:unitId`), com auditoria | `server/src/routes/accounting.ts:312`; `NfceContingenciaService.ts:39` | verificado |
| O aviso de prazo vai a **um** endereço da instância (`ALERT_WEBHOOK_URL`), não ao salão | `server/src/jobs/DfePollScheduler.ts:187`; `server/src/lib/alertWebhook.ts:116` | verificado |
| Tela: só o rótulo do status "em contingência". Não há tela de ligar, sair ou ver o prazo | `my-app/features/accounting/components/dfe/dfeLabels.ts:16`; `docs/accounting/FE-INCR-NFCE-brief.md:51` | verificado (duas buscas em `my-app`) |
| A tela de contingência está planejada (BAL-23 e BAL-24), sem código | `docs/accounting/FE-INCR-NFCE-brief.md:214` | verificado |
| NF-e 55: falha de comunicação deixa o documento `SENT`; o job reconsulta. Sem SVC, sem EPEC | `dfeEnvio.ts:84`; `nfceContingencia.ts:72` | verificado (busca por `SVC` e `EPEC` em `ACC`: só a nota "fora do escopo" em `adapters/dfe/sefaz/sefazEndpoints.data.json:4904`) |
| NFS-e: o único adaptador é o manual (portal). Não há envio por API em que cair | `ACC/adapters/dfe/ManualEmissor.ts:18` | verificado |
| A transmissão real depende de um assinador ligado; o caminho A1 espera `executa` | `ACC/adapters/dfe/selectDfeEmissor.ts:66`; [[X10a]] | verificado |
| Caixa sem alcançar o **Luminaris** (outro problema): BRIEF próprio, forks pendentes | `docs/accounting/BE-INCR-NFCE-OFFLINE-CAIXA-brief.md:12` | verificado |

### 1.2 Comparação item a item (o primeiro passo do roteiro)

| O nó pede | NFC-e | NF-e 55 | NFS-e nacional | NFS-e São Paulo |
|---|---|---|---|---|
| Modo de contingência | **coberto** (off-line) | falta | falta (nem há envio por API) | falta (adaptador planejado, [[NFSE-PAULISTANA]]) |
| Reenvio com prazo | **coberto** (job) | falta | falta | falta |
| Aviso | **parcial**: só à equipe da instância | falta | falta | falta |
| Tela | planejada no `FE-INCR-NFCE` | falta | falta | falta |

**Conclusão.** O nó **não cai inteiro**, mas a parte da NFC-e sai dele: servidor pronto e tela já planejada em outro
BRIEF. O `BE-INCR-NFCE-OFFLINE-CAIXA` também não entra: trata a queda do nosso servidor, não a do autorizador. Sobram
quatro peças (§3). A régua continua certa ao dizer que a linha 29 só pontua com a transmissão ligada.

### 1.3 Conciliação

| Fato | Onde | Grau |
|---|---|---|
| Título × razão, na **posição de hoje**, sem período: a receber, a pagar, conta do balcão, estoque | `ACC/services/TieOutDiagnosticService.ts:142-215` | verificado |
| Subrazão fiscal de receita × razão, **por mês** (contas `3.1` + `3.3` − `3.2`, sem o encerramento) | `ACC/services/ReceitaFiscalService.ts:227` | verificado |
| Uma NF-e × uma venda, total contra total, a pedido do operador | `ACC/services/NfeSaleReconciliationService.ts:29` | verificado |
| O documento fiscal guarda a venda (`saleId`), o lançamento âncora e os valores | `server/prisma/schema.prisma:2380` | verificado |
| A linha de receita fiscal guarda venda, competência, tipo e a cota do profissional | `server/prisma/schema.prisma:3539` | verificado |
| O título a receber **não** guarda a venda; a venda de balcão não gera título, vai direto à conta `1.1.2.01` ou `1.1.2.02` | `server/prisma/schema.prisma` (`model Receivable`); `TieOutDiagnosticService.ts:24-52` | verificado (campo); inferido (fluxo, pelo comentário) |
| Nenhum serviço junta os quatro lados | busca por `FourWay`, `quatro`, `4 vias` em `server/src`: zero | verificado (duas buscas) |
| O fechamento assistido já reserva o check `FOUR_WAY_RECONCILED`, que responde "peça não construída" | `origin/dev/brief-fechamento:docs/accounting/BE-INCR-FECHAMENTO-ASSISTIDO-brief.md:127` e `:214` | verificado (é plano, não código) |

---

## 2. Desenho — `CONCILIACAO-QUATRO-VIAS`

### 2.1 O que são as quatro vias

Por pessoa jurídica, unidade e mês de competência:

| Via | O que soma | De onde lê hoje |
|---|---|---|
| 1. A receber | o que as vendas do mês geraram para receber | lançamentos das vendas nas contas `1.1.2.01` e `1.1.2.02`, mais títulos emitidos no mês (`1.1.2.03`) |
| 2. Razão | receita do mês: crédito − débito de `3.1`, `3.3` e `3.2`, sem o encerramento | `ReceitaFiscalService.tieOut` (reuso) |
| 3. Notas | notas autorizadas em produção no mês, menos as canceladas | `FiscalDocument` |
| 4. Base | receita que a apuração do mês usou | apuração confirmada do regime (Simples, PIS/Cofins, IBS/CBS) |

No plano de contas antigo, as contas são `1.1.2` e `1.1.5` (`ACC/fixtures/ChartOfAccountsFixture.ts:158-161`).
A chave comum é a **venda**. Onde não há venda (lançamento manual em conta de receita, título avulso), a linha entra
sem par e vira pendência.

### 2.2 Fronteira e dado

**Prisma first-class**, pela tabela do `CLAUDE.md` raiz: é prova de fechamento, igual para todos, e precisa ser
imutável. Não é tabela que o usuário desenha. A skill `module-boundary-selector` não foi rodada; a classificação segue o
PRE-ADR do fechamento assistido (`PRE-ADR-FECHAMENTO-ASSISTIDO.md:145`), que já decidiu o mesmo para a peça vizinha.

- `FourWayReconciliationRun`: um retrato por (dono, unidade, competência, rodada). Guarda os quatro totais, a ponte
  (§2.3), a contagem de pendências, o ator e a data. **Imutável**: rodar de novo cria outra linha.
- `FourWayDivergence`: uma linha por (rodada, chave, motivo). Chave = venda, documento fiscal ou lançamento. Guarda o
  valor em centavos (`BigInt`), o motivo e, se houver, a justificativa.
- **Nenhum lançamento no razão.** A conciliação só lê. Quem corrige é o fluxo dono do fato (estorno, cancelamento da
  nota, reemissão).
- Sem soft-delete: retrato não se apaga. Segue a regra do `ClosingChecklistRun` do fechamento.

**Estender, não duplicar.** O `TieOutDiagnosticService` ganha um corte por período (hoje só vê a posição corrente). A
via 2 chama o `ReceitaFiscalService.tieOut`. A lista de tipos de origem que tocam a conta do balcão continua sendo o
`POS_FEEDER_SOURCE_TYPE_MAP` (`TieOutDiagnosticService.ts:41`): não nasce outra.

### 2.3 Diferenças esperadas (a ponte)

Cada diferença esperada tem um código num registro exaustivo em código (mesmo padrão do mapa acima). Fato novo que mexa
em receita, nota ou título só compila depois de dizer em qual código cai.

| Código | Entre quais vias | Por que é legítima | Como a tela explica | Estado |
|---|---|---|---|---|
| `PACOTE_SALDO` | 1 × 2 | o pacote vendido é dívida com o cliente (`2.1.1.01`) até o uso | variação do saldo de `2.1.1.01` no mês | código hoje |
| `DEVOLUCAO` | 2 × 3 | a devolução reduz a receita (`3.2`); a nota original segue autorizada | linhas de receita fiscal do tipo `DEVOLUCAO` | código hoje |
| `NOTA_CANCELADA_COM_ESTORNO` | 2 × 3 | nota cancelada e venda estornada: os dois lados zeram | par nota cancelada + estorno | código hoje |
| `REGIME_CAIXA` | 2 × 4 | no Simples pelo caixa, a base é o recebido, não o vendido | recebido de meses anteriores − a receber do mês (`ReceitaFiscalRecebimento`) | código hoje |
| `CORTE_DE_MES` | 2 × 3 | venda no fim do mês, nota autorizada no mês seguinte | par venda + nota, com as duas datas | código hoje |
| `CONTINGENCIA_NO_PRAZO` | 2 × 3 | nota emitida em contingência, ainda dentro do prazo de transmissão | prazo do documento (§1.1) | código hoje |
| `IBS_CBS_POR_FORA` | 2 × 3 | o total da nota soma IBS e CBS; a receita não | `vIbsCents` + `vCbsCents` do documento | campo existe; cálculo de 2027 em [[IBS-CBS-2027]] |
| `RETENCAO_NA_FONTE` | 1 × 3 | o título nasce líquido da retenção; a nota é bruta | retenção sofrida do título | parcial (`docs/mercado/REGUA-32-2026-12.md:77`) |
| `HOMOLOGACAO` | 3 | nota de teste não conta | ambiente do documento | código hoje |
| `COTA_PARCEIRO` | 2 × 3 e 1 × 2 | a cota do parceiro sai da receita já na venda e vira dívida de repasse; a nota mostra o total | `cotaProfissionalCents` da linha de receita fiscal | **só plano** (`origin/dev/pre-adr-dinheiro:docs/plano/nos/REPASSE-PARCEIRO.md`) |
| `GORJETA` | 1 × 2 | a gorjeta fica fora do total da venda, em conta de passivo | saldo da conta de gorjetas a repassar | **só plano** (`origin/dev/pre-adr-receita:docs/adr/PRE-ADR-RECEITA-RECORRENTE.md`) |
| `PARCELADA` | 1 | a venda parcelada vira N títulos; a soma dos títulos é a venda | títulos da venda | **só plano** (PR #1743, `origin/dev/brief-venda-parcelada`) |
| `DEVOLUCAO_PRODUTO` e `DEVOLUCAO_PACOTE` | 1 × 2 × 3 | reembolso pendente fica em `1.1.2.01`; crédito do cliente vai a `2.1.1.02` | fatos da devolução | **só plano** (PR #1737, `origin/dev/e1-devolucao-forks` e `origin/dev/brief-devolucao-pacote`) |

Os cinco códigos "só plano" **não entram no primeiro corte**. Cada um entra no PR que criar o fato. Antes disso, o fato
não existe e não há o que explicar.

**Pendências (o que não é legítimo):** `NOTA_REJEITADA_COM_RECEITA` · `NOTA_CANCELADA_SEM_ESTORNO` ·
`VENDA_SEM_NOTA` (F-PC-5) · `NOTA_SEM_VENDA` · `CONTINGENCIA_VENCIDA` · `LANCAMENTO_SEM_ORIGEM` (receita lançada à mão) ·
`BASE_DIFERENTE` (apuração confirmada com base que a ponte não explica) · `SEM_APURACAO` (via 4 ausente).

### 2.4 Exemplo com números (fatos de hoje)

Quatro vendas no mês, Simples por competência.

| Venda | Lançamento (D / C) | Via 1 | Via 2 | Via 3 | Via 4 |
|---|---|---|---|---|---|
| A — serviço de R$ 100 no cartão, nota autorizada | D `1.1.2.02` 100 / C `3.1` 100 | 100 | 100 | 100 | 100 |
| C — produto de R$ 50, devolvido no mês | D `1.1.2.01` 50 / C `3.3` 50; depois D `3.2` 50 / C `1.1.2.01` 50 | 0 | 0 | 50 | 0 |
| D — pacote de R$ 1.000, usados R$ 300 | D `1.1.2.02` 1.000 / C `2.1.1.01` 1.000; depois D `2.1.1.01` 300 / C `3.1` 300 | 1.000 | 300 | 300 | 300 |
| E — serviço de R$ 80, nota **rejeitada** | D `1.1.2.01` 80 / C `3.1` 80 | 80 | 80 | 0 | 80 |
| **Total** | | **1.180** | **480** | **450** | **480** |

Ponte: 1.180 − 700 (`PACOTE_SALDO`) = 480. 480 + 50 (`DEVOLUCAO`) − 80 (pendência: `NOTA_REJEITADA_COM_RECEITA`) = 450.
480 = 480. Resultado: **uma pendência de R$ 80**, o resto explicado. Os lançamentos do quadro são inferidos dos
comentários dos mappers; a nota do pacote no uso (e não na venda) é **assumida** e precisa ser conferida no BRIEF.

### 2.5 Estados, permissão, bordas

- **Estado da rodada:** não tem. É retrato. O resultado é `PASS` (zero pendência), `WARN` (toda pendência justificada)
  ou `FAIL`. É o mesmo alfabeto do checklist do fechamento.
- **Justificar** uma pendência: texto de 10 a 1.000 caracteres, auditado. Vira `WARN`, nunca `PASS`. Segue o F-FA-4 já
  ratificado (`PRE-ADR-FECHAMENTO-ASSISTIDO.md:277`).
- **No fechamento:** o check `FOUR_WAY_RECONCILED` deixa de responder "peça não construída" e passa a ler a última
  rodada do mês. `FAIL` recusa o fechamento definitivo, com override do contador; no fechamento provisório só avisa.
  É o F-FA-11 (c), já ratificado (`:337`). Rodada mais velha que o último lançamento do mês conta como desatualizada.
- **Quem pode:** ler = quem lê a apuração (`canReadTaxAssessment`); rodar e justificar = quem fecha período
  (`canClosePeriod`). Funcionário: as rotas ficam sob `/api/accounting`, que o `tenantMemberGate` já lista
  (`server/src/middleware/tenantMemberGate.ts:63`); o BRIEF diz se abre a leitura.
- **Multiunidade:** uma rodada por unidade. Não há visão somada no primeiro corte.
- **Repetição:** rodar duas vezes cria duas rodadas; a última vale. A justificativa é copiada para a rodada nova
  quando chave, motivo e valor são os mesmos; mudou o valor, a pendência volta a aberta.
- **Concorrência:** duas rodadas ao mesmo tempo: as duas gravam; vale a de maior número, atribuído na transação.
- **Dado antigo:** mês anterior a esta peça não tem rodada. A leitura devolve `run: null`, sem preenchimento retroativo.
  Mês já fechado em definitivo pode ser rodado só para leitura.
- **Vazio:** mês sem venda dá `PASS` com zeros. Unidade sem emissão ligada: ver F-PC-5.
- **Falha no meio:** a rodada grava numa transação só (retrato + pendências). Não há efeito fora dela.
- **Erro de negócio:** 400 (competência inválida), 403 (sem permissão), 404 (rodada inexistente). Nunca 401.
- **Como reverter:** as duas tabelas são novas (`CREATE TABLE`). O revert do código basta; as tabelas ficam órfãs.

### 2.6 A lacuna vizinha `L-20261222-172807-4ece`

**Não entra.** Ela diz que "verificar cadeia" não lê o razão (`ACC/services/AuditService.ts:159`): é prova de que o
razão não foi alterado por fora. A conciliação compara quatro somas e **supõe** o razão íntegro. São provas diferentes,
com dono e correção diferentes. O que este desenho deixa pronto é o lugar: quando a `4ece` for corrigida, ela vira mais
um check do fechamento, ao lado deste.

---

## 3. Desenho — `CONTINGENCIA-EMISSOR` (o que sobra)

### 3.1 O que a lei manda, por tipo

| Tipo | Contingência | Forma | Prazo | Fonte |
|---|---|---|---|---|
| NFC-e | obrigatória | geração prévia, autorização depois (`tpEmis=9`) | primeiro dia útil seguinte | Aj. SINIEF 19/16 cl. 11ª, I e § 1º II |
| NFC-e por EPEC | **acaba em 05/04/2027** | — | — | Aj. SINIEF 43/26 (revoga a cl. 11ª III e a cl. 14ª) |
| NF-e 55 | **facultativa** | SVC (autoriza na hora) · EPEC ou formulário de segurança (transmitir depois) | SVC: não há · EPEC: 168 horas | Aj. SINIEF 07/05 cl. 11ª, I a III e § 7º |
| NFS-e São Paulo | emitir RPS | RPS em duas vias, depois NFS-e | 10º dia seguinte; não prorroga em dia não útil | Decreto municipal 53.151/2012, arts. 88, 90 e 92 |
| NFS-e nacional | prevista | "recibo relativo à prestação de serviço", depois transmitir | **não achei** | Decreto 12.955/2026, arts. 136 a 138 |

O Aj. 43/26 confirma a decisão de 13/10 de deixar o EPEC da NFC-e fora
(`docs/accounting/BE-INCR-NFCE-EMENDA-2-brief.md:38`). Nada muda no código de hoje.

### 3.2 As quatro peças

**Peça 1 — aviso a quem vende.** Hoje só a equipe da instância recebe o aviso. O salão, que responde pela multa, não
fica sabendo. A peça leva os três eventos que já existem (perto do prazo, vencida, órfã que falhou) para a tela e,
conforme o F-PC-4, para o e-mail. Sem tabela nova: os eventos saem do resumo do job (`ContingenciaTickSummary`). O "já
avisei" precisa durar até o documento ser autorizado; fica gravado no documento, como o job já faz para os alertas de
consulta (`DfePollScheduler.ts:34`).

**Peça 2 — NF-e 55.** Opção recomendada no F-PC-2: só SVC. O envio que falha por comunicação tenta o ambiente de
contingência da SEFAZ virtual, com o mesmo XML e o tipo de emissão trocado. Autorizou, acabou: não há nota impressa
antes da autorização nem prazo para cumprir. Se a SVC também estiver fora, a nota espera em `SENT`, como hoje. É
permitido porque a contingência da NF-e é faculdade. Dado: nenhuma tabela; um campo de endereço por UF no arquivo de
endereços que já existe (`ACC/adapters/dfe/sefaz/sefazEndpoints.data.json`).

**Peça 3 — NFS-e nacional.** Só faz sentido depois do envio por API ([[X10i]]). Desenho: a declaração fica numa fila
com a mesma máquina de estados do documento fiscal; o cliente recebe um recibo de prestação de serviço, marcado "não é
documento fiscal"; o job transmite quando o serviço volta. O prazo de alerta é o do F-PC-3. O número não se reusa
(Decreto 12.955/2026, art. 124 § 3º).

**Peça 4 — RPS de São Paulo.** O adaptador planejado já envia RPS em lote ([[NFSE-PAULISTANA]]). O que falta lá é o
relógio: alerta no 8º dia e "vencido" no 11º, com o mesmo aviso da peça 1. Entra como emenda do BRIEF daquele nó, não
como código deste.

### 3.3 Estados, permissão, bordas

- **Estados:** os do documento fiscal, sem estado novo. A NF-e por SVC vai de `SENT` a `AUTHORIZED`. A fila da NFS-e
  usa `CONTINGENCY`, que já existe.
- **Quem pode:** ligar e sair da contingência = quem emite (`canEmitFiscalDocument`); ver = quem lê documento fiscal.
  Igual a hoje (`NfceContingenciaService.ts:94` e `:105`).
- **Repetição:** o reenvio usa a chave do documento. O job reconsulta antes de reenviar (`dfeEnvio.ts:84`).
- **Limite de tentativas:** não há teto para falha de comunicação: o job tenta a cada ciclo
  (`NfceContingenciaService.ts:195`). O reenvio da nota rejeitada segue a decisão 10 de 29/10, que não reli. O Odoo faz
  o mesmo na falha de rede e não reenvia sozinho o erro de conteúdo (§4).
- **Aviso repetido:** um aviso por documento e por evento. A marca é gravada antes do envio do e-mail; se o envio
  falhar, o job tenta de novo no próximo ciclo.
- **Multiunidade:** o estado de contingência já é por unidade e ambiente.
- **Dado antigo:** documento em contingência anterior à peça 1 entra no primeiro ciclo do job e avisa uma vez.

---

## 4. O que o Odoo e o ERPNext fazem (só produto)

Consulta de 22/12/2026 pela skill `consulta-odoo`. Odoo `20.0` em `6f8e8e43`; ERPNext `version-16` em `d2275897`.
Linhas conferidas por um subagente de leitura; não reli os arquivos.

| Ponto | O que fazem | Onde | Aqui |
|---|---|---|---|
| Envio falha por rede | a fatura segue confirmada; o documento eletrônico fica "a enviar", com o erro gravado | Odoo `addons/account_edi/models/account_edi_document.py:27-34` | igual: o documento fica `SENT` |
| Quem reenvia | um job agendado, sem teto de tentativas; erro de conteúdo não reenvia sozinho; há botão de tentar de novo | Odoo `account_edi_document.py:237-252`; `addons/account_edi/models/account_move.py:363-374` | igual |
| Como o usuário sabe | faixa de aviso na fatura. Sem e-mail e sem atividade | Odoo `addons/account_edi/views/account_move_views.xml:19-24` | tela = **RESPONDIDO — D-2026-12-03-ODOO**; e-mail é o F-PC-4, porque lá não há prazo legal com multa |
| Conferência subrazão × razão | Odoo não tem. ERPNext compara o razão com o livro de pagamentos, só a receber e a pagar | ERPNext `erpnext/accounts/report/general_and_payment_ledger_comparison/` | temos o equivalente (`TieOutDiagnosticService`) |
| Diferença trava o fechamento? | ERPNext só registra a divergência; não avisa nem trava | ERPNext `erpnext/accounts/utils.py:2820-2843` | vale o nosso F-FA-11, já ratificado |
| Notas e base do imposto na conferência | nenhum dos dois | busca negativa nos dois | é o diferencial da linha 26 |

---

## 5. Forks

Só produto sem resposta, lei ambígua, arquitetura ou irreversível. Todos **PENDENTES**.

| Fork | Pergunta | Opções e efeito | Recomendada | Fonte |
|---|---|---|---|---|
| **F-PC-1** | O nó `CONTINGENCIA-EMISSOR` continua existindo, já que a NFC-e está coberta? | (a) continua, menor: as quatro peças do §3.2; a linha 29 da régua aponta para ele. (b) cai: cada peça vira emenda de [[X10a]], [[X10i]] e [[NFSE-PAULISTANA]]; nenhum nó novo, mas a linha 29 fica sem dono único. | **(a)** | §1.2 |
| **F-PC-2** | Na NF-e 55, o que fazer quando a SEFAZ cai? | (a) só SVC: sem prazo a cumprir; se a SVC também cair, a nota espera. (b) SVC e EPEC: emite sempre, mas cria prazo de 168 horas, DANFE em duas vias e risco de nota "inábil". (c) nada: a nota espera; custo zero, e o salão fica sem nota enquanto durar a queda. | **(a)** | Aj. SINIEF 07/05 cl. 11ª |
| **F-PC-3** | Na NFS-e nacional, sem prazo achado na norma, que limite interno o sistema usa para avisar? | (a) um dia útil, igual à NFC-e: o mais apertado; avisa cedo demais se a norma for mais larga. (b) cinco dias úteis: folga maior; se a norma for mais curta, o aviso chega tarde. (c) não desenhar a peça 3 até achar a norma: nenhum risco de prazo errado, e a NFS-e fica sem contingência. | **(a)**, com a pergunta ao contador do dossiê §4 | Decreto 12.955/2026, arts. 136 a 138 |
| **F-PC-4** | Quem recebe o aviso de prazo de contingência, e por onde? | (a) tela e e-mail ao dono da conta e a quem emite: chega mesmo com o sistema fechado; depende do envio de e-mail. (b) só tela, como o Odoo: nada a construir além da tela; quem não abrir o sistema perde o prazo. (c) tela, e-mail e WhatsApp pelo BotAdmin: o mais visível; depende de outro produto. | **(a)** | §4; [[EMAIL-CONECTORES]] |
| **F-PC-5** | Venda sem nota é sempre pendência? | (a) só quando a unidade tem emissão ligada para aquele tipo; sem emissão, a via 3 responde "não se aplica" e a conciliação fecha em três vias, com aviso. (b) sempre: a unidade que emite no portal vê todas as vendas como pendência até importar as notas. (c) nunca: a via 3 é só informativa; perde-se a prova que a linha 26 promete. | **(a)** | `selectDfeEmissor.ts:43` |
| **F-PC-6** | O resultado da conciliação é gravado ou calculado a cada leitura? | (a) gravado, como retrato imutável: o fechamento tem prova datada; duas tabelas novas. (b) calculado na hora: sem tabela; a justificativa não tem onde ficar e o mês fechado pode mudar de resultado depois. | **(a)** | `PRE-ADR-FECHAMENTO-ASSISTIDO.md:201-214` |

### Escolhas tomadas (rotina, declaradas)

1. **Tolerância zero.** Centavos inteiros dos dois lados; diferença de R$ 0,01 é pendência.
2. **Chave da comparação = a venda.** É o que as três tabelas já guardam.
3. **Gravidade no fechamento** segue F-FA-4 e F-FA-11, já ratificados. Não abro fork repetido.
4. **Quem justifica** = quem fecha período.
5. **A lacuna `4ece` não entra** (§2.6).
6. **Códigos "só plano" entram com o PR do fato**, não antes.
7. **Peça 4 vira emenda do BRIEF da Nota Paulistana**, não código deste nó.
8. **Sem lançamento no razão** em nenhum dos dois nós.

---

## 6. Corte em incrementos

Solução completa, em etapas. Cada PR sai da `main` e volta para ela.

### 6.1 `CONCILIACAO-QUATRO-VIAS`

| Etapa | Entrega | Depende de | PRs (estimativa) |
|---|---|---|---|
| Q-0 | Contrato: DTOs Zod, registro de códigos, migração só com `CREATE TABLE` | resposta do F-PC-6 | 1 |
| Q-1 | Leitura pura das quatro vias e da ponte; corte por período no tie-out existente | Q-0 | 1 a 2 |
| Q-2 | Rodar, justificar, rotas, auditoria; o check do fechamento passa a ler a rodada | Q-1; `BE-INCR-FECHAMENTO-ASSISTIDO` FA-2 mergeado | 1 |
| Q-3 | Tela: quatro totais, ponte, pendências com link para o fato; vazio, carregando, erro, sem permissão; 375 px; pt e en | Q-2 | 1 |
| Q-4+ | Um código de ponte por fato novo (`COTA_PARCEIRO`, `GORJETA`, `PARCELADA`, devoluções) | o PR de cada fato | dentro do PR do fato |

**O que a revisão deve conseguir provar (Q-1 e Q-2):** o exemplo do §2.4 dá 1.180 / 480 / 450 / 480 e uma pendência de
R$ 80; rodar duas vezes cria duas rodadas e nenhum lançamento; o razão antes e depois da rodada é idêntico. Invariantes:
nenhuma escrita em `JournalEntry` ou `Posting`; o registro de códigos é exaustivo (fato novo sem código não compila).

### 6.2 `CONTINGENCIA-EMISSOR`

| Etapa | Entrega | Depende de | PRs (estimativa) |
|---|---|---|---|
| C-1 | Aviso de prazo na tela e por e-mail (peça 1) | F-PC-4; envio de e-mail; transmissão ligada ([[X10a]]) | 1 a 2 |
| C-2 | NF-e 55 pela SVC (peça 2) | F-PC-2; NF-e 55 transmitindo ([[X10a]]) | 1 |
| C-3 | NFS-e nacional: fila, recibo, alerta (peça 3) | F-PC-3; envio por API ([[X10i]]) | 2 |
| C-4 | Emenda ao BRIEF da Nota Paulistana: relógio do RPS (peça 4) | [[NFSE-PAULISTANA]] | 1, só documento |

**O que a revisão deve conseguir provar (C-1):** documento em contingência a 3 h do prazo gera um aviso, e o segundo
ciclo do job não gera outro; falha no envio do e-mail não apaga a marca e tenta de novo. Invariante: nenhuma mudança no
cálculo do prazo (`nfceContingencia.ts:24`).

**Ordem entre os dois nós:** a conciliação não depende da transmissão e pode começar primeiro. A contingência inteira
espera o [[X10a]].

### 6.3 Fica fora

- Venda com o servidor do Luminaris fora (`BE-INCR-NFCE-OFFLINE-CAIXA`).
- EPEC e formulário de segurança da NF-e, salvo resposta (b) no F-PC-2.
- Conciliação somada de várias unidades.
- Conciliação de adquirente (`CONC-ADQUIRENTE`, linha 15 da régua) e de extrato (já existe).
- Contingência de municípios fora de São Paulo que não usam o ambiente nacional.
- Correção da lacuna `4ece`.

---

## 7. Pendente de validação externa

1. **Contador ou Receita:** qual documento técnico define o recibo e o prazo da contingência da NFS-e nacional
   (Decreto 12.955/2026, art. 136, parágrafo único, e art. 137).
2. **Contador:** quando sai a nota de um pacote (na venda ou no uso). O exemplo do §2.4 assume "no uso".
3. **Devolução de serviço e ISS:** já há pedido ao contador no PR #1737; a ponte `DEVOLUCAO` de serviço depende dele.

## 8. Insumos ausentes

- MOC 7.0 Anexo III (contingência da NF-e) e NT 2014.001 v1.41 (EPEC): não lidos. Só importam se o F-PC-2 for (b).
- Endereços da SVC por UF: não conferidos no portal da NF-e. A etapa C-2 confere antes de gravar.
- Os mappers de venda não foram lidos linha a linha; os lançamentos do §2.4 vêm dos comentários do tie-out.

## 9. Riscos e como cada um seria percebido

| Risco | Como aparece |
|---|---|
| A ponte explica demais e esconde erro real | teste com o exemplo do §2.4 mais um lançamento manual de receita: tem de dar pendência |
| A ponte explica de menos e a tela vira ruído | mês real de homologação com mais de 5 % das vendas em pendência: rever os códigos antes de ligar o check |
| Fato novo entra sem código de ponte | não compila (registro exaustivo) |
| Prazo interno da NFS-e nacional diferente do que a norma vier a fixar | o prazo fica em parâmetro legal, com data de vigência; a troca não exige código |
| O aviso não chega e o prazo vence | a própria conciliação acusa `CONTINGENCIA_VENCIDA` no mês |
| A NFC-e por EPEC voltar à pauta | não volta: o Aj. SINIEF 43/26 a revoga em 05/04/2027 |
| O check trava fechamento por rodada velha | a rodada mais velha que o último lançamento do mês aparece como "desatualizada", com botão de rodar de novo |

## 10. Dependências de merge

- `BE-INCR-FECHAMENTO-ASSISTIDO` (branch `dev/brief-fechamento`) · antes de Q-2 · sem o registro de checks, o
  `FOUR_WAY_RECONCILED` não tem onde ligar.
- [[X10a]] com transmissão ligada · antes de C-1 e C-2 · sem ela não há contingência real para avisar.
- [[X10i]] · antes de C-3 · sem envio por API não há fila.
- PRs #1737 e #1743 e os PRE-ADRs de dinheiro e de receita · junto com cada código "só plano" · código de ponte sem o
  fato é código morto.

## 11. Gates de envio [OPS-001]

1. **Responde ao objetivo?** Sim: diz o que já está coberto, desenha o que falta e lista seis forks.
2. **Grau em cada afirmação?** Sim, nas tabelas do §1; o que é plano está marcado "só plano".
3. **Caso adversarial tentado:** procurei SVC, EPEC e conciliação de quatro lados com dois termos cada, para não
   repetir o "não existe" de outubro. A contingência da NFC-e, dada como ausente na proposta, existe.
4. **Checagem que teria falhado:** o `baixar` acusou texto novo no Aj. SINIEF 19/16; sem reler, o documento citaria o
   EPEC da NFC-e como opção viva.
5. **Verdade e risco nas duas primeiras linhas:** sim.
