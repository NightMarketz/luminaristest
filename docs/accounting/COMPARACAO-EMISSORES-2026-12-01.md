# Comparação com emissores reais e o que anda sem o A1 (2026-12-01)

> Pedido do dono, literal, 01/12/2026: *"Além disso, compare com os emissores reais que já existem, vamos deixar tudo
> identico a eles já que o A1 não vem agora, tem mais algo que dê pra fazer?"*
> Base: `origin/main` = `cdf5d36ec`. **Não é `executa`, não ratifica fork, não muda código.** Complementa o
> [`BE-INCR-EMISSAO-NATIVA-A1`](BE-INCR-EMISSAO-NATIVA-A1-brief.md) e atualiza a leitura do
> [`MAPA-COBERTURA-EMISSAO-2026-10-02`](MAPA-COBERTURA-EMISSAO-2026-10-02.md) (que é anterior ao adaptador `sefaz`).
> Grau: **V** = lido no código ou na página do fornecedor · **I** = inferido (código: deduzido; fornecedor: trecho de
> busca ou título) · **NA** = não achado nas páginas lidas (não prova que o produto não tem). O **V** de fornecedor é leitura
> feita por subagente de busca; as páginas não foram reabertas depois.
>
> **Em duas linhas:** sim, há bastante a fazer sem o A1: o núcleo nativo contra SEFAZ falsa, o XSD, a NT 2026.005 e,
> principalmente, o que os emissores têm em volta da nota (telas, DANFCe, cadastro, numeração, pagamento, listagem).
> **Risco principal:** "idêntico" não se prova comparando documentação; a prova disponível sem o A1 é comparar, campo a
> campo, XMLs já autorizados que o 1º cliente tenha no emissor atual com o XML que o Luminaris monta para a mesma venda.

## 0. O que "idêntico" quer dizer aqui

**Paridade de capacidade e de comportamento** para quem usa, item a item. Ficam fora:

- **Copiar código.** `corvo-technology/corvo-nfse` é AGPL-3.0; a Focus é referência de desenho, nunca fornecedor
  (dono, 07/10: *"Não é pra ter conta focus, é pra usar a api deles para aprender e fazer a nossa"*).
- **O que o estudo de 07/10 marcou como "não copiar"** ([`FOCUS-API-ESTUDO-2026-10-07`](FOCUS-API-ESTUDO-2026-10-07.md)):
  cancelamento de NFS-e só com justificativa; o evento e101101 exige o código `cMotivo` (1/2/9).
- **Ser uma API de emissão para terceiros** (token, limite de requisições, webhooks para o integrador). O Luminaris é o
  ERP que emite, não um intermediário. Se o dono quiser também isso, é outro produto e outro PRE-ADR (§5).

