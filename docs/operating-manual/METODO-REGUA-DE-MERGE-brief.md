# BRIEF — Método com Fable 5.2 e régua de merge, replanejado sobre o regime de branch longa

**Estado:** 2026-12-02 — **todos os forks têm resposta.** F-MR-1 em 02/12 (opção b); F-MR-2 a F-MR-6 e F-MR-8 em
02/12, por questionário, todos na opção recomendada (§5); F-MR-7 sem objeto desde a decisão de 29/11. Da fase 1,
MR-1, MR-2, MR-3, MR-5, MR-6 e MR-7 foram escritos em 02/12 (dono, chat: "o que foi definido e não feito, você faz
agora") e o MR-4 está no PR #1485.
A fase 2 (régua de merge) **não está em vigor**: os forks dela têm resposta e falta implementar MR-8 a MR-13, num PR
próprio, depois que a fase 1 entrar na `main`.
**Substitui:** o PR #1223 (`claude/fable-5-2-workflow-review-0581e9`, SHA `0d90adda2`), reprovado na noite de 28/11 e
em conflito com a `main` em 5 arquivos. O #1223 fecha sem merge; o fechamento é da maestro.
**Risco principal:** a resposta do dono de 10/11 sobre o merge ("Estender com lista dura") e a decisão de 25/11
(branch longa: "vai ao lote do dono com o veredito da revisão extensa") apontam para lados diferentes. Enquanto o
fork F-MR-1 não for respondido, os itens da régua (MR-8..11 e MR-13) não podem começar.

Base lida: `origin/main` em `88dbb3bde` (28/11). Graus: **verificado** = li o arquivo ou rodei o comando nesta sessão;
**inferido** = conclusão a partir do que li; **assumido** = não conferi.

## 0. Contexto fixo

- **Item a planejar:** a proposta do #1223 ("método com Fable 5.2: vermelho com revisor PASS entra fora da lista dura,
  pausa só em fork real"), reescrita sobre o regime do #1419, com resposta aos achados A1, A2, M1 e M2 da revisão.
  Não é nó do vault: nenhuma nota em `docs/plano/nos/` tem domínio de processo (verificado, `grep`), e os BRIEFs de
  processo vivem em `docs/operating-manual/` (`MERGE-POR-RISCO-brief.md`, `CERIMONIA-POR-RISCO-brief.md`).
- **Autorização do planejamento:** dono, questionário (AskUserQuestion) da maestro de 28/11/2026, sobre o #1223:
  "Replanejar sobre a main (Recomendado)". Cobre escrever este BRIEF. Não cobre código nem ratifica fork.
- **Autorização do conteúdo:** as respostas literais do dono no questionário de 10/11, lidas na cédula do #1223
  (`docs/plano/decisoes/D-2026-11-10-METODO-FABLE-5-2.md` no SHA `0d90adda2`, linhas 7 e 35-40). **A cédula não está na
  `main`** (verificado); a `main` já a cita em `D-2026-11-11-LACUNA-VAI-AO-MAESTRO.md:218` e em
  `docs/RELATORIO-DECISOES-LUMINARIS-2026-11-24.md:94`.
- **Insumos lidos:**
  - #1223: corpo do PR, a cédula, `scripts/classe-risco.mjs` e o teste dele, e o diff de prosa dos 22 arquivos.
  - Revisão: bloco `## #1223` de `<git-common-dir>/turno/revisao-2026-11-28.md` (linhas 85-115).
  - Caixa: `L-20261128-052006-9d20` (M1) e `L-20261128-052013-0c3f` (M2), as duas `aberta`.
  - `main`: `D-2026-11-25-BRANCH-LONGA-E-TURNOS`, `D-2026-10-28-FLUXO-AUTONOMO`, `D-2026-11-06-REVISAO-CONVERGENCIA`,
    `D-2026-11-10-FAIXA1-MERGE-LIVRE`, `D-2026-11-25-MATRIZ-DE-LACUNAS` §8, `.claude/prompts/maestro.md`,
    `.claude/prompts/revisor-noturno.md`, `.claude/agents/{planejador,implementador,classificador}.md`,
    `scripts/classe-risco.mjs` e as três skills de sessão.
- **Vizinhos:** `.claude/prompts/maestro.md` e `.claude/prompts/revisor-noturno.md` leem a linha impressa pelo
  `classe-risco.mjs` (§4.1). O `CLAUDE.md` e o `maestro.md` são editados por quase todo PR de processo: entram nas duas
  fases deste BRIEF, e por isso o trabalho usa integração (§6).

## 1. O que do #1223 ainda vale, e o que a `main` já tem

Conferido arquivo por arquivo na `main` (verificado, salvo onde está dito).

| Resposta do dono em 10/11 | Na `main` hoje | Neste BRIEF |
|---|---|---|
| 1. "Estender com lista dura": vermelho de código com PASS entra sem o lote | **Não.** `maestro.md:35` manda PASS → lote; `:32`, `:39` e `:126` dizem "Nunca mergeie vermelho". O `classe-risco.mjs` não tem `LOTE_DURO` nem o campo `lote`. O #1419 mudou quem revisa e quando (a noite), e pôs o fecho da integração no lote (D-11-25 §1.7) | Fase 2, depois do fork F-MR-1 |
| 2a. "Pausa só em fork real" | **Em parte.** O passo 5 do `maestro.md` já segue a recomendada em escolha que não é de produto, lei, arquitetura nem irreversível. As três skills de sessão ainda mandam pausar em qualquer escolha ("Nunca escolha um caminho por conta própria") | Fase 1, MR-2 |
| 2b. "Teste e fix num PR só" | **Não.** OPS-006 ainda tem o nível leve com 4 condições. A D-11-25 §1.2 trouxe "cada lacuna vira um commit", que não diz se são um ou dois commits | Fase 1, MR-5, com o fork F-MR-6 |
| 2c. "cbm deixa de ser obrigatório" | **Não.** `CLAUDE.md:112`, `CLAUDE-RAIZ-DETALHE.md:9` e `sessao-feature/SKILL.md:138` ainda mandam perguntar ao cbm | Fase 1, MR-3 |
| 3a. "Aposentar retornos e PROVA" | **Em parte.** O #1419 removeu `.claude/agents/executor.md` e o `implementador.md` proíbe gravar retorno. Seguem na `main`: `scripts/prova-runner.mjs`, o teste dele, a menção no `ci.yml:463`, o `CONTRATO-DE-RETORNO.md` sem aviso, `TESTES.md`, `docs/README.md` e `classificador.md:31`, que aponta para o `executor.md` apagado | Fase 1, MR-4 |
| 3b. "Congelar as geradoras" | **Não.** Nenhuma linha no `CLAUDE.md` | Fase 1, MR-6 |
| 3c. "Docs mecânicos viram verde" | Já era verdade em 10/11 e continua: `docs/plano/nos/*.md` e `GAP-MAP.md` saem verdes | Nada a fazer |
| 4. "Opus revisa, Sonnet em teste" | **Em parte.** Os três papéis do #1419 fixam Fable (planejador) e Opus (implementador, revisor). O `MODEL-TUNING.md` e a `D-2026-09-23` não têm a emenda. O teste do Sonnet perdeu a amostra: a seção da faixa 1 do GAP-MAP tem 1 `[ABERTO]`, 2 `[EM PR]` e 48 `[CORRIGIDO]` | Fase 1, MR-7, com o fork F-MR-7 |

**O que o #1419 tornou obsoleto no texto do #1223:**
- "O maestro despacha o revisor" virou "a noite revisa e deixa o veredito na passagem". O PASS passa a ser o bloco
  `## #<n> · <SHA> · rodada <k> · PASS` de `turno/revisao-*.md`.
- A sobrevivência do PASS ("rebase ou merge da `main` sem conflito em código") tem versão mais estreita na `main`: a
  8c da MATRIZ só aceita merge da `main` sem mudar arquivo do PR. Vira o fork F-MR-5.
- A condição "commit que devolve o `GAP-MAP.md` à versão da base" era dos PRs da faixa 1 abertos antes de 10/11. Não há
  mais PR nessa situação (inferido: os 2 `[EM PR]` restantes são posteriores à emenda). Sai do texto.
- O conflito de merge em `classe-risco.mjs` não se resolve: a `main` reescreveu o `classificar()` (detecção de major
  pelo `package.json`, #1310). A fase 2 **reaplica** a lista dura sobre o arquivo da `main`; não transporta a branch.

## 2. Como cada achado da revisão se resolve

| Achado | Causa | Item que fecha | Depende de |
|---|---|---|---|
| **A1** — `maestro.md` com "Nunca mergeie vermelho" e "mergeie como VERDE" lado a lado | A regra de merge é repetida em prosa em cada bullet e em mais 5 arquivos. Regra nova acrescentada como bullet contradiz as repetições antigas | MR-12 (uma tabela só no `maestro.md`; vale com qualquer resposta de F-MR-1) e MR-13 (as outras repetições) | F-MR-1 só no MR-13 |
| **A2** — três serviços que transmitem DF-e saem `lote: não` | A palavra do dono ("transmissão e assinatura de DF-e") foi traduzida em globs por nome de arquivo. Arquivo que transmite e não tem "emission", "signer" ou "envio" no nome escapa | MR-8 (conteúdo da lista) e MR-10 (guarda de varredura: pega o arquivo pelo import da porta) | F-MR-2, F-MR-4 |
| **M1** `L-…-9d20` — globs estreitos de auth, pagamento e migração | A mesma causa do A2, em três outras palavras | MR-8 e MR-10 (a guarda pega pelo nome e testa a lista dura direto, porque estes arquivos são verdes sozinhos) | F-MR-3, F-MR-4 |
| **M2** `L-…-0c3f` — `majors`, `duvidas` e `pacotes === null` não alimentam `motivosLote` | O `lote` do #1223 enumerava os motivos caso a caso; motivo novo da `main` ficou de fora | MR-9 (invariante: motivo que não vem de arquivo ⇒ lote) | F-MR-1 |
| Item não julgado: "major pelo `package.json` fica no lote" | Dependia do conflito | MR-9 | F-MR-1 |

A leitura do revisor para o A2 ("transmissão = quem chama a porta") é dele e está marcada como inferida no bloco. Este
BRIEF **não** a adota no checklist: ela é a opção (b) do fork F-MR-2.

**Evidência do A2 e do M1 na `main` (verificado, régua do #1223 aplicada a cada arquivo):**

| Arquivo | O que faz (linha lida) | Régua do #1223 |
|---|---|---|
| `accounting/services/FiscalDocumentLifecycleService.ts` | `port.cancelar` `:1054`; `enviarDeNovo` `:826` (chamado em `:791` e `:808`); `port.consultar` `:348`, `:1261`, `:2035` | `lote: não` |
| `accounting/services/NfceContingenciaService.ts` | `port.emitir` `:236`; `port.cancelarPorSubstituicao` `:357`; `port.consultar` `:339` | `lote: não` |
| `accounting/services/FiscalNumberVoidService.ts` | `port.inutilizar` (guarda em `:84`) | `lote: não` |
| `accounting/services/NfceCscService.ts` | guarda o CSC da NFC-e cifrado (`secretBox`, cabeçalho `:17-24`); não chama a porta | `lote: não` |
| `lib/nfe.ts` | lê a NF-e recebida e **verifica** a assinatura dela (`verifyNfeSignature`, `:5`); não assina nem transmite | `lote: não` |
| `lib/nfeXml.ts`, `accounting/models/nfeMontagem.ts`, `accounting/models/janelaEventos.ts` | montagem do XML e janela de eventos; nenhuma chamada à porta nem à assinatura (`grep`; o `nfeXml.ts:6` só cita em comentário quem assina) | `lote: não` |
| `lib/danfe/**` | leitor do XML autorizado; nenhuma chamada à porta (`grep`) | `lote: não` |
| `server/src/lib/factory.ts` | raiz de composição: instancia o `PscAssinador` (`:70`); entrou na lista dura por decisão do dono (chat, 02/12: "Move factory.ts para a lista dura") | `lote: sim` |
| `my-app/features/accounting/AccountingView.tsx` | monta a seção do assinador local (`:35`); a tela em si está em `components/dfe/**`, que é `lote: sim` | `lote: não` |
| `accounting/services/dfeEnvio.ts`, `FiscalDocumentEmissionService.ts`, `DfeSignerService.ts`, `DfeAssinaturaResolver.ts`, `FiscalCertificateService.ts`, `PscCredentialService.ts`, `lib/dfeXmlSign.ts`, `lib/nfeSignature.ts`, `lib/nfse*.ts` | emissão, assinatura e credencial | `lote: sim` |
| `my-app/lib/services/auth.service.ts`, `my-app/pages/users/login.tsx`, `signup.tsx` | cliente e telas de login | `lote: não` |
| `server/src/features/sales/services/RegisterPaymentService.ts` | registro de pagamento da venda | `lote: não` |
| `scripts/migrate-deploy.mjs` | migração no deploy | `lote: não` |

Os arquivos de auth, pagamento e migração da tabela são **verdes** sozinhos. A lista dura só pesa quando o PR já é
vermelho por outro arquivo.

## 3. Checklist

Ids `MR-n`. Cada item é um commit com o id no título. Item marcado com fork só começa depois da resposta.

### Fase 1 — o que tem resposta literal de 10/11 e não mexe na régua de merge

> **Andamento (02/12/2026).** MR-1, MR-2, MR-3 e MR-6: escritos, um commit por item, num PR direto na `main` (os
> itens são de texto e a `integration/metodo-regua-de-merge` de §6 não foi criada). MR-4: PR #1485. No MR-4, o item
> do `classificador.md` já estava resolvido na `main` pelo #1468 (o arquivo não cita mais `executor.md` nem retorno);
> a linha 3a da tabela de §1 e o item abaixo ficam como registro do estado de 28/11. MR-7: escrito com os papéis de
> 29/11 (`MODEL-TUNING.md`, seção "Divisão de papéis", e emenda na `D-2026-09-23-SONNET-PARA-OPUS-LOW`); o fork
> F-MR-7 ficou sem objeto. MR-5: escrito em 02/12, com a resposta do F-MR-6 (opção a).

- **MR-1 — Cédula na `main`.** Criar `docs/plano/decisoes/D-2026-11-10-METODO-FABLE-5-2.md` a partir do blob do #1223
  (`git ls-tree 0d90adda2 <caminho>` + `git cat-file -p`), sem mudar as respostas literais nem a medição. Acrescentar a
  seção "Emenda de 28/11": (i) o #1223 fechou sem merge e este BRIEF o substitui; (ii) as respostas 2, 3 e 4 entram
  pela fase 1; (iii) a resposta 1 **não está em vigor** até a fase 2 mergear, e o texto dela segue as respostas dos
  forks F-MR-1..5 e F-MR-8; (iv) o que saiu por obsolescência (§1). `atualizado: "2026-11-28"`. Fecha os dois links órfãos da
  `main`.
- **MR-2 — Pausa só em fork real.** Texto-fonte: os hunks do #1223.
  - `sessao-feature/SKILL.md`: introdução (`:16`), regra 2 e a seção "Escolhas tomadas" (mesmo vazia) no relatório.
  - `sessao-correcao/SKILL.md`: regra 5. As regras 1 e 3 continuam PARE (arquivo fora da localização, causa raiz diferente).
  - `sessao-instrumentacao/SKILL.md`: regra 5. Interpretar o comportamento esperado continua sendo fork de produto.
  - `CLAUDE.md`: a linha "Escolha de rotina × fork".
  - `.claude/prompts/maestro.md`: só a frase do brief de sessão no passo 3 (`:60`).
  - `.claude/agents/implementador.md`, seção "Vale nos dois modos": o arquivo nasceu no #1419 e o #1223 não o conhece.
    Acrescentar "Escolha de rotina: faça e declare em 'Escolhas tomadas'".
  - Invariantes: "na dúvida entre rotina e fork, é fork" e "campo com placeholder é pausa imediata" aparecem nas três skills.
- **MR-3 — cbm como ferramenta disponível.** `CLAUDE.md:112`, `docs/operating-manual/CLAUDE-RAIZ-DETALHE.md:9` e `:23`,
  `sessao-feature/SKILL.md:138`. A regra de reuso do canônico e o CBM-001 ficam como estão. Ficam também
  `module-boundary-selector/SKILL.md:33` (passo próprio daquela skill, não regra sempre-ativa) e a nota sobre o gancho
  de SessionStart em `CLAUDE-RAIZ-DETALHE.md:26`.
- **MR-4 — Resto da aposentadoria de retornos e PROVA.**
  - Apagar `scripts/prova-runner.mjs` e `scripts/prova-runner.test.mjs`.
  - `ci.yml:463`: tirar `prova-runner` da lista do comentário (o job `scripts-tests` roda
    `node --test scripts/*.test.mjs`, por glob: apagar o teste não pede outra mudança no CI; verificado).
  - `docs/operating-manual/CONTRATO-DE-RETORNO.md`: aviso de aposentado no topo. `TESTES.md:59` e `docs/README.md:19`:
    as duas frases do #1223.
  - `.claude/agents/classificador.md:31-33`: trocar a referência ao `executor.md` apagado e ao retorno.
  - Ficam, como registro (lista fechada por `git grep -l "prova-runner"` e `git grep -l "CONTRATO-DE-RETORNO"` na
    `main`): a linha do `.gitignore`, `.claude/retornos/**`, `.claude/prompts/chats-2026-10-21.md`,
    `docs/SDD-LUMINARIS.md`, `docs/accounting/ACCOUNTING-MASTER-MAP.md`, `docs/accounting/PROXIMOS-PASSOS-2026-09-17.md`,
    `docs/operating-manual/{CERCA-DE-EXECUCAO-brief,PESQUISA-TESTES-2026-11-04,REPORTE-HUMANO-FORMAT}.md` e
    `docs/plano/destino/15-operacao-da-plataforma.md:8`.
- **MR-5 — OPS-006: lacuna num PR só.** `[F-MR-6]` `_OPERATING-GATES.md` (seção OPS-006 e a linha `:275` da tabela),
  `sessao-correcao/SKILL.md:134`, `sessao-instrumentacao/SKILL.md:43` e a regra 1 dela, `CLAUDE.md:151` e o bullet das
  5 sessões, e a linha "Isolada → defeito/débito" do passo 3b do `maestro.md`. `GAP-MAP-POR-LACUNA-brief.md:276` cita
  o nível leve e fica como registro. A prova do teste vermelho pelo motivo
  certo continua obrigatória em qualquer resposta do fork.
- **MR-6 — Geradoras congeladas.** Uma linha no `CLAUDE.md`: as skills geradoras e o pipeline orquestrador →
  implementador → revisor não são invocados nem mantidos; valem o Contrato e os exemplos de referência. Nenhum arquivo
  de skill geradora é tocado. O `skill-audit` continua gate.
- **MR-7 — Papéis e modelos.** `[F-MR-7]` `docs/operating-manual/MODEL-TUNING.md` (seção "Divisão de papéis", com o
  aviso de que os itens "Fable 5" não foram reconferidos para o 5.2) e a emenda em
  `D-2026-09-23-SONNET-PARA-OPUS-LOW.md`. O texto sobre o Sonnet segue a resposta do fork.

### Fase 2 — a régua de merge (só com F-MR-1 = a ou b)

- **MR-8 — `LOTE_DURO` e o campo `lote` sobre o `classificar()` da `main`.** `[F-MR-1, 2, 3, 8]` Reaplicar a lista do
  #1223 (`scripts/classe-risco.mjs:134-194` no SHA `0d90adda2`) no arquivo da `main`, com os globs que as respostas dos
  forks F-MR-2, F-MR-3 e F-MR-8 escolherem. A lista `VERMELHO` não muda.
- **MR-9 — Invariante do `lote`.** `lote: sim` quando o PR é vermelho e existe **qualquer** motivo que não seja "arquivo
  vermelho de código fora da lista dura": arquivo vermelho de texto, arquivo da lista dura, major pelo `package.json`,
  spec ilegível (`duvidas`), `pacotes === null` com `package.json` no PR, major pelo título, "não mergear", draft e
  lista vazia. Implementar pela regra, não por enumeração: motivo novo que alguém acrescente ao `classificar()` cai no
  lote por padrão. Fecha M2 e o item não julgado.
- **MR-10 — Guarda de varredura.** `[F-MR-4]` Teste em `scripts/classe-risco.test.mjs` que lê os arquivos versionados
  e reprova quando um arquivo **sensível** não casa nenhum glob de `LOTE_DURO` nem de `LOTE_CONFERIDO`.
  Contrato e custo medido em §4.3. Sem este item (resposta c do fork), a lista por nome fica como está e o BRIEF registra a classe aberta.
- **MR-11 — Testes da régua.** Portar os 7 casos novos do #1223 (`classe-risco.test.mjs` no SHA do PR, linhas `:79`,
  `:87`, `:105`, `:114`, `:122`, `:144`, `:153`) para o arquivo da `main`, que tem 21 casos. Acrescentar: os três
  serviços do A2 e os cinco arquivos do M1 com o resultado que os forks decidirem; os três caminhos do M2 (`majors`,
  `duvidas`, `pacotes === null`); e "a lista dura não muda `classe`, `revisor` nem `motivos`".
- **MR-12 — Uma tabela de merge no `maestro.md`.** Trocar os bullets de **vermelho** do passo 2 (`:29-39`) pela
  tabela de §4.2, indexada pela linha impressa do `classe-risco.mjs`. Apagar as duas ocorrências de "Nunca mergeie
  vermelho" (`:32`, `:39`) e o bullet da faixa 1 (`:29-31`), que a tabela absorve. O cabeçalho (`:10`), o resumo do
  dia (`:117-120`) e a linha `NUNCA` (`:126`) passam a citar a tabela em vez de repetir a regra. **Ficam como
  estão:** a mecânica do verde (`:23-28`: conferir `MERGED`, merge em série, verde com check vermelho, dependabot),
  o que fazer com FAIL, o recuo, o draft em obra, a 8a e a 8c, e "nada de comentário público".
  Este item **não depende de F-MR-1**: a `main` já tem "mergeie como VERDE" (`:30`) entre dois "Nunca mergeie
  vermelho" (`:32`, `:39`), a mesma forma do A1. Com F-MR-1 = c, a tabela entra com a regra de hoje (ver o fim de §3).
- **MR-13 — As outras repetições da regra.** Uma por linha, todas apontando para a tabela do `maestro.md`:
  - `CLAUDE.md:79` (parágrafo ⛔: "antes do lote de merge do dono") e `:168-174` (seção "Merge por classe de risco").
  - `.claude/agents/revisor-independente.md:3`: a `description` continua **entre aspas** (o #1419 consertou o YAML
    inválido; o #1223 a reescreveu sem aspas).
  - `scripts/classe-risco.mjs:5-7`: o comentário de cabeçalho.
  - `D-2026-10-28-FLUXO-AUTONOMO.md`: linha de emenda (cédula não se reescreve). O "não muda" dela continua lá.
  - `D-2026-11-10-FAIXA1-MERGE-LIVRE.md`: seção "Absorvida", com a data do merge desta fase.
  - A cédula do MR-1: a resposta 1 passa a "em vigor desde <data>", com as respostas dos forks.
  - `.claude/prompts/revisor-noturno.md` **não muda**: ele só lê `revisor: obrigatório` e não mergeia.

**Se F-MR-1 = c:** MR-8..11 e MR-13 não são executados. O MR-12 entra na fase 1, em forma reduzida: a tabela de §4.2
sem a coluna `lote` (vermelho de código com PASS → lote), com a linha da faixa 1 mantida até ela expirar. O MR-1
registra na emenda que a resposta 1 foi substituída pela D-11-25, e as lacunas `L-…-9d20` e `L-…-0c3f` são
descartadas com esse motivo.

## 4. Contratos

### 4.1 Saída do `classe-risco.mjs`

```
// --json
{
  classe: 'verde' | 'vermelho',
  motivos: string[],            // igual ao da main, byte a byte, para a mesma entrada
  revisor: boolean,             // igual ao da main
  lote: boolean,                // novo
  motivosLote: string[]         // novo; [] quando lote === false
}
// invariantes
classe === 'verde'  ⇒ lote === false && motivosLote.length === 0
lote === true       ⇒ classe === 'vermelho' && motivosLote.length > 0
lote === false && classe === 'vermelho'
                    ⇒ revisor === true && todo motivo é "arquivo vermelho de código fora da LOTE_DURO"

// linha impressa (modo texto)
verde
vermelho · revisor: obrigatório · lote: sim
vermelho · revisor: obrigatório · lote: não (entra com revisor PASS)
vermelho · revisor: não (só texto) · lote: sim
```

O prefixo `vermelho · revisor: …` não muda: o passo 1 do `revisor-noturno.md` decide a fila da noite por ele.
`vermelho · revisor: não (só texto) · lote: não` não existe.

### 4.2 Tabela de merge do `maestro.md` (forma com F-MR-1 = a)

| Linha do `classe-risco` | Base do PR | Passagem da noite, no SHA de cabeça | Ação da maestro |
|---|---|---|---|
| `verde` | qualquer | — | merge squash, com checks verdes, `MERGEABLE`, fora de draft |
| `vermelho · revisor: não (só texto)` | qualquer | — | lote, sem revisor |
| `… · lote: sim` | `main` | PASS, FAIL ou sem bloco | lote, com o veredito (FAIL: `implementador` em modo correção antes) |
| `… · lote: não` | `main` | PASS, sem achado `A` aberto | **merge squash**, com checks verdes, `MERGEABLE`, fora de draft |
| `… · lote: não` | `main` | FAIL | `implementador` em modo correção; a rodada seguinte é da noite seguinte |
| `… · lote: não` | `main` | sem bloco | não mergeia; lista no lote como "aguarda a revisão da noite" |
| `… · lote: não` | `main` | 3 rodadas sem PASS | lote, "repensar a abordagem" |
| `vermelho · revisor: obrigatório`, PR de fase | `integration/<slug>` | PASS | merge na integração (Regra 1.4, D-11-25 §2.6), como hoje |
| qualquer vermelho, PR de fecho | `integration/<slug>` → `main` | — | lote (D-11-25 §1.7) |
| qualquer vermelho | branch de outro PR (pilha fora de integração) | PASS, FAIL ou sem bloco | lote, com o veredito, como hoje (#1422, #1387, #1385, #1384, #1354) |
| PR em draft numa integração | — | — | "Em obra", como hoje |

**F-MR-1 = b (dono, 02/12):** o PR de fecho `integration/<slug>` → `main` entra pela maestro quando todo PR de fase
dentro dela teve PASS e o diff do fecho sai `lote: não`; fora disso, segue no lote. Só vale quando a fase 2 entrar
na `main`. "PASS no SHA de cabeça" segue a resposta
do fork F-MR-5.

### 4.3 Guarda de varredura (F-MR-4 = a)

```
// scripts/classe-risco.mjs
export const LOTE_CONFERIDO = [ [glob, 'por que este arquivo sensível pode entrar com PASS'] , … ]

// scripts/classe-risco.test.mjs — entrada: `git ls-files`, sem __tests__ e sem *.test.*
sensivel(f) :=  importa módulo de server/src/features/accounting/dfe/**            // quem pode chamar a porta
             || importa lib de assinatura (dfeXmlSign, nfeSignature, nfseSignature)
             || o nome casa /auth|jwt|token|login|signup|payment|charge|webhook|migrat|sign|cert|psc|reinf/i
falha se:   sensivel(f) && nenhum glob de LOTE_DURO casa f && nenhum glob de LOTE_CONFERIDO casa f
falha se:   entrada de LOTE_CONFERIDO não casa nenhum arquivo versionado      // a lista só encolhe
```

O predicado testa a lista dura direto, e não a classe do arquivo: login, pagamento da venda e migração no deploy são
verdes sozinhos e só pesam em PR já vermelho.

**Custo medido (verificado, 28/11, com a `LOTE_DURO` do #1223):** de 1.990 arquivos de código em `server/src`,
`my-app` e `scripts` (sem testes), 131 são sensíveis pelo predicado; 92 já casam a lista dura; **39 precisam de uma
linha**, em `LOTE_DURO` ou em `LOTE_CONFERIDO`. Entre os 39: os 8 arquivos do A2 e do M1; falso positivo de nome
(`AccountantAssignment*`, `*Assignment*`, `*SweepScheduler` casando `psc`, `AuthSplitLayout`); 8 arquivos
`server/src/routes/docs/*.paths.ts` de rotas sensíveis; `RegisterPaymentDto.ts`; `scripts/smoke-migration-gate.mjs`;
`lib/factory.ts`, `lib/nfe.ts`, `lib/nfeXml.ts`, `janelaEventos.ts`, `AccountingView.tsx` e `SaleDetailPanel.tsx`.

Conteúdo inicial de `LOTE_CONFERIDO`: os arquivos que as respostas de F-MR-2 e F-MR-3 deixarem de fora e os falsos
positivos, cada um com o motivo lido. Como
`scripts/classe-risco*` está na lista dura, todo PR que mexer em `LOTE_DURO` ou em `LOTE_CONFERIDO` vai ao lote do dono.
O teste roda no job `scripts-tests` que já existe (só `node`, sem `npm ci`).

## 5. Forks — respondidos pelo dono em 02/12 (F-MR-7 sem objeto)

Todos mudam quem mergeia sem o dono, ou reconciliam duas falas do dono. Nenhum foi decidido aqui: as respostas são
do dono, em 02/12, e cada uma está no topo do seu fork.

### F-MR-1 — A resposta "Estender com lista dura" (10/11) vale no regime de branch longa (25/11)?

- **RESPONDIDO em 02/12/2026: opção (b).** Frase do dono, por questionário: "Vale também no fechamento". A regra
  é a do texto da opção (b) abaixo e só entra em vigor com a fase 2, cujos forks foram respondidos em 02/12.
- **Evidência.** 10/11, opção escolhida: "Todo vermelho de código com revisor PASS (até 3 rodadas) e CI verde entra
  sozinho." 25/11, D-BRANCH-LONGA §1.7: "Branch longa quase sempre é vermelha, então vai ao lote do dono com o veredito
  da revisão extensa"; §5: "Quase nada mais entra como verde… o lote do dono passa a ter menos PRs, maiores". A cédula
  de 10/11 deixou o PR `integration/*` → `main` como "não coberto, fica no lote". Em 28/11 o dono mandou replanejar a
  proposta, não arquivá-la.
- **Medida (verificado, 28/11, régua do #1223 só por arquivos):** 29 PRs abertos fora de draft; 18 com base `main`; 9
  desses são vermelhos de código; **4 sairiam `lote: não`** (#1445, #1444, #1404, #1402) e entrariam com o PASS da
  noite. Os outros 11 têm base em integração ou pilha e não mudam.
- **(a) Vale para PR com base `main`; o fecho de integração segue no lote. (Recomendada)** É o texto de 10/11 somado
  ao de 25/11, sem reinterpretar nenhum. Alcance: PR isolado, PR de lacuna P0 ou `vazamento`, PR de correção. O PR
  grande continua passando pelo dono.
- **(b) Vale também para o fecho `integration/<slug>` → `main`**, quando todo PR de fase dentro dela teve PASS e o diff
  do fecho sai `lote: não`. Tira o dono do PR maior e mais arriscado do regime. Vai além do que foi respondido em 10/11
  e contra a letra do §1.7.
- **(c) Não vale mais: a decisão de 25/11 substitui.** Todo vermelho segue no lote. A lista dura não entra: A2, M1
  e M2 deixam de existir e as duas lacunas são descartadas. O A1 continua valendo na forma que a `main` já tem, e o
  MR-12 o fecha em forma reduzida (fim de §3).

### F-MR-2 — "Transmissão e assinatura de DF-e": quais arquivos (achado A2)

> **Respondido em 02/12/2026** (dono, chat, por questionário): "F-MR-2 opção (b)".

Tabela de evidência em §2. A lista do #1223 já cobre `accounting/dfe/**`, emissão, assinatura, certificado e PSC.

- **(a) Só por nome, como no #1223.** Os três serviços que chamam a porta seguem `lote: não`.
- **(b) Mais quem chama a porta e quem guarda segredo fiscal. (Recomendada)** Acrescenta `**/*iscalDocumentLifecycle*`,
  `**/*fceContingencia*`, `**/*iscalNumberVoid*` (cancelam, reenviam, transmitem contingência e inutilizam na SEFAZ) e
  `**/*fceCsc*` (custódia do CSC, mesma classe do certificado que já está na lista). Os três serviços são a leitura do revisor;
  o CSC é acréscimo deste BRIEF. Montagem, leitura e verificação do XML ficam fora, em `LOTE_CONFERIDO`, com o motivo
  "não chama a porta nem assina".
- **(c) Toda a cadeia do documento fiscal.** (b) mais `server/src/lib/**/nf*`, `**/nfeMontagem*`, `**/janelaEventos*`,
  `server/src/controllers/**/fiscalDocument*` e `server/src/routes/nfe.ts`. Quase todo PR de DF-e volta ao lote.

### F-MR-3 — "Auth", "pagamento" e "migração": sentido estreito ou largo (M1, `L-20261128-052006-9d20`)

> **Respondido em 02/12/2026** (dono, chat, por questionário): "F-MR-3 opção (b)": sentido largo nas três palavras.

Uma resposta por palavra. Lembrete: estes arquivos são verdes sozinhos; a pergunta só pesa em PR já vermelho. A
coluna "estreito" já traz os acréscimos do agente que o F-MR-8 pergunta (`jwt`, `authController`, `authUtil`,
`AuthContext`, `jobs/**/migrat*`).

| Palavra | (a) Estreito, como no #1223 | (b) Largo (Recomendada nas três) |
|---|---|---|
| auth | `middleware/auth.ts`, `routes/auth.ts`, `lib/jwt*`, `authController*`, `authUtil*`, `AuthContext*`, `withAuth*` | mais `my-app/lib/services/auth.service*`, `my-app/pages/users/login*`, `my-app/pages/users/signup*` |
| pagamento | cobrança, conta de pagamento, provedor, relatório de liberação, webhook | mais `**/*egisterPayment*` (registro de pagamento da venda) |
| migração | `server/prisma/**`, `server/src/jobs/**/migrat*` | mais `scripts/migrat*` (`migrate-deploy.mjs`) |

Motivo da recomendação: o erro para o lado largo custa um PR a mais no lote; o erro para o lado estreito é mudança de
login ou de migração no deploy entrando sem o dono.

### F-MR-4 — Mecanismo: como a lista dura acompanha o código

> **Respondido em 02/12/2026** (dono, chat, por questionário): "F-MR-4 opção (a)". A pergunta dizia que marcar esta opção também faz da guarda de varredura uma exceção
> à regra ⛔ da bancada, do mesmo tipo da de 13/10 (`check:arch`). A exceção entra na lista do raiz quando a guarda
> entrar na `main` (MR-10).

O corpo do #1223 já dizia o risco: "Um caminho sensível novo, com nome fora do padrão, sai `lote: não` até alguém
acrescentar o glob." A2 e M1 são duas ocorrências dele em 17 dias.

- **(a) Lista por nome mais guarda de varredura (§4.3). (Recomendada)** Arquivo novo que importa a porta de DF-e ou tem
  nome sensível reprova o CI do próprio PR que o cria, até alguém o pôr em `LOTE_DURO` ou em `LOTE_CONFERIDO`; e esse
  PR vai ao lote, porque mexe na régua. Mantém o padrão que o dono respondeu ("entra sozinho, salvo a lista").
  **Ponto para o dono:** é um caso de teste novo num arquivo de teste e num job de CI que já existem, e lê o código
  como o `check:arch` lê imports. Pela regra ⛔ da bancada, o BRIEF pede que o dono diga se isso é exceção do mesmo tipo
  da de 13/10 (`check:arch`) ou se é gate novo e não entra.
- **(b) Inverter o padrão:** dentro do vermelho de código, tudo é lote, salvo uma lista de caminhos liberados. Falha
  sempre para o lado do dono. Muda o sentido da resposta de 10/11 e exige que o dono aprove a lista de liberados.
- **(c) Só a lista por nome.** É o remendo: fecha os 8 arquivos conhecidos e deixa a classe aberta. Se for a escolha, o
  implementador registra a classe na caixa.

### F-MR-5 — Quando o PASS da noite continua valendo depois de um push

> **Respondido em 02/12/2026** (dono, chat, por questionário): "F-MR-5 opção (a)": só a 8c da MATRIZ.

- **Evidência.** 10/11: o PASS vale se os commits posteriores forem "só rebase ou merge da `main` sem conflito em
  código". `main`, MATRIZ §8c: "Push que só faz merge da `main`, sem mudar arquivo do PR, não é SHA novo para a
  revisão". Rebase reescreve todos os SHAs; provar que nada mudou pede `git range-diff`.
- **(a) Só a 8c. (Recomendada)** Merge da `main` sem tocar arquivo do PR mantém o PASS; qualquer outro push, inclusive
  rebase, pede rodada. Já é a regra da `main` e se confere com `git diff` nos arquivos do PR. Custo: uma noite a mais
  quando alguém rebaseia, e as rodadas 2 e 3 só olham o diff novo.
- **(b) 8c mais rebase com `git range-diff` vazio.** Poupa a noite. A maestro passa a julgar um `range-diff` antes de
  mergear vermelho sem o dono.

### F-MR-6 — "Teste e fix num PR só" (10/11) × "cada lacuna é um commit" (25/11)

> **Respondido em 02/12/2026** (dono, chat, por questionário): "F-MR-6 opção (a)": dois commits por lacuna, `test:` e depois `fix:`. Escrito no MR-5.

- **(a) Dois commits por lacuna dentro do PR, `test:` e depois `fix:`, os dois com o id. (Recomendada)** O commit
  `test:` sozinho fica vermelho pelo motivo certo, e qualquer um reexecuta. É o que o `implementador` já faz em modo
  correção (`sessao-instrumentacao` e depois `sessao-correcao`).
- **(b) Um commit por lacuna, com teste e fix juntos.** Segue a letra de 25/11. A prova do vermelho vira saída colada
  no corpo do PR, que ninguém reexecuta.

### F-MR-7 — Teste do Sonnet 5.5 na faixa 1

> **Sem objeto desde 29/11/2026 (nota de 02/12).** O dono fixou os papéis em 29/11: `implementador` em Sonnet,
> `planejador` em Fable, `revisor-independente` em Opus, busca e leitura em Haiku. A opção (a) abaixo mandava voltar à
> regra "Sonnet vira Opus low", que a decisão de 29/11 desfez; a (b) pedia outra população para um teste que não decide
> mais nada. O MR-7 foi escrito com os papéis de 29/11. Ler 29/11 como resposta a este fork é **inferido**. O texto
> abaixo fica como registro.

- **Evidência.** A opção de 10/11 punha o teste nos itens da faixa 1 ainda sem PR. Hoje há 1 `[ABERTO]` (verificado).
  Não sei se algum item rodou em Sonnet nem com que resultado (insumo ausente, §8).
- **(a) Encerrar o teste sem resultado. (Recomendada)** A cédula registra que a amostra acabou; a regra "Sonnet vira
  Opus low" (23/09) volta a valer sem exceção.
- **(b) Mover o teste para outra população** (por exemplo, lacunas G4 do dreno). É decisão nova, com limiar a combinar.

### F-MR-8 — Acréscimos do agente à lista dura, que a opção de 10/11 não cita

> **Respondido em 02/12/2026** (dono, chat, por questionário): "F-MR-8 opção (a)": ficam os cinco grupos. Na pergunta, o grupo 5 (`ChargeReceivable*` /
> `ReceivableCharge*` e `server/src/jobs/**/migrat*`) foi resumido como "e o resto".
>
> **Acréscimo respondido em 02/12/2026** (dono, chat): `scripts/lacunas*`, vermelho desde o #1483, entra na lista dura
> como a própria régua: "Sim, entra" (`L-20261202-210847-6eb4`).

- **Evidência.** A cédula do #1223 (`:57-65`) lista o que o agente pôs por conta própria, com a frase "O dono pode
  tirar qualquer um". O dono nunca respondeu: o PR não entrou. São todos para o lado do lote.
  1. A própria régua: `.github/**`, `scripts/classe-risco*`, `scripts/paralelo.mjs`.
  2. Da condição 2 da faixa 1: `withAuth`, `DynamicTableService.ts`, `my-app/types/contracts/**`.
  3. Auth largo: `server/src/lib/jwt*`, `authController`, `authUtils`, `authUtilityController`, `AuthContext`.
  4. DF-e largo: `server/src/lib/nfse*`, telas `components/dfe/**`, cliente do assinador no FE.
  5. `ChargeReceivable*` / `ReceivableCharge*` e `server/src/jobs/**/migrat*`.
- **(a) Ficam os cinco grupos. (Recomendada)** Sem o grupo 1, um PR muda a régua e entra com o PASS do revisor.
- **(b) O dono tira grupos pelo número.** O grupo tirado sai de `LOTE_DURO` e, com F-MR-4 = a, entra em
  `LOTE_CONFERIDO` com o motivo "dono, <data>".

## 6. Fases, branch e o que a revisão da noite prova

**Integração:** `integration/metodo-regua-de-merge`. São 2 PRs de fase com arquivos em comum (`CLAUDE.md`,
`maestro.md`, a cédula). A `main` recebe um PR de fecho, que vai ao lote (toca `CLAUDE.md`, `.claude/**`, cédula e a
própria régua). Não há PR-0 de contrato: o contrato de §4.1 e o prompt que o lê entram juntos, na fase 2.

**Ordem:** fase 1 → fase 2. Todos os forks têm resposta (02/12). A fase 1 foi direto à `main`, sem a integração
(PR das regras de 02/12). A fase 2 começa num PR próprio depois que a fase 1 entrar na `main`, porque as duas mexem em
`CLAUDE.md`, `maestro.md` e na cédula.

### Fase 1 — PR `metodo: pausa, cbm, PROVA, OPS-006, geradoras, papéis` (MR-1..7)

Classe: vermelho de código (apaga script, mexe no `ci.yml`) → revisão da noite. Uma fatia só (7 commits de prosa mais
uma remoção; a área é uma).

O revisor deve conseguir provar:
- `node --test scripts/*.test.mjs` → exit 0, sem o teste do `prova-runner`.
- `git grep -l "prova-runner"` → só os arquivos de registro listados no MR-4, mais `CONTRATO-DE-RETORNO.md` e
  `TESTES.md` (que passam a citar a aposentadoria); nenhuma linha em `.github` nem em `scripts`.
- `git grep -nE "Pergunte ao codebase-memory|cbm-primeiro para localizar|Consulte o codebase-memory" -- CLAUDE.md
  docs/operating-manual/CLAUDE-RAIZ-DETALHE.md .claude/skills/sessao-feature` → nenhuma linha.
- `git grep -nE "[Nn]ível leve|nível completo" -- CLAUDE.md .claude/skills` → nenhuma linha (com F-MR-6 respondido).
- `git grep -n "Nunca escolha" -- .claude/skills/sessao-feature .claude/skills/sessao-correcao .claude/skills/sessao-instrumentacao`
  → nenhuma linha; `git grep -c "placeholder" --` nas três → pelo menos 1 em cada.
- `git grep -n "executor.md" -- .claude/agents` → nenhuma linha; `git grep -n "CONTRATO-DE-RETORNO" -- .claude/agents
  docs/README.md` → nenhuma linha.
- `node .claude/skills/skill-audit/skill-audit.mjs run` → 0 findings. `node scripts/plano-vault.mjs check` → íntegro.
- `git diff --stat <base>..<head> -- scripts/classe-risco.mjs scripts/classe-risco.test.mjs` → vazio.
- No `maestro.md`, `git diff` só toca a frase do brief de sessão (passo 3) e a linha "Isolada" (passo 3b).

Invariantes que não podem quebrar: a régua de merge (script e passo 2 do `maestro.md`) não muda nesta fase; as regras
1 e 3 da `sessao-correcao` e a prova do teste vermelho continuam; nenhuma skill geradora é editada; a cédula traz as
respostas literais de 10/11 sem alteração.

### Fase 2 — PR `regua: lista dura, lote e tabela de merge` (MR-8..13)

Classe: vermelho de código, lista dura (a própria régua). Duas fatias: script e testes (MR-8..11); prompt e prosa
(MR-12, MR-13). Passada integrada: o que o script imprime é o que a tabela do `maestro.md` lê.

O revisor deve conseguir provar (as reproduções são as do bloco de 28/11):
- **A1:** `grep -n "Nunca mergeie vermelho" .claude/prompts/maestro.md` → nenhuma linha; a regra de merge do passo 2
  aparece uma vez, na tabela; `grep -n "lote: não" .claude/prompts/maestro.md` → só linhas da tabela.
- **A2** (com F-MR-2 = b ou c): `node scripts/classe-risco.mjs arquivos
  server/src/features/accounting/services/NfceContingenciaService.ts
  server/src/features/accounting/services/FiscalDocumentLifecycleService.ts
  server/src/features/accounting/services/FiscalNumberVoidService.ts` → `lote: sim`.
- **M1** (com F-MR-3 = b): cada um dos 5 arquivos, junto de
  `server/src/features/accounting/services/AgingReportService.ts` → `lote: sim`.
- **M2:** `classificar({arquivos:['server/package.json'], titulo:'Bump express and @types/express in /server',
  pacotes:[{arquivo:'server/package.json', antes:'{"dependencies":{"express":"^4.18.2"}}',
  depois:'{"dependencies":{"express":"^5.3.0"}}'}]}).lote === true`; o mesmo para uma `duvida` (`"*"`) e para
  `pacotes: null`.
- **Guarda (F-MR-4 = a):** tirar de `LOTE_DURO` a entrada de um dos três serviços do A2 e, em outra passada, a de
  `login*` → o teste de varredura fica vermelho nas duas; restaurar → verde.
- **Sabotagens do revisor de 28/11**, repetidas: `const lote = motivosLote.length > 0` → vermelho no caso "a lista dura
  não muda a classe de um PR verde"; sem a linha `['.claude/**', …]` → vermelho.
- `node --test scripts/classe-risco.test.mjs` → exit 0; `skill-audit run` → 0 findings.

Invariantes: para toda entrada, `classe`, `revisor` e `motivos` são iguais aos da `main` (comparar o módulo da `main`
com o novo sobre `git ls-files`, um arquivo por vez, e sobre os PRs abertos); o prefixo `vermelho · revisor: …` da
linha impressa não muda; a `description` do `revisor-independente.md` continua YAML válido; a lista `VERMELHO` não
muda; `revisor-noturno.md` não é tocado.

## 7. Pendente de validação externa

Nenhum item depende de lei, PVA, contador ou dado externo.

## 8. Insumos ausentes

- **Resultado do teste do Sonnet 5.5** (quantos itens da faixa 1 rodaram em Sonnet, PASS na 1ª rodada): estaria nos
  resumos da maestro de 11/11 em diante, fora dos insumos desta sessão. Pesa só no F-MR-7.
- **Ruleset da `main`:** `gh api repos/…/rulesets` voltou vazio nesta sessão. Leio como "review de Code Owners não está
  ligado" (inferido; pode ser falta de permissão do token). O ponto "CODEOWNERS × esta regra" da cédula de 10/11
  continua como está lá: só vira pergunta se o dono for ligar o ruleset.
- **Comportamento real da maestro e da noite com o prompt novo:** só o texto foi lido. A primeira execução agendada
  depois do merge é a prova; o resumo do dia deve dizer qual linha da tabela cada PR usou.

## 9. Achados fora de escopo

Nenhum. M1 e M2 já estavam na caixa (`L-20261128-052006-9d20`, `L-20261128-052013-0c3f`) e são tratadas aqui.

## 10. Write-set

| PR | Edita | Cria | Apaga |
|---|---|---|---|
| Fase 1 | `CLAUDE.md` · `.claude/skills/_OPERATING-GATES.md` · `.claude/skills/sessao-{feature,correcao,instrumentacao}/SKILL.md` · `.claude/agents/{implementador,classificador}.md` · `.claude/prompts/maestro.md` (passos 3 e 3b) · `.github/workflows/ci.yml` (comentário) · `docs/README.md` · `docs/operating-manual/{CLAUDE-RAIZ-DETALHE,CONTRATO-DE-RETORNO,MODEL-TUNING,TESTES}.md` · `docs/plano/decisoes/D-2026-09-23-SONNET-PARA-OPUS-LOW.md` | `docs/plano/decisoes/D-2026-11-10-METODO-FABLE-5-2.md` | `scripts/prova-runner.mjs` · `scripts/prova-runner.test.mjs` |
| Fase 2 | `scripts/classe-risco.mjs` · `scripts/classe-risco.test.mjs` · `.claude/prompts/maestro.md` (passo 2, cabeçalho, resumo, NUNCA) · `CLAUDE.md` · `.claude/agents/revisor-independente.md` · `docs/plano/decisoes/{D-2026-10-28-FLUXO-AUTONOMO,D-2026-11-10-FAIXA1-MERGE-LIVRE,D-2026-11-10-METODO-FABLE-5-2}.md` | — | — |

**Choke points (PAR-001):** `CLAUDE.md` e `.claude/prompts/maestro.md` nas duas fases; `scripts/classe-risco.mjs` na
fase 2 (a régua lê a si mesma: enquanto o PR da fase 2 estiver aberto, a classe dele é a da `main`). Nenhum registro de
`factory.ts`, `docs.paths.ts` ou `schema.prisma`.
