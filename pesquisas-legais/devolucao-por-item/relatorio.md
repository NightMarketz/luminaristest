# Relatório de pesquisa legal — devolucao-por-item

**Pergunta:** Devolucao de parte de uma venda (produto de venda mista): documento fiscal da entrada, deducao da receita no Simples, direito de arrependimento sobre parte e abatimento de parcelas
**Aberto em:** 2026-12-22T16:04:08-03:00 · **Atualizado em:** 2026-12-22T16:09:14-03:00
**Método:** acervo ctresb/leis como fonte primária (texto convertido de fonte oficial); fonte oficial
conferida quando há evidência de texto mais novo. Documentos salvos com hash para referência.

<!-- ANALISE -->
## 1. Conclusão
1. **Documento da entrada (SP).** Quem recebe de volta mercadoria de consumidor final emite **NF-e modelo 55** de entrada, com os dados do documento original e o CPF ou CNPJ de quem devolveu [D05, Anexo IV, art. 2º, I]. O texto pede o modelo 55; a NFC-e (modelo 65) não é citada, e o Ajuste SINIEF 19/16 não fala de devolução [D04, busca por "devolu" sem ocorrência]. O crédito do ICMS da saída só vale com prova da devolução e dentro de 45 dias da saída, salvo garantia [D03, art. 452; D05, Anexo IV, art. 2º, § 1º]. Nada no texto distingue devolução de parte: a nota de entrada traz só o que voltou (leitura da sessão).
2. **Simples Nacional.** A mercadoria devolvida em mês posterior ao da venda é deduzida da receita bruta do **mês da devolução**, segregada pelas regras desse mês; o que passar da receita do mês segue para os meses seguintes [D02, art. 17, I e II]. O artigo fala de mercadoria. Serviço desfeito não está nele.
3. **Arrependimento.** O direito de desistir em 7 dias só existe na compra fora do estabelecimento; o valor pago volta "de imediato" e atualizado [D01, art. 49 e parágrafo único]. A lei fala em desistir "do contrato" e não trata de desistir de parte. Na compra feita na loja, sem defeito, a lei não obriga a aceitar a devolução.
4. **Defeito.** Não sanado em 30 dias, o consumidor escolhe: troca, restituição imediata da quantia paga ou abatimento proporcional do preço [D01, art. 18, § 1º]. A restituição é em dinheiro, não em crédito, se ele assim escolher.
5. **Parcelas em aberto.** Nenhuma das normas lidas diz qual parcela a devolução abate primeiro. É regra de produto.

## 2. Fundamentação
| Ponto | Norma (art.) | Fonte | Trecho literal |
|---|---|---|---|
| NF-e de entrada | Portaria SRE 41/2023, Anexo IV, art. 2º, I | [D05] | "emitir Nota Fiscal Eletrônica - NF-e, modelo 55, que deverá conter, além das informações identificativas do documento fiscal original, a identificação da pessoa que promoveu a devolução" |
| Prazo do crédito | Portaria SRE 41/2023, Anexo IV, art. 2º, § 1º, b | [D05] | "dentro do prazo de 45 (quarenta e cinco) dias, contados da data de saída da mercadoria" |
| Base do crédito | RICMS/SP, art. 452 (redação do Decreto 67.761/2023) | [D03] | "desde que haja prova cabal da devolução, devendo ser observado o disposto em disciplina estabelecida pela Secretaria" |
| Dedução no Simples | Res. CGSN 140/2018, art. 17, I | [D02] | "deduzido da receita bruta total, no período de apuração do mês da devolução, segregada pelas regras vigentes no Simples Nacional nesse mês" |
| Saldo que passa do mês | Res. CGSN 140/2018, art. 17, II | [D02] | "o saldo remanescente deverá ser deduzido nos meses subsequentes, até ser integralmente deduzido" |
| Arrependimento | CDC, art. 49 | [D01] | "sempre que a contratação de fornecimento de produtos e serviços ocorrer fora do estabelecimento comercial" |
| Devolução do valor | CDC, art. 49, parágrafo único | [D01] | "serão devolvidos, de imediato, monetariamente atualizados" |
| Defeito | CDC, art. 18, § 1º, II e III | [D01] | "a restituição imediata da quantia paga" · "o abatimento proporcional do preço" |

## 3. Vigência conferida
- [D01] acervo, texto compilado, cópia de 13/10/2026, sem alerta.
- [D02] SIJUT, texto multivigente baixado em 22/12/2026. Há duas notas "[AGENDADO] modificação prevista para 01/01/2027 (Res. CGSN 190/2026)" logo antes do art. 17; pela posição, elas seguem os incisos I e II do art. 16, não o art. 17 (inferido; a Res. 190 não foi aberta).
- [D03] e [D05] portal da legislação da SEFAZ-SP, baixados em 22/12/2026. O art. 452 está na redação do Decreto 67.761, de 20/06/2023; a Portaria SRE 41/2023 produz efeitos desde 21/06/2023 e foi alterada até a Portaria SRE 96/25.
- [D04] CONFAZ, baixado em 22/12/2026; o texto mudou desde 01/12/2026 (revogação do inciso III da cl. 11ª pelo Ajuste 43/26, com efeito em 05/04/2027). Não toca a devolução.

