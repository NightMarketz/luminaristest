# PRE-ADR-INTEGRA-BOTADMIN — como o Luminaris e o BotAdmin se ligam

- **Data:** 2026-12-03
- **Status:** **Accepted 2026-12-03** — forks F-IB-1..17 **DECIDIDOS** pelo dono em questionário (§3; cédula
  [`D-2026-12-03-BOTADMIN-FORKS`](../plano/decisoes/D-2026-12-03-BOTADMIN-FORKS.md)). Não autoriza código: cada PR do
  BRIEF pede o "executa".
- **Autorização:** dono, chat, 2026-12-03: *"Além disso já planeja como ambos serão sincronizados e como será essa
  interação, como deixar ambos bem conectados? Via mcp?"*. Cobre **planejamento** (este PRE-ADR, o BRIEF e o nó).
- **Fato consumado:** [`D-2026-12-03-BOTADMIN-AGENDA`](../plano/decisoes/D-2026-12-03-BOTADMIN-AGENDA.md): *"Sincroniza
  as agendas, mas quem gerencia é o BotAdmin, de resto é o Luminaris que manda as informações"*.
- **BRIEF:** [`BE-INCR-BOTADMIN-SYNC`](../accounting/BE-INCR-BOTADMIN-SYNC-brief.md).
- **BotAdmin lido em:** `carloskbonet/BotAdmin@02197fc4ef` (somente leitura; nada foi alterado lá).

## 1. MCP

**Não usar MCP para sincronizar.** MCP é o protocolo para um modelo descobrir e escolher ferramentas durante uma
conversa. A sincronização precisa rodar sem modelo nenhum no caminho, com repetição segura, ordem, cursor e
reconciliação; isso é contrato de API comum (grau: inferido, conhecimento geral do protocolo).

- Nenhum dos dois projetos usa MCP hoje (`server/package.json` e `my-app/package.json` daqui, `server/package.json` de
  lá) — verificado.
- O bot do BotAdmin já tem ferramentas próprias em processo (`agenda/scheduling/SchedulingTools.ts`:
  `lookup_customer`, `list_services`, `get_availability`, `book_appointment`, `cancel_appointment`,
  `reschedule_appointment`) sobre a abstração `lib/llm/ILLMProvider.ts` — verificado.
- Onde MCP pode servir **depois**: um agente perguntando ao Luminaris algo que não é replicado (ex.: saldo de pacote do
  cliente). Mesmo aí uma ferramenta própria do bot chamando a API resolve. Fora deste incremento.

## 2. Desenho decidido

```
              serviços, preços, profissionais e dias de trabalho, clientes, atendido/faltou
  LUMINARIS  ──────────────────────────────────────────────────────────────▶  BOTADMIN
             comandos de agenda feitos na tela do Luminaris                   (dono da agenda,
             busca de mudanças por cursor                                      marca para o cliente,
             ◀── aviso assinado "há mudança", sem dados ──────────────────     WhatsApp, bot)
```

Um escritor por dado:

| Dado | Escritor | Cópia |
|---|---|---|
| Serviço, preço, profissional | Luminaris | BotAdmin (edição travada enquanto ligado) |
| Quando o profissional trabalha (vem da escala do DP) | Luminaris | BotAdmin |
| Horário livre, marcação, remarcação, cancelamento | BotAdmin | Luminaris |
| Atendido / faltou | Luminaris | BotAdmin |
| Cliente da unidade: nome e telefone | Luminaris | BotAdmin |
| Documento, e-mail e endereço do cadastro | Luminaris | não vão |
| Conversa e canal do cliente | BotAdmin | — |

**Vocabulário:** *escala* é do departamento pessoal; *horário livre* e marcação para cliente são do BotAdmin.

## 3. Forks

Cada um: caminhos, o que a sessão recomendou e a **decisão** (palavras do dono na cédula).

### F-IB-1 — Transporte
- (a) API REST do BotAdmin; o Luminaris inicia as duas direções e busca mudanças por cursor (~60 s) e ao abrir a agenda.
- (b) (a) mais um aviso assinado do BotAdmin ("há mudança") para encurtar o atraso.
- (c) BotAdmin empurra cada evento. (d) MCP. (e) Banco compartilhado.
- Recomendado: (a), com (b) depois. **Decidido: (b), o aviso entra na v1.** O aviso não carrega dado e só dispara a
  busca; a busca periódica continua, então aviso perdido não perde mudança.

### F-IB-2 — Marcar, remarcar, cancelar pela tela do Luminaris
- (a) Comando na hora para o BotAdmin; a cópia local nasce da resposta. (b) Grava local e envia depois.
- **Decidido: (a).** Custo: sem BotAdmin, a recepção não marca.

### F-IB-3 — Unidades
- (a) Uma conta do BotAdmin por unidade. (b) O BotAdmin ganha filial antes de ligar.
- **Decidido: (a).** O BotAdmin tem uma agenda e um fuso por conta (verificado). O contrato leva a unidade desde a v1.

### F-IB-4 — Cliente que nasce no WhatsApp
- Caminhos perguntados: casar só por telefone; criar o cadastro sozinho; conferir mais informações.
- Recomendado: casar por telefone, sem criar sozinho. **Decidido: conferir telefone, nome e documento (CPF/CNPJ); sem
  documento, e-mail. Quando nada bate: cliente avulso e pendência.** Cliente que já tem chave externa não passa pela
  conferência — e a base enviada (F-IB-5) volta com chave, então a regra alcança só quem chega sem ela (inferido). O BotAdmin hoje não guarda documento nem e-mail (verificado, `model Customer`): é pedido novo para lá.

