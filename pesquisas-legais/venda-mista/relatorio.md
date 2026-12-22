# Relatório de pesquisa legal — venda-mista

**Pergunta:** Venda unica com servico e mercadoria: fronteira ISS x ICMS, base de calculo de cada documento, rateio do desconto e segregacao de receitas no Simples
**Aberto em:** 2026-12-22T15:44:44-03:00 · **Atualizado em:** 2026-12-22T15:49:14-03:00
**Método:** acervo ctresb/leis como fonte primária (texto convertido de fonte oficial); fonte oficial
conferida quando há evidência de texto mais novo. Documentos salvos com hash para referência.

<!-- ANALISE -->
## 1. Conclusão

1. **Fronteira ISS × ICMS.** O serviço da lista (salão: subitem 6.01) paga só ISS, mesmo quando a prestação usa mercadoria
   [D01, art. 1º, § 2º]. O produto que o cliente leva para casa é circulação de mercadoria e segue o ICMS [D02, art. 2º].
   A venda única com corte e xampu tem, portanto, dois fatos geradores e dois documentos. Isso confirma o desenho do
   `ADR-INCR-DFE-EMISSAO-PARCEIRO` (venda mista ⇒ dois documentos).
2. **Base de cada documento.** A do ISS é o preço do serviço [D01, art. 7º]. A do ICMS é o valor da operação com a
   mercadoria, e desconto **sob condição** fica dentro da base [D02, art. 13, § 1º, II, "a"]. Logo, só o desconto
   incondicional sai da base, e ele tem de aparecer no documento de cada parte.
3. **Simples Nacional.** A receita de revenda (Anexo I) e a de serviço são consideradas **destacadamente** [D03, art. 18,
   § 4º]. A receita bruta não inclui venda cancelada nem desconto incondicional [D03, art. 3º, § 1º]. A venda mista não
   muda a regra: muda só que as duas naturezas chegam pela mesma venda.
4. **Rateio do desconto dado no total.** Nenhuma das normas lidas diz como dividir, entre serviço e mercadoria, um
   desconto único dado sobre o total. Ver § 4.
5. **Regime de caixa.** A Res. CGSN 140 [D05, arts. 16 a 20] não diz como um recebimento parcial se divide entre as
   naturezas da mesma venda. Ver § 4. O regime de caixa do Simples tem mudança marcada para 01/01/2027 (Res. CGSN 190).

## 2. Fundamentação
| Ponto | Norma (art.) | Fonte | Trecho literal |
|---|---|---|---|
| Serviço da lista fica fora do ICMS, mesmo com mercadoria | LC 116/2003, art. 1º, § 2º | [D01] | "os serviços nela mencionados não ficam sujeitos ao [...] ICMS, ainda que sua prestação envolva fornecimento de mercadorias" |
| Salão está na lista | LC 116/2003, lista, 6.01 | [D01] | "6.01 - Barbearia, cabeleireiros, manicuros, pedicuros e congêneres." |
| Base do ISS | LC 116/2003, art. 7º | [D01] | "A base de cálculo do imposto é o preço do serviço." |
| Mercadoria com serviço no ICMS só nos casos expressos | LC 87/1996, art. 2º, IV e V | [D02] | "fornecimento de mercadorias com prestação de serviços sujeitos ao imposto sobre serviços [...] quando a lei complementar aplicável expressamente o sujeitar à incidência do imposto estadual" |
| Desconto condicional integra a base do ICMS | LC 87/1996, art. 13, § 1º, II, "a" | [D02] | "seguros, juros e demais importâncias pagas, recebidas ou debitadas, bem como descontos concedidos sob condição" |
| Receitas destacadas no Simples | LC 123/2006, art. 18, § 4º, I | [D03] | "O contribuinte deverá considerar, destacadamente, para fim de pagamento, as receitas decorrentes da: I - revenda de mercadorias, que serão tributadas na forma do Anexo I" |
| Receita bruta sem desconto incondicional | LC 123/2006, art. 3º, § 1º | [D03] | "não incluídas as vendas canceladas e os descontos incondicionais concedidos" |
| Caixa ou competência | Res. CGSN 140/2018, art. 16 | [D05] | "receita bruta total mensal auferida (Regime de Competência) ou recebida (Regime de Caixa)" |

