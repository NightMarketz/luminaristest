# Relatório de pesquisa legal — fechamento-pecas

**Pergunta:** Conciliacao de contas, DLPA/DMPL, notas explicativas e registros J210/J215/J800 da ECD: conteudo minimo das demonstracoes por porte, transicao de porte, comparativo, leiaute campo a campo e edicao vigente do manual
**Aberto em:** 2026-12-22T16:03:02-03:00 · **Atualizado em:** 2026-12-22T16:24:56-03:00
**Método:** acervo ctresb/leis como fonte primária (texto convertido de fonte oficial); fonte oficial
conferida quando há evidência de texto mais novo. Documentos salvos com hash para referência.

<!-- ANALISE -->
## 1. Conclusão

Complementa o dossiê `fechamento-assistido-dlpa-dmpl-notas` (22/10/2026). Tudo abaixo foi relido nos textos em 22/12/2026.

1. **O manual da ECD vigente em 22/12/2026 é o do Leiaute 9, anexo ao ADE Cofis nº 01/2026, "Atualização: maio de
   2026"** (236 pp.). A página oficial de manuais [D07] lista essa edição como a mais nova, e o PDF baixado dela [D08]
   tem o mesmo sha256 `bc63f0a8…` fixado na decisão D-2026-10-17-MANUAL-ECD-L9-MAIO. Grau: verificado.
2. **J210 lista nove regras de registro e duas de campo** ([D08] pp. 187-189; contadas pelos nomes: as nove do cabeçalho
   do registro, das quais duas são as variantes `_MF` de moeda funcional, mais as duas da seção IV). Erro: `REGRA_COD_AGL_DUPLICIDADE`,
   `REGRA_EXISTE_DLPA_OU_DMPL` (mesmo `IND_TIP` em todos), `REGRA_VALIDA_DMPL_COM_SALDO_FIN` (saldo final = soma dos I155
   na data final), `REGRA_EXISTE_AGL_J210_MESMO_GRUPO` (conta de natureza patrimônio líquido),
   `REGRA_EXISTE_AGLUTINACAO_J210` (I052 de conta analítica), `REGRA_VALIDA_TOT_AGLUTINACAO_J215` e
   `REGRA_EXISTE_NOTA_EXPLICATIVA`. Aviso: `REGRA_UNICO_DLPA` e `REGRA_VALIDA_DMPL_COM_SALDO_INI` (saldo inicial = I155
   da data inicial). `NOTAS_EXP_REF` é campo 09, tipo C, tamanho 12, não obrigatório. Grau: verificado.
3. **J215** ([D08] pp. 190-191): 5 campos; `IND_DC_FAT` aceita D, C, P (subtotal ou total positivo) e N (negativo). "O
   primeiro registro J215 deve conter o saldo inicial do código de aglutinação do registro J210." Única regra:
   `REGRA_DUPLICIDADE_HIST_FAT` (aviso). Grau: verificado.
4. **J800** ([D08] pp. 191-192): 6 campos; `TIPO_DOC` 001, 002, 003, 010, 011, 012, 099; `HASH_RTF` tipo C, tamanho 041,
   "preenchido automaticamente pelo sistema"; `ARQ_RTF` até 30 megabytes; `IND_FIM_RTF` = "J800FIM"; única regra de
   campo `REGRA_VALIDA_HASH_ARQUIVO`. O registro **não** lista regra de tag proibida no RTF (a do J801 é própria dele).
   Grau: verificado.
5. **J100 e J150** trazem `NOTA_EXP_REF` (campos 12 e 13, C 12, não obrigatório), com a mesma
   `REGRA_EXISTE_NOTA_EXPLICATIVA` ([D08] pp. 175-184). Grau: verificado.
6. **Porte muda com histerese de dois anos.** Microentidade é a de receita bruta até R$ 4,8 milhões por ano ([D03]
   P2). Quem ultrapassar o limite "por 2 (dois) anos consecutivos" passa "obrigatoriamente" à NBC TG 1001 ou superior
   "a partir do ano seguinte" ([D03] P3); quem ficar abaixo por dois anos consecutivos "pode optar" pela 1002 ([D03]
   P4); quem sobe por vontade própria só volta depois de dois anos ([D03] P5). O mesmo vale no teto de R$ 78 milhões
   ([D04] P3). Já a ITG 1000 classifica pelo "exercício anterior" ([D05] item 5). Grau: verificado; a convivência das
   duas regras é a ambiguidade 1.
