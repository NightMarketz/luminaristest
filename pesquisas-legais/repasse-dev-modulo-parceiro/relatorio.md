# Relatório de pesquisa legal — repasse-dev-modulo-parceiro

**Pergunta:** Modalidade de repasse de menor custo tributario a dev parceiro que cede direitos de software (PF, MEI, Simples, Presumido); INSS, IRRF, CBS
**Aberto em:** 2026-12-12T10:12:24-03:00 · **Atualizado em:** 2026-12-12T10:34:43-03:00
**Método:** acervo ctresb/leis como fonte primária (texto convertido de fonte oficial); fonte oficial
conferida quando há evidência de texto mais novo. Documentos salvos com hash para referência.

<!-- ANALISE -->
## 1. Conclusão
Premissas: 2027; cessão total e definitiva dos direitos patrimoniais do software, por escrito (Lei 9.610 art. 49 II [D06]); pagamento mensal variável, em % do add-on pago (royalty-like). Alíquotas de CBS, ISS municipal e obrigações acessórias (EFD-Reinf, NFS-e) NÃO foram pesquisadas em norma primária (ver §5).

1. **Menor custo para a Luminaris: (A) PF autor.** Os valores da cessão de direitos autorais não integram o salário de contribuição (Lei 8.212 art. 28 §9º "v" [D01]; Dec. 3.048 art. 214 §9º XXI [D11]; IN RFB 2.110 art. 34 XX [D21]) e o art. 22 §2º [D01] tira da remuneração tudo o que o §9º do art. 28 exclui. Logo: sem 20% patronal (art. 22 III), sem RAT/terceiros e sem retenção de 11% (art. 31 Lei 8.212 [D01] e Dec. 3.048 art. 219 §2º [D11] só alcançam cessão/empreitada de mão de obra, lista fechada sem programação). Grau: **verificado** (texto lido) quanto à não incidência; **inferido** quanto a software ser "direito autoral" (Lei 9.609 art. 2º manda aplicar o regime das obras literárias [D10]).
2. **Para o dev, (A) é a mais barata até ~R$ 5,4 mil/mês de rendimento (IRRF zero até R$ 5 mil).** IRRF na fonte pela tabela progressiva (RIR art. 685, art. 688, art. 38 VII e art. 677 [D16]) e, desde 2026, redução do imposto que zera o IRRF até R$ 5.000/mês e decresce até R$ 7.350 (Lei 9.250 art. 3º-A, na Lei 15.270 art. 2º [D20]); no ajuste anual a redução vai até R$ 60 mil e zera em R$ 88,2 mil (Lei 15.270, art. 11-A da Lei 9.250 [D20]). Acima de R$ 7.350 não há redução e a marginal é 27,5% (dedução R$ 908,73: tabela de 2025, não relida; dossiê dp-tabelas-irrf-das-sst). Conta minha: carga efetiva ~6,5% em R$ 5,5 mil, ~9,4% em R$ 6 mil, ~15,1% em R$ 7.350 e ~18,4% em R$ 10 mil. Grau: **verificado** (redução) / **inferido** (cálculo).
3. **(C) PJ no Simples** passa a vencer (A) a partir de ~R$ 5,4 mil/mês no Anexo III (6%) ou ~R$ 7,9 mil/mês no Anexo V (15,5%), sem contar o INSS de 11% do pró-labore e o custo contábil do dev (**inferido**): o software (elaboração de programas e licenciamento/cessão de direito de uso) é atividade do LC 123 art. 18 §5º-D IV e V [D13]; vai ao **Anexo III** (6% a 33%) se fator r ≥ 28%, ou ao **Anexo V** (15,5% a 30,5%) se r < 28% (§§5º-J e 5º-M [D13]; Res. CGSN 140 art. 25 §1º V [D17]). Dev solo com só pró-labore costuma ter r < 28%, ou seja, Anexo V (15,5% na 1ª faixa). Sem 20% patronal fora do DAS e sem 11%. Grau: **verificado** (anexo); **inferido** (r típico).
4. **(B) MEI: inviável.** Programação/desenvolvimento (CNAE 62.xx) não consta do Anexo XI vigente [D18] (varredura de todas as linhas: só há instalação de rede, manutenção de computador, instrutor de informática, comércio). Res. CGSN 140 art. 100 §1º-C I veda ocupação fora do Anexo XI [D17], e o art. 100-A VI barra a inclusão de atividade tributada no Anexo V [D17]. Grau: **verificado** para o Anexo XI atual; vigência de 01/01/2027 conferida só em parte (ver §3).
5. **(D) PJ no Presumido** é a mais cara no conjunto: presunção de 32% (cessão de direitos ou serviços em geral: RIR art. 592 III "a"/"c" [D16]; Lei 9.249 art. 15 §1º III e art. 20 I [D22]) = IRPJ 15% x 32% = 4,8% (+10% adicional sobre a base acima de R$ 20 mil/mês) + CSLL 9% x 32% = 2,88% + PIS/Cofins cumulativos 0,65% + 3% (Lei 9.718 art. 8º [D23]; PIS 0,65% **assumido**, Lei 9.715 não lida) até 31/12/2026, + ISS. Em 2027 PIS/Cofins dão lugar à CBS (LC 214). Total federal ~11,3% mais ISS (até 5%) e mais a tributação do lucro distribuído (Lei 15.270 art. 6º-A: retenção de 10% acima de R$ 50 mil/mês por PF [D20]). Grau: **verificado** (presunção) / **assumido** (PIS e adicional).
6. **CBS em 2027 (LC 214 compilada no Planalto [D12]):** cessão/licenciamento de bem imaterial, inclusive direito, é fornecimento oneroso tributado (art. 3º II "b"; art. 4º §2º III). A Luminaris só credita o que vier **destacado em documento fiscal eletrônico** (art. 47 caput, §1º II, §2º I). Por tipo de dev: **PJ do regime regular** (Presumido ou Simples com opção do art. 41 §3º): crédito integral do CBS destacado. **PJ do Simples sem a opção:** crédito só no "montante equivalente ao devido por meio desse regime" (art. 47 §9º II), ou seja, só a parcela de CBS do DAS, bem menor que a alíquota cheia. **PF contribuinte** (habitual/profissional, art. 21 I "c"): se emitir documento fiscal com CBS destacado, crédito integral. **PF nanoempreendedor** (receita < 50% do limite MEI, art. 26 IV; limite 2027 = R$ 110 mil pela LC 238 art. 2º [D19], logo ~R$ 55 mil, **inferido**): não é contribuinte, não destaca CBS e **não gera crédito**; busca textual no [D12] não achou crédito presumido para aquisição de PF não contribuinte (só produtor rural e transportador autônomo, arts. 164 e 169). Efeito: como a CBS paga ao fornecedor regular volta como crédito, o custo líquido da Luminaris tende a ser o mesmo valor-base em qualquer modalidade; o que muda é a **base** (preço sem CBS) e a perda do crédito de PJ do Simples sem opção. Isso **não inverte** o ranking acima, mas reduz a vantagem da PJ do Simples sem opção frente à PF. Grau: **verificado** (texto) / **inferido** (efeito econômico, sem simulação numérica).
7. **Natureza do pagamento:** não é prestação de serviço no sentido do ISS se for transferência definitiva de direito autoral: LC 116 item 1.05 cobre "licenciamento ou cessão de direito de uso de programas" e 1.04 a "elaboração de programas" [D03]; cessão total e definitiva de titularidade é alienação de intangível, não consta como tal na lista. Leitura mais segura para o ISS do dev: tratar como 1.04/1.05 se a Prefeitura do dev assim entender; é decisão municipal, não pesquisada. Grau: **assumido**.

