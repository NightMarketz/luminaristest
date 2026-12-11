---
id: "D-2026-12-03-ODOO-REFERENCIA-DE-REGRA"
tipo: "decisao"
dominio: "processo"
titulo: "Odoo Community é a resposta padrão para fork de produto de regra de negócio: a sessão consulta, adota e declara, sem pausar; lei, arquitetura, irreversível, conflito com decisão nossa continuam pausando ou seguem outro caminho; o que o Odoo não trata passa ao ERPNext, e pausa se nenhum dos dois tratar"
estado: "decided"
autorizacao: "dono, chat, 2026-12-03: \"o que queremos é as regras de negócio do Odoo para não precisar planejar, assim podemos apenas observar o que tem no Odoo, construir na nossa arquitetura e quando for ter uma decisão de regra de negócio, nós consultamos no Odoo como foi feito\"; depois da proposta com o fluxo e as exceções: \"Sim, registrar\"; depois: \"Em vez de regra, transforma em skill é bem mais eficiente e menos hardcoded\"; depois do teste em decisões de BRIEF e da proposta de três ajustes na skill (falta de tratamento não é regra; procurar também em telas, controllers e núcleo e mostrar cada definição; estado e filtro de contas a pagar e a receber são produto): \"Sim, ajustar\"; depois da comparação entre Haiku e Sonnet e da pergunta se a consulta passa a rodar em Haiku com conferência da sessão: \"Sim, em Haiku\"; depois: \"Pode entrar o erpnext como segunda fonte\"; à pergunta sobre o que a sessão faz quando o ERPNext tem a regra: \"Adota sem pausar (Recomendado)\"; depois do teste da skill em 11 decisões e da pergunta se ela é ajustada para corrigir as falhas: \"Sim, ajustar\""
atualizado: "2026-12-03"
---
# D-2026-12-03-ODOO-REFERENCIA-DE-REGRA

**Estado:** `decided`. Emenda, só para fork de **produto**, a regra "pausa e pergunta em fork de produto, de lei, de
arquitetura ou irreversível" da [D-2026-11-10-METODO-FABLE-5-2](D-2026-11-10-METODO-FABLE-5-2.md).

## A decisão

Dúvida de regra de negócio de produto que o Odoo Community (`github.com/odoo/odoo`) trata: a sessão consulta como o
Odoo fez, **adota por padrão sem pausar**, constrói na arquitetura do Luminaris e declara o que adotou.

Quando o Odoo Community não responde, a segunda fonte é o ERPNext (`github.com/frappe/erpnext`, com o framework
`frappe/frappe` e, no assunto deles, `frappe/payments` e `frappe/hrms`): se ele tem a regra, a sessão **adota sem pausar**
e declara que veio de lá. Se nenhum dos dois tratar o ponto, pausa.

O procedimento, o formato da declaração e os casos em que a pausa continua (lei, arquitetura, irreversível, conflito
com decisão nossa, o que nenhum dos dois ERPs trata, entre outros) vivem numa fonte só: a skill
[`consulta-odoo`](../../../.claude/skills/consulta-odoo/SKILL.md). Mudar esses limites é decisão do dono.

## O que se pode trazer do Odoo e do ERPNext

- **Sim:** a regra de negócio, o fluxo, os estados e as validações, reescritos com desenho e texto nossos
  ([Lei 9.610/98, art. 8º, I, II e VII](https://github.com/ctresb/leis/blob/7521d5a91a6dee0f901111464d1d5a43f4ff6760/federal/leis-ordinarias/1998/lei-9610-1998-02-19.md);
  [Lei 9.609/98, art. 6º, III](https://www.planalto.gov.br/ccivil_03/leis/l9609.htm)).
- **Não, por regra do projeto:** copiar ou portar código, arquivos de dados, textos, telas ou traduções. Adaptação,
  tradução e compilação têm proteção autoral (Lei 9.610/98, art. 29, III e IV, e art. 7º, XIII): reaproveitar isso
  dependeria dos termos da licença (LGPL-3 no Community) e de decisão nova. Código do Odoo Enterprise, proprietário,
  não é consultado.
- **ERPNext e Frappe:** a mesma regra do projeto (regra reescrita; nada copiado nem portado). A API do GitHub informou em
  2026-12-03 GPL-3.0 para `erpnext` e `hrms` e MIT para `frappe` e `payments`.
- Não analisado: o texto da GPL-3 (a pesquisa legal abaixo foi feita só sobre o Odoo), jurisprudência sobre onde a regra acaba e a expressão começa, AGPL-3 da OCA, texto integral da licença
  Enterprise, marcas e patentes. Código da OCA não é coberto por esta decisão.
- Pesquisa: `pesquisas-legais/odoo-regras/relatorio.md`.

## O que esta decisão não faz

- Não autoriza módulo nem item novo: entrada no plano continua pedindo nó em `docs/plano/nos/` e autorização citável do
  dono (`ORCH-006`).
- Não responde fork que já estava aberto ou ratificado em 2026-12-03.
- Não muda merge, revisão, gates humanos nem a verificação legal.
- Não cria gate, hook nem revisor.
