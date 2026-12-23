---
id: "D-DFE-DENIED-MOC"
tipo: "dado-externo"
dominio: "externo"
titulo: "Confirmar no MOC/contador: a NF-e/NFC-e denegada consome o número?"
estado: "done"
estado_detalhe: "23/12/2026: assinado pelo dono (chat com o Maestro: \"Assino, confirmado\"; transcrito por agente). Desfecho de 19/12/2026: a denegada consome o número."
autorizacao: "dono, questionário 25/11/2026 (lacuna 9b9d): \"manter DENIED consome número (inferência) + gate humano 'confirmar MOC/contador'\""
depende_de: []
ancora_sdd: "§III.2"
atualizado: "2026-12-23"
---
# D-DFE-DENIED-MOC — A denegada consome o número?

**Estado:** `done` — assinado pelo dono em 23/12/2026 (desfecho de 19/12/2026)  
**Autorização:** dono, questionário 25/11/2026 — manter a lógica atual (DENIED consome o número) como **inferência** e abrir este gate para confirmar  
**Depende de:** —  
**Desbloqueia:** retirar a palavra "assumido" de `inutilizacao.ts` (`STATUS_QUE_OCUPAM_NUMERO`) — ou inverter a lógica, se a confirmação for contrária

## O que está assumido

`STATUS_QUE_OCUPAM_NUMERO` ([`server/src/features/accounting/models/inutilizacao.ts`](../../../server/src/features/accounting/models/inutilizacao.ts)) inclui `DENIED`
(uso denegado, cStat 110/301/302): a nota denegada recebe protocolo e **consome** o número, logo o número dela não entra na
faixa de inutilização e conta na guarda da rej. 241. A transcrição do MOC 7.0 já no repo
(`docs/accounting/fontes-oficiais/TRANSCRICAO-MOC70-webservices-NFe-2026-10-29.md:266-267`) sustenta que a NF-e denegada recebe
número de protocolo e que a denegação é gravada; **não** diz que o número fica consumido nem que sai da inutilização — isso
segue inferência. Os cStat 301/302 como "uso denegado" também não constam dessa transcrição (só o 110). O acervo `ctresb/leis`
não traz "denegada". O texto mostrado ao operador é neutro (dono, 24/11); só a lógica assume o consumo.

## Pergunta para fechar

> Na NF-e/NFC-e com uso denegado (cStat 110, 301 ou 302), o número da nota fica consumido (não pode ser reutilizado nem
> inutilizado) como numa nota autorizada? Fonte: MOC 7.0 VG §5.1.6 / Tab. 5-4 ou orientação do contador.

## Segunda pergunta (dono, 25/11/2026: incluir no gate)

> Os cStat **301** e **302** são "uso denegado" (irregularidade do emitente / do destinatário), como o **110**? Fonte:
> Nota Técnica / MOC com a tabela de cStat da NF-e. Hoje só o 110 consta da transcrição do MOC no repo; 301/302 aparecem em
> `inutilizacao.ts:23` e `IFiscalDocumentRepository.ts:14` **sem fonte conferida**.

## Fontes oficiais levantadas pelo agente (19/12/2026; não fecham o gate)

**Pergunta 1 (o número fica consumido?): os textos sustentam que sim, para a nota denegada sob a regra antiga.**

- NF-e, [Ajuste SINIEF 07/05](https://www.confaz.fazenda.gov.br/legislacao/ajustes/2005/AJ_007_05), cláusula sétima, § 4º (revogado):
  "No caso do § 3º, não será possível sanar a irregularidade e solicitar nova Autorização de Uso da NF-e que contenha a mesma numeração."
- NFC-e, [Ajuste SINIEF 19/16](https://www.confaz.fazenda.gov.br/legislacao/ajustes/2016/AJ_019_16), cláusula oitava, § 4º: mesmo texto, para a NFC-e.
- Inutilização depois da contingência, redação antiga dos dois ajustes: pedir a da numeração das notas "que não foram autorizadas nem
  denegadas". A denegada ficava fora do pedido. Redação atual: "que não foram autorizadas".

**Pergunta 2 (301 e 302 eram uso denegado?): sim.** Nota Técnica 2024.001 v1.20 (agosto/2024), [Portal da NF-e](https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=kIiniiSkpKc%3D),
SHA-256 `fc5e648cac11ed84e1107f273893776af2b9cfa748a0a5332748100e82e05b86`:

- 301 era "Uso Denegado: Irregularidade fiscal do emitente" (regra 1C17-40, excluída).
- 302, 303 e 307 passaram de "Uso Denegado" a "Rejeição" (regras 5E17-40, 5E17-60 e 1C17-50).
- A irregularidade do emitente agora é 781, "Rejeição: Emissor não habilitado para emissão da NF-e/NFC-e" (regra 1C17-38, modelos 55 e 65).

**A denegação não existe mais em nota nova.** NFC-e: Ajuste SINIEF 10/23, efeitos desde 04/09/2023. NF-e: [Ajuste SINIEF 43/23](https://www.confaz.fazenda.gov.br/legislacao/ajustes/2023/ajuste-sinief-43-23),
efeitos desde 01/08/2024; a Nota Técnica entrou em produção em 16/09/2024. A pergunta 1 só importa para notas antigas.

## Como fechar (só o dono)

1. Conferir no MOC oficial (texto, não resumo) ou perguntar ao contador, citando a seção.
2. Colar abaixo a evidência literal e o desfecho (PASSOU/FALHOU/BLOQUEADO + a interpretação acima); assinar. **Gate sem assinatura é nulo** — o agente não preenche.
3. Confirmado → trocar "ASSUMIDO" pela citação conferida no comentário de `inutilizacao.ts`; contrário → tirar `DENIED` de
   `STATUS_QUE_OCUPAM_NUMERO` e ajustar `inutilizacao.test.ts:132`.

## Evidência

Fontes oficiais levantadas pelo agente em 19/12/2026 e apresentadas ao dono, transcritas na seção "Fontes oficiais levantadas pelo agente" acima: Ajuste SINIEF 07/05, cláusula sétima, § 4º; Ajuste SINIEF 19/16, cláusula oitava, § 4º; Nota Técnica 2024.001 v1.20 (cStat 301 e 302 como uso denegado).

## Desfecho

**Confirmado** pelo dono em 19/12/2026, no chat com o Maestro. Frase relatada pelo Maestro e transcrita pelo agente: "confirmo a denegada".

O que foi confirmado: o número de uma NF-e denegada no passado continua ocupado. Não se inutiliza nem se reaproveita.

Apoio, já transcrito acima em "Fontes oficiais": Ajuste SINIEF 07/05, cláusula sétima, § 4º; Ajuste SINIEF 19/16, cláusula oitava,
§ 4º; Nota Técnica 2024.001 v1.20 (cStat 301 e 302).

## Assinatura

Dono, 23/12/2026, chat com o Maestro: "Assino, confirmado". Transcrito por agente.
