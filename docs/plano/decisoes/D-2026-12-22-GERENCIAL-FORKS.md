---
id: "D-2026-12-22-GERENCIAL-FORKS"
tipo: "decisao"
dominio: "contabil"
titulo: "Gerencial — os 3 forks (F-GE-1..3) decididos na opção (a): o sistema calcula o rateio do mês e deixa rascunho (exceção só para rateio), avisa quando a base muda, e relatórios do CRM e da contabilidade usam o mesmo cadastro com permissão separada"
estado: "decided"
autorizacao: "dono, chat, 2026-12-22 (tarde), questionário: \"Calcula e deixa rascunho (Recomendado)\" (F-GE-1) e \"Aceitar as 7 (Recomendado)\" (itens 6 e 7: F-GE-2 e F-GE-3). Planejamento coberto por \"Plano agora, código depois (Recomendado)\" (D-2026-12-22-LIDER-DE-MERCADO, #1731). Não é executa: nenhum código"
atualizado: "2026-12-22"
---
# D-2026-12-22-GERENCIAL-FORKS — cédula do gerencial

**Estado:** `decided`  
**Autorização:** dono, chat, 2026-12-22, questionário. Não é "executa": nenhum código.  
**Depende de:** [[D-2026-12-22-LIDER-DE-MERCADO]]  
**Desbloqueia:** [[RATEIO-DIMENSOES]], [[ORCAMENTO]], [[RB-CONTABIL]]

Os três forks do [`PRE-ADR-GERENCIAL`](../../adr/PRE-ADR-GERENCIAL.md) §6 saíram na opção recomendada. O F-GE-1 abre
exceção num limite que o dono ratificou no mesmo dia; por isso ganhou ADR próprio e emenda.

## Falas literais

| Fork | Pergunta feita ao dono | Resposta | O que vale |
|---|---|---|---|
| F-GE-1 | "Rateio de despesa comum entre lojas. Exemplo: o escritório gastou R$ 1.000 em dezembro, e a regra é 60% Loja A e 40% Loja B. O total da empresa não muda, só a divisão por loja. Você aprovou hoje cedo que, nas provisões agendadas, o sistema não calcula valor, nem rateio. Para ratear no fim do mês, preciso abrir essa exceção. Pesquisei: o Odoo e o ERPNext não têm rateio de fim de mês; eles só dividem na hora do lançamento." | "Calcula e deixa rascunho (Recomendado)" ("O sistema faz a conta do mês, primeiro por botão e depois também por agenda, e uma pessoa aprova. Nada entra sozinho na contabilidade. Abre exceção só para rateio.") | (a), com [`ADR-RATEIO-CALCULADO`](../../adr/ADR-RATEIO-CALCULADO.md) e emenda ao L2 do [`ADR-PROVISAO-AGENDADA`](../../adr/ADR-PROVISAO-AGENDADA.md), **só para rateio** |
| F-GE-2 | item 6 de sete escolhas menores: "Se a despesa mudar depois do rateio, o sistema avisa e a pessoa desfaz e refaz." | "Aceitar as 7 (Recomendado)" | (a): aviso na tela e no check do fechamento; sem rascunho complementar |
| F-GE-3 | item 7 das mesmas sete: "Relatórios do CRM e da contabilidade usam o mesmo cadastro, com permissão separada." | "Aceitar as 7 (Recomendado)" | (a): cadastro neutro, coluna `domain`, permissão conferida por fonte na execução |

## O que continua proibido (F-GE-1)

A exceção vale só para o rateio do mês, com tabela gravada por pessoa, conta fixa em código, saída em rascunho e
aprovação por pessoa. Botão antes da agenda. Condição, fórmula configurável, percentual calculado pelo sistema, postar
sozinho e qualquer outro valor calculado em rascunho seguem proibidos ([[R-motor-regras]]).

## Reconferência de 22/12 (tarde), `main` em `338685969`

| Ponto | Resultado | Efeito |
|---|---|---|
| O estorno copia as dimensões? | Sim (`PostingService.ts:757-765`) | desfazer o rateio por estorno fecha por centro; desenho mantido |
| A aprovação aceita rascunho de outra origem? | Sim: só olha o estado (`EntryApprovalService.ts:131,176,225,340`) | o rascunho de rateio usa o caminho de hoje; desenho mantido |
| O total por dimensão é agregado no banco? | **Não**: soma em memória (`PostingRepository.ts:136-170`) | a consulta que agrega no banco virou item do `ORCAMENTO` (O2), reusada pelos outros dois nós |
| Existe descarte de rascunho? | Não (`routes/entryApprovals.ts:20-25`) | item do BRIEF do rateio do mês |

## Pontos de produto respondidos sem ir ao dono

Oito, pela consulta ao Odoo e ao ERPNext ([[D-2026-12-03-ODOO-REFERENCIA-DE-REGRA]]): PRE-ADR §5, R-GE-1 a R-GE-8.
