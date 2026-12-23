# BE-INCR-EMISSAO-NATIVA-A1 — emissão nativa com o A1 guardado no servidor: replanejamento do X10a/X10i, NFC-e primeiro

> `sessao-planejamento`, 2026-11-28. Base: `origin/main` `cdf5d36ec`. Nós [`X10a`](../plano/nos/X10a.md) e
> [`X10i`](../plano/nos/X10i.md). **Sem código, sem merge.** Forks no §8: ratificados em 28/11
> ([`D-2026-11-28-EMISSAO-NATIVA-FORKS`](../plano/decisoes/D-2026-11-28-EMISSAO-NATIVA-FORKS.md)), **só o F-NE-10 segue aberto**.
>
> **Autorização, literal** (dono, questionário, 28/11/2026): fila *"Em paralelo (Recommended)"* (planejar já, sem tirar
> vaga de DP e escala); certificado *"A1, ou exigimos (Recommended)"* (transporte pelo servidor primeiro, assinador no
> caixa só quando aparecer cliente com A3); 1ª nota *"NFC-e (Recommended)"*, com NFS-e e NF-e no destino.
> A resposta de 28/11 não era `executa`.
>
> **EXECUTA da Fase 1** (dono, cartão, 23/12/2026). Pergunta: *"Confirma o executa da Fase 1? Ela é testada contra uma
> Sefaz simulada, sem emitir nota real."* Resposta: *"Executa a Fase 1 (Recomendado)"*, com a descrição *"Libera só a
> Fase 1. Emitir nota real continua dependendo de outra autorização sua."* Fica fora: SEFAZ real (homologação inclusive),
> certificado real, da Fase 2 em diante, e os downloads do D4 (§0), que pedem ok próprio.
>
> **Correções de 23/12/2026 contra a `main` (PR-0):** (1) onde se lê `dfe/**`, os caminhos hoje são
> `adapters/dfe/**` e `ports/**`; (2) o EN-3 também pede migração aditiva: `FiscalDocumentAttempt` não tinha coluna para
> a impressão digital do certificado; (3) o EN-21 já está na `main`.
>
> **Em duas linhas:** a NFC-e nativa pelo servidor precisa de um PR-0 e 3 PRs de fase contra a SEFAZ falsa (leitor do A1, assinatura e
> mTLS por unidade, ciclo ponta a ponta, XSD, NT 2026.005), e a maior parte do adaptador `sefaz` já está na `main`.
> **Risco principal:** a homologação vai rodar antes do parecer sobre a guarda (F-NE-2 b), com a chave real do cliente no
> servidor durante o teste; e não existe tela de emissão de NFC-e planejada: sem ela o cliente não usa.

> **Correção de 16/12/2026:** onde este BRIEF diz **04/01/2027**, leia **01/03/2027** (NF-e/NFC-e do Simples): Ato Conjunto
> RFB/CGIBS 4/2026, art. 1º § 1º II, na redação do Ato 7/2026. A NT 2025.002 tirou a data 04/01/2027 na v1.53; na v1.61
> (09/12/2026) a rejeição 1115 não tem data de produção.

## 0. O que só o dono pode começar agora (itens demorados)

| # | O que iniciar | Trava | Origem |
|---|---|---|---|
| D1 | **Parecer de advogado sobre a guarda do A1 de terceiro** (L-ADN-5). O mesmo parecer serve ao [[INTEGRA-CONTADOR]] (RB-IC-0) | Fase 3 (a Fase 2 pode rodar antes, F-NE-2 b) | [[D-2026-11-22-GUARDA-A1-TODOS-OS-USOS]] item 3; lacuna `L-20261122-030534-203d` |
| D2 | Confirmar com o 1º cliente: certificado **A1 em arquivo** (.pfx), do CNPJ de 14 dígitos da unidade, com a validade; e colher a **autorização escrita** do responsável pelo certificado antes de ele ser enviado | Fase 2 | resposta de 28/11; `FiscalCertificateService.upload` exige o CNPJ exato |
| D3 | Cliente: IE habilitada para NFC-e na **homologação** da SEFAZ-SP e CSC de homologação | Fase 2 | `RUNBOOK-D5-PRODUCAO-RESTRITA-NFE-NFCE.md` P6 |
| D4 | **Ok para baixar** dois arquivos oficiais: o pacote de esquemas XSD da NF-e (Portal Nacional da NF-e) e a cadeia de certificados ICP-Brasil (ITI). Nome e tamanho são informados no pedido | PR-2 e PR-3 | §10 |
| D5 | Contador: por produto, NCM, CFOP, CSOSN, CST e `cClassTrib` do IBS/CBS e o código de atividade do Simples; e as duas perguntas do §9 (período e base de `pIBSSN`/`pCBSSN`) | PR-4 | NT 2026.005 |
| D6 | **Autorizar o planejamento da tela de emissão de NFC-e e do DANFE** (`FE-INCR-NFCE`, sem BRIEF nem autorização) | uso pelo cliente | `FE-INCR-NFCE-ASSINADOR-brief.md` linhas 24 e 55 |
| D7 | [[M2]] (implantação) com o chaveiro `DFE_CERT_KEYS` / `DFE_CERT_KEY_ACTIVE` | Fase 3 | `FiscalCertificate.model.ts` |

Nenhum prazo externo corre sobre o sistema hoje: nada transmite e o go-live é em 2027. A data que passa a valer no dia
em que se emitir é **04/01/2027** (IBS/CBS obrigatório na NF-e/NFC-e do Simples).

**O que anda sem o A1** (pedido do dono, 01/12): [`COMPARACAO-EMISSORES-2026-12-01`](COMPARACAO-EMISSORES-2026-12-01.md)
compara com os emissores reais e lista o que o §4 não cobre (configuração do emitente na tela, número inicial,
pagamento dividido, lista e XML em lote, status da SEFAZ). Nada disso virou item deste BRIEF.

## 1. Formulário (contexto fixo)

- **Item a planejar:** o replanejamento pedido por `L-20261122-030533-63e8`, com `L-20261128-220006-4aa2`
  (NT 2026.005) e `L-20261128-215420-429f` (XSD) dentro do escopo.
