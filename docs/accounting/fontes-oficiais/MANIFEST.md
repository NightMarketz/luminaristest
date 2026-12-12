# Fontes oficiais — manifesto

Gerado por `node scripts/baixar-fontes-oficiais.mjs` em **2026-09-10**; 9 normas do X6 acrescentadas em **2026-09-15** (`--so=<id>` por entrada — o script reescreve o manifesto só com a última; linhas acrescentadas à mão com o mesmo sha256).

Os arquivos desta pasta **não vão pro git** (só este manifesto vai). Para repor:
rode o script. Para saber se o órgão reeditou algum documento sem trocar a URL:
rode com `--forcar` e compare o sha256 — hash diferente = documento novo, e o BRIEF
que citava o antigo precisa ser reconferido.

| id | assunto | documento | arquivo | bytes | sha256 (12) |
|---|---|---|---|--:|---|
| in-1700-2017 | Imobilizado — taxas de depreciacao (Anexo III) | IN RFB 1.700/2017 (texto multivigente + 14 anexos) | `IN-RFB-1700-2017.json` | 2.654.791 | `f92f341685cb` **[ERRATA 10/10 — `docs/plano/PERGUNTAS-DE-LEI-2026-10-10.md` §10.2]** defasado: a IN RFB 2.343 (17/09/2026) alterou o art. 33 §1º II a e §4º (o §7º, 16%, não mudou). Rebaixar o JSON antes de usar o art. 33 (`pesquisa-lei-2026-10-10/irpj-sped.md`). |
| in-2003-2021 | Retificacao da ECD | IN RFB 2.003/2021 | `IN-RFB-2003-2021-ECD.json` | 54.552 | `c508c8a37d17` |
| in-2004-2021 | Retificacao da ECF | IN RFB 2.004/2021 | `IN-RFB-2004-2021-ECF.json` | 48.771 | `11b9af63d919` |
| manual-ecf-l12 | ECF Fase 3 — blocos L/M/N, e-Lalur | Manual de Orientacao do Leiaute 12 da ECF (ADE Cofis 02/2026) | `Manual-ECF-Leiaute-12.pdf` | 6.410.931 | `7216ec2bd62d` |
| manual-ecd-l9 | ECD / J930 — o campo que trava o PVA (D8) | Manual de Orientacao do Leiaute 9 da ECD (ADE Cofis 01/2026) — **Atualização: maio de 2026**, 236 pp. (D-2026-10-17-MANUAL-ECD-L9-MAIO; a de janeiro, `7ddf47755f61`, saiu da página oficial) | `Manual-ECD-Leiaute-9.pdf` | 2.990.432 | `bc63f0a893ce` |
| tabelas-dinamicas-ecf | X2 (plano referencial) + linhas de L/M/N/P (TIPO e FORMULA) | Tabelas Dinamicas e Planos Referenciais da ECF, Leiaute 12 (28/05/2026) | `RFB-Tabelas-Dinamicas-ECF-Leiaute-12.xlsx` | 1.724.077 | `366b8d9030a0` |
| guia-efd-contrib | EFD-Contribuicoes | Guia Pratico da EFD-Contribuicoes v1.35 | `Guia-Pratico-EFD-Contribuicoes-v1.35.pdf` | 4.105.830 | `60eace459169` |
| indice-sped | PVA e manuais — indice | Indice de manuais e validadores do SPED | `SPED-indice-manuais.html` | 40.577 | `d63a09d5e50a` |
| indice-efd-manuais | EFD-Contribuicoes — indice de versoes do guia | Pasta de manuais da EFD-Contribuicoes (todas as versoes) | `EFD-Contribuicoes-indice-manuais.html` | 30.852 | `403547ee7f34` |
| nfse-manual-emissor | Emissao NFS-e — API do Emissor Publico Nacional | Manual dos Contribuintes — Emissor Publico, API (6 pg, aponta pro Anexo I) | `NFSe-manual-contribuintes-emissor-publico-API.pdf` | 188.158 | `ac2f36e34ff5` |
| nfse-manual-adn | Emissao NFS-e — APIs do ADN (distribuicao) | Manual dos Contribuintes — Guia de Utilizacao das APIs do ADN | `NFSe-manual-contribuintes-APIs-ADN.pdf` | 201.769 | `9ffc97d8b1be` |
| nfse-manual-judicial | Emissao NFS-e — decisao administrativa/judicial | Manual dos Contribuintes — Emissao por Decisao Administrativa ou Judicial | `NFSe-manual-emissao-decisao-judicial.pdf` | 251.371 | `f6d39849f57e` |
| nfse-xsd | Emissao NFS-e — esquemas XSD (DPS, NFS-e, eventos) | NFSe-ESQUEMAS_XSD v1.01 (09/02/2026) | `NFSe-ESQUEMAS_XSD-v1.01.zip` | 65.640 | `e7935cbd9470` |
| nfse-anexo-i | Emissao NFS-e — leiaute e regras de negocio da DPS/NFS-e | ANEXO I — SEFIN/ADN, DPS e NFS-e, v1.01 (09/02/2026) | `NFSe-ANEXO-I-leiaute-DPS-NFSe-v1.01.xlsx` | 215.196 | `de5bc492959e` |
| nfse-anexo-ii | Emissao NFS-e — eventos (cancelamento, substituicao) | ANEXO II — Pedido de Registro de Evento e Eventos, v1.01 (22/01/2026) | `NFSe-ANEXO-II-eventos-v1.01.xlsx` | 51.527 | `5abe83d7e510` |
| nfse-anexo-a | Emissao NFS-e — municipio IBGE / pais ISO2 | ANEXO A — Municipio IBGE e Paises ISO2, v1.00 (10/12/2025) | `NFSe-ANEXO-A-municipios-paises-v1.00.xlsx` | 218.140 | `238b715ab2dc` |
| nfse-anexo-b | ISS — lista de servico nacional / NBS (casa com a LC 116) | ANEXO B — NBS2 e Lista de Servico Nacional, v1.01 (22/01/2026) | `NFSe-ANEXO-B-lista-servico-nacional-v1.01.xlsx` | 85.008 | `e74b0be8ad20` |
| nfse-anexo-c | Reforma tributaria — indicadores de operacao IBS/CBS na NFS-e | ANEXO C — INDOP IBS/CBS, v1.01 | `NFSe-ANEXO-C-INDOP-IBS-CBS-v1.01.xlsx` | 13.746 | `f59f066c5c35` |
| lc-116-2003 | ISS — lista de servicos e local da prestacao | Lei Complementar 116/2003 | `LC-116-2003.html` | 104.392 | `fb5f18220177` |
| manual-mit | DCTFWeb — apuracao e confissao de tributos | Manual de Orientacao do MIT 1.0.14.02 (jan/2025) | `Manual-MIT-1.0.14.02.pdf` | 1.791.656 | `49da7ca21177` |
| apis-mit | D4 — o MIT tem API (decide contratar Integra Contador) | Anuncio das APIs do MIT no Integra Contador (abr/2025) | `RFB-noticia-APIs-MIT-2025-04.html` | 55.470 | `9a425746eda9` |
| cnab240 | Remessa e retorno — CNAB 240 | FEBRABAN Layout Padrao 240 posicoes, versao 10.11 (31/07/2023) | `FEBRABAN-CNAB240-v10.11.pdf` | 4.342.675 | `246c9e261e95` |
| febraban-portal | Remessa e retorno — indice de versoes | Portal FEBRABAN — layout 240 | `FEBRABAN-portal-layout-240.html` | 85.790 | `d0f751fe8c48` |
| rir-2018 | Custo de aquisicao — tributo recuperavel nao integra o custo (art. 301 §3) | Decreto 9.580/2018 (RIR/2018) | `Decreto-9580-2018-RIR.html` | 2.944.670 | `08623894666c` |
| lei-10637-2002 | PIS nao-cumulativo — credito 1.65% (art. 2/3) | Lei 10.637/2002 | `Lei-10637-2002-PIS.html` | 238.160 | `811b878b1ade` |
| lei-10833-2003 | COFINS nao-cumulativa — credito 7.6% (art. 2/3). monofasico sem credito (art. 3 §2 II) | Lei 10.833/2003 | `Lei-10833-2003-COFINS.html` | 531.890 | `f89ed8a3ea62` |
| lei-14592-2023 | ICMS fora da base do credito de PIS/COFINS (art. 6) | Lei 14.592/2023 | `Lei-14592-2023.html` | 74.825 | `ee873f914ada` |
| lei-10147-2000 | Monofasico — farmacia/perfumaria (NCM. F-X6-7 a) | Lei 10.147/2000 | `Lei-10147-2000-monofasico-farmacia.html` | 35.624 | `2d43d0001ac4` |
| lei-10485-2002 | Monofasico — autopecas/veiculos (NCM. F-X6-7 a) | Lei 10.485/2002 | `Lei-10485-2002-monofasico-autopecas.html` | 40.944 | `8ba63d7b856a` |
| lei-10865-2004 | PIS/COFINS-Importacao e aliquotas por produto (monofasico. F-X6-7 a) | Lei 10.865/2004 | `Lei-10865-2004.html` | 389.869 | `5c7376321f17` |
| lei-9718-1998 | Monofasico — combustiveis (art. 4. F-X6-7 a) | Lei 9.718/1998 | `Lei-9718-1998.html` | 196.422 | `a71cf61cb7b3` |
| lei-13097-2015 | Monofasico — bebidas frias (art. 14 NCM; arts. 17/28/29/30 credito) | Lei 13.097/2015 | `Lei-13097-2015-bebidas-frias.html` | 638.654 | `c6679a9a9fa3` |
| lc-123-2006 | Simples Nacional — sem credito pelo regime normal (art. 23; §4 f4); Anexos I–V (X14 PR-1) | Lei Complementar 123/2006 — **rebaixada 2026-10-07** (Planalto reeditou: sha anterior `316d1f9c07ff`) | `LC-123-2006-Simples.html` | 1.622.252 | `07ee7d3adc22` |
| tabela-4310-efd | Monofasico — correspondencia PRODUTO -> NCM dos combustiveis (o que a Lei 9.718 art. 4 nao traz) | Tabela 4.3.10 da EFD-Contribuicoes, versao 1.25 (30.03.2026) | `TABELA-4310-EFD-CONTRIBUICOES-v1.25.txt` | 85.624 | `f6a000e5e898` |
| moc70-visao-geral | SIG-NFE — padrao de assinatura digital da NF-e 4.00 (§4.2.3-4.2.5) | Manual de Orientacao ao Contribuinte (MOC) versao 7.0 — Visao Geral, NF-e e NFC-e | `MOC-7.0-Visao-Geral.pdf` | 4.304.647 | `f664dcf94b77` |
| moc70-anexo-i | SIG-NFE — regras de rejeicao do certificado/assinatura (E/F) e quem assina por serie (B07) | MOC 7.0 Anexo I — Leiaute e Regras de Validacao da NF-e e NFC-e | `MOC-7.0-Anexo-I.pdf` | 4.106.196 | `5eb4cf2010b1` |
| doc-icp-04 | SIG-NFE — formato dos otherName CPF/CNPJ do certificado ICP-Brasil | DOC-ICP-04 v8.3 (Resolucao CG ICP-Brasil 179/2020 compilada; 7.1.2.2 pela Res. 211/2024) | `DOC-ICP-04-v8.3.pdf` | 732.810 | `0603dbb47ea9` |
| nfse-guia-emissor-web | Emissao NFS-e — modo manual (ficha espelho do portal, FE-INCR-DFE C.1) | Guia do Emissor Publico Nacional Web v1.2 (gov.br/nfse, documentacao atual) — mesmo sha do BRIEF BE-INCR-DFE-MANUAL (27/09) | `NFSe-Guia-Emissor-Publico-Nacional-Web-v1.2.pdf` | 4.849.267 | `85982d1ee76b` |
| nfse-anexo-iv-adn | Emissao NFS-e — ADN (X10i) | ANEXO IV — ADN, v1.00 (16/12/2025) `anexo_iv-adn-snnfse-v1-00-20251216.xlsx` | `NFSe-ANEXO-IV-ADN-v1.00.xlsx` | 26.231 | `fa778d0b6e58` |
| nfe-nt-2025-002-v151 | Reforma tributaria — IBS/CBS na NF-e/NFC-e (X10a, PRE-ADR IBS/CBS) | NT 2025.002-RTC v1.51 (julho/2026; portal: publicada 04/08/2026, `conteudo=AKD/muSmiIY=`) | `NFe-NT-2025.002-v1.51.pdf` | 2.182.361 | `a4aaaa181522` **[ERRATA 10/10 — `docs/plano/PERGUNTAS-DE-LEI-2026-10-10.md` §10.2]** existe a **v1.52** (01/10/2026), não baixada; a v1.51 do corpus está defasada (`pesquisa-lei-2026-10-10/piscofins-icms.md`). |
| nfe-nt-2025-002-v152 | Reforma tributaria — grupo UB (IBS/CBS/IS) da NF-e/NFC-e, X10a PR-0/PR-6 (F-NFCE-12b b, F-NFCE-E1-7 a) | NT 2025.002-RTC **v1.52** (portal: publicada 01/10/2026, `conteudo=HXPO8VLbh4o=`); texto extraido em `TRANSCRICAO-NT2025002-v152-UB-2026-10-26.md` | `NFe-NT-2025.002-v1.52.pdf` | — | `54ed89332704` |
| nfe-nt-2025-001-v103 | QR Code v3 da NFC-e; `tPag` 91 (RV YA03-10/30) — X10a EMENDA-1/3 | NT 2025.001 **v1.03** (setembro/2025, producao 03/11/2025, `conteudo=NvuzQGYd6E8=`) | `NFe-NT-2025.001-v1.03.pdf` | — | `333b69f71deb` |
| nfe-nt-2026-006 | Split payment — vinculacao DF-e × transacao de pagamento (onda 3) | NT 2026.006 v1.00 (agosto/2026; portal: publicada 25/08/2026, `conteudo=k7zG06n5M6I=`) | `NFe-NT-2026.006-v1.00.pdf` | 767.681 | `47a65abde315` |
| nfe-nt-2026-007 | NF-e por contribuinte exclusivo do IBS/CBS (sem IE; Ato 4 § 4º) | NT 2026.007 v1.00 (julho/2026; portal: publicada 04/08/2026, `conteudo=jVEAeMhv83w=`) | `NFe-NT-2026.007-v1.00.pdf` | 733.482 | `559fcd7d1b49` |
| res-cgsn-140-2018 | Simples — PGDAS-D (art. 38), DAS dia 20 (art. 40), Defis 31/03 (art. 72), livro caixa (art. 63), fator r (art. 26), segregacao (art. 25) | Resolucao CGSN 140/2018, texto multivigente (idAto 92278) + 24 anexos. **Compilacao da RFB vai ate a Res. CGSN 183/2025 — a 191/2026 NAO esta compilada** | `Res-CGSN-140-2018.json` | 1.460.719 | `8d9b024965c1` **[ERRATA 10/10 — `docs/plano/PERGUNTAS-DE-LEI-2026-10-10.md` §10.2]** falso: o arquivo do corpus (sha `8d9b024965c1`) já traz as Res. CGSN 190 e 191/2026 (conferido em `pesquisa-lei-2026-10-10/simples-nfse.md`). |
| res-cgsn-140-2018-anexo-xi | MEI — Anexo XI, ocupacoes permitidas (Tabelas A e B); fonte do fixture `anexo-xi-res-cgsn-140-2018.json` | Resolucao CGSN 140/2018, Anexo XI — binario id 81177 ("Anexo XI.pdf"), redacao da Res. CGSN 182/2025, vigencia 01/10/2025. Baixado e conferido em 2026-10-09 (copiado a mao; mesmo sha do BRIEF SIMPLES-PISO-ANEXO-XI) | `Res-CGSN-140-2018-Anexo-XI.pdf` | 568.798 | `cb3845804f3c` |
| manual-pgdas-defis | Simples — arvore de atividades/segregacoes do PGDAS-D (item 6.5) e campos da Defis (item 9.4) | Manual do PGDAS-D e DEFIS, **versao 17/06/2025** (URL ainda diz `_2018_V4`); sem IBS/CBS | `Manual-PGDAS-D-DEFIS-2018-v4.pdf` | 6.516.324 | `e73b2bfc7ede` |
| rfb-noticia-cgsn-191 | Simples — NFS-e nacional obrigatoria para ME/EPP desde 01/11/2026 (Res. CGSN 191/2026) | Noticia RFB, ago/2026 (o texto da resolucao nao esta compilado no Normas) | `RFB-noticia-CGSN-191-2026-NFSe.html` | 199.485 | `be6cc4a38faf` |
| lei-12592-2012 | Simples — salao-parceiro: cota do profissional fora da receita bruta (art. 1o-A §§ 4o e 5o) | Lei 12.592/2012, compilada (red. Lei 13.352/2016) | `Lei-12592-2012-salao-parceiro.html` | 21.926 | `b31a63e3a20f` |
| ricms-sp-313e | Simples — ICMS-ST de perfumaria/higiene em SP (arts. 313-E e 313-F) | RICMS/SP (Decreto 45.490/2000), pagina dos arts. 313-E a 313-F | `RICMS-SP-art313E-313F.html` | 158.517 | `76c6377a3513` |
| portaria-sre-94-2025 | Simples — perfumaria/higiene SAI da ST em SP a partir de 01/04/2026 (arts. 1o e 4o) | Portaria SRE 94/2025 (SP) | `Portaria-SRE-94-2025-SP.html` | 148.094 | `68c1b46cafca` |
| res-cgsn-196-2026-anexos | Simples — Anexos I a V da Res. CGSN 140 na redação da Res. CGSN 196/2026 (art. 3º), 2027 em diante; paridade com a semente (BE-INCR-SIMPLES-CGSN-196 item 4) | transcrição dos anexos 87477–87481 do ato 154694 (RFB, visão multivigente, baixados em 25/11/2026 no dossiê `pesquisas-legais/dp-tabelas-irrf-das-sst` D11–D15; gerada por `scripts/gen-simples-anexos.mjs --transcrever-196`) | `TRANSCRICAO-SIMPLES-ANEXOS-RES-CGSN-196-2026-11-25.txt` | 33.948 | `cb3e6b089199` |

