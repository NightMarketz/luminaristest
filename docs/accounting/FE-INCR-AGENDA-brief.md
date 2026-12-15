# BRIEF — FE-INCR-AGENDA: agenda do BotAdmin copiada para o Luminaris

> Nó: `docs/plano/nos/FE-INCR-AGENDA.md` · origem do código: `carloskbonet/BotAdmin@02197fc4ef`, `my-app/features/agenda`.
> Sincronização: [`BE-INCR-BOTADMIN-SYNC`](BE-INCR-BOTADMIN-SYNC-brief.md). Sessão `sessao-planejamento`, 15/12/2026.
> **Sem `executa`.**

## TLDR (2 linhas)
O Luminaris passa a ter as mesmas telas de agenda do BotAdmin (dia, semana, mês e por profissional), lendo os dados daqui. Em
unidade ligada, marcar passa pelo BotAdmin. Risco principal: a recepção achar que marcou quando o BotAdmin não respondeu.

## 0. Formulário

- **Item:** cópia da agenda do BotAdmin em código.
- **Autorização:** dono, chat, 2026-12-15: "Vamos copiar a agenda do BotAdmin em código e sincronizar ambas" e "Em sistemas
  que tem o BotAdmin, ele não marca se o BotAdmin cair, caso mudemos isso mudaremos depois". Não é `executa`.
- **Insumos:** o código do BotAdmin no commit acima (só leitura); `D-2026-12-03-BOTADMIN-AGENDA`;
  `D-2026-12-03-BOTADMIN-FORKS`; `server/src/features/scheduling/**`; `PlanningView`.
- **Nós vizinhos:** `BOTADMIN-SYNC` (marcar em unidade ligada), `ESCALA-BASE` (quando a pessoa trabalha), `FE-INCR-ESCALA`
  (edita a escala; o encaixe dela veio para cá).

## 1. Fatos medidos (Luminaris `0fb95c716`, BotAdmin `02197fc4ef`)

| Fato | Onde |
|---|---|
| A agenda de lá não usa biblioteca de calendário: grades próprias em React e Tailwind | `my-app/package.json` e `features/agenda/components/calendar` de lá |
| Os 21 arquivos lidos para a cópia somam 3.449 linhas, sem testes | contagem no commit |
| Versões próximas: lá React 18 e Next 14; aqui React 19 e Next 15 | os dois `package.json` |
| Lá o texto está em português direto no código; aqui é i18n pt e en | `types.ts`, `AppointmentModal.tsx` de lá |
| A grade de lá desenha só das 7h às 21h | `display/calendarGrid.ts:10-11` de lá |
| Lá o horário livre é calculado na tela; aqui há `GET /api/scheduling/free-slots` | `availabilityRules.ts` de lá; `server/src/routes/scheduling.ts` |
| A agenda atual daqui lê a tabela de agendamentos inteira, sem filtro de período | `usePlanningData.ts` (`useTableData`), `dynamicTablesController.ts:82-98` |
| `GET /availability` atende um alvo por chamada e até 31 dias | `dtos/availability.ts` |
| Aqui o agendamento pode não ter profissional e pode ter cliente sem cadastro; lá os dois são obrigatórios | `AppointmentsModule.ts` × `types.ts` de lá |
| Aqui há 4 situações (`Scheduled`, `Completed`, `No-Show`, `Cancelled`); lá há 5, com pendente e confirmado | idem |
| `PlanningView` serve a qualquer tabela da categoria `planning`, não só agendamentos, e também ao widget do ERP | `pages/dashboard/index.tsx:192`, `ErpViewWidget.tsx:105` |
| Marcar, remarcar e cancelar em unidade ligada está planejado, sem código: fase D do BOTADMIN-SYNC | itens 28–33 de lá |

## 2. O que se copia e o que não se copia

| Parte do BotAdmin | Decisão | Motivo |
|---|---|---|
| Calendário: dia (coluna por profissional), semana, mês e painel do dia | **copia** | é a agenda |
| Por profissional: semana, vãos livres e painel | **copia** | responde "onde a Ana tem vaga?" |
| Janela de marcar e editar | **copia**, com os campos daqui | cliente sem cadastro, recurso e encaixe existem só aqui |
| Cores, legenda, agrupamento, datas no fuso da unidade | **copia** | são funções puras, com testes |
| Cadastro de serviços, profissionais, recursos e clientes | não copia | o Luminaris é quem manda nesses dados (03/12) |
| Editor de disponibilidade | não copia | quem trabalha quando vem da escala, no `FE-INCR-ESCALA` |
| Servidor da agenda (`server/src/features/agenda`) | não copia | unidade ligada usa o BotAdmin; a não ligada usa o `AvailabilityService` daqui |