7. **Conciliação de contas segue sem norma própria.** Nada em [D03], [D04], [D05] ou [D06] a impõe. Decorre de o
   balanço exprimir "a situação real" ([D02] art. 1.188) e de as análises serem do profissional ([D06] item 12).
   Grau: verificado por ausência nos textos lidos.
8. **Linhas mínimas da DLPA e da DMPL.** [D03] item 6.1 (a) a (h) e [D04] item 6.1 (a) a (i): saldo inicial, ajustes
   de exercícios anteriores, reversão de reservas de lucros, resultado líquido, dividendos pagos, dividendos a pagar,
   aumento ou redução do capital, saldo final. [D01] art. 186 acrescenta transferências para reservas e a parcela dos
   lucros incorporada ao capital. O modelo do Anexo 10 da ITG 1000 usa uma linha só de "Lucros Distribuídos" [D05].
9. **Comparativo é obrigatório:** "de forma comparativa com as do ano anterior" ([D03] P11; [D04] P12).
10. **Notas:** referência cruzada em cada item ([D04] item 8.3; [D05] A6.10); 1ª nota = a entidade e 2ª = declaração de
    conformidade ([D05] A6.7 e A6.8); resumo de práticas como 3ª nota ou distribuído ([D05] A6.11).
11. **Carta de responsabilidade:** o modelo é o Anexo 1 da ITG 1000 e é obtida "ao término de cada exercício social"
    ([D05] itens 13 e 14).
12. **As demonstrações são transcritas no Diário**, com as assinaturas ([D06] item 13). É a base para levar a DLPA/DMPL
    e as notas à ECD, que é o Diário digital.
13. **Os limites acompanham a lei tributária:** vinculados à LC 123, art. 3º, II, e à Lei 9.718, art. 13; mudando lá,
    mudam na norma ([D04] P9; [D05] item 11).

## 2. Fundamentação
| Ponto | Norma (art.) | Fonte | Trecho literal |
|---|---|---|---|
| Edição vigente do manual | página de manuais do Sped | [D07] | "Manual da ECD - Versão em pdf - Leiaute 9 (Atualização - maio/2026)" |
| Mesmo `IND_TIP` | `REGRA_EXISTE_DLPA_OU_DMPL` | [D08] p. 188 | "todos os registros J210 da escrituração possuem o mesmo valor" |
| Saldo inicial do J210 | `REGRA_VALIDA_DMPL_COM_SALDO_INI` | [D08] p. 188 | "gera um aviso" |
| Soma dos J215 | `REGRA_VALIDA_TOT_AGLUTINACAO_J215` | [D08] p. 189 | "soma de todos os valores dos fatos contábeis […] subtraída do saldo inicial" |
| Primeiro J215 | texto do registro | [D08] p. 190 | "o primeiro registro J215 deve conter o saldo inicial" |
| Tamanho do RTF | J800 | [D08] p. 191 | "com limite de 30 MB" |
| Dois anos seguidos | NBC TG 1002, P3 | [D03] | "por 2 (dois) anos consecutivos passarão, obrigatoriamente" |
| Volta opcional | NBC TG 1002, P4 | [D03] | "podem optar por esta Norma, a partir do ano seguinte" |
| Porte pelo ano anterior | ITG 1000, item 5 | [D05] | "cuja receita bruta do exercício anterior tenha sido" |
| Comparativo | NBC TG 1002, P11 | [D03] | "de forma comparativa com as do ano anterior" |
| Linhas da DLPA | NBC TG 1002, 6.1 | [D03] | "ajustes de exercícios anteriores" |
| DLPA da S.A. | Lei 6.404, art. 186, III | [D01] | "a parcela dos lucros incorporada ao capital" |
| Referência cruzada | NBC TG 1001, 8.3 | [D04] | "indicar em cada item das demonstrações contábeis a referência" |
| 2ª nota | ITG 1000, A6.8 | [D05] | "deve conter a declaração da administração" |
| Carta | ITG 1000, item 14 | [D05] | "deve ser obtida ao término de cada exercício social" |
| Transcrição no Diário | ITG 2000 (R1), item 13 | [D06] | "devem ser transcritas no Livro Diário" |
| Análises do profissional | ITG 2000 (R1), item 12 | [D06] | "de atribuição e de responsabilidade exclusivas do profissional" |

