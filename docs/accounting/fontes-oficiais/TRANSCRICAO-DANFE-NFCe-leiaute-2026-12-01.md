# DANFE NFC-e: leiaute de impressão (fonte oficial)

Coleta para o BRIEF [`FE-INCR-NFCE`](../FE-INCR-NFCE-brief.md). Data de acesso: **01/12/2026** (download autorizado pelo
dono no chat: "Sim, pode baixar"). Completa o que a transcrição de 29/10
([`TRANSCRICAO-NFCe-QRCode-contingencia-2026-10-29.md`](TRANSCRICAO-NFCe-QRCode-contingencia-2026-10-29.md)) não cobriu:
lá ficaram o QR Code, as URLs por UF e a contingência; aqui, os §§2 e 3 (o papel).

## 0. Documento

É o **D01** da transcrição de 29/10, baixado de novo: mesmo nome, mesmo tamanho e **mesmo sha256**.

| ID | Documento | URL oficial | Bytes | sha256 |
|---|---|---|---|---|
| D01 | Manual de Padrões Técnicos do DANFE NFC-e e QR Code, **Versão 6.0, Março de 2025**, 40 páginas (`20250324 - Manual_de_Especificações_Técnicas_do_DANFE_NFC-e_QR_Code.pdf`) | https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=k/IuuaW4YiY= | 1.887.904 | `bf906cc212f1edd19b1df7d1cdf4fbf5e73c3fec77567b6e69fa74453c95db5e` |

PDF e figuras **não** entram no repositório ([`LEIA-ME.md`](LEIA-ME.md)). Texto extraído com `pypdf`; figuras extraídas
com `pypdf` + PIL e vistas uma a uma (algumas saem pretas na extração: o exemplo de contingência da p. 13 e os da
p. 15 não foram lidos por imagem). As páginas citadas são as do arquivo PDF.

**Como ler:** entre aspas está o texto que o manual manda imprimir, copiado. O resto é a regra, resumida. "A critério da
UF" **não** é regra para SP: a legislação paulista não foi pesquisada.

## 1. Considerações de impressão (§2, p. 6–7)

- A impressão é feita pelo aplicativo do contribuinte, em impressora comum (não fiscal), a partir do XML da NFC-e.
- Não entra no DANFE informação que não esteja no XML da NFC-e, exceto o que vem no XML de retorno da autorização
  (ex.: protocolo, `cMsg`, `xMsg`).
- DANFE **resumido** (sem itens): só se a UF permitir **e** o consumidor pedir. Quem aceitou o resumido pode pedir depois
  o completo, sem custo; o prazo para pedir é o da garantia da mercadoria (CDC).
- Entregar o XML ao consumidor é dispensado, salvo pedido feito antes de iniciada a emissão.
- A legislação estadual **pode** permitir, por opção do adquirente, envio eletrônico ou da chave no lugar do papel, ou o
  resumido.
- Texto legível e papel durável por **no mínimo 6 meses**.

## 2. Divisões do cupom (§3.1, p. 7–15)

Figuras 1A (QR na lateral) e 1B (QR centralizado) mostram a ordem das divisões. Na 1B, consumidor e identificação da
nota ficam **acima** do QR.

### I — Cabeçalho (§3.1.1, p. 8)

| Informação | Tag |
|---|---|
| CNPJ do emitente, máscara `99.999.999/9999-99`, ou CPF, máscara `999.999.999-99` | `CNPJ` (C02) / `CPF` (C02a) |
| Razão social ou nome | `xNome` (C03) |
| Endereço completo, **sem** o país | — |
| “Documento Auxiliar da Nota Fiscal de Consumidor Eletrônica” | texto fixo |

Logotipo da empresa ou da NFC-e, no canto esquerdo: **a critério do emissor**. A inscrição estadual não está na lista.

### II — Detalhe dos itens (§3.1.2, p. 8–9)

Posição e forma não são reguladas. Mínimo obrigatório quando a divisão existe: Código (`cProd`, I02), Descrição
(`xProd`, I04), Qtde (`qCom`, I10), Un (`uCom`, I09), Valor unit. (`vUnCom`, I10a), Valor total (`vProd`, I11). Valores
com vírgula decimal e ponto de milhar. A divisão não existe no DANFE resumido.

Casas decimais no XML (MOC 7.0, transcrição de 26/10): `qCom` até 4 (`11v0-4`), `vUnCom` até 10 (`11v0-10`).

### III — Totais (§3.1.3, p. 9–10)

| Linha | Regra | Tag que o manual cita |
|---|---|---|
| “Qtde. Total de Itens” | número de itens **distintos** na nota, não a soma das quantidades | nenhuma |
| “Valor Total R$” | soma dos valores totais dos itens | nenhuma |
| Acréscimos (frete, seguro, outras despesas) / Desconto | **só se existir** acréscimo ou desconto | `vFrete`, `vSeg`, `vDesc`, `vOutro` (W08, W09, W10, W15) |
| “Valor a Pagar R$” | **só se existir** acréscimo ou desconto | `vNF` (W16) |
| Forma de pagamento | uma por forma, com o valor parcial | `tPag` (YA02) |
| Valor pago | por forma | `vPag` (YA03) |
| Troco | obrigatório (NT 2016.002) | `vTroco` (YA09) |