- **Autorização:** a citação acima. **Confere com o item**, com uma ressalva: o destino da `63e8` cita também o
  F-REINF-2, que **não** está na tarefa. Ele fica na lacuna `L-20261122-030543-4633`; a `63e8` não fecha inteira aqui.
- **Sessões e PRs concorrentes (conferido em 28/11):** nenhuma sessão ativa e nenhum PR aberto sobre a `63e8` ou o
  F-R3-0. O #1453 (mergeado) é quem enunciou o F-R3-0.
- **Insumos lidos:** [[D-2026-11-22-GUARDA-A1-TODOS-OS-USOS]], [[D-2026-10-29-EMISSAO-SIMPLES-E-FINANCEIRO]],
  [[D-2026-10-30-D5-SEM-CONTRATACAO-BYOK]] e [`D5-DECISAO-2026-10-30.md`](../plano/gates/D5-DECISAO-2026-10-30.md);
  [`BE-INCR-NFCE-EMENDA-4-AL-PR-3-REPLANEJAMENTO`](BE-INCR-NFCE-EMENDA-4-AL-PR-3-REPLANEJAMENTO-brief.md);
  [`BE-INCR-DFE-ADN-EMISSOR`](BE-INCR-DFE-ADN-EMISSOR-brief.md) (§3, §4) e sua emenda do assinador local (§0);
  [`BE-INCR-INTEGRA-CONTADOR`](BE-INCR-INTEGRA-CONTADOR-brief.md) (itens 9–11, §4, §5);
  [`BE-INCR-NFCE`](BE-INCR-NFCE-brief.md) (`[RTC-SIMPLES]`, itens 17–20);
  [`MAPA-COBERTURA-EMISSAO-2026-10-02`](MAPA-COBERTURA-EMISSAO-2026-10-02.md) (histórico: é anterior ao adaptador
  `sefaz`); [`ADR-PAIS-NA-BORDA`](../adr/ADR-PAIS-NA-BORDA.md);
  [`TRANSCRICAO-NT2025002-v152-UB`](fontes-oficiais/TRANSCRICAO-NT2025002-v152-UB-2026-10-26.md) (UB12-10);
  dossiê [`nt-2026-005-simples-nfe`](../../pesquisas-legais/nt-2026-005-simples-nfe/relatorio.md) (entra neste PR).
- **Nós vizinhos:** consome [[X10b]] (porta, documento, numeração), o `FiscalCertificate` do X10i PR-1 e a apuração do
  Simples ([[X14]], PRs #1439 e #1456 abertos). É consumido pelo [[X11]] (eventos), pelo [[INTEGRA-CONTADOR]] (mesmo
  leitor do A1), pelo `FE-INCR-NFCE` (tela) e pelo [[D5]]/[[M2]] (gates).

## 2. O que a `main` tem hoje (lido em `cdf5d36ec`)

| Peça | Estado | Onde |
|---|---|---|
| Adaptador SEFAZ da NF-e/NFC-e: autorizar, consultar, cancelar, 110112, inutilizar, contingência, QR v3/v2 | existe, provado contra SEFAZ falsa | `dfe/sefaz/SefazNfeEmissor.ts` |
| Porta `sefaz` em produção | **sempre desabilitada**: nada fora de teste chama `ligarTransporteAssinadorLocal` | `dfe/local/assinadorLocalRuntime.ts:11`; `selectDfeEmissor.ts:69-72` |
| Seleção do assinador | só `local` ou `psc` | `dfe/selectDfeAssinador.ts:8` |
| Credencial da porta | só a do PSC (`CredencialPscResolvida`); o resolvedor só conhece o PSC | `AssinadorRemotoPort.ts`; `DfeAssinaturaResolver.ts` |
| Transporte | um por processo; `SefazTransporte.call` não recebe unidade | `SefazTransporte.ts`; `selectDfeEmissor.ts:69` |
| mTLS do servidor | `TransporteTls` pede `pfx` + senha | `SefazSoapClient.ts:28-34` |
| CA do TLS | o comentário diz que `ca` é "acrescentada" às do Node; a opção `ca` do Node **substitui** a lista (inferido da documentação do Node, não executado) | `SefazSoapClient.ts:30,89` |
| Guarda do A1 | upload, cifra e exclusão; guarda chave PKCS#8 e **só o certificado final** (a cadeia do .pfx é descartada) | `FiscalCertificateService.ts` (`openPfx`) |
| Leitor do A1 guardado | **não existe**: nenhum `open()` sobre `keyCiphertext` de `FiscalCertificate` | busca em `server/src` |
| XSD da NF-e/NFC-e | nenhum arquivo, nenhuma validação (só a Reinf tem) | `lib/reinf/xsd/`; `test/helpers/reinfXsd.ts` |
| NT 2026.005 | nenhum campo; CRT 1 a partir de 04/01/2027 é recusado | `nfeMontagem.ts:58-60`; `FiscalDocumentEmissionService.ts:1084` |
| CRT 3 | recusado (`CRT3_ICMS_SEM_SPEC`) | `FiscalDocumentEmissionService.ts:1079` |
| NFS-e nativa | só a DPS em JSON; o portal é o contorno | `ADN-EMISSOR` §2 |
| Tela de emissão de NFC-e | não existe | `FE-INCR-NFCE-ASSINADOR-brief.md:55` |

## 3. Respostas às três perguntas da `63e8` (ratificadas em 28/11, F-NE-1 e F-NE-9)

1. **Saída (a) do §4.1 do `D5-DECISAO-2026-10-30` (o cliente entrega o arquivo para o transporte).** Aberta pela decisão
   de 22/11, e na forma forte: o **mesmo A1** assina o XML e abre o mTLS. Para o cliente com A1, as saídas (b) PKCS#11
   do PSC e (c) e-CNPJ do Luminaris deixam de ser necessárias, e o PSC também: nada é contratado pelo Luminaris. O risco
   "o PSC pode recusar SHA-1" (§1 daquela nota) não alcança o A1 guardado.
