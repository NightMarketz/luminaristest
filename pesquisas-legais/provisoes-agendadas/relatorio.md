# Relatório de pesquisa legal — provisoes-agendadas

**Pergunta:** Provisao e lancamento recorrente copiados de um modelo para rascunho: o que a norma contabil exige do lancamento, o que e provisao, e quais provisoes sao dedutiveis no IRPJ/CSLL
**Aberto em:** 2026-12-22T15:59:36-03:00 · **Atualizado em:** 2026-12-22T16:03:02-03:00
**Método:** acervo ctresb/leis como fonte primária (texto convertido de fonte oficial); fonte oficial
conferida quando há evidência de texto mais novo. Documentos salvos com hash para referência.

<!-- ANALISE -->
## 1. Conclusão
1. **A provisão agendada não carrega regra de lei.** O sistema copia um lançamento-modelo para rascunho; quem decide o que se provisiona, a conta e o valor é a pessoa. Nenhuma norma lida pede ou proíbe esse mecanismo.
2. **O rascunho precisa dos elementos mínimos do lançamento** quando for aprovado: data do fato, conta devedora, conta credora, histórico, valor e identificação única (ITG 2000 (R1), item 6 [D05]). A escrituração é de responsabilidade do profissional da contabilidade (item 12 [D05]): por isso uma pessoa revisa cada rascunho.
3. **Regime de competência** é a base da provisão mensal (Lei 6.404/1976, art. 177, caput [D03]).
4. **No Lucro Real, só três provisões são dedutíveis:** férias de empregados, décimo terceiro salário e as técnicas de seguro, capitalização, previdência e planos de saúde (Lei 9.249/1995, art. 13, I [D04]; RIR/2018, arts. 339, 340, 342 e 343 [D01]). Qualquer outra provisão é adicionada ao lucro líquido (RIR/2018, art. 260, caput, I [D01]) e a reversão do saldo dela pode ser excluída (art. 261, parágrafo único, V [D01]: "as reversões dos saldos das provisões não dedutíveis").
5. **Férias e 13º têm limite de valor na lei** (RIR/2018, art. 342, § 1º, e art. 343, parágrafo único [D01]). Esse cálculo não é deste nó: é do DP. Aqui o valor é digitado pela pessoa.
6. **Reversão da provisão no mês seguinte não é estorno.** O estorno da ITG 2000 é "lançamento inverso àquele feito erroneamente" (item 33 [D05]), uma das formas de retificação de erro (item 31). Reverter uma provisão certa é lançamento novo, com histórico próprio. Leitura da sessão, a confirmar com o contador (§4).

## 2. Fundamentação
| Ponto | Norma (art.) | Fonte | Trecho literal |
|---|---|---|---|
| Elementos mínimos do lançamento | ITG 2000 (R1), item 6 | [D05] | "data do registro contábil, ou seja, a data em que o fato contábil ocorreu" … "histórico que represente a essência econômica da transação" |
| Quem responde pela escrituração | ITG 2000 (R1), item 12 | [D05] | "atribuição e de responsabilidade exclusivas do profissional da contabilidade legalmente habilitado" |
| Estorno é correção de erro | ITG 2000 (R1), itens 31 e 33 | [D05] | "O estorno consiste em lançamento inverso àquele feito erroneamente, anulando-o totalmente." |
| Lançamento fora de época | ITG 2000 (R1), item 36 | [D05] | "devem consignar, nos seus históricos, as datas efetivas das ocorrências e a razão do registro extemporâneo" |
| Competência | Lei 6.404/1976, art. 177, caput | [D03] | "registrar as mutações patrimoniais segundo o regime de competência" |
| Provisão dedutível é exceção | Lei 9.249/1995, art. 13, I | [D04] | "de qualquer provisão, exceto as constituídas para o pagamento de férias de empregados e de décimo-terceiro salário" |
| Só as autorizadas | RIR/2018, art. 339 | [D01] | "somente serão dedutíveis as provisões expressamente autorizadas neste Regulamento" |
| Férias | RIR/2018, art. 342, caput e § 1º | [D01] | "provisão para pagamento de remuneração correspondente a férias de seus empregados" |
| 13º | RIR/2018, art. 343 | [D01] | "um doze avos da remuneração, acrescido dos encargos sociais" |
| Adição da indedutível | RIR/2018, art. 260, caput, I | [D01] | "as provisões … que … não sejam dedutíveis na determinação do lucro real" |

