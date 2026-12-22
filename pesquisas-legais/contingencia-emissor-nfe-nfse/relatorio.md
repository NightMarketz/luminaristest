# Relatório de pesquisa legal — contingencia-emissor-nfe-nfse

**Pergunta:** Quando o autorizador (SEFAZ, ADN/Sefin nacional ou prefeitura de SP) cai, qual a forma e o prazo de contingencia de NF-e 55, NFC-e 65, NFS-e nacional e NFS-e paulistana?
**Aberto em:** 2026-12-22T13:16:42-03:00 · **Atualizado em:** 2026-12-22T13:25:00-03:00
**Método:** acervo ctresb/leis como fonte primária (texto convertido de fonte oficial); fonte oficial
conferida quando há evidência de texto mais novo. Documentos salvos com hash para referência.

<!-- ANALISE -->
## 1. Conclusão
- **NFC-e (65):** a contingência é **obrigatória** ("deverá operar em contingência") e a forma é a geração prévia com autorização posterior (off-line, `tpEmis=9`). Prazo: até o primeiro dia útil subsequente à emissão [D04 cl. 11ª, caput, I e § 1º II]. O EPEC da NFC-e foi **revogado pelo Ajuste SINIEF 43/26, com efeitos a partir de 05/04/2027** [D04 cl. 11ª III e cl. 14ª].
- **NF-e (55):** a contingência é **facultativa** ("poderá operar em contingência"). Formas: SVC (autoriza na hora, sem transmissão posterior), EPEC e FS-DA (transmitir em até 168 horas da emissão) e, desde 03/08/2026, geração prévia nas operações do § 5º-D da cl. 9ª (até o primeiro dia útil subsequente) [D01 cl. 11ª, caput I a IV, §§ 7º e 7º-A].
- **NFS-e de São Paulo (Nota Paulistana):** com a emissão pela internet impedida, o prestador emite RPS, em duas vias, e o substitui por NFS-e até o 10º dia subsequente ao da emissão. O prazo conta do dia seguinte e não se prorroga em dia não útil. Com tomador responsável tributário, o limite é o dia 5 do mês seguinte. Fora do prazo, o RPS perde a validade e há multa [D03 arts. 88, 90, 92].
- **NFS-e nacional:** o Decreto 12.955/2026 define a contingência, manda fornecer "um recibo relativo à prestação de serviço nos termos da documentação técnica" e transmitir o arquivo depois que o problema cessar [D02 arts. 136 a 138]. **Não achei, em fonte oficial, a documentação técnica nem o ato conjunto RFB/CGIBS que fixem a forma do recibo e o prazo.**

## 2. Fundamentação
| Ponto | Norma (art.) | Fonte | Trecho literal |
|---|---|---|---|
| NFC-e obrigatória | Aj. SINIEF 19/16 cl. 11ª caput | [D04] | "o contribuinte deverá operar em contingência" |
| NFC-e prazo | Aj. SINIEF 19/16 cl. 11ª § 1º II (red. Aj. 43/26, efeitos 05.04.27; a redação até 04.04.27 dá o mesmo prazo na alínea "a") | [D04] | "até o primeiro dia útil subsequente, contado a partir de sua emissão" |
| EPEC da NFC-e sai | Aj. SINIEF 43/26 | [D04] | "Revogado o inciso III da cláusula décima primeira pelo Ajuste SINIEF 43/26, efeitos a partir de 05.04.27." |
| NF-e facultativa | Aj. SINIEF 07/05 cl. 11ª caput | [D01] | "o contribuinte poderá operar em contingência" |
| NF-e 168 h | Aj. SINIEF 07/05 cl. 11ª § 7º | [D01] | "até o prazo limite de cento e sessenta e oito horas da emissão da NF-e" |
| RPS em SP | Decreto 53.151/2012 art. 88 | [D03] | "no caso de eventual impedimento da emissão da NFS-e por meio da internet, o prestador de serviços emitirá RPS" |
| RPS prazo | Decreto 53.151/2012 art. 92 | [D03] | "até o 10º (décimo) dia subsequente ao de sua emissão" |
| NFS-e nacional | Decreto 12.955/2026 art. 136 p. único | [D02] | "deverá ser fornecido um recibo relativo à prestação de serviço nos termos da documentação técnica" |
| Sem transmissão posterior | Decreto 12.955/2026 art. 123 II | [D02] | "houver a emissão em contingência sem a posterior transmissão" |

