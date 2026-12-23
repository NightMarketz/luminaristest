---
id: "D-2026-12-23-NFCE-DEMORA-CONSULTA"
tipo: "decisao"
dominio: "fiscal"
titulo: "NFC-e normal sem resposta da SEFAZ: consulta a mesma nota antes; só sai em contingência depois de 2 respostas 217 com 2 min entre elas, ou de 5 min com a consulta falhando (dono, 23/12)"
estado: "decided"
autorizacao: "dono, questionário (AskUserQuestion), 2026-12-23, na sequência do pedido 'resolve os dois aqui e agora' (chat, 23/12, sobre o #1146 e o #1440). Resposta: 'Confirmo os números (Recomendado)', opção que dizia 'Faço agora, sobre a main'. É o 'executa' da Fase C do BE-INCR-NFCE-EMENDA-4-AL-PR-3-REPLANEJAMENTO; não autoriza merge fora da regra do Maestro"
atualizado: "2026-12-23"
---
# D-2026-12-23 — NFC-e normal sem resposta da SEFAZ

**Fork:** F-R3-5 de [`BE-INCR-NFCE-EMENDA-4-AL-PR-3-REPLANEJAMENTO-brief.md`](../../accounting/BE-INCR-NFCE-EMENDA-4-AL-PR-3-REPLANEJAMENTO-brief.md), opção (a).
**Nó:** [[X10a]]. **Emenda:** a decisão 4 de [[D-2026-10-29-X10A-PR7-9-FORKS]] ("falha de comunicação… emite a venda em
contingência na hora") deixa de valer para a demora e para a conexão derrubada depois do envio.

## A regra

| No envio da NFC-e normal | O que acontece |
|---|---|
| A SEFAZ demora ou a conexão cai depois de a nota sair | A nota fica `SENT` com o mesmo número e a SEFAZ é consultada por ela |
| A consulta acha a nota | Vale a nota que a SEFAZ autorizou; a venda tem uma nota só |
| A consulta responde "não consta" (217) duas vezes, com 2 min entre elas | A venda sai em contingência, com número novo |
| A consulta falha por comunicação durante 5 min | A venda sai em contingência, com número novo |
| Erro de servidor (5xx), de certificado, ou a conexão nem abriu | Contingência na hora, como antes |

O que separa a primeira linha da última é uma coisa só: a requisição saiu daqui? Prazo que vence antes de a conexão abrir é "nem abriu";
queda de qualquer tipo depois de a nota sair é "caiu depois", menos a recusa do nosso certificado. Resposta atrasada de uma nota que já
saiu em contingência não é gravada por cima da nova (revisão do #1808, 23/12).

Qualquer resposta da SEFAZ zera os 5 min. NF-e (modelo 55) e NFC-e que já é de contingência seguem como estavam.

**Motivo:** na demora, a SEFAZ pode ter autorizado e só a resposta se perdeu. Emitir outra na hora deixava duas notas para a mesma venda.

**Limite conhecido:** no TLS 1.3 o servidor só recusa o nosso certificado depois de a requisição já ter sido escrita. Quando a recusa
chega como queda seca, sem o alerta de TLS, ela é igual à resposta perdida e fica do lado seguro: consulta antes.

## Destino do #1146

Fechado sem merge em 23/12, pelo mesmo pedido. O assinador no caixa segue estacionado ([[D-2026-11-28-EMISSAO-NATIVA-FORKS]], F-NE-1 a) e
volta em PRs de fase (A, B e D do replanejamento). O ramo `claude/x10a-al-pr3-fila-tarefas` fica guardado em `2114f59e1`.
