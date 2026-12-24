---
id: "D-2026-12-24-AGENDA-FISCAL"
tipo: "decisao"
dominio: "fiscal"
titulo: "Calendário fiscal: aba própria, confirmação da apuração na sequência, botão de copiar o perfil do ano anterior e \"Atualizar agora\""
estado: "decided"
autorizacao: "dono, chat, 2026-12-24, questionário. Ratifica os quatro forks do BRIEF FE-INCR-AGENDA-FISCAL; não é 'executa'"
atualizado: "2026-12-24"
---
# D-2026-12-24-AGENDA-FISCAL — forks da tela do calendário fiscal

**Estado:** `decided`  
**Autorização:** dono, chat, 2026-12-24, questionário. Não é `executa`: nenhum código.  
**Desbloqueia:** [[AGENDA-FISCAL]]

| Fork | Assunto | Resposta do dono (literal) | Contra a recomendação? |
|---|---|---|---|
| F-AF-1 | onde fica o calendário fiscal | "Aba própria" | sim |
| F-AF-2 | telas de confirmar IRPJ/CSLL e PIS/COFINS | "Sim, na sequência (Recomendado)" | não |
| F-AF-3 | copiar o perfil fiscal do ano anterior pela tela | "Sim, botão de copiar (Recomendado)" | não |
| F-AF-4 | calendário entre uma passada da rotina e outra | "Botão "Atualizar agora" (Recomendado)" | não |

- **F-AF-1** não muda o F-FE-RET-1 de [[D-2026-12-15-TELAS-DP-ESCALA-OBRIGACOES]]: Reinf e MIT continuam na aba "Obrigações".
- **F-AF-2** põe na sequência deste nó o PR-2 e o PR-3 de `FE-INCR-TAX-ASSESSMENT`, com os forks que aquele BRIEF já ratificou em 08/10.
- **F-AF-3, correção da pergunta:** ela dizia que, sem o perfil, o calendário do ano novo "não é montado". O certo é que ele nasce com os
  prazos do regime do ano anterior e nada é calculado (dono, 23/12: "Prazos do regime anterior"). O botão continua necessário, porque é o
  perfil que libera o cálculo.
