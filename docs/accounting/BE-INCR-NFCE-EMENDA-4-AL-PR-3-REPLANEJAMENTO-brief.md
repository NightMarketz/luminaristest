# BE-INCR-NFCE — EMENDA 4, replanejamento do AL-PR-3 (fila do assinador local) depois de 3 rodadas sem PASS

> `sessao-planejamento`, agente `planejador`, 2026-11-28. Base: `origin/main` `88dbb3bde`. Emenda a linha AL-PR-3 e a
> AL-PR-4 do §5 de [`BE-INCR-NFCE-EMENDA-4-assinador-local-brief.md`](BE-INCR-NFCE-EMENDA-4-assinador-local-brief.md)
> (nó [`X10a`](../plano/nos/X10a.md)). **Sem código.** Os itens AL-6..AL-16, o contrato §4 e os forks F-AL-0..11 do
> BRIEF original **não mudam**; muda o desenho do AL-14, o corte em PRs e o destino dos PRs #1146 e #1354.
>
> **Autorização, literal:** dono, questionário (AskUserQuestion) da sessão maestro de 28/11/2026, sobre o PR #1146:
> *"Replanejar a abordagem (Recomendado)"*. **Cobre só este documento.** Não ratifica fork, não fecha nem mergeia PR, e
> não é o replanejamento do X10a/X10i pedido pela [[D-2026-11-22-GUARDA-A1-TODOS-OS-USOS]] (lacuna
> `L-20261122-030533-63e8`), que pede autorização própria (F-R3-0).
>
> **Em duas linhas:** os três achados (A1, A2, A3) e os três consertos seguintes são o mesmo defeito de desenho: a
> retomada AL-14 é decidida por uma marca em memória, por dispositivo, posta antes de a nota virar `PENDING_SIGNATURE`.
> A emenda leva essa decisão para o estado gravado do documento e corta o trabalho em 4 fases na `integration/x10a`.
> **Risco principal:** a decisão de 22/11 (A1 guardado no servidor) pode tornar o assinador local caminho secundário;
> isso é fork aberto (F-R3-0) e nenhuma fase além da C é independente dele.

## 0. Formulário (contexto fixo)

- **Item a planejar:** AL-PR-3 da EMENDA-4 (itens AL-6..AL-11, AL-13, AL-14 e o resto do AL-16;
  `BE-INCR-NFCE-EMENDA-4-assinador-local-brief.md:375`), mais o destino do AL-PR-4 empilhado (`:376`).
- **Autorização:** a citação acima. **Confere com o item:** pede reabrir o AL-PR-3 com o que as 3 rodadas acharam. A
  regra que leva o PR ao planejador é [[D-2026-11-06-REVISAO-CONVERGENCIA]] item 4 e
  [[D-2026-11-25-BRANCH-LONGA-E-TURNOS]] §6 passo 4. O `executa` da EMENDA-4 inteira (dono, chat, 07/11, na nota do nó)
  segue valendo para os itens ratificados; os itens marcados `[fork:…]` abaixo só entram depois da resposta do dono.
