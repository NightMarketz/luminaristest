# ADR-INCR-DFE-EMISSAO-PARCEIRO — Documento fiscal de saída (NFS-e nacional / NF-e) montado até a borda e entregue a um parceiro emissor por API

- **Data:** 2026-09-08
- **Status:** **Accepted 2026-09-08 — forks F-DFE-1..11 RATIFICADOS fork a fork pelo dono (§10; 4 contra a
  recomendação: F-DFE-1, 5, 7, 8).** Implementação continua condicionada ao parceiro contratado (D5) e ao
  manual da NFS-e nacional (gate 1 do parecer). **R4 ratificado 2026-09-08** (BYOK — §3 D2). **NENHUM código escrito.**
  **EMENDA 2026-09-27 (§11):** D5 = Focus NFe (dono, 26/09); só parceiro BYOK — Emissor Nacional por API e SEFAZ
  direto fora; o `FileEmissor` evolui para **modo manual** (ficha + retorno pelo XML autorizado); **releitura**
  XML × DPS em todo adaptador.
- **Autores:** orquestrador (esta sessão) + parecer do `luminaris-accounting-architect` **anexado 2026-09-08**
  ([PARECER-ARCHITECT-ADR-INCR-DFE-EMISSAO-PARCEIRO.md](PARECER-ARCHITECT-ADR-INCR-DFE-EMISSAO-PARCEIRO.md):
  "apto a ratificação com 6 ajustes e 3 forks novos" — ajustes aplicados na §9; forks F-DFE-9..11 na §9.3).
- **Autorização (ORCH-006):** cédula de módulos 2026-09-03 **F-M7 → (d)**, palavras do dono: *"chegar até
  a ponta da emissão para poder exportar e enviar a um parceiro emissor via API"*; master map §5 linha
  "Emissão de DF-e via parceiro emissor (API)" ⚫→⏳ "autorizado a abrir ADR"; cédula E.3 **X10**; plano
  rodada 6 (*"escreve o ADR da emissão via parceiro"*, dono 2026-09-07 "dispara a próxima sessão…").
- **Nó do master map:** §5 "Emissão de DF-e via parceiro emissor (API)"; §7.1 fiscal nó **13** (0/1).
  Grafo: **X10** (depende de X6b ✅ #280, **D5** parceiro + certificado, **R4** ✅). Gera **D7** (vigilância
  PNCT até 31/12/2026).
- **Supersedes:** none · **Related:** `ADR-INCR-NFE-fiscal-ingestion` (a NF-e **de entrada**; F-NFE3 já
  nomeou `FiscalDocument` como "a casa se a volumetria crescer" — este ADR é essa casa, para o documento
  **de saída**), `ADR-INCR8-source-document-provenance` (o retorno autorizado vira `SourceDocument`),
  `ADR-M2-deploy-topology` (BYOK por env, 1 instância por cliente — molde da credencial), `ADR-INCR-NFE
  §10`/cédula integração (lição F-I2: leiaute entendido ≠ leiaute real), `BE-INCR-CNPJ-ALFA` (#280: CNPJ
  alfanumérico no emitente/tomador), `ADR-INCR-SPED-ECF-FASE3` (F-M8: "atende Lucro Real trimestral" —
  mesma técnica de declarar restrição de qualificação, ver F-DFE-8).

## TLDR (2 linhas)

O Luminaris **não emite**: monta o documento fiscal de saída completo (DPS da NFS-e nacional; NF-e 55 de
venda na fase 2) a partir da venda finalizada e do **perfil fiscal** da unidade/serviço, e o entrega a um
**parceiro emissor** por HTTP através de uma **porta** (`DfeEmissorPort`) com adaptador por parceiro;
certificado, autorização, contingência e rejeição ficam no parceiro. O retorno autorizado vira
`SourceDocument` + anexo do lançamento da venda (reuso do seam NFE-X); nada é relançado.

## 1. Contexto e objetivo

1. **Prazo legal** — Ato Conjunto RFB/CGIBS nº 4/2026 (PDF oficial lido em 2026-09-07,
   `luminaris-gates\Ato_Conjunto_RFB_CGIBS_4_2026.pdf`): NF-e 55 obrigatória para fatos geradores desde
   **03/08/2026** (art. 1º I); para o sujeito passivo de IBS/CBS **não contribuinte de ICMS**, a NF-e começa
   em **01/12/2026** (§ 4º); **NFS-e** para serviços sujeitos ao ISS **não** enquadrados nas alíneas a–c:
   **01/10/2026** (III d) — é onde cai o salão (serviços de beleza, lista anexa à LC 116/2003, subitens 6.01/
   6.02 [fonte: secundária, confirmar no pedido ao contador]); **optantes do Simples Nacional: 01/01/2027**
   (§ 1º). Art. 2º prometeu o programa de conformidade → **Ato nº 5/2026, PNCT 2026** (cédula item 10):
   enquadramento automático, correção de inconsistências até 31/12/2026, contador indicado recebe as
   inconsistências.
2. **NFS-e nacional** — modelo unificado com **DPS** (Declaração de Prestação de Serviço) no lugar do RPS,
   **ADN** (Ambiente de Dados Nacional) como repositório, emissão pelo Emissor Nacional (web ou API) e
   grupos **IBS/CBS** (`cClassTrib`) no leiaute [fontes secundárias convergentes — TecnoSpeed, Notaas, CRC-MA
   (suspensão da API atual do DANFSe em 07/2026); **primária pendente**: manual de integração NFS-e nacional
   e NT 004 v2.00, a baixar como fez com o Manual ECF].
3. **O produto** (F-Z0, cédula de módulos): *"substituir completamente todo o processo manual de contabilidade
   … e enviar até a ponta para API de emissão de nota fiscal"*. A camada zero diz que a escrituração nasce
   aqui; a emissão do documento fiscal é a **ponta de saída** dessa cadeia. O dono descartou emitir
   diretamente (certificado A1/A3, série, contingência, rejeições = "outro produto dentro do produto") e
   escolheu **(d)**: montar até a borda e entregar a um parceiro.
4. **Objetivo deste ADR:** fixar (a) o modelo do documento de saída como entidade **Prisma first-class**,
   (b) a porta/adaptador do parceiro, (c) onde vive a credencial (R4), (d) como o resultado entra no razão,
   (e) os forks que o dono ratifica antes do BRIEF. **Não** escolhe o parceiro (dado externo D5).

## 2. Evidência de código (CBM-001 — confirmado por leitura em `origin/main` `af35bfc9`)