## 3. Vigência conferida
- Alertas do acervo: nenhum em [D01] e [D02] (compilada, cópia de 13/10/2026, menos de 90 dias).
- NBC TG 1001, NBC TG 1002, ITG 1000 e ITG 2000 **não estão no acervo** (`reguladores/cfc` só tem resoluções e
  portarias de 2017 a 2026; buscas por 1001, 1002, itg-1000 e itg-2000 = 0). Por isso vieram do CFC [D03] a [D06]. Os
  quatro sha256 são iguais aos de 22/10/2026: o CFC não trocou os arquivos.
- [D08]: mesma edição e mesmo sha da decisão de 17/10. A página [D07] não lista edição posterior a maio/2026.
- **Não conferido:** o status "em vigor" de [D03], [D04] e [D05] no sistema de normas do CFC (a página não expõe
  status por endereço direto). Os textos não trazem marca de revisão.
- O texto de [D03] a [D06] e de [D08] foi extraído com `pdftotext` (o `legal.py` gravou "sem texto" por falta do
  `pypdf` nesta máquina). Para [D08] foi usado também o texto já extraído do mesmo sha no dossiê `gates-humanos-lei`.

## 4. Ambiguidades (só o que precisa de decisão humana)
1. **Microentidade que passou do limite num ano só.** [D05] item 5 classifica pelo exercício anterior; [D03] P3 só
   obriga a mudar depois de dois anos seguidos. Leituras: (a) muda já no ano seguinte; (b) pode ficar na 1002 até o
   segundo ano. A mais segura para o sistema é aplicar a mais exigente e deixar o contador marcar o porte. Pergunta ao
   contador: *"Uma microentidade que passou de R$ 4,8 milhões num ano só: no ano seguinte você já aplica a NBC TG 1001
   ou espera o segundo ano seguido?"*
2. **Soma dos J215** (`REGRA_VALIDA_TOT_AGLUTINACAO_J215`). O texto admite "soma dos fatos menos o saldo inicial" e
   "saldo inicial menos a soma dos fatos (débito positivo)"; não diz se linhas P/N entram. Só o PVA resolve. Leitura
   segura: não emitir até o teste.
3. **`HASH_RTF` do J800:** tamanho 041, exemplo com 40 caracteres, algoritmo não declarado. Só o PVA resolve.
4. **Dividendos pagos × a pagar** ([D03] 6.1 (e) e (f)) em uma ou duas linhas: o Anexo 10 de [D05] usa uma. Pergunta
   ao contador, de apresentação.
5. Seguem abertas as ambiguidades 1 a 4 do dossiê de 22/10 (declaração da microentidade, "999" × "099", ocorrência do
   J800, Ltda. com regência supletiva da Lei das S.A.).

## 5. Lacunas
- Não há norma que diga quem confere a composição de uma conta nem de quanto em quanto tempo.
- Não foi lido o texto das Seções 10 (erros e mudança de prática) das duas NBC; o sistema só classifica "ajuste de
  exercícios anteriores" por escolha do contador.
<!-- /ANALISE -->

## Fontes consultadas
- **[D01]** Lei nº 6.404 de 15/12/1976 — Acervo ctresb/leis (espelho de fonte oficial)  
  Acervo: <https://github.com/ctresb/leis/blob/93b36bd206c427bbc1105b9d267654e75e7e6f56/federal/leis-ordinarias/1976/lei-6404-1976-12-15.md>  
  Fonte oficial declarada: <https://normas.leg.br/?urn=urn:lex:br:federal:lei:1976-12-15;6404> · versao_texto: compilada (texto vigente) · cópia de 2026-10-13  
  Lido em 2026-12-22T16:03:25-03:00 · arquivo local `docs/D01_lei-6404-1976-12-15.md` · SHA-256 `5d16d68dae24463ba09ac3b4557d4a2b4b2004d0abee18d0783446f79e6fcb27`
