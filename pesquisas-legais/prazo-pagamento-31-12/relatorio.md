# Relatório de pesquisa legal — prazo-pagamento-31-12

**Pergunta:** 31/12 é dia útil para pagamento de tributo federal (DARF) e IBS/CBS? Resolução CMN sem expediente bancário ao público
**Aberto em:** 2026-12-02T00:06:31-03:00 · **Atualizado em:** 2026-12-03T10:57:42-03:00
**Método:** acervo ctresb/leis como fonte primária (texto convertido de fonte oficial); fonte oficial
conferida quando há evidência de texto mais novo. Documentos salvos com hash para referência.

<!-- ANALISE -->
## 1. Conclusão
**DARF federal (IRPJ/CSLL).** Não vence no último dia útil do ano: nesse dia não há atendimento presencial nas
instituições financeiras, só operações entre elas ([D01]/[D04] art. 3º). A Agenda Tributária da RFB aplica a regra e põe
a estimativa mensal de novembro no dia útil anterior: 30/12/2025 [D02], com 31/12/2025 só para declarações [D03]; e
29/12/2022 [D05], com 30/12/2022, sexta-feira e último dia útil daquele ano, sem DARF [D06]. A regra é "o último dia útil
do ano", não o dia 31/12 literal. Grau: **verificado** para 2022 e 2025 (agenda); **inferido** para os demais anos
(mesma norma vigente). Entrega de declaração em 31/12 não é afetada.

**CBS.** O Decreto 13.194, de 02/12/2026 [D10], deu nova redação ao art. 45 p.ú. do Decreto 12.955/2026: a aferição do
último dia útil passa a considerar os feriados "bem como os dias sem expediente bancário". Vale desde a publicação (art.
3º, II; só os arts. 528 a 536 ficam para 01/01/2027). O decreto **não diz quais são** esses dias. **IBS:** o decreto não
altera o regulamento do IBS (Res. CGIBS 6/2026, art. 45 p.ú.: só feriados). Código de IBS/CBS **não alterado** (§4).

## 2. Fundamentação
| Ponto | Norma (art.) | Fonte | Trecho literal |
|---|---|---|---|
| Sem atendimento no último dia útil do ano | Res. CMN 4.880/2020 art. 3º | [D01] [D04] | "Não haverá atendimento presencial no último dia útil do ano, admitindo-se naquele dia somente operações entre as instituições referidas no art. 1º." |
| Dias não úteis do mercado financeiro | Res. CMN 4.880/2020 art. 6º | [D01] | "Não são considerados dias úteis, para fins de operações praticadas no mercado financeiro e de prestação de informações ao Banco Central do Brasil, os sábados, domingos e feriados de âmbito nacional, bem como: I - a segunda-feira e a terça-feira de Carnaval; e II - o dia dedicado a Corpus Christi." |
| Estimativa de nov/2025 em 30/12 | Agenda RFB 2025 | [D02] [D03] | 30/12/2025 lista a estimativa mensal; 31/12/2025 só traz DCTFWeb, DME e DOI |
| Estimativa de nov/2022 em 29/12 | Agenda RFB 2022 | [D05] [D06] | "2362 IRPJ … Demais Entidades - Estimativa Mensal Novembro/2022" em 29/12/2022; 30/12/2022 sem DARF |
| Vencimento da CBS, redação original | Dec. 12.955/2026 art. 45 p.ú. | [D07] | "… considerados os feriados nacionais, estaduais e municipais." |
| Vencimento da CBS, redação nova | Dec. 13.194/2026 (altera o art. 45 p.ú.) | [D10] | "… considerados os feriados nacionais, estaduais, distritais e municipais, bem como os dias sem expediente bancário." |
| Mesma expressão nos arranjos de pagamento | Dec. 12.955 art. 312-A § 2º (Dec. 13.194) | [D10] | "… bem como os dias sem expediente bancário." |

## 3. Vigência conferida
- [D01] é "publicação original" no acervo. A página do normativo no BCB [D04] traz Revogado: false e Atualizacoes: null.
- [D07] (cópia do acervo) está desatualizado em relação ao [D10]; o compilado do Planalto [D09] e o próprio Decreto 13.194
  [D10] são a fonte oficial usada, pela evidência de texto mais novo (o hash do Planalto mudou desde 24/11).
- Regulamento do IBS: versão 2 aprovada em 10/11 e ainda sem publicação em 24/11 (dossiê `regulamento-ibs-v2-art45`);
  não reconferido aqui.