- **Insumos lidos:**
  - PR #1146, cabeça `14e3b7553` (branch `claude/x10a-al-pr3-fila-tarefas`, base `integration/x10a`): os diffs de
    `5a2dfe6f8`, `4eb28ad8d`, `ef7ebd1d7` em `DfeSignerTaskService.ts`, as mensagens e o `--stat` dos 7 commits
    seguintes, e na cabeça os arquivos `DfeSignerTaskService.ts` (353 linhas), `dfeEnvio.ts`, `DfeSigner.model.ts`,
    `factory.ts` e o model `DfeSignerTask`.
  - PR #1354, cabeça `df40a2310`: diff próprio contra a cabeça do #1146 e os imports dos 3 arquivos novos.
  - Passagem da noite `<git-common-dir>/turno/revisao-2026-11-28.md`, blocos "#1146" e "#1354".
  - Decisões: [[D-2026-11-06-REVISAO-CONVERGENCIA]], [[D-2026-11-25-BRANCH-LONGA-E-TURNOS]],
    [[D-2026-11-22-GUARDA-A1-TODOS-OS-USOS]], [[D-2026-11-07-X10A-EMENDA-4-LACUNAS]],
    [[D-2026-11-25-FORKS-DRENAGEM-DA-CAIXA]], [`ADR-ASSINADOR-LOCAL`](../adr/ADR-ASSINADOR-LOCAL.md) D7.
  - BRIEF vizinho: [`BE-INCR-DFE-POLLING-DESISTE-brief.md`](BE-INCR-DFE-POLLING-DESISTE-brief.md) (P3 espera o #1146).
  - **Código em `main`:** `FiscalDocumentLifecycleService.ts` (`pollPendingOnce` `:413`, `enviarPendentesDaUnidade`
    `:800`, `enviarDeNovo` `:826`), `schema.prisma:2410-2421` (colunas de polling por documento), `factory.ts:1730`
    (gancho do callback OAuth), `selectDfeAssinador.ts:20`.
  - **Caixa de lacunas:** as entradas que citam o #1146, o #1354 ou os arquivos deles (mapa no §7).
- **Nós vizinhos:** consome AL-PR-1 (#1140) e AL-PR-2 (#1142), já em `main`. É consumido pelo AL-PR-4 (#1354), pelo
  AL-PR-5 (assinador .NET, que implementa o protocolo §4.2), pelo FE-INCR-NFCE-ASSINADOR (FA-PR-2/3, aviso de
  `PENDING_SIGNATURE`) e pelo P3 do BRIEF de polling.

## 1. Diagnóstico: por que as 3 rodadas não convergiram

Grau: **verificado** pelo diff dos commits de correção e pelo arquivo na cabeça. O texto dos revisores das 3 rodadas não
foi achado (busca nos threads por "#1146"; a passagem da noite também não o tem), então o que cada revisor escreveu é
**inferido** da mensagem do commit que o corrige (§10 item 1).

### 1.1 A causa comum

O BRIEF descreve o AL-14 como um evento: *"o primeiro poll depois de uma queda dispara o reenvio"* (`:145`). Ele não diz
onde mora o fato "há nota esperando este assinador" nem quem é o dono da nova tentativa. A implementação pôs a decisão
no serviço da fila (`DfeSignerTaskService`), que não conhece o documento (`documentId` da tarefa fica nulo, decisão de
implementação declarada no corpo do PR), e a derivou de sinais do processo:

| Sinal | Onde | Defeito de desenho |
|---|---|---|
| `voltou` = `lastSeenAt` mais velho que 90 s | `poll`, `registrarHeartbeat` | A nota pende com 20 s de silêncio; queda de 20 a 90 s nunca é "voltou" |
| Marca por dispositivo `retomarNoProximoPoll` | `executar`, linha 265 da cabeça | Em memória (some no reinício), por dispositivo (não por nota) e posta **antes** de `dfeEnvio` gravar `PENDING_SIGNATURE` |
| Freio `retomadasPorMarca` (3 em 10 min, 60 s de espaço) | `reservarRetomada` | Em memória; conta retomadas do dispositivo, não tentativas da nota; os números são política não decidida |

Cada correção trocou uma heurística de tempo por outra, e cada uma abriu o caso seguinte:

| Commit (24/11) | Achado | O que fez | O que abriu |
|---|---|---|---|
| `5a2dfe6f8` 11:27 | **A1** (rodada 1): queda menor que 90 s deixa a nota para o `reenviar` manual | marca em memória quando a tarefa vence | a tarefa que a própria retomada cria vence e marca de novo: laço |
| `4eb28ad8d` 11:35 | **A2** (rodada 2): o laço | só `NAO_ENTREGUE` marca; `AsyncLocalStorage` impede a retomada de rearmar | a queda com a tarefa já entregue (ramo `ENTREGUE`) volta a ficar sem retomada: o A1 de novo |
| `ef7ebd1d7` 11:50 | **A3** (rodada 3): o A1 reaberto | marca nos dois ramos e freio por dispositivo | marca posta antes da nota; teto e espaço são política; PIN aberto recebe pedido repetido |
| `5966d0b04` 13:07 | sem revisão | poll que chega antes de a nota ser gravada "devolve" a marca e o slot | o devolver lia a marca depois de apagar |
| `98cb45e78` 15:14 | sem revisão | lê antes do delete (a retomada rodava a cada poll, para sempre) | — |
| `60cfde3c2` 15:36 | sem revisão | teste do teto com relógio injetado (o real falhou no CI) | — |

As rodadas 2 e 3 leem só o diff novo ([[D-2026-11-06-REVISAO-CONVERGENCIA]] item 4). Os três consertos saíram em 23
minutos e nenhuma rodada voltou a olhar o desenho. As lacunas abertas `4ed8` (marca perdida no reinício), `6c88` (o
servidor não distingue caixa que voltou de PIN aberto), `0c16` (quantos pedidos de PIN o operador tolera) e `15b2` (o
polling gasta tentativa com o assinador fora) são a mesma causa.

### 1.2 O que os 7 commits depois da 3ª rodada mudaram

- **3 seguem remendando o AL-14** (tabela acima).
- **1 é contrato cruzado:** `320b6990a` cria `DfeTransporteIndisponivelError`; o mesmo hunk já está em `main` pelo #1378.
- **3 mudam outra coisa** (`e0ba95027`, `c30029558`, `14e3b7553`): o timeout e a conexão derrubada no envio da NFC-e
  normal deixam de ligar a contingência na hora e passam por consulta da chave (2 respostas 217 com 2 min de espaço, ou
  5 min de consulta falhando). Isso altera a decisão 4 de 29/10 (`D-2026-10-29-X10A-PR7-9-FORKS`) em arquivos do caminho
  que já está em `main` (`dfeEnvio.ts`, `FiscalDocumentLifecycleService.ts`, `SefazSoapClient.ts`). A única origem é a
  frase *"Decisão do dono (chat, 2026-11-24)"* na mensagem do `e0ba95027`; não há nota em `docs/plano/decisoes/`. A
  mesma ideia já tinha entrado e sido revertida na branch (`0e9ff3b8d` de 08/11, revertido por `5a7f0cf9c` em 11/11). O
  título dos commits diz "F-AL-6", mas o F-AL-6 ratificado trata do assinador fora do ar, não do timeout da SEFAZ.

### 1.3 O que impede revisar o PR como está

- **Conflito com a `main`:** `git merge-tree --write-tree origin/main 14e3b7553` acusa conflito em `SefazSoapClient.ts`
  e `FiscalDocumentLifecycleService.ts`. Até `e0ba95027` a fusão é limpa; o conflito nasce em `c30029558` (com o relógio
  total do #1395) e em `14e3b7553` (com o polling do #1378/#1392/#1414). Ou seja, só os commits fora do escopo conflitam.
- **Diff inflado:** a `integration/x10a` está 0 commits à frente e 45 atrás da `main`, e a branch do PR recebeu a `main`
  por merge direto (`915a9833a`, `9a173b6dc`). Contra a base o PR mostra 68 arquivos e 5.172 linhas; o trabalho próprio
  (contra o merge-base com a `main`) são 49 arquivos e 4.045 linhas. O revisor não consegue fatiar o que é do PR.
- **Três assuntos num PR:** fila e protocolo, emissão pelo assinador com retomada, e a regra de timeout da NFC-e.

## 2. O que esta emenda muda (e o que não muda)

| Peça | #1146 hoje | Com esta emenda |
|---|---|---|
| Fila, long-poll, adaptadores, pré-voo, lista de hosts, eventos (AL-6..AL-11, AL-13, AL-16) | escritos e com teste | **transportados sem mudança de comportamento**, mais as lacunas do §7 |
| Retomada AL-14 | marca e freio em memória, na fila | **estado gravado no documento**, no serviço do ciclo do documento; a fila só avisa "assinador presente" `[fork:F-R3-1]` |
| Timeout da NFC-e normal | 3 commits dentro do PR | fase própria, condicionada ao registro da decisão `[fork:F-R3-5]` |
| Unidade de trabalho | 1 PR de 68 arquivos empilhado em base parada | 4 fases na `integration/x10a`, um commit por item |

Não reabre F-AL-0..11, o contrato §4.2 do protocolo nem as decisões L-AL-1..6.

## 3. Checklist de comportamentos, por fase

Marcadores do BRIEF original: `[direto]`, `[fork:F-R3-n]` (vale o ramo recomendado se o dono ratificar),
`[transporte]` (o código já existe no #1146; o item é levá-lo sem mudar comportamento, com o teste que já o prova).
Cada item é **um commit**, com o id no título. Ids `RA-n`, `RB-n`, `RC-n`, `RD-n` (a letra é a fase) para não colidir
com `AL-n` nem com os achados `A1..A3`.

**Branch de trabalho: `integration/x10a`.** Antes da primeira fase, uma `sessao-integracao` traz a `main` para ela
(hoje é avanço direto, 0 à frente e 45 atrás). Ordem: **A e C em paralelo** (write-sets disjuntos, com a ressalva do §8) → **B** → **D**.

### Fase A — fila e protocolo (PR novo, base `integration/x10a`)

Origem do transporte: o **diff** de `60cfde3c2` contra o merge-base dele com a `main`
(`git diff $(git merge-base origin/main 60cfde3c2) 60cfde3c2 -- <caminhos da fase>`), aplicado sobre a
`integration/x10a` atualizada. **Não** é checkout de arquivo: a árvore de `60cfde3c2` carrega uma `main` antiga, e copiar
dela `schema.prisma`, `factory.ts`, `logEvents.ts`, `DfeEmissorPort.ts` ou o snapshot desfaria commits posteriores da
`main`. O snapshot de shape é o da base mais a chave nova, inserida à mão (a regeneração no Windows reordena tudo).

Para a fase compilar sozinha: os tipos `FilaDoAssinador`, `NovaTarefaAssinador` e `SemResposta`, que no #1146 vivem em
`dfe/local/AssinadorLocal.ts` (arquivo da Fase B), saem para `dfe/local/filaDoAssinador.ts` (só tipos) nesta fase.
`paraUnidade` (pré-voo AL-13) e os casos de retomada do `dfeSignerTarefas.integration.test.ts` **não** entram na A:
voltam no RB-5 e no RB-10.

- **RA-1 [transporte] Migração da `DfeSignerTask`** (contrato §4.3 do original) com timestamp **posterior** à última
  migração da `main` (hoje `20261125150100`), mais `accountingResetClassification`, `test/helpers/db.ts` e o
  re-chaveamento (`rekeyLegacyUnitCli`). Fecha `42a7`. *Teste:* o replay de migrações e o teste de classificação de
  reset passam; `prisma migrate status` sem migração fora de ordem.
- **RA-2 [transporte] DTO do protocolo §4.2** (`Heartbeat`, `TarefasResposta`, `ResultadoBody` com `certificadoDerB64`
  da L-AL-1 e `chave` opcional só no `infInut` da L-AL-5), `dfeSigner.schema.json` gerado, snapshot de shape com **só**
  a chave `DfeSignerDto.ts` nova e o tipo gerado do front. *Teste:* o teste que compara o schema gerado com o commitado;
  o snapshot de shape.
- **RA-3 [transporte] Fila AL-6:** estados, lease de 30 s renovado pelo heartbeat da tarefa, resultado idempotente por
  id (igual ⇒ 200; diferente ⇒ 409; vencida ⇒ 409; tipo trocado ⇒ 400), payload apagado ao concluir, resultado nunca
  gravado (só o hash). *Teste:* `dfeSignerTarefas.integration.test.ts`, casos de entrega, reentrega, duplicado e vencida.
- **RA-4 [transporte] Long-poll AL-7 e heartbeat AL-12/L-AL-6.** Nesta fase o poll **só entrega tarefa e grava o
  estado**; não dispara retomada nenhuma. *Teste:* com tarefa responde na hora; sem tarefa, 204 depois da espera, com
  relógio injetado; certificado diferente do pareamento ⇒ `tokenPresente = false`.
- **RA-5 [direto] Tarefa vencida não depende do poll do próprio dispositivo.** Hoje `expirarVencidas(deviceId)` só roda
  no poll daquele dispositivo: dispositivo revogado ou calado deixa `PENDING`/`DELIVERED` com o XML para sempre. A
  expiração passa a valer para todos os dispositivos em qualquer poll e na subida do servidor, sempre apagando o
  payload. Fecha a parte de `79ee` e `de40` que cabe sem agendador (o resto é o RD-2). *Teste:* tarefa de dispositivo A
  vencida expira e perde o payload no poll do dispositivo B; idem depois de reiniciar o serviço.
- **RA-6 [direto] Lista de hosts AL-11 conferida no servidor antes de enfileirar `TRANSMITIR`.** Hoje
  `hostsDoTransporte()` só é usada em teste. Host fora da lista ⇒ erro nomeado `dfe_assinador_host_fora_da_lista` e
  nenhuma tarefa criada. Fecha a outra parte de `de40`. *Teste:* a propriedade "toda URL da tabela está na lista"
  (existente) e o caso novo de URL estranha sem linha na fila.
- **RA-7 [transporte] Rotas, doc e OpenAPI:** os 3 caminhos (`GET /v1/tarefas`, `POST /v1/tarefas/:id/resultado`,
  `POST /v1/tarefas/:id/heartbeat`) em 2 toques, e o `server/public/openapi.json` regenerado com eles. Fecha `e536`.
  *Teste:* `openapi-paths` e `route-spec-wiring` no CI.
- **RA-8 [transporte] Eventos do AL-16 (resto)** no catálogo `LOG_EVENTS`. *Teste:* o teste do catálogo; nenhum log com
  XML, envelope, token ou certificado.

**O que a revisão da noite deve conseguir provar (Fase A)**

- *Comportamento:* a fila entrega, reentrega depois do lease, aceita um resultado por tarefa e não retém payload de
  tarefa concluída ou vencida, de nenhum dispositivo.
- *Comando:* `cd server && npx jest src/controllers/__tests__/dfeSignerTarefas.integration.test.ts --selectProjects integration --runInBand`
  e `npx jest src/features/accounting/dfe/local --selectProjects unit`.
- *Invariantes:* (I-A1) nenhuma linha de `dfe_signer_tasks` em estado final com `payload` não nulo; (I-A2) o resultado
  do `ASSINAR` (que traz o certificado, com o CPF do responsável) não é gravado em tabela nem em log; (I-A3) rota do
  assinador só com Bearer de dispositivo; (I-A4) **nenhum arquivo de emissão é tocado** (`dfeEnvio.ts`,
  `FiscalDocument*Service.ts`, `SefazNfeEmissor.ts` ficam iguais à base).

### Fase B — emissão pelo assinador e retomada gravada (PR novo, base `integration/x10a` depois de A e C)

- **RB-1 [fork:F-R3-2] Estado da retomada no documento:** três colunas em `FiscalDocument` (contrato §4.1) e migração.
  *Teste:* replay de migrações; documento antigo nasce com contador 0 e sem data.
- **RB-2 [fork:F-R3-1] Repositório do documento** ganha a lista das pendentes e a reserva atômica de uma tentativa
  (contrato §4.2). O `tx` é do repositório. *Teste:* integração em SQLite: duas reservas concorrentes da mesma nota,
  uma só vence.
- **RB-3 [transporte] Adaptadores AL-8, AL-9, AL-10 e L-AL-1** (`AssinadorLocalSigner`, `AssinadorLocalTransporte`,
  variante do `dfeXmlSign.ts` que expõe o conteúdo, certificado conferido pelo sha256 do pareamento). *Teste:*
  `AssinadorLocal.test.ts` (o XML assinado pelo caixa falso passa no `verifyNfeSignature`; os mapas de erro um a um).
- **RB-4 [direto] O prazo do `TRANSMITIR` tem uma fonte só:** `DFE_TRANSMITIR_TIMEOUT_PADRAO_MS` passa a derivar de
  `SEFAZ_CALL_TOTAL_MS` (`server/src/lib/outboundHttp.ts`; hoje são dois "30 s" que nenhum teste liga). Fecha `4672`. *Teste:* mudar a constante da SEFAZ
  muda o `timeoutMs` da tarefa.
- **RB-5 [transporte] Pré-voo AL-13** e a seleção por unidade (`DfeAssinaturaResolver`, `ctx.assinatura.transporte`).
  O fork `60bc` (transporte por unidade × porta desabilitada na seleção) está **com o dono** na caixa; o item vale no
  desenho por unidade, que é o que o #1146 fez. *Teste:* `FiscalDocumentAssinadorLocal.test.ts` (sem assinador ou
  certificado vencido ⇒ 400 sem número; fora ou sem token ⇒ `PENDING_SIGNATURE` sem número).
- **RB-6 [fork:F-R3-1] A entrada em `PENDING_SIGNATURE` grava o estado da retomada na mesma transição.** Pré-voo e
  tarefa que ninguém pegou (`NAO_ENTREGUE`) ⇒ pode sair no próximo poll. Tarefa entregue sem resposta (`ENTREGUE`, o
  caixa pode estar com o PIN aberto) ⇒ não antes do espaço do F-R3-3. **Só inicializa quando o contador é 0.** A
  retomada leva a nota a `SENT` antes de enviar (`enviarDeNovo`, `FiscalDocumentLifecycleService.ts:855-867`) e a falha
  a devolve a `PENDING_SIGNATURE`: essa reentrada **não zera o contador nem encurta a data** que a reserva (RB-2) já
  gravou. O estado só é limpo quando o resultado do envio é aplicado (`applyResult`) ou no `reenviar` manual. *Teste:*
  os três caminhos de entrada leem a linha do banco; a reentrada depois de uma retomada mantém contador e data.
- **RB-7 [fork:F-R3-1] `retomarPendentesDoAssinador(scope, now)`** no `FiscalDocumentLifecycleService`: lista as
  pendentes da unidade cujo tipo sai pelo assinador local (`selectDfeAssinador`), em ordem de criação; reserva
  (RB-2); chama o `enviarDeNovo` que já existe. Tentativa conta quando a retomada sai. **Fila por ordem de criação
  entre as notas sem número:** a varredura para na primeira nota sem número que ainda não venceu o espaço, e as sem
  número criadas depois dela esperam (regra em `main`, `:796-798`: quem espera sem número o recebe na ordem de
  criação). Nota que já tem número não segura nem é segurada. Atingido o teto (F-R3-3) ⇒
  marca desistência, evento `dfe.signer_retomada_desistiu` e a nota espera o `reenviar`. O `reenviar` manual zera o
  estado. *Teste:* unidade com relógio injetado, um caso por linha da tabela do §5.
- **RB-8 [fork:F-R3-1] A fila só avisa presença.** Todo poll com `tokenPresente` chama o gancho
  `setOnAssinadorPresente` fora do caminho da resposta. Saem `retomarNoProximoPoll`, `retomadasPorMarca`,
  `reservarRetomada`, `devolverMarca`, `semPendentes`, o update condicional `voltou` como gatilho e as três variáveis
  `DFE_SIGNER_RETOMADA_*`. *Teste:* `grep` desses nomes em `server/src` devolve vazio; o poll sem nota pendente faz uma
  leitura e nenhuma escrita em `fiscal_documents`.
- **RB-9 [direto] O polling de `SENT|PROCESSING` não gasta tentativa com o assinador fora:** `pollPendingOnce` trata
  `AssinaturaRemotaError` `ASSINADOR_INDISPONIVEL` como já trata `DfeTransporteIndisponivelError`
  (`FiscalDocumentLifecycleService.ts:439`). Fecha `15b2`. *Teste:* consulta com a tarefa vencendo `NAO_ENTREGUE` 9
  vezes não liga `pollGaveUpAt`.
- **RB-10 [direto] Testes de regressão com o nome do achado**, em SQLite real e com o caixa falso:
  **A1** queda de 30 s depois de a nota pender ⇒ sai no primeiro poll seguinte; **A2** a tarefa da retomada vence ⇒ o
  contador da nota sobe, **não volta a 0 ao passar por `SENT`**, nenhuma tentativa sai antes do espaço e a 4ª não sai
  (desistência marcada); **A3** caixa cai com a tarefa entregue e volta ⇒ a nota
  sai depois do espaço, uma autorização só; **4ed8** o serviço é recriado entre a pendência e a volta ⇒ a nota sai;
  **corrida** o poll chega antes de a nota ser gravada ⇒ sai no poll seguinte, sem nada a "devolver"; **dois polls
  simultâneos** ⇒ uma tentativa; **ordem** duas notas sem número, a mais velha dentro do espaço ⇒ a mais nova não sai
  antes dela e os números seguem a ordem de criação.

**O que a revisão da noite deve conseguir provar (Fase B)**

- *Comportamento:* nota que espera o assinador sai sozinha quando ele está presente, uma vez, e para sozinha no teto;
  reinício do servidor não muda nada disso.
- *Comando:* `cd server && npx jest src/features/accounting/services/__tests__/FiscalDocumentAssinadorLocal.test.ts src/features/accounting/dfe/local --selectProjects unit`
  e `npx jest src/controllers/__tests__/dfeSignerEmissao.integration.test.ts --selectProjects integration --runInBand`.
- *Invariantes:* (I-B1) **uma autorização por nota**: nenhuma sequência de polls produz dois envios da mesma tentativa;
  (I-B2) assinador fora **não** liga contingência (AL-9, F-AL-6 a); (I-B3) nota que espera sem número só consome número
  na transação do envio (E-13), e uma nota sem número não passa à frente de outra sem número criada antes na mesma
  unidade (`FiscalDocumentLifecycleService.ts:796-798`; provado pelo caso "ordem" do RB-10); (I-B4) o `DfeSignerTaskService` não guarda estado de retomada
  em memória; (I-B5) o caminho PSC (`pscCredentialService.setOnAuthorized`, `factory.ts:1730`) segue igual.
- *Sabotagem sugerida:* tirar a reserva do RB-2 deve deixar vermelho o caso "dois polls simultâneos".

### Fase C — timeout da NFC-e normal consulta antes de contingenciar `[cond:F-R3-5]`

Só existe se o dono registrar a decisão de 24/11. Independe do assinador local: vale também para o `SefazSoapClient`
com certificado no servidor. Origem do transporte: os diffs de `e0ba95027`, `c30029558` e `14e3b7553`, **reaplicados
sobre a `main`** (o conflito é com #1395 e #1378). Os comentários e os títulos de commit citam a nota de decisão do
F-R3-5, não "F-AL-6": o F-AL-6 ratificado é outra regra (§1.2).

- **RC-1 [fork:F-R3-5]** Em `dfeEnvio.ts`: NFC-e `tpEmis = 1` com `sefaz_timeout` fica `SENT` na mesma chave, sem
  contingência; as outras falhas de comunicação (TLS, HTTP, rede fora) seguem contingenciando na hora. *Teste:* SEFAZ
  falsa lenta ⇒ `SENT`, sem número novo.
- **RC-2 [fork:F-R3-5]** Em `consultarEAplicar`: autorizada na consulta ⇒ `AUTHORIZED`; a SEFAZ que responde 217 o
  número de vezes e com o espaço do F-R3-5 ⇒ contingência pelo mesmo handler da decisão 4 (a normal vira órfã, decisão
  6). *Teste:* 217 repetido ⇒ `CONTINGENCY` com número novo; resposta perdida ⇒ `AUTHORIZED`, uma autorização.
- **RC-3 [fork:F-R3-5]** Em `SefazSoapClient`: conexão derrubada **depois** de a requisição ser escrita no socket é
  `sefaz_timeout`; antes disso segue `sefaz_tls`. Reaplicado sobre o relógio total (`totalTimeoutMs`) da `main`. Fecha
  `aad8` e `9f8e`. *Teste:* `SefazSoapClient.classificacao.test.ts`.
- **RC-4 [fork:F-R3-5]** Consulta que falha por comunicação pelo prazo do F-R3-5 ⇒ contingência. A âncora do episódio
  vai em **coluna própria** ou no estado de polling que a `main` já tem, não em `resultJson` (precedente: `6e13`, que
  tirou o episódio de adiamento do texto e o pôs em `pollDeferredSince`; [[D-2026-11-25-FORKS-DRENAGEM-DA-CAIXA]]).
  *Teste:* integração em SQLite com relógio injetado.
- **RC-5 [direto, se a fase existir]** Prova em SQLite real da corrida poll × consulta manual vendo o mesmo 217: a 2ª
  transação falha no `whenStatusIn` e desfaz tentativa, número e órfã. Fecha `e1f3`.
- **RC-6 [direto, se a fase existir]** Todo timeout da SEFAZ emite a linha `integration.failed`. Fecha `364d`.

Fica fora desta fase, no BRIEF de polling: o teto e o alerta da contingência que falha sempre (`f5fb`, item P3.1 e
F-PD-4 de [`BE-INCR-DFE-POLLING-DESISTE-brief.md`](BE-INCR-DFE-POLLING-DESISTE-brief.md), que espera esta fase).

**O que a revisão da noite deve conseguir provar (Fase C)**

- *Comportamento:* resposta perdida de NFC-e normal não gera segunda nota para a mesma venda; SEFAZ realmente fora
  continua levando à contingência, na hora ou dentro do prazo.
- *Comando:* `cd server && npx jest src/features/accounting/services/__tests__/FiscalDocumentContingencia.test.ts src/features/accounting/dfe/sefaz --selectProjects unit`
  e `npx jest src/controllers/__tests__/nfceContingencia.integration.test.ts --selectProjects integration --runInBand`.
- *Invariantes:* (I-C1) uma venda nunca tem duas NFC-e autorizadas; (I-C2) NFC-e já em contingência (`tpEmis = 9`) não
  muda de caminho; (I-C3) NF-e e NFS-e não mudam; (I-C4) nenhuma leitura de `DfeSigner*` nesta fase.

### Fase D — alerta do assinador (PR #1354, AL-15, com a base trocada)

- **RD-1 [fork:F-R3-1] O caso (d) lê o estado gravado:** "nota presa com o assinador no ar" passa a ser a nota com
  desistência marcada (RB-7), e "no ar" é a definição do sistema (`DFE_SIGNER_ONLINE_MS`, 90 s), não 15 min. Fecha
  `7726`. *Teste:* os casos do `DfeSignerHealthService.test.ts` com relógio injetado.
- **RD-2 [direto] O tick do `DfeSignerHealthScheduler` roda a varredura global da fila** (RA-5) e apaga linhas finais
  mais velhas que o prazo de retenção. Fecha o resto de `79ee` e `de40`. *Teste:* tick sem nenhum poll expira e limpa.

**O que a revisão da noite deve conseguir provar (Fase D):** só o diff novo (RD-1 e RD-2) e as linhas dos achados; os
itens (a), (b) e (c) do AL-15 já foram julgados na cabeça `df40a2310`. *Comando:*
`cd server && npx jest src/features/accounting/services/__tests__/DfeSignerHealthService.test.ts src/jobs/__tests__/DfeSignerHealthScheduler.test.ts --selectProjects unit`.
*Invariante:* o teste que descobre `jobs/*Scheduler.ts` segue exigindo o caso de alerta (F-OBS-14).

## 4. Contratos (esboço materializável)

O protocolo §4.2 e a tabela `DfeSignerTask` do §4.3 do BRIEF original valem como estão (com L-AL-1 e L-AL-5).

### 4.1 Estado da retomada no documento (RB-1) `[fork:F-R3-2]`

```prisma
model FiscalDocument {
  // … campos atuais (schema.prisma:2358) …
  // Retomada da assinatura (X10a EMENDA-4 AL-14). É do episódio de espera: sobrevive à ida a SENT que a própria retomada faz;
  // zera só quando o resultado do envio é aplicado (applyResult) e no reenviar manual.
  signRetryAttempts Int       @default(0) // retomadas automáticas que já saíram desde a entrada no estado
  signNextRetryAt   DateTime?             // não antes de; null = pode sair no próximo poll com token
  signGaveUpAt      DateTime?             // teto atingido: só o reenviar manual tira
}
```

O índice `@@index([userId, unitId, status])` que o model já tem cobre a lista; índice novo só se a medição pedir.

### 4.2 Repositório e serviço (RB-2, RB-7, RB-8) `[fork:F-R3-1]`

```ts
// repositories/IFiscalDocumentRepository.ts
/** PENDING_SIGNATURE da unidade, sem desistência, em ordem de criação. Devolve todas, vencidas ou não: a fila é decidida no serviço (RB-7). */
listPendentesDeAssinatura(scope: AccountingScope, limit: number): Promise<FiscalDocument[]>;
/**
 * Reserva UMA tentativa (compare-and-set): só casa se status = PENDING_SIGNATURE, signGaveUpAt = null e
 * signRetryAttempts = esperado. Grava attempts + 1 e signNextRetryAt = proximo. false = outro poll reservou.
 */
reservarRetomadaDeAssinatura(scope: AccountingScope, id: string, esperado: number, proximo: Date): Promise<boolean>;
marcarDesistenciaDeAssinatura(scope: AccountingScope, id: string, now: Date): Promise<boolean>;

// services/FiscalDocumentLifecycleService.ts
retomarPendentesDoAssinador(scope: AccountingScope, now: Date): Promise<{ enviadas: number; falhas: number; desistiu: number }>;

// services/DfeSignerTaskService.ts — sai setOnRetomada; entra:
setOnAssinadorPresente(fn: ((scope: AccountingScope, now: Date) => Promise<unknown>) | null): void;

// models/DfeSigner.model.ts — valores do F-R3-3 (política), num lugar só
export const DFE_SIGNER_RETOMADA_TENTATIVAS = 3;
export const DFE_SIGNER_RETOMADA_ESPACOS_MS = [60_000, 300_000] as const; // depois da 1ª e da 2ª sem resposta
```

### 4.3 Evento novo (RB-7)

`dfe.signer_retomada_desistiu` no catálogo `LOG_EVENTS`, com `documentId`, `unitId`, `dispositivoId` e o contador.
Sem XML, sem certificado.

## 5. Tabela de verdade da retomada (o que o RB-7 e o RB-10 provam)

| Situação | Estado gravado ao pender | Quando sai | Conta tentativa |
|---|---|---|---|
| Pré-voo: assinador fora ou sem token | contador 0, sem data | 1º poll com token | sim, ao sair |
| Tarefa venceu sem ninguém pegar (`NAO_ENTREGUE`) | sem data | 1º poll com token | sim, ao sair |
| Tarefa entregue, sem resposta (`ENTREGUE`: queda com a tarefa na mão ou PIN aberto) | não antes de agora + espaço | 1º poll depois do espaço | sim, ao sair |
| Retomada saiu e falhou de novo (a nota foi a `SENT` e voltou) | o que a reserva gravou: contador + 1 e a data do espaço seguinte; a reentrada não mexe | depois do espaço | sim |
| Nota sem número mais velha ainda dentro do espaço | — | as sem número mais novas da unidade esperam por ela | não |
| Contador no teto | desistência marcada, evento | só pelo `reenviar` manual | — |
| `reenviar` manual | zera contador, data e desistência | na hora | não |
| Servidor reinicia em qualquer linha acima | igual (está no banco) | igual | igual |

Custo conhecido: o gancho roda no começo do poll. Nota gravada milissegundos depois espera o poll seguinte, no máximo
os 25 s do long-poll (AL-7). É o preço de não haver marca fora do banco.

## 6. Forks — RATIFICAÇÃO PENDENTE

Nenhum se auto-ratifica. Cada um traz a evidência lida, as opções e a recomendada.

### F-R3-0 — Seguir com o assinador local antes do replanejamento do X10a/X10i (lacuna `63e8`)?
*Evidência:* [[D-2026-11-22-GUARDA-A1-TODOS-OS-USOS]] item 1 devolve a guarda do A1 ao servidor para NF-e, NFC-e e
NFS-e, e os efeitos dizem que os BRIEFs do assinador local *"precisam dizer se continuam como alternativa ou se saem"*,
em sessão de planejamento com autorização própria. A lacuna `L-20261122-030533-63e8` está aberta, sem sessão. O A3 em
token não tem como ser guardado no servidor; o tipo de certificado do 1º cliente não está em nenhum insumo (§10 item 3).
- **(a) Seguir, na ordem que isola o risco:** Fase C primeiro ou junto da A; a `63e8` é planejada em paralelo; se ela
  concluir "sai", para-se na fronteira de fase.
- **(b) Esperar a `63e8`:** só a Fase C anda (não depende do caminho do certificado); A, B e D aguardam.
- **(c) Seguir sem olhar a `63e8`.**
- **Recomendação: (a).** O assinador continua sendo o único caminho do A3, e a seleção `DFE_ASSINADOR_<KIND>` (AL-2,
  em `main`) aceita um terceiro valor sem refazer nada. **O que (a) deixa aberto:** se a `63e8` tirar o assinador, o
  trabalho das fases A, B e D (cerca de 4 mil linhas, nenhuma em `main`) e as noites de revisão delas se perdem.

### F-R3-1 — Onde a retomada AL-14 é decidida
*Evidência:* §1.1; `DfeSignerTaskService.ts` na cabeça `14e3b7553`, linhas 101-103, 160-173, 265, 305-352; o padrão
que a `main` adotou para o polling em 24–25/11 (`schema.prisma:2410-2421`, estado por documento em coluna).
- **(a) Estado gravado por documento, no serviço do ciclo do documento; a fila só avisa presença** (itens RB-1, RB-2,
  RB-6, RB-7, RB-8, RD-1). Versão incremental: a Fase A entrega a fila sem retomada nenhuma e a B liga a retomada.
- **(b) Manter a marca e o freio em memória** e corrigir o que sobra (`4ed8`, `6c88`, `0c16`), no #1146.
- **(c) Um job periódico** varre as pendentes, sem gatilho no poll.
- **Recomendação: (a).** É a causa comum dos três achados, e a camada dona do `PENDING_SIGNATURE` já é o ciclo do
  documento. (b) é o caminho que produziu três rodadas e deixa `4ed8` sem conserto possível dentro do desenho. (c)
  atrasa a nota do balcão até o tick e duplica o que o poll já sabe (assinador presente).

### F-R3-2 — Onde mora o estado da retomada
- **(a) Três colunas próprias em `FiscalDocument`** (§4.1).
- **(b) Reusar `pollAttempts`/`nextPollAt`/`pollGaveUpAt`:** sem migração, mas o mesmo campo passa a significar duas
  coisas conforme o status, e o re-arme do polling (#1409) passa a mexer na retomada.
- **(c) Na `DfeSignerTask`, com `documentId` preenchido:** a porta do assinador teria de conhecer o documento.
- **Recomendação: (a).** Mesmo critério de [[D-2026-11-25-FORKS-DRENAGEM-DA-CAIXA]] para o polling ("colunas
  próprias"). Custa uma migração na Fase B.

### F-R3-3 — Quantas tentativas automáticas e com que espaço (absorve a lacuna `0c16`, hoje com o dono)
*Evidência:* `DfeSigner.model.ts:68-70` na cabeça (3 em 10 min, 60 s, por dispositivo); cada tentativa com token pede
um PIN ao operador. É valor de política: o BRIEF original não o fixa.
- **(a) 3 por nota:** a 1ª no próximo poll com token (ou 60 s depois, se a tarefa tinha sido entregue sem resposta), a
  2ª 60 s depois da 1ª, a 3ª 5 min depois da 2ª; depois desiste e alerta.
- **(b) Sem teto, com espaço crescente até 1 h.**
- **(c) Uma tentativa só; o resto é `reenviar` manual.**
- **Recomendação: (a).** Mantém a ordem de grandeza que o #1146 já usava, agora contada por nota. (b) pode pedir PIN
  para sempre; (c) devolve o trabalho ao operador no caso comum (queda curta).

### F-R3-4 — Destino do PR #1146
*Evidência:* §1.3; teto de 3 rodadas ([[D-2026-11-06-REVISAO-CONVERGENCIA]] item 4); `git merge-tree` limpo até
`60cfde3c2`.
- **(a) Recomeçar em PRs de fase, transportando o código:** as fases A e B nascem da `integration/x10a` atualizada e
  trazem os arquivos do #1146 pela árvore de `60cfde3c2`; o AL-14 é reescrito; o dono fecha o #1146 quando o PR da
  Fase B abrir (até lá ele fica como origem do transporte). **Antes** de fechar o #1146 ou apagar a branch dele, a
  base do #1354 já tem de ter sido trocada (F-R3-6): o GitHub fecha o PR cuja base some.
- **(b) Reaproveitar a branch e o PR:** resolver o conflito, tirar os commits de timeout e corrigir o AL-14 ali.
- **(c) Reescrever do zero.**
- **Recomendação: (a).** Em (b) a próxima revisão é a 4ª rodada com outro nome, sobre um diff de 68 arquivos. (c)
  descarta cerca de 4 mil linhas em que as rodadas só acharam o AL-14. **O que (a) deixa aberto:** as fases A e B
  recebem rodada 1 completa (fatias e passada integrada), inclusive sobre código que a rodada 1 do #1146 já leu.

### F-R3-5 — Os três commits do timeout da NFC-e normal
**RESPONDIDO em 23/12: (a), com os três números confirmados** ([[D-2026-12-23-NFCE-DEMORA-CONSULTA]]). A Fase C sai em PR próprio sobre a `main`.
*Evidência:* §1.2. Decisão 4 de 29/10 (falha de comunicação ⇒ contingência) está em `main`; a mudança só existe no
#1146; o BRIEF de polling (item P3.1) já conta com ela.
- **(a) Fase própria (C), depois de a decisão de 24/11 ser registrada em `docs/plano/decisoes/`** com a frase do dono e
  os três números que a sessão escolheu sozinha: 2 respostas 217, 2 min entre elas, 5 min de consulta falhando.
- **(b) Descartar os commits:** vale a decisão 4 como está em `main`. Resposta perdida pode gerar segunda nota.
- **(c) Deixar dentro da Fase B.**
- **Recomendação: (a).** A regra é do caminho que já está em `main` e precisa de artefato de origem (regra 3 da
  sessão). Em (c) a revisão da Fase B volta a misturar dois assuntos. **Pergunta exata ao dono:** *"Confirma que
  timeout e conexão derrubada no envio da NFC-e normal não ligam a contingência na hora, e que ela só liga depois de 2
  consultas 217 com 2 minutos de espaço, ou de 5 minutos de consulta falhando? Se algum número for outro, qual?"*

### F-R3-6 — Destino do PR #1354 (AL-PR-4, PASS na noite de 28/11)
*Evidência:* o diff próprio do #1354 são 15 arquivos e 667 linhas; os três arquivos novos importam só o model do
assinador, o `prisma` e o agendador, nada do mecanismo de marca. O caso (d) foi criado em `e850bdb14` porque o teto do
#1146 não tinha alerta. O PASS foi dado sobre a base antiga.
- **(a) Manter o PR, trocar a base para a `integration/x10a` depois da Fase B, e acrescentar RD-1 e RD-2.** A branch
  tem 6 merges do AL-PR-3 antigo e 4 commits próprios (`392a9f41d`, `a1f8832d8`, `e850bdb14`, `df40a2310`): o transporte
  é `git rebase --onto` só com esses 4, por uma `sessao-integracao`. O `e850bdb14` (caso (d)) é o que o RD-1 reescreve.
  O PASS vale para o diff já lido; RD-1 e RD-2 vão à rodada 2, só no diff novo.
- **(b) Fechar e refazer o AL-15 dentro da Fase B.**
- **Recomendação: (a).** O código julgado não depende da retomada antiga. (b) joga fora um PASS e engorda a Fase B.
  **O que (a) deixa aberto:** se o rebase tiver conflito em código, o maestro decide se o PASS segue valendo.

## 7. Mapa: achado ou lacuna → item que fecha

| Id | O que é | Fecha em |
|---|---|---|
| **A1** (rodada 1) | queda menor que 90 s sem retomada | RB-6, RB-7; teste RB-10 "A1" |
| **A2** (rodada 2) | laço retomada → tarefa → vence → retomada | RB-7 (contador e espaço por nota); teste RB-10 "A2" |
| **A3** (rodada 3) | A1 reaberto no ramo entregue | RB-6 (linha `ENTREGUE` da tabela do §5); teste RB-10 "A3" |
| `L-20261124-142732-4ed8` | marca em memória se perde no reinício | RB-1, RB-8; teste RB-10 "4ed8" |
| `L-20261124-160921-0c16` (fork, com o dono) | quantos PINs | F-R3-3 |
| `L-20261124-145030-6c88` | sinal de sessão no heartbeat | **fica na caixa**: com F-R3-1 (a) o servidor não precisa distinguir; reabrir só se o runbook A3 mostrar PIN repetido |
| `L-20261124-160922-15b2` | polling gasta tentativa com o assinador fora | RB-9 |
| `L-20261124-053619-60bc` (fork, com o dono) | transporte por unidade × porta desabilitada | RB-5 depende da resposta; **fica com o dono** |
| `L-20261124-054707-79ee` | tarefa vencida e payload retidos | RA-5, RD-2 |
| `L-20261124-122236-de40` | host não conferido no servidor; linhas nunca purgadas | RA-6, RA-5, RD-2 |
| `L-20261124-142216-e536` | `openapi.json` sem os 3 caminhos | RA-7 |
| `L-20261125-110318-42a7` | migração fora de ordem | RA-1 |
| `L-20261124-215031-4672` | dois "30 s" sem ligação | RB-4 |
| `L-20261124-210729-aad8` | conexão derrubada depois do envio | RC-3 |
| `L-20261124-215648-9f8e` | conflito do #1146 com o relógio total | RC-3 (reaplicado sobre a `main`) |
| `L-20261124-224102-e1f3` | corrida poll × consulta manual sem prova | RC-5 |
| `L-20261125-110626-364d` | timeout sem `integration.failed` | RC-6 |
| `L-20261124-224101-f5fb` | contingência que falha sempre | **fica**: BRIEF de polling, P3.1, depois da Fase C |
| `L-20261128-052441-7726` (#1354 M1) | "online" de 15 min | RD-1 |
| `L-20261128-052442-db57`, `-519c`, `-c4c8`, `-aaaf` (#1354 M2..M5) | melhorias do alerta | **ficam na caixa** (não mudam o veredito; fora desta emenda) |
| `L-20261122-030533-63e8` | replanejar X10a/X10i depois do A1 no servidor | F-R3-0; **fica na caixa** até ter sessão própria |

## 8. Write-set por fase

| Fase | Edita ou cria | Choke points (PAR-001) |
|---|---|---|
| **A** | `server/src/features/accounting/services/DfeSignerTaskService.ts`, `repositories/{I,}DfeSignerTaskRepository.ts`, `repositories/{I,}DfeSignerRepository.ts`, `dtos/DfeSignerDto.ts`, `dtos/dfeSigner.schema.json`, `models/DfeSigner.model.ts`, `models/accountingResetClassification.ts`, `dfe/local/filaDoAssinador.ts` (novo, só tipos), `dfe/local/sefazHosts.{ts,json}`, `dfe/local/__tests__/sefazHosts.test.ts`, `server/src/controllers/dfeSignerController.ts`, `controllers/__tests__/dfeSignerTarefas.integration.test.ts`, `routes/dfeAssinador.ts`, `routes/docs/accounting.dfe-assinador.paths.ts`, `jobs/rekeyLegacyUnitCli.ts` e o teste dele, `server/test/helpers/{db.ts,fakeAssinadorLocal.ts}`, `my-app/types/contracts/accounting/DfeSignerDto.gen.ts` | `server/prisma/schema.prisma`, `server/prisma/migrations/**`, `server/src/lib/factory.ts`, `server/src/lib/logEvents.ts`, `server/public/openapi.json`, `dtos/__tests__/__dto-shapes__.json` |
| **B** | `dfe/local/{AssinadorLocal.ts,assinadorLocalRuntime.ts}` e o teste, `dfe/AssinadorRemotoPort.ts`, `dfe/DfeEmissorPort.ts`, `dfe/sefaz/SefazNfeEmissor.ts`, `dfe/selectDfeEmissor.ts`, `services/DfeAssinaturaResolver.ts`, `services/DfeSignerTaskService.ts`, `services/dfeEnvio.ts`, `services/FiscalDocument{Emission,Lifecycle}Service.ts`, `services/FiscalNumberVoidService.ts`, `services/NfceContingenciaService.ts`, `repositories/{I,}FiscalDocumentRepository.ts`, `services/__tests__/FiscalDocumentAssinadorLocal.test.ts`, `controllers/__tests__/dfeSignerEmissao.integration.test.ts`, `server/src/lib/dfeXmlSign.ts`; **apaga** `services/__tests__/DfeSignerTaskServiceRetomada.test.ts` | `schema.prisma`, `migrations/**`, `factory.ts`, `logEvents.ts` |
| **C** | `dfe/sefaz/SefazSoapClient.ts` e `__tests__/SefazSoapClient.classificacao.test.ts`, `services/dfeEnvio.ts`, `services/FiscalDocumentLifecycleService.ts`, `services/NfceContingenciaService.ts`, `services/__tests__/FiscalDocumentContingencia.test.ts`, `controllers/__tests__/nfceContingencia.integration.test.ts`, `server/test/helpers/fakeSefaz.ts`, a nota de decisão do F-R3-5 | `schema.prisma` e `migrations/**` só se o RC-4 for por coluna |
| **D** | os 15 arquivos do #1354 (`services/DfeSignerHealthService.ts`, `repositories/{I,}DfeSignerHealthRepository.ts`, `jobs/DfeSignerHealthScheduler.ts`, `jobs/dfeSignerHealth.job.ts` e testes) | `factory.ts`, `server.ts`, `logEvents.ts`, `alertWebhook.ts` |

A e C não têm arquivo em comum **enquanto o RC-4 não criar coluna**; se criar, as duas tocam `schema.prisma` e
`migrations/**`, e a C entra depois da A (migrações em ordem de timestamp). B toca `dfeEnvio.ts`, `FiscalDocumentLifecycleService.ts` e `NfceContingenciaService.ts`,
que a C também toca: por isso a B entra depois da C. O arquivo `D-2026-11-07-X10A-EMENDA-4-LACUNAS-AL-PR-3.md`, que só
existe na branch do #1146, entra com a Fase A.

## 9. Pendente de validação externa

1. **Token real:** quanto tempo o operador leva no PIN e se o assinador .NET segue fazendo poll com o diálogo aberto
   (define se os espaços do F-R3-3 servem). Só o runbook A3 responde.
2. **`cStat` 217 na consulta de NFC-e autorizada com resposta perdida** (RC-2): o comportamento da SEFAZ-SP em
   homologação não foi observado; os testes usam a SEFAZ falsa.

## 10. Insumos ausentes (pausados — regra 2)

1. **O texto dos revisores das rodadas 1, 2 e 3 do #1146.** Não está na passagem da noite, na caixa nem nos threads
   que a busca alcança. O diagnóstico usa o diff e a mensagem dos commits de correção.
2. **A frase do dono de 24/11 sobre o timeout.** Só existe parafraseada na mensagem do `e0ba95027` (F-R3-5).
3. **O tipo de certificado do 1º cliente (A1 ou A3)** e quantos caixas ele tem (já era o §8 item 2 do original).

## 11. Achados fora de escopo (não planejados)

Registrado na caixa nesta sessão:

1. `L-20261128-122133-d230` (débito, engenharia, G4) — a `integration/x10a` não recebe a `main` desde 24/11 (0 à
   frente, 45 atrás), contra o merge diário de [[D-2026-11-25-BRANCH-LONGA-E-TURNOS]] §1.6, e a branch do #1146 recebeu
   a `main` por merge direto. Para o X10a o passo de integração do §3 resolve; o que vai à caixa é conferir as outras
   `integration/*` abertas.

Já na caixa, só citados: `63e8` (F-R3-0), `d625` (nota do gate D5 desatualizada pela decisão de 22/11).

## 12. Gates de envio [OPS-001]

1. **Objetivo:** o §1.1 responde "por que não convergiu" (uma decisão tomada com sinais em memória, remendada três
   vezes) e os §3 e §6 dizem como recomeçar sem repetir.
2. **Grau dos claims:** causa comum, ordem dos commits, conflito com a `main` e independência do #1354 **verificados**
   (diff, `git merge-tree`, imports). O que cada revisor escreveu e a decisão de 24/11 **inferidos** das mensagens de
   commit. Que o desenho por documento fecha A1..A3 é **inferido**: nenhum teste existe ainda; a tabela do §5 é o que o
   RB-10 terá de provar.
3. **Caso adversarial tentado:** "o desenho por documento reabre o laço do A2". Na 1ª versão deste texto reabria: o estado
   "zerava ao sair de `PENDING_SIGNATURE`", e a retomada sai do estado (vai a `SENT`) antes de enviar, então o teto nunca
   chegaria. Corrigido no RB-6 e no §4.1 (o estado é do episódio; só `applyResult` e o `reenviar` manual limpam). Com
   isso a tentativa é reservada por compare-and-set no contador da própria nota, o teto é por nota, e a tarefa que a
   retomada cria e que vence só aumenta o contador daquela nota. Segundo caso: "o poll chega antes de a nota ser gravada" (o defeito do
   `5966d0b04`): sem marca, não há o que perder; a nota sai no poll seguinte, com o atraso declarado no §5.
4. **Checagem que teria falhado:** se o conflito com a `main` viesse do código da fila, transportar por fase não
   resolveria; `git merge-tree` em `60cfde3c2` e em `e0ba95027` deu 0 conflitos, e em `c30029558` e `14e3b7553` deu 1 e 2.
5. **Duas primeiras linhas:** o cabeçalho "Em duas linhas" traz a causa, a saída e o risco (F-R3-0).
