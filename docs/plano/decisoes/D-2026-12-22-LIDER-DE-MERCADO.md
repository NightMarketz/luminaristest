---
id: "D-2026-12-22-LIDER-DE-MERCADO"
tipo: "decisao"
dominio: "produto"
titulo: "Planejar até passar o Odoo na régua de 32; forks de venda e recebível e de fechamento aceitos na recomendação, com reconferência"
estado: "decided"
autorizacao: "dono, chat, 2026-12-22, questionário (AskUserQuestion) e aprovação do plano da sessão: 'Plano agora, código depois (Recomendado)', 'Passar o Odoo na régua inteira', 'Aceitar as recomendações, com reconferência (Recomendado)'. Só documento: não é executa de nenhum BRIEF"
atualizado: "2026-12-22"
---
# D-2026-12-22-LIDER-DE-MERCADO

**Estado:** `decided`  
**Autorização:** dono, chat, 22/12/2026, questionário e aprovação do plano da sessão, sem emenda.  
**Desbloqueia:** os PRE-ADRs e BRIEFs da tabela "O que fica autorizado".

## Pedido e respostas (literais)

> "Faz todas as melhorias que vc acha que são imprescindíveis para um app de nível líder de mercado no nosso seguimento, polindo apenas o que já existe em planejamento e briefing, corrigindo e complementando tudo que é necessário."

| Pergunta | Resposta |
|---|---|
| O que "fazer as melhorias" cobre? | "Plano agora, código depois (Recomendado)": "Corrijo e completo plano e BRIEFs em PRs só de documento. O código sai em ondas, cada uma com um `executa` seu já redigido para copiar. Nada de código nesta rodada." |
| Qual é a linha de corte do "imprescindível"? | "Passar o Odoo na régua inteira": "Inclui também conciliação em quatro vias, adquirente, orçamento, rateio e relatórios contábeis." |
| O que faço com as decisões paradas desde 22/10? | "Aceitar as recomendações, com reconferência (Recomendado)": "Vale como sua ratificação de F-VR e F-FA na opção recomendada. Antes de gravar, reconfiro cada uma no código de hoje; a que não se sustentar volta a você, sozinha." |

O corte escolhido **não** foi o recomendado (1º cliente + venda e recebível). A pergunta avisava o custo: "o 1º cliente fica
mais longe". A [[FILA-ORDEM]] responde a isso pondo a confiança do 1º cliente na onda 1.

## O que fica autorizado

Só documento, pela `sessao-planejamento`:

| Tema | Documento | Nós |
|---|---|---|
| Venda e recebível | [`PRE-ADR-VENDA-RECEBIVEL`](../../adr/PRE-ADR-VENDA-RECEBIVEL.md), F-VR-0..19 | `VENDA-PARCELADA`, `PAGAMENTO-MISTO` (com sinal), `ESTORNO-PAGAMENTO`, `REGUA-COBRANCA` |
| Fechamento | [`PRE-ADR-FECHAMENTO-ASSISTIDO`](../../adr/PRE-ADR-FECHAMENTO-ASSISTIDO.md), F-FA-0..13 | `FECHAMENTO-ASSISTIDO`, `PROVISOES-AGENDADAS` |
| Dinheiro | PRE-ADR novo | `TESOURARIA`, `CONC-ADQUIRENTE`, `ALCADA-PAGAMENTO` |
| Receita recorrente | PRE-ADR novo | `CONTRATOS-RECORRENTES`, `GORJETA-TAXA-SERVICO` |
| Entrega | PRE-ADR novo | [[EMAIL-CONECTORES]], `EXPORT-RELATORIOS`, `ALERTAS-ASSINATURAS` |
| Gerencial | PRE-ADR novo | `RATEIO-DIMENSOES`, `ORCAMENTO`, `RB-CONTABIL` |
| Prova e contingência | PRE-ADR novo | `CONCILIACAO-QUATRO-VIAS`, `CONTINGENCIA-EMISSOR` |
| Sessão segura | BRIEF do item 19 de [[FIX-AUTH-CONTA]] | — |