## 3. Checklist binário

### PR-0 (servidor) — ler a agenda por período

0.1 [ ] `GET /api/scheduling/agenda?unitId&from&to` devolve, numa resposta, os agendamentos do período, com nomes de cliente,
     serviço, profissional e recurso, e os intervalos de trabalho de cada profissional da unidade.
0.2 [ ] A janela máxima é a de hoje, 31 dias (400 `RANGE_TOO_LARGE`). Entra quem começa antes e termina dentro do período.
0.3 [ ] A resposta traz o fuso da unidade e `provider: 'LOCAL' | 'BOTADMIN'`. Até a fase A do BOTADMIN-SYNC, só `LOCAL`.
0.4 [ ] Leitura pela mesma regra de acesso do `AvailabilityService`; unidade de outro dono dá 404.
0.5 [ ] Resposta em Zod `.strict()`, tipo gerado, openapi e snapshot de DTO.

### PR-1 — base copiada

1.1 [ ] `display/*` e `datetime` entram em `my-app/features/agenda/`, com os testes de lá. Cada arquivo copiado diz no topo a
     origem e o commit.
1.2 [ ] As cores passam a `neutral-*` e aos tokens daqui; `confirmed` e `pending` viram `Scheduled`.
1.3 [ ] A grade começa às 7h e termina às 21h, e cresce quando houver atendimento ou turno fora disso. Nada some da tela.
1.4 [ ] Nomes de dia e mês seguem o idioma escolhido.

### PR-2 — calendário: dia, semana e mês

2.1 [ ] A tela abre no mês, com Dia, Semana, Mês e "Hoje", na página "Agenda" do menu (F-AG-1 a), com seletor de unidade.
2.2 [ ] No Dia há uma coluna por profissional ativo, mais "Sem profissional" quando houver atendimento assim.
2.3 [ ] Na Semana, atendimentos que se cruzam viram um bloco com a contagem, e o clique abre o dia.
2.4 [ ] Cada troca de período faz uma chamada ao PR-0. Se falhar, a tela diz que falhou e não mostra o período anterior.
2.5 [ ] Cliente sem cadastro aparece pelo nome digitado.

### PR-3 — marcar, remarcar e encaixe

3.1 [ ] A janela de marcar usa os campos daqui: cliente ou nome avulso, serviço, profissional, recurso, início, fim e nota.
3.2 [ ] Escolher serviço e profissional mostra os horários livres de `GET /free-slots`. Dá para digitar outro horário.
3.3 [ ] 400 `OUTSIDE_AVAILABILITY` oferece "Marcar como encaixe", com motivo obrigatório. O selo "Encaixe" aparece no
     atendimento (itens 3.1 a 3.3 do `FE-INCR-ESCALA`, que vieram para cá).
3.4 [ ] Choque de profissional ou de recurso mostra o motivo e mantém o que foi digitado.
3.5 [ ] Atendido, Faltou e Cancelar seguem as transições de hoje; situação final não volta.
3.6 [ ] A janela só busca dados quando abre.

### PR-4 — por profissional

4.1 [ ] Escolhida a pessoa, a semana mostra atendimentos e vãos livres.
4.2 [ ] O painel diz de onde vem o horário: "Sem escala (sem restrição)" ou a escala vigente, com link para ela.
4.3 [ ] O painel lista os serviços que a pessoa faz. Nenhum serviço vira aviso, não lista vazia.

### PR-5 — unidade ligada ao BotAdmin (depende da fase D do BOTADMIN-SYNC)

5.1 [ ] Com `provider: 'BOTADMIN'`, marcar, remarcar e cancelar vão para `/api/integrations/botadmin/appointments`.
5.2 [ ] Com o BotAdmin fora do ar (503), nada é gravado. A tela diz "Não foi marcado: o BotAdmin não respondeu", mantém o que
     foi digitado e oferece "Tentar de novo", com o mesmo `clientRequestId`.
5.3 [ ] Não existe botão para marcar só no Luminaris.
5.4 [ ] O topo mostra a última sincronização e quantas pendências há.
5.5 [ ] Atendido e Faltou continuam na rota de hoje, mesmo com o BotAdmin fora do ar (F-IB-6).
5.6 [ ] Os horários livres vêm do BotAdmin, que manda nesse dado. Sem resposta, a lista mostra o erro, não os horários daqui.
5.7 [ ] O encaixe não aparece em unidade ligada.