| Fato | Onde | Consequência |
|---|---|---|
| NF-e **de entrada** já existe: parser puro, import de compra, cruzamento de venda, preview | `server/src/routes/nfe.ts` (3 POSTs), `lib/nfe.ts`, `NfeImportService`, `NfeSaleReconciliationService`, `NfePreviewService` | a saída **não** reusa o parser (é o sentido inverso), mas reusa o **vocabulário** (`chaveAcesso`, `SourceDocument.externalRef`) e o seam de anexo |
| Seam de proveniência em lançamento já postado | `PostingService.attachSourceDocument` (NFE-X #228), usado por `NfeSaleReconciliationService.ts:64-100` | o documento **autorizado** entra no razão pelo mesmo caminho: 1 `SourceDocument` no lançamento `sale.finalized` da venda |
| `SourceDocument` (sourceType, externalRef, documentDate, attachmentId, rawJson) e `DocumentAttachment` (sha256, storageKey, mimeType) | `schema.prisma:761-783`, `:566-582` | XML/PDF devolvidos pelo parceiro cabem em `DocumentAttachment`; o `externalRef` humano = chave/número da NFS-e |
| Porta de integração já é padrão da casa | `sync/AccountingSyncPort.ts` (application-level port, invocada pós-commit por controller, nunca de dentro do motor DynamicTable) | `DfeEmissorPort` segue o mesmo desenho: interface + adaptadores, chamada de serviço/controller, jamais de plugin |
| **Não existe** `FiscalDocument`, nem SDK de parceiro, nem campo fiscal de serviço | grep `FiscalDocument|nfse|NFSe|DPS` em `server/src` → 0; `package.json` sem dep de emissor | tudo é novo; F-NFE3 do ADR-NFE já reservou o nome `FiscalDocument` |
| Dados da **unidade** (emitente) | preset `modules/core/UnitsModule.ts`: `name, cnpj, address, managerId, type` | **faltam** IM, CNAE, regime, código do município (IBGE), série/numeração — vão para o **perfil fiscal** (D5/F-DFE-6) |
| Dados do **serviço** | preset `modules/service/ServiceModule.ts`: `category` (+ campos base) | **faltam** item da lista LC 116, código NBS, alíquota ISS/retenção, `cClassTrib` IBS/CBS |
| Dados do **cliente/tomador** | `CustomerModule.ts` expõe métricas (`firstSaleAt…`); documento (CPF/CNPJ) e endereço **não confirmados** no preset | tomador é opcional na NFS-e para PF sem identificação [secundária]; se exigido, entra no perfil/cadastro — fork F-DFE-6 |
| Venda + itens | `SalesModule.ts` (`paymentTermDays, simpleCustomerName, revenueSource, paidAt, paymentReference, paidWithPackageId…`), `SalesItemsMixed.ts` (produto **ou** serviço por item) | a DPS nasce de `sale.status='Finalized'` + itens de serviço; itens de **produto** vão para a NF-e 55 (fase 2) |
| Ponte contábil da venda | `AccountingSyncPort.ts:118-121` (`sale.finalized` → receita) | a emissão **não** posta nada: receita já reconhecida; o documento é proveniência, não fato contábil novo (mesma regra do D2b do ADR-NFE) |
| BYOK por env, 1 instância por cliente | `ADR-M2` §3, `docker-compose.yml`, `OpenAIService.ts:99` | molde da credencial (D2): segredo por env da instância, sem KMS |
| CNPJ alfanumérico | `lib/cnpj.ts` (#280) | emitente e tomador validam pelo mesmo regex/DV; a chave de acesso da NF-e 55 de saída também |

## 3. As decisões fixadas (D1–D8)

### D1 — O Luminaris monta; o parceiro emite (F-M7 → d)
O sistema produz o documento **completo e validado localmente** (schema Zod do DPS/NF-e de saída
transcrito do manual — lição I052: nunca de memória) e o entrega ao parceiro. Certificado digital,
assinatura, comunicação com o Emissor Nacional/SEFAZ, contingência, numeração oficial, cancelamento junto
ao fisco e o DANFSe/DANFE ficam no parceiro. **Consequência:** o Luminaris nunca guarda certificado A1/A3.

### D2 — Credencial do parceiro: BYOK por tenant, **por env da instância** (R4 ✅ 2026-09-08)
Cada cliente contrata o parceiro e traz a própria chave. Como a topologia é **1 instância por cliente**
(ADR-M2), a chave vive em **env da instância** (`DFE_PARTNER=<adapter>`, `DFE_PARTNER_API_KEY`,
`DFE_PARTNER_ENV=producao|homologacao`), exatamente como `OPENAI_API_KEY` — zero migração, zero cifra em
repouso nova. ~~Uma chave serve **N unidades** (CNPJs) da mesma instância: o adaptador envia o CNPJ do
emitente por documento (os parceiros do mercado aceitam N empresas sob uma conta) [secundária].~~
**[EMENDA 2026-09-10, cédula 10/09 §6 item 4]** a chave continua no env, mas **uma instância = um CNPJ
emitente**: "force, um usuário pode ter mais cnpj, mas vai ter que pagar mais usuários" — N CNPJs são N
instâncias/usuários pagos, e a conta no parceiro é uma por CNPJ. Sem chave ⇒
emissão **desabilitada com aviso** na tela; nunca falha em silêncio. Fork F-DFE-2 registra a alternativa
(tabela por unidade, cifrada).

**[EMENDA 2026-09-14 — R8, tensão `units.cnpj` × "1 instância = 1 CNPJ" RESOLVIDA pelo dono
(`CEDULA-DECISAO-2026-09-14-gates-humanos.md` R8, desempate item a item registrado em
`CEDULA-DECISAO-2026-09-14-forks-ratificacoes.md` §Reconciliação).]** A emenda de 09-10 deixou uma
contradição aberta (grafo 11/09 §0.3): o preset `units` (`modules/core/UnitsModule.ts`) tem `cnpj` **por
unidade**. Decisão: **instância = CNPJ raiz; unidade = filial (mesma raiz, sufixo próprio) com conta de
emissão própria.** Consequências, cada uma verificável:
1. **`units.cnpj` FICA** — matriz e filiais do mesmo cliente são unidades da mesma instância. A
   validação do preset ganha (na execução do BRIEF `BE-INCR-DFE`, não aqui) a regra **"os 8 dígitos da
   raiz do CNPJ de toda unidade = raiz da instância"**; unidade com raiz diferente é outro cliente e
   cadastra em outra instância (o modelo comercial da emenda de 09-10 permanece: N raízes = N instâncias
   pagas).
2. **Chave do parceiro continua por instância** (env, BYOK — R4 intacto); **a conta/cadastro de emissão
   no parceiro é por unidade** (uma por CNPJ de filial), identificada por `partnerAccountRef` no
   `FiscalProfile` (F-DFE-6 a) — coluna nova a nascer com o `FiscalProfile`, não migração posterior.
   **R4 derivada, a confirmar na execução:** se o parceiro escolhido (D5) exigir chave distinta por
   CNPJ (e não conta sob uma chave), a chave desce para o `FiscalProfile` cifrada — o que reabre
   F-DFE-2 (b) **só para esse parceiro**; critério de seleção de D5 passa a incluir "N filiais sob
   uma chave".
3. **Chave de tudo que é fiscal por unidade = escopo contábil real (`userId`+`unitId`)**, como o
   `FiscalProfile` do BRIEF X6 (F-X6-1 a) já assume — o DFE herda, não duplica.
4. **M2**: provisionar uma instância por CNPJ raiz; certificado A1 é do CNPJ raiz e vale para filiais
   (regra da RFB para e-CNPJ da matriz — **fonte a citar no BRIEF**, grau INFERIDO até lá).

### D3 — `FiscalDocument` é entidade **Prisma first-class** (§2.1: invariante fiscal)
```
FiscalDocument { id, userId, unitId, kind: NFSE|NFE, status: DRAFT|SENT|AUTHORIZED|REJECTED|CANCELLED,
  saleId (sourceId da venda), payloadJson (DPS/NF-e montada — snapshot imutável do que foi enviado),
  partner, partnerRef (id no parceiro), numero?, serie?, chaveOuCodigo? (NFS-e: código de verificação/
  chave ADN; NF-e: chave 44), authorizedAt?, cancelledAt?, cancelReason?, errorsJson?,
  xmlAttachmentId?, pdfAttachmentId?, sourceDocumentId? (após autorização), createdById, timestamps, deletedAt }
@@unique([userId, unitId, saleId, kind]) sobre documentos VIVOS (rename-on-cancel como Payable/Counterparty)
```
Invariantes: (i) um documento vivo por (venda, tipo); (ii) `payloadJson` nunca muda depois de `SENT`;
(iii) transição de status só por serviço, com policy; (iv) `AUTHORIZED` exige `partnerRef` + número; (v)
cancelamento fiscal **não** cancela a venda nem estorna nada (D7).

### D4 — Gatilho **manual** pela tela no MVP (fork F-DFE-3 recomenda; auto-emissão fica para depois)
Botão "Emitir NFS-e" na venda finalizada (e na aba NF-e/fiscal), nunca disparo automático no
`sale.finalized` do MVP: o PNCT tolera autorregularização, mas um disparo automático com perfil fiscal
incompleto produziria rejeição em massa. Pré-condições verificadas **antes** de enviar: venda `Finalized`,
perfil fiscal da unidade completo, todo item de serviço com código/`cClassTrib`, nenhum documento vivo
para a venda.

### D5 — Perfil fiscal **Prisma first-class**, apontando para as linhas DynamicTable
`FiscalProfile` (por `unitId`: IM, CNAE, regime tributário, `codMun` IBGE, `optanteSimples`, série/numeração
quando o parceiro exigir, `cClassTrib` padrão) e `ServiceFiscalProfile` (por `serviceRef` = id da linha
`services`: item LC 116, código NBS, alíquota ISS, `issRetido`, `cClassTrib`). É a mesma técnica de
`Counterparty.ref`/`Payable.inventoryProductRef` (referência escopada a linha, não FK). Dado fiscal é
invariante legal ⇒ **nunca** campo solto no preset (§2.1). Fork F-DFE-6 registra a alternativa.

### D6 — Porta `DfeEmissorPort` + adaptadores; resultado por **polling** no MVP
```ts
interface DfeEmissorPort {
  emitir(doc: FiscalDocumentPayload, ctx: { cnpjEmitente; ambiente; ref: FiscalDocument.id }): Promise<EmissaoResult>;
  consultar(partnerRef: string): Promise<EmissaoResult>;
  cancelar(partnerRef: string, motivo: string): Promise<CancelResult>;
}
type EmissaoResult = { status: 'PROCESSING'|'AUTHORIZED'|'REJECTED'; partnerRef; numero?; serie?; chaveOuCodigo?; xml?: Buffer; pdf?: Buffer; errors: Array<{ code; message }> };
```
Adaptadores: `NullEmissor` (dev/teste — devolve AUTHORIZED sintético, nunca em produção), `FileEmissor`
(grava o payload em disco para envio manual — cobre o dono sem parceiro contratado), `<Parceiro>Emissor`
(HTTP, um por parceiro escolhido). `ref` = nosso `FiscalDocument.id` como chave de idempotência no parceiro.
Resultado assíncrono por **polling** (`consultar`) acionado pela tela ou por job existente — **não** abre
inbox/outbox/webhook (T11: não-objetivo). Fork F-DFE-5.

### D7 — O documento autorizado vira proveniência; nunca fato contábil
`AUTHORIZED` ⇒ (1) XML/PDF em `DocumentAttachment`; (2) `SourceDocument{ sourceType:'dfe.nfse'|'dfe.nfe',
externalRef: número/chave, documentDate, attachmentId, rawJson }` anexado ao lançamento `sale.finalized`
via `attachSourceDocument` (seam NFE-X); (3) `FiscalDocument.sourceDocumentId` gravado. Zero lançamento
novo (receita já reconhecida — ADR-NFE D2b). `REJECTED` ⇒ erros do parceiro no documento, tela mostra,
operador corrige perfil/venda e reenvia (novo `SENT`, mesmo `ref`). `CANCELLED` fiscal ⇒ só o documento;
se a **venda** for cancelada depois de autorizada, a tela exige cancelar o documento (não automático).

### D8 — Escopo em duas ondas atrás da mesma porta (fork F-DFE-1)
**Onda 1 (prazo 01/10/2026): NFS-e nacional** para os itens de **serviço** da venda. **Onda 2 (01/12/2026,
não contribuinte de ICMS): NF-e 55 de venda** para itens de **produto** (revenda), reusando `lib/cnpj.ts`
para a chave e o vocabulário do ADR-NFE. Venda mista (serviço + produto) ⇒ dois documentos.
**Qualificação declarada (F-DFE-8, mesma técnica do F-M8):** tenant **optante do Simples** só entra em
01/01/2027 (Ato 4 § 1º) — o MVP atende regime normal (Lucro Real/Presumido); `FiscalProfile.optanteSimples`
apenas **bloqueia** a emissão com aviso até segunda ordem.

## 4. Fronteira e sequenciamento

- **§2.1:** `FiscalDocument`/`FiscalProfile` são Prisma; a emissão é chamada de **controller/serviço** a
  partir da venda (DynamicTable) — nunca de `RulePlugin`/`DynamicTableService`. A venda continua dona do
  ciclo comercial; o documento fiscal é subrazão fiscal apontando para ela por `saleId`.
- **Cadeia:** `Route → Controller → FiscalDocumentService → FiscalDocumentRepository/FiscalProfileRepository
  → Prisma` (+ `AccountingPolicy.canEmitFiscalDocument`), `DfeEmissorPort` injetado pela Factory (adapter
  escolhido por env), `PostingService.attachSourceDocument` para D7. DTOs Zod `.strict()`; soft-delete;
  audit events (`dfe.emitted`, `dfe.authorized`, `dfe.rejected`, `dfe.cancelled`) na allowlist na mesma
  mudança.
- **Ordem (plano rodada 6 → 12):** este ADR → parecer → ratificação F-DFE-1..8 → BRIEF `BE-INCR-DFE-NFSE`
  (perfil fiscal + `FiscalDocument` + porta + `FileEmissor`/`NullEmissor` + montagem da DPS) → **espera D5**
  (parceiro contratado) → BRIEF do adaptador do parceiro → FE (botão na venda + tela de documentos fiscais)
  → **H2-DFE** (gate humano: primeira NFS-e em homologação do parceiro, depois produção) → onda 2.
- **Dependências externas:** pedido ao contador itens **1b** (`cClassTrib`, IBS/CBS, DeRE) e o item novo
  **"item da lista LC 116 + alíquota de ISS por serviço do salão"**; manual de integração da NFS-e nacional;
  documentação do parceiro; Ato nº 5 (PNCT) PDF.

## 5. FORKS — RATIFICAÇÃO PENDENTE (dono, fork a fork)

| Fork | Caminhos | Recomendação + justificativa | Custo de errar |
|---|---|---|---|
| **F-DFE-1 — escopo do MVP** | (a) só NFS-e nacional (onda 1) · (b) NFS-e + NF-e 55 de venda no mesmo BRIEF · (c) só NF-e 55 | **(a).** É o prazo de 01/10; a NF-e 55 de saída tem prazo 01/12 e leiaute maior; a porta já nasce genérica (`kind`) e a onda 2 é BRIEF próprio | (b) atrasa a onda 1; (c) erra o prazo |
| **F-DFE-2 — onde vive a credencial (R4 = BYOK, ✅)** | (a) env da instância (`DFE_PARTNER_API_KEY`), 1 chave para N unidades · (b) tabela `FiscalCredential` por unidade, cifrada com chave de processo | **(a) — EMENDADO 2026-09-10** ([cédula 10/09 §6](../accounting/CEDULA-DECISAO-2026-09-10-entrevista.md)): a credencial segue no env da instância (BYOK, custódia local — resposta 10), mas a premissa "1 chave para N unidades / os parceiros aceitam N CNPJs por conta" **cai**. Sinal do dono: *"force, um usuário pode ter mais cnpj, mas vai ter que pagar mais usuários"* — **uma conta de emissão por CNPJ, forçado**; N CNPJs = N usuários/instâncias pagos. É modelo comercial, não limitação técnica; "N CNPJs por conta" deixa de ser critério de seleção do parceiro (F-DFE-4). (b) continua descartado | baixo; (b) reabre "cifra em repouso" que o M2 não decidiu |
| **F-DFE-3 — gatilho** | (a) manual (botão na venda) · (b) automático no `sale.finalized` com perfil completo · (c) manual + lote "emitir pendentes do dia" | **(a).** Primeiro release imperfeito + PNCT: rejeição em massa automática é o pior cenário; (c) é a evolução natural depois do H2-DFE | (b) rejeições/duplicidade em massa |
| **F-DFE-4 — parceiro** | candidatos com API de NFS-e nacional **e** NF-e: Focus NFe, NFE.io, PlugNotas/TecnoSpeed, eNotas, Notaas [todos de fonte secundária, nenhum verificado]; critério da cédula D2 (iii): emite NFS-e nacional em **SP capital e RJ capital**, sandbox de homologação, preço por documento, suporte a IBS/CBS | **Sem recomendação — dado externo D5 do dono.** O ADR só exige: REST + JSON, sandbox, idempotência por `ref`, retorno com XML + PDF, cancelamento, e ~~cláusula de N CNPJs por conta (F-DFE-2 a)~~ **[EMENDA 2026-09-10]** conta **por CNPJ** — a cláusula de N CNPJs deixa de ser critério (cédula 10/09 §6 item 4) | escolher sem sandbox = testar em produção |
| **F-DFE-5 — transporte do resultado** | (a) polling (`consultar`) pela tela/job · (b) webhook do parceiro (rota pública + assinatura) · (c) ambos | **(a).** Single-process, sem inbox/outbox (T11); webhook exige rota **pública** (allowlist deny-by-default) e verificação de assinatura — item próprio quando houver volume | (b) abre superfície pública sem necessidade |
| **F-DFE-6 — onde vive o dado fiscal da unidade/serviço** | (a) `FiscalProfile` + `ServiceFiscalProfile` Prisma apontando para as linhas (`ref`) · (b) campos novos nos presets `units`/`services` (DynamicTable) · (c) misto | **(a).** §2.1: invariante legal = Prisma; a tela de perfil fiscal é contábil, não do preset do setor; a prensa de binding não precisa saber de ISS | (b) viola a fronteira e espalha regra fiscal no motor |
| **F-DFE-7 — tomador (cliente) na NFS-e** | (a) opcional: PF sem documento emite sem tomador identificado · (b) exigir CPF/CNPJ do cliente para emitir | **(a) com aviso.** A NFS-e nacional aceita tomador não identificado [secundária — confirmar no manual]; (b) bloqueia o salão que vende a consumidor anônimo | (a) errado = rejeição do parceiro; corrige-se na 1ª nota |
| **F-DFE-8 — qualificação de regime** | (a) declarar "MVP atende regime normal; Simples só em 2027" (Ato 4 § 1º) e bloquear com aviso · (b) suportar Simples desde já (DAS/PGDAS não gerado — cédula 09-02 §2) | **(a).** Mesma técnica do F-M8; o regime-alvo é Lucro Real | baixo |

## 6. Riscos e vieses nomeados (T8)

- **Risco principal:** o leiaute da DPS/NFS-e nacional e os grupos IBS/CBS são conhecidos por **fontes
  secundárias**; a primária (manual de integração + NT 004 v2.00) não está no repo. Mitigação: o BRIEF
  transcreve o manual (lição I052) **antes** do schema Zod, e o H2-DFE em **homologação** do parceiro é o
  oráculo — nenhuma nota de produção antes dele.
- **Risco de prazo:** 01/10/2026 está a 23 dias; o parceiro (D5) é dado externo. O `FileEmissor` (D6) é a
  válvula: o documento montado e validado pode ser enviado manualmente pelo emissor web nacional enquanto
  o adaptador não existe.
- **Risco de responsabilidade:** com BYOK o emitente é o cliente; ainda assim o PNCT entrega inconsistências
  ao contador indicado — obrigação operacional humana (D7 do grafo), não do código.
- **Viés desta sessão:** recomendações favorecem o menor diff (env, polling, manual, só NFS-e); quem pesar
  automação e volume escolhe (b) em F-DFE-3/5 e aceita rota pública + fila.
- **Viés de contagem:** o nó 13 do fiscal vale 1 como os outros; é o maior item do módulo.

## 7. Checklist de invariantes que a implementação DEVE provar (BRIEF herda)

1. Um documento **vivo** por (venda, tipo); reenvio após rejeição reutiliza o `FiscalDocument` (novo
   `SENT`, mesmo `ref`), nunca cria um segundo.
2. `payloadJson` imutável após `SENT` (teste: update rejeitado).
3. Emissão sem perfil fiscal completo ⇒ 400 com a lista de campos faltantes; **nada** enviado.
4. `AUTHORIZED` ⇒ exatamente 1 `SourceDocument` + anexos; **0** lançamentos novos (contagem antes/depois).
5. Cancelamento fiscal não altera status da venda nem o razão.
6. Sem `DFE_PARTNER_API_KEY` ⇒ emissão desabilitada com aviso; `NullEmissor` recusa `NODE_ENV=production`.
7. CNPJ do emitente/tomador validado por `lib/cnpj.ts` (alfanumérico); tomador PF por CPF.
8. Eventos de audit na allowlist; policy `canEmitFiscalDocument` dentro do serviço.

## 8. Sinal humano — estado do gate

- **Ratificados:** F-M7 → (d) (2026-09-03); **R4 → BYOK por tenant** (2026-09-08).
- **Pendentes:** F-DFE-1..8 (§5); parecer do `luminaris-accounting-architect`; **D5** (contratar parceiro +
  certificado do cliente — dado externo); manual de integração da NFS-e nacional (download pelo dono ou pelo
  agente com permissão, como o Manual ECF); resposta do contador (itens 1b e o novo item de ISS por serviço).
- **O que este ADR NÃO autoriza:** código; escolha de parceiro; qualquer disparo automático; webhook público.

## 9. EMENDA (2026-09-08) — ajustes do parecer do `luminaris-accounting-architect`

Aplicados **como emenda**, sem reescrever D1–D8 (T6: patch no que falha, nunca rewrite). Onde a emenda e o
texto original divergem, **vale a emenda**. Fonte: parecer §0–§5.

### 9.1 Contradição interna resolvida por fork (D3(ii) × D7)
D3(ii) "payload imutável após `SENT`" e D7 "reenvia com o mesmo `ref`" não convivem: um parceiro que trata
`ref` como identidade devolve o mesmo resultado e o documento nunca sai de `REJECTED`; e o reenvio corrigido
muda o payload. **Regra emendada:** o que foi **enviado** é imutável **por tentativa**; o `ref` no parceiro é
**por tentativa** (`<FiscalDocument.id>:<n>`). A forma de persistir a tentativa é o fork **F-DFE-10** (§9.3).

### 9.2 Invariantes acrescentadas (o BRIEF herda todas)
1. **Fronteira do ISS declarada:** a NFS-e **destaca** ISS; o razão **não o escritura** neste ADR (plano de
   contas canônico sem conta de tributo — verificado no parecer §1.2; o mapper da venda ignora `taxAmount`).
   Apuração/recolhimento do ISS é obrigação **humana** até o `ADR-INCR-TAX-ASSESSMENT` (X7). **Nenhum**
   lançamento de ISS, IBS ou CBS (ano-teste 2026) nasce deste ADR — não-objetivo explícito. Os valores
   tributários calculados ficam em **colunas** do `FiscalDocument` (`vServCents, baseIssCents, aliqIssBp,
   vIssCents, vIbsCents, vCbsCents, issRetido`) para X7 consumir sem parsear JSON.
2. **Tie-out documento × razão, por natureza, em centavos exatos:** `Σ vServ da DPS == crédito 3.1 do
   lançamento `sale.finalized`` (onda 2: `Σ vProd da NF-e == crédito 3.3`). O §7 item 4 passa a exigir esta
   igualdade, além de "0 lançamentos novos". Fonte dos valores = fork **F-DFE-11**. A técnica de rateio com
   resíduo é a canônica (`splitRevenueCredit`), nunca re-inlinada.
3. **`issRetido` sai do `ServiceFiscalProfile`** (é propriedade da operação/tomador, não do serviço) e vive
   no documento, default `false`, **sem UI no MVP**; retenção por tomador PJ fica fora do escopo declarado.
   Alíquota de ISS = (`FiscalProfile.codMun` × item da lista LC 116), não atributo solto do serviço — o
   pedido ao contador ganha o item "item da lista + alíquota do município do 1º cliente".
4. **Competência:** a DPS leva `dCompet = sale.date` (data da prestação, mesma do lançamento —
   `scopeDay(scope, sale.date)`), nunca "hoje"; `SourceDocument.documentDate = sale.date`;
   `FiscalDocument.authorizedAt` = data de autorização. Anexar proveniência a período **fechado é
   intencional** (não altera saldo, ACC-021) — o `attach` **não** ganha gate de período. A tela avisa quando
   `hoje − sale.date` cruza o mês.
5. **`ambiente` é coluna** do `FiscalDocument` (`producao|homologacao`). **Só documento autorizado em
   `producao` vira `SourceDocument`**; homologação grava o `FiscalDocument` e não anexa proveniência.
6. **Pré-condição por `kind` da venda:** venda `Empty` ou all-`Package` é recusada **antes** de chamar a
   porta (não há âncora `sale.finalized`; pacote posta `sale.package.sold` contra 2.1.1). Pacote em venda mista
   → fork **F-DFE-9**. Invariante de fecho da venda mista: `Σ NFS-e + Σ NF-e == totalCents − linhas Package`.
7. **Cancelamento fiscal:** (i) `cancelar` da porta devolve **"fora do prazo"** como resultado tipado (o
   prazo é do fisco — NF-e 24h [secundária]; NFS-e nacional pendente do manual); (ii) `CANCELLED` sem novo
   documento vivo na mesma venda é **pendência visível**, não estado estável; (iii) no `CANCELLED` a
   proveniência anexada recebe **marca** (status em `rawJson`/`description` do `SourceDocument`, ou soft-delete
   já reservado no schema) — decisão do BRIEF, mas a nota morta não pode seguir como proveniência viva sem
   marca; (iv) `Returned` (devolução) fica **fora do MVP** — declarado.
8. **Anexos:** `DocumentAttachment.targetId` tem FK real a `JournalEntry` (verificado) ⇒ o XML/PDF só pousa
   ali em `AUTHORIZED` de venda com âncora. Rejeição/homologação/pacote **não** usam `DocumentAttachment`
   (ficam em `payloadJson`/`errorsJson` ou storage próprio) — decisão do BRIEF; o ADR não promete o que o
   schema não dá.
9. **Numeração:** número da NFS-e é do ADN; número/série da **DPS** é do prestador [secundária, pendente
   manual] — se o parceiro não numerar, a sequência é nossa, por `(unitId, serie)`, dentro da tx (ACC-015 por
   analogia), **nunca** a sequência do razão. Onda 2 (NF-e 55): sequência gapless por série + inutilização =
   fork do BRIEF da onda 2, não herdado em silêncio. Vigilância PNCT registra a inconsistência recebida contra
   o `FiscalDocument` (`errorsJson`).
10. **Identidade:** tomador com `taxId` valida **DV** de CPF (função nova em `lib/cnpj.ts`; hoje só regex) e
    de CNPJ (`isValidCnpj`); teste de que unidade com CNPJ alfanumérico **cadastra** no preset `units`.
11. **Polling:** F-DFE-5 (a) exige **nomear o job** que re-consulta `SENT`/`PROCESSING` órfãos (nenhum job
    existente serve) — vai no BRIEF; sem isso um documento fica preso até alguém abrir a tela.
12. **ECD/ECF:** nada muda no MVP; `NUM_ARQ` (I250) é o único consumidor futuro — não-objetivo declarado.

### 9.3 Forks novos — RATIFICAÇÃO PENDENTE (do parecer §3)

| Fork | Caminhos | Recomendação + justificativa | Custo de errar |
|---|---|---|---|
| **F-DFE-9 — pacote pré-pago × NFS-e** | (a) emitir na **venda do pacote** (âncora `sale.package.sold`, receita ainda não reconhecida) · (b) emitir no **consumo** (serviço pago com pacote, `paidWithPackageId`; âncora `sale.finalized`) · (c) MVP **bloqueia** emissão para venda com item `Package`, com aviso | **(b) + (c) para a venda do pacote em si.** ISS tem fato gerador na prestação [secundária — pendente contador]; (b) casa documento com receita reconhecida; (a) cria NFS-e sem receita no razão e antecipa ISS. (c) sozinho é MVP mínimo aceitável | (a) = ISS 2× ou nota sem receita; ignorar = nota autorizada sem âncora |
| **F-DFE-10 — reenvio após rejeição × imutabilidade** | (a) tabela filha `FiscalDocumentAttempt` (payload + `ref` + resultado por tentativa; `FiscalDocument` guarda o status corrente) · (b) `payloadJson` mutável até `AUTHORIZED` · (c) `REJECTED` terminal; reenvio = novo `FiscalDocument` (rename-on-reject libera o `@@unique`) | **(a).** Preserva a prova do que foi enviado por tentativa (PNCT/contador) e dá `ref` único por tentativa. (c) é o menor diff aceitável; (b) apaga evidência | (b) perde a prova da rejeição; manter o texto original = reenvio proibido ou preso |
| **F-DFE-11 — fonte dos valores da DPS** | (a) totais **do lançamento `sale.finalized`** (crédito 3.1 em centavos como teto; itens só para descrição/quantidade, rateio com resíduo na última linha) · (b) recomputar dos floats da venda/itens em reais | **(a).** `Σ documento == razão` por construção; (b) diverge 1 centavo em desconto de header e re-inlina `splitRevenueCredit` | (b) = divergência sistemática ADN × ECF em toda venda com desconto |

### 9.4 Emendas aos forks originais (recomendações mantidas)
- **F-DFE-4** ganha critérios: `ref` idempotente **por tentativa** (ou reenvio com `ref` novo); cancelamento
  devolve "fora do prazo" tipado; substituição de NFS-e; sandbox de **NFS-e nacional** (não só NF-e); retorno
  ecoa `dCompet`; ~~**N CNPJs por conta** (era premissa do D2, vira critério de seleção)~~ **[EMENDA
  2026-09-10]** conta por CNPJ, forçado — a premissa caiu com o sinal do dono (cédula 10/09 §6 item 4).
- **F-DFE-5** (a): nomear o job de re-consulta (9.2 item 11).
- **F-DFE-6** (a): sem `issRetido` no perfil de serviço; alíquota = município × item (9.2 item 3).
- **F-DFE-7** (a): DV de CPF/CNPJ antes de enviar (9.2 item 10).

### 9.5 Gates de domínio (ordem do parecer §4)
Manual da NFS-e nacional (primária) **∥** contador (item LC 116 + alíquota do município, ISS retido, fato
gerador em pacote, IBS/CBS 2026) → BRIEF `BE-INCR-DFE-NFSE` → Ato nº 5 PDF (aviso na tela) → **D5** parceiro
→ **H2-DFE** em homologação (1ª nota com `Σ DPS == crédito 3.1`) → produção. Nenhuma nota de produção antes
do H2-DFE PASSOU.

## 10. RATIFICAÇÃO — 2026-09-08 (dono, `AskUserQuestion`, fork a fork; 3 lotes)

| Fork | Decisão do dono | Contra a recomendação? | Efeito no BRIEF / no ADR |
|---|---|---|---|
| **F-DFE-1** | **(b) NFS-e + NF-e 55 de venda no MESMO BRIEF** | **SIM** | O BRIEF `BE-INCR-DFE` cobre os dois `kind`; a **numeração gapless por série + inutilização de faixas** da NF-e 55 (parecer §1.6) deixa de ser "fork da onda 2" e entra como fork do próprio BRIEF; a chave de 44 posições usa `lib/cnpj.ts`. O prazo de 01/10 (NFS-e) segue sendo o primeiro a cumprir — o BRIEF ordena os comportamentos NFS-e antes dos NF-e, mas o ciclo é um só |
| **F-DFE-2** | **(a) env da instância**, ~~1 chave para N unidades~~ **1 instância = 1 CNPJ raiz; filiais = unidades com conta de emissão própria (emendas 2026-09-10 e 2026-09-14/R8)** | não | D2 emendado; "N CNPJs por conta" **deixou de ser** critério de D5 (cédula 10/09 §6 item 4) |
| **F-DFE-3** | **(a) manual** (botão na venda finalizada) | não | D4 como escrito |
| **F-DFE-4** | **dono escolhe depois, fora da sessão (D5)** | — | ADR fixa só os critérios (§5 + §9.4); BE nasce com `FileEmissor`/`NullEmissor`; adaptador do parceiro = BRIEF próprio após D5. **Critério novo por F-DFE-8:** o parceiro precisa suportar emissão para optante do **Simples** pelo Emissor Nacional |
| **F-DFE-5** | **(c) polling + webhook** | **SIM** | Além do job nomeado de re-consulta, o BRIEF ganha uma **rota pública** de webhook (`POST /api/nfe/dfe/webhook/<parceiro>`) na allowlist deny-by-default **de propósito**, com verificação de assinatura/segredo do parceiro, idempotente por `partnerRef` + status, e sem confiança no corpo além do que `consultar` confirma (o webhook só *acorda* a re-consulta). Risco aceito por escrito: superfície pública nova; teste-guarda de assinatura inválida ⇒ 401 sem efeito |
| **F-DFE-6** | **(a) `FiscalProfile` + `ServiceFiscalProfile` Prisma por `ref`**, com as emendas do parecer | não | D5 + §9.2 itens 1 e 3 |
| **F-DFE-7** | **(b) exigir CPF/CNPJ do cliente para emitir** | **SIM** | Pré-condição de emissão: venda ligada a cliente (`customerId`) com `taxId` válido por **DV** (`lib/cnpj.ts` + DV de CPF novo); venda só com `simpleCustomerName` **não emite** e a tela diz o que falta (vincular cliente / cadastrar documento). Consequência declarada: consumidor anônimo fica sem nota até ser cadastrado |
| **F-DFE-8** | **(b) suportar Simples desde já** | **SIM** | `FiscalProfile.regime ∈ {LUCRO_REAL, LUCRO_PRESUMIDO, SIMPLES}`; para SIMPLES a DPS segue as regras do optante (ISS dentro do DAS, sem destaque de IBS/CBS de teste em 2026 [secundária — **pendente contador**]) e a obrigatoriedade é 01/01/2027 (Ato 4 § 1º) — emitir antes é facultativo. **Fronteira mantida:** o sistema **não** gera DAS/PGDAS-D (cédula 09-02 §2); só o documento. O parceiro precisa suportar o Emissor Nacional para Simples (Res. CGSN 189/2026 [secundária]) — critério de D5 |
| **F-DFE-9** | **(a) emitir no consumo do pacote; venda do pacote bloqueada com aviso** | não | §9.2 item 6; âncora do consumo = `sale.finalized` do serviço pago com pacote (`paidWithPackageId`) |
| **F-DFE-10** | **(a) `FiscalDocumentAttempt`** | não | Resolve D3(ii) × D7 (§9.1): payload imutável **por tentativa**, `ref = <id>:<n>` |
| **F-DFE-11** | **(a) totais do lançamento `sale.finalized`** | não | §9.2 item 2; rateio pela técnica canônica |

**O que muda na fila (plano rodada 6 → 12):** o BRIEF `BE-INCR-DFE` (NFS-e **e** NF-e 55, com webhook + polling,
tomador obrigatório, regime incluindo Simples) só abre depois dos gates 1 ∥ 2 do parecer (manual da NFS-e
nacional — **primária, ainda não obtida**: o portal gov.br devolve 403 a cliente automatizado, o dono baixa
pelo navegador — e a resposta do contador aos itens novos: item LC 116 + alíquota do município, ISS retido,
fato gerador em pacote, regras do Simples na DPS). Implementação do adaptador espera **D5**.

## 11. EMENDA 2026-09-27 — decisões do dono na entrevista dos gates (26/09)

Registro: [`D-2026-09-26-EMISSAO-FISCAL-BYOK`](../plano/decisoes/D-2026-09-26-EMISSAO-FISCAL-BYOK.md). Plano que executa:
[`CRITERIOS-EMISSAO-FISCAL-2026-09-27.md`](../accounting/CRITERIOS-EMISSAO-FISCAL-2026-09-27.md). BRIEF do modo manual:
[`BE-INCR-DFE-MANUAL-brief.md`](../accounting/BE-INCR-DFE-MANUAL-brief.md).

### 11.1 O que muda neste ADR

1. **F-DFE-4 (parceiro) → Focus NFe**, BYOK. Conta, contrato e certificado ainda não conferidos (D5 segue aberto).
   O BRIEF do adaptador continua **depois** de D5, como a §10 manda.
2. **D1 fica mais estrito: só parceiro.** Um adaptador que fale direto com o governo (Emissor Nacional por API ou
   webservice de SEFAZ) exigiria o Luminaris guardar e usar o A1 do cliente (mTLS + assinatura), o que contraria a
   consequência do D1 ("o Luminaris nunca guarda certificado A1/A3"). Decisão delegada pelo dono (*"Então decida"*,
   26/09) e tomada por: custódia do A1 (maior risco), cobertura (o Emissor Nacional só emite NFS-e; o salão também
   precisa de NFC-e e de NF-e recebidas) e manutenção de leiaute durante a Reforma. **Reabre só com as duas
   condições juntas** da nota de decisão (demanda de cliente só-serviço + aceite de custódia do A1 com cifra em
   repouso decidida no M2). Achado da pesquisa de 26/09 que barateia a reabertura: há bibliotecas Node/TS públicas
   para a API nacional — a custódia continua sendo o impedimento, não o esforço.
3. **Regra de adaptador:** um adaptador por **protocolo** que o nosso código chama. Diferença entre estados e
   municípios (endereço de autorizadora, CSC da NFC-e, ISS municipal, ST) é **configuração ou dado do perfil
   fiscal**, nunca um adaptador por UF. Hoje o único protocolo externo previsto é o da Focus.
4. **O `FileEmissor` (a "válvula" da §6) vira modo manual de verdade:** o cliente sem parceiro emite no portal
   público da NFS-e a partir de uma ficha que espelha as telas do portal, e devolve o **XML autorizado** ao
   Luminaris. Só NFS-e (não há portal público de NFC-e/NF-e). BRIEF `BE-INCR-DFE-MANUAL`.
5. **Releitura em todo adaptador:** ao autorizar, o XML autorizado é lido e comparado campo a campo com a DPS
   enviada. É o que transforma "a nota saiu certa" em fato conferido nota a nota. O governo aceita código
   **válido porém errado**; a defesa contra isso continua sendo o perfil fiscal aprovado pelo contador (D1f).
6. **O adaptador de cada documento é o do documento, não o do env.** Hoje `consultarUm`, `pollPendingOnce`,
   `cancelar` e `webhookReceived` usam `selectDfeEmissor(process.env)` e ignoram `FiscalDocument.partner`. Com dois
   modos convivendo (manual + Focus) isso consulta documento pelo adaptador errado. O env passa a escolher só o
   adaptador das **novas** emissões (BRIEF `BE-INCR-DFE-MANUAL`, item 9).

### 11.2 Fatos da Focus conferidos na documentação pública (26/09) — insumo do BRIEF do adaptador

| Fato | Fonte | Consequência |
|---|---|---|
| NFS-e nacional: `POST /nfsen?ref=…`, processamento **assíncrono** (`processando_autorizacao`) | `doc.focusnfe.com.br/reference/emitir_dps_nacional.md` | Confirma a §10 F-DFE-5: resultado imediato descartado, consulta + webhook depois |
| `ref` é **única por token** e fica **presa à nota depois de autorizada**; antes disso pode ser reusada após corrigir o payload | `…/reference/referencia.md` | Compatível com `ref = <documentId>:<tentativa>` (F-DFE-10): consultar pela `ref` resolve queda de rede sem nota em dobro |
| Webhook autenticado por **segredo em cabeçalho** definido na criação (`authorization` + `authorization_header`), sem HMAC | `…/reference/criar_webhook.md` | `verifyWebhook` = comparação em tempo constante do segredo; o webhook só **acorda** a consulta (já é o desenho da §10) |
| Retentativas do webhook: 1 min, 30 min, 1 h, 3 h, 24 h — depois **desiste** | `…/reference/webhooks.md` | Polling é obrigatório, não opcional |
| Eventos incluem `nfsen`, `nfe_recebida`, `nfsen_recebida` | `…/reference/criar_webhook.md` | "NF-e recebidas" pode chegar por push (fork F-PLAN-3) |
| API de empresas, NFC-e, NFS-e nacional e NF-e recebidas existem | `doc.focusnfe.com.br` (índice) | Cobertura do D5 — falta conferir **contrato e preço**, que a doc não mostra |
| Homologação: `homologacao.focusnfe.com.br`, documentos "sem validade fiscal" | `…/reference/ambiente.md` | **Não** diz se a homologação passa pelo ambiente de testes do governo — continua inferido |

### 11.3 Prazos conferidos no ato oficial (27/09)

Ato Conjunto RFB/CGIBS nº 4/2026 (PDF oficial, `luminaris-gates\Ato_Conjunto_RFB_CGIBS_4_2026.pdf`, 3 páginas):

| Documento | Data | Dispositivo |
|---|---|---|
| NFS-e — serviços do ISS fora das alíneas a–c (**salão**, subitens 6.01/6.02) | **01/10/2026** | art. 1º, III, d |
| NF-e 55 e NFC-e 65 | 03/08/2026 | art. 1º, I e II |
| NF-e para quem não é contribuinte do ICMS | 01/12/2026 | § 4º |
| **Optantes do Simples**, todos os documentos do artigo | **01/01/2027** | § 1º |

**Divergência aberta:** o contador disse NFS-e do Simples em **01/11/2026** (triagem 23/09, P7). O Ato 4 regula os
documentos do art. 112 dos regulamentos do IBS/CBS; o 01/11 pode vir de outra norma (ex.: resolução do CGSN sobre o
padrão nacional), e aí as duas valem. Pergunta 5 do follow-up ao contador. **Consequência prática:** o salão em
regime normal emite NFS-e nacional a partir de 01/10/2026. Até existir um adaptador pronto, o caminho é o portal
público — com ou sem o Luminaris.

## 12. EMENDA 2026-10-13 — emissor próprio no ADN e guarda do certificado do cliente (PR-0 do BE-INCR-DFE-ADN-EMISSOR)

> **SUPERADO EM 13/10 (dono, conciliação do PR #639):** vale [[D-2026-10-13-QUESTIONARIO-BRIEFS-PRONTOS]] — **ADN pausado, pesquisar PSC**; a guarda do certificado pelo Luminaris (decisão de 12/10) não vale. Onde as respostas de 12/10 e 13/10 a F-NFCE-E1/F-FE-COB divergirem, vale 13/10. O achado da FAQ NFS-e v1.1 17.7 (mTLS exige o certificado do próprio prestador; PSC não cobre a conexão) continua de pé e fica para a pesquisa de PSC.
> A §12.1 abaixo fica como registro; o D1 ("o Luminaris nunca guarda certificado") **volta a valer**.


Origem: item 1 do PR-0 do [`BE-INCR-DFE-ADN-EMISSOR-brief.md`](../accounting/BE-INCR-DFE-ADN-EMISSOR-brief.md),
F-ADN-1 = (a). Decisões: [`D-2026-10-12-QUESTIONARIO-DONO`](../plano/decisoes/D-2026-10-12-QUESTIONARIO-DONO.md)
(5ª rodada). Execução autorizada pelo dono no chat em 2026-10-13: *"executa o PR-0 do BRIEF do ADN"*.

### 12.1 O que muda neste ADR

1. **A decisão 2 de 26/09 é reaberta, e a consequência do D1 muda.** Onde o D1 diz "o Luminaris nunca guarda
   certificado A1/A3" e a §11.1 item 2 diz "D1 fica mais estrito: só parceiro", passa a valer: **o Luminaris guarda o
   certificado do cliente (SE-S em arquivo; o tipo A1 foi extinto pela Res. CG ICP-Brasil 211/2024), cifrado em
   repouso, um por unidade/CNPJ**, e o usa para a assinatura e o mTLS de NFS-e, NF-e e NFC-e. Decisão do dono,
   12/10, contra a recomendação (portal + PSC).
2. **Por que o caminho PSC caiu:** a FAQ oficial da NFS-e (v1.1, 22/09/2026, item 17.7) diz que a assinatura da DPS
   **e a autenticação mTLS** exigem o certificado do **próprio prestador**, sem procuração para integrador, e que o
   PAA da NFS-e está indisponível. Certificado em nuvem não faz mTLS. Dossiê:
   `pesquisas-legais/nfse-adn-certificado-numeracao/relatorio.md`.
3. **Condições da decisão 2 (§11.1 item 2):** a fala do dono de 07/10 (emissor próprio no ADN) e a de 12/10 (guarda
   do certificado) cumprem a condição "aceite de custódia, com cifra em repouso". A cifra é o keyring próprio
   `DFE_CERT_KEYS` (F-ADN-3 b), pré-condição de deploy do M2. A condição "demanda de cliente só-serviço" o dono não
   tratou como necessária: a decisão foi tomada pelo prazo de 01/11/2026.
4. **Novo adaptador `adn`** (Sefin Nacional / ADN) como protocolo próprio, pela regra da §11.1 item 3 (um adaptador
   por protocolo). Coexiste com `manual`; o adaptador de cada documento continua sendo o do documento (§11.1 item 6).
5. **Releitura (§11.1 item 5)** vale também para o `adn`: o XML devolvido pelo POST síncrono é relido e comparado.

### 12.2 Forks do BRIEF ratificados (fonte: D-2026-10-12, 5ª rodada)

| Fork | Decisão |
| --- | --- |
| F-ADN-1 | (a) esta emenda, antes do PR-1 |
| F-ADN-2 | (a) tabela `FiscalCertificate` por unidade, cifrada por linha |
| F-ADN-3 | (b) keyring próprio `DFE_CERT_KEYS` |
| F-ADN-4 | (a) `node-forge` para abrir o PKCS#12 |
| F-ADN-5 | (a) aplicar o resultado síncrono |
| F-ADN-6 | (a) `partnerRef` = `infDPS/@Id` |
| F-ADN-7 | (c) algoritmos numa constante única, trocada pelo runbook do D5 |
| F-ADN-8 | (a) não achou após N consultas ⇒ `REJECTED` + reenvio manual |
| F-ADN-9 | (a) este BRIEF migra a sequência por ambiente |
| F-ADN-10 | (a) recusa vencido + aviso 30 dias antes |
| F-ADN-11 | (a) 14 dígitos — sustentado pela FAQ NFS-e 17.7 e 28.2 (pesquisa, sem pergunta) |
| F-ADN-12 | (a) hosts no código, override do caminho base |
| F-ADN-13 | (a) o adaptador nasce com `cancelar` |

### 12.3 Risco aberto (não bloqueia código em homologação)

- **L-ADN-5 — custódia de certificado de terceiro.** DOC-ICP-04 v8.3 item 6.1.1.8 reserva a guarda de chave de
  terceiro em hardware a PSC credenciado; a guarda em software não tem regra própria, mas choca com 6.1.1.6 "c" e
  DOC-ICP-05 9.3.3.3 (`docs/accounting/pesquisa-lei-2026-10-10/parceria-consumidor-a1.md` F-2). **Advogado antes do
  1º certificado de cliente em produção.**

## 13. EMENDA 2026-10-26 — NFC-e na porta, seleção por tipo, IE do emitente (PR-0 do BE-INCR-NFCE, item 2)

Origem: item 2 do [`BE-INCR-NFCE-brief.md`](../accounting/BE-INCR-NFCE-brief.md) e emendas 1–3. Execução pedida pelo
dono no chat em 2026-10-26: *"faz o X10a EMENDA-2 PR-1..PR-6 e EMENDA-3 (#757)"*. Registro de decisões já
ratificadas; nenhuma decisão nova aqui.

1. **`NFCE` entra na porta** (F-PLAN-2 a, 27/09): `DfeKind = 'NFSE' | 'NFE' | 'NFCE'`. Cada adaptador declara os tipos
   que emite em `capabilities.kinds` (item 4 do BRIEF).
2. **Seleção por tipo** (F-NFCE-1 c, 02/10): `DFE_PARTNER_<KIND>` / `DFE_PARTNER_ENV_<KIND>` com fallback para
   `DFE_PARTNER` / `DFE_PARTNER_ENV`; adaptador que não declara o tipo fica desabilitado com motivo nomeado. NFS-e pelo
   portal (`manual`, decisão de 22/10) e NFC-e por outro adaptador coexistem na mesma instância.
3. **`icmsContribuinte` continua significando crédito de ICMS na compra** (F-NFCE-2 b): a NF-e/NFC-e usa um campo novo,
   `inscricaoEstadual` (emit/IE, C17), e o CRT (C21) é derivado do regime. O Simples segue sem crédito de ICMS
   (LC 123/2006 art. 23).
4. **Destinatário da NFC-e** — o F-NFCE-7 (b) foi substituído pela A9 de 17/10
   ([`D-2026-10-17-AMBIGUIDADES-A1-A10`](../plano/decisoes/D-2026-10-17-AMBIGUIDADES-A1-A10.md)); o texto foi relido
   em 26/10 ([`TRANSCRICAO-MOC70-NFCe-NFe-saida-2026-10-26.md`](../accounting/fontes-oficiais/TRANSCRICAO-MOC70-NFCe-NFe-saida-2026-10-26.md)
   §9): CPF/CNPJ obrigatório na NFC-e a partir de R$ 10.000,00, em operação não presencial ou a pedido do adquirente
   (Aj. SINIEF 19/16 cl. 4ª VII); NFC-e vedada a partir de R$ 200.000,00 (§ 4º). F-DFE-7 (b) segue para NFS-e e NF-e 55.
5. **Inutilização** (F-NFCE-E3-1 c, 17/10): a porta mantém `inutilizar()` em todas as UF; para AC/BA/SP depois de
   01/11/2026 a SEFAZ decide e o operador vê o aviso (E3-2 a).

## 14. EMENDA 2026-11-07 — a transmissão da NF-e/NFC-e sai do servidor (assinador local, AL-PR-0 da EMENDA-4)

Origem: AL-PR-0 do [`BE-INCR-NFCE-EMENDA-4-assinador-local-brief.md`](../accounting/BE-INCR-NFCE-EMENDA-4-assinador-local-brief.md)
§5, dentro do `executa` do dono, chat, 2026-11-07 (*"Pode disparar então o que precisa seguir"*). Registro de
decisões já ratificadas ([`D-2026-10-30-X10A-EMENDA-4-FORKS`](../plano/decisoes/D-2026-10-30-X10A-EMENDA-4-FORKS.md));
o desenho do componente novo está no [`ADR-ASSINADOR-LOCAL`](ADR-ASSINADOR-LOCAL.md).

1. **Quem transmite é o cliente**, que também é o emitente (MOC 7.0 §4.2.3; [[D-2026-10-30-D5-SEM-CONTRATACAO-BYOK]]).
   O mTLS com a SEFAZ sai do servidor e vai para o assinador local, com o certificado do cliente. A linha "e-CNPJ do
   Luminaris no transporte" (EMENDA-2 §4.1 do BE-INCR-NFCE) deixa de valer.
2. **A porta não muda de forma:** `SefazNfeEmissor` passa a depender de uma interface `SefazTransporte`
   (`call(url, servico, xml)`, mesmos quatro códigos de `SefazTransporteError`), de que `SefazSoapClient` é uma
   implementação e `AssinadorLocalTransporte` outra. A contingência automática (decisão 4 de 29/10) continua ligando
   pelo mesmo `isFalhaDeComunicacao`.
3. **Seleção do assinador por tipo:** `DFE_ASSINADOR_<KIND>` (fallback `DFE_ASSINADOR`) ∈ `local | psc`, no mesmo
   padrão do §13 item 2; ausente ou desconhecido ⇒ porta desabilitada com motivo nomeado.
4. **`DFE_TRANSMISSOR_CERT` sai** (F-AL-7 a): o certificado do Luminaris não tem mais dono depois de 30/10 e não fica
   configurável. O PSC fica como segundo adaptador da `AssinadorRemotoPort`, desligado por padrão; sem transporte
   próprio, ele só transmite pelo assinador local.
5. **Assinador fora ⇒ `PENDING_SIGNATURE`**, não contingência (F-AL-6 a): a contingência off-line também precisa
   assinar a nota e o QR v3 com o token.

## 15. EMENDA 2026-12-23 — o A1 fica no servidor, que assina e transmite; o assinador local vira alternativa (EN-0)

Origem: EN-0 do [`BE-INCR-EMISSAO-NATIVA-A1-brief.md`](../accounting/BE-INCR-EMISSAO-NATIVA-A1-brief.md) §5, dentro do
`executa` da Fase 1 (dono, cartão, 23/12/2026, literal no cabeçalho do BRIEF). Registra decisões já ratificadas:
[`D-2026-11-22-GUARDA-A1-TODOS-OS-USOS`](../plano/decisoes/D-2026-11-22-GUARDA-A1-TODOS-OS-USOS.md) e
[`D-2026-11-28-EMISSAO-NATIVA-FORKS`](../plano/decisoes/D-2026-11-28-EMISSAO-NATIVA-FORKS.md).

1. **O certificado A1 do cliente fica guardado, cifrado, no servidor, para todos os usos** (NF-e, NFC-e, NFS-e e
   Integra Contador). O certificado continua sendo do cliente: o Luminaris não compra nem contrata um.
2. **O servidor assina e transmite com o A1 da unidade emitente.** Para esse caminho, deixa de valer o item 1 da §14
   (transmissão só pela máquina do cliente). O emitente perante a SEFAZ não muda: é o titular do certificado.
3. **O assinador local (§14) fica como alternativa** para quem só tem A3, e volta a andar quando houver esse cliente. A
   interface de transporte da §14 item 2 é a mesma nos dois caminhos.
4. **Um leitor só:** o A1 guardado é aberto apenas por `FiscalCertificateService.abrirParaUso`, em memória. Não há rota,
   DTO nem log com a chave. Quem autoriza é a policy do caso de uso que chama.
5. **A cadeia intermediária do .pfx é guardada junto** (F-NE-6 a), cifrada na mesma linha. Certificado enviado antes desta
   emenda fica com a cadeia vazia.
6. **Cada uso deixa rastro** (F-NE-7 a): a tentativa do documento grava a impressão digital do certificado, e cada
   assinatura aceita emite o evento `dfe.certificate_used` com unidade, impressão digital e finalidade.
7. **Produção espera o parecer sobre a guarda** (item 3 da decisão de 22/11). Esta emenda não autoriza nota real.