## 3. Vigência conferida
- **Lei 9.249, art. 13, I:** o acervo [D02] marca o inciso como revogado. O `legal.py` avisa que isso é erro conhecido (conferido em 10/12/2026). Baixei o Planalto em 22/12/2026 [D04]: o inciso está em vigor, com "(Vide Lei 9.430, de 1996)". Vale [D04].
- **RIR/2018:** o acervo traz corpo vazio; usei o complemento local, texto do Planalto conferido em 15/12/2026 [D01]. O RIR consolida a lei só até 31/12/2016. Os arts. 339, 342 e 343 repetem a Lei 9.249, art. 13, I, que segue vigente [D04]. Não procurei lei posterior a 2016 que mude os limites de férias e 13º, porque o cálculo não é deste nó.
- **ITG 2000 (R1):** baixada do CFC em 22/12/2026 [D05], mesmo SHA-256 dos dossiês `verif-2026-10-17-contabil-lacunas` e `fechamento-assistido-dlpa-dmpl-notas`. Aquele dossiê registra "em vigor: SIM" no SRE do CFC; não reconferi o status hoje.
- **Lei 6.404:** texto compilado, sem alerta [D03].

## 4. Ambiguidades (só o que precisa de decisão humana)
1. **Reversão da provisão: estorno ou lançamento novo?** Leitura A: lançamento novo e inverso, com histórico próprio; o original segue "Lançado". Leitura B: estorno, que marca o original como "Estornado". A ITG 2000, itens 31 a 33, trata estorno como correção de erro, o que favorece A. **Mais segura: A.** Pergunta ao contador: "A reversão mensal de uma provisão correta pode sair como lançamento inverso comum, sem marcar o lançamento original como estornado?" Não trava: o BRIEF adota A e o estorno manual continua disponível.
2. **Provisão indedutível lançada por rascunho.** A lei manda adicionar (art. 260) e controlar a reversão. O sistema não sabe se uma partida é provisão indedutível: a conta é escolha da pessoa. Leitura A: o modelo ganha uma marca "indedutível no Lucro Real", só informativa. Leitura B: nada no modelo; o contador lança o ajuste no e-Lalur como hoje. **Mais segura: B com aviso na tela.** Pergunta: "Vale a pena uma marca informativa no modelo, ou o controle pelo e-Lalur basta?" Não trava.

## 5. Lacunas
- **NBC TG 25 (provisões e contingências), NBC TG 1000 e ITG 1000** não estão no acervo `ctresb/leis` (a pasta `reguladores/cfc` só tem resoluções e portarias de 2017 em diante). Não baixei. O BRIEF não depende delas, porque o sistema não decide o que é provisão.
- Não li a Lei 4.090/1962 nem a CLT sobre o cálculo de 13º e férias: é do DP.
<!-- /ANALISE -->