## Texto versionado nesta pasta

Os únicos arquivos desta pasta que vão para o git, além deste manifesto e do `LEIA-ME.md`. Cada um com a fonte (o `id`
da tabela acima ou a URL oficial) e a data em que o texto foi lido. A versão do arquivo é a do git (`git log -- <arquivo>`).
A matriz de achados (`docs/plano/decisoes/D-2026-11-27-MATRIZ-DE-ACHADOS.md`, RF-11 e onda 2b) só aceita norma como
referência lida quando o arquivo citado está **nesta tabela**: arquivo novo na pasta entra aqui no mesmo commit.
O teste `scripts/fontes-oficiais-manifest.test.mjs` (job "Scripts – node --test" do CI) confere a tabela nos dois sentidos
e o sha256 citado logo depois de um arquivo versionado (o do conteúdo do git, fim de linha LF).

| arquivo | o que é | fonte | data |
|---|---|---|---|
| `IN-RFB-1700-2017.txt` | texto extraído da IN RFB 1.700/2017 multivigente (**defasado**: ver a errata de `in-1700-2017` acima) | `in-1700-2017` | 2026-09-10 |
| `IN-RFB-2003-2021-ECD.txt` | texto extraído da IN RFB 2.003/2021 multivigente | `in-2003-2021` | 2026-09-10 |
| `IN-RFB-2004-2021-ECF.txt` | texto extraído da IN RFB 2.004/2021 multivigente | `in-2004-2021` | 2026-09-10 |
| `Res-CGSN-140-2018.txt` | texto extraído da Res. CGSN 140/2018 multivigente | `res-cgsn-140-2018` | 2026-09-29 |
| `Res-CGSN-196-2026-Anexos-III-IV.txt` | Anexos III e IV da Res. CGSN 196/2026 (anexos 87479 e 87480), texto do `pdftotext` | `res-cgsn-196-2026` | 2026-11-28 |
| `Res-CGSN-196-2026.txt` | texto extraído da Res. CGSN 196/2026 multivigente | `res-cgsn-196-2026` | 2026-11-28 |
| `TABELA-4310-EFD-CONTRIBUICOES-v1.25.txt` | Tabela 4.3.10 da EFD-Contribuições v1.25, texto do `.doc` (extração com perda: ver `tabela-4310-efd` abaixo) | `tabela-4310-efd` | 2026-09-27 |
| `TRANSCRICAO-DANFE-NFCe-leiaute-2026-12-01.md` | Manual do DANFE NFC-e e QR Code v6.0, §§ 2–3 (leiaute) | `manual-danfe-nfce-v60` | 2026-12-01 |
| `TRANSCRICAO-IT2025002-v170-tabelas-IBSCBS-2026-10-27.md` | IT 2025.002 v1.70: CST, cClassTrib e cCredPres do IBS/CBS | Portal NF-e › Documentos › Diversos (URLs e sha256 no cabeçalho do arquivo) | 2026-10-27 |
| `TRANSCRICAO-LC214-art10-pagamento-antecipado-2026-09-27.md` | LC 214/2025, art. 10 | `lc-214-2025` | 2026-09-27 |
| `TRANSCRICAO-MOC70-AnexoII-DANFE-2026-10-26.md` | MOC 7.0 Anexo II (DANFE) | `moc70-anexo-ii` | 2026-10-26 |
| `TRANSCRICAO-MOC70-NFCe-NFe-saida-2026-10-26.md` | MOC 7.0: leiaute da NF-e e da NFC-e de saída | `moc70-anexo-i`, `moc70-visao-geral` | 2026-10-26 |
| `TRANSCRICAO-MOC70-assinatura-digital-NFe-2026-09-26.md` | MOC 7.0 e DOC-ICP-04: assinatura digital da NF-e | `moc70-visao-geral`, `moc70-anexo-i`, `doc-icp-04` | 2026-09-26 |
| `TRANSCRICAO-MOC70-webservices-NFe-2026-10-29.md` | MOC 7.0 Visão Geral: Web Services da NF-e e da NFC-e | `moc70-visao-geral` | 2026-10-29 |
| `TRANSCRICAO-NFCe-QRCode-contingencia-2026-10-29.md` | NFC-e: QR Code, URLs por UF e contingência (D01–D09, URLs e sha256 no cabeçalho do arquivo) | Portal NF-e | 2026-10-29 |
| `TRANSCRICAO-NFSe-API-Sefin-ADN-2026-10-13.md` | NFS-e nacional: API da Sefin Nacional e do ADN, ordem do XSD 1.01 | `nfse-manual-emissor`, `nfse-manual-adn`, `nfse-xsd` | 2026-10-13 |
| `TRANSCRICAO-NFSe-infNFSe-E0010-evento-v1.01-2026-09-27.md` | NFS-e: `infNFSe`, série da DPS, evento de cancelamento | `nfse-anexo-i`, `nfse-anexo-ii`, `nfse-xsd` | 2026-09-27 |
| `TRANSCRICAO-NT2025002-v152-UB-2026-10-26.md` | NT 2025.002-RTC v1.52, grupo UB | `nfe-nt-2025-002-v152` | 2026-10-26 |
| `TRANSCRICAO-NT2026010-DANFE-RTC-2026-10-26.md` | NT 2026.010 v1.00, DANFE da reforma | `nt-2026-010-v100` | 2026-10-26 |
| `TRANSCRICAO-SIMPLES-ANEXOS-LC123-LC214-2026-10-07.txt` | Anexos da LC 123/2006 e da LC 214/2025 (Simples) | `lc-123-2006`, `lc-214-2025` | 2026-10-07 |
| `TRANSCRICAO-SIMPLES-ANEXOS-RES-CGSN-196-2026-11-25.txt` | Anexos I a V do Simples na redação da Res. CGSN 196/2026, 2027 em diante (URLs e sha256 no cabeçalho do arquivo) | `res-cgsn-196-2026-anexos` | 2026-11-25 |
| `TRANSCRICAO-monofasico-bebidas-combustiveis-2026-09-25.md` | monofásico: bebidas frias e combustíveis | `lei-13097-2015`, `lei-9718-1998`, `tabela-4310-efd` | 2026-09-25 |