- **[D02]** Lei nº 10.406 de 10/01/2002 — Acervo ctresb/leis (espelho de fonte oficial)  
  Acervo: <https://github.com/ctresb/leis/blob/40fe0ecf521a6ae5e22077bcc927c90a9477d3a5/federal/leis-ordinarias/2002/lei-10406-2002-01-10.md>  
  Fonte oficial declarada: <https://normas.leg.br/?urn=urn:lex:br:federal:lei:2002-01-10;10406> · versao_texto: compilada (texto vigente) · cópia de 2026-10-13  
  Lido em 2026-12-22T16:03:28-03:00 · arquivo local `docs/D02_lei-10406-2002-01-10.md` · SHA-256 `be0cd7d8a1eaacb21cb64f07086929db91f43ad3149b3c721cd33873d328c32c`
- **[D03]** D03_NBCTG1002-pdf — Conselho Federal de Contabilidade (SRE: resoluções e NBC)  
  Link oficial: <https://www1.cfc.org.br/sisweb/SRE/docs/NBCTG1002.pdf>  
  Baixado em 2026-12-22T16:03:28-03:00 · arquivo local `docs/D03_NBCTG1002-pdf.pdf` · SHA-256 `22e993c60f44fb4aedeea3a51af2a4a5a8fa3baf440d9e413e0fddcbda9bd335`
- **[D04]** D04_NBCTG1001-pdf — Conselho Federal de Contabilidade (SRE: resoluções e NBC)  
  Link oficial: <https://www1.cfc.org.br/sisweb/SRE/docs/NBCTG1001.pdf>  
  Baixado em 2026-12-22T16:03:28-03:00 · arquivo local `docs/D04_NBCTG1001-pdf.pdf` · SHA-256 `6f1b3a9f510837877ef19e4021fb843e89f695839fd6556c80ed65271559f141`
- **[D05]** D05_ITG-1000-pdf — Conselho Federal de Contabilidade (SRE: resoluções e NBC)  
  Link oficial: <https://cfc.org.br/wp-content/uploads/2023/01/ITG-1000.pdf>  
  Baixado em 2026-12-22T16:03:29-03:00 · arquivo local `docs/D05_ITG-1000-pdf.pdf` · SHA-256 `d90a03fffd4d4fa4d3372e089029acb5823279e9db9b60b0e73e2cdde919440f`
- **[D06]** D06_ITG2000-R1-pdf — Conselho Federal de Contabilidade (SRE: resoluções e NBC)  
  Link oficial: <https://www1.cfc.org.br/sisweb/SRE/docs/ITG2000(R1).pdf>  
  Baixado em 2026-12-22T16:03:29-03:00 · arquivo local `docs/D06_ITG2000-R1-pdf.pdf` · SHA-256 `6b4355f83fb74d084248893d4dc3ce78258a624a151dabcaebb801d9a63042e5`
- **[D07]** Manuais — Órgãos federais (Receita, ANPD, INSS, etc.)  
  Link oficial: <http://sped.rfb.gov.br/pasta/show/1569>  
  Baixado em 2026-12-22T16:03:34-03:00 · arquivo local `docs/D07_1569.html` · SHA-256 `e5a33e5ba64dbf2e9fb73f5c167e6be10e8e4f46c4d5c4118d16a847c6f232a4`
- **[D08]** D08_Manual_de_Orienta-c3-a7-c3-a3o_da_ECD_Leiaute_20_maio_2026-p — Órgãos federais (Receita, ANPD, INSS, etc.)  
  Link oficial: <http://sped.rfb.gov.br/estatico/71/1BD273E4A9F51ED8EF01AC3A6BC15812A3481F/Manual_de_Orienta%c3%a7%c3%a3o_da_ECD_Leiaute_20_maio_2026.pdf>  
  Baixado em 2026-12-22T16:03:43-03:00 · arquivo local `docs/D08_Manual_de_Orienta-c3-a7-c3-a3o_da_ECD_Leiaute_20_maio_2026-p.pdf` · SHA-256 `bc63f0a893ce4b2262b73426717e1cb5546704db58eaf81791fb296468bacc91`

## Registro de buscas
_Nenhuma busca registrada._