## 2. Fundamentação
| Ponto | Norma (art.) | Fonte | Trecho literal |
|---|---|---|---|
| Cessão de direito autoral fora do salário de contribuição | Lei 8.212 art. 28 §9º "v" | [D01] | "os valores recebidos em decorrência da cessão de direitos autorais" |
| Idem no regulamento | Dec. 3.048 art. 214 §9º XXI | [D11] | "os valores recebidos em decorrência da cessão de direitos autorais" |
| Idem na IN da RFB | IN RFB 2.110 art. 34 XX | [D21] | "os valores recebidos em decorrência da cessão de direitos autorais" |
| 20% patronal só sobre remuneração; exclusões do §9º não integram | Lei 8.212 art. 22 III e §2º | [D01] | "Não integram a remuneração as parcelas de que trata o § 9º do art. 28" |
| 11% só para cessão ou empreitada de mão de obra | Lei 8.212 art. 31; Dec. 3.048 art. 219 §2º | [D01] [D11] | lista fechada de serviços (I a XXV), sem programação |
| Software = regime de obra literária | Lei 9.609 art. 2º | [D10] | "regime de proteção ... é o conferido às obras literárias" |
| Cessão total só por escrito; só modalidades existentes; preço como elemento essencial | Lei 9.610 art. 49 II, V; art. 50 §2º | [D06] | "somente se admitirá transmissão total e definitiva ... mediante estipulação contratual escrita" |
| Direito autoral recebido pelo autor: rendimento do trabalho não assalariado | RIR art. 38 VII | [D16] | "direitos autorais ... quando explorados diretamente pelo autor ou pelo criador" |
| Royalty de autoral recebido por quem não é autor | RIR art. 44 IV | [D16] | "autorais, exceto quando percebidos pelo autor ou pelo criador do bem ou da obra" |
| IRRF de PJ a PF: tabela progressiva (trabalho não assalariado ou royalties) | RIR art. 685; art. 688; art. 677 | [D16] | "calculado de acordo com as tabelas progressivas" |
| Redução mensal do IRRF | Lei 9.250 art. 3º-A (Lei 15.270 art. 2º) | [D20] | "até R$ 5.000,00 ... de modo que o imposto devido seja zero" |
| Software no Simples: Anexo III ou V | LC 123 art. 18 §5º-D IV, V; §5º-J; §5º-M | [D13] | "elaboração de programas de computadores ... desde que desenvolvidos em estabelecimento do optante"; "licenciamento ou cessão de direito de uso de programas de computação" |
| Fator r < 28% = Anexo V | LC 123 art. 18 §5º-M | [D13] | "inferior a 28% ... Anexo V ... no § 5º-D" |
| Faixas Anexo III / V | LC 123 Anexos III e V (red. LC 155) | [D13] | 1ª faixa 6,00% / 15,50% |
| MEI: só ocupações do Anexo XI | Res. CGSN 140 art. 100 §1º-C I; art. 100-A VI | [D17] | "É vedado ao MEI: I - exercer ocupação não prevista no Anexo XI"; "não esteja sujeita à tributação na forma do Anexo V" |
| Anexo XI vigente sem CNAE 62.xx | Res. CGSN 140 Anexo XI (anexo 81177) | [D18] | ausência de 6201-5, 6202-3, 6203-1, 6204-0, 6209-1 |
| CSRF 4,65% (CSLL+Cofins+PIS) sobre serviços profissionais; Simples não sofre | Lei 10.833 art. 30, 31, 32 III | [D05] | "Não estão obrigadas ... optantes pelo SIMPLES" (art. 30 §2º), art. 32 III "pessoas jurídicas optantes pelo SIMPLES" |
| CSRF vira só CSLL 1% em 2027 | LC 214 art. 509 (art. 30 e 31 da Lei 10.833); efeitos art. 544 III | [D12] | "estão sujeitos à retenção na fonte da Contribuição Social sobre o Lucro Líquido - CSLL"; "percentual de 1%" |
| IRRF 1,5% PJ a PJ, serviços profissionais, inclui "programação" | RIR art. 714 caput e §1º XXX | [D16] | "alíquota de um e meio por cento"; "XXX - programação" |
| Presunção 32% (serviços; cessão de direitos) | RIR art. 592 III "a" e "c"; Lei 9.249 art. 15 §1º III, art. 20 I | [D16] [D22] | "administração, locação ou cessão de bens imóveis, móveis e direitos de qualquer natureza" |
| Cessão de bem imaterial é fornecimento oneroso (CBS) | LC 214 art. 3º II "b"; art. 4º §2º III | [D12] | "instituição, transferência, cessão, concessão, licenciamento ou disponibilização de bem imaterial, inclusive direito" |
| PF habitual é contribuinte; nanoempreendedor não | LC 214 art. 21 I "c"; art. 26 IV | [D12] | "de forma profissional, ainda que a profissão não seja regulamentada"; "nanoempreendedor ... inferior a 50% do limite" |
| Crédito de CBS só com documento fiscal; Simples sem opção limita crédito | LC 214 art. 47 caput, §1º II, §2º, §3º, §9º II | [D12] | "em montante equivalente ao devido por meio desse regime" |
| Limite MEI 2027 R$ 110 mil | LC 238 art. 2º | [D19] | "será de R$ 110.000,00" |
| ISS: itens 1.04 e 1.05 | LC 116 lista anexa | [D03] | "1.05 - Licenciamento ou cessão de direito de uso de programas de computação" |

## 3. Vigência conferida
- **Alertas do acervo e como foram resolvidos:**
  - LC 214 [D04] (só promulgação de vetos) -> lido o compilado do Planalto [D12], que traz as alterações da LC 227/2026.
  - LC 123 [D02] desatualizada quanto à LC 238 -> lido o compilado do Planalto [D13] (art. 18 §§5º-B a 5º-M, Anexos III e V em vigor). A LC 238 [D19] só altera MEI (limite de R$ 110 mil em 2027), não as atividades.
  - Lei 9.609 [D07] só tinha a retificação do fecho -> lido o Planalto [D10] (art. 2º).
  - Dec. 9.580 [D08] "original" -> lido o compilado do Planalto [D16] (art. 38, 44, 592, 677, 685, 688, 714).
  - Res. CGSN 140 [D09] "publicação original" -> lida a visão multivigente da RFB [D17] e o Anexo XI vigente [D18].
  - Dec. 3.048 e IN RFB 2.110: **ausentes do acervo** -> Planalto [D11] e RFB multivigente [D21].
  - Lei 9.249 [D22]: alerta de correção do art. 13 I (irrelevante aqui; art. 15 e 20 lidos).
- **Alterações posteriores:** Res. CGSN 190, 195, 196 e 198 têm vigência em 01/01/2027 [D17]; os trechos lidos (art. 25 §1º V, art. 26, art. 100 §1º-C, art. 100-A VI) aparecem com marca de modificação agendada (art. 25 e art. 26 pela Res. 190; art. 100-A III pela Res. 198). **Não li o texto dessas resoluções**; o Anexo XI foi lido na versão em vigor hoje. A tabela progressiva mensal do IRRF não foi relida (pista: dossiê dp-tabelas-irrf-das-sst, IN RFB 1.500/2014).
- **Regulamentação pendente:** alíquota de referência da CBS em 2027 e regulamento (Dec. 12.955) não lidos.

