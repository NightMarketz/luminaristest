# BRIEF — FE-INCR-ESCALA: tela da escala

> Nó: `docs/plano/nos/FE-INCR-ESCALA.md` · servidor: [`BE-INCR-ESCALA-BASE-brief.md`](BE-INCR-ESCALA-BASE-brief.md) (nó
> `ESCALA-BASE`, PR-0..3 na `main`). Sessão `sessao-planejamento`, 15/12/2026. **Sem `executa`.**

## TLDR (2 linhas)
A escala já funciona no servidor, mas só se edita pela tabela genérica, uma linha por turno. Este BRIEF entrega a grade da
escala e as exceções. Risco principal: salvar escala pela metade, porque hoje cada turno é uma chamada.

## 0. Formulário

- **Item:** FE da escala, previsto em `BE-INCR-ESCALA-BASE-brief.md:9` e `:495` ("a abrir").
- **Autorização:** dono, chat, 2026-12-15: "Sim, as telas", em resposta a "Começo planejando as telas que faltam?". Cobre
  o BRIEF e o nó. Não ratifica fork e não é `executa`.
- **Insumos:** `D-2026-11-26-ESCALA-BASE-FORKS` (F-ESC-1..19), `D-2026-12-03-BOTADMIN-AGENDA` e
  `D-2026-12-03-BOTADMIN-FORKS` (F-IB-2, 7 e 9), `my-app/CLAUDE.md`.
- **Nós vizinhos:** consome `ESCALA-BASE`; divide a página com `FE-INCR-DP`; `BOTADMIN-SYNC` lê a mesma escala.
- **Vocabulário (dono, 03/12):** *escala* é quando a pessoa trabalha. *Horário livre* é o que se oferece ao cliente, e em
  unidade ligada ao BotAdmin é dele. A tela não usa um nome pelo outro.

## 1. Fatos medidos (`0fb95c716`)

| Fato | Onde |
|---|---|
| Leitura pronta: `GET /api/scheduling/availability` e `/free-slots`, janela de até 31 dias (400 `RANGE_TOO_LARGE`) | `server/src/routes/scheduling.ts` |
| `unrestricted: true` = alvo sem padrão vivo, ou seja, sem restrição (F-ESC-15) | `server/src/features/scheduling/dtos/availability.ts` |
| Não há rota de escrita da escala: só a genérica do motor, uma linha por chamada | `server/src/routes/scheduling.ts` (2 GETs) |
| O motor compõe escrita atômica: `createTableData` e `updateTableData` aceitam `options.tx`; o CRM já usa | `DynamicTableService.ts:647`, `:763`; `CrmPipelineService.ts:211` |
| `deleteTableData` abre a própria transação e **não** aceita `tx` | `DynamicTableService.ts:922` |
| Turno: `dayOfCycle`, `startMinute` (0–1439, hora da unidade), `durationMinutes` (1–1440, pode virar a noite) | `my-app/types/contracts/scheduling/rows.gen.ts` |
| Encurtar o ciclo com turno além dele dá 400 | `SchedulesPlugin.ts:58` |
| Exceção `HR` não se edita nem se apaga; `HOLIDAY_CALENDAR` se apaga e não se edita | `SchedulesPlugin.ts:87-99` |
| O encaixe sem motivo dá 400 `OVERRIDE_REASON_REQUIRED`; fora da escala dá 400 `OUTSIDE_AVAILABILITY` | `AppointmentsPlugin.ts` |
| O cadastro de pessoas ainda mostra o editor antigo (`workSchedule`), campo que o servidor não lê mais | `PeopleWizardModal.tsx:270-276`, `DynamicForm.tsx:301` |
| O FE não chama `/api/scheduling/*` em lugar nenhum | busca em `my-app/` |

## 2. Checklist binário

### PR-0 (servidor) — salvar a escala inteira de uma vez (F-FE-ESC-1)

0.1 [ ] `POST /api/scheduling/schedules` cria o padrão e os turnos numa transação. Falha em qualquer turno desfaz tudo.
0.2 [ ] `PUT /api/scheduling/schedules/:id` substitui padrão e turnos numa transação, com `expectedUpdatedAt`.
0.3 [ ] `POST /api/scheduling/schedules/:id/change` troca a escala a partir de uma data (F-FE-ESC-2): fecha a antiga no dia
     anterior e cria a nova, na mesma transação.
0.4 [ ] `deleteTableData` passa a aceitar `options.tx`, no molde de `createTableData`, sem mudar quem já chama.
0.5 [ ] As regras continuam no `SchedulesPlugin`: o comando chama o motor e não repete validação.
0.6 [ ] Cadeia completa (rota, controller, serviço, policy, factory, Zod `.strict()`), openapi e snapshot de DTO.

### PR-1 — grade da escala