## URLs de origem

- **in-1700-2017** — <https://normasinternet2.receita.fazenda.gov.br/api/consulta-externa/ato/81268/visao/multivigente>
- **in-2003-2021** — <https://normasinternet2.receita.fazenda.gov.br/api/consulta-externa/ato/114965/visao/multivigente>
- **in-2004-2021** — <https://normasinternet2.receita.fazenda.gov.br/api/consulta-externa/ato/114966/visao/multivigente>
- **manual-ecf-l12** — <http://sped.rfb.gov.br/arquivo/download/8003>
- **manual-ecd-l9** — <http://sped.rfb.gov.br/arquivo/download/7990>
  - **2026-09-23:** redação vigente jan/2026 fornecida pelo dono em 23/09 (arquivo `Manual_de_Orientação_da_ECD_Leiaute_9_janeiro_2026.pdf`, copiado à mão; o script NÃO a baixa); substitui bc63f0a893ce ("Atualização: maio de 2026", 236 pp., da URL acima). sha256 completo: `7ddf47755f616ecd76671b8be9c8b61e30adbb0e8408634e45af95f616119b2e`. Rodar o script com `--so=manual-ecd-l9` sobrescreve o PDF com a versão maio/2026.
- **tabelas-dinamicas-ecf** — <http://sped.rfb.gov.br/arquivo/download/8002>
- **guia-efd-contrib** — <http://sped.rfb.gov.br/arquivo/download/5836>
- **indice-sped** — <http://sped.rfb.gov.br/pasta/show/1644>
- **indice-efd-manuais** — <http://sped.rfb.gov.br/pasta/show/1989>
- **nfse-manual-emissor** — <https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual/manual-contribuintes-emissor-publico-api-sistema-nacional-nfs-e-v1-2-out2025.pdf>
- **nfse-manual-adn** — <https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual/manual-contribuintes-apis-adn-sistema-nacional-nfse.pdf>
- **nfse-manual-judicial** — <https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual/manual-contribuintes-emissor-publico-api-emissao-decisao-administrativa-e-judicial.pdf>
- **nfse-xsd** — <https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual/nfse-esquemas_xsd-v1-01-20260209.zip>
- **nfse-anexo-i** — <https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual/anexo_i-sefin_adn-dps_nfse-snnfse-v1-01-20260209.xlsx>
- **nfse-anexo-ii** — <https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual/anexo_ii-sefin_adn-pedregevt_evt-snnfse-v1-01-20260122.xlsx>
- **nfse-anexo-a** — <https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual/anexo_a-municipio_ibge-paises_iso2-v1-00-snnfse-20251210.xlsx>
- **nfse-anexo-b** — <https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual/anexo_b-nbs2-lista_servico_nacional-snnfse-v1-01-20260122.xlsx>
- **nfse-anexo-c** — <https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual/anexo-c-indop-ibscbs-snnfse-v1-01.xlsx>
- **lc-116-2003** — <http://www.planalto.gov.br/ccivil_03/leis/lcp/lcp116.htm>
- **manual-mit** — <https://www.gov.br/receitafederal/pt-br/assuntos/orientacao-tributaria/declaracoes-e-demonstrativos/DCTFWeb/arquivos/manual-mit-1-0-14-02.pdf>
- **apis-mit** — <https://www.gov.br/receitafederal/pt-br/assuntos/noticias/2025/abril/disponibilizadas-novas-apis-que-simplificam-e-facilitam-o-preenchimento-e-transmissao-da-dctfweb>
- **cnab240** — <https://cmsarquivos.febraban.org.br/Arquivos/documentos/PDF/Layout%20padrao%20CNAB240%20V%2010%2011%20-%2021_08_2023.pdf>
- **febraban-portal** — <https://portal.febraban.org.br/pagina/3053/33/pt-br/layout-240>