## 3. Vigência conferida
- As quatro fontes foram baixadas do órgão oficial em 22/12/2026 (os Ajustes SINIEF e o decreto municipal não estão no acervo `ctresb/leis`).
- O `baixar` avisou que o texto do Aj. 19/16 mudou desde 01/12/2026 (entrou o Aj. 43/26) e o do Aj. 07/05 desde 22/10/2026 (lista de alterações até o Aj. 41/26). Dossiês que citam as versões antigas: `nfce-balcao-impressao-2026-12` D01 e `nfe-danfe-ibscbs-nt2026010` D01.
- Decreto 12.955/2026, art. 619: os arts. 136 a 138 não estão entre as exceções com efeito em 2027. Não conferi se pertencem ao capítulo com efeito no quarto mês após a publicação (inferido: em vigor).

## 4. Ambiguidades (só o que precisa de decisão humana)
- **NFS-e nacional sem prazo achado.** Leitura 1: sem prazo nacional, basta transmitir "após a cessação do problema" (art. 138). Leitura 2: vale o prazo do município, se houver. A mais segura: transmitir assim que o serviço voltar e tratar um dia útil como limite interno. Pergunta ao contador: "Qual documento técnico da NFS-e nacional define o recibo do art. 136, parágrafo único, do Decreto 12.955/2026 e o prazo para transmitir a DPS depois da contingência?"

## 5. Lacunas
- Documentação técnica da NFS-e nacional sobre contingência e o ato conjunto RFB/CGIBS do art. 123 II: não encontrados. Uma busca na web só devolveu decretos municipais (pista, não fonte).
- MOC 7.0 Anexo III (manual de contingência da NF-e) e NT 2014.001 v1.41 (EPEC): não lidos nesta pesquisa.
- Norma de outros municípios que não aderiram ao ambiente nacional: fora da pergunta.
<!-- /ANALISE -->

## Fontes consultadas
- **[D01]** AJUSTE SINIEF 7/05 — Conselho Nacional de Política Fazendária CONFAZ — Órgãos federais (Receita, ANPD, INSS, etc.)  
  Link oficial: <https://www.confaz.fazenda.gov.br/legislacao/ajustes/2005/AJ007_05>  
  Baixado em 2026-12-22T13:17:03-03:00 · arquivo local `docs/D01_AJ007_05.html` · SHA-256 `0d9a6747b75485cb19d2c057b084ec5e349f4b079fc7771c266157de78f71dc0`  
  ⚠ TEXTO MUDOU desde 2026-10-22. Dossiês que citaram a versão anterior: nfe-danfe-ibscbs-nt2026010 D01. Conferir se a conclusão deles ainda vale
- **[D02]** d12955 — Presidência - legislação federal  
  Link oficial: <https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2026/decreto/d12955.htm>  
  Baixado em 2026-12-22T13:17:34-03:00 · arquivo local `docs/D02_d12955-htm.html` · SHA-256 `d45ef02ca9bbddba8143ee4dd9086358641f942cf981d62ee51af502060620ff`
- **[D03]** DECRETO Nº 53.151 DE 17 DE MAIO DE 2012 « Catálogo de Legislação Municipal — Órgãos federais (Receita, ANPD, INSS, etc.)  
  Link oficial: <https://legislacao.prefeitura.sp.gov.br/decreto-53151-de-17-de-maio-de-2012>  
  Baixado em 2026-12-22T13:17:34-03:00 · arquivo local `docs/D03_decreto-53151-de-17-de-maio-de-2012.html` · SHA-256 `61fd9b18c6e7813aefe21a18d0de2ed0a849d1534e3814401218c327b976285f`
- **[D04]** AJUSTE SINIEF 19/16 — Conselho Nacional de Política Fazendária CONFAZ — Órgãos federais (Receita, ANPD, INSS, etc.)  
  Link oficial: <https://www.confaz.fazenda.gov.br/legislacao/ajustes/2016/AJ_019_16>  
  Baixado em 2026-12-22T13:17:34-03:00 · arquivo local `docs/D04_AJ_019_16.html` · SHA-256 `2ddb683dad29524d21ab3be1ee1d212cba8e01d7e807e85f88380d0f79125466`  
  ⚠ TEXTO MUDOU desde 2026-12-01. Dossiês que citaram a versão anterior: nfce-balcao-impressao-2026-12 D01. Conferir se a conclusão deles ainda vale

## Registro de buscas
_Nenhuma busca registrada._
