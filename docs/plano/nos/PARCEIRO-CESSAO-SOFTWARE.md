---
id: "PARCEIRO-CESSAO-SOFTWARE"
tipo: "plataforma"
dominio: "fiscal"
titulo: "Pesquisa: o pagamento ao parceiro é mesmo cessão de software? Efeito em ISS, retenções e contrato"
estado: "planned"
estado_detalhe: "19/12: nó de pesquisa aberto a pedido do dono, antes de pedir parecer. Sem 'executa'"
depende_de: ["[[D-2026-12-19-LUMINARIS-EMPRESA]]", "[[D-2026-12-12-MODULOS-DE-PARCEIROS]]"]
autorizacao: "dono, 2026-12-19, pelo Sentinela: quer estudar melhor se é cessão de software antes de pedir parecer. Cobre só a pesquisa e o registro; não cobre código nem envio de consulta"
atualizado: "2026-12-19"
---
# PARCEIRO-CESSAO-SOFTWARE — o que é, para o fisco, o pagamento ao parceiro

**Estado:** `planned` — 19/12: nó de pesquisa aberto; nada pesquisado ainda nesta etapa.  
**Autorização:** dono, 19/12/2026, pelo Sentinela (campo `autorizacao`). Cobre só a pesquisa.  
**Depende de:** [[D-2026-12-19-LUMINARIS-EMPRESA]] (município) e [[D-2026-12-12-MODULOS-DE-PARCEIROS]] (MP-11, F-MP-7)  
**Lacunas:** `L-20261212-133533-e6e3` e a parte do repasse em `L-20261212-133535-8162`

## Pergunta principal

O parceiro entrega o código, cede todos os direitos (MP-11) e recebe um percentual do adicional pago. Isso é **cessão
definitiva de software**, **licença de uso** ou **prestação de serviço**? O que no contrato muda a resposta?

## O que já mudou desde a lacuna

A lacuna pergunta pela contribuição previdenciária no pagamento a **pessoa física**. O dono decidiu depois que o repasse
vai **só a PJ**, sem MEI (F-MP-7 b). Esse ponto deixa de travar o desenho atual e só volta se o F-MP-7 mudar.

## O que a pesquisa responde, para parceiro PJ

1. A natureza do pagamento, com a cessão escrita, o percentual variável e a perda do direito quando o módulo não é
   atualizado (MP-8).
2. O efeito de o parceiro também corrigir e manter o módulo: contrato e pagamento precisam ser separados?
3. ISS com a **Luminaris em São Paulo capital** e o parceiro em São Paulo ou em outra cidade: se incide, onde e quem
   recolhe.
4. Retenções federais sobre o pagamento, para parceiro do Simples e do regime regular.
5. O documento fiscal que o parceiro emite.

Ponto de partida: dossiê `repasse-dev-modulo-parceiro`, rodadas 1 e 2. Ele está fora do repositório, no histórico do
commit `22103e2bc`, e deixou o ISS sem pesquisa porque o município não estava definido.

## Pronto quando

- Há dossiê em `pesquisas-legais/` com norma citada, data de leitura e grau de certeza em cada resposta.
- As dúvidas que a norma não resolve viram perguntas curtas ao contador ou ao advogado.
- O dono decidiu se pede parecer. Nenhuma consulta sai antes disso.