## Anexos binários dos atos da RFB

| ato | anexo | bytes | sha256 (12) |
|---|---|--:|---|
| in-1700-2017 | `IN-RFB-1700-2017-anexos/51960-ANEXO I.pdf` | 259.848 | `0ec5101b3a01` |
| in-1700-2017 | `IN-RFB-1700-2017-anexos/52020-Anexo I.pdf` | 238.894 | `08da13aec3b7` |
| in-1700-2017 | `IN-RFB-1700-2017-anexos/51961-ANEXO II.pdf` | 228.084 | `39c104208145` |
| in-1700-2017 | `IN-RFB-1700-2017-anexos/52021-Anexo II.pdf` | 184.146 | `dd5bf2617b90` |
| in-1700-2017 | `IN-RFB-1700-2017-anexos/43237-Anexo .html` | 399.894 | `b25086e973d4` |
| in-1700-2017 | `IN-RFB-1700-2017-anexos/43557-tabela.html` | 464.572 | `d526ac53071a` |
| in-1700-2017 | `IN-RFB-1700-2017-anexos/43258-Anexo IV.pdf` | 89.048 | `55059e8226dd` |
| in-1700-2017 | `IN-RFB-1700-2017-anexos/43259-Anexo V.pdf` | 144.306 | `e697a67fc7e6` |
| in-1700-2017 | `IN-RFB-1700-2017-anexos/43260-Anexo VI.pdf` | 266.336 | `85f79d5a5aa0` |
| in-1700-2017 | `IN-RFB-1700-2017-anexos/43261-Anexo VII.pdf` | 299.924 | `3171b8d60d45` |
| in-1700-2017 | `IN-RFB-1700-2017-anexos/43262-Anexo VIII.pdf` | 242.580 | `c834810185fc` |
| in-1700-2017 | `IN-RFB-1700-2017-anexos/43263-Anexo IX.pdf` | 248.906 | `7fd770189ae3` |
| in-1700-2017 | `IN-RFB-1700-2017-anexos/51971-Anexo X.pdf` | 25.409 | `07d911ff1863` |
| in-1700-2017 | `IN-RFB-1700-2017-anexos/51972-Anexo XI.pdf` | 9.811 | `44d8ce803aa6` |
- **rir-2018** — <http://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/decreto/d9580.htm>
- **lei-10637-2002** — <http://www.planalto.gov.br/ccivil_03/leis/2002/l10637.htm>
- **lei-10833-2003** — <http://www.planalto.gov.br/ccivil_03/leis/2003/l10.833.htm>
- **lei-14592-2023** — <http://www.planalto.gov.br/ccivil_03/_ato2023-2026/2023/lei/l14592.htm>
- **lei-10147-2000** — <http://www.planalto.gov.br/ccivil_03/leis/l10147.htm>
- **lei-10485-2002** — <http://www.planalto.gov.br/ccivil_03/leis/2002/l10485.htm>
- **lei-10865-2004** — <http://www.planalto.gov.br/ccivil_03/_ato2004-2006/2004/lei/l10.865.htm>
- **lei-9718-1998** — <http://www.planalto.gov.br/ccivil_03/leis/l9718.htm>
  - **2026-09-25:** rebaixada p/ a Fase 1 (C-2): mesmos 196.422 bytes, sha256 agora `dab540ec7cd2` (Planalto reeditou sem mudar o tamanho). Art. 4º relido nesta data — ver `TRANSCRICAO-monofasico-bebidas-combustiveis-2026-09-25.md`. Idem `lei-10865-2004`: 389.869 bytes, sha256 agora `fb07460dfb92`.