### F-IB-5 — Quais clientes o Luminaris manda
- (a) Só o cliente agendado pelo Luminaris. (b) Base inteira.
- Recomendado: (a). **Decidido: (b), base inteira, só nome e telefone, e cada conta recebe os clientes que têm aquela
  unidade como principal** (`mainUnitId`); sem unidade principal, não vai.
- Custo: muito mais dado pessoal trafegando; a pesquisa de LGPD passa a barrar o envio.

### F-IB-6 — Quem grava "atendido" / "faltou"
- (a) O Luminaris grava na hora e o sincronizador envia. (b) Comando na hora.
- **Decidido: (a).** É a exceção a "o BotAdmin gerencia": só os dois desfechos. Se o BotAdmin cancelou no meio, vira
  pendência.

### F-IB-7 — A cópia contra as regras locais
Lido no código (verificado): escrita de sistema já pula `noOverlap`, `immutableAfter`, `lifecycle` e `readOnly`
(`DynamicTableService.ts`), e o gate do PR 1432 também sai nela (`assertWithinAvailability`,
`AppointmentsPlugin.ts:118` em `@2e85173e6`), que já não tem a checagem antiga de `workSchedule`.
- (a) Mesma agenda: campos só leitura `externalSource`/`externalId` no agendamento e `agendaProvider` na unidade; o
  plugin, em unidade ligada, recusa criar e alterar por usuário, menos atendido/faltou, e recusa apagar para qualquer
  origem. Sem mexer no `DynamicTableService`. (b) Tabela própria. (c) Nada muda.
- **Decidido: (a).**

### F-IB-8 — Onde ficam ligação, mapeamento de ids, cursor e pendências
- (a) Tabelas Prisma de infraestrutura. (b) DynamicTable.
- **Decidido: (a).**

### F-IB-9 — De onde o BotAdmin sabe quando o profissional trabalha (lacuna `L-20261203-134403-acf0`)
- (a) O Luminaris informa os dias e horários de trabalho, já com folgas e férias vindas da escala; o BotAdmin calcula o
  horário livre e marca. (b) Cadastra só no BotAdmin.
- **Decidido: (a).** A integração espera a escala (PRs 1432 e 1443) entrar na `main`; não se constrói envio a partir do
  `workSchedule` antigo, que o PR 1432 migra. O bloqueio na agenda e o "horário livre" do Luminaris seguem para unidade
  **sem** ligação. Nenhum fork F-ESC reabre.
- Custo: a janela de datas anda todo dia; se a sincronização parar, as datas novas caem no horário da conta e o bot pode
  oferecer folga. Contenção: enviar o horizonte + 14 dias e mostrar o atraso.

### F-IB-10 — Editar no BotAdmin o que vem do Luminaris
- (a) Travado lá. (b) Editável e sobrescrito. (c) Mão dupla.
- **Decidido: travar no BotAdmin enquanto a conta estiver ligada ao Luminaris.** Leitura (inferido): vale para criar e
  editar serviço e profissional, e para nome e telefone de cliente sincronizado; queda de rede não destrava; desligar
  destrava.

### F-IB-11 — Primeira ligação com dados dos dois lados
- (a) Pareamento assistido; nada é enviado antes de concluído. (b) Exigir conta vazia.
- **Decidido: (a).**

### F-IB-12 — Agendamento automático criado pela venda
A venda cria agendamento direto no repositório (`sales/appointmentSync.ts`); o F-ESC-16, já ratificado, o faz virar
encaixe `AUTO_FROM_SALE` quando não houver horário.
- (a) O sincronizador adota a linha e a cria no BotAdmin como encaixe. (b) Exigir agendamento antes da venda.
- **Decidido: (a).**
- Depois, lendo o BotAdmin: `allowOverbook` não cobre choque do profissional nem passado. A decisão fica; o meio é o
  F-IB-15, e o cancelamento pela venda é o F-IB-16.

### F-IB-13 — Quais serviços cada unidade ligada recebe
- (a) Todos os serviços ativos; profissionais, só os da unidade. (b) Só serviços com profissional na unidade.
- **Decidido: (a).**

### F-IB-14 — Marcar daqui um cliente de outra unidade ou sem unidade principal
- (a) Envia nome e telefone à conta na marcação, sem passar a atualizá-lo. (b) Marca como avulso: nome e contato sem
  chave. (c) Recusa até trocar a unidade principal.
- Recomendado: (b). **Decidido: (b).** A cópia local guarda o cliente escolhido; o BotAdmin pode abrir registro próprio.

### F-IB-15 — O BotAdmin recusa o agendamento criado pela venda
- (a) Encaixe de integração no BotAdmin; sem profissional habilitado fica só local, com pendência; venda sem cadastro usa
  um avulso único por conta. (b) Nada muda lá. (c) Reabrir o F-IB-12.
- Recomendado: (a). **Decidido: (a).** Custo: o encaixe ocupa a hora do profissional para o bot.

### F-IB-16 — Cancelar ou devolver a venda
A venda cancela o agendamento local por escrita de sistema (`cancelLinkedAppointmentsIfScheduled`).
- (a) Envia o cancelamento só do que nasceu da venda; o resto vira pendência. (b) Envia todos. (c) Em unidade ligada a
  venda não cancela.
- Recomendado: (a). **Decidido: (a).** No que não nasceu da venda, a cópia local fica cancelada até a pendência
  fechar ("Manter cancelada").

### F-IB-17 — Serviço ou profissional só do BotAdmin, sem par
- (a) Sem chave, só se permite inativar. (b) Trava tudo e o pareamento exige tudo pareado ou inativo. (c) Fica livre.
- Recomendado: (a). **Decidido: (a).**

## 4. Fora deste PRE-ADR
Conciliação de pagamento pelo WhatsApp, campanhas, MCP para consulta, filial no BotAdmin, recursos (sala/equipamento) e a
tela (FE).