## 4. Ambiguidades (só o que precisa de decisão humana)
1. **A cessão de software pelo dev é "cessão de direitos autorais" (fora do INSS) ou prestação de serviço de contribuinte individual?** A norma que decide é Lei 8.212 art. 28 §9º "v" + art. 22 §2º [D01]: o que for cessão fica fora; o que for serviço entra.
   - (a) Cessão pura (código entregue + transferência de titularidade): sem INSS. Implica o custo zero de encargos da Luminaris.
   - (b) Contrato misto (o dev também mantém, atualiza, dá suporte ao módulo): a parte de serviço é remuneração de contribuinte individual (art. 22 III: 20% patronal; segurado paga 11% até o teto). Leitura **mais segura:** separar no contrato e nos pagamentos o preço da cessão (percentual) do preço de qualquer manutenção.
   - **Pergunta ao contador/advogado:** "O percentual mensal sobre o add-on, pago por cessão total e definitiva de software (Lei 9.610 art. 49 II), é 'valor recebido em decorrência da cessão de direitos autorais' (Lei 8.212 art. 28 §9º v), mesmo variável e recorrente? E o dever de corrigir bugs do módulo contamina a parte cedida?"
2. **Classificação do rendimento do dev PF para o IR.** (a) Trabalho não assalariado, direito autoral explorado pelo autor (RIR art. 38 VII), (b) royalty de PJ a PF (art. 44 IV, art. 688), (c) ganho de capital na alienação definitiva de direito (RIR art. 128; tributação definitiva do dev, sem retenção). (a) e (b) dão o mesmo resultado prático: IRRF pela tabela progressiva. (c) mudaria o encargo do dev (alíquota de ganho de capital) e a retenção. Leitura mais segura para a Luminaris: reter pela tabela progressiva (a/b). **Pergunta:** "Cessão total e definitiva de código pelo próprio autor, paga em percentual mensal variável: aplica-se RIR art. 38 VII (tabela progressiva) ou alienação de direito (art. 128, ganho de capital)?"
3. **Software cedido no Simples: qual atividade?** O LC 123 §5º-D IV exige que o programa seja "desenvolvido em estabelecimento do optante" e o V fala em "cessão de direito de uso", não em cessão da titularidade. Se a venda da titularidade não couber em nenhum dos dois, não há inciso claro (hipótese de §5º-F ou de receita não prevista). Leitura mais segura: Anexo V (maior alíquota) até o contador do dev confirmar o Anexo III por fator r. **Pergunta:** "Receita de cessão total e definitiva de direitos de software por optante do Simples: enquadra-se no §5º-D IV ou V (Anexo III/V por fator r), ou é outra receita?"
4. **IRRF de 1,5% da Luminaris (PJ) sobre o pagamento à PJ do dev (RIR art. 714, "programação"):** o rol é de "prestação de serviços de natureza profissional"; cessão de direito autoral pode ficar fora. Para o optante do Simples, **não achei dispensa expressa para o art. 714** no [D16] (o §6º do art. 720 cobre só a retenção do art. 720), nem no LC 123 art. 13 [D13]. Leitura segura: exigir da PJ do Simples a declaração de optante e consultar se o contador da Luminaris dispensa a retenção. **Pergunta:** "Pagamento mensal a PJ optante do Simples pela cessão de direitos de software: há IRRF de 1,5% (RIR art. 714, programação) e CSRF? E sem Simples (Presumido do dev)?"
5. **Crédito de CBS:** a regra do art. 47 §9º II ("montante equivalente ao devido por meio desse regime") foi lida, mas o regulamento da CBS e o leiaute de nota para bem imaterial não. Leitura segura: tratar crédito da PJ do Simples sem opção como parcial.

## 5. Lacunas
- **Não achei** em norma primária: (i) a alíquota de referência da CBS e do IBS em 2027; (ii) regra do ISS municipal (cidade do dev e da Luminaris) para cessão de direitos autorais de software; (iii) dispensa expressa do IRRF 1,5% (art. 714) para optante do Simples; (iv) obrigações acessórias de quem paga PF/PJ (EFD-Reinf R-4010/R-4020, DIRF, NFS-e/NF-e de bem imaterial em 2027): indicado só como pista no dossiê verif-2026-10-22-efd-reinf-brief; (v) o texto das Res. CGSN 190, 195, 196 e 198; (vi) a tabela progressiva mensal vigente em 2027 (Lei 11.482 art. 1º / IN RFB 1.500); (vii) PIS 0,65% (Lei 9.715) e adicional de 10% do IRPJ (Lei 9.249 art. 3º §1º) não lidos; (viii) o tratamento contábil/fiscal na Luminaris em Lucro Real (capitalização e amortização do intangível adquirido: RIR art. 331 aparece em [D16], mas não foi analisado); (ix) Lei 9.610 art. 49 V (cessão só vale para modalidades de uso existentes na data do contrato) é risco contratual, não tributário.
- D14 e D15 do dossiê foram baixados por tentativa e não têm relação com a pergunta (ignorar).
## 6. Rodada 2 (12/12/2026) - ambiguidades do contador e lacunas da rodada 1

Fato novo do cenario: o dev que nao atualiza o modulo perde o direito se ficar muito tempo sem usuarios (espera-se versoes novas).

**1. Natureza da remuneracao (percentual mensal, variavel) por cessao TOTAL.** Conclusao: continua "cessao de direitos autorais" fora do salario de contribuicao, desde que haja cessao escrita de direitos patrimoniais e o dev nao seja contratado para desenvolver. Lei 8.212 art. 28 par. 9 v [D01]; Dec. 3.048 art. 214 par. 9 XXI [D11]; Lei 9.610 arts. 49 II, 50 e 50 par. 2 (objeto, tempo, lugar e preco como elementos essenciais) [D06]; Lei 9.609 art. 2 [D10]. Nada na lei condiciona o preco da cessao a valor fixo (verificado: ausencia de texto). Tres riscos (inferido): (a) Lei 9.609 art. 4 [D10]: se o dev for "contratado de servico" cuja atividade e desenvolver o programa, os direitos ja pertencem ao contratante e o pagamento tende a ser remuneracao de servico (contribuinte individual: 20% patronal + retencao do segurado); (b) Lei 9.610 art. 49 V e art. 51 [D06]: cessao so alcanca modalidades existentes e obra futura tem teto de 5 anos, entao CADA versao nova deve ser objeto de cessao escrita propria (aditivo) para manter a natureza; (c) a clausula "perde o direito se nao atualizar" e obrigacao de fazer: se o dever de atualizar for remunerado e exigivel, a parcela se aproxima de servico; redigir como condicao de manutencao da participacao, nao como obrigacao de prestar servico. Solucao de Consulta: so achei SC Cosit 113/2017 (direitos CONEXOS, mesma alinea) [D37]; nao achei SC sobre software + previdenciaria nem sobre royalties recorrentes a PF. Grau: verificado (texto legal), inferido (riscos a-c), nao achei (SC especifica).