E ainda, da [`PROPOSTA-COMPLEMENTO-FIN-CTB-FIS-2026-10-20`](../PROPOSTA-COMPLEMENTO-FIN-CTB-FIS-2026-10-20.md) §5:

- **Q5 (a):** abrir o ADR que separa "cópia agendada revisada por pessoa" da [[R-motor-regras]]. É o F-FA-2.
- **Q6 (a):** a fronteira de `CONTRATOS-RECORRENTES` e `ORCAMENTO` se decide no PRE-ADR, pelo `module-boundary-selector`.
- **Q10 (a):** os seis nós da §4b.1 entram na régua F.
- **Q11 (a), com uma troca:** a ordem é a da §4b, mas o estorno vem **antes** da régua de cobrança. O próprio PRE-ADR
  (§9) pede isso, porque é o estorno que hoje deixa número errado.
- **Os números do [`destino/14`](../destino/14-requisitos-nao-funcionais-do-estado-completo.md)**, como proposta aprovada.
  Só viram "atendido" com medição.

## Como a ratificação dos forks é gravada

Cada fork é reconferido no código de hoje antes de o PRE-ADR virar Accepted. Três desfechos: sustenta; sustenta com ajuste
de fato (nome, conta, arquivo), que se grava junto; ou cai, e volta ao dono sozinho, com a pergunta escrita. O PR de cada
PRE-ADR traz a tabela com o desfecho de cada um.

## Segundo questionário (22/12, literais)

A reconferência devolveu dois forks; as outras duas perguntas são o BRIEF de devolução e o conteúdo da onda 1.

| Pergunta | Resposta |
|---|---|
| Crédito da venda paga e devolvida (F-VR-9) | "Reembolso ou crédito (Recomendado)": "O operador escolhe na devolução. Enquanto o reembolso não sai, o valor fica em 1.1.2.01, como hoje. Se o cliente preferir ficar com crédito, o valor vai para 2.1.1.02 e paga outra venda. Sem validade." |
| Canal da régua de cobrança (F-VR-12) | "E-Mail e Whatsapp" (texto do dono) |
| BRIEF da devolução de pacote (F-E1D-2 a 9) | "Aceitar as 8 (Recomendado)": "Produto: estorna custo e estoque. Pacote usado em parte: devolve só o que não foi usado, consumindo primeiro a compra mais antiga. Pacote todo usado: recusa com aviso. Serviço já prestado: segue como hoje, com pergunta ao contador sobre o ISS. O reprocessamento conserta o que ficou pela metade." |
| O que mais entra na onda 1 | "Telas da unidade anterior", "Importação por planilha", "Segundo fator no login" e, por escrito, "Buscar defeitos e features importantes nos módulos de produto e vendas" |

O que elas autorizam, ainda só em documento:

- **F-VR-9 e F-VR-12** vão para o `PRE-ADR-VENDA-RECEBIVEL`. O WhatsApp da régua sai pelo BotAdmin
  ([[D-2026-12-03-BOTADMIN-AGENDA]]); nada nativo.
- **F-E1D-2 a 9** ficam ratificados na opção recomendada de `BE-INCR-E1-DEVOLUCAO-PACOTE`. O F-E1D-1 já estava, desde
  28/11 ([[D-2026-11-28-F-E1D-1-DEVOLUCAO-PACOTE]]). Não é `executa`.
- **Onda 1:** as lacunas `4597`, `c592` e `39f3` entram no lote. A importação por planilha e o segundo fator ganham BRIEF.
- **Produto e vendas:** a busca é de leitura. Defeito provado vai à caixa e ao lote; falta de função vira proposta de BRIEF.

## O que não fica autorizado

- Código, `executa` de qualquer BRIEF, deploy.
- Nó novo antes de o PRE-ADR dele estar ratificado (regra do vault).
- `IA-ANALYTICS` (espera o [[H1]]), `TABELA-TRIBUTARIA-PRODUTO` e `MANIFESTACAO-DFE`: não somam ponto na régua de 32.
- Agenda online e WhatsApp: são do BotAdmin ([[D-2026-12-03-BOTADMIN-AGENDA]]).

A importação de clientes e produtos por planilha ficou sem resposta na aprovação do plano. O segundo questionário a pôs na
onda 1.