1.1 [ ] A aba "Escala" abre na página do F-FE-ESC-4 e lista pessoas e recursos ativos, com filtro por unidade e por tipo.
1.2 [ ] Cada linha diz uma destas três situações: "Sem escala (sem restrição)", a escala vigente, ou "Começa em <data>".
1.3 [ ] O editor mostra uma coluna por dia do ciclo. Com ciclo de 7 dias e âncora em segunda, as colunas têm o nome do dia;
     nos outros ciclos, "Dia 1..N" e a próxima data em que o dia cai.
1.4 [ ] Há modelos prontos, que só preenchem o editor: semana comercial (ciclo 7) e 12×36 (ciclo 2).
1.5 [ ] O turno é digitado como início e fim (`HH:mm`). Fim menor ou igual ao início vira turno que passa da meia-noite, e
     a tela mostra "termina no dia seguinte".
1.6 [ ] O editor mostra o total de horas do ciclo e o fuso da unidade. Os dois são só exibição.
1.7 [ ] Salvar faz **uma** chamada (PR-0). Em escala já iniciada, a tela pergunta "A partir de uma data" ou "Corrigir desde
     o começo" (F-FE-ESC-2).
1.8 [ ] A prévia de 4 semanas vem de `GET /availability`; a tela não calcula disponibilidade.
1.9 [ ] `origin` aparece como "Declarada pelo profissional" (padrão) ou "Definida pela empresa" (F-ESC-10).

### PR-2 — exceções e limpeza do editor antigo

2.1 [ ] Na mesma aba, "Folgas e bloqueios" lista as exceções do período e cria `DAY_OFF`, `BLOCK`, `ABSENCE` e `EXTRA`, para uma
     pessoa, um recurso ou a unidade inteira.
2.2 [ ] Exceção `HR` aparece com cadeado e "vem do DP". `HOLIDAY_CALENDAR` só tem "Apagar".
2.3 [ ] O editor antigo (`WorkScheduleField`) sai do cadastro de pessoas e do `DynamicForm`. No lugar fica o link "Ver
     escala". O campo `workSchedule` não vai mais no payload.
2.4 [ ] As tabelas `schedules`, `scheduleShifts` e `scheduleExceptions` saem das abas genéricas do Planejamento; `resources`
     continua lá.

### Encaixe no agendamento — foi para o [`FE-INCR-AGENDA`](FE-INCR-AGENDA-brief.md)

O encaixe com motivo mora na janela de marcar, e ela será a copiada do BotAdmin (dono, 15/12). É o PR-3 de lá.

## 3. Contratos e bordas

```ts
// PR-0 · server/src/features/scheduling/dtos/scheduleCommand.ts
const turno = z.object({ dayOfCycle: z.number().int().min(1).max(56), startMinute: z.number().int().min(0).max(1439),
  durationMinutes: z.number().int().min(1).max(1440) }).strict();
const corpo = z.object({
  employeeId: z.string().min(1).optional(), resourceId: z.string().min(1).optional(),   // exatamente um: SchedulesPlugin
  unitId: z.string().min(1).optional(), cycleLengthDays: z.number().int().min(1).max(56), cycleAnchorDate: DateOnly,
  validFrom: DateOnly, validTo: DateOnly.nullable().optional(), origin: z.enum(['DECLARED', 'ASSIGNED']).default('DECLARED'),
  notes: z.string().max(500).optional(), shifts: z.array(turno).min(1).max(224) }).strict();   // 4 turnos × 56 dias
export const CreateScheduleCommand = corpo;                                                    // 201
export const ReplaceScheduleCommand = corpo.extend({ expectedUpdatedAt: z.string() }).strict(); // 200
export const ChangeScheduleCommand = corpo.extend({ expectedUpdatedAt: z.string() }).strict();  // 201; validFrom = data da troca
// resposta: { schedule: ScheduleRow & { id, updatedAt }, shifts: (ScheduleShiftRow & { id })[] }
```

Os limites do turno são os de `server/src/features/scheduling/dtos/rows.ts:66-68`; o PR-0 reusa aquele schema em vez de repetir.

| Borda | Resposta |
|---|---|
| Dado antigo | escala com `migratedFrom: 'workSchedule'` abre igual e mostra "migrada do cadastro antigo" |
| Repetição | botão desabilitado durante a chamada; criar de novo a mesma vigência dá 400 `SCHEDULE_OVERLAP` |
| Concorrência | `expectedUpdatedAt` diferente dá 409 `SCHEDULE_STALE`; a tela recarrega e mantém o que foi digitado |
| Uso errado | id de outro dono ou apagado dá 404; alvo duplo ou ausente dá 400 `SCHEDULE_TARGET_REQUIRED` |
| Data da troca inválida | `validFrom` menor ou igual ao início da escala atual dá 400; a tela manda usar "Corrigir" |
| Quem pode | o mesmo `canManageData` da tabela; sem permissão, a aba fica só leitura |
| Contagem e limite | 224 turnos por escala, recusa no Zod; janela de leitura de 31 dias, a tela pede por mês |
| Efeito ao lado | mudar a escala **não** mexe em agendamento já marcado; a tela diz isso antes de salvar |
| Formato gravado | as mesmas linhas de `schedules` e `scheduleShifts`; nenhum campo novo |

