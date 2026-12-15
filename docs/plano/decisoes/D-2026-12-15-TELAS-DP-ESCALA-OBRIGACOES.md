---
id: "D-2026-12-15-TELAS-DP-ESCALA-OBRIGACOES"
tipo: "decisao"
dominio: "plataforma"
titulo: "Telas que faltam: página Pessoal, servidor antes da tela, aba Obrigações, e a agenda do BotAdmin copiada em código"
estado: "decided"
autorizacao: "dono, chat, 2026-12-15, questionário. Ratifica forks dos três BRIEFs de tela; não é 'executa'"
atualizado: "2026-12-15"
---
# D-2026-12-15-TELAS-DP-ESCALA-OBRIGACOES — forks das três telas

**Estado:** `decided`  
**Autorização:** dono, chat, 2026-12-15, questionário. Não é `executa`: nenhum código.  
**Desbloqueia:** [[FE-INCR-AGENDA]], [[FE-INCR-ESCALA]], [[FE-INCR-DP]], [[FE-INCR-RETENCOES-REINF-MIT]]

| Fork | Assunto | Resposta do dono (literal) | Contra a recomendação? |
|---|---|---|---|
| F-FE-ESC-4 e F-FE-DP-1 | onde ficam escala, cadastros e folha | "Página "Pessoal" (Recomendado)" | não |
| F-FE-ESC-1 e F-FE-DP-2 | ajustes de servidor antes das telas | "Sim, servidor antes (Recomendado)" | não |
| F-FE-ESC-3 | lista de horários livres ao marcar pelo Luminaris | "Vamos copiar a agenda do BotAdmin em código e sincronizar ambas" | resposta própria |
| F-FE-RET-1 | onde ficam retenções, Reinf e MIT | "Aba "Obrigações"" | sim |

O F-FE-ESC-2 (mudar a escala a partir de uma data) não foi perguntado: saiu pela [[D-2026-12-03-ODOO-REFERENCIA-DE-REGRA]].

## A agenda do BotAdmin copiada em código

**Decidido:** o Luminaris recebe a agenda do BotAdmin copiada em código, e as duas ficam sincronizadas.

**Quem decide o choque de horário:** o BotAdmin. Nas palavras do dono, no mesmo dia: "Em sistemas que tem o BotAdmin, ele não
marca se o BotAdmin cair, caso mudemos isso mudaremos depois."

- Confirma o F-IB-2 de [[D-2026-12-03-BOTADMIN-FORKS]] (a tela pede ao BotAdmin e espera) e o "quem gerencia é o BotAdmin" de
  [[D-2026-12-03-BOTADMIN-AGENDA]]. [[BOTADMIN-SYNC]] não muda.
- Leitura da sessão (grau: inferido): "em sistemas que tem o BotAdmin" separa dois casos. Sem BotAdmin ligado, a marcação
  continua local, pelas regras do próprio Luminaris.

**Tamanho da cópia (medido em `carloskbonet/BotAdmin@02197fc4ef`, só leitura):** cerca de 42 arquivos de tela (310 KB) e 45 de
servidor (180 KB), sem contar testes. Não cabe num PR só. O repositório é privado e não tem arquivo de licença; o dono o
chama de "nosso outro projeto" (03/12).

**Plano da cópia:** [[FE-INCR-AGENDA]]. Copia as telas de agenda; não copia cadastros, editor de disponibilidade nem o servidor
de lá. O lugar (F-AG-1) é uma página "Agenda" no menu: "Página Agenda" (dono,
15/12). O código pode ser copiado: "Sim, pode copiar" (dono, 15/12).

## Reunião do CRM e agenda de clientes: separadas

Pergunta: "A reunião do CRM deve ocupar o horário da pessoa na agenda?" Resposta do dono, 15/12: "Não, separadas".

A reunião do CRM não bloqueia horário na agenda de clientes, não segue a escala e não vai ao BotAdmin. Efeito aceito: a mesma
pessoa pode ter reunião e cliente na mesma hora, sem aviso. Fecha a lacuna `L-20261215-133017-3c17`.