**2. IRRF e CSRF.** (i) RIR art. 714 (1,5%) e para "servicos profissionais" [D16; rodada 1]; cessao de direito autoral nao e servico, e o RIR nao traz retencao para direitos autorais/royalties pagos a PJ residente; FAQ oficial EFD-Reinf 2.13.9: "Nao ha previsao de retencao de tributos na fonte para pagamentos de aluguel e royalties feitos a PJ residente no Brasil" (so PJ exterior e PF) [fila-2026-10-27-bloco2-reinf/D05]. Grau: verificado (ausencia de regra + FAQ), reservado se o ato for requalificado como servico ("programacao", art. 714 par. 1 XXX, rodada 1). (ii) Dispensa para optante do Simples: IN RFB 765/2007 art. 1 (vigente, multivigente RFB) [D27]; IN SRF 459/2004 art. 3 II (redacao da IN 765, vigente) e art. 11 + Anexo I (declaracao assinada pela optante, 2 vias) [D36]. IN RFB 1.234/2012 nao serve (orgaos publicos; revogou so o art. 2 da IN SRF 480) [D27]. Grau: verificado. (iii) CSRF 4,65% (Lei 10.833 art. 30) so para servicos do art. 1 da IN 459; a partir de 01/01/2027 so resta CSLL 1% (LC 214 art. 509) [D05, D12; rodada 1].

**3. Anexo do Simples na cessao DEFINITIVA.** Nao achei dispositivo nem SC sobre cessao definitiva/venda de software sob encomenda por autor optante. O que existe: SC Cosit 271/2024 (licenciamento ou cessao de direito de USO, inclusive padronizado: LC 123 art. 18 par. 5-D V; Anexo III ou V pelo fator r) [D37]; SC Cosit 222/2019 (titular dos direitos patrimoniais, licenciamento e assinatura: Anexo III ou V) [D28]; SC 434/2017 e 231/2017 (REVENDA de software de prateleira: Anexo I) [D37]. Leitura mais provavel (inferido): receita de cessao de direitos patrimoniais pelo proprio autor = bem imaterial/direito, Anexo III ou V (fator r; Res. CGSN 140 art. 25 par. 1 V [D09]); a partir de 2027 operacoes com servicos e bens imateriais, inclusive direitos, sem ISS e ICMS vao ao Anexo III deduzida a parcela do ISS: LC 123 art. 18 par. 4 VIII (LC 227/2026) [pesquisas-legais/lc227-simples-cbs-ibs-prazo D02] e Res. CGSN 140 art. 25 par. 1 X (Res. CGSN 190) [D32]. Grau: inferido.

**4. Lucro Real.** Lei 4.506/1964 art. 71 [D24] e RIR arts. 362-363 [D16]: royalties so deduzem se necessarios a manter posse/uso/fruicao; nao deduzem os pagos a socios, pessoas fisicas ou juridicas, ou dirigentes e parentes (art. 363 I); "importancias pagas a terceiros para adquirir os direitos de uso de bem ou direito" sao aplicacao de capital amortizavel (art. 363 II; Lei 4.506 art. 71 par. unico c). Cessao total e definitiva = aquisicao: RIR arts. 330-333 e 331 I ("direitos autorais") [D16] amortizam capital em direito de duracao limitada (software: 50 anos, Lei 9.609 art. 2 par. 2 [D10]), pela taxa dos anos restantes; Lei 9.249 art. 13 III so admite amortizacao de bens relacionados a producao/comercializacao [D22]. O teto de 5% da receita liquida (RIR art. 365) e para patentes, marcas e assistencia tecnica, nao para direito autoral (inferido). Portaria MF 436/1958: nao achei texto oficial; pela leitura do art. 365 do RIR nao parece alcancar direito autoral de software. Tratamento mais seguro: contabilizar como intangivel e amortizar (parcelas variaveis ao incorrer), nao despesa imediata; despesa imediata so se o contrato for licenca/uso sem transferencia de titularidade. Em Lucro Presumido a escolha e irrelevante para IRPJ/CSLL (base e presuncao, Lei 9.249 arts. 15 e 20 [D22]). Grau: verificado (texto), inferido (enquadramento contabil/fiscal do pagamento variavel).

**5. Obrigacoes acessorias.** Dirf substituida pelos eventos R-4000 da EFD-Reinf para fatos a partir de 01/01/2025 (IN RFB 2.043 arts. 3 VIII, 4 e 6; dossie verif-2026-10-22-efd-reinf-brief, Sijut idAto 119859; nao reaberta aqui). Pagamento a PF de royalties/direitos autorais: informar R-4010; natureza de rendimento 13010 "Rendimentos de Direito Autoral" (13011 quando nao percebido pelo autor) [fila-2026-10-27-bloco2-reinf/D07, leiaute 2.1.2; FAQ D05]; pagamento a PJ residente: nao se informa (FAQ 2.13.9). Se a remuneracao virar servico de autonomo, entra no eSocial (S-1200/S-1210) e nao no R-4010 (manual, triagem-contador-2026-10-30). Documento do PF: nao achei norma que imponha RPA ou NFS-e; pratica = recibo de cessao com CPF e valores; RPA e figura de servico de autonomo. Em 2027, PF nao contribuinte (nanoempreendedor, LC 214 art. 26 IV [D12]) nao emite documento fiscal de IBS/CBS e nao gera credito (art. 47, rodada 1). Grau: verificado (Reinf), nao achei (RPA/NFS-e PF).

**6. CBS 2027.** Resolucao do Senado Federal nº 61/2026 (PRS 76/2026), promulgada 10/12/2026, DOU 11/12/2026 p. 4 (pagina oficial da proposicao, Senado) fixa a aliquota de referencia da CBS em 10,5% e o redutor de compras publicas (39,7%, noticia oficial) [D31]; LC 214 art. 349 manda o Senado fixar por resolucao [D12]; art. 347 reduz 0,1 ponto percentual em 2027-2028 (aliquota efetiva 10,4%) [D12]; IBS 2027: 0,05% estadual + 0,05% municipal (art. 344) [D12]. Texto da Resolucao nao lido (so pagina de tramitacao e noticia do Senado). Grau: verificado (existencia, data, valor pela fonte do Senado), inferido (10,4% = 10,5 - 0,1).

**7. IRPF mensal 2026/2027.** Lei 11.482 art. 1 XII, redacao da Lei 15.191/2025 [D25, D26]: ate R$ 2.428,80 isento; ate 2.826,65 7,5% (ded. 182,16); ate 3.751,05 15% (394,16); ate 4.664,68 22,5% (675,49); acima 27,5% (908,73). Mais o redutor da Lei 9.250 art. 3-A (Lei 15.270, art. 3-A) [D20]: imposto zero ate R$ 5.000 e reducao linear ate R$ 7.350 (sem reducao acima), desde jan/2026. Nao achei lei/MP posterior alterando a tabela para 2027 (acervo com copia de 13/10/2026). Grau: verificado ate a copia; 2027 nao confirmado.

**8. Res. CGSN 190, 195, 196, 198 (vigencia 01/01/2027).** Nenhuma mexe em classificacao de software em si (busca por "software/programa de computador/informatica" negativa em [D32-D35]); 195 e 198 nao tratam de credito. Res. 190 inclui art. 25 par. 1 X (bens imateriais/direitos/servicos com IBS e CBS sem ISS/ICMS: Anexo III menos ISS) [D32]. Res. 196 inclui no art. 58 par. 4 credito de IBS/CBS ao adquirente do regime regular sobre aquisicoes de bens imateriais, inclusive direitos, de ME/EPP optante, "em montante equivalente ao cobrado" no Simples, par. 7 limitado ao efetivamente devido e condicionado a LC 214 art. 47 caput e par. 3 e art. 48, e par. 8 operacoes de MEI nao geram credito [D34]; base LC 123 art. 23 par. 1-A (LC 227) [lc227 D02]. Grau: verificado.

