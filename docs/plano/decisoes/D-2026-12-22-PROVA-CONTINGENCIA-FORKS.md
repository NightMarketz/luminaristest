---
id: "D-2026-12-22-PROVA-CONTINGENCIA-FORKS"
tipo: "decisao"
dominio: "fiscal"
titulo: "PROVA-CONTINGENCIA: F-PC-1..6 decididos pelo dono na opção (a); nascem os nós CONCILIACAO-QUATRO-VIAS e CONTINGENCIA-EMISSOR"
estado: "decided"
autorizacao: "dono, chat, 2026-12-22, 10º questionário (AskUserQuestion): 'Só se emite pelo Luminaris (Recomendado)' (F-PC-5) e 'Aceitar as 7 (Recomendado)' (F-PC-1, 2, 3, 4 e 6, itens 1 a 5 da pergunta). Só documento: não é executa de nenhum BRIEF"
atualizado: "2026-12-22"
---
# D-2026-12-22-PROVA-CONTINGENCIA-FORKS

**Estado:** `decided`. Os seis forks do [PRE-ADR-PROVA-CONTINGENCIA](../../adr/PRE-ADR-PROVA-CONTINGENCIA.md) §5 ficam
decididos na opção (a). **Não é `executa`:** nenhum código está autorizado.

**Fonte:** dono, chat, 22/12/2026, 10º questionário. Duas perguntas tocam este PRE-ADR.

1. Pergunta: "Conferência do mês em quatro pontas: o que há a receber, a contabilidade, as notas emitidas e a base do
   imposto. Uma venda sem nota é sempre pendência? Há salão que emite a nota no portal da prefeitura, fora do Luminaris,
   e aí todas as vendas apareceriam como pendência." Resposta: **"Só se emite pelo Luminaris (Recomendado)"**. Texto da
   opção: "Se a loja liga a emissão daquele tipo de nota, venda sem nota é pendência. Se não liga, a conferência fecha
   com três pontas e avisa que as notas não foram conferidas."
2. Pergunta: "Sete escolhas menores, com a minha recomendação: (1) a contingência de notas segue como item próprio, só
   com o que falta, porque a nota do consumidor já está coberta. (2) Se a SEFAZ cair, a NF-e usa o servidor reserva
   dela, que autoriza na hora; se o reserva também cair, a nota espera. (3) Na nota de serviço nacional não achei prazo
   oficial para regularizar; o sistema avisa em um dia útil e eu pergunto ao contador. (4) O aviso de prazo aparece na
   tela e vai por e-mail ao dono e a quem emite. (5) Cada conferência do mês fica gravada com data, para servir de
   prova. (6) Se a despesa mudar depois do rateio, o sistema avisa e a pessoa desfaz e refaz. (7) Relatórios do CRM e da
   contabilidade usam o mesmo cadastro, com permissão separada. Aceita?" Resposta: **"Aceitar as 7 (Recomendado)"**.
   Os itens 6 e 7 são de outro PRE-ADR (F-GE-2 e F-GE-3) e não entram aqui.

## Forks

| Fork | Pergunta | Opção decidida | Item da fala |
|---|---|---|---|
| F-PC-1 | O nó de contingência continua, com a NFC-e já coberta? | (a) continua, só com o que falta: [[CONTINGENCIA-EMISSOR]] | sete menores, item 1 |
| F-PC-2 | NF-e 55 com a SEFAZ fora | (a) só o ambiente de contingência da SEFAZ virtual (SVC); se ele também cair, a nota espera | sete menores, item 2 |
| F-PC-3 | NFS-e nacional sem prazo oficial achado | (a) aviso em um dia útil, como limite interno, e pergunta ao contador | sete menores, item 3 |
| F-PC-4 | Quem recebe o aviso de prazo | (a) tela e e-mail ao dono da conta e a quem emite | sete menores, item 4 |
| F-PC-5 | Venda sem nota é sempre pendência? | (a) só na unidade que emite aquele tipo pelo Luminaris; senão, três pontas e aviso | pergunta própria |
| F-PC-6 | Conciliação gravada ou calculada? | (a) gravada, com data, como retrato imutável: [[CONCILIACAO-QUATRO-VIAS]] | sete menores, item 5 |

## O que segue aberto (não é do dono decidir agora)

- **Contador:** "Qual documento técnico da NFS-e nacional define o recibo do art. 136, parágrafo único, do Decreto
  12.955/2026 e o prazo para transmitir a DPS depois da contingência? Na falta de prazo nacional, vale o do município?"
  O que muda com cada resposta está no PRE-ADR §7. Se a resposta for "vale o do município", o desenho da etapa C-3 muda
  e o F-PC-3 volta ao dono.
- **Lei, sem dúvida:** NFC-e, primeiro dia útil seguinte (Aj. SINIEF 19/16 cl. 11ª); NF-e 55, contingência facultativa
  (Aj. SINIEF 07/05 cl. 11ª); RPS de São Paulo, 10º dia (Decreto municipal 53.151/2012, art. 92). Dossiê:
  `pesquisas-legais/contingencia-emissor-nfe-nfse/relatorio.md`.

## O que esta nota não é

- Não é `executa`. Cada nó ainda precisa do BRIEF e, depois, da frase do dono.
- Não muda a contingência da NFC-e que já está em `main`, nem a decisão de 13/10 de deixar o EPEC fora.