2. **`BE-INCR-DFE-ADN-EMISSOR` (guarda).** O PR-1 dele (`FiscalCertificate`) **já está na `main`** (#650, mergeado em
   17/10; a nota do X10i ainda dizia "parado"). Recomendação: desarquivar o resto como base da Fase 4 (F-NE-9). A
   emenda de 31/10 derrubou ou reescreveu vários itens para o assinador local: eles são **reconferidos um a um** no
   BRIEF da Fase 4 (o item 12, sequência por ambiente, já está na `main` e não volta).
3. **BRIEFs do assinador local** (EMENDA-4, emenda do ADN, NFC-e off-line no caixa, FE do assinador). Recomendação:
   **continuam como alternativa para o cliente com A3**, parados até esse cliente existir (F-NE-1). O que já está na
   `main` fica, desligado.

## 4. Roadmap em fases

| Fase | Entrega | Quem | Entra quando | Prova |
|---|---|---|---|---|
| **0** | Itens D1–D7 do §0 | dono | já | cada um no seu gate |
| **1** | NFC-e completa contra **SEFAZ falsa** (PR-0..PR-4, §5) | sessão, com `executa` | forks da fase decididos | CI |
| **1-FE** | Tela de emissão de NFC-e e DANFE (`FE-INCR-NFCE`) | BRIEF próprio | D6 | CI + conferência de tela |
| **2** | Homologação SEFAZ-SP (`tpAmb=2`) | **gate humano** | Fase 1 + D2..D4 (o parecer não trava, F-NE-2 b) | runbook §7 |
| **3** | Produção | **gate humano** | Fase 2 + parecer + [[M2]] + Fase 1-FE | 1ª nota real, runbook |
| **4** | NFS-e nativa (Emissor Nacional) com o mesmo A1 | BRIEF próprio sobre o `ADN-EMISSOR` | F-NE-9; depois da Fase 1 | servidor mTLS falso → produção restrita |
| **5** | NF-e 55 | BRIEF próprio | depois da NFC-e em homologação | o adaptador já cobre o modelo 55; faltam o código IBGE do município do destinatário (`FiscalDocumentEmissionService.ts:1002`) e o DANFE |
| **6** | CRT 3 ([[ICMS-EFD]]), Paulistana ([[NFSE-PAULISTANA]]), CC-e | nós já existentes | por cliente | não replanejados aqui |

**Ordem dentro da Fase 1 e o #1453.** PR-0 → PR-1 → PR-2; PR-3 depois do PR-1; PR-4 depende de fora (§9). A **Fase C**
do replanejamento do #1453 (timeout da NFC-e) toca `SefazSoapClient.ts` e `dfeEnvio.ts`, os mesmos arquivos do PR-1:
se o F-R3-5 for respondido antes, ela entra primeiro; senão o PR-1 segue e ela se reaplica depois. Duas sessões
**não** rodam nesses arquivos ao mesmo tempo.

## 5. Checklist da Fase 1 (cada item testável sozinho; um commit por item)

`[direto]` · `[fork:F-NE-n]` e `[cond:60bc]` (**ratificados em 28/11**: vale o ramo da cédula) · `[insumo]` (espera arquivo
ou resposta). Os cabeçalhos PR-0..PR-4 abaixo são **grupos de itens**; o corte em PRs é o do §5.0 (PR-0, PR-A, PR-B e
PR-C; os quatro estão dentro da Fase 1 do §4).

### 5.0 Branch longa e o que a revisão da noite prova

[`D-2026-11-25-BRANCH-LONGA-E-TURNOS`](../plano/decisoes/D-2026-11-25-BRANCH-LONGA-E-TURNOS.md): PR-0 de contrato próprio,
depois o menor número de PRs de fase, um commit por item. **PR-0 vai direto na `main`**; o resto vive em
**`integration/emissao-nativa-a1`** (branch nova: a `integration/x10a` guarda o assinador estacionado).

| PR | Itens | Comportamento a provar | Comando (em `server/`) | Invariantes |
|---|---|---|---|---|
| PR-0 (`main`) | EN-0..3 | o A1 guardado abre só em memória | `npx jest src/features/accounting/services --selectProjects unit -t FiscalCertificate` | sem chaveiro nada é lido; chave nunca em log, DTO ou resposta; uma única leitura no código |
| PR-A | EN-4..13 (PR-1 e PR-2) | a NFC-e autoriza, consulta, cancela, inutiliza e entra em contingência com o A1 | `npx jest src/features/accounting/dfe src/features/accounting/paises/br --selectProjects unit` e `npx jest src/controllers/__tests__/nfceNativa --selectProjects integration --runInBand` | uma autorização por nota; cada chamada usa o certificado da unidade do documento; chave fora do contexto; sem a referência do parecer, `producao` desabilitada; recusa no pré-voo não consome número |
| PR-B | EN-14..16 | todo XML do adaptador passa no XSD | `npx jest src/features/accounting/paises/br --selectProjects unit` | nenhum XML montado fica sem caso; inválido não chega à SEFAZ |
| PR-C | EN-17..23 | grupos da NT 2026.005 a partir de 04/01/2027 | `npx jest src/features/accounting/models src/features/accounting/dtos --selectProjects unit` | antes de 04/01 o XML é o de hoje; nada é escrito em `simplesCalc` |

Os nomes dos arquivos de teste novos são propostos; o PR que os cria fixa o comando. A Fase C do #1453 mora na
`integration/x10a` e toca `SefazSoapClient.ts`: quem chegar depois à `main` reaplica. O #1412 (aberto em 01/12) também toca
`SefazNfeEmissor.ts` e `fakeSefaz.ts`: o PR-A parte da `main` com ele, se já tiver entrado.

### PR-0 — contrato e leitor único do A1 (direto na `main`)

- **EN-0 [direto]** Emenda §15 do `ADR-INCR-DFE-EMISSAO-PARCEIRO`: registra a decisão de 22/11, o transporte pelo
  servidor com o A1, e o assinador local como alternativa. *Teste:* `node scripts/plano-vault.mjs check`.
- **EN-1 [direto]** Um leitor só: `FiscalCertificateService.abrirParaUso(scope)` decifra em memória e devolve chave,
  certificado, cadeia e projeções. Sem rota e sem serialização; quem autoriza é a policy do caso de uso que chama
  (o job de consulta não tem usuário). Sem chaveiro ⇒ 503 antes de ler; sem linha ou vencido ⇒ erro nomeado. O
  [[INTEGRA-CONTADOR]] (item 11) consome este método e **não** cria outro; quem receber `executa` primeiro escreve o
  PR-0. *Teste:* ida e volta com .pfx gerado no teste; ciphertext de outra linha não decifra; log capturado sem chave.
