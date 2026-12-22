---
id: "D-2026-12-22-FECHAMENTO-ASSISTIDO-FORKS"
tipo: "decisao"
dominio: "contabil"
titulo: "FECHAMENTO-ASSISTIDO: F-FA-0..13 ratificados pelo dono na opção recomendada, depois de reconferidos no código de 22/12"
estado: "decided"
autorizacao: "dono, chat, 2026-12-22, questionário (AskUserQuestion), à pergunta 'O que faço com as decisões paradas desde 22/10?': 'Aceitar as recomendações, com reconferência (Recomendado)' (D-2026-12-22-LIDER-DE-MERCADO, PR #1731). Vale como ratificação de F-FA-0..13 na opção recomendada. Só documento: não é executa de nenhum BRIEF"
atualizado: "2026-12-22"
---
# D-2026-12-22-FECHAMENTO-ASSISTIDO-FORKS

**Estado:** `decided`. Os 14 forks do [PRE-ADR-FECHAMENTO-ASSISTIDO](../../adr/PRE-ADR-FECHAMENTO-ASSISTIDO.md) §5 ficam
ratificados na opção recomendada. **Não é `executa`:** nenhum código está autorizado.

**Fonte:** dono, chat, 22/12/2026, questionário. Pergunta: "O que faço com as decisões paradas desde 22/10?". Resposta:
"Aceitar as recomendações, com reconferência (Recomendado)". Texto da opção: "Vale como sua ratificação de F-VR e F-FA
na opção recomendada. Antes de gravar, reconfiro cada uma no código de hoje; a que não se sustentar volta a você,
sozinha." A resposta está gravada em `D-2026-12-22-LIDER-DE-MERCADO` (#1731), que também registra a **Q5 (a)**: "abrir o
ADR que separa 'cópia agendada revisada por pessoa' da [[R-motor-regras]]. É o F-FA-2."

**Reconferência:** feita pela sessão coordenadora em 22/12/2026, na `origin/main` = `32984b0c4`. Os 14 forks se
sustentam. Nenhum voltou ao dono. Os ajustes abaixo são de fato (caminho, citação, país na borda), não de escolha.

## Forks

| Fork | Pergunta | Opção ratificada | Ajuste da reconferência |
|---|---|---|---|
| F-FA-0 | Um nó ou quatro? | (a) um nó [[FECHAMENTO-ASSISTIDO]] | A citação `FILA-ORDEM.md:94` ficou velha; a fila do #1731 mantém o nó, na onda 4 |
| F-FA-1 | `RB-CONTABIL` neste PRE-ADR? | (a) não: PRE-ADR próprio | Nenhum |
| F-FA-2 | Provisões recorrentes × [[R-motor-regras]] | (a) ADR que põe a cópia agendada, revisada por pessoa, fora da rejeição | ADR: [ADR-PROVISAO-AGENDADA](../../adr/ADR-PROVISAO-AGENDADA.md). Nó: [[PROVISOES-AGENDADAS]]. O sistema não decide conta, valor nem condição; nada é postado sem pessoa |
| F-FA-3 | Trava da conta conferida | (a) conferência que perde a validade; sem trava nova | Nenhum. `postEntry` não muda |
| F-FA-4 | Conferir com diferença | (a) zero, ou com justificativa em texto, auditada | Nenhum. A pergunta 5 ao contador segue aberta; resposta "só zero" devolve o fork ao dono |
| F-FA-5 | Fontes de composição na v1 | (a) AR, AP, imobilizado e extrato; o resto, manual | Nenhum. Pergunta 3 ao contador segue aberta |
| F-FA-6 | Classificar os fatos do patrimônio líquido | (c) regra por origem e contrapartida, com override por partida | País na borda: tipos de fato, regra e override no centro; tradução para o J215 em `paises/br/` |
| F-FA-7 | Porte e escolha DLPA × DMPL | (a) derivar o porte da receita, com override do contador | País na borda: a regra (NBC TG 1001/1002, ITG 1000, Lei 6.404) mora em `paises/br/`; o centro pergunta a uma porta |
| F-FA-8 | J210/J215/J800 na ECD | (b) flag no export, desligado até o PVA do H1 | País na borda: os registros nascem em `paises/br/`, não em `lib/sped.ts` |
| F-FA-9 | Corpo da nota | (c) texto com variáveis e upload de `.rtf` | Caminho: `sanitizeRtfForSped` em `services/SpedGenerationService.ts:31,370` |
| F-FA-10 | Quem aprova nota e passa por cima do checklist | (a) só o contador ativo, com o fallback do dono | Caminho: `policies/AccountingPolicy.ts:256` |
| F-FA-11 | O que o checklist bloqueia | (c) bloqueia o `hardClose`, avisa no `softClose`, override com motivo | Caminho: `services/PeriodService.ts:21,126-159` (`HARD_CLOSED` é terminal) |
| F-FA-12 | Checks e modelos: código ou configuração? | (a) código, lista fechada, com liga/desliga por escopo | País na borda: registro, rodada e gate no centro; checks de tributo brasileiro e modelos da ITG 1000 em `paises/br/` |
| F-FA-13 | Id e fold | (a) manter `FECHAMENTO-ASSISTIDO`; nota no PR da ratificação | A nota nasceu neste PR, com `write_set` nos caminhos de hoje |

Os caminhos partem de `server/src/features/accounting/`. `paises/br/` é
`server/src/features/accounting/paises/br/` ([[PAIS-NA-BORDA]]).

## O que segue aberto (não é do dono decidir agora)

- **PVA do [[H1]]** (PRE-ADR §8): J210/J215 gerados, J800 "1:N" × "facultativo", "999" × "099". O flag do F-FA-8 fica
  desligado até lá.
- **Contador** (PRE-ADR §9): cinco perguntas. Quatro calibram texto e seed. A **pergunta 5** ("diferença justificada,
  ou só diferença zero?") é a escolha entre (a) e (b) do F-FA-4: se a resposta for "só zero", o F-FA-4 volta ao dono.
  Até lá vale (a), ratificada.
- **Situação "em vigor" das NBC no SRE do CFC** (PRE-ADR §8, item 4): não reconferida em 22/12.

## O que esta nota não é

- Não é `executa`. Cada nó ainda precisa do BRIEF e, depois, da frase do dono.
- Não reabre a [[R-motor-regras]]: condição, fórmula e lançamento postado por regra continuam rejeitados.