### PR-6 — retirada da tela antiga

6.1 [ ] A tabela de agendamentos deixa de abrir no calendário antigo: existe uma agenda só.
6.2 [ ] As outras tabelas da categoria `planning`, o widget do ERP e a visão em tabela continuam como estão.
6.3 [ ] O FullCalendar fica, porque o calendário de reuniões do CRM usa.

## 4. Contratos e bordas

```ts
// GET /api/scheduling/agenda → 200
AgendaResponse = { timezone: string, provider: 'LOCAL'|'BOTADMIN',
  employees: { id, name, unrestricted: boolean, intervals: { startAt, endAt }[] }[],
  appointments: { id, startAt, endAt, status: 'Scheduled'|'Completed'|'No-Show'|'Cancelled',
    customer: { id: string|null, name: string }, service: { id, name }, employee: { id, name }|null,
    resource: { id, name }|null, notes: string|null, override: { reason: string }|null }[] }
```

| Borda | Resposta |
|---|---|
| Dado antigo | atendimento de profissional inativo aparece na coluna dele, marcada "inativo"; sem nome, mostra "Removido" |
| Repetição | unidade não ligada: o botão trava durante o envio, e o choque de horário barra o segundo. Ligada: `clientRequestId` |
| Concorrência | quem grava depois recebe o choque e a tela recarrega. Ligada: 409 por versão, vindo do BotAdmin |
| Uso errado | período acima de 31 dias, 400; unidade inexistente ou de outro dono, 404 |
| Quem pode | quem lê a unidade vê; marcar segue a permissão da tabela de agendamentos |
| Contagem e limite | 31 dias por chamada; não há corte silencioso de atendimentos |
| Efeito ao lado | o PR-0 só lê. Marcar em unidade ligada grava a cópia local pelo BOTADMIN-SYNC |
| Formato gravado | nenhum novo; a visão escolhida fica em `localStorage`, sem nome de cliente |

## 5. Forks — RATIFICADO em 15/12 ([`D-2026-12-15-TELAS-DP-ESCALA-OBRIGACOES`](../plano/decisoes/D-2026-12-15-TELAS-DP-ESCALA-OBRIGACOES.md))

### F-AG-1 — Onde fica a agenda — RATIFICADO (a)

| Caminho | Efeito |
|---|---|
| **(a) página "Agenda" no menu, com Calendário e Por profissional** | um clique para a recepção; a aba de agendamentos sai do Planejamento |
| (b) dentro do Planejamento, no lugar do calendário atual | sem item novo no menu; fica entre tabelas de configuração |

**Recomendação: (a).** A recepção usa a agenda o dia todo, e o BotAdmin também dá página própria a ela.

## 6. Escolhas de rotina

- Cópia com adaptação, não pacote compartilhado: os dados, os campos e o idioma são outros. Mudança feita lá depois do commit
  copiado não chega aqui sozinha.
- As telas entram antes da ligação com o BotAdmin: PR-1 a PR-4 servem à unidade não ligada, e o PR-5 acrescenta a ligada.
- Pendente × confirmado do BotAdmin não aparece aqui; os dois são "Agendado", como no item 21 do BOTADMIN-SYNC.

## Critérios de aceite (DoR)

- [ ] **Dado** 1.000 agendamentos no ano e 40 na semana, **quando** a semana abre, **então** há uma chamada e ela devolve 40.
      *Verificação:* integration
- [ ] **Dado** uma unidade de outro dono, **quando** se pede a agenda dela, **então** a resposta é 404. *Verificação:* integration
- [ ] **Dado** um atendimento às 22h30, **quando** o dia abre, **então** o bloco aparece na grade. *Verificação:* vitest
- [ ] **Dado** um horário fora da escala em unidade não ligada, **quando** o usuário marca sem motivo, **então** nada é
      reenviado; com motivo, o envio leva `availabilityOverride: true`. *Verificação:* vitest
- [ ] **Dado** uma unidade ligada e o BotAdmin fora do ar, **quando** o usuário marca, **então** a tela diz que não foi marcado,
      mantém o formulário e nenhuma linha é criada. *Verificação:* acceptance
- [ ] **Dado** esse mesmo caso, **quando** o usuário clica "Tentar de novo", **então** o `clientRequestId` é o mesmo.
      *Verificação:* vitest
- [ ] **Dado** um atendimento sem profissional, **quando** o dia abre, **então** ele aparece em "Sem profissional".
      *Verificação:* vitest
- [ ] Depois do PR-6, nenhum caminho abre agendamento no calendário antigo, e as outras tabelas abrem como antes.
      *Verificação:* vitest