**Fontes.** Focus NFe (`doc.focusnfe.com.br`, índice `llms.txt`; referência principal), NFE.io (`nfe.io/docs`),
Webmania (`webmania.com.br/docs/rest-api-nfe`), PlugNotas (`blog.tecnospeed.com.br/plugnotas`); telas de balcão:
Conta Azul ([checklist](https://ajuda.contaazul.com/hc/pt-br/articles/45640023573645)), Omie
([contingência](https://ajuda.omie.com.br/pt-BR/articles/8708818),
[PDV](https://ajuda.omie.com.br/pt-BR/articles/3812314-checklist-para-configuracao-e-utilizacao-do-pdv)) e Bling
(`ajuda.bling.com.br`, quase todo por trecho de busca: **I**). Nuvem Fiscal não abriu. Nenhuma conta foi criada.

## 1. Como ler a coluna "precisa de A1 real?"

- **Não** — prova com chave gerada no teste e SEFAZ falsa, ou nem toca a SEFAZ. Os testes do adaptador já assinam com
  chave gerada na hora (V: `dfe/sefaz/__tests__/SefazNfeEmissor.test.ts:22`, `generateKeyPairSync`). O mTLS com
  certificado de cliente de teste está previsto no BRIEF (EN-7/EN-8) e ainda não existe.
- **Só a prova final** — constrói-se sem A1; a conferência contra a SEFAZ de verdade espera.
- **Sim** — nem a construção se prova sem certificado ICP-Brasil.

"Sem A1" não quer dizer "liberado": cada item de código continua pedindo `executa`, e os que não têm BRIEF pedem BRIEF.

**O que já há de tela:** o cartão "Documentos fiscais" dentro da venda (`FiscalDocumentsSection.tsx`, montado em
`SaleDetailPanel.tsx`), feito para a NFS-e manual. Documento de outro parceiro aparece só com a situação e o aviso
"emissão automática": sem erro, XML nem cancelamento. Não há lista geral de notas. "Sem tela" abaixo quer dizer isso.

## 2. Antes da 1ª nota (configuração)

| # | Capacidade | Emissores reais | Luminaris hoje | A1 real? | Para ficar igual |
|---|---|---|---|---|---|
| 1 | Subir o certificado, com recusa de vencido, CNPJ errado e senha errada | V (Focus) | Rota existe (`fiscal-certificates`); **sem tela** | Não (certificado de teste) | Tela. O envio do certificado real segue travado pelo D2 |
| 2 | Aviso de certificado vencendo | V (Webmania consulta validade); NA aviso na Focus | **Não existe** o aviso; a consulta do certificado já devolve `diasParaVencer` (`FiscalCertificateDto.ts:23`) | Não | Já no BRIEF (EN-9, 30 dias) |
| 3 | Dados do emitente: razão social, IE, endereço, séries | V (checklist Conta Azul) | Campos no DTO (`FiscalProfileDto.ts`); **a tela não os mostra** (`fiscalProfileForm.ts`) | Não | Pôr na tela. Sem isto o emitente de NFC-e não se configura pela interface |
| 4 | CSC e ID do token | V (Conta Azul) | Rota `nfce-cscs`; sem tela | Não | Tela. O CSC de homologação é o D3 |
| 5 | Número inicial para quem migra de outro emissor na mesma série | V (Conta Azul; Focus permite ajustar) | **Não existe**: a sequência só nasce em 1 (`FiscalDocumentRepository.ts:301-315`) | Não | Definir "próximo número" por série, só para cima. Alternativa sem código: o cliente usar série nova |
| 6 | Cadastro fiscal do produto (NCM, CFOP, CSOSN, `cClassTrib`) | V (checklists) | Rotas (`accounting.ts:469-472`); **sem tela** | Não | Tela. Os valores são do contador (D5) |
| 7 | Lista de pendências antes de emitir | V (Conta Azul, checklist) | Pré-voo devolve 400 com o faltante (prévia e emissão) | Não | Mostrar a lista na tela |

## 3. No balcão (emitir, imprimir, falhar)

| # | Capacidade | Emissores reais | Luminaris hoje | A1 real? | Para ficar igual |
|---|---|---|---|---|---|
| 8 | Botão "emitir NFC-e" no fechamento da venda | I (Bling) | Só NFS-e (`EmitNfseButton.tsx`) | Não | Botão e fluxo (lacuna `bf10`, D6) |
| 9 | NFC-e síncrona, com autorizado, rejeitado e denegado | V (Focus) | Adaptador `sefaz` na `main`; sem prova ponta a ponta | Só a prova final | BRIEF PR-1 e PR-2 |
| 10 | Mais de uma forma de pagamento e troco | V (Focus `formas_pagamento`); NA troco | **Um pagamento só**, sem troco (`nfeMontagem.ts:299`); o DTO já aceita até 100 e `vTroco` | Não | A venda precisa guardar a divisão do pagamento; é mudança no núcleo, não só no XML. "Package Balance" espera o contador |
| 11 | Consumidor não identificado ou com CPF | V (Omie "Cliente Consumidor"; Focus `cpf_destinatario`) | Vem do cliente da venda, com o limite por parâmetro legal (`nfeMontagem.ts:90-129`) | Não | Conferir na tela se dá para informar o CPF na hora (I: hoje depende do cadastro) |
| 12 | DANFCe com QR Code, impressora térmica, reimpressão, logo | V (Focus com logo; Webmania térmica); I impressão térmica na Focus | **Não existe**: 422 `DANFE_NFCE_NO_FE`; o QR não é desenhado | Não | `FE-INCR-NFCE` (D6) |
| 13 | Contingência off-line, automática e manual | V (Focus, Omie, NFE.io) | Serviço e rota (`nfce-contingencia`); sem tela | Só a prova final | Botão e indicador na tela |
| 14 | Consultar se a SEFAZ está no ar | V (Omie "Consulta Status Serviço"); NA na Focus | **Não existe** (URL de `NfeStatusServico4` está no JSON de endpoints, sem método) | Só a prova final | Método no adaptador e indicador. Útil também para decidir a contingência |
| 15 | Mensagem de rejeição com o que fazer | V (Focus `{codigo, mensagem, correcao}`) | Motivo gravado e devolvido pela API | Não | Tela e, para as rejeições mais comuns, texto de correção nosso |

## 4. Depois da nota (consultar, cancelar, guardar, entregar)

| # | Capacidade | Emissores reais | Luminaris hoje | A1 real? | Para ficar igual |
|---|---|---|---|---|---|
| 16 | Lista de notas com filtro por período, tipo e situação | V (Webmania relatórios) | Filtra unidade, venda, status e pendências (`FiscalDocumentDto.ts:29-41`); **sem tela de lista** | Não | Filtros de período e tipo, e a tela |
| 17 | Baixar os XMLs em lote (fechamento do mês) e backup | V (Focus por CNPJ; Webmania) | **Não existe** rota de lote | Não | Rota de exportação por período. Serve ao pacote do contador |
| 18 | Cancelar no prazo e cancelar por substituição | V (Focus ≤ 30 min); I (Bling: depois do prazo é devolução) | 110111 e 110112 no servidor; sem tela; não mexe na venda nem no razão | Só a prova final | Tela que mostra o prazo e diz o que falta estornar |
| 19 | Inutilizar numeração | V (Focus, NFE.io, Webmania) | Rota (`inutilizacoes`); o front não a chama | Só a prova final | Tela |
| 20 | Enviar a nota ao cliente por e-mail ou WhatsApp | V (Focus, PlugNotas, Webmania) | Não existe, **por decisão** (F-MCE-1 (a): fora do produto) | Não | Só muda se o dono reabrir (§6) |
| 21 | Carta de correção (NF-e 55) | V (Focus, NFE.io, Webmania) | Só o tipo declarado na porta (`DfeEmissorPort.ts:325`) | Só a prova final | Fase 6 do BRIEF. Não vale para NFC-e |
| 22 | Notas recebidas contra o CNPJ e manifestação | V (NFE.io, Webmania monitor) | NF-e por upload de XML; busca automática não existe | **Sim** (I: o teste com resposta falsa não prova a distribuição real) | F-PLAN-3, F-MCE-2; fora desta emissão |
| 23 | Homologação separada da produção | V (Focus); I (demais) | Existe (`tpAmb` conferido por documento) | **Sim** para homologar | Fase 2 (gate humano) |
| 24 | Conciliação de NFC-e (evento ECONF) | V (Focus) | Não existe | Só a prova final | Não proposto: nenhum pedido de cliente |

NFS-e e NF-e 55 continuam nas Fases 4 e 5 do BRIEF; (I) as duas também se constroem contra servidor falso sem A1 real.
O item 6 do MAPA (NFC-e "NÃO TEM") e o item 2 (assinar XML) estão superados: o adaptador `sefaz` está na `main`.

## 5. O que anda sem o A1, em ordem

| Ordem | Pacote | Itens | O que falta para começar |
|---|---|---|---|
| 1 | Núcleo nativo contra SEFAZ falsa (BRIEF PR-0, PR-1, PR-2) | 1, 2, 9, 13 | `executa` |
| 2 | Balcão: botão, DANFCe, configuração do emitente, CSC, certificado, produto, contingência, cancelamento, inutilização | 1, 3, 4, 6, 7, 8, 12, 13, 15, 18, 19 | Autorização para o BRIEF `FE-INCR-NFCE` (D6) e depois `executa` |
| 3 | Consulta e guarda: lista com filtros, XML em lote, número inicial, status da SEFAZ | 5, 14, 16, 17 | Entram no mesmo BRIEF do balcão (proposta; não ratificada) |
| 4 | Pagamento dividido e troco | 10 | BRIEF próprio: mexe na venda |
| 5 | Esquema XSD (BRIEF PR-3) | — | D4 (ok para baixar) e `executa`; não precisa de A1 |
| 6 | NT 2026.005 (BRIEF PR-4) | — | D5 (contador) e `executa`; não precisa de A1 |

**Só o A1 real destrava:** a homologação SEFAZ-SP (H-NE-2), a produção (H-NE-3) e a busca de notas recebidas.

**Sem código e sem A1** (dependem do dono ou de terceiros): o parecer (H-NE-1, que não trava a homologação), as
perguntas ao contador (D5), o ok para baixar o XSD (D4) e a autorização do cliente para os XMLs do §6.

**PR aberto na mesma área:** o #1412 (DENIED substituível) mexe em `SefazNfeEmissor.ts` e em `fakeSefaz.ts`; convém
entrar antes do PR-1. O #1409 e o #1410 (re-arme da consulta) não cobrem nenhuma linha acima.

As lacunas de código achadas aqui estão na caixa: `L-20261201-124748-5bbf` (item 3), `124749-3f40` (6), `124751-4b98` (5),
`124752-5ad3` (10), `124754-1432` (16 e 17) e `124755-48d7` (14). Os itens 8 e 12 são a `L-20261128-224204-bf10`.

## 6. O que "idêntico" reabre ou depende do dono

1. **Entregar a nota ao cliente.** Os emissores mandam por e-mail; o F-MCE-1 (a) de 02/10 deixou fora do produto e só
   reabre se um cliente pedir. Este documento **não** o reabre.
2. **XMLs reais para comparar.** Se o 1º cliente já emite NFC-e por outro sistema, alguns XMLs autorizados dele (venda
   simples, com desconto, com dois pagamentos, com CPF) são o gabarito mais forte que existe sem o A1. São dado do
   cliente: pedem autorização dele, não entram no repositório e não vão a serviço externo.
3. **Certificado de teste de outra pessoa.** O BRIEF §0 só trata do A1 do cliente (D2). Para os testes automatizados não
   é preciso certificado real nenhum.
4. **"Já que o A1 não vem agora"** não foi interpretado: não se sabe se é o certificado do cliente, por quanto tempo, nem
   se o parecer (D1) muda. D2 e D3 ficam como estão.
