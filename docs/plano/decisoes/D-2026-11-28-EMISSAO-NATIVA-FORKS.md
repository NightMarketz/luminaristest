---
id: "D-2026-11-28-EMISSAO-NATIVA-FORKS"
tipo: "decisao"
dominio: "fiscal"
titulo: "Emissão nativa com o A1 no servidor: assinador no caixa estacionado, 1º lançamento só pelo servidor e sete forks do BRIEF na recomendação; homologação de NF-e/NFC-e pode rodar antes do parecer, com três travas"
estado: "decided"
autorizacao: "dono, questionário (AskUserQuestion), 2026-11-28, sessão de planejamento do PR 1457: F-NE-1 → \"Estacionar (Recomendado)\"; F-NE-5 → \"Lança pelo servidor (Recomendado)\"; demais forks → \"Ratifico as sete (Recomendado)\"; F-NE-2, depois da pesquisa de concorrentes → \"Testa antes (Recomendado)\". Não é 'executa' de nada nem autoriza merge"
atualizado: "2026-12-01"
---
# D-2026-11-28-EMISSAO-NATIVA-FORKS

**Estado:** `decided`. **Não é `executa`** (ORCH-006) e não autoriza merge.
**BRIEF:** [`BE-INCR-EMISSAO-NATIVA-A1-brief.md`](../../accounting/BE-INCR-EMISSAO-NATIVA-A1-brief.md) §8.

## Decidido

| Fork | Resposta | Efeito |
|---|---|---|
| F-NE-1 (substitui o F-R3-0 do #1453) | (a) estacionar o assinador no caixa | **As fases A, B e D do replanejamento do AL-PR-3 não começam**, apesar do `executa` de 07/11 da EMENDA-4. Só a Fase C pode andar (depende do F-R3-5). #1146 e #1354 ficam abertos, sem trabalho. Os BRIEFs do assinador seguem como caminho do cliente com A3 |
| F-NE-5 loja sem internet | (a) 1º lançamento só pelo servidor | A NFC-e off-line no caixa (F-AL-4 b, 30/10) vira etapa posterior, com o componente do caixa. Até lá, a loja precisa de internet de reserva ou de outro emissor |
| F-NE-3 `cAtivSN` | (a) por produto, no satélite fiscal BR | EN-21 |
| F-NE-4 XSD | (b) em teste e depois antes do envio | EN-15, EN-16 |
| F-NE-6 cadeia do .pfx | (a) guardar já | EN-2 |
| F-NE-7 registro de uso do A1 | (a) impressão digital na tentativa + evento estruturado | EN-3 |
| F-NE-8 regime regular do IBS/CBS no Simples | (a) a empresa declara; sem declaração, faltante | EN-22 |
| F-NE-9 NFS-e nativa | (a) desarquivar o `BE-INCR-DFE-ADN-EMISSOR` com a guarda | Fase 4; os F-ADN são reconferidos no BRIEF dela |
| `60bc` transporte por unidade | desenho por unidade, porta habilitada e recusa no pré-voo | EN-6, EN-7, EN-9 |

**Letra do F-R3-0:** no #1453, (a) era *seguir* com o assinador e (b) *esperar*. O F-NE-1 (a) daqui (*estacionar*)
corresponde ao **ramo (b) do F-R3-0**, mais forte (espera um cliente com A3, não só o replanejamento), **e não ao (a)**.
Os F-R3-1..6 seguem sem resposta.

## F-NE-2 (b) — homologação antes do parecer

Na 1ª rodada o dono pediu *"Pesquise os concorrentes pra decidir"* (evidência no §8.1 do BRIEF). Na 2ª: **"Testa antes"**.

**Vale só para a homologação (`tpAmb=2`) de NF-e e NFC-e**, com três travas:

1. **autorização escrita** do responsável pelo certificado **antes** do envio do arquivo (pré-condição do runbook);
2. certificado **apagado ao fim do teste** (`DELETE`, que zera o ciphertext; passo do runbook);
3. **produção travada** até o parecer arquivado (EN-10, no código).

O parecer (L-ADN-5) é pedido já. **Muda a leitura** do item 3 de [[D-2026-11-22-GUARDA-A1-TODOS-OS-USOS]] só neste ponto:
produção, Integra Contador e NFS-e continuam esperando o parecer.

## Segue aberto

- **F-NE-10** (`Fm-s/open-nfse`): decide-se no BRIEF da Fase 4.

## Pedido de 01/12/2026 (registro; não ratifica nada)

Dono, no chat desta sessão, literal: *"Além disso, compare com os emissores reais que já existem, vamos deixar tudo
identico a eles já que o A1 não vem agora, tem mais algo que dê pra fazer?"*

Efeito registrado: o certificado A1 não vem agora (não foi dito qual certificado, por quanto tempo, nem se muda o
parecer) e o alvo de comportamento é o dos emissores reais. A comparação está em
[`COMPARACAO-EMISSORES-2026-12-01`](../../accounting/COMPARACAO-EMISSORES-2026-12-01.md). **Não é `executa`** e não
reabre o F-MCE-1.