- **EN-2 [fork:F-NE-6]** O upload passa a guardar a cadeia intermediária do .pfx (certificados públicos). Migração
  aditiva. *Teste:* .pfx com AC intermediária ⇒ o leitor a devolve; linha antiga ⇒ cadeia vazia, sem erro.
- **EN-3 [fork:F-NE-7]** Cada uso fica registrado: a tentativa do documento grava a impressão digital do certificado, e
  sai um evento estruturado sem segredo nem dado pessoal (`unitId`, impressão digital, finalidade). *Teste:* emissão ⇒
  tentativa com a impressão digital; catálogo `LOG_EVENTS`.

### PR-1 — assinatura e transporte com o A1

- **EN-4 [direto]** A chave privada **não** entra no `DfeCallContext`: a porta de assinatura recebe só a parte pública
  da credencial, e o assinador guarda a chave no próprio fechamento. O adaptador PSC não muda de comportamento.
  *Teste:* testes atuais do PSC verdes sem editar asserção; o contexto serializado não contém a chave.
- **EN-5 [direto]** `A1Assinador` (país na borda: `features/accounting/paises/br/`) implementa a porta com
  RSA PKCS#1 v1.5 sobre o hash SHA-1 (MOC 7.0 §4.2.3; `dfeXmlSign.ts`) e chega ao `DfeAssinaturaResolver` **pelo
  `lib/factory.ts`**: o resolvedor é centro e não está no `LEGADO_BR`, então não importa `paises/`. *Teste:* `verifyNfeSignature` aceita `infNFe`,
  `infEvento` e `infInut`; a assinatura do QR v3 off-line confere com a chave pública; hash adulterado falha.
- **EN-6 [cond:`60bc`]** `selectDfeAssinador` aceita `a1` (`DFE_ASSINADOR=a1`), e o `sefaz` com `a1` não exige o transporte do
  processo. Uma instância por cliente ([[M2]]), então a escolha por env basta. *Teste:* matriz env × tipo.
- **EN-7 [cond:`60bc`]** Transporte **por documento**: `ctx.assinatura.transporte`, a mesma costura que o #1146 já desenhou,
  montado com o certificado da unidade **do documento**, e usado por autorizar, consultar, ler protocolo, cancelar,
  inutilizar e contingência. *Teste:* duas unidades, dois certificados, SEFAZ falsa que exige certificado de cliente:
  cada chamada apresenta o da própria unidade, inclusive no job de consulta.
- **EN-8 [direto]** `TransporteTls` aceita chave e certificado em PEM (com a cadeia), sem remontar .pfx; a lista de CAs é
  a do Node **mais** a ICP-Brasil. *Teste:* servidor com CA fora da lista padrão ⇒ 200 com o pacote, falha sem ele.
  O conteúdo do pacote ICP-Brasil é `[insumo]` D4.
- **EN-9 [cond:`60bc`]** Pré-voo: sem certificado, vencido, CNPJ diferente do emitente ou sem o uso "autenticação de cliente"
  (MOC 7.0 §4.2.3, citado em `D5-DECISAO-2026-10-30` §8.1) ⇒ 400 `emissao_bloqueada` com o faltante nomeado, **sem
  consumir número**; vence em até 30 dias ⇒ aviso. *Teste:* um caso por motivo, relógio injetado.
- **EN-10 [fork:F-NE-2]** Falha fechada sem o parecer: com `DFE_ASSINADOR=a1` e sem a referência do parecer no env, a
  porta fica desabilitada com `dfe_a1_guarda_sem_parecer` em `producao`; `homologacao` não exige a referência. Mesmo
  mecanismo do `RB-IC-0` do INTEGRA-CONTADOR (que trava só `producao`). *Teste:* matriz ambiente × variável.

**`60bc` (lacuna `L-20261124-053619-60bc`, com o dono):** o objetivo antigo pedia porta desabilitada na seleção quando
falta o transporte; o #1146 fez o desenho por unidade, com a porta habilitada e pré-voo 400. EN-6, EN-7 e EN-9 assumem o
desenho por unidade (com A1 por unidade, não há como escolher o transporte no boot). **O dono respondeu em 28/11: vale o
desenho por unidade.**

### PR-2 — ciclo da NFC-e ponta a ponta contra a SEFAZ falsa

- **EN-11 [direto]** Pela HTTP, em SQLite real: upload do A1 de teste → perfis → venda finalizada → prévia → emitir ⇒
  `AUTHORIZED` com o `nfeProc` anexado e a assinatura verificada. *Teste:* o próprio.
- **EN-12 [direto]** Mesmo arreio, um caso por desfecho: rejeição; resposta perdida recuperada pela consulta (uma
  autorização); cancelamento 110111; 110112; inutilização; contingência off-line `tpEmis=9` com QR v3 assinado pelo A1,
  e v2 com CSC depois do 407; `reenviar`.
- **EN-13 [direto]** Configuração documentada (`.env.example`, runbook do M2): parceiro, ambiente, assinador, chaveiro e
  referência do parecer. *Teste:* subir com o exemplo habilita a porta; faltando uma variável, o motivo é nomeado.

### PR-3 — XSD oficial (fecha `429f`)

- **EN-14 [insumo D4]** Pacote de esquemas versionado byte a byte, com versão e sha256 no `MANIFEST.md`.
- **EN-15 [direto]** `validarNfeXsd(xml, tipo)` no molde de `test/helpers/reinfXsd.ts` (`xmllint-wasm`), e teste que
  valida **todo** XML que o adaptador monta: lote `enviNFe` (65 e 55), evento 110111 e 110112, inutilização e consulta.
  *Teste:* campo fora de ordem deixa vermelho.
- **EN-16 [fork:F-NE-4]** Validação também antes do envio: XML inválido ⇒ documento rejeitado localmente com
  `nfe_xsd_invalido`, sem chamar a SEFAZ; o `xmllint-wasm` passa a dependência de produção. Medir o tempo antes.

