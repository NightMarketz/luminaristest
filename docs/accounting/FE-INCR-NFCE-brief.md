# BRIEF FE-INCR-NFCE — telas de balcão da NFC-e

> **EMENDA-1 2026-12-16:** ver [`FE-INCR-NFCE-EMENDA-1-brief.md`](FE-INCR-NFCE-EMENDA-1-brief.md) — forks F-BAL-14..21 ratificados, itens a partir de BAL-35.
>
> Produzido por `sessao-planejamento` em 2026-12-01, sobre a branch `docs/brief-emissao-nativa-a1`
> (PR #1457; base `cdf5d36ec`). **Não contém código de aplicação.** Implementar exige `executa` do dono
> (ORCH-006). Forks `F-BAL-1..13` **ratificados pelo dono em 01/12/2026** (§4); isso decide o desenho, não autoriza código.
> Lacuna de origem: `L-20261128-224204-bf10` (D6 do [`BE-INCR-EMISSAO-NATIVA-A1`](BE-INCR-EMISSAO-NATIVA-A1-brief.md)).

## 0. Autorização e corte

Dono, chat, 2026-12-01: **"Sim, planejar a tela"**, em resposta a "Autoriza planejar agora o BRIEF das telas de
balcão da NFC-e?". Autoriza **planejar**; não é `executa`, não é merge.

**Leitura do corte (a sessão adotou; o dono pode alargar):** os botões oferecidos separavam "telas e consulta" de
"só as telas", e a resposta não escolheu. Este BRIEF cobre **só as telas** — item 2 da
[comparação](COMPARACAO-EMISSORES-2026-12-01.md) (linhas 1, 3, 4, 6, 7, 8, 12, 13, 15, 18, 19). Entram ainda:
a linha 2 (aviso de certificado vencendo; a tela só mostra o `diasParaVencer`, BAL-8) e a linha 11 (CPF), que
**não é do item 2**: veio como fork porque, sem ela, a venda acima do limite e sem cliente não tem saída na tela.
O caminho que muda o backend (F-BAL-8 (b)) foi ratificado em 01/12 (§4). Da linha 12, o **logo** no cupom foi
ratificado como PR próprio depois do PR-C (F-BAL-13 (b)), ainda **sem itens de checklist** (§8, PR-E). Fora:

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
| A view traz `status`, `serie`, `numero`, `chaveOuCodigo`, `authorizedAt`, `errors`, `pendencias`, `janela.cancelarAte` e `contingencia{dhCont, prazoTransmissao, qrCode, urlChave}` | V |
| `janela.cancelarAte` é `dhRecbto` + 30 min (ou o prazo do perfil) e sai **null** sem `dhRecbto` (`janelaEventos.ts`). O emissor nativo não devolve `dhRecbto` nem o número do protocolo (`SefazNfeEmissor.ts`): a NFC-e nativa fica sem prazo de cancelamento na tela e sem aviso de fora do prazo — `L-20261201-141225-9faa` | V (código lido, não executado) |
| `authorizedAt` é o relógio do servidor (`LifecycleService` ~1782), não a data de autorização da SEFAZ | V |
| A montagem de saída não grava `infAdFisco`, `infCpl` nem `vTotTrib` | V (busca de texto em `server/src`) |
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
| Quem emite a NFC-e tem o dever de imprimir o DANFE, salvo dispensa expressa | RICMS/SP art. 212-O §8º, item 6 |
| Se o adquirente concordar: (1-a) envio eletrônico do DANFE ou da chave; (1-b) consulta no sistema da **Nota Fiscal Paulista**; (2) DANFE resumido, sem itens | Portaria SRE 40/2024 art. 5º §1º; Aj. SINIEF 19/16 cl. 10ª §3º (1-a e 2) |
| A 1-b só vale com CPF/CNPJ informado, fora de contingência e com envio do DANFE ou da chave se o adquirente pedir | Portaria SRE 40/2024 art. 5º §2º |
| NFC-e só em venda a não contribuinte; adquirente inscrito no Cadastro de Contribuintes do ICMS (mesmo não contribuinte), órgão público ou quem pedir NF-e recebe **NF-e 55** | RICMS/SP art. 212-O §8º, itens 1 e 4 |
| Papel ≥ 56 mm, legível 6 meses, com código bidimensional e número do protocolo (dispensado em contingência) | Aj. 19/16 cl. 10ª §2º |
| Documento não fiscal ligado à NFC-e e entregue ao consumidor leva "NÃO É DOCUMENTO FISCAL" | cl. 10ª §4º |
| Cancelar: até 30 min da autorização **e só se a mercadoria não saiu** | cl. 15ª |
| Contingência off-line: considera-se emitida na impressão; uma via fica no estabelecimento até a autorização; transmitir até o 1º dia útil seguinte | cl. 11ª; Portaria art. 6º |
| Desde 05/10/2026, operação de varejista que permita aproveitamento de crédito de ICMS exige **NF-e 55** | Aj. SINIEF 23/26; Portaria art. 1º-A (SRE 53/26) |

**Pergunta L-NFCE-4, respondida:** a impressão pode ser dispensada com concordância, pelas saídas acima. Mostrar o
QR só na tela do operador não é nenhuma delas (I). O produto não envia nota (F-MCE-1): isso fecha a saída 1-a e deixa
em aberto a condição de envio da 1-b. Na V1 o cupom é **sempre impresso** (F-BAL-5 (a)). Não há dado oficial sobre o
que as lojas de SP mais fazem.

Do manual de QR Code, já transcrito
([`TRANSCRICAO-NFCe-QRCode-contingencia-2026-10-29`](fontes-oficiais/TRANSCRICAO-NFCe-QRCode-contingencia-2026-10-29.md)):
texto "Consulte pela Chave de Acesso em", a URL de consulta e a chave em 11 blocos de 4 (manual §3.1.4); QR ≥ 25×25 mm;
em contingência, "EMITIDA EM CONTINGÊNCIA".

O leiaute do papel, do mesmo manual:
[`TRANSCRICAO-DANFE-NFCe-leiaute-2026-12-01`](fontes-oficiais/TRANSCRICAO-DANFE-NFCe-leiaute-2026-12-01.md) (divisões I–IX,
papel, homologação, contingência).

**Carga tributária** (Lei 12.741/2012, art. 1º): informar é obrigatório na venda ao consumidor, no documento **ou** em
painel ou outro meio (art. 1º §2º; Decreto 8.264/2014, art. 4º) —
[dossiê](../../pesquisas-legais/lei-12741-cupom-nfce/relatorio.md). O cupom não é o único meio.

## 2. Checklist por PR

Marca de prova: **[real]** = verificável contra o servidor de hoje · **[mock]** = só vitest com o serviço
simulado até existirem os itens EN-4..13 do BRIEF do A1. Todos os itens de tela têm teste vitest colocado.

### PR-0 — contrato do cupom (backend; F-BAL-1 (a), F-BAL-2 (a), F-BAL-10 (a))

1. **BAL-1** [mock] Quando a NFC-e é autorizada, o documento passa a guardar o número do protocolo (`nProt`, coluna
   aditiva anulável, F-BAL-2) e a data de autorização da SEFAZ (`dhRecbto`, no campo que já alimenta `janela`,
   `nfseDhProc`); `authorizedAt` não serve. Hoje o emissor não devolve nenhum dos dois (§1.2): essa correção é a lacuna
   `L-20261201-141225-9faa`, com lugar natural no EN-11 do BRIEF do A1. O BAL-1 **depende** dela e não edita
   `SefazNfeEmissor.ts`.
2. **BAL-2** [real: 404/409; mock: conteúdo] `GET /api/nfe/dfe/documents/:id/cupom?unitId` devolve o modelo do
   §3.1. Rota → controller → service → repository, `canRead` na Policy, 404 para documento de outra unidade.
3. **BAL-3** [mock] O modelo sai **do `payloadJson` da tentativa corrente** (o que foi transmitido), não é
   recalculado da venda. `qrCode` e `urlChave` **não** estão no `infNFe`: saem do `contingenciaSuplJson` gravado,
   nunca regerados (a versão v2/v3 usada é fato registrado); `protocolo`, do que o BAL-1 gravou. Teste: editar o produto
   depois de emitir não muda o cupom.
4. **BAL-4** [mock] Só imprime documento NFC-e em status autorizado ou em contingência (F-BAL-11); outro status
   → 409 com código próprio; `kind` diferente de `NFCE` → 422. Autorizado **sem** protocolo gravado (hoje, todo documento
   nativo) → 409 com o motivo: não sai cupom autorizado sem protocolo (Aj. 19/16 cl. 10ª §2º).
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

10. **BAL-10** [real: motivo; mock: emissão] Na venda ainda não finalizada, com `porTipo.NFCE.enabled`, há a ação
    “Finalizar e emitir NFC-e” (F-BAL-6 (b)): a tela faz **duas chamadas** (finaliza, depois emite) e a falha na emissão
    não desfaz a venda. Na venda finalizada há “Emitir NFC-e” para repetir. Com a porta desligada, mostra o `reason` do
    status. O “finalizar” de hoje continua (A: venda de serviço não usa NFC-e).
11. **BAL-11** [real] Antes de emitir (no clique único, depois de finalizar — §6 item 6), a tela chama o preview e mostra os `faltantes` com o link para o cadastro
    que resolve; `ok:false` não deixa emitir.
12. **BAL-12** [mock] Estados `SENT`, `PROCESSING`, `AUTHORIZED`, `AUTHORIZED_DIVERGENT`, `REJECTED`, `DENIED`,
    `PENDING_SIGNATURE`, `CONTINGENCY`, `CANCELLED` têm rótulo (pt/en) e só as ações que o servidor aceita.
    `CANCEL_ANALYSIS` existe no enum geral (`FiscalDocumentDto.ts:187`) mas é da análise fiscal da NFS-e
    (e101103, `DfeEmissorPort.ts:263-267`; I: uma NFC-e não chega a ele) — sem ação nem rótulo próprio nesta tela.
13. **BAL-13** [mock] Rejeição mostra código e mensagem da SEFAZ e o botão "reenviar". Texto próprio de correção
    para as rejeições comuns **não entra** até haver lista com fonte (§6).
14. **BAL-14** [mock] Cancelar: mostra `janela.cancelarAte` quando vier; sem ele (hoje, na emissão nativa —
   `L-20261201-141225-9faa`) diz que o prazo não está disponível e **não** o calcula de `authorizedAt`. Pede
   justificativa de 15 a 255; confirmação
    obrigatória "a mercadoria não saiu" (cl. 15ª); mostra os 409 do servidor. A tela avisa que cancelar a nota
    **não** estorna a venda nem o razão e diz o que falta fazer. O cancelamento por substituição (110112) não ganha
    botão: não há rota de usuário para NFC-e (V: `substituir` é só NFS-e) e ele pertence ao fluxo de contingência no
    servidor (I); a tela só mostra o resultado.
15. **BAL-15** [real: manual; mock: demais] Ações em `FiscalDocumentsSection` deixam de depender de
    `partner === 'manual'` (F-BAL-7); o nome do arquivo usa o `kind`.
16. **BAL-16** [real] Venda finalizada sem cliente identificado acima do limite aparece como `faltante`; o operador
    informa o CPF no campo da emissão (BAL-34).

### PR-C — cupom e impressão

17. **BAL-17** [mock] O componente de cupom desenha **somente** o modelo do §3.1 deste BRIEF e os textos fixos que o manual manda
    (constantes em português, fora do i18n traduzível). Não calcula nem completa valor e não passa dinheiro,
    quantidade ou data por `Number()`/`Date`.
18. **BAL-18** [mock] Consulta e QR (manual §3.1.4, §3.1.5, §3.4): “Consulte pela Chave de Acesso em”, a URL, a chave em 11
    blocos de 4; QR ≥ 25×25 mm (22 mm de conteúdo + 3 mm de margem; acima disso, margem de 10%); o front desenha com
    `bwip-js` (F-BAL-3 (c); a versão de navegador se confere antes; se não servir, a pergunta volta ao dono), QR
    **centralizado** (F-BAL-12 (a)).
19. **BAL-19** [mock] Identificação (manual §3.1.7): número, série, data e hora de emissão; “Protocolo de autorização:” +
    número e a data e hora da autorização (`dhRecbto`). Em contingência o protocolo é suprimido. Depende do BAL-1.
20. **BAL-20** [mock] Imprimir e reimprimir pela impressão do navegador (F-BAL-4 (a)), largura configurável 58/80 mm, margens laterais ≥ 2 mm
    (manual §3.3: papel ≥ 56 mm); a folha de impressão não leva menu nem o resto da tela.
21. **BAL-21** [mock] Impressão é o padrão; **não há** opção de dispensar na V1 (F-BAL-5).
22. **BAL-22** [real] Comprovante não fiscal ligado a uma venda com NFC-e e entregue ao consumidor leva "NÃO É
    DOCUMENTO FISCAL". Hoje não há comprovante impresso no front (I) — o item vira guarda para quando houver.

Itens do leiaute, acrescentados depois (a numeração segue, sem renumerar o PR-D):

26. **BAL-26** [mock] Cabeçalho (manual §3.1.1): CNPJ `99.999.999/9999-99` ou CPF `999.999.999-99`, razão social, endereço
    sem o país e “Documento Auxiliar da Nota Fiscal de Consumidor Eletrônica”. A inscrição estadual não está na lista.
27. **BAL-27** [mock] Itens (manual §3.1.2): Código, Descrição, Qtde, Un, Valor unit., Valor total; vírgula decimal e ponto de
    milhar; `qCom` (até 4 casas) e `vUnCom` (até 10) sem arredondar.
28. **BAL-28** [mock] Totais e pagamento (manual §3.1.3): “Qtde. Total de Itens” (itens distintos), “Valor Total R$”;
    acréscimos e desconto só se existirem, e então “Valor a Pagar R$”; uma linha por forma de pagamento, com o nome do
    `tPag` e o valor; o troco do XML (`vTroco`), que o manual trata como obrigatório.
29. **BAL-29** [mock] Consumidor (manual §3.1.6): “CONSUMIDOR CNPJ:”, “CONSUMIDOR CPF:” ou “CONSUMIDOR Id. Estrangeiro:”, com
    nome e endereço quando estiverem no XML (obrigatórios na entrega em domicílio); sem destinatário no XML,
    “CONSUMIDOR NÃO IDENTIFICADO”.
30. **BAL-30** [mock] Horas (manual §3.1.7): imprime a data e a hora de relógio **como escritas** no XML (o deslocamento viaja no campo,
    não vai ao papel), sem usar o fuso do navegador. (I: o manual manda converter para o horário local supondo UTC; o `dhEmi` do produto já é −03:00.)
31. **BAL-31** [mock] Homologação (manual §3.1.8): “EMITIDA EM AMBIENTE DE HOMOLOGAÇÃO – SEM VALOR FISCAL”, centralizado e em
    caixa alta. É o primeiro ambiente em que o cupom vai rodar.
32. **BAL-32** [mock] Contingência (manual §3.1.8): “EMITIDA EM CONTINGÊNCIA” / “Pendente de autorização”, em duas linhas e em
    destaque, abaixo do cabeçalho **e** abaixo da identificação da nota.
33. **BAL-33** [mock] Mensagens (manual §3.1.8, §3.1.9): `infAdFisco` na área fiscal e `infCpl` na do contribuinte, quando
    estiverem no XML. A tela não calcula a carga tributária; a montagem hoje não a grava (`L-20261201-141225-f7a2`).

### PR-D — contingência e inutilização

23. **BAL-23** [real] Contingência: indicador com `origem` (automática/manual) e `dhCont`; ligar exige `xJust`
    15-256; desligar não aceita `xJust`.
24. **BAL-24** [mock] Documento em contingência mostra o prazo de transmissão e destaca o vencido (só na tela); a
    impressão oferece a **segunda via**, com “Via do Estabelecimento” ao lado da data e hora de emissão (manual §3.1.8;
    Aj. 19/16 cl. 11ª).
25. **BAL-25** [real] Inutilização: lista os pendentes (número, série, motivo/status, `avisos`, `presuncao`);
    registrar pede faixa e justificativa, com confirmação, e **mostra os avisos antes** de enviar (E3-2 (a)).

### PR do CPF na emissão (backend, antes do PR-B; F-BAL-8 (b))

34. **BAL-34** [real: 400 e preview; mock: emissão] `preview` e emissão aceitam `consumidor.cpf` (§3.3); CPF com dígito
    verificador inválido → 400; `kind` diferente de `NFCE` → 400. O CPF informado vira o destinatário. O campo na tela
    é do BAL-16.

**Gates que o diff aciona:** paridade i18n pt/en em `accounting.json` (e `finance_view` no detalhe da venda;
namespace novo entra no mesmo PR; os textos fixos do cupom ficam fora, BAL-17); `tsc` do server e do my-app; telas atrás de `withAuth` verificadas contra
build de produção; `npm run check:arch`.

**Runbook (não é item de checklist):** imprimir em impressora térmica real de 58 e 80 mm e ler o QR com um
celular. É conferência humana, segue o `RUNBOOK-FORMAT.md`.

## 3. Contratos esboçados

### 3.1 Modelo do cupom (PR-0, F-BAL-1 (a))

Os nomes abaixo são esboço.

```ts
// GET /api/nfe/dfe/documents/:id/cupom?unitId=…
const CupomNfceSchema = z.object({
  documentId: z.string(),
  ambiente: z.enum(['producao', 'homologacao']),
  situacao: z.enum(['AUTORIZADA', 'CONTINGENCIA']),
  emitente: z.object({                      // um de cnpj/cpf
    cnpj: z.string().nullable(), cpf: z.string().nullable(), razaoSocial: z.string(), endereco: z.string(),
  }).strict(),
  serie: z.number().int(),
  numero: z.string(),                       // BigInt como texto
  emitidaEm: z.string(),                    // dhEmi, com o deslocamento
  itens: z.array(z.object({
    codigo: z.string(), descricao: z.string(), quantidade: z.string(), unidade: z.string(),
    valorUnitario: z.string(), valorTotal: z.string(),
  }).strict()),
  totais: z.object({
    qtdeItens: z.number().int(),
    valorTotal: z.string(),
    acrescimos: z.string().nullable(),
    desconto: z.string().nullable(),
    valorAPagar: z.string().nullable(),
  }).strict(),
  pagamentos: z.array(z.object({ tPag: z.string(), rotulo: z.string(), valor: z.string() }).strict()),
  troco: z.string().nullable(),
  consumidor: z.object({
    tipo: z.enum(['CNPJ', 'CPF', 'ESTRANGEIRO']),
    documento: z.string(), nome: z.string().nullable(), endereco: z.string().nullable(),
  }).strict().nullable(),                   // null → “CONSUMIDOR NÃO IDENTIFICADO”
  mensagemFiscal: z.string().nullable(),        // infAdFisco
  mensagemContribuinte: z.string().nullable(),  // infCpl
  chave: z.string().length(44),
  urlChave: z.string(),
  qrCode: z.string(),
  protocolo: z.object({ numero: z.string(), autorizadaEm: z.string() /* dhRecbto */ }).strict().nullable(), // null só em CONTINGENCIA (autorizado sem protocolo não gera cupom, BAL-4)
}).strict();
```

Valores como string decimal, do jeito que estão no payload — sem conversão por `float`. Somas, quando houver, são do
backend.

| Campo | De onde (a conferir no PR-0) |
|---|---|
| `totais.qtdeItens` | contagem das linhas de item (I: o manual diz “itens distintos”) |
| `totais.valorTotal` | `ICMSTot.vProd` (I: o manual não cita tag) |
| `totais.acrescimos` | `vFrete` + `vSeg` + `vOutro`; null se zero |
| `totais.desconto` | `vDesc`; null se zero |
| `totais.valorAPagar` | `vNF`, só quando há acréscimo ou desconto |

Acréscimos e desconto saem em linhas separadas (I: leitura do título combinado do manual; as figuras separam).

### 3.2 Contratos existentes que a tela consome (sem mudança)

`GET /status`, `POST /preview`, `POST /documents`, `GET /documents`, `consultar`, `reenviar`, `cancelar`,
`POST /inutilizacoes`, `GET /inutilizacoes/pendentes`, certificado (accounting.ts:292-294), CSC (:307-309),
contingência (:311-312), perfil fiscal (:461-462), cadastro fiscal do produto (:469-472).

### 3.3 CPF na emissão (F-BAL-8 (b), BAL-34)

`EmitDfe`/`PreviewDfe` ganham `consumidor?: { cpf: string }` `.strict()`, aceito só para `kind:'NFCE'`
(para os outros, 400 — parâmetro não se aceita e ignora). A montagem usa o CPF informado como destinatário.

## 4. Forks — ratificados pelo dono (chat, 2026-12-01)

Respondidos por questionário na sessão. Ratificar decide o desenho; **não é `executa`** nem merge. No F-BAL-5 o dono
pediu antes: “Pesquisa qual o padrão em sp” (resultado em §1.3); depois escolheu. As opções oferecidas nessa segunda
volta foram: sempre impresso; dispensa pela Nota Fiscal Paulista; cupom resumido; planejar o envio já. Os caminhos
(b) e (c) do F-BAL-5 na tabela (mostrar QR/chave) não correspondem a nenhuma saída da lei (I).

| Fork | Pergunta | Caminhos | Recomendação | Decisão e resposta do dono |
|---|---|---|---|---|
| **F-BAL-1** | De onde vêm os dados do cupom | (a) rota nova devolve o modelo pronto, do payload transmitido; (b) o front lê o XML anexado (não existe em homologação, é assíncrono, parsing de formato legal no front); (c) o front monta da venda (pode divergir do que foi autorizado); (d) o backend desenha o DANFE (**reabre** F-NFCE-E1-6 e F-DANFE-2) | **(a)**. Alarga o "dados" do F-NFCE-E1-6 (b) sem tirar o desenho do front | **(a)** — “Ratifico as quatro (Recomendado)” |
| **F-BAL-2** | Onde guardar o protocolo | (a) coluna nova anulável; (b) dentro de `contingenciaSuplJson` (nome enganoso); (c) ler do XML (não há em homologação) | **(a)** | **(a)** — “Ratifico as quatro (Recomendado)” |
| **F-BAL-3** | Quem desenha o QR | (a) servidor devolve SVG (parte do desenho volta ao backend); (b) biblioteca nova de QR no front; (c) `bwip-js` no `my-app` — a mesma que o `server` já usa (F-DANFE-4 (b)), com o front desenhando | **(c)**. A versão de navegador da biblioteca **não foi conferida**; se não servir, (b) | **(c)** — “Ratifico as cinco (Recomendado)” |
| **F-BAL-4** | Como imprimir | (a) impressão do navegador com CSS de bobina (abre o diálogo); (b) agente local ESC/POS (é o assinador, **estacionado**); (c) PDF no servidor (reabre) | **(a)**. Impressão sem diálogo fica para quando o F-NE-1 mudar | **(a)** — “Ratifico as cinco (Recomendado)” |
| **F-BAL-5** | Entrega sem papel | (a) só impresso na V1; (b) "consumidor aceitou não imprimir", mostrando QR/chave; (c) (b) com registro do aceite; (d) impresso resumido, sem itens | **(a)**. Imprimir sempre cumpre a lei (§1.3). Sem papel pede concordância; a saída 1-a depende de envio (fora do produto, F-MCE-1) e a 1-b exige envio se o cliente pedir. Sem papel é etapa seguinte declarada (§7) | **(a)** — “Sempre impresso (Recomendado)” |
| **F-BAL-6** | Quando emitir | (a) botão separado após finalizar (espelha a NFS-e); (b) "Finalizar e emitir NFC-e" no mesmo clique, mantendo o botão para repetir; (c) emissão automática no backend ao finalizar (cruza módulos e mistura atomicidade) | **(b)**: duas chamadas feitas pela tela; falha na emissão não desfaz a venda. O comportamento do concorrente é inferido (I, linha 8) | **(b)** — “No mesmo clique (Recomendado)” |
| **F-BAL-7** | Ações para emissor não manual | (a) a seção existente mostra as ações pelo status e pelas `capabilities`; (b) seção própria para NFC-e | **(a)** — reuso; (b) duplica a seção | **(a)** — “Ratifico as cinco (Recomendado)” |
| **F-BAL-8** | CPF na hora | (a) só o cliente vinculado na criação da venda (venda acima do limite sem cliente fica sem saída na tela); (b) campo de CPF na emissão (§3.3, item novo de backend); (c) permitir vincular cliente depois (muda o módulo de vendas) | **(b)**, em PR de backend próprio. É o que os emissores reais oferecem (I para o momento da digitação) | **(b)** — “Campo na emissão (Recomendado)” |
| **F-BAL-9** | Branch | (a) `integration/nfce-balcao` própria, PR-0 direto na `main`; (b) dentro de `integration/emissao-nativa-a1` | **(a)**: as telas não dependem do certificado para entrar | **(a)** — “Ratifico as cinco (Recomendado)” |
| **F-BAL-10** | PR-0 é deste BRIEF? | (a) sim; (b) vira `BE-INCR` separado | **(a)**: são um modelo de leitura e uma coluna | **(a)** — “Ratifico as quatro (Recomendado)” |
| **F-BAL-11** | Quais status imprimem | (a) `AUTHORIZED` e `CONTINGENCY`; (b) também `AUTHORIZED_DIVERGENT` | **(a)**: no divergente, o payload local pode não ser o que a SEFAZ autorizou; a tela mostra o alerta | **(a)** — “Ratifico as quatro (Recomendado)” |
| **F-BAL-12** | Posição do QR (manual §3.1.5 admite as duas) | (a) centralizado, abaixo do consumidor e da identificação; (b) na lateral, ao lado deles | **(a)**: em 58 mm, um QR de 25 mm ao lado deixa uns 29 mm para o texto (I: conta de largura, não impresso) | **(a)** — “Ratifico as cinco (Recomendado)” |
| **F-BAL-13** | Logo no cupom (manual §3.1.1: a critério do emissor) | (a) sem logo na V1; (b) cadastro de logo da empresa em PR próprio, depois do PR-C (item novo de backend) | **(b)**: o alvo é paridade com os emissores reais (comparação, linha 12); por ser opcional, não segura o PR-C | **(b)** — “Em PR depois (Recomendado)” |

## 5. Pendências de validação externa

| Quem | Pergunta |
|---|---|
| Contador | Adquirente inscrito no ICMS já recebe NF-e (RICMS/SP art. 212-O §8º item 4; `L-20261201-143932-6670`). O Aj. SINIEF 23/26 (“operação que permita aproveitamento de crédito do ICMS”) alcança mais alguém num salão no Simples? **Até a resposta, a tela não oferece nem bloqueia nada sobre isso.** |
| Contador (etapa sem papel) | “No balcão em SP, posso deixar de imprimir a NFC-e com CPF, para consulta na Nota Fiscal Paulista, se o meu sistema não envia o DANFE nem a chave?” Não trava a V1. |
| Contador | Em contingência off-line, o envio eletrônico com concordância substitui a impressão? Enquanto não houver resposta: imprimir sempre. |
| Dono / 1º cliente | O balcão tem impressora térmica? Qual largura? Com a V1 só impressa, sem impressora comum ou térmica não há como entregar. |
| Pesquisa | SP aceita cancelamento depois dos 30 minutos (cl. 15ª §6º)? Não pesquisado. |
| Pesquisa | O que o manual deixa "a critério da UF" (`xMsg`, acréscimo/desconto por item, dispensa da segunda via, limite menor para identificar o consumidor): o que SP definiu? Não pesquisado; nenhum item acima depende disso. |
| Dono / 1º cliente | Enquanto a nota não leva a carga tributária (`L-20261201-141225-f7a2`), haverá painel ou outro meio no estabelecimento (Lei 12.741, art. 1º §2º)? |
| Gate humano | A homologação SEFAZ com o A1 de teste prova emissão, contingência, cancelamento e inutilização (H-NE-1/2 do BRIEF do A1). Tela verde com mock **não** prova isso. |

## 6. Insumos ausentes

1. **Manual do DANFE NFC-e: obtido** em 01/12/2026 ("Sim, pode baixar"), mesmo sha256 do D01 de 29/10; leiaute
   transcrito em [`TRANSCRICAO-DANFE-NFCe-leiaute-2026-12-01`](fontes-oficiais/TRANSCRICAO-DANFE-NFCe-leiaute-2026-12-01.md).
   O PDF não entra no repo.
2. XMLs reais de NFC-e de um cliente (comparação §6.2) — dado do cliente, pede autorização, não entra no repo.
3. Lista com fonte das rejeições mais comuns e o texto de correção (linha 15).
4. O que o preview de NFC-e faz com venda que mistura produto e serviço, e se a montagem exige certificado/CSC —
   não verificado; conferir no PR-B antes de escrever o BAL-11.
5. **Respondido:** o `protNFe` é lido em `SefazNfeEmissor.autorizado()` e o protocolo não é devolvido ao
   `LifecycleService` (§1.2).
6. Se o preview aceita venda ainda não finalizada (não conferido): define se o BAL-11 pode rodar antes de finalizar.
7. Como o `reenviar` remonta o payload: se for da venda, o CPF digitado no BAL-34 se perde. Conferir antes do BAL-34.

## 7. Achados fora de escopo

- A NFC-e/NF-e nativa não guarda protocolo nem `dhRecbto`: sem prazo de cancelamento — `L-20261201-141225-9faa`
  (BAL-1, 14 e 19 dependem).
- A nota de saída não leva a carga tributária aproximada da Lei 12.741 — `L-20261201-141225-f7a2`.
- No acervo `ctresb/leis`, o arquivo do Decreto 8.264/2014 traz o corpo da MP 649 — `L-20261201-141227-fa18`.
- O Ajuste SINIEF 23/26 (NF-e 55 no lugar da NFC-e) não é tratado na montagem — `L-20261201-134708-4caa`.
- A pergunta L-NFCE-4 passou a ter resposta com fonte, e os documentos que a deixam aberta
  (`BE-INCR-NFCE-EMENDA-1-brief.md`, `PERGUNTAS-DE-LEI-2026-10-10.md`) não foram atualizados — `L-20261201-134710-a9c0`.
- A NFC-e para cliente com CNPJ sai com `indIEDest = 9` sem saber se há inscrição no ICMS (`nfeMontagem.ts`) —
  `L-20261201-143932-6670`.
- Etapa seguinte do F-BAL-5, NFC-e sem papel (Nota Fiscal Paulista e/ou envio) — `L-20261201-144553-5214`.
- Tela de emissão de NF-e 55 (o DANFE já existe no servidor): fora do corte.
- A nota do nó X10a ainda carrega o `executa` de 07/11 do assinador, estacionado pelo F-NE-1 — vale conferir antes
  de qualquer roteamento automático.

## 8. Plano de execução por fatias

| Fatia | Conteúdo | Depende de | Valor sem o A1 |
|---|---|---|---|
| PR-0 | BAL-1..5 | `L-20261201-141225-9faa` (ou EN-11) | contrato; prova só com resposta simulada |
| PR-CPF | BAL-34 (§3.3), backend | §6 item 7 | médio: preview e 400 funcionam hoje |
| PR-A | BAL-6..9 | — | **alto**: o emitente passa a ser configurável pela tela |
| PR-B | BAL-10..16 | PR-A, PR-CPF | médio: preview e faltantes funcionam hoje |
| PR-C | BAL-17..22, 26..33 | PR-0 | baixo até haver autorização |
| PR-D | BAL-23..25 | PR-B | médio: configuração e lista funcionam hoje |
| PR-E | logo da empresa no cupom (F-BAL-13 (b)) | PR-C; **detalhar antes** (onde guardar a imagem, formato, tamanho, itens) | — |

Branch (F-BAL-9 (a)): `integration/nfce-balcao` própria; o PR-0 vai direto para a `main`.

PR-A não depende de outra fatia e pode ser o primeiro `executa`.

**Colisões com PRs abertos:** #1410 edita `FiscalDocumentsSection.tsx`, `dfe.service.ts` e os locales (PR-B);
#1412 edita `schema.prisma` (PR-0) e
`SefazNfeEmissor.ts` (a correção da `L-20261201-141225-9faa`). Quem entrar depois rebaseia. O PR-A do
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
5. **Duas primeiras linhas:** planejado e com os 13 forks ratificados, mas não autorizado a implementar; a NFC-e nativa hoje
   não guarda o protocolo nem a hora da autorização, e o cupom depende disso.

## Write-set

| PR | Arquivos |
|---|---|
| PR-0 | `server/prisma/schema.prisma` + migração · `server/src/features/accounting/{services/FiscalDocumentLifecycleService.ts, services/FiscalDocumentEmissionService.ts, dtos/FiscalDocumentDto.ts, models/cupomNfce.ts, repositories/*FiscalDocumentRepository.ts}` · `server/src/controllers/fiscalDocumentController.ts` · `server/src/routes/{dfe.ts, docs/nfe.paths.ts}` · testes |
| PR-CPF | `server/src/features/accounting/{dtos/FiscalDocumentDto.ts, services/FiscalDocumentEmissionService.ts, models/nfeMontagem.ts}` · `server/src/controllers/fiscalDocumentController.ts` · `server/src/routes/docs/nfe.paths.ts` · testes e snapshot de shape |
| PR-A | `my-app/features/accounting/{AccountingView.tsx, components/**, lib/{companyFiscalProfileForm,fiscalProfileForm}.ts}` · `my-app/lib/services/**` · `my-app/public/locales/{pt,en}/accounting.json` |
| PR-B | `my-app/features/dashboard/category-views/finance/components/sales/SaleDetailPanel.tsx` · `my-app/features/accounting/components/dfe/**` · `my-app/lib/services/dfe.service.ts` · locales (`accounting.json`, `finance_view.json`) |
| PR-C | `my-app/features/accounting/components/dfe/cupom/**` · `my-app/package.json` e lockfile (F-BAL-3) · locales |
| PR-D | `my-app/features/accounting/components/dfe/**` · `my-app/lib/services/dfe.service.ts` · locales |
| PR-E | a definir no detalhamento |

**Choke points (PAR-001):** `schema.prisma`, `routes/docs/*.paths.ts`, snapshot de shape dos DTOs (PR-0);
`accounting.json` pt/en, `AccountingView.tsx`, `my-app/package.json` (PR-A..D).

## Critérios de aceite (DoR)

1. **Dada** uma venda não finalizada com `porTipo.NFCE.enabled`, **quando** o operador usa "Finalizar e emitir NFC-e",
   **então** a tela faz duas chamadas (finaliza, depois emite), a falha na emissão não desfaz a venda e a venda
   finalizada oferece "Emitir NFC-e" para repetir (BAL-10; F-BAL-6 b) — *Verificação:* `vitest`
2. **Dada** uma venda finalizada cujo preview devolve `ok:false`, **quando** o operador tenta emitir, **então** a tela
   mostra os `faltantes` com o link para o cadastro que resolve e não deixa emitir (BAL-11) — *Verificação:* `vitest`
3. **Dada** uma NFC-e autorizada com protocolo gravado, **quando** o produto é editado e o cupom é pedido, **então** o
   modelo continua o do `payloadJson` da tentativa transmitida (BAL-3; F-BAL-1 a) —
   *Verificação:* `*.integration.test.ts`
4. **Dado** um pedido de cupom que não pode gerar cupom, **quando** a rota é chamada, **então** responde: 404 para
   documento de outra unidade, 422 para `kind` diferente de `NFCE`, 409 para status fora de autorizado ou contingência
   e 409 para autorizado sem protocolo (BAL-2; BAL-4; F-BAL-11 a) — *Verificação:* `*.integration.test.ts`
5. **Dado** `consumidor.cpf` com dígito verificador inválido, ou enviado com `kind` diferente de `NFCE`, **quando** o
   preview ou a emissão é chamado, **então** a resposta é 400 (BAL-34; §3.3) — *Verificação:* `*.integration.test.ts`
6. **Dada** uma NFC-e sem `janela.cancelarAte`, **quando** o operador vai cancelar, **então** a tela diz que o prazo não
   está disponível sem calculá-lo de `authorizedAt`, pede justificativa de 15 a 255, exige a confirmação "a mercadoria
   não saiu" e avisa que cancelar a nota não estorna a venda nem o razão (BAL-14) — *Verificação:* `vitest`
- [ ] O cupom é impresso e reimpresso pela impressão do navegador, sem menu nem o resto da tela, e não há opção de
  dispensar a impressão (BAL-20; BAL-21; F-BAL-4 a; F-BAL-5 a) — *Verificação:* `vitest`
- [ ] A senha do certificado não fica em estado persistente nem em log, e o CSC gravado nunca é reexibido (BAL-8;
  BAL-9) — *Verificação:* `vitest`
- [ ] **Não funcional:** no cupom, QR de pelo menos 25×25 mm, largura configurável de 58 ou 80 mm e margens laterais
  ≥ 2 mm (BAL-18; BAL-20) — *Verificação:* `vitest`; impressão real e leitura do QR por `runbook-tela` (§2)

## Fora de escopo

- Lista com filtro de período e tipo e XML em lote (§0; `L-20261201-124754-1432`).
- Número inicial por série (`L-20261201-124751-4b98`) e consulta de status da SEFAZ (`L-20261201-124755-48d7`) (§0).
- Mais de uma forma de pagamento e troco na venda (§0; `L-20261201-124752-5ad3`).
- Envio da nota ao cliente (F-MCE-1) e NFC-e sem papel (F-BAL-5 a; §7).
- Tela de emissão de NF-e 55 e de NFS-e (§0).
- Assinador no caixa e impressão sem diálogo (F-NE-1; F-BAL-4).
- Texto próprio de correção das rejeições, até haver lista com fonte (BAL-13).
- Botão de cancelamento por substituição 110112 (BAL-14).
- Cálculo da carga tributária na tela (BAL-33; `L-20261201-141225-f7a2`).
- Oferta ou bloqueio ligado ao Ajuste SINIEF 23/26, até a resposta do contador (§5).
- Logo no cupom (PR-E): PR próprio depois do PR-C, ainda sem itens de checklist; estes critérios não o cobrem
  (F-BAL-13 b; §8).