**9. ISS:** fora desta rodada (municipio da Luminaris indefinido); registrado como lacuna.

### Tabela revisada - modalidade mais barata para a Luminaris (inferido sobre base verificada)
| Regime da Luminaris | 1a | 2a | 3a | Observacao |
|---|---|---|---|---|
| Lucro Presumido | A PF autor | C PJ Simples (Anexo III) | D PJ Presumido | Pagamento nao reduz IRPJ/CSLL; PF sem INSS/RAT/11%; PJ Simples dispensa IRRF/CSRF (D27, D36) |
| Lucro Real | A PF autor, amortizando | C PJ Simples | D PJ regime regular (credito CBS pleno de 10,4% neutraliza o preco) | PF/MEI nao geram credito; Simples gera so o valor no DAS; amortizacao em vez de despesa imediata; socios/dirigentes nao deduzem (RIR 363 I); B MEI inviavel |

### Perguntas que a lei nao responde (para o contador)
1. "Contrato de cessao total e definitiva de software, com preco em percentual mensal variavel sobre a receita do modulo e clausula de perda do direito a participacao se nao houver versao nova por X meses, mantem a natureza de cessao de direitos autorais (Lei 8.212 art. 28 par. 9 v) ou configura servico do contribuinte individual? Cada versao precisa de aditivo (Lei 9.610 arts. 49 V e 51)?"
2. "No Lucro Real, o preco variavel pago em decorrencia da cessao total e capitalizado e amortizado (RIR 330-333, 363 II) ou deduzido no mes? A parcela variavel entra no custo de aquisicao so quando incorrida?"
3. "O PF autor deve emitir algum documento alem do recibo? Informar R-4010 natureza 13010 mesmo com IRRF zerado pelo redutor da Lei 9.250 art. 3-A?"
4. "A receita do dev PJ Simples por cessao definitiva e Anexo III/V (SC 271/2024 por analogia) ou Anexo I?"

### Lacunas da rodada 2
- Nao achei SC/norma sobre cessao total de software + salario de contribuicao + remuneracao recorrente a PF (so SC 113/2017, direitos conexos).
- Nao achei norma sobre RPA/NFS-e de PF autor; nao achei texto oficial da Portaria MF 436/1958.
- Nao li o texto integral da Resolucao SF 61/2026 (so pagina oficial de tramitacao e noticia do Senado).
- IRPF 2027: sem lei posterior encontrada no acervo (copia 13/10/2026).
- ISS (item 9): municipio indefinido.
- Defeitos do acervo: Dec. 3.048, IN RFB 2.110, IN SRF 459/765/480, Dec.-lei e INs RFB anteriores a 2018 ausentes; LC 214 do acervo so tem promulgacao de vetos; Lei 9.609 do acervo so tem a retificacao; Lei 15.191 do acervo e 'original'.

<!-- /ANALISE -->

## Fontes consultadas
- **[D01]** Lei nº 8.212 de 24/07/1991 — Acervo ctresb/leis (espelho de fonte oficial)  
  Acervo: <https://github.com/ctresb/leis/blob/9b29f44078e25755cfaf358456dd815043075924/federal/leis-ordinarias/1991/lei-8212-1991-07-24.md>  
  Fonte oficial declarada: <https://normas.leg.br/?urn=urn:lex:br:federal:lei:1991-07-24;8212> · versao_texto: compilada (texto vigente) · cópia de 2026-10-13  
  Lido em 2026-12-12T10:13:32-03:00 · arquivo local `docs/D01_lei-8212-1991-07-24.md` · SHA-256 `6ace89674b04578f1f2ff4e16d4ab89e4a251e1da7b44b288870cc63ec2bb0b7`
- **[D02]** Lei Complementar nº 123 de 14/12/2006 — Acervo ctresb/leis (espelho de fonte oficial)  
  Acervo: <https://github.com/ctresb/leis/blob/394a7e97c8604703a3ea6638df61ab1873cecc6e/federal/leis-complementares/2006/lcp-123-2006-12-14.md>  
  Fonte oficial declarada: <https://normas.leg.br/?urn=urn:lex:br:federal:lei.complementar:2006-12-14;123> · versao_texto: compilada (texto vigente) · cópia de 2026-10-13  
  Lido em 2026-12-12T10:13:33-03:00 · arquivo local `docs/D02_lcp-123-2006-12-14.md` · SHA-256 `62ae5f126e5d6a0bf1e149614362aeca97730684067c128251c92cc1f732bdd9`  
  ⚠ CORREÇÃO CONHECIDA: DESATUALIZADO quanto à LC 238/2026 (21/10/2026): o cabeçalho diz 'compilada (texto vigente)', mas o texto não traz as mudanças. MEI, receita bruta anual (art. 18-A, § 1º): o arquivo diz R$ 81 mil, que vale só até 31/12/2026; em 2027 o limite é R$ 110 mil (LC 238, art. 2º; início de atividade: R$ 9.166,67 por mês) e a partir de 01/01/2028, R$ 140 mil (§ 2º: R$ 11.666,67 por mês). Também alterados, com efeito desde 01/01/2027: art. 18-A, § 3º, V; art. 18-C (caput, § 2º e § 3º, I); art. 48, I e IV; art. 49, III. Texto oficial da LC 238 no complemento local: federal/leis-complementares/2026/lcp-238-2026-10-21.md (https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp238.htm). Outras alterações posteriores à cópia não foram conferidas.
- **[D03]** Lei Complementar nº 116 de 31/07/2003 — Acervo ctresb/leis (espelho de fonte oficial)  
  Acervo: <https://github.com/ctresb/leis/blob/ae234474cd3e1e3f6e871eaa102aeb862ec17541/federal/leis-complementares/2003/lcp-116-2003-07-31.md>  
  Fonte oficial declarada: <https://normas.leg.br/?urn=urn:lex:br:federal:lei.complementar:2003-07-31;116> · versao_texto: compilada (texto vigente) · cópia de 2026-10-13  
  Lido em 2026-12-12T10:13:35-03:00 · arquivo local `docs/D03_lcp-116-2003-07-31.md` · SHA-256 `ee5663cd6f75d06dc795b4b9b49b52e4a9d7ad9c2575d817375088a5ed3098b9`
- **[D04]** Lei Complementar nº 214 de 16/01/2025 — Acervo ctresb/leis (espelho de fonte oficial)  
  Acervo: <https://github.com/ctresb/leis/blob/571468687b4dc8d8f1a3b1dbd5f958ff85fad0cf/federal/leis-complementares/2025/lcp-214-2025-01-16.md>  
  Fonte oficial declarada: <https://normas.leg.br/?urn=urn:lex:br:federal:lei.complementar:2025-01-16;214> · versao_texto: republicação/retificação · cópia de 2026-10-13  
  Lido em 2026-12-12T10:13:36-03:00 · arquivo local `docs/D04_lcp-214-2025-01-16.md` · SHA-256 `f1f80d77a11f96d8eaf7777d647e577d04abd0fc28420ec22664be7a76ed8851`  
  ⚠ versao_texto = 'republicação/retificação' (não é texto compilado: alterações posteriores não aparecem)