### PR-4 — NT 2026.005, CRT 1 a partir de 04/01/2027 (fecha `4aa2`)

Fonte: NT 2026.005 v1.00 §2 a §4 (dossiê) e RV UB12-10 da NT 2025.002 v1.52, **conferida na transcrição do repo**:
produção para CRT 1, 2 e 4 "a partir 04/01/2027".

- **EN-17 [direto]** No XML: `cAtivSN` por item; `IBSCBS` com CST, `cClassTrib` e `gTribSN` (`gIBSSN` opcional,
  `gCBSSN` obrigatório), sem `gIBSCBS`; `total/IBSCBSTot/gTribSN`. A ordem dos elementos vem do XSD (PR-3).
- **EN-18 [direto]** Chave por data (`dhEmi ≥ 04/01/2027`, CRT 1): sai a recusa `rtc_simples_nao_transcrito`; antes
  disso, o XML de hoje não muda. *Teste:* 03/01 sem grupo; 04/01 com grupo.
- **EN-19 [direto]** Coerência dos totais como regra do DTO, com o código na mensagem: rejeições 1275, 1276, 1277 e 1284.
- **EN-20 [direto]** Produto sem CST ou `cClassTrib` do IBS/CBS no CRT 1 ⇒ faltante nomeado: o `gTribSN` é filho do
  `IBSCBS` (UB12; NT 2026.005 §3), e dentro dele `CST` (UB13) e `cClassTrib` (UB14) têm ocorrência 1-1
  (transcrição da NT 2025.002 v1.52, linhas 53–54).
- **EN-21 [fork:F-NE-3]** Origem do `cAtivSN` (domínio 01, 02, 03, 04, 90). Dado novo de país vai a tabela satélite
  `BrProductFiscalProfile` com rota `…/br` ([`ADR-PAIS-NA-BORDA`](../adr/ADR-PAIS-NA-BORDA.md) R4, F-PBA-2, F-PBA-4).
- **EN-22 [fork:F-NE-8]** Optante do Simples no **regime regular** do IBS/CBS (`tpRegimeIBSCBS=1`) não é coberto: como o
  sistema sabe. CRT 2 e MEI seguem fora, com faltante nomeado.
- **EN-23 [insumo §9]** `pIBSSN`/`vIBSSN`/`pCBSSN`/`vCBSSN` vêm de uma porta **só de leitura** sobre a apuração do
  Simples; sem valor ⇒ faltante nomeado. **Nada se escreve em `simplesCalc`.** Depende do #1439 e do #1456 e das
  respostas do §9; até lá o EN-18 não entra.

**Gates que o diff aciona:** snapshot de shape dos DTOs (chave inserida à mão no Windows); `check:arch`; rota em 2
toques e `openapi` se houver rota; allowlist de auditoria se o F-NE-7 criar evento de auditoria; paridade i18n se a
mensagem for exposta; `tsc` dos dois lados. Revisão: classe vermelha (credencial de terceiro e documento fiscal).

## 6. Contratos esboçados

```ts
// PR-0 — services/FiscalCertificateService.ts
interface CertificadoParaUso {            // só em memória; nunca em DTO, log ou resposta
  chavePrivadaPem: string;                // PKCS#8
  certificadoPem: string;                 // usuário final
  cadeiaPem: string[];                    // [fork:F-NE-6]; [] em linha antiga
  cnpj: string; notAfter: string; fingerprintSha256: string;
}
abrirParaUso(scope: AccountingScope): Promise<CertificadoParaUso>; // 503 sem chaveiro; 404 sem linha; erro nomeado se vencido

// PR-1 — AssinadorRemotoPort.ts
type CredencialPublica = { certificadoPem: string; titularCnpj: string; escopo: TipoDfeAssinado[] };
assinarHash(digestB64: string, algoritmo: AlgoritmoHash, tipo: TipoDfeAssinado, cred: CredencialPublica): Promise<AssinaturaResultado>;
// o PSC guarda o accessToken no fechamento dele; o A1 guarda a chave no dele

// PR-1 — DfeEmissorPort.ts (mesma forma do #1146)
assinatura?: { assinador: AssinadorRemotoPort; credencial: CredencialPublica; transporte?: SefazTransporte };

// PR-1 — SefazSoapClient.ts
type TransporteTls = { ca?: string[] } & ({ pfx: Buffer; passphrase: string } | { key: string; cert: string });

// PR-1 — selectDfeAssinador.ts
type DfeAssinadorKind = 'local' | 'psc' | 'a1';

// PR-4 — porta de leitura (centro declara, país implementa)
interface SimplesEffectiveRatePort {
  rateFor(scope: AccountingScope, issueDate: string): Promise<{ ok: true; pIbs: string; pCbs: string; basis: string } | { ok: false; reason: string }>;
}
// NfePayload (acréscimos; ordem final pelo XSD)
// det[].prod.cAtivSN?: '01'|'02'|'03'|'04'|'90'
// det[].imposto.IBSCBS: { CST, cClassTrib, gTribSN: { gIBSSN?: {pIBSSN, vIBSSN}, gCBSSN: {pCBSSN, vCBSSN} } }
// total.IBSCBSTot.gTribSN: { vIBSSN, vCBSSN }
```

## 7. Gates humanos (runbook, separados do código)

| Gate | Pré-condições | O que prova |
|---|---|---|
| **H-NE-1 parecer** (D1) | — | por escrito: o Luminaris pode guardar cifrado e usar o A1 do cliente. Trava a Fase 3; não trava a Fase 2 (F-NE-2 b) |
| **H-NE-2 homologação SEFAZ-SP** | Fase 1 em `main`; D2..D4; **autorização escrita antes do upload**; ambiente de teste sem cópia de segurança do banco com o certificado. **Último passo: apagar o certificado** (`DELETE`) e colar a evidência | status 107; mTLS com o A1 e se o servidor precisa da cadeia; 1ª NFC-e 100; consulta; cancelamento; contingência; se vem rejeição 972 (responsável técnico). Substitui os passos de PSC do `RUNBOOK-D5` (precisa de emenda do runbook, só docs) |
| **H-NE-3 produção** | H-NE-2; parecer; [[M2]] com chaveiro; tela de emissão; D5 do contador | 1ª nota real, desfecho e assinatura do dono |