## 4. Ambiguidades (só o que precisa de decisão humana)
- **P-DI-1 (contador).** O Anexo IV condiciona o **crédito** à NF-e de entrada. O salão do Simples não aproveita crédito. Leituras: (a) emite a NF-e de entrada mesmo assim, para dar entrada no estoque e ter prova da dedução do art. 17; (b) dispensa. Mais segura: (a). Pergunta: "Salão do Simples, em SP, recebe de volta um produto vendido com NFC-e a consumidor final. Tem de emitir NF-e de entrada mesmo sem crédito de ICMS? Com que CFOP e CSOSN? Passados 45 dias da venda, muda algo?"
- **P-DI-2 (contador).** Serviço desfeito por item, com NFS-e já emitida e fora do prazo de cancelamento: a dedução da receita no Simples e no ISS segue qual regra? O art. 17 só fala de mercadoria. É a mesma pergunta do pedido de 22/12 sobre devolução de serviço (PR #1737); aqui ela vale também para parte da venda. Mais segura: lançar a devolução no razão, deduzir no mês e deixar a pendência da nota viva para uma pessoa resolver.
- **P-DI-3 (contador).** Produto com o imposto recolhido por substituição ou monofásico na venda: a devolução de parte muda algo no que o salão apura? Mais segura: a linha negativa leva as mesmas marcas de exclusão da linha da venda.

## 5. Lacunas
- Só a regra de São Paulo foi lida para o documento de entrada. Outros estados: não lidos.
- Não li o RICMS/SP, art. 136 (emissão de nota na entrada), nem o Manual de Orientação da NF-e (finalidade 4, devolução).
- Res. CGSN 190/2026 e 196/2026 (mudanças de 01/01/2027): não abertas.
- Não procurei jurisprudência sobre arrependimento de parte do contrato.
<!-- /ANALISE -->

## Fontes consultadas
- **[D01]** Lei nº 8.078 de 11/09/1990 — Acervo ctresb/leis (espelho de fonte oficial)  
  Acervo: <https://github.com/ctresb/leis/blob/b7ec7b79cc380cc70b633c8b6c303c25c5b1825c/federal/leis-ordinarias/1990/lei-8078-1990-09-11.md>  
  Fonte oficial declarada: <https://normas.leg.br/?urn=urn:lex:br:federal:lei:1990-09-11;8078> · versao_texto: compilada (texto vigente) · cópia de 2026-10-13  
  Lido em 2026-12-22T16:04:31-03:00 · arquivo local `docs/D01_lei-8078-1990-09-11.md` · SHA-256 `fc47a9f4f9647c0bc86ab9399165653c70c0042d5b749b0558c6691a002b7d69`
- **[D02]** Resolução CGSN nº 140, de 22 de maio de 2018 — Receita Federal - Sistema Normas (API)  
  Link oficial: <https://normasinternet2.receita.fazenda.gov.br/#/consulta/externa/92278/visao/multivigente>  
  Baixado em 2026-12-22T16:04:34-03:00 · arquivo local `docs/D02_rfb-92278-multivigente.json` · SHA-256 `0a57049e28e2d094a9978c6bc903d209d91f4d3fbf5f186a78dd4144731d59d2`  
  ⚠ alteração com vigência futura: Alterado(a) pelo(a) Resolução CGSN nº 190, de 4 de agosto de 2026, a partir de 01/01/2027 (rfb:152832)  
  ⚠ alteração com vigência futura: Alterado(a) pelo(a) Resolução CGSN nº 195, de 21 de outubro de 2026, a partir de 01/01/2027 (rfb:154194)  
  ⚠ alteração com vigência futura: Alterado(a) pelo(a) Resolução CGSN nº 196, de 16 de novembro de 2026, a partir de 01/01/2027 (rfb:154694)  
  ⚠ alteração com vigência futura: Alterado(a) pelo(a) Resolução CGSN nº 198, de 16 de novembro de 2026, a partir de 01/01/2027 (rfb:154765)  
  ⚠ 24 anexos binários não baixados (o texto integral pode estar neles): as URLs estão no fim do texto e no campo 'anexos'; baixe com 'legal.py baixar' os que a pesquisa citar
- **[D03]** RICMS - Artigo 452 a 454 A

						

Capítulo VI - DA DEVOLUÇÃO E DO RETORNO DE MERCADORIA — Órgãos federais (Receita, ANPD, INSS, etc.)  
  Link oficial: <https://legislacao.fazenda.sp.gov.br/Paginas/art452.aspx>  
  Baixado em 2026-12-22T16:04:35-03:00 · arquivo local `docs/D03_art452-aspx.html` · SHA-256 `1da8470b4a653a186fe0927be5524432e8ee5f8869cff5ce17034baccfa0fc54`
- **[D04]** AJUSTE SINIEF 19/16 — Conselho Nacional de Política Fazendária CONFAZ — Órgãos federais (Receita, ANPD, INSS, etc.)  
  Link oficial: <https://www.confaz.fazenda.gov.br/legislacao/ajustes/2016/AJ_019_16>  
  Baixado em 2026-12-22T16:04:35-03:00 · arquivo local `docs/D04_AJ_019_16.html` · SHA-256 `2ddb683dad29524d21ab3be1ee1d212cba8e01d7e807e85f88380d0f79125466`  
  ⚠ TEXTO MUDOU desde 2026-12-01. Dossiês que citaram a versão anterior: nfce-balcao-impressao-2026-12 D01. Conferir se a conclusão deles ainda vale
- **[D05]** Portaria SRE 41 de 2023 — Órgãos federais (Receita, ANPD, INSS, etc.)  
  Link oficial: <https://legislacao.fazenda.sp.gov.br/Paginas/Portaria-SRE-41-de-2023.aspx>  
  Baixado em 2026-12-22T16:04:54-03:00 · arquivo local `docs/D05_Portaria-SRE-41-de-2023-aspx.html` · SHA-256 `13717d4fbd1b00386e138dde87f2885907b5b5e20ad46c6460391f37eb6a9d21`

## Registro de buscas
_Nenhuma busca registrada._
