---
id: "COBRANCA-CANAL"
tipo: "plataforma"
dominio: "plataforma"
titulo: "Estudo: canal (e-mail ou WhatsApp) e provedor para os avisos que a Luminaris manda aos assinantes e parceiros"
estado: "planned"
estado_detalhe: "19/12: nó de estudo aberto a pedido do dono. Sem PRE-ADR, sem BRIEF, sem 'executa'"
depende_de: ["[[D-2026-12-19-LUMINARIS-EMPRESA]]"]
autorizacao: "dono, 2026-12-19, pelo Sentinela: quer um estudo do melhor canal (e-mail x WhatsApp) e do provedor. Cobre só o estudo e o registro; não cobre PRE-ADR, BRIEF nem código"
atualizado: "2026-12-19"
---
# COBRANCA-CANAL — como a Luminaris avisa quem paga

**Estado:** `planned` — 19/12: nó de estudo aberto; sem PRE-ADR, sem BRIEF, sem `executa`.  
**Autorização:** dono, 19/12/2026, pelo Sentinela (campo `autorizacao`). Cobre só o estudo.  
**Depende de:** [[D-2026-12-19-LUMINARIS-EMPRESA]]  
**Lacuna:** `L-20261212-150532-4a9e`. O nó de feature só nasce depois deste estudo.

## Por que não é o mesmo que o e-mail do cliente

[[EMAIL-CONECTORES]] trata do cliente escrevendo aos contatos dele, pela caixa dele. Aqui quem manda é a **Luminaris**:

- aviso de fatura a vencer, vencida e de passagem para só leitura ([[MODULOS-DE-PARCEIROS]], F-MP-11);
- alerta de módulo com defeito, ao parceiro e ao dono (F-MP-2).

Hoje os dois ficam só no painel: o servidor não envia nada para fora.

## O que o estudo responde

1. **Canal:** e-mail, WhatsApp ou os dois, e qual serve a cada aviso. Comparar entrega, custo por aviso, prova de envio e
   o que acontece quando a mensagem não chega.
2. **O provedor de cobrança já avisa?** A cobrança sai pelo Asaas (MP-3). Conferir na documentação dele quais avisos
   envia, por qual canal e a que custo, antes de propor envio próprio.
3. **Provedor de e-mail**, se preciso: comparar pelo menos três. O Resend recusa as cláusulas-padrão da ANPD
   ([dossiê](../../../pesquisas-legais/landing-resend-transferencia-internacional/relatorio.md)).
4. **WhatsApp:** conta oficial, modelos de mensagem, consentimento e custo. O WhatsApp dos **clientes** é do BotAdmin
   (dono, 03/12); o estudo propõe se o da Luminaris também passa por ele.
5. **LGPD:** dados que saem, para qual país e com qual contrato.

## Pronto quando

- Há uma tabela comparando as opções, com fonte oficial e data de leitura em cada linha.
- Há uma recomendação para cada tipo de aviso, com custo mensal estimado e a conta à vista.
- O dono escolheu canal e provedor. Só então abre o nó de feature.

## Fora deste nó

Código, conta em provedor, mensagem de teste a pessoa real e campanha de marketing.