- **lei-13097-2015** — <http://www.planalto.gov.br/ccivil_03/_ato2015-2018/2015/lei/l13097.htm> — acrescentada 2026-09-25 (Fase 1 do PLANO-POS-CONTADOR, passo 1.5); sha256 completo `c6679a9a9fa3ee541c63e915cbcc0a190b97764b388a21d372c59c273e1f393f`; transcrição em `TRANSCRICAO-monofasico-bebidas-combustiveis-2026-09-25.md`.

- **lc-123-2006** — <http://www.planalto.gov.br/ccivil_03/leis/lcp/lcp123.htm>
- **tabela-4310-efd** — <http://sped.rfb.gov.br/arquivo/download/1638> (host so responde em `http://`) — baixada 2026-09-27;
  binario `.doc` (OLE2/Word) de 293.888 bytes, sha256 `82441544f8ac556c26bdbc6193777e42afaeef797621ac5199df7a7b05cad917`.
  No corpus vai o TEXTO extraido com `antiword` (85.624 bytes, sha256 `f6a000e5e898`), que preserva a coluna **Codigo**
  das linhas — a extracao crua do stream `WordDocument` a perde. Para reconferir: `curl -sL -o t.doc
  http://sped.rfb.gov.br/arquivo/download/1638 && antiword t.doc | diff - TABELA-4310-EFD-CONTRIBUICOES-v1.25.txt`.
  A versao 1.16 de 2016 (`/arquivo/download/64`) foi lida e descartada: e historica e traz as MESMAS linhas de combustivel.
  **Extracao LOSSY (medido no review de 27/09):** o `antiword` nao emite a linha encerrada do codigo 101
  (`2710.11.59`, 01/2011-31/12/2011), que existe no `.doc` (1 ocorrencia no stream `WordDocument`). As linhas
  VIGENTES conferem uma a uma; para historico de linha encerrada, leia o `.doc` pelo sha256 acima, nao este `.txt`.