## 8. Forks

**Estado em 28/11:** F-NE-1, 3, 4, 5, 6, 7, 8, 9 e a `60bc` **ratificados na recomendação**; **F-NE-2 → (b)** do §8.1
(homologar antes, com três travas), depois da pesquisa de concorrentes; **só o F-NE-10 pendente** (cédula acima). A tabela guarda as opções como foram apresentadas. O **F-NE-1 substitui a pergunta F-R3-0** do #1453 (que estava na fila da maestro): é a mesma,
com a resposta de 28/11 como evidência nova. Os F-R3-1..6 continuam lá.

| Fork | Opções | Recomendação e o que ela deixa aberto |
|---|---|---|
| **F-NE-1** assinador local (= F-R3-0) | (a) estacionar as fases A, B e D do #1453; só a Fase C pode andar; #1146 e #1354 ficam abertos, sem trabalho; os BRIEFs seguem como alternativa para A3 · (b) seguir em paralelo (F-R3-0 a), **com ordem fixada entre o PR-1 daqui e a Fase B**, que mexem na mesma porta de assinatura e no mesmo resolvedor · (c) retirar o assinador do plano | **(a).** O dono disse em 28/11 que o assinador vem *"só quando aparecer cliente com A3"*. O `executa` de 07/11 da EMENDA-4 continua escrito: sem esta resposta, a maestro pode implementar. Deixa aberto: ~4 mil linhas do #1146 envelhecem contra a `main`; cliente com A3 não é atendido até lá |
| **F-NE-2** homologação antes do parecer? | O item 3 de [[D-2026-11-22-GUARDA-A1-TODOS-OS-USOS]] diz, inteiro: *"**Produção espera o parecer de advogado sobre a guarda** (L-ADN-5 …). Código, testes e ambientes de teste seguem. A 1ª chamada real com o A1 de um terceiro só depois do parecer arquivado."* Duas leituras: (a) a homologação com o A1 do cliente **é** uma chamada real com o A1 de um terceiro e espera o parecer · (b) homologação é *"ambiente de teste"* e segue; só a produção espera | **(a), por ser a mais segura.** Pedir o parecer já (D1). Deixa aberto: o prazo da Fase 2 passa a ser o do advogado. A (b), se escolhida, pede cédula que fixe a leitura e a autorização escrita do cliente |
| **F-NE-3** origem do `cAtivSN` | (a) campo por produto no satélite fiscal BR · (b) padrão por unidade com exceção por produto · (c) fixo `01` (revenda), recusando o resto | **(a)**: o código depende da mercadoria. Deixa aberto: cadastro a mais por produto (um preenchimento em lote é item de tela) |
| **F-NE-4** onde o XSD valida | (a) só em teste, como a Reinf · (b) em teste e, depois, antes do envio, em duas etapas (EN-15 → EN-16) | **(b).** (a) deixa o dado real fora do esquema chegar à SEFAZ. Custo: dependência de produção e tempo por nota, ainda não medido |
| **F-NE-5** loja sem internet | (a) 1º lançamento só pelo servidor; a NFC-e off-line **no caixa** (F-AL-4 b, de 30/10) fica como etapa declarada, com o componente do caixa · (b) o componente do caixa entra já, também para o cliente com A1 | **(a).** Risco que ela deixa: com a internet da loja fora, o Luminaris não emite; o cliente precisa de conexão de reserva ou de outro emissor. A contingência é obrigatória quando não dá para transmitir e vender sem nota é irregular (cédula [`X10A-EMENDA-4-FORA-DE-ESCOPO`](../plano/gates/X10A-EMENDA-4-FORA-DE-ESCOPO-2026-10-30.md) §3; dossiê `nfce-sp-contingencia`). SEFAZ fora com o servidor no ar continua coberto |
| **F-NE-6** guardar a cadeia do .pfx | (a) guardar já · (b) esperar a homologação dizer se precisa | **(a)**: barato enquanto não há certificado em produção; depois exige novo upload do cliente |
| **F-NE-7** registro de uso do A1 | (a) impressão digital na tentativa + evento estruturado · (b) um evento na trilha de auditoria imutável por uso · (c) só log | **(a).** O parecer pode pedir (b); nesse caso reabre. (c) não deixa prova de quem usou a chave |
| **F-NE-8** regime regular do IBS/CBS no Simples | (a) a empresa declara por ano, no satélite BR; sem declaração ⇒ faltante · (b) presumir não optante (como `NfeImportService.ts:132` faz no crédito) | **(a)**: presumir pode emitir documento errado. Deixa aberto: mais um campo no cadastro |
| **F-NE-9** NFS-e nativa (Fase 4) | (a) desarquivar o `BE-INCR-DFE-ADN-EMISSOR` com a guarda, usando o leitor e a costura da Fase 1; a emenda do assinador vira o caminho do A3 · (b) BRIEF novo do zero · (c) manter arquivado: portal | **(a).** O A1 do próprio prestador atende a FAQ NFS-e 17.7. Os F-ADN-1..13 são reconferidos no BRIEF da Fase 4 |
| **F-NE-10** biblioteca `Fm-s/open-nfse` | (a) implementar pelo BRIEF, usando-a como referência · (b) depender dela | **Decidir no BRIEF da Fase 4.** Conferido só o metadado e o README: MIT, TypeScript, v0.11.1, 32 estrelas, ativo em 28/11, Node 20+, recebe .pfx + senha (nós guardamos PEM). Código não avaliado. Inclinação: (a) |

### 8.1 Evidência para o F-NE-2 — o que os concorrentes fazem (28/11)

Pedido do dono: *"Pesquise os concorrentes pra decidir"*. Páginas públicas lidas em 28/11 por subagente de leitura; as
citações são relatadas, salvo a da Focus sobre o teste, relida numa 2ª consulta: *"é obrigatório realizar o cadastro
utilizando um CNPJ real e um Certificado Digital A1 válido"*.

