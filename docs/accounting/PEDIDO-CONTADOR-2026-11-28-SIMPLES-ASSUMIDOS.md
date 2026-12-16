# PEDIDO AO CONTADOR — 2026-11-28 (Simples: duas regras "assumido com lastro" antes de qualquer uso com dado real)

> Rascunho do agente (skill `luminaris-contador-liaison`). **[CTD-001] O dono envia; o agente não enviou nada.**
> Autorização: dono, chat, 28/11/2026 (pela sessão "Matriz de classificação de achados"): *"09b7 e b535: DEFEITO. Corrija
> pela letra da norma, marque 'assumido com lastro' e ponha os dois na lista do contador antes de qualquer uso com dado
> real. O texto da norma precisa estar em fontes-oficiais/ com fonte e data; sem isso a prova é suspeita."*
>
> **Trava de uso.** As duas regras abaixo são **assumido com lastro**: a leitura segue a letra da norma salva em
> `docs/accounting/fontes-oficiais/` (Normas RFB, baixada em 28/11/2026, sha256 no `MANIFEST.md`), mas a regra tributária não
> é do dono nem do agente. **Nenhuma apuração do Simples com dado real de cliente usa o resultado destas duas regras antes
> de a resposta do contador ser triada** (`TRIAGEM-RESPOSTA-CONTADOR-<data>.md`). Resposta do contador é dado do oráculo,
> não sign-off ([CTD-002]): cada item vira teste ou decisão.
>
> **Trava aplicada no código (item 2).** O rateio do excesso do ISS na 6ª faixa (opção b) fica atrás da chave `rateioExcessoIssSextaFaixaB` de `apurar` em `simplesCalc.ts`, desligada por padrão: sem a chave, a apuração nesse ramo falha fechado **de 2027 em diante (`transfereAIbs`)** (`SimplesRegraNaoRegulamentadaError`). Em 2026 nada muda: a chave não é exigida e o excesso vai só aos tributos federais. A chave só é ligada quando a `TRIAGEM-RESPOSTA-CONTADOR-<data>.md` existir. O item 1 não tem chave (lacuna `L-20261212-133934-4dd7` na caixa).

## Triagem (o que vai e por quê)

| Item | Lacuna | Quem responde | Por quê | Grau da leitura de hoje |
|---|---|---|---|---|
| **1** — RBT12 do mês sem receita | `L-20261127-075358-b535` | **contador de fato** (confirmação) | A norma é clara (art. 22 § 1º) e o sistema já segue a letra. O que só a rotina do contador diz é como o PGDAS-D do mês sem movimento fica na prática | assumido com lastro |
| **2** — excesso do ISS na 6ª faixa, de 2027 em diante | `L-20261125-195439-09b7` | **contador de fato** (ou o PGDAS-D de 2027) | A norma manda incluir o IBS, mas na 6ª faixa a tabela não dá percentual ao IBS; há três leituras e o total do DAS é o mesmo nas três. O sistema segue a **(b)**, escolha do dono em 28/11 (questionário; [`D-2026-11-28-F-196-1-EMENDA-B`](../plano/decisoes/D-2026-11-28-F-196-1-EMENDA-B.md), PR #1456), que substitui a (a) de 26/11. Já listado como pendente no BRIEF `BE-INCR-SIMPLES-CGSN-196` §6 (F-196-1); este pedido é o mesmo item, não um novo | assumido com lastro |

O que **não** vai: a vigência da Res. CGSN 196/2026 (a lei responde: art. 8º II, efeitos a partir de 01/01/2027) e o texto
do art. 21 III na redação nova (lido no Normas RFB).

---

## Mensagem ao contador (copiar daqui)

Olá, [nome do contador],

São duas confirmações sobre o Simples Nacional. Já deixamos o sistema calculando pela letra da Resolução CGSN 140, mas
não vamos usar com cliente real antes da sua leitura.

**1. Mês sem nenhuma receita.**
Caso: empresa do Simples com receita nos 12 meses anteriores (no exemplo, R$ 590.000,00 de julho/2025 a junho/2026) e
**nenhuma receita em julho/2026**.

O sistema agora mostra, para julho/2026, RBT12 = R$ 590.000,00 e DAS = R$ 0,00, com base no art. 22 § 1º da Res. CGSN
140 ("a receita bruta total acumulada auferida nos 12 (doze) meses anteriores ao do período de apuração"). Antes mostrava
RBT12 zero e travava o mês.

- a) Confere que o RBT12 do mês sem receita é o dos 12 meses anteriores, e não zero?
- b) Na sua rotina, o PGDAS-D desse mês é transmitido "sem movimento" (sem DAS a pagar)? Há algum registro que o sistema
  deva guardar do mês (por exemplo, o número da declaração), mesmo sem DAS?