## 4. Ambiguidades (só o que precisa de decisão humana)
**CBS — quais são os "dias sem expediente bancário"?** (`server/src/lib/ibsCbsApuracao.ts`, `ultimoDiaUtilDoMesSeguinte`,
hoje só fim de semana e feriado):
- (a) Régua do DARF (`ultimoDiaUtilFederalDoMesSeguinte`: último dia útil do ano + Carnaval, Paixão e Corpus Christi),
  só para a CBS. Antecipar pagamento não gera multa. Casos que mudam: competência 2027-11 (hoje 31/12/2027) e 2028-01
  (hoje 29/02/2028, terça de Carnaval; Páscoa em 16/04/2028).
- (b) Só a Res. CMN 4.880 (art. 3º e art. 6º): Sexta-feira da Paixão não está no art. 6º e dependeria de lei local.
- (c) Manter só feriados até haver ato ou agenda que liste os dias.
- **Recomendada: (a) para a CBS, IBS inalterado.** Grau: **inferido**.
- A função é compartilhada com o IBS, e a linha PUBLISHED `ibscbs-cbs-vencimento-2027` de
  `server/prisma/data/legal_parameters_ibs_cbs_v2.sql` cita a redação antiga do art. 45 e o hash antigo.
- Pergunta ao contador: "Quais dias o Decreto 13.194/2026 chama de 'sem expediente bancário' no vencimento da CBS? O
  último dia útil do ano e Carnaval/Corpus Christi entram?"

## 5. Lacunas
- Não há texto da RFB (ADE ou IN) que formalize o recuo do DARF no fim do ano; a regra vem do art. 3º e da Agenda.
- Não há agenda oficial de CBS/IBS.
- O Decreto 13.194/2026 altera o Decreto 12.955 em muitos outros artigos; não foram mapeados nesta pesquisa.
<!-- /ANALISE -->

## Fontes consultadas
- **[D01]** RESOLUÇÃO CMN Nº 4.880, DE 23 DE DEZEMBRO DE 2020 — Acervo ctresb/leis (espelho de fonte oficial)  
  Acervo: <https://github.com/ctresb/leis/blob/a19db809aff56506fe9b66b23bbd7d678ee445a9/reguladores/bcb/resolucoes/2020/resolucao-cmn-n-4.880-de-23-de-dezembro-de-2020-296158086.md>  
  Fonte oficial declarada: <https://www.in.gov.br/web/dou/-/resolucao-cmn-n-4.880-de-23-de-dezembro-de-2020-296158086> · versao_texto: publicação original · cópia de 2026-10-21  
  Lido em 2026-12-02T00:06:48-03:00 · arquivo local `docs/D01_resolucao-cmn-n-4-880-de-23-de-dezembro-de-2020-296158086.md` · SHA-256 `8aef4cd6cad4209dd6fc7a9e2fc9ce2d339f63029e9da5b97947bdb584dc929d`  
  ⚠ versao_texto = 'publicação original' (não é texto compilado: alterações posteriores não aparecem)
- **[D02]** Dia 30/12/2025 — Receita Federal — Órgãos federais (Receita, ANPD, INSS, etc.)  
  Link oficial: <https://www.gov.br/receitafederal/pt-br/assuntos/agenda-tributaria/2025/dezembro/dia-30-12-2025>  
  Baixado em 2026-12-02T00:06:57-03:00 · arquivo local `docs/D02_dia-30-12-2025.html` · SHA-256 `d852308e1f6c95fce78399648196ba5971d7c512f468a7c5ba9a0dfe7b192ffa`
- **[D03]** Dia 31/12/2025 — Receita Federal — Órgãos federais (Receita, ANPD, INSS, etc.)  
  Link oficial: <https://www.gov.br/receitafederal/pt-br/assuntos/agenda-tributaria/2025/dezembro/dia-31-12-2025>  
  Baixado em 2026-12-02T00:06:59-03:00 · arquivo local `docs/D03_dia-31-12-2025.html` · SHA-256 `4f37d3235bb8b0c076a8ad80d1b613defc6a7c44b0880adfa9c7b06a817a3476`
- **[D04]** Resolução Nº 4.880 — Órgãos federais (Receita, ANPD, INSS, etc.)  
  Link oficial: <https://www.bcb.gov.br/api/conteudo/app/normativos/exibenormativo?p1=Resolu%C3%A7%C3%A3o%20CMN&p2=4880>  
  Baixado em 2026-12-02T00:07:19-03:00 · arquivo local `docs/D04_exibenormativo.html` · SHA-256 `350ae447677b1faf3fb784863e0f855a4c4b6c19766f20e5345985a8a20d6275`