A critério da UF, acréscimo e desconto podem vir discriminados por item (I15, I16, I17, I17a).

### IV — Consulta por chave (§3.1.4, p. 10)

Começa com “Consulte pela Chave de Acesso em”, seguido da URL pública de consulta da UF (a que está no XML, tag
`ZX-03`), e a chave em **11 blocos de 4 dígitos**, um espaço entre blocos.

### V — QR Code (§3.1.5 p. 10–11 e §3.4 p. 18)

À esquerda das divisões VI e VII (figura 4) **ou** centralizado (figura 5). Mínimo **25 × 25 mm**, sendo 22 mm de
conteúdo e 3 mm de margem segura; acima de 25 mm, margem segura de 10% da dimensão total.

### VI — Consumidor (§3.1.6, p. 11–12)

À direita ou antes da divisão V. Em caixa alta, conforme o caso: “CONSUMIDOR CNPJ:” (`CNPJ`, E02), “CONSUMIDOR CPF:”
(`CPF`, E03) ou “CONSUMIDOR Id. Estrangeiro:” (`idEstrangeiro`, E03a) — só quando o dado está no XML por: valor ≥
R$ 10.000 (a UF pode baixar), entrega em domicílio ou pedido de identificação. Nome e endereço podem entrar; **na entrega
em domicílio, nome e endereço de entrega são obrigatórios**. Sem identificação, e abaixo daquele valor e sem entrega:
“CONSUMIDOR NÃO IDENTIFICADO”.

### VII — Identificação e protocolo (§3.1.7, p. 12)

- Número (`nNF`, B08) e série (`serie`, B07).
- Data e hora de emissão (`dhEmi`, B09), **convertida para o horário local** (o manual diz que o XML a traz em UTC).
- “Protocolo de autorização:” + número (`nProt`, PR09), e a data e hora da autorização (`dhRecbto`, PR08), também
  convertida para o horário local.
- Em contingência, o protocolo é **suprimido**.

### VIII — Mensagem fiscal (§3.1.8, p. 12–14)

- Conteúdo de `infAdFisco`; a critério da UF, o `xMsg` do retorno da autorização.
- **Homologação:** obrigatório, centralizado e em caixa alta, nesta área:
  “EMITIDA EM AMBIENTE DE HOMOLOGAÇÃO – SEM VALOR FISCAL” (travessão no meio).
- **Contingência:** obrigatório, em destaque e em duas linhas, “EMITIDA EM CONTINGÊNCIA” / “Pendente de autorização”, em
  **dois lugares**: abaixo do cabeçalho (centralizado) e abaixo da identificação da nota (divisão VII).
- **Contingência, segunda via:** fica no estabelecimento à disposição do Fisco até a autorização; ao lado da data e hora
  de emissão, “Via do Estabelecimento”. A UF pode dispensar. A alternativa de guardar só o XML exige termo no livro
  modelo 6 ou declaração prévia, segundo disciplina da UF.

### IX — Mensagem do contribuinte (§3.1.9, p. 14)

- Conteúdo de `infCpl` (Z03).
- Mensagem que não está no XML vem **depois** do fim do DANFE.
- **Lei 12.741/2012** (§3.1.9.1): imprimir a carga tributária é **a critério do emissor**. Os campos são `vTotTrib` por
  item e no documento, não obrigatórios. O manual diz que a lei também aceita painel afixado ou meio eletrônico no
  estabelecimento. A obrigação legal em si (Lei 12.741, art. 1º; painel ou outro meio, art. 1º §2º) está no
  [dossiê](../../../pesquisas-legais/lei-12741-cupom-nfce/relatorio.md).

## 3. Papel (§3.3, p. 18)

Largura mínima de **56 mm**; margens laterais de **no mínimo 2 mm** em cada lado; outros tamanhos, inclusive A4, são
permitidos. Proibido imprimir em ECF, mesmo como relatório gerencial.

## 4. Exemplos (§3.2, p. 15–17): ilustrativos, e divergem do texto

São "exemplos hipotéticos": (1) vários itens sem consumidor, completo e resumido; (2) dois itens, dois pagamentos,
desconto, frete, entrega e consumidor identificado; (3) logotipo e contingência, duas vias.

| Ponto | Texto (§3.1) | Figura |
|---|---|---|
| Rótulos dos totais | “Qtde. Total de Itens”, “Valor Total R$” | "Qtde. total de itens", "Valor total R$" |
| Acréscimo e desconto | um título combinado | linhas separadas "Desconto" e "Frete" |
| Consumidor | “CONSUMIDOR CPF:” | também "CONSUMIDOR - CPF …" ou "CONSUMIDOR CPF: …" |
| Data da autorização | junto do protocolo | linha própria "Data de autorização" |
| Vias em contingência | “Via do Estabelecimento” | "Via consumidor" / "Via empresa" |
| Colunas dos itens | Código, Descrição, Qtde, Un, Valor unit., Valor total | "Código Descrição Qtde UN Vl Unit Vl Total" |

Para o que o manual manda entre aspas, o BRIEF segue o **texto**.
