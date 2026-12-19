---
id: "NFSE-MENSALIDADE"
tipo: "plataforma"
dominio: "fiscal"
titulo: "Nota fiscal da mensalidade: a Luminaris, como empresa, emite NFS-e ao assinante"
estado: "planned"
estado_detalhe: "19/12: nó aberto para dar destino à lacuna 60f3. Sem pesquisa, sem PRE-ADR, sem BRIEF, sem 'executa'"
depende_de: ["[[D-2026-12-19-LUMINARIS-EMPRESA]]", "[[MODULOS-DE-PARCEIROS]]", "[[NFSE-PAULISTANA]]?"]
autorizacao: "dono, 2026-12-19, pelo Sentinela: abrir o nó com revisão fiscal. Cobre só o registro; não cobre PRE-ADR, BRIEF nem código"
atualizado: "2026-12-19"
---
# NFSE-MENSALIDADE — a nota da assinatura

**Estado:** `planned` — 19/12: nó registrado; sem pesquisa, sem PRE-ADR, sem BRIEF, sem `executa`.  
**Autorização:** dono, 19/12/2026, pelo Sentinela (campo `autorizacao`). Cobre só o registro.  
**Depende de:** [[D-2026-12-19-LUMINARIS-EMPRESA]] e a fase E0 de [[MODULOS-DE-PARCEIROS]] (fatura); pontilhada:
[[NFSE-PAULISTANA]]  
**Lacuna:** `L-20261212-150531-60f3`. **Revisão:** fiscal, obrigatória em todo PR de código deste nó.

## Problema

A fase E0 cria a fatura da assinatura e cobra pelo Asaas. Ninguém emite a nota fiscal dessa receita. Os nós de NFS-e que
existem tratam da nota que o **cliente** emite, não da que a **Luminaris** emite.

## A responder antes do PRE-ADR

1. **Dado do dono:** regime tributário e inscrição municipal da empresa Luminaris. O município é São Paulo capital.
2. **Pesquisa:** código de serviço da assinatura, alíquota de ISS em São Paulo, sistema emissor que vale para o regime
   dela e tratamento de IBS/CBS em 2027.
3. **Quando emitir:** na fatura, no pagamento ou no fim do mês; e o que fazer com estorno, desconto e adicional de módulo.
4. **Caminho:** (a) emissão pelo Asaas, se ele oferecer e atender São Paulo, a confirmar na documentação; (b) a Luminaris
   como empresa dentro do próprio sistema, usando o emissor do produto; (c) emissão manual no começo.

Recomendação do Maestro, a ratificar: verificar (a) primeiro, com (c) como reserva para os primeiros clientes.

## Pronto quando (para abrir o PRE-ADR)

- As respostas 1 a 3 têm fonte; o caminho foi escolhido pelo dono.
- Está escrito o que acontece quando a nota é recusada e a fatura já foi paga.