- **[D05]** Lei nº 10.833 de 29/12/2003 — Acervo ctresb/leis (espelho de fonte oficial)  
  Acervo: <https://github.com/ctresb/leis/blob/17688c9637f6a90b7faace6d797aedfa3f6b2ff0/federal/leis-ordinarias/2003/lei-10833-2003-12-29.md>  
  Fonte oficial declarada: <https://normas.leg.br/?urn=urn:lex:br:federal:lei:2003-12-29;10833> · versao_texto: compilada (texto vigente) · cópia de 2026-10-13  
  Lido em 2026-12-12T10:13:38-03:00 · arquivo local `docs/D05_lei-10833-2003-12-29.md` · SHA-256 `fa0d994627d9e1476d625a9f0b588e596181735b922bdcdf9c1c0336fd06b9fc`
- **[D06]** Lei nº 9.610 de 19/02/1998 — Acervo ctresb/leis (espelho de fonte oficial)  
  Acervo: <https://github.com/ctresb/leis/blob/7521d5a91a6dee0f901111464d1d5a43f4ff6760/federal/leis-ordinarias/1998/lei-9610-1998-02-19.md>  
  Fonte oficial declarada: <https://normas.leg.br/?urn=urn:lex:br:federal:lei:1998-02-19;9610> · versao_texto: compilada (texto vigente) · cópia de 2026-10-13  
  Lido em 2026-12-12T10:13:40-03:00 · arquivo local `docs/D06_lei-9610-1998-02-19.md` · SHA-256 `4c4059fd013ef1df5b28315d6d2494817474224556cc3b599fa31830f3516957`
- **[D07]** Lei nº 9.609 de 19/02/1998 — Acervo ctresb/leis (espelho de fonte oficial)  
  Acervo: <https://github.com/ctresb/leis/blob/1936b8afecf9a3a5dda07fcc0ce135ba04e99db8/federal/leis-ordinarias/1998/lei-9609-1998-02-19.md>  
  Fonte oficial declarada: <https://normas.leg.br/?urn=urn:lex:br:federal:lei:1998-02-19;9609> · versao_texto: republicação/retificação · cópia de 2026-10-13  
  Lido em 2026-12-12T10:13:41-03:00 · arquivo local `docs/D07_lei-9609-1998-02-19.md` · SHA-256 `44cec95a5bab2aa35ac65ca69762f97482d53cb770e600d7bbcc854724f31d84`  
  ⚠ versao_texto = 'republicação/retificação' (não é texto compilado: alterações posteriores não aparecem)  
  ⚠ corpo curto ou com aviso (texto integral pode faltar)
- **[D08]** Decreto nº 9.580 de 22/11/2018 — Acervo ctresb/leis (espelho de fonte oficial)  
  Acervo: <https://github.com/ctresb/leis/blob/39239e708b021186cea3d407a5fc7984f2c725f5/federal/decretos/2018/dec-9580-2018-11-22.md>  
  Fonte oficial declarada: <https://normas.leg.br/?urn=urn:lex:br:federal:decreto:2018-11-22;9580> · versao_texto: original · cópia de 2026-10-15  
  Lido em 2026-12-12T10:13:43-03:00 · arquivo local `docs/D08_dec-9580-2018-11-22.md` · SHA-256 `2c328212c1a8408eaa64072debe9860ecb435a731150296702b0583f00acfe6e`  
  ⚠ versao_texto = 'original' (não é texto compilado: alterações posteriores não aparecem)
- **[D09]** RESOLUÇÃO Nº 140, DE 22 DE MAIO DE 2018 — Acervo ctresb/leis (espelho de fonte oficial)  
  Acervo: <https://github.com/ctresb/leis/blob/9bfe2e4452d166633d895f30d7dcc2cf2535e207/reguladores/rfb/resolucoes/2018/resolucao-n-140-de-22-de-maio-de-2018-15742358.md>  
  Fonte oficial declarada: <https://www.in.gov.br/web/dou/-/resolucao-n-140-de-22-de-maio-de-2018-15742358> · versao_texto: publicação original · cópia de 2026-10-27  
  Lido em 2026-12-12T10:13:44-03:00 · arquivo local `docs/D09_resolucao-n-140-de-22-de-maio-de-2018-15742358.md` · SHA-256 `983d9cf4e195967986193a31dfd9e8ee13235daeb870a0bce84513daea036912`  
  ⚠ versao_texto = 'publicação original' (não é texto compilado: alterações posteriores não aparecem)
- **[D10]** L9609 — Presidência - legislação federal  
  Link oficial: <https://www.planalto.gov.br/ccivil_03/leis/l9609.htm>  
  Baixado em 2026-12-12T10:14:19-03:00 · arquivo local `docs/D10_l9609-htm.html` · SHA-256 `3da6803b62b4c40e530f7747b0628523bbc398255570fa3b62787b65bb66f8e3`
- **[D11]** D3048 — Presidência - legislação federal  
  Link oficial: <https://www.planalto.gov.br/ccivil_03/decreto/d3048.htm>  
  Baixado em 2026-12-12T10:14:22-03:00 · arquivo local `docs/D11_d3048-htm.html` · SHA-256 `15a4330fc18aec119139dc2ed66f6f834be90d1e06fcab9d558959ebd2a4f876`
- **[D12]** Lcp 214 — Presidência - legislação federal  
  Link oficial: <https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm>  
  Baixado em 2026-12-12T10:14:26-03:00 · arquivo local `docs/D12_lcp214-htm.html` · SHA-256 `07a618f0f3d98f9bd1fc36b9f3f064c5633f667ecc470e7b9ad23a7859b08fad`
- **[D13]** Lcp 123 — Presidência - legislação federal  
  Link oficial: <https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp123.htm>  
  Baixado em 2026-12-12T10:14:29-03:00 · arquivo local `docs/D13_lcp123-htm.html` · SHA-256 `d2e1686a728a036b68c3afcd3aba679cea0ff19458e3c0c650c9653674d756cc`
- **[D14]** Ato Declaratório Executivo DRF/RBO nº 14, de 12 de dezembro de 2022 — Receita Federal - Sistema Normas (API)  
  Link oficial: <https://normasinternet2.receita.fazenda.gov.br/#/consulta/externa/127667/visao/multivigente>  
  Baixado em 2026-12-12T10:14:32-03:00 · arquivo local `docs/D14_rfb-127667-multivigente.json` · SHA-256 `2c0618335edca1ad20f7bdfeb554377031a23a07b214615e1ad131a299026aa7`
- **[D15]** Simples Nacional — Órgãos federais (Receita, ANPD, INSS, etc.)  
  Link oficial: <https://www8.receita.fazenda.gov.br/simplesnacional/documentos/pagina.aspx?id=3>  
  Baixado em 2026-12-12T10:14:56-03:00 · arquivo local `docs/D15_pagina-aspx.html` · SHA-256 `44cf01fc62136e812652347afbee8a2514cbfd13fa4a2bec1feb10e23842863c`
- **[D16]** D9580 — Presidência - legislação federal  
  Link oficial: <https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/decreto/d9580.htm>  
  Baixado em 2026-12-12T10:14:57-03:00 · arquivo local `docs/D16_d9580-htm.html` · SHA-256 `fe34e221ce5d2515b3768a11119c150aa0289f8e25818fdc4b15b5b8c653e20c`