**2. Teto do ISS na 6ª faixa (Anexos III e IV), de 2027 em diante.**
Caso: empresa no Anexo III, RBT12 de R$ 4.500.000,00 (6ª faixa), **sem** ter excedido o sublimite estadual/municipal,
janeiro/2027. Nesse caso o ISS e o IBS saem pela fórmula da 5ª faixa, e o ISS dá 6,0997%, acima do teto de 5%. A
diferença (1,0997 ponto percentual) precisa ser redistribuída.

A Res. CGSN 196/2026 (art. 2º, que muda o art. 21 III da Res. 140, e a nota (*) dos Anexos III e IV) diz que a diferença vai
"de forma proporcional, entre os tributos federais e o IBS correspondentes à mesma faixa de receita bruta anual". A
dúvida é o **peso** de cada tributo nessa proporção, porque a tabela da 6ª faixa não dá percentual ao IBS:

| Leitura | Peso de cada tributo | IBS no exemplo |
|---|---|---|
| (a) | repartição da própria 6ª faixa (IRPJ 35,09 · CSLL 15,04 · CBS 19,29 · CPP 30,58 · IBS sem percentual, então 0) | 0,0310% (não muda) |
| (b) | o percentual efetivo que cada tributo já tem no cálculo (IBS pela fórmula da 5ª) | 0,0328% |
| (c) | a tabela de transferência da 5ª faixa (IRPJ 6,02 · CSLL 5,26 · CBS 23,20 · CPP 65,26 · IBS 0,26) | 0,0338% |

O valor total do DAS é o mesmo nas três; muda só quanto vai para o IBS e para cada federal (o que aparece no PGDAS-D e no
percentual de crédito informado ao comprador). **Hoje o sistema usa a (b)**; a (a) e a (c) são as outras leituras que
consideramos.

- c) Qual leitura o PGDAS-D de 2027 usa (ou você usaria)? Se já houver simulador ou versão do PGDAS-D de 2027, o número
  dele resolve.

Obrigado!

---

## Critério de aceite por item (para a triagem; não vai na mensagem)

| Item | Resposta que fecha | O que muda no repo |
|---|---|---|
| 1a | "confere" | nada: `simplesSemMovimento.integration.test.ts` já prende R$ 590.000; a b535 sai de "assumido com lastro" para "confirmado pelo contador" |
| 1a | "não confere" (com a regra) | fork novo para o dono, com a regra dele e a norma lado a lado |
| 1b | descreve o registro do mês sem movimento | se pede guardar algo, lacuna `feature` na caixa (hoje o PUT do DAS exige valor > 0) |
| 2c | "(b)" ou o número do PGDAS-D igual à (b) | nada: `simplesCalc.test.ts` (describe "item 1", PR #1456) já prende a (b); a 09b7 sai de "assumido com lastro" para "confirmado pelo contador" |
| 2c | "(a)", "(c)" ou outro número | fork novo ao dono, com a resposta e a [`D-2026-11-28-F-196-1-EMENDA-B`](../plano/decisoes/D-2026-11-28-F-196-1-EMENDA-B.md) lado a lado |

## Fontes (lidas em 28/11/2026)

- Res. CGSN 140/2018, art. 22 § 1º: `docs/accounting/fontes-oficiais/Res-CGSN-140-2018.txt` (Normas RFB, ato 92278, multivigente).
- Res. CGSN 196/2026, art. 2º (art. 21 III) e art. 8º II: `docs/accounting/fontes-oficiais/Res-CGSN-196-2026.txt` (ato 154694).
- Res. CGSN 196/2026, Anexos III e IV, nota (*): `docs/accounting/fontes-oficiais/Res-CGSN-196-2026-Anexos-III-IV.txt`.
- Números do exemplo do item 2: BRIEF `BE-INCR-SIMPLES-CGSN-196` §5, F-196-1 (PR #1436).