Tipos do FE: só `my-app/types/contracts/scheduling/*.gen.ts`.

## 4. Forks — respondidos em 15/12 ([`D-2026-12-15-TELAS-DP-ESCALA-OBRIGACOES`](../plano/decisoes/D-2026-12-15-TELAS-DP-ESCALA-OBRIGACOES.md))

### F-FE-ESC-1 — Como salvar a escala — RATIFICADO (a)

| Caminho | Efeito |
|---|---|
| **(a) comando no servidor (PR-0)** | tudo ou nada; um PR de servidor antes da tela |
| (b) a tela faz uma chamada por turno na rota genérica | sem PR de servidor; queda no meio deixa a escala pela metade, e ela já bloqueia agendamento |

**Recomendação: (a).** Grau **verificado**: o motor já compõe transação, e o CRM usa.

### F-FE-ESC-2 — Mudar a escala de quem já trabalha nela — RESPONDIDO — D-2026-12-03-ODOO

**Dúvida:** mudança de horário a partir de uma data cria vigência nova ou edita no lugar?
**Fonte:** Odoo.
**Regra adotada (D-2026-12-03-ODOO):** nova vigência a partir da data; a anterior termina na véspera. Editar no lugar continua
possível e muda a leitura dos dias passados. É o caminho (a): "Mudar a partir de" e, à parte, "Corrigir desde o começo".
**Sem resposta:** nenhuma.
**Contexto (não é regra):** o Odoo avisa na tela quando o mesmo calendário serve a mais de uma pessoa. Aqui não se aplica: a
escala é de um recurso só.
**Opções configuráveis:** nenhuma encontrada.
**Onde vi:** odoo/odoo@3b0ff1b (20.0): `addons/hr/models/hr_employee.py` (`create_version`), `addons/hr/models/hr_version.py`
(`date_version` único por pessoa; `date_end` na véspera da versão seguinte), `addons/hr/wizard/hr_employee_create_version_wizard.py`,
`addons/hr/static/src/components/resource_calendar_form/form_controller.js`.
**Busca negativa:** não se aplica; a regra vem de código escrito para o caso.
**Configurações e ligações varridas:** `res_config_settings` e `res_company` de `hr` e `resource` (só contagem de ocorrências);
JavaScript do formulário do calendário aberto.
**Não olhei:** Enterprise, importação e chamada direta pela API.
**No Luminaris:** no Odoo a vigência fica na versão da pessoa; aqui fica na própria escala (`validFrom`/`validTo`), com o mesmo
efeito. Diferença: no Odoo, criar versão numa data que já tem uma devolve a existente sem gravar nada. Aqui o item 0.3 não
pode fazer isso em silêncio.

### F-FE-ESC-3 — Seletor de horário livre ao marcar pelo Luminaris — RESPONDIDO, fora dos dois caminhos

| Caminho | Efeito |
|---|---|
| **(a) fora desta entrega** | a marcação para o cliente é do BotAdmin (dono, 03/12); aqui fica o aviso e o encaixe |
| (b) construir para unidade não ligada ao BotAdmin | usa `free-slots`, que está pronto; fica sem uso quando a unidade se liga |

**Recomendação era (a).** Resposta do dono, 15/12: "Vamos copiar a agenda do BotAdmin em código e sincronizar ambas".

Efeito aqui: o seletor e o encaixe saem deste nó e vão para o [`FE-INCR-AGENDA`](FE-INCR-AGENDA-brief.md), que planeja a cópia.

### F-FE-ESC-4 — Onde fica a tela (o mesmo fork do `FE-INCR-DP`, F-FE-DP-1) — RATIFICADO (a)

| Caminho | Efeito |
|---|---|
| **(a) página "Pessoal" nova, com as abas Escala, Cadastros e Folha** | junta o que é da pessoa; escala é universal e as outras abas são da borda do Brasil |
| (b) escala no Planejamento, folha na Contabilidade | sem página nova; separa a mesma pessoa em dois lugares |

**Recomendação: (a).** O dono disse em 03/12: "Escala é de departamento pessoal".

## 5. Escolhas de rotina

- Recurso (sala, equipamento) usa a mesma aba, com filtro, porque a regra é a mesma.
- Prévia por mês, e não por ano, porque a rota aceita 31 dias.

## Critérios de aceite (DoR)