## 3. Vigência conferida
- [D01] e [D02]: texto compilado, cópia de 13/10/2026, sem alerta.
- [D03]: o acervo avisa que o arquivo está desatualizado quanto à LC 238/2026. Li a LC 238 [D04]: ela mexe nos arts.
  18-A e 18-C (MEI) e não toca o art. 3º, § 1º, nem o art. 18, § 4º. O § 4º traz "(Vide Lei Complementar nº 227, de
  13/1/2026)": **não conferi** o que a LC 227 muda nele; a redação citada é a do texto compilado.
- [D05]: baixada do Sistema Normas da Receita em 22/12/2026, visão multivigente. Há alterações com vigência em
  01/01/2027 (Res. CGSN 190, 195, 196 e 198), não lidas aqui.
- Não li lei municipal de ISS (desconto na base do ISS varia por município) nem o RICMS/SP para este ponto.

## 4. Ambiguidades (só o que precisa de decisão humana)
- **P-VM-1, desconto único sobre venda com serviço e mercadoria.** Leituras: (a) divide na proporção do preço de cada
  item e destaca a parte de cada um na NFS-e e na NFC-e; (b) o vendedor escolhe em qual parte dar o desconto. Efeito:
  em (b) o desconto pode ser posto na parte mais tributada, o que reduz imposto sem regra que o sustente. Mais segura:
  (a), que é o que o sistema já faz no razão e na subrazão (ADR-INCR-REVENUE-SPLIT, D5; F-EF-15 a). Pergunta ao
  contador: "Numa venda única com corte e xampu e R$ 10 de desconto no total, dividir o desconto na proporção do preço
  de cada item e destacar cada parte na sua nota é aceito pelo município e pelo Estado? O desconto por item digitado
  pelo operador (todo no serviço, por exemplo) também é aceito?"
- **P-VM-2, recebimento parcial no regime de caixa.** Leituras: (a) cada recebimento se divide na proporção das
  naturezas da venda; (b) o recebimento quita primeiro uma natureza. Mais segura: (a), que é o que o cálculo já faz.
  Só importa para quem está no regime de caixa em 2026. Pergunta ao contador: "Venda de R$ 100 (R$ 60 de serviço e
  R$ 40 de produto) com R$ 50 recebidos no mês: a base de caixa do mês é R$ 30 de serviço e R$ 20 de revenda?"

## 5. Lacunas
- Não achei, nas normas lidas, regra expressa de rateio de desconto entre serviço e mercadoria da mesma venda.
- Não li a legislação municipal de ISS nem o RICMS/SP sobre desconto incondicional em venda com dois documentos.
- Não conferi o "Vide LC 227/2026" do art. 18, § 4º, da LC 123.
<!-- /ANALISE -->

## Fontes consultadas
- **[D01]** Lei Complementar nº 116 de 31/07/2003 — Acervo ctresb/leis (espelho de fonte oficial)  
  Acervo: <https://github.com/ctresb/leis/blob/ae234474cd3e1e3f6e871eaa102aeb862ec17541/federal/leis-complementares/2003/lcp-116-2003-07-31.md>  
  Fonte oficial declarada: <https://normas.leg.br/?urn=urn:lex:br:federal:lei.complementar:2003-07-31;116> · versao_texto: compilada (texto vigente) · cópia de 2026-10-13  
  Lido em 2026-12-22T15:44:50-03:00 · arquivo local `docs/D01_lcp-116-2003-07-31.md` · SHA-256 `ee5663cd6f75d06dc795b4b9b49b52e4a9d7ad9c2575d817375088a5ed3098b9`
- **[D02]** Lei Complementar nº 87 de 13/09/1996 — Acervo ctresb/leis (espelho de fonte oficial)  
  Acervo: <https://github.com/ctresb/leis/blob/0ee2fd30e01d0fb9cb3fb42d7ede8de312ea77e4/federal/leis-complementares/1996/lcp-87-1996-09-13.md>  
  Fonte oficial declarada: <https://normas.leg.br/?urn=urn:lex:br:federal:lei.complementar:1996-09-13;87> · versao_texto: compilada (texto vigente) · cópia de 2026-10-13  
  Lido em 2026-12-22T15:44:51-03:00 · arquivo local `docs/D02_lcp-87-1996-09-13.md` · SHA-256 `9467cc843bf7020babf5400b56dbaadd1b7ee2464dc756c2ba1462afc72f43b8`
