# Pedido ao contador — Anexo I (comércio), 6ª faixa, de 2029 em diante: 19,00% ou 18,90%?

> 11/12/2026. Só levantamento: nada de código, tabela ou seed mudou. Aborda a lacuna
> **`L-20261127-004212-731f`** (spec, fiscal, `com-dono`), que é a ambiguidade **A2** de
> [`BE-INCR-SIMPLES-NACIONAL-brief.md:285`](BE-INCR-SIMPLES-NACIONAL-brief.md), agora com a Res. CGSN 196/2026.
> A lacuna continua com o dono até o contador responder: a resposta decide se o seed muda.

## Onde cada número aparece

| Valor | Onde | Fonte oficial |
|---|---|---|
| **19,00%** | LC 214/2025, Anexo XVIII (Anexo I da LC 123), tabela "Vigência: 1º/1/2029": `6ª Faixa De 3.600.000,01 a 4.800.000,00 19,00%` — transcrito em [`fontes-oficiais/TRANSCRICAO-SIMPLES-ANEXOS-LC123-LC214-2026-10-07.txt:17`](fontes-oficiais/TRANSCRICAO-SIMPLES-ANEXOS-LC123-LC214-2026-10-07.txt) | <https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm>. Texto compilado baixado em 20/11/2026 (sha256 `6efc444b…4f83`), com o mesmo 19,00% e a mesma parcela de R$ 378.000,00 na tabela "Vigência: 1º/1/2029": [`pesquisas-legais/das-espelho-guia/docs/D04_lcp214-htm.txt:14790-14827`](../../pesquisas-legais/das-espelho-guia/docs/D04_lcp214-htm.txt). Em 11/12 o Planalto recusou a conexão, então não houve releitura depois de 20/11. |
| **19,00%** (o que o código usa) | seed `sn1-faixa-i-2029-01-01-f6`, `aliquotaNominalBp: 1900`, parcela R$ 378.000,00: [`server/prisma/data/legal_parameters_simples_v1.sql:81`](../../server/prisma/data/legal_parameters_simples_v1.sql) e a migração [`20261008090000_seed_simples_legal_parameters/migration.sql:86`](../../server/prisma/migrations/20261008090000_seed_simples_legal_parameters/migration.sql) (linha idêntica). Nenhum seed posterior (v2–v6, `20261017153700_seed_simples_res_cgsn_190`) substitui essa linha. | a mesma LC 214 (`fonte` da linha) |
| **18,90%** | Res. CGSN 196/2026, Anexo I, tabela "Vigência: 1º/1/2029": `6ª Faixa De 3.600.000,01 a 4.800.000,00 18,90% 378.000,00`. O PDF não está no repositório; rebaixado em 11/12/2026, sha256 `1d5a2e01b55d1572b603db227d875cec7afd78e93bb28ccda49d8bd8114d8da3`. O brief cita o mesmo número no Anexo I da Res. CGSN 190 ([D19] do brief). | <https://normasinternet2.receita.fazenda.gov.br/api/consulta-externa/ato/154694/anexo/87477> |

Em 2027–2028 as duas fontes trazem 18,90% (seed `sn1-faixa-i-2027-01-01-f6` = 1890). A diferença existe só de 2029
em diante. A "célula F-196-1 (b)" não trata deste número: o F-196-1 é o rateio do excesso do ISS na 6ª faixa
([`BE-INCR-SIMPLES-CGSN-196-brief.md:230`](BE-INCR-SIMPLES-CGSN-196-brief.md)). Não há "seed v7" no repositório: os
seeds do Simples vão de `legal_parameters_simples_v1` a `v6`.

## Pergunta ao contador

> **Comércio no Simples (Anexo I), 6ª faixa (faturamento de 12 meses entre R$ 3,6 mi e R$ 4,8 mi), a partir de 2029.**
> A lei (LC 214/2025, que reescreve o Anexo I da LC 123) traz alíquota de **19,00%**. A resolução do Comitê Gestor
> (Res. CGSN 196/2026, Anexo I) traz **18,90%**. Nas duas, o valor a deduzir é o mesmo: R$ 378.000,00.
> Hoje o sistema usa **19,00%**, porque a lei está acima da resolução.
>
> 1. Qual valor o PGDAS-D vai cobrar a partir de janeiro de 2029: 19,00% ou 18,90%?
> 2. Se for 18,90%: é erro da resolução que deve ser corrigido (e então seguimos a lei), ou vale a resolução?
>
> **O que muda:** a diferença é de 0,10 ponto na alíquota nominal. Na prática, o imposto do mês muda em 0,10% da
> receita do mês: uma revenda que fatura R$ 350 mil num mês pagaria R$ 350 a mais com 19,00% do que com 18,90%.
> Só atinge comércio com faturamento acima de R$ 3,6 mi em 12 meses. Se o PGDAS-D usar 18,90% e o sistema 19,00%,
> o valor do DAS calculado aqui fica maior que o oficial. Para corrigir, basta uma linha nova de seed com vigência
> desde 01/01/2029.

## Resposta do contador (11/12/2026, repassada pelo dono no chat)

1. **O que o PGDAS-D vai cobrar em 2029:** 18,90%, se não sair retificação antes, porque o PGDAS-D é parametrizado
   pelos Anexos vigentes da Res. CGSN 140/2018 (redação da Res. CGSN 196/2026).
2. **Erro ou regra?** Os 18,90% de 2029 em diante são **erro material** de consolidação do CGSN: a LC 214 baixa a 6ª
   faixa para 18,90% em 2027–2028 e volta a 19,00% em 2029, mas a resolução copiou os 18,90% para as tabelas de 2029
   em diante. Mesmo assim, o sistema deve seguir a resolução enquanto ela estiver vigente.
3. **Motivos:** o DAS do sistema precisa espelhar a guia oficial (com 19,00% a guia interna sai maior que a emitida);
   recolher o valor que o sistema oficial calcula não expõe o contribuinte a autuação; há tempo até 2029 para o CGSN
   corrigir a tabela.
4. **Recomendação:** 18,90% em 2027–2028 (lei e resolução concordam) e **18,90% de 2029 em diante**, com a linha
   versionada por vigência, para trocar por 19,00% se sair errata antes de janeiro de 2029.

**Situação no código (11/12):** o seed `sn1-faixa-i-2029-01-01-f6` ainda tem 19,00%. Para seguir a recomendação, é
preciso uma linha nova de seed (Anexo I, F6, `aliquotaNominalBp: 1890`, desde 01/01/2029, citando a Res. CGSN 196/2026
Anexo I) que substitua a atual.

**Decisão do dono (11/12/2026, chat):** vale 18,90% de 2029 em diante, mas o seed **não muda agora**: a linha só entra no
cálculo em 2029 e o CGSN pode publicar errata antes. Rever em janeiro de 2028, ou antes se sair errata do Anexo I da
Res. CGSN 196. A lacuna `L-20261127-004212-731f` guarda a decisão e a data.