- [ ] **Dado** uma escala nova com 5 turnos em que o 4º é inválido, **quando** a tela salva, **então** a resposta é 400 e não
      existe linha nova em `schedules` nem em `scheduleShifts`. *Verificação:* integration
- [ ] **Dado** uma escala vigente desde 01/01, **quando** o usuário troca "a partir de 01/03", **então** a antiga termina em
      28/02, a nova começa em 01/03, e `availability` de fevereiro responde igual a antes. *Verificação:* integration
- [ ] **Dado** duas pessoas com a mesma escala aberta, **quando** a segunda salva depois da primeira, **então** recebe 409
      `SCHEDULE_STALE` e o que digitou continua na tela. *Verificação:* integration e vitest
- [ ] **Dado** um turno das 22:00 às 06:00, **quando** a tela salva, **então** o corpo leva `startMinute: 1320` e
      `durationMinutes: 480`. *Verificação:* vitest
- [ ] Exceção com `origin: 'HR'` não mostra "Editar" nem "Apagar". *Verificação:* vitest
- [ ] O cadastro de pessoa não mostra o editor antigo nem envia `workSchedule`. *Verificação:* vitest
- [ ] A aba abre e salva em build de produção, atrás de `withAuth`. *Verificação:* runbook-tela
- [ ] **Não funcional:** salvar uma escala faz 1 chamada de escrita; a lista com 200 pessoas renderiza em até 500 ms no
      vitest; cada PR tem até 15 arquivos e 800 linhas. *Verificação:* vitest

## Fora de escopo

- Seletor de horário livre e encaixe (`FE-INCR-AGENDA`), e qualquer tela de agendamento pelo cliente.
- Feriado automático e afastamento vindo do DP: PR-4 e PR-5 do servidor. A tela só mostra o que existir.
- Aprovação de escala (F-ESC-9 b) e alerta de vínculo do parceiro (F-ESC-10, espera o P1 do advogado).
- Ponto, banco de horas e a jornada do contrato (`DpJornada`), que são do DP.

## 6. Fases

| PR | Itens | A revisão deve provar | Handoff |
|---|---|---|---|
| **PR-0** servidor | 0.1–0.6 | falha no meio não deixa linha; 409 na versão velha | depois do merge do contrato gerado |
| **PR-1** grade | 1.1–1.9 | uma chamada por salvar; nada calculado na tela | depois do sign-off da grade |
| **PR-2** exceções | 2.1–2.4 | `HR` intocável; nenhum uso do editor antigo | fecha o nó |

Cada PR sai da `main` e volta para ela.

## 7. Dependências de merge

- `FE-INCR-ESCALA PR-0` · antes do PR-1 · sem a rota, a grade volta a gravar turno por turno.
- `página "Pessoal"` (F-FE-ESC-4 a) · nasce no primeiro dos dois: PR-1 daqui ou PR-1 do `FE-INCR-DP` · em paralelo, os dois
  criam o mesmo arquivo.
- `FE-INCR-AGENDA PR-0` × `PR-0` daqui · em sequência · os dois mexem em `server/src/routes/scheduling.ts`.
- `ESCALA-BASE PR-4 e PR-5` · logo depois · nada quebra; as exceções só passam a aparecer.
- `server/src/scripts/scheduling-rollout.ts` · antes de usar em instância já existente · sem o rollout a unidade não tem
  fuso nem as tabelas (`L-20261210-122533-0e8b`).

## 8. Pendências de validação externa
Nenhuma. A escala `ASSIGNED` para parceiro tem risco de vínculo, pergunta P1 ao advogado, já registrada no PRE-ADR.

## 9. Insumos ausentes
Nenhum.

## 10. Achados fora de escopo
- Já na caixa: `L-20261127-123508-b4d4`, `L-20261127-005026-eb36` (o servidor aceita gravar `workSchedule`) e
  `L-20261127-123337-cb9c` (`noOverlap` trava cancelamento).

## Write-set
- **PR-0:** `server/src/features/scheduling/{dtos,services,policies}/**`, `server/src/controllers/schedulingController.ts`,
  `server/src/routes/scheduling.ts`, `server/src/routes/docs/scheduling*.ts`,
  `server/src/features/dynamicTables/services/DynamicTableService.ts`, `my-app/types/contracts/scheduling/**`. Choke point:
  `server/src/lib/factory.ts`.
- **PR-1 e PR-2:** `my-app/pages/pessoal/**`, `my-app/features/pessoal/**`, `my-app/lib/services/scheduling.service.ts`,
  `my-app/components/layout/Navbar.tsx`, `my-app/public/locales/{pt,en}/pessoal.json`, `my-app/next-i18next.config.js`,
  `PeopleWizardModal.tsx`, `DynamicForm.tsx`, `WorkScheduleField.tsx` (removido), `InternalPlanningView.tsx`.