- **lc-214-2025** — <https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm> — baixada 2026-09-27 (V5 da Fase 0),
  5.402.213 bytes, sha256 `ddeafec2054c`. **Rebaixada 2026-10-07** para o X14 PR-1 (Anexos XVIII–XXII): 5.403.613 bytes, sha256
  `6b869c5b421c958bf598ca20b2a88e11147f221495a91aa4bae435cb106464b4` (`LC-214-2025.html`, nao commitada); o texto vigente
  dos anexos esta em `TRANSCRICAO-SIMPLES-ANEXOS-LC123-LC214-2026-10-07.txt` (gerado por `scripts/gen-simples-anexos.mjs --transcrever`). **Nao commitada** (5,4 MB de HTML): o trecho que interessa esta transcrito em
  `TRANSCRICAO-LC214-art10-pagamento-antecipado-2026-09-27.md` (art. 10 caput, §§ 1o III, 3o, 4o, 5o, 7o — redacao
  vigente, ja com a LC 227/2026). O host recusa conexao sem `User-Agent` de navegador.
- **moc70-visao-geral** — <https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=LrBx7WT9PuA=> — baixado 2026-09-26
  (B0 do `BE-INCR-NFE-SIGNATURE-brief.md`, SIG-NFE 2.4). PDF 1.7, 150 pp., sha256 completo
  `f664dcf94b77cabb32311620d85a7eb02cdf86adb2d4632ce178af2572dd2ad1`. **Nao commitado**; os parametros de assinatura
  estao transcritos, com pagina, em `TRANSCRICAO-MOC70-assinatura-digital-NFe-2026-09-26.md`. O host exige cookie
  de sessao (redireciona com `AspxAutoDetectCookieSupport=1`): `curl -c cj -b cj -L -A "<UA de navegador>" <url>`.
- **moc70-anexo-i** — <https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=J%20I%20v4eN00E=> — baixado 2026-09-26,
  sha256 `5eb4cf2010b10b0b62f78197c4eb64025f24535d4c6e61158bc7806dd008f55d`, mesmo cookie de sessao do moc70-visao-geral.
  Transcrito (§3) em `TRANSCRICAO-MOC70-assinatura-digital-NFe-2026-09-26.md`.
- **doc-icp-04** — <https://www.gov.br/iti/pt-br/assuntos/legislacao/documentos-principais/resolucao179_doc-icp-04_compilada.pdf> —
  baixado 2026-09-26, sha256 `0603dbb47ea9f1928a5e6f72168a2f6dfe1ad2796b394aa6ad6ac92282a9c9a8`. Transcrito (§4) no mesmo arquivo.

**29/09/2026** — 5 documentos baixados à mão (autorização do dono na entrevista de 29/09, decisão 10 de `docs/plano/decisoes/D-2026-09-29-ENTREVISTA-ONDAS-E-1O-CLIENTE.md`), com o título conferido no texto da 1ª página de cada PDF. O portal da NF-e exige cookie de sessão (GET na lista de NTs antes do `exibirArquivo`).