## Fontes consultadas
- **[D01]** Decreto nº 9.580 de 22/11/2018 — Complemento local do acervo (fonte oficial direta)  
  Acervo: <complemento local: C:\Users\smurf\.claude\tools\pesquisa-legal\acervo-complemento\federal\decretos\2018\dec-9580-2018-11-22.md>  
  Fonte oficial declarada: <https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/decreto/d9580.htm> · versao_texto: texto do Planalto com o Regulamento (anexo) completo; consolida a legislação até 31/12/2016 (art. 3º do decreto) · cópia de 2026-12-15  
  Lido em 2026-12-22T15:59:52-03:00 · arquivo local `docs/D01_dec-9580-2018-11-22.md` · SHA-256 `d96064d0d7ca910aac99be4eed7bc4555acee756eb88a990cc2cb70c4b84f865`  
  ⚠ CORREÇÃO CONHECIDA: CORPO VAZIO NO ACERVO (conferido em 15/12/2026): o arquivo do acervo traz só os 5 artigos do decreto, sem o Regulamento anexo. O complemento local tem o texto completo do Planalto (arts. 1 a 1.050 do Regulamento). Atenção: o RIR consolida a legislação só até 31/12/2016 (art. 3º do decreto); mudança por lei posterior (por exemplo, a reforma do IRPF) altera a base legal e pode não estar no texto do regulamento: conferir a lei antes de citar o artigo do RIR.
- **[D02]** Lei nº 9.249 de 26/12/1995 — Acervo ctresb/leis (espelho de fonte oficial)  
  Acervo: <https://github.com/ctresb/leis/blob/d955e7e66c4a7176278ee8ac74513668de7fc989/federal/leis-ordinarias/1995/lei-9249-1995-12-26.md>  
  Fonte oficial declarada: <https://normas.leg.br/?urn=urn:lex:br:federal:lei:1995-12-26;9249> · versao_texto: compilada (texto vigente) · cópia de 2026-10-13  
  Lido em 2026-12-22T15:59:54-03:00 · arquivo local `docs/D02_lei-9249-1995-12-26.md` · SHA-256 `18cb96b64a850a3f9b738da870044230b76a336068e3fae79cb83f10b14d4699`  
  ⚠ CORREÇÃO CONHECIDA: TEXTO ERRADO no art. 13, I: o arquivo marca o inciso como revogado pela Lei 9.430/1996, mas no Planalto (conferido em 10/12/2026, https://www.planalto.gov.br/ccivil_03/leis/l9249.htm) ele está em vigor, sem tachado, com 'Vide Lei 9.430': veda a dedução de qualquer provisão, salvo férias, 13º e provisões técnicas de seguros e previdência. Para o art. 13, usar o texto oficial.
- **[D03]** Lei nº 6.404 de 15/12/1976 — Acervo ctresb/leis (espelho de fonte oficial)  
  Acervo: <https://github.com/ctresb/leis/blob/93b36bd206c427bbc1105b9d267654e75e7e6f56/federal/leis-ordinarias/1976/lei-6404-1976-12-15.md>  
  Fonte oficial declarada: <https://normas.leg.br/?urn=urn:lex:br:federal:lei:1976-12-15;6404> · versao_texto: compilada (texto vigente) · cópia de 2026-10-13  
  Lido em 2026-12-22T15:59:56-03:00 · arquivo local `docs/D03_lei-6404-1976-12-15.md` · SHA-256 `5d16d68dae24463ba09ac3b4557d4a2b4b2004d0abee18d0783446f79e6fcb27`
- **[D04]** L9249 — Presidência - legislação federal  
  Link oficial: <https://www.planalto.gov.br/ccivil_03/leis/l9249.htm>  
  Baixado em 2026-12-22T16:00:02-03:00 · arquivo local `docs/D04_l9249-htm.html` · SHA-256 `bcef64dcc04185bd78b54b05fd2ee13a5a72dd89e03275ee0b138be4a0f09ffc`
- **[D05]** D05_ITG2000-R1-pdf — Conselho Federal de Contabilidade (SRE: resoluções e NBC)  
  Link oficial: <https://www1.cfc.org.br/sisweb/SRE/docs/ITG2000(R1).pdf>  
  Baixado em 2026-12-22T16:00:20-03:00 · arquivo local `docs/D05_ITG2000-R1-pdf.pdf` · SHA-256 `6b4355f83fb74d084248893d4dc3ce78258a624a151dabcaebb801d9a63042e5`

## Registro de buscas
_Nenhuma busca registrada._