- **[D17]** Resolução CGSN nº 140, de 22 de maio de 2018 — Receita Federal - Sistema Normas (API)  
  Link oficial: <https://normasinternet2.receita.fazenda.gov.br/#/consulta/externa/92278/visao/multivigente>  
  Baixado em 2026-12-12T10:15:22-03:00 · arquivo local `docs/D17_rfb-92278-multivigente.json` · SHA-256 `0a57049e28e2d094a9978c6bc903d209d91f4d3fbf5f186a78dd4144731d59d2`  
  ⚠ alteração com vigência futura: Alterado(a) pelo(a) Resolução CGSN nº 190, de 4 de agosto de 2026, a partir de 01/01/2027 (rfb:152832)  
  ⚠ alteração com vigência futura: Alterado(a) pelo(a) Resolução CGSN nº 195, de 21 de outubro de 2026, a partir de 01/01/2027 (rfb:154194)  
  ⚠ alteração com vigência futura: Alterado(a) pelo(a) Resolução CGSN nº 196, de 16 de novembro de 2026, a partir de 01/01/2027 (rfb:154694)  
  ⚠ alteração com vigência futura: Alterado(a) pelo(a) Resolução CGSN nº 198, de 16 de novembro de 2026, a partir de 01/01/2027 (rfb:154765)  
  ⚠ 24 anexos binários não baixados (o texto integral pode estar neles): as URLs estão no fim do texto e no campo 'anexos'; baixe com 'legal.py baixar' os que a pesquisa citar  
  ⚠ TEXTO MUDOU desde 2026-11-25. Dossiês que citaram a versão anterior: dp-tabelas-irrf-das-sst D24. Conferir se a conclusão deles ainda vale
- **[D18]** D18_81177 — Órgãos federais (Receita, ANPD, INSS, etc.)  
  Link oficial: <https://normasinternet2.receita.fazenda.gov.br/api/consulta-externa/ato/92278/anexo/81177>  
  Baixado em 2026-12-12T10:15:31-03:00 · arquivo local `docs/D18_81177.pdf` · SHA-256 `cb3845804f3c14cb9cb1320aee19bf14498cf15988cd9263fd4618d8faaab8b6`
- **[D19]** Lei Complementar nº 238 de 21/10/2026 — Complemento local do acervo (fonte oficial direta)  
  Acervo: <complemento local: C:\Users\smurf\.claude\tools\pesquisa-legal\acervo-complemento\federal\leis-complementares\2026\lcp-238-2026-10-21.md>  
  Fonte oficial declarada: <https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp238.htm> · versao_texto: original · cópia de 2026-12-10  
  Lido em 2026-12-12T10:17:45-03:00 · arquivo local `docs/D19_lcp-238-2026-10-21.md` · SHA-256 `96192794cd5b7f8f92b988f3cb7c5c309feab86c64524761bad14b81fec04079`
- **[D20]** Lei nº 15.270 de 26/11/2025 — Acervo ctresb/leis (espelho de fonte oficial)  
  Acervo: <https://github.com/ctresb/leis/blob/4f02311c78e8f4f559c63b67861c2bd33d691ea2/federal/leis-ordinarias/2025/lei-15270-2025-11-26.md>  
  Fonte oficial declarada: <https://normas.leg.br/?urn=urn:lex:br:federal:lei:2025-11-26;15270> · versao_texto: original · cópia de 2026-10-13  
  Lido em 2026-12-12T10:17:47-03:00 · arquivo local `docs/D20_lei-15270-2025-11-26.md` · SHA-256 `32c63ec7cff289c036bab1475951631181b42d4f5ced56ceb3304526d50779b9`  
  ⚠ versao_texto = 'original' (não é texto compilado: alterações posteriores não aparecem)
- **[D21]** Instrução Normativa RFB nº 2110, de 17 de outubro de 2022 — Receita Federal - Sistema Normas (API)  
  Link oficial: <https://normasinternet2.receita.fazenda.gov.br/#/consulta/externa/126687/visao/multivigente>  
  Baixado em 2026-12-12T10:18:39-03:00 · arquivo local `docs/D21_rfb-126687-multivigente.json` · SHA-256 `9efd3fb4cd6254218c24822177382aee676e6024b680b3dc44d7648629752b07`  
  ⚠ 12 anexos binários não baixados (o texto integral pode estar neles): as URLs estão no fim do texto e no campo 'anexos'; baixe com 'legal.py baixar' os que a pesquisa citar
