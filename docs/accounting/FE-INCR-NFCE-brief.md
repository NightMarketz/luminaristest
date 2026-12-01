# BRIEF FE-INCR-NFCE — telas de balcão da NFC-e

> Produzido por `sessao-planejamento` em 2026-12-01, sobre a branch `docs/brief-emissao-nativa-a1`
> (PR #1457; base `cdf5d36ec`). **Não contém código de aplicação.** Implementar exige `executa` do dono
> (ORCH-006). Forks `F-BAL-1..11` com **RATIFICAÇÃO PENDENTE**.
> Lacuna de origem: `L-20261128-224204-bf10` (D6 do [`BE-INCR-EMISSAO-NATIVA-A1`](BE-INCR-EMISSAO-NATIVA-A1-brief.md)).

## 0. Autorização e corte

Dono, chat, 2026-12-01: **"Sim, planejar a tela"**, em resposta a "Autoriza planejar agora o BRIEF das telas de
balcão da NFC-e?". Autoriza **planejar**; não é `executa`, não é merge.

**Leitura do corte (a sessão adotou; o dono pode alargar):** os botões oferecidos separavam "telas e consulta" de
"só as telas", e a resposta não escolheu. Este BRIEF cobre **só as telas** — item 2 da
[comparação](COMPARACAO-EMISSORES-2026-12-01.md) (linhas 1, 3, 4, 6, 7, 8, 12, 13, 15, 18, 19). Entram ainda:
a linha 2 (aviso de certificado vencendo; a tela só mostra o `diasParaVencer`, BAL-8) e a linha 11 (CPF), que
**não é do item 2**: veio como fork porque, sem ela, a venda acima do limite e sem cliente não tem saída na tela.
O caminho que muda o backend (F-BAL-8 (b)) só entra se o dono ratificar. Da linha 12, o **logo** no cupom não está
no checklist: depende do leiaute (§6, insumo 1) e não há cadastro de logo levantado aqui. Fora:

| Fora do corte | Onde está registrado |
|---|---|
| Lista com filtro de período/tipo e XML em lote (linhas 16, 17) | `L-20261201-124754-1432` |
| Número inicial por série (linha 5) | `L-20261201-124751-4b98` |
| Consulta de status da SEFAZ (linha 14) | `L-20261201-124755-48d7` |
| Mais de uma forma de pagamento e troco (linha 10) | `L-20261201-124752-5ad3` |
| Enviar a nota ao cliente (linha 20) | F-MCE-1 (a), fora do produto por decisão — este BRIEF não reabre |
| Tela de emissão de NF-e (modelo 55) e de NFS-e | não é "balcão da NFC-e"; ver §7 |

**Forks já decididos — não reabrir:**
- F-NFCE-E1-6 (b) (13/10): o backend entrega os dados (chave, QR, URL) e **o front desenha o DANFE**; o
  backend responde 422 `DANFE_NFCE_NO_FE` (`DanfeService.ts:48`).
- `D-2026-10-22` F-DANFE-2 (a): o DANFE da NFC-e fica fora do nó do DANFE do backend.
- F-NE-1 (28/11): assinador no caixa **estacionado**.
- E3-1 (c) / E3-2 (a) (`D-2026-10-17-X10A-INUTILIZACAO-SP`): inutilização fica; a SEFAZ decide; o produto evita o
  buraco e avisa.

## 1. Fatos verificados

Grau: **V** = lido em código ou em documento nesta branch · **I** = inferido · **A** = assumido.

### 1.1 Tela atual (`my-app/features/…`)

| Fato | Grau |
|---|---|
| O detalhe da venda tem `EmitNfseButton` e `FiscalDocumentsSection` (`SaleDetailPanel.tsx` ~148-157, ~225-232); finalizar é um update genérico `status:'Finalized'` (~116-121) | V |
| `EmitNfseButton.tsx:34-44`: some se a venda não está finalizada ou o status não está `enabled` | V |
| `FiscalDocumentsSection.tsx` só mostra ações para `partner === 'manual'`; o nome do arquivo baixado é `nfse-…` | V |
| O cliente só é vinculado **na criação** da venda (`SalesCreateModal.tsx:458`, `useSalesCreateForm.ts:128-144, 236, 271`); no detalhe é só leitura | V |
| Há aba "Perfil fiscal" (`AccountingView.tsx:57, 630-640`), sem razão social, IE, endereço nem série | V |
| Não há tela de cadastro fiscal de produto, certificado, CSC, contingência nem inutilização | V (busca no `my-app/`) |
| Não há componente de upload com senha, biblioteca de QR, de código de barras ou de PDF, nem `@media print` | V (`my-app/package.json`, busca) |
| Canônicos: `components/ui/Modal.tsx`, `ConfirmModal`/`useConfirmModal`, `GenericTable`, `StandardPagination` | V |

### 1.2 O que o servidor já entrega

| Rota / fato | Grau |
|---|---|
| `GET /status` por tipo (`enabled`, `partner`, `ambiente`, `reason?`, `capabilities?`) | V |
| `POST /preview` não exige porta habilitada: devolve `{ok, faltantes, competenciaAlerta, payloads, tieOut}` | V |
| `POST /documents` `{unitId, saleId, kind}` `.strict()` — **sem CPF/destinatário**; com porta desligada → `dfe_disabled` | V |
| NFC-e não tem modo manual (`ManualEmissor`: `kinds: ['NFSE']`) | V |
| `consultar`, `reenviar`, `cancelar` (`xJust` 15-255), `POST /inutilizacoes`, `GET /inutilizacoes/pendentes?unitId&kind` | V |
| A view traz `status`, `serie`, `numero`, `chaveOuCodigo`, `authorizedAt`, `errors`, `pendencias`, `janela.cancelarAte` (NFC-e: 30 min, ou o prazo do perfil) e `contingencia{dhCont, prazoTransmissao, qrCode, urlChave}` | V |
| A view **não** traz itens, pagamento, totais, consumidor, protocolo; o QR gravado só é exposto em contingência (`contingenciaDaView`) | V |
| Venda sem cliente a partir do limite vira `faltante` na montagem (`destNfce`, `nfeMontagem.ts:102-129`) e o preview devolve os `faltantes` do erro (`FiscalDocumentEmissionService.ts:275-304`) | I (os dois trechos lidos; o caminho não foi executado) |
| `FiscalDocument` **não tem coluna de protocolo**; o `payloadJson` de cada tentativa (o `infNFe` montado) é persistido | V |
| O QR e a `urlChave` da nota autorizada são lidos do XML devolvido e gravados em `contingenciaSuplJson` nos **dois ambientes** (`LifecycleService` ~1718-1771, antes do ramo de produção); o XML só é anexado em **produção**, de forma assíncrona (~1822) | V |
| O `payloadJson` contém emitente, itens, totais e pagamento no formato do leiaute | I (é o `infNFe`; conferir campo a campo no PR-0) |
| Certificado: `POST` multipart `file`+`senha`; leitura devolve CNPJ, validade, `diasParaVencer`, impressão digital | V |
| CSC: `PUT {ambiente, cscId, csc}`; só é usado no QR v2, o caminho de reserva (A1 BRIEF EN-12) | V |
| Contingência: `PUT {ambiente, ativa, xJust}`; leitura traz `origem` `AUTO`/`MANUAL`, `dhCont` | V |
| Cadastro fiscal do produto: `ProductFiscalProfileDto.ts:25-44`, chave = id da linha de `products`; perfil da unidade já aceita razão social, IE, endereço, `nfceSerie` (`FiscalProfileDto.ts:218`) | V |

**Consequência:** o F-NFCE-E1-6 (b) ("o front desenha") **não se cumpre com a resposta atual**: faltam itens,
pagamento, totais, protocolo e o QR da emissão normal. Há um contrato de backend antes da tela (PR-0).

### 1.3 Lei (SP) — [dossiê](../../pesquisas-legais/nfce-balcao-impressao-2026-12/relatorio.md), conferido em 01/12/2026

| Regra | Fonte |
|---|---|
| DANFE NFC-e impresso por padrão; **com concordância do consumidor**, pode ser substituído pelo **envio** eletrônico ou da chave, ou impresso resumido sem itens; se ele pedir, envia | Portaria SRE 40/2024 art. 5º; Aj. SINIEF 19/16 cl. 10ª §3º |
| Papel ≥ 56 mm, legível 6 meses, com código bidimensional e número do protocolo (dispensado em contingência) | Aj. 19/16 cl. 10ª §2º |
| Documento não fiscal ligado à NFC-e e entregue ao consumidor leva "NÃO É DOCUMENTO FISCAL" | cl. 10ª §4º |
| Cancelar: até 30 min da autorização **e só se a mercadoria não saiu** | cl. 15ª |
| Contingência off-line: considera-se emitida na impressão; uma via fica no estabelecimento até a autorização; transmitir até o 1º dia útil seguinte | cl. 11ª; Portaria art. 6º |
| Desde 05/10/2026, operação de varejista que permita aproveitamento de crédito de ICMS exige **NF-e 55** | Aj. SINIEF 23/26; Portaria art. 1º-A (SRE 53/26) |

**Pergunta L-NFCE-4, respondida em parte:** a impressão pode ser dispensada com concordância; a lei fala em
**envio** (I: mostrar o QR só na tela do operador pode não bastar), e o produto não envia nota (F-MCE-1).

Do manual de QR Code, já transcrito
([`TRANSCRICAO-NFCe-QRCode-contingencia-2026-10-29`](fontes-oficiais/TRANSCRICAO-NFCe-QRCode-contingencia-2026-10-29.md)):
texto "Consulte pela Chave de Acesso em", a URL de consulta e a chave em 11 blocos de 4 (§3.1.4); QR ≥ 25×25 mm;
em contingência, "EMITIDA EM CONTINGÊNCIA".

## 2. Checklist por PR

Marca de prova: **[real]** = verificável contra o servidor de hoje · **[mock]** = só vitest com o serviço
simulado até existirem os itens EN-4..13 do BRIEF do A1. Todos os itens de tela têm teste vitest colocado.

### PR-0 — contrato do cupom (backend; vale se F-BAL-1 = (a) e F-BAL-2 = (a))

1. **BAL-1** [mock] O protocolo de autorização passa a ser gravado no documento quando a NFC-e é autorizada (coluna
   aditiva, anulável). Conferir onde o protocolo chega hoje (no `nfeProc`/consulta) antes de gravar.
2. **BAL-2** [real: 404/409; mock: conteúdo] `GET /api/nfe/dfe/documents/:id/cupom?unitId` devolve o modelo do
   §3.1. Rota → controller → service → repository, `canRead` na Policy, 404 para documento de outra unidade.
3. **BAL-3** [mock] O modelo sai **do `payloadJson` da tentativa corrente** (o que foi transmitido), não é
   recalculado da venda. `qrCode` e `urlChave` **não** estão no `infNFe`: saem do `contingenciaSuplJson` gravado,
   nunca regerados (a versão v2/v3 usada é fato registrado); `protocolo`, da coluna do BAL-1. Teste: editar o produto
   depois de emitir não muda o cupom.
4. **BAL-4** [mock] Só imprime documento NFC-e em status autorizado ou em contingência (F-BAL-11); outro status
   → 409 com código próprio; `kind` diferente de `NFCE` → 422.
5. **BAL-5** [real] Snapshot de shape do DTO novo; guard de path-count do openapi atualizado; nenhum `eventType`
   de auditoria novo (rota de leitura). A coluna do BAL-1 não entra no payload de `dfe.authorized`; se entrar, passa
   pela allowlist de `audit/auditCanonical.ts` na mesma mudança.

### PR-A — cadastros

6. **BAL-6** [real] Aba "Perfil fiscal": razão social, IE, endereço do emitente, `nfeSerie`, `nfceSerie`
   (`PUT` já existente). Campo não preenchido não é enviado vazio. Cobre `L-20261201-124748-5bbf`.
7. **BAL-7** [real] Cadastro fiscal do produto: formulário com os campos do DTO, por produto de `products`, com
   indicação de quais produtos estão sem cadastro **a partir dos `faltantes`** do preview. Nenhum valor é
   sugerido pela tela (valores são do contador). Cobre `L-20261201-124749-3f40`.
8. **BAL-8** [real] Certificado: enviar `.pfx`+senha; mostrar CNPJ, validade, dias para vencer; aviso a ≤ 30 dias
   (mesma régua do EN-9, sem outra regra no front); erros do servidor mostrados como vieram. A senha não fica em
   estado persistente nem em log.
9. **BAL-9** [real; 503 sem `DFE_PSC_KEYS`] CSC e ID por ambiente: gravar, mostrar o ID, **nunca** reexibir o CSC.

### PR-B — emissão no balcão

10. **BAL-10** [real: motivo; mock: emissão] Ação "Emitir NFC-e" no detalhe da venda finalizada (F-BAL-6),
    visível quando `porTipo.NFCE.enabled`; desligada mostra o `reason` do status.
11. **BAL-11** [real] Antes de emitir, a tela chama o preview e mostra os `faltantes` com o link para o cadastro
    que resolve; `ok:false` não deixa emitir.
12. **BAL-12** [mock] Estados `SENT`, `PROCESSING`, `AUTHORIZED`, `AUTHORIZED_DIVERGENT`, `REJECTED`, `DENIED`,
    `PENDING_SIGNATURE`, `CONTINGENCY`, `CANCELLED` têm rótulo (pt/en) e só as ações que o servidor aceita.
    `CANCEL_ANALYSIS` existe no enum geral (`FiscalDocumentDto.ts:187`) mas é da análise fiscal da NFS-e
    (e101103, `DfeEmissorPort.ts:263-267`; I: uma NFC-e não chega a ele) — sem ação nem rótulo próprio nesta tela.
13. **BAL-13** [mock] Rejeição mostra código e mensagem da SEFAZ e o botão "reenviar". Texto próprio de correção
    para as rejeições comuns **não entra** até haver lista com fonte (§6).
14. **BAL-14** [mock] Cancelar: mostra `janela.cancelarAte`; pede justificativa de 15 a 255; confirmação
    obrigatória "a mercadoria não saiu" (cl. 15ª); mostra os 409 do servidor. A tela avisa que cancelar a nota
    **não** estorna a venda nem o razão e diz o que falta fazer. O cancelamento por substituição (110112) não ganha
    botão: não há rota de usuário para NFC-e (V: `substituir` é só NFS-e) e ele pertence ao fluxo de contingência no
    servidor (I); a tela só mostra o resultado.
15. **BAL-15** [real: manual; mock: demais] Ações em `FiscalDocumentsSection` deixam de depender de
    `partner === 'manual'` (F-BAL-7); o nome do arquivo usa o `kind`.
16. **BAL-16** [real] Venda finalizada sem cliente identificado acima do limite aparece como `faltante`; o caminho
    de informar o consumidor segue o F-BAL-8.

### PR-C — cupom e impressão

17. **BAL-17** [mock] Componente de cupom desenha **somente** o que vier do modelo do §3.1; nenhum valor é
    calculado nem completado pelo front.
18. **BAL-18** [mock] Bloco de consulta: texto, URL, chave em 11 blocos de 4, QR ≥ 25×25 mm (F-BAL-3).
19. **BAL-19** [mock] Número do protocolo no cupom autorizado; em contingência, "EMITIDA EM CONTINGÊNCIA", sem
    protocolo.
20. **BAL-20** [mock] Imprimir e reimprimir (F-BAL-4), largura configurável 58/80 mm; a folha de impressão não
    leva menu nem o resto da tela.
21. **BAL-21** [mock] Impressão é o padrão; **não há** opção de dispensar na V1 (F-BAL-5).
22. **BAL-22** [real] Comprovante não fiscal ligado a uma venda com NFC-e e entregue ao consumidor leva "NÃO É
    DOCUMENTO FISCAL". Hoje não há comprovante impresso no front (I) — o item vira guarda para quando houver.

### PR-D — contingência e inutilização

23. **BAL-23** [real] Contingência: indicador com `origem` (automática/manual) e `dhCont`; ligar exige `xJust`
    15-256; desligar não aceita `xJust`.
24. **BAL-24** [mock] Documento em contingência mostra o prazo de transmissão e destaca o vencido; a impressão
    oferece a **segunda via** do estabelecimento (cl. 11ª).
25. **BAL-25** [real] Inutilização: lista os pendentes (número, série, motivo/status, `avisos`, `presuncao`);
    registrar pede faixa e justificativa, com confirmação, e **mostra os avisos antes** de enviar (E3-2 (a)).

**Gates que o diff aciona:** paridade i18n pt/en em `accounting.json` (e `finance_view` no detalhe da venda;
namespace novo entra no mesmo PR); `tsc` do server e do my-app; telas atrás de `withAuth` verificadas contra
build de produção; `npm run check:arch`.

**Runbook (não é item de checklist):** imprimir em impressora térmica real de 58 e 80 mm e ler o QR com um
celular. É conferência humana, segue o `RUNBOOK-FORMAT.md`.

## 3. Contratos esboçados

### 3.1 Modelo do cupom (PR-0, F-BAL-1 (a))

Os nomes abaixo são esboço. Campos além dos de §1.3 dependem do manual do DANFE NFC-e (§6).

```ts
// GET /api/nfe/dfe/documents/:id/cupom?unitId=…
const CupomNfceSchema = z.object({
  documentId: z.string(),
  ambiente: z.enum(['producao', 'homologacao']),
  situacao: z.enum(['AUTORIZADA', 'CONTINGENCIA']),
  emitente: z.object({ razaoSocial: z.string(), cnpj: z.string(), ie: z.string(), endereco: z.string() }).strict(),
  serie: z.number().int(),
  numero: z.string(),                       // BigInt como texto
  emitidaEm: z.string(),                    // dhEmi do payload
  itens: z.array(z.object({
    codigo: z.string(), descricao: z.string(), quantidade: z.string(), unidade: z.string(),
    valorUnitario: z.string(), valorTotal: z.string(),
  }).strict()),
  totais: z.object({ produtos: z.string(), desconto: z.string(), total: z.string() }).strict(),
  pagamentos: z.array(z.object({ meio: z.string(), valor: z.string() }).strict()),
  troco: z.string().nullable(),
  consumidor: z.object({ documento: z.string(), nome: z.string().nullable() }).strict().nullable(),
  chave: z.string().length(44),
  urlChave: z.string(),
  qrCode: z.string(),
  protocolo: z.object({ numero: z.string(), autorizadaEm: z.string() }).strict().nullable(), // null só em contingência
}).strict();
```

Valores monetários como string decimal, do jeito que estão no payload — sem conversão por `float`.

### 3.2 Contratos existentes que a tela consome (sem mudança)

`GET /status`, `POST /preview`, `POST /documents`, `GET /documents`, `consultar`, `reenviar`, `cancelar`,
`POST /inutilizacoes`, `GET /inutilizacoes/pendentes`, certificado (accounting.ts:292-294), CSC (:307-309),
contingência (:311-312), perfil fiscal (:461-462), cadastro fiscal do produto (:469-472).

### 3.3 Só se F-BAL-8 = (b)

`EmitDfe`/`PreviewDfe` ganham `consumidor?: { cpf: string }` `.strict()`, aceito só para `kind:'NFCE'`
(para os outros, 400 — parâmetro não se aceita e ignora). A montagem usa o CPF informado como destinatário.

## 4. Forks — todos com RATIFICAÇÃO PENDENTE

| Fork | Pergunta | Caminhos | Recomendação |
|---|---|---|---|
| **F-BAL-1** | De onde vêm os dados do cupom | (a) rota nova devolve o modelo pronto, do payload transmitido; (b) o front lê o XML anexado (não existe em homologação, é assíncrono, parsing de formato legal no front); (c) o front monta da venda (pode divergir do que foi autorizado); (d) o backend desenha o DANFE (**reabre** F-NFCE-E1-6 e F-DANFE-2) | **(a)**. Alarga o "dados" do F-NFCE-E1-6 (b) sem tirar o desenho do front |
| **F-BAL-2** | Onde guardar o protocolo | (a) coluna nova anulável; (b) dentro de `contingenciaSuplJson` (nome enganoso); (c) ler do XML (não há em homologação) | **(a)** |
| **F-BAL-3** | Quem desenha o QR | (a) servidor devolve SVG (parte do desenho volta ao backend); (b) biblioteca nova de QR no front; (c) `bwip-js` no `my-app` — a mesma que o `server` já usa (F-DANFE-4 (b)), com o front desenhando | **(c)**. A versão de navegador da biblioteca **não foi conferida**; se não servir, (b) |
| **F-BAL-4** | Como imprimir | (a) impressão do navegador com CSS de bobina (abre o diálogo); (b) agente local ESC/POS (é o assinador, **estacionado**); (c) PDF no servidor (reabre) | **(a)**. Impressão sem diálogo fica para quando o F-NE-1 mudar |
| **F-BAL-5** | Entrega sem papel | (a) só impresso na V1; (b) "consumidor aceitou não imprimir", mostrando QR/chave; (c) (b) com registro do aceite; (d) impresso resumido, sem itens | **(a)**. A lei fala em **envio**, e envio está fora do produto (F-MCE-1). (d) é barato e pode vir depois |
| **F-BAL-6** | Quando emitir | (a) botão separado após finalizar (espelha a NFS-e); (b) "Finalizar e emitir NFC-e" no mesmo clique, mantendo o botão para repetir; (c) emissão automática no backend ao finalizar (cruza módulos e mistura atomicidade) | **(b)**: duas chamadas feitas pela tela; falha na emissão não desfaz a venda. O comportamento do concorrente é inferido (I, linha 8) |
| **F-BAL-7** | Ações para emissor não manual | (a) a seção existente mostra as ações pelo status e pelas `capabilities`; (b) seção própria para NFC-e | **(a)** — reuso; (b) duplica a seção |
| **F-BAL-8** | CPF na hora | (a) só o cliente vinculado na criação da venda (venda acima do limite sem cliente fica sem saída na tela); (b) campo de CPF na emissão (§3.3, item novo de backend); (c) permitir vincular cliente depois (muda o módulo de vendas) | **(b)**, em PR de backend próprio. É o que os emissores reais oferecem (I para o momento da digitação) |
| **F-BAL-9** | Branch | (a) `integration/nfce-balcao` própria, PR-0 direto na `main`; (b) dentro de `integration/emissao-nativa-a1` | **(a)**: as telas não dependem do certificado para entrar |
| **F-BAL-10** | PR-0 é deste BRIEF? | (a) sim; (b) vira `BE-INCR` separado | **(a)**: são um modelo de leitura e uma coluna |
| **F-BAL-11** | Quais status imprimem | (a) `AUTHORIZED` e `CONTINGENCY`; (b) também `AUTHORIZED_DIVERGENT` | **(a)**: no divergente, o payload local pode não ser o que a SEFAZ autorizou; a tela mostra o alerta |

## 5. Pendências de validação externa

| Quem | Pergunta |
|---|---|
| Contador | Salão no Simples vendendo produto a pessoa jurídica contribuinte do ICMS precisa de NF-e em vez de NFC-e (Aj. 23/26)? **Até a resposta, a tela não oferece nem bloqueia nada sobre isso.** |
| Contador | Em contingência off-line, o envio eletrônico com concordância substitui a impressão? Enquanto não houver resposta: imprimir sempre. |
| Dono / 1º cliente | O balcão tem impressora térmica? Qual largura? Com a V1 só impressa, sem impressora comum ou térmica não há como entregar. |
| Pesquisa | SP aceita cancelamento depois dos 30 minutos (cl. 15ª §6º)? Não pesquisado. |
| Gate humano | A homologação SEFAZ com o A1 de teste prova emissão, contingência, cancelamento e inutilização (H-NE-1/2 do BRIEF do A1). Tela verde com mock **não** prova isso. |

## 6. Insumos ausentes

1. **Manual do DANFE NFC-e** (leiaute: cabeçalho, linhas de item, totais, pagamento, consumidor, mensagem de
   homologação). É o documento **D01** da transcrição do QR: "Manual de Padrões Técnicos do DANFE NFC-e e QR Code",
   v6.0 (março/2025), Portal Nacional da NF-e, 1.887.904 bytes, com URL e sha256 no §0 de lá. Só o trecho do QR foi
   transcrito e o PDF não está no repo. Baixar de novo exige autorização do dono.
   **Sem ele o PR-C não fecha:** o que não está no §1.3 não vira regra de leiaute.
2. XMLs reais de NFC-e de um cliente (comparação §6.2) — dado do cliente, pede autorização, não entra no repo.
3. Lista com fonte das rejeições mais comuns e o texto de correção (linha 15).
4. O que o preview de NFC-e faz com venda que mistura produto e serviço, e se a montagem exige certificado/CSC —
   não verificado; conferir no PR-B antes de escrever o BAL-11.
5. Onde o protocolo de autorização chega ao `LifecycleService` (BAL-1).

## 7. Achados fora de escopo

- O Ajuste SINIEF 23/26 (NF-e 55 no lugar da NFC-e) não é tratado na montagem — `L-20261201-134708-4caa`.
- A pergunta L-NFCE-4 passou a ter resposta com fonte, e os documentos que a deixam aberta
  (`BE-INCR-NFCE-EMENDA-1-brief.md`, `PERGUNTAS-DE-LEI-2026-10-10.md`) não foram atualizados — `L-20261201-134710-a9c0`.
- Tela de emissão de NF-e 55 (o DANFE já existe no servidor): fora do corte.
- A nota do nó X10a ainda carrega o `executa` de 07/11 do assinador, estacionado pelo F-NE-1 — vale conferir antes
  de qualquer roteamento automático.

## 8. Plano de execução por fatias

| Fatia | Conteúdo | Depende de | Valor sem o A1 |
|---|---|---|---|
| PR-0 | BAL-1..5 (+ §3.3 se F-BAL-8 (b), em PR separado) | F-BAL-1, 2, 11 | contrato; prova só com resposta simulada |
| PR-A | BAL-6..9 | — | **alto**: o emitente passa a ser configurável pela tela |
| PR-B | BAL-10..16 | PR-A; F-BAL-6, 7, 8 | médio: preview e faltantes funcionam hoje |
| PR-C | BAL-17..22 | PR-0; F-BAL-3, 4, 5; insumo 1 | baixo até haver autorização |
| PR-D | BAL-23..25 | PR-B | médio: configuração e lista funcionam hoje |

PR-A não depende de nenhum fork e pode ser o primeiro `executa`.

**Colisões com PRs abertos:** #1410 edita `FiscalDocumentsSection.tsx`, `dfe.service.ts` e os locales (PR-B);
#1412 edita `schema.prisma` e `SefazNfeEmissor.ts` (PR-0). Quem entrar depois rebaseia. O PR-A do
[`BE-INCR-EMISSAO-NATIVA-A1`](BE-INCR-EMISSAO-NATIVA-A1-brief.md) (EN-4..13) também mexe no `LifecycleService`, no
emissor e no schema: o EN-11 (`nfeProc`) é o lugar natural do protocolo do BAL-1 — conferir antes de abrir o PR-0
para não gravar o mesmo dado duas vezes.

## 9. Gates de envio [OPS-001]

1. **Objetivo:** dar ao balcão o que um emissor real mostra, antes de o certificado chegar — §2 e §8.
2. **Graus:** marcados no §1; o conteúdo do `payloadJson`, a biblioteca de QR no navegador e o comportamento dos
   concorrentes estão como inferidos ou não conferidos.
3. **Caso adversarial:** "dá para fazer só no front, como o F-NFCE-E1-6 diz?" Não: a resposta atual não traz
   itens, pagamento, protocolo nem o QR da emissão normal (§1.2).
4. **Checagem que falharia se estivesse errado:** BAL-3 (editar o produto não muda o cupom) e a marca
   [real]/[mock] de cada item.
5. **Duas primeiras linhas:** planejado, não autorizado a implementar; 11 forks pendentes e o leiaute do DANFE
   NFC-e ainda não está em mãos.

## Write-set

| PR | Arquivos |
|---|---|
| PR-0 | `server/prisma/schema.prisma` + migração · `server/src/features/accounting/{services/FiscalDocumentLifecycleService.ts, services/FiscalDocumentEmissionService.ts, dtos/FiscalDocumentDto.ts, models/cupomNfce.ts, repositories/*FiscalDocumentRepository.ts}` · `server/src/controllers/fiscalDocumentController.ts` · `server/src/routes/{dfe.ts, docs/nfe.paths.ts}` · testes |
| PR-A | `my-app/features/accounting/{AccountingView.tsx, components/**, lib/fiscalProfileForm.ts, lib/services/**}` · `my-app/public/locales/{pt,en}/accounting.json` |
| PR-B | `my-app/features/dashboard/category-views/finance/components/sales/SaleDetailPanel.tsx` · `my-app/features/accounting/components/dfe/**` · `my-app/features/accounting/lib/services/dfe.service.ts` · locales (`accounting.json`, `finance_view.json`) |
| PR-C | `my-app/features/accounting/components/dfe/cupom/**` · `my-app/package.json` e lockfile (F-BAL-3) · locales |
| PR-D | `my-app/features/accounting/components/dfe/**` · `lib/services/dfe.service.ts` · locales |

**Choke points (PAR-001):** `schema.prisma`, `routes/docs/*.paths.ts`, snapshot de shape dos DTOs (PR-0);
`accounting.json` pt/en, `AccountingView.tsx`, `my-app/package.json` (PR-A..D).
