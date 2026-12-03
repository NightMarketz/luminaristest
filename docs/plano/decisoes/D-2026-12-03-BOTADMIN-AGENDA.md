---
id: "D-2026-12-03-BOTADMIN-AGENDA"
tipo: "decisao"
dominio: "plataforma"
titulo: "BotAdmin faz o WhatsApp e gerencia a agenda; agendas sincronizadas; o Luminaris envia as demais informações"
estado: "decided"
autorizacao: "dono, chat, 2026-12-03: \"Sincroniza as agendas, mas quem gerencia é o BotAdmin, de resto é o Luminaris que manda as informações\""
atualizado: "2026-12-03"
---
# D-2026-12-03-BOTADMIN-AGENDA — BotAdmin gerencia a agenda, o Luminaris fornece os dados

**Estado:** `decided`  
**Autorização:** dono, chat, 2026-12-03 (as duas falas abaixo)  
**Depende de:** —  
**Desbloqueia:** [[BOTADMIN-SYNC]] (planejado em 03/12; implementar exige "executa" do dono)  
**Lacuna:** `L-20261203-133547-9540`

## Decisão

Nas palavras do dono:

1. "Quem vai automatizar o whatsapp e fazer os agendamentos pro Luminaris vai ser nosso outro projeto, o Luminaris é
   cliente dele" (repositório `carloskbonet/BotAdmin`).
2. "Sincroniza as agendas, mas quem gerencia é o BotAdmin, de resto é o Luminaris que manda as informações".

## Leitura da sessão (grau: inferido)

| Dado | Quem manda | Direção |
|---|---|---|
| Agendamento (criar, remarcar, cancelar, conflito) | BotAdmin | BotAdmin → cópia sincronizada no Luminaris |
| Serviços, preços, profissionais, escala, recursos e demais cadastros | Luminaris | Luminaris → BotAdmin |
| Conversa, WhatsApp, atendimento ao cliente | BotAdmin | — |

O Luminaris não constrói agendamento online nem lembrete/WhatsApp próprios.

## O que esta decisão NÃO fecha

Cada item é pergunta do BRIEF da integração; nenhum é escolha de rotina sem passar por lá.

**Decididos depois, no mesmo dia:** os itens abaixo viraram os forks de [[D-2026-12-03-BOTADMIN-FORKS]]. Nessa cédula o
dono corrigiu o vocabulário: *escala* é do departamento pessoal; o horário livre e a marcação para cliente são do
BotAdmin. A tabela acima e o texto abaixo ficam como foram escritos.

- Recepção que marca ou altera **pela tela do Luminaris**: pede ao BotAdmin e espera a resposta, ou grava local e
  sincroniza depois. E o que acontece com o BotAdmin fora do ar.
- Cliente que chega pelo WhatsApp: o cadastro nasce no BotAdmin e como entra no Luminaris.
- Quem escreve `Completed` / `No-Show`: a finalização da venda exige esse status
  (`rules/plugins/sales/appointmentSync.ts`).
- Unidades: o modelo do BotAdmin não tem filial.
- Edição de serviço e equipe pela tela do BotAdmin em conta ligada ao Luminaris: bloqueada ou não.
- Porta máquina a máquina, transporte (aviso ou consulta), idempotência e reconciliação. Em 03/12 o BotAdmin só aceita
  cookie de sessão em `/api` (`server/src/middleware/auth.ts` dele) e o Luminaris não tem chave de API geral.
- **ESCALA-BASE:** a escala com origem no Luminaris é leitura da sessão (grau: inferido; a ordem do dono de 26/11 pôs a
  escala num módulo base que alimenta a agenda e o DP). Se o bloqueio na agenda e o cálculo de horário livre do
  Luminaris (PRs 1432 e 1443, abertos em 03/12) continuam, encolhem ou saem. Esta decisão não pausa nem fecha PR.
- **Restrição que pesa nesse item (inferido):** um horário aceito pelo BotAdmin chega ao Luminaris como linha do preset
  de agendamentos, onde `noOverlap`, `immutableAfter` e o bloqueio por escala (PR 1432) podem recusá-la, e as duas
  agendas divergem. Se o BotAdmin gerencia, essas checagens não podem vetar a linha sincronizada. O defeito já na caixa
  de `noOverlap` contar agendamento cancelado passa a impedir a sincronização: o BotAdmin libera o horário, o Luminaris
  não.

## Correção de 2026-12-03 (mesma sessão, depois de ler o código)

O item "Restrição que pesa nesse item" acima estava grande demais. Verificado: escrita **de sistema** pula `noOverlap`,
`immutableAfter` e `lifecycle` (`DynamicTableService.ts`), e o gate de escala do PR 1432 sai quando `ctx.isSystem`
(`origin/escala-base/pr-3`, `AppointmentsPlugin.assertWithinAvailability`). Se a cópia gravar como sistema, esses não a
recusam, e o defeito do `noOverlap` com cancelado não impede a sincronização. O que ainda recusa na `main` é a checagem
antiga de `workSchedule`. O desenho é o fork F-IB-7 do
[`PRE-ADR-INTEGRA-BOTADMIN`](../../adr/PRE-ADR-INTEGRA-BOTADMIN.md); o nó é [[BOTADMIN-SYNC]].

## Restrição que continua valendo

A integração fica em controller/rota/serviço de integração, nunca no motor de plugins da DynamicTable
(`.claude/skills/_ARCHITECTURE-CONTRACT.md` §2.1).

## Textos do plano que passam a ser lidos com esta decisão

Não foram reescritos aqui: `destino/` §05, §06, §16 (passo 1) e §18 (onda 3, WhatsApp);
`docs/mercado/COMPARATIVO-2026-10.md` B1, B2 e §5.2 opção (b); `PRE-ADR-VENDA-RECEBIVEL` F-VR-12.