| Fornecedor | Guarda o A1 do cliente | Cláusula de mandato achada | Exige algo antes de testar em homologação |
|---|---|---|---|
| [Focus NFe](https://focusnfe.com.br/termos-de-uso/) (termos de 23/09/2025) | sim; o termo lista a guarda como serviço, arquivo e senha cifrados, acesso com log | não achada | não; o [cadastro](https://doc.focusnfe.com.br/docs/como-cadastrar-uma-empresa.md) pede CNPJ real e A1 válido já no teste |
| [NFE.io](https://nfe.io/docs/distribuicao-nfe-cte-seguranca-lgpd/) | sim, cifrado (página de captura de documentos) | não achada | não diz |
| [Conta Azul](https://contaazul.com/termos/pro-emissor-v2/) (09/2026) | sim ("Credenciais de Emissão") | não expressa; define o uso *"em nome do AFILIADO"* | não diz |
| [Webmania](https://webmania.com.br/termos-de-uso/?aba=emissor) (05/2026) | sim, implícito | não achada | não diz |

Não lidos: termos da TecnoSpeed/PlugNotas, Nuvem Fiscal, Bling e Omie (página inexistente, sem o texto ou de outro
produto).

- **O que isso mostra:** guardar o A1 do cliente em nuvem e deixá-lo testar logo é prática de mercado. Os termos lidos se
  apoiam em aceite e limitação de responsabilidade.
- **O que não mostra:** que é regular. Parecer interno não aparece em página pública.
- **Norma (pesquisa de 10/10, [`parceria-consumidor-a1`](pesquisa-lei-2026-10-10/parceria-consumidor-a1.md) F-1 e F-2,
  lida na fonte):** o DOC-ICP-05 (4.5.1.2 "b", 9.3.3.3) e o DOC-ICP-04 (6.1.1.6 "c") põem o controle da chave no titular;
  o 6.1.1.8 reserva a PSC a guarda por terceiro **em hardware criptográfico**. Guarda em software não tem regra própria
  (inferido que fica em zona cinzenta, onde os concorrentes também estão).
- **O que muda em homologação:** a nota não tem valor fiscal, mas a **chave guardada é a mesma**: um vazamento no teste
  vale tanto quanto em produção.
- **Opções:** (a) esperar o parecer · (b) homologar antes, com três travas: autorização escrita do responsável pelo
  certificado antes do upload; certificado apagado ao fim do teste (o `DELETE` já zera o ciphertext); produção travada
  pelo EN-10 · (c) homologar com o certificado de uma empresa **do próprio dono** com IE em SP, se existir (não é de
  terceiro, e o item 3 de 22/11 não a alcança; não sei se existe).
- **Recomendação depois da pesquisa: (b)**; o parecer é pedido agora de todo jeito. A mais segura continua sendo a (a).
  **✅ Dono, 28/11: (b), "Testa antes".** Aqui (a), (b) e (c) são as deste §8.1; a tabela do §8 mostra as duas leituras
  iniciais.
- **Pergunta exata ao advogado:** *"O Luminaris pode guardar, cifrados, a chave e o certificado e-CNPJ do cliente e
  usá-los para assinar documentos fiscais e autenticar na SEFAZ em nome dele? Que autorização e que cláusulas são
  necessárias? O DOC-ICP-04, item 6.1.1.8, alcança guarda em software? E, com a Res. CG ICP-Brasil 211/2024, o selo
  eletrônico SE-S pode assinar NF-e e NFC-e?"*

## 9. Pendente de validação externa (não entra no checklist como decidido)

1. **Período da alíquota efetiva** de `pIBSSN`/`pCBSSN`: a NT 2026.005 não diz (contador).
2. **Base de `vIBSSN`/`vCBSSN`:** a NT não traz regra de cálculo nem base dentro de `gTribSN` (contador e XSD).
3. **Entre 14/12/2026 e 03/01/2027:** a NT diz "devem informar" `cAtivSN` desde a implantação, sem rejeição prevista. O
   plano liga tudo em 04/01/2027.
4. **MEI:** a RV UB12-10 lista o CRT 4; a NT 2026.005 §2.3 diz que o MEI não informa o grupo. Sem efeito hoje (MEI fora).
5. **Cadeia no mTLS:** se a SEFAZ-SP exige os intermediários do cliente, e qual CA assina o servidor dela (H-NE-2).
6. **Responsável técnico (rejeição 972) em SP:** nenhuma exigência achada em 30/10 (`D5-DECISAO` §8.5); só a
   homologação confirma.
7. **Parecer** sobre a guarda (H-NE-1).
8. **Validade do caminho:** o A1 de PJ pode ser usado até **02/03/2029** (`D5-DECISAO-2026-10-30` §8.2, ITI); depois vem
   o Selo Eletrônico, que o MOC ainda não cita. Vigilância para 2027–2028.

## 10. Insumos ausentes

1. Pacote de esquemas XSD da NF-e (versão que contenha os campos da NT 2026.005): não baixado, e não conferi se já saiu.
2. Cadeia ICP-Brasil: não baixada.
3. Tipo do certificado do 1º cliente e número de caixas: a resposta de 28/11 é "A1, ou exigimos", sem confirmação do
   cliente.

## 11. Achados fora de escopo (não planejados)

Vão à caixa; os ids estão no corpo do PR.

- `L-20261128-224204-bf10` — não existe BRIEF nem autorização para a tela de emissão de NFC-e e o DANFE (D6).

Já na caixa, só citados: `4633` (F-REINF-2), `203d` (parecer), `d625` (nota do D5), `d230` (integração parada).

## 12. Write-set

Caminhos de hoje; se o #1446 (renome por camada, em draft) entrar antes, `dfe/**` passa a `adapters/dfe/**` e as portas a
`ports/`.

| PR | Edita ou cria | Choke points (PAR-001) |
|---|---|---|
| PR-0 | `services/FiscalCertificateService.ts`, `repositories/{I,}FiscalCertificateRepository.ts`, testes; `docs/adr/ADR-INCR-DFE-EMISSAO-PARCEIRO.md` | `schema.prisma`, `migrations/**` (F-NE-6), `logEvents.ts` |
| PR-1 | `paises/br/adapters/**` (novo), `dfe/{AssinadorRemotoPort,DfeEmissorPort,selectDfeAssinador,selectDfeEmissor}.ts`, `dfe/psc/PscAssinador.ts`, `dfe/sefaz/{SefazNfeEmissor,SefazSoapClient}.ts`, `services/{DfeAssinaturaResolver,FiscalDocumentEmissionService,FiscalDocumentLifecycleService,NfceContingenciaService,FiscalNumberVoidService}.ts`, `lib/dfeXmlSign.ts`, testes | `factory.ts`, `logEvents.ts` |
| PR-2 | `server/src/controllers/__tests__/nfceNativa*.integration.test.ts`, `test/helpers/fakeSefaz.ts`, `.env.example`, runbook do M2 | `test/helpers/db.ts` |
| PR-3 | `paises/br/models/nfeXsd/**` (novo), `paises/br/models/validarNfeXsd.ts`, testes, `MANIFEST.md` | `server/package.json` (F-NE-4) |
| PR-4 | `dtos/NfePayloadDto.ts`, `models/{nfeMontagem,nfePrecondicoes}.ts`, `lib/nfeXml.ts`, `paises/br/{dtos,services,repositories,adapters}/**`, rota e controller `…/br` | `schema.prisma`, `migrations/**`, `factory.ts`, `docs.paths.ts`, `openapi.json`, `__dto-shapes__.json` |

Colisões conhecidas: PR-1 × **Fase B** do #1453 / #1146 (`AssinadorRemotoPort.ts`, `DfeEmissorPort.ts`,
`selectDfeEmissor.ts`, `SefazNfeEmissor.ts`, `DfeAssinaturaResolver.ts`, os serviços do ciclo; F-NE-1);
PR-1 × Fase C do #1453 (`SefazSoapClient.ts`); PR-0 × PR-1 do INTEGRA-CONTADOR
(`FiscalCertificateService.ts`); PR-4 × #1439/#1456 só por leitura.

## 13. Autoverificação (OPS-001)

1. **Objetivo:** dizer como chegar à NFC-e nativa e o que o dono precisa começar agora (§0, §4).
2. **Grau:** o §2 é verificado por leitura; o comportamento da opção `ca` do Node e o efeito da cadeia são inferidos;
   a data de 04/01/2027 foi conferida na transcrição da NT 2025.002 v1.52, não no portal hoje.
3. **Caso adversarial:** "basta ligar o `SefazSoapClient` com o certificado no factory". Não basta: o transporte é um
   por processo e o certificado é por unidade; o job de consulta ficaria com o certificado errado (EN-7).
4. **Checagem que teria falhado:** se algum código já abrisse o `keyCiphertext`, o EN-1 seria duplicado — a busca por
   `open(` sobre a tabela não achou.
5. **Duas primeiras linhas:** o cabeçalho "Em duas linhas" traz o caminho e os dois riscos.

## Critérios de aceite (DoR)

Cobrem o PR-0 e o PR-A (EN-0 a EN-13). O XSD (EN-14 a EN-16) e a NT 2026.005 (EN-17 a EN-23) seguem no §5, sem critério
aqui: dependem do pacote de esquemas (insumo D4, §10) ou das respostas do §9.

1. **Dado** o A1 de teste enviado, os perfis e uma venda finalizada, em SQLite real, **quando** a emissão é pedida pela
   HTTP, **então** o documento fica `AUTHORIZED`, com o `nfeProc` anexado e a assinatura verificada (EN-11) —
   *Verificação:* `*.integration.test.ts`
2. **Dada** uma autorização cuja resposta se perdeu, **quando** a consulta a recupera, **então** a nota tem uma única
   autorização (EN-12; §5.0, PR-A) — *Verificação:* `*.integration.test.ts`
3. **Dada** uma unidade sem certificado, com certificado vencido, de CNPJ diferente do emitente ou sem o uso
   "autenticação de cliente", **quando** a emissão é pedida, **então** a resposta é 400 `emissao_bloqueada` com o
   faltante nomeado e nenhum número é consumido (EN-9) — *Verificação:* `*.test.ts`
4. **Dadas** duas unidades com certificados diferentes e a SEFAZ falsa que exige certificado de cliente, **quando** cada
   documento é transmitido ou consultado, inclusive pelo job de consulta, **então** a chamada apresenta o certificado da
   unidade do documento (EN-7) — *Verificação:* `*.integration.test.ts`
5. **Dado** `DFE_ASSINADOR=a1` sem a referência do parecer no env, **quando** o ambiente é `producao`, **então** a porta
   fica desabilitada com `dfe_a1_guarda_sem_parecer`; em `homologacao` a referência não é exigida (EN-10; F-NE-2 b) —
   *Verificação:* `*.test.ts`
- [ ] Sem chaveiro, a leitura do A1 responde 503 antes de ler; sem linha ou com certificado vencido, devolve erro
  nomeado (EN-1; §6) — *Verificação:* `*.test.ts`
- [ ] Certificado que vence em até 30 dias gera aviso no pré-voo (EN-9) — *Verificação:* `*.test.ts`
- [ ] **Não funcional:** a chave privada aparece em 0 logs, DTOs, respostas e no `DfeCallContext` serializado, e o A1
  guardado tem 1 único leitor no código, `FiscalCertificateService.abrirParaUso` (§5.0, PR-0; EN-1; EN-4; §6) —
  *Verificação:* `*.test.ts`

## Fora de escopo

- Tela de emissão de NFC-e e DANFE (`FE-INCR-NFCE`, Fase 1-FE, BRIEF próprio; §4).
- NFS-e nativa, NF-e 55, CRT 3, Paulistana e CC-e (Fases 4 a 6; §4).
- Assinador local para cliente com A3 (estacionado, F-NE-1 a) e NFC-e off-line no caixa (F-NE-5 a).
- CRT 2, MEI e optante do Simples no regime regular do IBS/CBS: não cobertos (EN-22).
- Escrita em `simplesCalc` (EN-23; §5.0, PR-C).
- Gates humanos H-NE-1 a H-NE-3: parecer, homologação SEFAZ-SP e produção (§7).
- F-REINF-2, que fica na lacuna `L-20261122-030543-4633` (§1).
- Os pontos da comparação com emissores reais que o §4 não cobre (§0).