**29/09/2026 (tarde)** — 6 fontes do Simples baixadas por `node scripts/baixar-fontes-oficiais.mjs --so=<id>` (entradas novas no script),
autorizadas pelo dono em chat ("Pode Baixar", sobre os insumos ausentes do `PRE-ADR-SIMPLES-NACIONAL-CALCULO` §9); linhas
acrescentadas a mao com o sha do disco (o script reescreve o manifesto so com a ultima entrada). Titulo conferido no conteudo de cada uma.
- **res-cgsn-140-2018** — <https://normasinternet2.receita.fazenda.gov.br/api/consulta-externa/ato/92278/visao/multivigente> — sha256 `8d9b024965c1568c12560992791181d1560a0c24982d65b451cc407231374d80`; texto em `Res-CGSN-140-2018.txt` (versionado).
- **res-cgsn-140-2018-anexo-xi** — <https://normasinternet2.receita.fazenda.gov.br/api/consulta-externa/ato/92278/anexo/81177> — sha256 `cb3845804f3c14cb9cb1320aee19bf14498cf15988cd9263fd4618d8faaab8b6`. **2026-10-09:** a compilacao multivigente (sha `8d9b024965c1`, igual ao corpus) ja anota a Res. CGSN 191/2026: 28 anotacoes em 13 segmentos agendados para 01/11/2026, sem texto na compilacao, todos logo abaixo de "§ 1º Relativamente a prestacao de servicos sujeita ao ISS" ou de "II - emissao de documento fiscal eletronico"; o segmento do Anexo XI so traz a anotacao da Res. CGSN 182/2025.
- **manual-pgdas-defis** — <https://www8.receita.fazenda.gov.br/SimplesNacional/Arquivos/manual/MANUAL_PGDAS-D_2018_V4.pdf> — sha256 `e73b2bfc7eded9e419ddd5c516cf37cc49a78540fcd79faf4d84b77988f3f316`.
- **rfb-noticia-cgsn-191** — <https://www.gov.br/receitafederal/pt-br/assuntos/noticias/2026/agosto/simples-nacional-nfs-e-nacional-sera-obrigatoria-para-me-e-epp-a-partir-de-1o-de-novembro-de-2026> — sha256 `be6cc4a38faf376524ffc80eccd66c00bd49f2b9101f41fdc17016b7c58b3167`.
- **lei-12592-2012** — <https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2012/lei/l12592.htm> — sha256 `b31a63e3a20fc5c040e094b06d0a0bcaacc9898f577c366171c6908c956da092`.
- **ricms-sp-313e** — <https://legislacao.fazenda.sp.gov.br/Paginas/art313e.aspx> — sha256 `76c6377a35133dcce14ccdeb81c29d643ed2c6841bba45d0bbebfb1e201cd91b`.
- **portaria-sre-94-2025** — <https://legislacao.fazenda.sp.gov.br/Paginas/Portaria-SRE-94-de-2025.aspx> — sha256 `68c1b46cafca446320f493bd33929f51ad105c4944952db0f369945cbd77563f`.

**02/10/2026** — X10a (`BE-INCR-NFCE-brief.md`), downloads autorizados pelo dono em questionário ("Baixar os 3"):
- **moc70-visao-geral** e **moc70-anexo-i** rebaixados das URLs acima (cookie de sessão); sha256 **iguais** aos de 26/09
  (`f664dcf94b77…`, `5eb4cf2010b1…`). Lidos para o leiaute e as regras do modelo 65 (seções citadas no BRIEF §2).
- **portaria-sre-79-2024** — <https://legislacao.fazenda.sp.gov.br/Paginas/Portaria-SRE-79-de-2024.aspx> — HTML de
  147.695 bytes, sha256 `f197f7e5a5bf8895dc28b939b1798f3d1b76f041c6c6b5d9b364806c38c11144`. Art. 1º acrescenta os arts.
  34-C e 34-D à Portaria CAT 147/12; 34-D: CF-e-SAT vedado a partir de 01/01/2026. Conteúdo no HTML servido (sem JS).
- **nfe-nt-2025-002-v151** lido de outra worktree, sha256 `a4aaaa181522…` (igual ao registrado em 29/09).

**26/10/2026** — PR-0 do nó `NFE-DANFE-IBSCBS` (`BE-INCR-NFE-DANFE-IBSCBS-brief.md` itens 1–3; dono, chat, 2026-10-26:
"Executa o NFE-DANFE-IBSCBS PR-0 — sessao-feature, sem merge"). Baixados do Portal da NF-e com cookie de sessão
(`curl -c cj -b cj -L -A "<UA de navegador>"`); título conferido na 1ª página de cada PDF. Cópias e texto no dossiê
`pesquisas-legais/nfe-danfe-pr0/` (D01–D06).
- **nt-2026-010-v100** — <https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=ugn4MYF5PLg=> — NT 2026.010 v1.00
  (DANFE Reforma Tributária, produção 01/12/2026), 712.823 bytes, sha256
  `eadc5246235f37a55f8140ddcf84595c8ce77f2d760f111f7b85ddf389b8f484` (**igual** ao de 17/10 e 22/10). Transcrita (§4.1–§4.4)
  em `TRANSCRICAO-NT2026010-DANFE-RTC-2026-10-26.md`.
- **moc70-anexo-ii** — <https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=f%20NhsSn3/5M=> — MOC 7.0 Anexo II,
  Manual de Especificações Técnicas do DANFE e Código de Barras, versão 7.00, 28 pp., 1.345.906 bytes, sha256
  `729c04fd1374188c29eb21ca60342741b24a014003d4c2ff1bbb455bb1a6a60e`. Transcrito em
  `TRANSCRICAO-MOC70-AnexoII-DANFE-2026-10-26.md`. O **moc70-visao-geral** foi rebaixado no mesmo dia: sha256 igual
  (`f664dcf94b77…`).
- **nt-2026-009-v100** — <https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=ADlgg2xjMZI=> — 310.342 bytes,
  sha256 `50b7dec40bba8928b4d544feb4fdbd8c8bac16e37c99d926ddb2834cf246f15d`.
- **nt-2026-006-v100** — <https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=k7zG06n5M6I=> — 767.681 bytes,
  sha256 `47a65abde315fed1e6a8c6085a67ca483935cb57877ae5715d365377a725e05d`.