- **[D22]** Lei nº 9.249 de 26/12/1995 — Acervo ctresb/leis (espelho de fonte oficial)  
  Acervo: <https://github.com/ctresb/leis/blob/d955e7e66c4a7176278ee8ac74513668de7fc989/federal/leis-ordinarias/1995/lei-9249-1995-12-26.md>  
  Fonte oficial declarada: <https://normas.leg.br/?urn=urn:lex:br:federal:lei:1995-12-26;9249> · versao_texto: compilada (texto vigente) · cópia de 2026-10-13  
  Lido em 2026-12-12T10:21:55-03:00 · arquivo local `docs/D22_lei-9249-1995-12-26.md` · SHA-256 `18cb96b64a850a3f9b738da870044230b76a336068e3fae79cb83f10b14d4699`  
  ⚠ CORREÇÃO CONHECIDA: TEXTO ERRADO no art. 13, I: o arquivo marca o inciso como revogado pela Lei 9.430/1996, mas no Planalto (conferido em 10/12/2026, https://www.planalto.gov.br/ccivil_03/leis/l9249.htm) ele está em vigor, sem tachado, com 'Vide Lei 9.430': veda a dedução de qualquer provisão, salvo férias, 13º e provisões técnicas de seguros e previdência. Para o art. 13, usar o texto oficial.
- **[D23]** Lei nº 9.718 de 27/11/1998 — Acervo ctresb/leis (espelho de fonte oficial)  
  Acervo: <https://github.com/ctresb/leis/blob/2ee55c0d178cb912e1a74026bc8bf4a365018bf0/federal/leis-ordinarias/1998/lei-9718-1998-11-27.md>  
  Fonte oficial declarada: <https://normas.leg.br/?urn=urn:lex:br:federal:lei:1998-11-27;9718> · versao_texto: compilada (texto vigente) · cópia de 2026-10-13  
  Lido em 2026-12-12T10:21:57-03:00 · arquivo local `docs/D23_lei-9718-1998-11-27.md` · SHA-256 `b15173fa6f57c3ef3a6c7709268c5757ad900c2f567a08f2e646ec014feadf12`
- **[D24]** Lei nº 4.506 de 30/11/1964 — Acervo ctresb/leis (espelho de fonte oficial)  
  Acervo: <https://github.com/ctresb/leis/blob/ca9e6eaf59d687e85333a10535a1abd703833f1a/federal/leis-ordinarias/1964/lei-4506-1964-11-30.md>  
  Fonte oficial declarada: <https://normas.leg.br/?urn=urn:lex:br:federal:lei:1964-11-30;4506> · versao_texto: compilada (texto vigente) · cópia de 2026-10-13  
  Lido em 2026-12-12T10:29:23-03:00 · arquivo local `docs/D24_lei-4506-1964-11-30.md` · SHA-256 `44280ec326302c3aa1aae6a211a1e4134899d526d99e46d75e2f6564df147060`
- **[D25]** Lei nº 11.482 de 31/05/2007 — Acervo ctresb/leis (espelho de fonte oficial)  
  Acervo: <https://github.com/ctresb/leis/blob/6b9dfaf3a61af84706aba58fd654ab2d757b6917/federal/leis-ordinarias/2007/lei-11482-2007-05-31.md>  
  Fonte oficial declarada: <https://normas.leg.br/?urn=urn:lex:br:federal:lei:2007-05-31;11482> · versao_texto: compilada (texto vigente) · cópia de 2026-10-13  
  Lido em 2026-12-12T10:29:24-03:00 · arquivo local `docs/D25_lei-11482-2007-05-31.md` · SHA-256 `0c2aeb0a857f68c5c325b2eef940461ffd5cd422422692c1057de35af96256bf`
- **[D26]** Lei nº 15.191 de 11/08/2025 — Acervo ctresb/leis (espelho de fonte oficial)  
  Acervo: <https://github.com/ctresb/leis/blob/5cbe5c47cb777392e506252795de253082dd195c/federal/leis-ordinarias/2025/lei-15191-2025-08-11.md>  
  Fonte oficial declarada: <https://normas.leg.br/?urn=urn:lex:br:federal:lei:2025-08-11;15191> · versao_texto: original · cópia de 2026-10-13  
  Lido em 2026-12-12T10:29:26-03:00 · arquivo local `docs/D26_lei-15191-2025-08-11.md` · SHA-256 `6d9966316a344644f34832929c1e85486abdca6edcfb04f334cffb0f26df9940`  
  ⚠ versao_texto = 'original' (não é texto compilado: alterações posteriores não aparecem)
- **[D27]** Instrução Normativa RFB nº 765, de 2 de agosto de 2007 — Receita Federal - Sistema Normas (API)  
  Link oficial: <https://normasinternet2.receita.fazenda.gov.br/#/consulta/externa/15713/visao/multivigente>  
  Baixado em 2026-12-12T10:30:27-03:00 · arquivo local `docs/D27_rfb-15713-multivigente.json` · SHA-256 `2a6bbc8609ce1348c8ab1d6c9e7c8ae0b36691965e1a95b09fb1e6a0515ab25f`
- **[D28]** Solução de Consulta Cosit nº 222, de 26 de julho de 2019 — Receita Federal - Sistema Normas (API)  
  Link oficial: <https://normasinternet2.receita.fazenda.gov.br/#/consulta/externa/102038/visao/multivigente>  
  Baixado em 2026-12-12T10:30:45-03:00 · arquivo local `docs/D28_rfb-102038-multivigente.json` · SHA-256 `370e9235ace193fb7b1d8105f78ece0dd443f7943a8520255cc3af49ed6b28f4`  
  ⚠ 1 anexo binário não baixado (o texto integral pode estar neles): as URLs estão no fim do texto e no campo 'anexos'; baixe com 'legal.py baixar' os que a pesquisa citar
- **[D29]** Ata da 58 ª Reunião, Extraordinária, da Comissão de Assuntos Econômicos, de 15/10/2024 — Senado Federal  
  Link oficial: <https://legis.senado.leg.br/sdleg-getter/documento/download/5df501d0-f4cc-4d65-811e-5931f2b8ff3d>  
  Baixado em 2026-12-12T10:31:27-03:00 · arquivo local `docs/D29_5df501d0-f4cc-4d65-811e-5931f2b8ff3d.pdf` · SHA-256 `01409ee365689d36fcf8b394e447debe28fb7900ff1ab230e8aaa415fbe492f4`
- **[D30]** D30_documento — Senado Federal  
  Link oficial: <https://legis.senado.leg.br/sdleg-getter/documento?dm=9861594>  
  Baixado em 2026-12-12T10:31:34-03:00 · arquivo local `docs/D30_documento.pdf` · SHA-256 `559378378575fd8326c5b84e2b17b0b2ffb65c2e012865ba83a0d2a951f0ba3f`
- **[D31]** Senado fixa em 10,5% a alíquota de referência da CBS, novo tributo, para 2027 — Senado Notícias — Senado Federal  
  Link oficial: <https://www12.senado.leg.br/noticias/materias/2026/12/09/senado-fixa-em-10-5-a-aliquota-de-referencia-da-cbs-novo-tributo-para-2027>  
  Baixado em 2026-12-12T10:31:55-03:00 · arquivo local `docs/D31_senado-fixa-em-10-5-a-aliquota-de-referencia-da-cbs-novo-tri.html` · SHA-256 `d17ba7e4b5f698bb7e3ff8bf49f317d9c58567e0641de35fe3959f2e609d8a8c`
- **[D32]** Resolução CGSN nº 190, de 4 de agosto de 2026 — Receita Federal - Sistema Normas (API)  
  Link oficial: <https://normasinternet2.receita.fazenda.gov.br/#/consulta/externa/152832/visao/multivigente>  
  Baixado em 2026-12-12T10:32:16-03:00 · arquivo local `docs/D32_rfb-152832-multivigente.json` · SHA-256 `360a2016829b9f03ca5528fd5d7ce710a9b63bc2c8a574888f6325ea6082dfa3`  
  ⚠ 6 anexos binários não baixados (o texto integral pode estar neles): as URLs estão no fim do texto e no campo 'anexos'; baixe com 'legal.py baixar' os que a pesquisa citar  
  ⚠ TEXTO MUDOU desde 2026-11-25. Dossiês que citaram a versão anterior: marcos-restantes-onda32 D02, dp-tabelas-irrf-das-sst D09. Conferir se a conclusão deles ainda vale
- **[D33]** Resolução CGSN nº 195, de 21 de outubro de 2026 — Receita Federal - Sistema Normas (API)  
  Link oficial: <https://normasinternet2.receita.fazenda.gov.br/#/consulta/externa/154194/visao/multivigente>  
  Baixado em 2026-12-12T10:32:16-03:00 · arquivo local `docs/D33_rfb-154194-multivigente.json` · SHA-256 `f0968b205ef2d5f2bc08eed255e88c90fdb90360059559f493f618202cc15637`
- **[D34]** Resolução CGSN nº 196, de 16 de novembro de 2026 — Receita Federal - Sistema Normas (API)  
  Link oficial: <https://normasinternet2.receita.fazenda.gov.br/#/consulta/externa/154694/visao/multivigente>  
  Baixado em 2026-12-12T10:32:16-03:00 · arquivo local `docs/D34_rfb-154694-multivigente.json` · SHA-256 `ee9d206c0c7cc84ab431dec9fd10bbacd55f55ea168587552219df3d102f97c6`  
  ⚠ 5 anexos binários não baixados (o texto integral pode estar neles): as URLs estão no fim do texto e no campo 'anexos'; baixe com 'legal.py baixar' os que a pesquisa citar
- **[D35]** Resolução CGSN nº 198, de 16 de novembro de 2026 — Receita Federal - Sistema Normas (API)  
  Link oficial: <https://normasinternet2.receita.fazenda.gov.br/#/consulta/externa/154765/visao/multivigente>  
  Baixado em 2026-12-12T10:32:16-03:00 · arquivo local `docs/D35_rfb-154765-multivigente.json` · SHA-256 `148628bd253e56e62df06f3226510188a853fdb40d7793d6baf4c18bb87aa0e0`
- **[D36]** Instrução Normativa SRF nº 459, de 18 de outubro de 2004 — Receita Federal - Sistema Normas (API)  
  Link oficial: <https://normasinternet2.receita.fazenda.gov.br/#/consulta/externa/15365/visao/multivigente>  
  Baixado em 2026-12-12T10:33:23-03:00 · arquivo local `docs/D36_rfb-15365-multivigente.json` · SHA-256 `dc7eb43822b2e87db1e4c284b688aec9e625c0fe3f2d51f688ba3a87b3c35a27`  
  ⚠ 2 anexos binários não baixados (o texto integral pode estar neles): as URLs estão no fim do texto e no campo 'anexos'; baixe com 'legal.py baixar' os que a pesquisa citar

## Registro de buscas
_Nenhuma busca registrada._
