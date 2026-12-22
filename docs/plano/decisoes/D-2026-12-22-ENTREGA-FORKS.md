---
id: "D-2026-12-22-ENTREGA-FORKS"
tipo: "decisao"
dominio: "plataforma"
titulo: "ENTREGA: F-EN-1..5 respondidos pelo dono — caixa da Luminaris no Google para senha e segundo fator, liberação pela equipe, aplicativo OAuth pelo cliente ou pela equipe, relatório só a usuários e contador, reenvio por tarefa interna"
estado: "decided"
autorizacao: "dono, chat, 2026-12-22, 8º e 9º questionários (AskUserQuestion): 'Caixa da Luminaris no Google (Recomendado)'; 'Usuários e o contador (Recomendado)'; 'Aceitar as 8 (Recomendado)', itens 4, 5 e 6. Só documento: não é executa, nenhum código"
atualizado: "2026-12-22"
---
# D-2026-12-22-ENTREGA-FORKS

**Estado:** `decided`. Os cinco forks do [PRE-ADR-ENTREGA](../../adr/PRE-ADR-ENTREGA.md) §8 ficam respondidos.
**Não é `executa`:** nenhum código está autorizado.

**Fonte:** dono, chat, 22/12/2026, 8º e 9º questionários. A origem do PRE-ADR é [[D-2026-12-22-LIDER-DE-MERCADO]]
(linha "Entrega | PRE-ADR novo").

**Desbloqueia:** [[EMAIL-CONECTORES]], [[RECUPERAR-SENHA]], [[EXPORT-RELATORIOS]], [[ALERTAS-ASSINATURAS]]

## Forks

| Fork | Pergunta | Fala literal do dono | O que vale |
|---|---|---|---|
| F-EN-1 | De que caixa saem as mensagens da própria Luminaris (trocar senha, aviso do segundo fator)? | "Caixa da Luminaris no Google (Recomendado)". Texto da opção: "Uma conta paga do Google Workspace no seu domínio, com o mesmo OAuth. Sem fornecedor novo. A credencial fica em cada servidor de cliente; se uma vazar, troca em todos." | (a) |
| F-EN-2 | Dono sem senha e sem e-mail: como volta? | "Aceitar as 8 (Recomendado)", item 4: "Dono sem senha e sem e-mail volta pela mesma liberação da equipe (vídeo, documento, 24 h)." | (a) |
| F-EN-3 | Quem cria o aplicativo de OAuth do cliente? | "Aceitar as 8 (Recomendado)", item 5: "O aplicativo de e-mail do cliente é criado por ele com um roteiro, ou pela equipe se ele pedir." | (c) |
| F-EN-4 | Para quem vão relatório agendado e alerta? | "Usuários e o contador (Recomendado)". Texto da opção: "Só quem tem login na conta e o contador cadastrado. Um sócio sem login precisa ganhar um para receber." | (a) |
| F-EN-5 | E-mail que falha: tarefa interna ou fila externa? | "Aceitar as 8 (Recomendado)", item 6: "E-mail que falhar é reenviado por uma tarefa interna, sem serviço externo de fila." | (a) |

A cobrança ao cliente final continua saindo da caixa do salão por OAuth ([[D-2026-12-19-EMAIL-TRES-LIGACOES]]). A
ligação 1 daquela nota (provedor de envio contratado) segue sem decisão e não é usada.

## Leitura da sessão, a confirmar (não é fala do dono)

- **Aviso das 24 horas na troca de senha do dono sem segundo fator.** O telefone do aviso só existe para quem ligou o
  segundo fator (resposta do dono no 7º questionário: "Pedir o telefone ao ligar"). Quem não ligou é avisado por
  e-mail e pela faixa na tela logada. Pedir telefone de recuperação a todo dono seria campo novo e pergunta própria
  (PRE-ADR §3.6.1).
- **Teto por instância da caixa da Luminaris:** 40 mensagens em 24 h, porque a caixa é uma só e o Google limita a
  2 000 por usuário em 24 h (PRE-ADR §3.8).

## O que o dono providencia (passo humano)

Conta paga do Google Workspace no domínio da Luminaris, caixa própria para estes envios, SPF, DKIM e DMARC no DNS,
aplicativo de OAuth interno só com envio, chave na env de cada instância e alguém que leia as devoluções
(PRE-ADR §3.9).