- **nt-2026-003-v100** — <https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=2YdaBTIql%20k=> — 1.666.337 bytes,
  sha256 `2ef826027e0e8423ba9dc2f53ee7197f8bfdcc399a30459b72da977528600f13`.
- **nt-2014-001-v141** — <https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=9hgG%20%20cH8gA=> — 814.340 bytes,
  sha256 `fa9218ddadcb35ca1233434a4dfd040243360d983c0d3f6b85e7756284a6fd19`.
  Classificação das quatro NTs (afeta o DANFE 55? qual nó recebe): §7 de `TRANSCRICAO-NT2026010-DANFE-RTC-2026-10-26.md`.

**26/10/2026** — X10a PR-0 (`TRANSCRICAO-MOC70-NFCe-NFe-saida-2026-10-26.md`), dono no chat: *"faz o X10a EMENDA-2 PR-1..PR-6 e EMENDA-3"* + questionario (*"Faço o PR-0 também"*); download da v1.52 autorizado em 13/10 (F-NFCE-E1-7 a):
- **moc70-anexo-i** lido no navegador embutido (o host recusa download fora dele); sha256 **igual** (`5eb4cf2010b1…`). **moc70-visao-geral** copiado do dossie `dfe-mtls-psc`, sha256 igual.
- **nfe-nt-2025-002-v152** e **nfe-nt-2025-001-v103** copiados do dossie `verif-2026-10-17-nfe-nfce-dfe` ([P1]/[P2]), sha256 iguais aos de 17/10. A v1.51 (`nfe-nt-2025-002-v151`) fica superada.
- Ajustes SINIEF 19/16 e 07/05 rebaixados do CONFAZ pelo `legal.py`: sha256 iguais aos de 17/10 (`6692d344…`, `f44adf45…`) — sem alteracao desde entao. Dossie: `pesquisas-legais/x10a-pr0-leiaute-saida/`.

**28/11/2026** — lacunas `L-20261125-195439-09b7` (teto do ISS na 6ª faixa) e `L-20261127-075358-b535` (RBT12 do mês sem receita), dono no chat: *"O texto da norma precisa estar em fontes-oficiais/ com fonte e data; sem isso a prova é suspeita."* Acervo `ctresb/leis` conferido antes (`gh api repos/ctresb/leis/git/trees/main:reguladores/rfb/2026` e `…/2018`): sem `rfb-sijut-154694` (Res. CGSN 196, DOU de 24/11/2026) e sem `rfb-sijut-92278` (Res. CGSN 140). Fonte oficial: API do Normas RFB, por `node scripts/baixar-fontes-oficiais.mjs --so=<id>` (o script reescreve o manifesto só com a entrada; linhas acrescentadas à mão com o mesmo sha256):
- **res-cgsn-196-2026** (nova) — <https://normasinternet2.receita.fazenda.gov.br/api/consulta-externa/ato/154694/visao/multivigente> — `Res-CGSN-196-2026.json`, 177.986 bytes, sha256 `526ea525c4e2089c1979500b9c07665bc960ecc9b5fe905ef7a1662b129089f1`; texto em `Res-CGSN-196-2026.txt` (versionado, sha256 `bf28560197104a1270073c42c505d48b2b6d628ecf1911bb5eca9f412fee641a`). Vigência conferida no art. 8º: art. 2º (art. 21 III, "entre os tributos federais e o IBS correspondentes à mesma faixa") e art. 3º (Anexos I a V) produzem efeitos a partir de 01/01/2027. Anexos III e IV (`…/anexo/87479`, sha256 `6f69ff8f9ad4…`; `…/anexo/87480`, sha256 `f43abf935606…`, iguais aos D13/D14 de `pesquisas-legais/dp-tabelas-irrf-das-sst`, de 25/11) extraídos em `Res-CGSN-196-2026-Anexos-III-IV.txt` (sha256 `8d0fb4a33912c10c52d9814837e1110f35a0efa83c2de228e0fca064d2abc1de`, conteúdo versionado com fim de linha LF), com a nota (*) de cada tabela. *Correção de 11/12/2026:* aqui constava `4429615d9acde62c…`, que é o sha256 do arquivo antes do commit (cabeçalho em LF e texto do `pdftotext` em CRLF, no Windows); o git normalizou para LF. Conferido em 11/12: os dois PDFs rebaixados têm os mesmos sha256 acima e o `pdftotext -layout -enc UTF-8` (4.06) deles é idêntico, byte a byte, a cada seção do `.txt` depois de trocar CRLF por LF.
- **res-cgsn-140-2018** (rebaixada com `--forcar`) — <https://normasinternet2.receita.fazenda.gov.br/api/consulta-externa/ato/92278/visao/multivigente> — `Res-CGSN-140-2018.json`, 1.834.594 bytes, sha256 `6b6ecac81cbeab665ed275578e5d0c402235cfb96e09b203466fc00529420a03` (era `8d9b024965c1…`: documento novo na mesma URL). O `.txt` (sha256 `da817096e61de98bb22b2fb80005b2acb94970452674970730fb4b01eaff09ae`) mostra a reedição como diff (Res. CGSN 191/196 já compiladas no texto em vigor). Art. 22 § 1º sem alteração: "a receita bruta total acumulada auferida nos 12 (doze) meses anteriores ao do período de apuração" (b535).

**01/12/2026** — BRIEF `FE-INCR-NFCE` (leiaute do DANFE NFC-e), dono no chat: *"Sim, pode baixar"*. Um arquivo, rebaixado do
Portal da NF-e com cookie de sessão; o PDF não ficou no repositório.
- **manual-danfe-nfce-v60** — <https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=k/IuuaW4YiY=> — Manual de
  Padrões Técnicos do DANFE NFC-e e QR Code v6.0 (março/2025), 40 pp., 1.887.904 bytes, sha256
  `bf906cc212f1edd19b1df7d1cdf4fbf5e73c3fec77567b6e69fa74453c95db5e` (**igual** ao D01 da transcrição de 29/10).
  §§2–3 transcritos em `TRANSCRICAO-DANFE-NFCe-leiaute-2026-12-01.md`.