- [ ] A página abre em build de produção, atrás de `withAuth`. *Verificação:* runbook-tela
- [ ] **Não funcional:** uma chamada por troca de período; o PR-0 responde um mês com 600 atendimentos e 20 profissionais em
      até 500 ms no teste de integração; cada PR tem até 15 arquivos e 800 linhas. *Verificação:* integration

## Fora de escopo

- Construir a sincronização: é o BOTADMIN-SYNC, fases 0 e A a E.
- Telas de ligar a conta, parear cadastros e resolver pendências (`L-20261203-140444-573a`, na caixa).
- Marcar com o BotAdmin fora do ar. O dono disse que, se mudar, muda depois.
- WhatsApp, lembrete e agendamento pelo próprio cliente: são do BotAdmin.
- Reuniões do CRM: ficam na tela delas e não ocupam horário aqui (dono, 15/12: "Não, separadas").

## 7. Fases

| PR | Itens | A revisão deve provar | Handoff |
|---|---|---|---|
| **PR-0** servidor | 0.1–0.5 | filtro de período; dono errado dá 404 | depois do contrato gerado |
| **PR-1** base | 1.1–1.4 | testes de lá passam aqui; nada fora da grade some | ao fechar o PR |
| **PR-2** calendário | 2.1–2.5 | uma chamada por período | depois do sign-off da tela |
| **PR-3** marcar | 3.1–3.6 | encaixe só com motivo; erro não perde o digitado | ao fechar o PR |
| **PR-4** por profissional | 4.1–4.3 | vãos vindos da escala | ao fechar o PR |
| **PR-5** ligada | 5.1–5.7 | BotAdmin fora do ar não grava nada | ao fechar o PR |
| **PR-6** retirada | 6.1–6.3 | uma agenda só; o resto do Planejamento intacto | fecha o nó |

O PR-2 pode passar de 800 linhas, porque as três grades somam cerca de 640 antes da adaptação e dos testes. Se passar, sai em
dois: Dia e painel; Semana e Mês. O PR-6 vem depois do PR-3 e não espera o PR-5.

## 8. Dependências de merge

- `FE-INCR-AGENDA PR-0` · antes do PR-2 · sem ele a tela volta a ler a tabela inteira.
- `BOTADMIN-SYNC fase A` · antes do PR-5 · sem ela não há `provider: 'BOTADMIN'`.
- `BOTADMIN-SYNC fase D` · antes do PR-5 · as rotas de marcar, remarcar e cancelar não existem.
- `BotAdmin: rota de horários livres para a integração` · antes do item 5.6 · o contrato atual não a tem (§11).
- `L-20261127-123337-cb9c` (na caixa) · antes do PR-3 · atendimento que já nasceu sobreposto, como o criado pela venda, não pode
  ser cancelado nem editado; a tela nova mostraria o erro sem saída.
- `FE-INCR-ESCALA PR-0` × `PR-0` daqui · em sequência · os dois mexem em `server/src/routes/scheduling.ts`.

## 9. Pendências de validação externa
Nenhuma. O repositório do BotAdmin é privado e não tem arquivo de licença; perguntado se o código pode ser copiado para o
Luminaris, o dono respondeu "Sim, pode copiar" (15/12).

## 10. Insumos ausentes
Nenhum para os PRs 0 a 4 e 6.

## 11. Achados fora de escopo
- O contrato do BOTADMIN-SYNC (§2.1 de lá) não tem consulta de horário livre, e o `PRE-ADR-INTEGRA-BOTADMIN` §2 diz que o
  BotAdmin é quem escreve esse dado. Falta incluir no pedido ao BotAdmin; o cálculo já existe lá em
  `server/src/features/agenda/engine/slots.ts`.

## Write-set
- **PR-0:** `server/src/features/scheduling/**`, `server/src/controllers/schedulingController.ts`,
  `server/src/routes/scheduling.ts`, `server/src/routes/docs/scheduling*.ts`, `my-app/types/contracts/scheduling/**`.
- **PR-1 a PR-5:** `my-app/features/agenda/**`, `my-app/pages/agenda/**`, `my-app/lib/services/agenda.service.ts`,
  `my-app/components/layout/Navbar.tsx`, `my-app/public/locales/{pt,en}/agenda.json`, `my-app/next-i18next.config.js`.
- **PR-6:** `my-app/features/dashboard/category-views/planning/**`.
- **Choke points:** `server/src/lib/factory.ts`, `server/public/openapi.json`, `dtoShapeSnapshot.test.ts`.