- **[D05]** Dia 29/12/2022 — Receita Federal — Órgãos federais (Receita, ANPD, INSS, etc.)  
  Link oficial: <https://www.gov.br/receitafederal/pt-br/assuntos/agenda-tributaria/2022/dezembro/dia-29-12-2022>  
  Baixado em 2026-12-02T00:07:30-03:00 · arquivo local `docs/D05_dia-29-12-2022.html` · SHA-256 `a90a26699b9b377d01870652ca36520a5b2fa6d6931dcf9d6829d81f42b381d8`
- **[D06]** Dia 30/12/2022 — Receita Federal — Órgãos federais (Receita, ANPD, INSS, etc.)  
  Link oficial: <https://www.gov.br/receitafederal/pt-br/assuntos/agenda-tributaria/2022/dezembro/dia-30-12-2022>  
  Baixado em 2026-12-02T00:07:31-03:00 · arquivo local `docs/D06_dia-30-12-2022.html` · SHA-256 `a954eb718815c714924b6efcbe19c600b5dffb73dac1594de97fc448e5e1fdd9`
- **[D07]** Decreto nº 12.955 de 29/04/2026 — Acervo ctresb/leis (espelho de fonte oficial)  
  Acervo: <https://github.com/ctresb/leis/blob/517db958cd0ae2ba36c1f0b524b3cc55fe4198c6/federal/decretos/2026/dec-12955-2026-04-29.md>  
  Fonte oficial declarada: <https://normas.leg.br/?urn=urn:lex:br:federal:decreto:2026-04-29;12955> · versao_texto: original · cópia de 2026-10-15  
  Lido em 2026-12-03T10:42:31-03:00 · arquivo local `docs/D07_dec-12955-2026-04-29.md` · SHA-256 `5527dbfe923a984a86c22b27ef1c5c0b6f4f0c2996bbe14315e8804afd08bbd9`  
  ⚠ versao_texto = 'original' (não é texto compilado: alterações posteriores não aparecem)
- **[D08]** Lei Complementar nº 214 de 16/01/2025 — Acervo ctresb/leis (espelho de fonte oficial)  
  Acervo: <https://github.com/ctresb/leis/blob/571468687b4dc8d8f1a3b1dbd5f958ff85fad0cf/federal/leis-complementares/2025/lcp-214-2025-01-16.md>  
  Fonte oficial declarada: <https://normas.leg.br/?urn=urn:lex:br:federal:lei.complementar:2025-01-16;214> · versao_texto: republicação/retificação · cópia de 2026-10-13  
  Lido em 2026-12-03T10:42:33-03:00 · arquivo local `docs/D08_lcp-214-2025-01-16.md` · SHA-256 `f1f80d77a11f96d8eaf7777d647e577d04abd0fc28420ec22664be7a76ed8851`  
  ⚠ versao_texto = 'republicação/retificação' (não é texto compilado: alterações posteriores não aparecem)
- **[D09]** d12955 — Presidência - legislação federal  
  Link oficial: <https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2026/decreto/d12955.htm>  
  Baixado em 2026-12-03T10:42:40-03:00 · arquivo local `docs/D09_d12955-htm.html` · SHA-256 `a02df6ddc5123f8b537edc5faa401a6d994c340b11ca773d047473ee8e80fd93`  
  ⚠ TEXTO MUDOU desde 2026-11-24. Dossiês que citaram a versão anterior: verif-2026-10-21-ibs-cbs-pr3 D04, e1-devolucao-pacote D05, fila-2026-10-27-bloco3-eficiencia D07, fila-2026-10-27-bloco4-draft D06, insumos-salao-sp D11, salao-sr27-base-cbs-parceiro-sem-cnpj D06, salao-prazo-ibs-icms-revenda D04, salao-2027-premissas-fora-simples D06, nfse-2027-salao-parceiro-cbs-ibs D05, dec12955-energia-eletrica-credito D02. Conferir se a conclusão deles ainda vale
- **[D10]** d13194 — Presidência - legislação federal  
  Link oficial: <https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2026/decreto/d13194.htm>  
  Baixado em 2026-12-03T10:43:02-03:00 · arquivo local `docs/D10_d13194-htm.html` · SHA-256 `f0343577f9a2b500a22c711b6155d773ca8556a2e3b874121806f9ddf9cf44eb`

## Registro de buscas
_Nenhuma busca registrada._