- **[D03]** Lei Complementar nº 123 de 14/12/2006 — Acervo ctresb/leis (espelho de fonte oficial)  
  Acervo: <https://github.com/ctresb/leis/blob/394a7e97c8604703a3ea6638df61ab1873cecc6e/federal/leis-complementares/2006/lcp-123-2006-12-14.md>  
  Fonte oficial declarada: <https://normas.leg.br/?urn=urn:lex:br:federal:lei.complementar:2006-12-14;123> · versao_texto: compilada (texto vigente) · cópia de 2026-10-13  
  Lido em 2026-12-22T15:44:53-03:00 · arquivo local `docs/D03_lcp-123-2006-12-14.md` · SHA-256 `62ae5f126e5d6a0bf1e149614362aeca97730684067c128251c92cc1f732bdd9`  
  ⚠ CORREÇÃO CONHECIDA: DESATUALIZADO quanto à LC 238/2026 (21/10/2026): o cabeçalho diz 'compilada (texto vigente)', mas o texto não traz as mudanças. MEI, receita bruta anual (art. 18-A, § 1º): o arquivo diz R$ 81 mil, que vale só até 31/12/2026; em 2027 o limite é R$ 110 mil (LC 238, art. 2º; início de atividade: R$ 9.166,67 por mês) e a partir de 01/01/2028, R$ 140 mil (§ 2º: R$ 11.666,67 por mês). Também alterados, com efeito desde 01/01/2027: art. 18-A, § 3º, V; art. 18-C (caput, § 2º e § 3º, I); art. 48, I e IV; art. 49, III. Texto oficial da LC 238 no complemento local: federal/leis-complementares/2026/lcp-238-2026-10-21.md (https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp238.htm). Outras alterações posteriores à cópia não foram conferidas.
- **[D04]** Lei Complementar nº 238 de 21/10/2026 — Complemento local do acervo (fonte oficial direta)  
  Acervo: <complemento local: C:\Users\smurf\.claude\tools\pesquisa-legal\acervo-complemento\federal\leis-complementares\2026\lcp-238-2026-10-21.md>  
  Fonte oficial declarada: <https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp238.htm> · versao_texto: original · cópia de 2026-12-10  
  Lido em 2026-12-22T15:45:13-03:00 · arquivo local `docs/D04_lcp-238-2026-10-21.md` · SHA-256 `96192794cd5b7f8f92b988f3cb7c5c309feab86c64524761bad14b81fec04079`
- **[D05]** Resolução CGSN nº 140, de 22 de maio de 2018 — Receita Federal - Sistema Normas (API)  
  Link oficial: <https://normasinternet2.receita.fazenda.gov.br/#/consulta/externa/92278/visao/multivigente>  
  Baixado em 2026-12-22T15:46:40-03:00 · arquivo local `docs/D05_rfb-92278-multivigente.json` · SHA-256 `0a57049e28e2d094a9978c6bc903d209d91f4d3fbf5f186a78dd4144731d59d2`  
  ⚠ alteração com vigência futura: Alterado(a) pelo(a) Resolução CGSN nº 190, de 4 de agosto de 2026, a partir de 01/01/2027 (rfb:152832)  
  ⚠ alteração com vigência futura: Alterado(a) pelo(a) Resolução CGSN nº 195, de 21 de outubro de 2026, a partir de 01/01/2027 (rfb:154194)  
  ⚠ alteração com vigência futura: Alterado(a) pelo(a) Resolução CGSN nº 196, de 16 de novembro de 2026, a partir de 01/01/2027 (rfb:154694)  
  ⚠ alteração com vigência futura: Alterado(a) pelo(a) Resolução CGSN nº 198, de 16 de novembro de 2026, a partir de 01/01/2027 (rfb:154765)  
  ⚠ 24 anexos binários não baixados (o texto integral pode estar neles): as URLs estão no fim do texto e no campo 'anexos'; baixe com 'legal.py baixar' os que a pesquisa citar

## Registro de buscas
_Nenhuma busca registrada._
