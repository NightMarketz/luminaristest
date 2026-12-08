# BE-INCR-BOTADMIN-SYNC — sincronização Luminaris ↔ BotAdmin (backend)

- **Data:** 2026-12-03 · **Nó:** [`BOTADMIN-SYNC`](../plano/nos/BOTADMIN-SYNC.md)
- **Autorização:** dono, chat, 2026-12-03: *"Além disso já planeja como ambos serão sincronizados e como será essa
  interação, como deixar ambos bem conectados? Via mcp?"* — só planejamento.
- **Forks:** F-IB-1..17 **decididos** em 2026-12-03
  ([cédula](../plano/decisoes/D-2026-12-03-BOTADMIN-FORKS.md), [PRE-ADR](../adr/PRE-ADR-INTEGRA-BOTADMIN.md)).
  `[F-n]` aponta a decisão que o item cumpre. Sem "executa".
- **BotAdmin lido em** `carloskbonet/BotAdmin@02197fc4ef`; escala em `origin/escala-base/pr-3@2e85173e6`. O que o
  BotAdmin precisa construir está em §3 e **não** é checklist daqui.

## 1. Checklist (Luminaris)

Camadas: Route → Controller → Service → Repository → Prisma (+ Policy), Factory, Zod `.strict()`, soft-delete. Nada de
serviço Prisma no motor de DynamicTable; a integração é um módulo próprio que **chama** o `DynamicTableService`.

### Fase A — ligação e contrato
1. Ligar uma unidade a uma conta do BotAdmin com uma chave de integração; chave e segredo do aviso são gravados cifrados
   e nunca voltam em resposta, log ou trilha. A ligação marca `agendaProvider` na linha da unidade (campo só leitura,
   escrita de sistema) na mesma transação. [F-3] [F-7] [F-8]
2. A ligação só ativa se `GET /integration/v1/account` responder com versão de contrato suportada; guarda id da conta e
   fuso; registra no BotAdmin o endereço do aviso e o segredo. [F-1]
3. Uma unidade tem no máximo uma ligação ativa; uma conta do BotAdmin liga no máximo uma unidade (409).
4. Endereço do BotAdmin e endereço público do aviso vêm só de variável de ambiente; nenhuma rota aceita URL.
5. Estado da ligação: situação, último sucesso, atraso, contagem de pendências.
6. Desligar avisa o BotAdmin para destravar a edição, apaga chave e segredo, limpa `agendaProvider` na mesma transação e
   para os agendadores; a cópia permanece. Com o BotAdmin fora do ar, desliga daqui e informa que lá precisa revogar a
   chave. [F-10]
7. Contrato remoto declarado em Zod num único arquivo, com BotAdmin falso para os testes; resposta fora do contrato não é
   aplicada.

### Fase B — cadastros para lá
8. Serviço ativo é criado/atualizado em cada unidade ligada, com chave externa = id da linha; preço convertido por
   `roundReaisToCents` (`lib/decimalMoney.ts`), a entrada única das bordas. [F-13]
9. Profissional da unidade é criado/atualizado, com os serviços que executa (`qualifiedEmployees`).
10. Dias e horários de trabalho do profissional (disponibilidade efetiva vinda da escala, já com folgas e férias) viram
    `dateOverrides` dentro do horizonte, em consultas de até 31 dias e no máximo 366 datas; profissional sem padrão não
    envia exceção (segue o horário da conta). Com padrão, dia sem trabalho (folga, férias) vai como data
    explicitamente fechada (`{ enabled: false, intervals: [] }`): data omitida herda o horário da conta. [F-9]
11. Clientes com `mainUnitId` na unidade ligada são criados/atualizados com nome e telefone; documento, e-mail e endereço
    não vão. Sem telefone, vai com canal `manual` e contato vazio. [F-5]
12. Dois cadastros com o mesmo telefone: vai o que já tem vínculo, senão o mais antigo (`createdAt`, depois id)
    (inferido); o outro não é enviado e vira pendência. Cliente apagado ou que mudou de
    unidade deixa de ser atualizado; a integração **nunca apaga cliente no BotAdmin**, porque lá a exclusão apaga os
    agendamentos dele. [F-5]
13. Só envia o que mudou (hash do payload por vínculo); rodar duas vezes sem mudança não chama o BotAdmin.
14. Serviço ou profissional apagado ou inativado vira `active:false` lá; nunca apaga.
15. Valor fora do limite do BotAdmin recusa **aquele** registro com motivo visível; nada é truncado; os demais seguem.
16. Primeira ligação: pareamento de serviços, profissionais e clientes (sugestão por nome; clientes pela regra do item
    25), com confirmação humana; nada é enviado nem buscado antes de concluído. Serviço ou profissional de lá que sobrar
    sem par não impede concluir: lá ele só pode ser inativado (B6). [F-11] [F-17]

### Fase C — agenda para cá
17. Buscar mudanças por cursor (periódico e ao abrir a agenda) e aplicar no preset de agendamentos da unidade; o cursor
    só avança depois de cada item estar aplicado ou registrado como pendência. [F-1]
18. Rota de aviso: assinatura HMAC sobre horário e corpo, janela de 5 minutos; assinatura, conta ou horário inválidos →
    401; o corpo não traz dado e só dispara a busca; avisos durante uma busca viram uma única nova busca. [F-1]
19. Aplicar a mesma mudança duas vezes, ou uma versão mais velha, não altera nada.
20. Linha local e vínculo são gravados na mesma transação (`options.tx`); dois agendadores não criam duas linhas.
21. Mapa de status: `pending`/`confirmed` → `Scheduled`; `completed` → `Completed`; `no_show` → `No-Show`; `cancelled` →
    `Cancelled`. O status remoto fica no vínculo.
22. Remoção no BotAdmin (marca de remoção) cancela a cópia; nunca apaga.
23. Campos `externalSource`/`externalId` no agendamento, só leitura. Em unidade ligada o plugin recusa criar
    (`beforeCreate`) e alterar (`beforeUpdate`) por usuário, passando só a mudança de status para `Completed`/`No-Show`
    (item 32), e recusa apagar (`beforeDelete`) **para qualquer origem**, porque esse gancho não distingue sistema e a
    integração nunca apaga (itens 6 e 22). Usuário que envia `externalSource` é recusado. [F-7]
24. Teste-guarda: escrita de sistema fora do horário/escala é aceita; cliente, serviço e datas continuam exigidos. O
    PR 1432 já entrega isso (`@2e85173e6`, `AppointmentsPlugin.ts:118`), sem mudança no plugin. [F-7]
25. Cliente da mudança: com chave externa, é aquele cadastro. Sem chave, liga sozinho só se telefone, nome **e** documento
    (sem documento, e-mail) conferem com exatamente um cadastro. Coincidência parcial, vários, ou sem documento nem
    e-mail → cliente avulso e pendência; nada coincide → avulso e pendência. Nunca cria cadastro sozinho. [F-4]
26. Serviço ou profissional sem vínculo → pendência, sem travar os demais; resolvida, o item é reaplicado.
27. Mudança remota num agendamento já usado em venda finalizada não altera a venda; vira pendência.

### Fase D — comandos daqui
28. Marcar, remarcar e cancelar em unidade ligada vão ao BotAdmin primeiro; sem resposta = 503 e nada gravado. [F-2]
29. Repetir o mesmo `clientRequestId` não cria segundo agendamento; resposta perdida é recuperada pela próxima busca.
30. Horário ocupado ou versão velha no BotAdmin → 409 com o motivo.
31. Marcar sem profissional em unidade ligada → 400 (o BotAdmin exige).
32. `Completed`/`No-Show` é gravado pela rota de hoje, como escrita de usuário (`lifecycle` e "só depois de terminar"
    continuam valendo); o sincronizador acha o que falta enviar comparando com o status remoto do vínculo. Busca que
    traga o status antigo não desfaz o desfecho local; cancelamento remoto sobre ele vira pendência. [F-6]
33. Agendamento automático da venda é adotado pelo sincronizador e criado no BotAdmin como encaixe de integração (B10),
    com vínculo de origem `SALE`. É da venda a linha sem vínculo, criada depois de a ligação ficar `ACTIVE`, ainda
    `Scheduled`, em unidade ligada e apontada por item de venda
    (inferido: ali o usuário não cria linha, item 23, e a integração grava o vínculo junto; teste-guarda de que nenhum
    outro escritor de sistema cria agendamento). [F-12] [F-15]
    - Cliente: venda com cadastro segue "Casos de cliente"; venda sem cadastro usa o **avulso único** da conta: nome
      fixo "Cliente avulso (venda)", canal `manual`, contato vazio, chave reservada `luminaris-avulso`, que é também o
      `localId` do vínculo. [F-15]
    - Sem profissional ativo e habilitado, a linha fica **só aqui**, com pendência `SALE_LOCAL_ONLY`; o sincronizador não
      escolhe um profissional. [F-15]
    - Linha só local (inferido): a reconciliação não a toca; atendido/faltou continua (item 32), sem envio; ganha
      profissional pelo comando de remarcar, que então a cria no BotAdmin; cancelar pela rota cancela só aqui; "tentar de
      novo" depois de corrigir o cadastro do profissional; "ignorar" fecha a pendência e a linha segue local.
    - Venda cancelada ou devolvida, ou item apagado, e o agendamento é de origem `SALE`: o sincronizador envia o
      cancelamento; enquanto o envio não chega, busca e reconciliação não o desfazem; se a linha ainda não tinha sido
      enviada, nada vai. [F-16]
    - O mesmo em agendamento de **outra origem** (marcado pelo BotAdmin, pela tela daqui ou vindo do pareamento):
      continua marcado lá e abre pendência `SALE_CANCELLED`. A cópia fica cancelada enquanto a pendência está aberta
      (confirmado pelo dono: "Manter cancelada"). Leitura (inferido): mudança de lá (por exemplo, o bot remarcar) atualiza horário e profissional sem mexer no
      status; fecha pelo comando de cancelar, que aceita a cópia já cancelada e envia, por "ignorar" (a cópia volta a
      `Scheduled`, escrita de sistema) ou por cancelamento vindo de lá. [F-16]

### Fase E — reparo e operação
34. Reconciliação diária compara a janela de hoje −7 até o horizonte; diferença é corrigida a favor do escritor do dado.
    Fica de fora o que o item 33 segura: linha só local, cancelamento da venda ainda não enviado e pendência
    `SALE_CANCELLED` aberta.
35. Falha transitória reagenda com espera crescente; ao passar do teto vira `FAILED` visível, com "tentar de novo".
36. Eventos de ligação, desligamento, resolução de pendência e recusa entram na allowlist do `auditCanonical.ts` sem nome,
    telefone, documento, chave ou segredo.

## 2. Contratos

### 2.1 Remoto (o que o Luminaris espera) — esboço
```ts
// Authorization: Bearer <chave>   (uma chave = uma conta)
Account    = { accountId: string, timezone: string, horizonDays: number, contractVersion: 1 }
Key        = z.string().min(1).max(120)               // chave externa = id da linha do Luminaris
ServiceUp  = { name /*≤80*/, durationMin /*5..1440*/, priceCents /*int 0..10_000_000*/,
               description? /*≤2000*/, active: boolean }
EmployeeUp = { name /*≤80*/, role? /*≤60*/, active: boolean, serviceKeys: Key[] /*≤100*/,
               weekly: DayHours[7] | null /* null na v1 */,
               dateOverrides?: Record<'YYYY-MM-DD', DayHours> /*≤366; folga = enabled:false*/ }  // DayHours: Availability.ts de lá
CustomerUp = { name /*1..120*/, channel: 'whatsapp'|'manual', contact /*≤120*/ }
Change     = { version: int, deleted: boolean, id: string, externalKey: Key|null,
               startAt: iso-utc, endAt: iso-utc,
               status: 'pending'|'confirmed'|'completed'|'cancelled'|'no_show',
               serviceId: string|null, serviceKey: Key|null, employeeId: string, employeeKey: Key|null,
               customer: { id: string, externalKey: Key|null, name, channel: 'whatsapp'|'instagram'|'manual', contact,
                           taxId?: string, email?: string }|null,
               notes?: string /*≤1000*/ }
// PUT    /integration/v1/link                     { callbackUrl, secret }      DELETE /integration/v1/link
// GET    /integration/v1/{services|employees|customers}        ?cursor= → { items: { id, externalKey: Key|null, name, contact? }[], nextCursor }
// POST   /integration/v1/{services|employees|customers|appointments}/:id/key { key } // adota o que já existe lá;
//        remarcar/cancelar agendamento criado pelo bot adota primeiro (inferido)
// PUT    /integration/v1/services/by-key/:key     ServiceUp  → { id }
// PUT    /integration/v1/employees/by-key/:key    EmployeeUp → { id }
// PUT    /integration/v1/customers/by-key/:key    CustomerUp → { id }          // 409 se o contato já é de outro;
//        contato vazio nunca conta como contato repetido (itens 11 e 33)
// GET    /integration/v1/appointments/changes?cursor=&limit=  → { items: Change[], nextCursor, hasMore }
// GET    /integration/v1/appointments?from=&to=&cursor= → { items: Change[], nextCursor }   (inclui cancelados)
// PUT    /integration/v1/appointments/by-key/:key { serviceKey, employeeKey, startAt, endAt?, customer, notes?,
//                                                   integrationFit?: true, ifVersion? } → Change
//        integrationFit (B10, nome proposto): aceita falta de recurso, choque do mesmo profissional, início no
//        passado e fora do horário; só credencial de integração; profissional ativo e habilitado segue exigido
//        customer: { externalKey } | { name, channel, contact }; item removido em changes pode vir só com
//        version, deleted, id, externalKey (proposta)
// POST   /integration/v1/appointments/:id/status  { status, ifVersion? } → Change
// Aviso (BotAdmin → Luminaris): POST callbackUrl, corpo {}, cabeçalhos X-BotAdmin-Account, X-BotAdmin-Timestamp,
//                               X-BotAdmin-Signature = HMAC-SHA256(secret, timestamp + "." + corpo)
```
Os tamanhos são os dos DTOs de lá no commit lido (`agenda/catalog/**Dto.ts`, `AppointmentDto`, `CustomerDto`); o teste
de contrato confere os dois antes de a fase B depender deles. Lido em 03/12: profissional sem serviço vinculado não é
marcável; o dia dele só estreita o da conta (conta fechada veta); `PUT by-key` preserva cor, recursos e observações.

### 2.2 Rotas do Luminaris — esboço
```ts
PUT    /api/integrations/botadmin/units/:unitId        { apiKey: string }.strict()        → Status
GET    /api/integrations/botadmin/units/:unitId        → { state: 'PAIRING'|'ACTIVE'|'ERROR'|'DISCONNECTED', accountId,
                                                           timezone, lastSuccessAt, lagSeconds, openIssues: number }
DELETE /api/integrations/botadmin/units/:unitId
POST   /api/integrations/botadmin/units/:unitId/sync   → 202
GET    /api/integrations/botadmin/units/:unitId/pairing → { services: Suggestion[], employees: Suggestion[], customers: Suggestion[] }
POST   /api/integrations/botadmin/units/:unitId/pairing { links: { kind, localId, remoteId }[], done: boolean }.strict()
GET    /api/integrations/botadmin/issues?unitId=&status=
POST   /api/integrations/botadmin/issues/:id/resolve   { action: 'link'|'ignore'|'retry', localId? }.strict()
       // criar cadastro é na tela normal (o cliente exige e-mail) e depois 'link'
POST   /api/integrations/botadmin/appointments         { clientRequestId: uuid, unitId, serviceId, employeeId,
                                                         startAt, endAt?, customerId? | customerName+contact?, notes? }
PATCH  /api/integrations/botadmin/appointments/:id     { startAt?, endAt?, employeeId?, notes?, ifVersion? }
POST   /api/integrations/botadmin/appointments/:id/cancel { ifVersion? }
       // ifVersion obrigatório (400) quando a linha tem vínculo; linha só local (item 33) não tem versão
POST   /api/integrations/botadmin/ping                 // sem sessão; autenticado só pela assinatura (item 18)
// Atendido/faltou não tem rota nova: é a rota de hoje da linha do preset (item 32).
```
### 2.3 Estado gravado [F-8]
```
BotAdminConnection  id, userId, unitDataId @unique, remoteAccountId @unique, keyBlob, pingSecretBlob, keyVersion, state,
                    cursor, timezone, lastSuccessAt, lastError, connectedByUserId, deletedAt
                    // religar REUSA a linha (unique × soft-delete); desligar limpa remoteAccountId
BotAdminLink        connectionId, kind(SERVICE|EMPLOYEE|CUSTOMER|APPOINTMENT), localId, remoteId, payloadHash,
                    remoteVersion, remoteStatus, status(SYNCED|PENDING|REFUSED|FAILED), attempts, nextAttemptAt, lastError
                    origin?(BOTADMIN|SCREEN|SALE|PAIRING)   // só APPOINTMENT
                    @@unique([connectionId,kind,localId]) @@unique([connectionId,kind,remoteId])
BotAdminIssue       connectionId, kind, localId?, remoteId?, reason(UNMAPPED|CUSTOMER_AMBIGUOUS|CUSTOMER_UNKNOWN|
                    PHONE_COLLISION|OUT_OF_LIMIT|REJECTED_LOCAL|REJECTED_REMOTE|SALE_CONFLICT|
                    SALE_LOCAL_ONLY|SALE_CANCELLED),
                    status(OPEN|RESOLVED|IGNORED), resolvedBy      // sem nome/telefone/documento
```

### 2.4 Bordas
| Borda | Resposta |
|---|---|
| Dado antigo | agendamento sem `externalSource` = local; passado nunca é enviado; futuro entra pelo pareamento |
| Repetição | `PUT by-key`, `clientRequestId` e aviso repetido são inofensivos; ligar de novo com a mesma conta atualiza a chave |
| Concorrência | uma varredura por ligação por vez; unicidade do vínculo decide o resto; versão maior vence a menor **do mesmo escritor** |
| Resto de execução | item sem cursor avançado é relido (item 19); pareamento incompleto fica em `PAIRING` |
| Uso errado | 400 corpo inválido ou sem profissional; 401 aviso mal assinado; 404 unidade/pendência de outro usuário; 409 já ligada, horário, versão; 503 BotAdmin fora ou chave de cifra ausente |
| Chave revogada | 401/403 de lá → ligação `ERROR`, agendadores param, sem repetição em laço |
| Quem pode | ligar/desligar/parear: dono da conta (policy nova do módulo); comandos de agenda: quem hoje grava no preset; o agendador age como `connectedByUserId`; se perder o acesso → `ERROR` |
| Contagem | tentativas por vínculo; zeram com payload novo ou "tentar de novo" |
| Recusa × impresso | recusam: limites de §2.1, 31 dias de disponibilidade, uma ligação por unidade. Só mostrados: atraso e contagem de pendências |
| Efeito ao lado | o sincronizador escreve a linha do agendamento, o vínculo, a pendência e a trilha; nunca venda, lançamento ou cadastro de cliente |
| Formato gravado | instantes em UTC ISO; fuso só na ligação; a venda lê `status` do preset como hoje |

**Casos de cliente (leitura da sessão, grau: inferido):**
- Marcar daqui (item 28) cliente já vinculado: vai a chave. Cliente da unidade ainda não enviado: envia o cadastro antes
  do agendamento. Perdedor da colisão de telefone (item 12): vai só nome e contato, sem chave, e a cópia local guarda o
  cadastro escolhido. Forma remota: `customer: { externalKey } | { name, channel, contact }`. Cliente de **outra** unidade ou
  sem unidade principal vai do mesmo jeito: avulso, só nome e contato, sem chave. [F-14]
- Agendamento nascido aqui (comando ou venda) mantém o cliente local enquanto o cliente de lá não mudar: a volta sem
  chave, ou com `luminaris-avulso`, não passa pela conferência do item 25 nem abre pendência. Se a busca recuperar um
  comando de resposta perdida antes da repetição, repetir o comando reaplica o cadastro escolhido (inferido).
- Mudança que chega com chave de cadastro apagado aqui: tratada como sem vínculo (avulso e pendência).
- `resolve link` numa pendência de cliente: o vínculo adota o registro de lá (`POST …/customers/:id/key`); sem isso o
  `PUT by-key` seguinte volta 409 para sempre. Registro de lá já preso a outro cadastro vivo → 409, segue aberta.
- Cliente da base volta do BotAdmin com chave, reconhecido lá só pelo contato. A conferência de telefone, nome e
  documento do item 25 alcança apenas quem chega **sem** chave.

**Conferência de cliente (item 25):** telefone só em dígitos; número brasileiro de 10 ou 11 dígitos ganha 55; compara
com e sem o nono dígito (inferido). O contato que chega do BotAdmin vem sem `+` pela Meta (`m.from`) e como o Twilio
manda, sem o prefixo `whatsapp:` (verificado nos dois adaptadores). Instagram traz um id, não telefone: nunca liga
sozinho. Nome compara sem acento, caixa e espaços repetidos; documento só em dígitos; e-mail sem caixa.

**Escolhas de rotina (mudáveis):** busca a cada 60 s; página de 200; espera 1 min dobrando até 1 h; teto de 10
tentativas; reconciliação 1×/dia; disponibilidade enviada até o horizonte + 14 dias (teto 366), com teste de relógio
fixo para o item 13.

## 3. O que depende do BotAdmin (pedido para o outro repositório)
Documento para levar ao outro projeto: [pedido ao BotAdmin](BE-INCR-BOTADMIN-SYNC-pedido-botadmin.md).
| # | O que precisa | Estado hoje (no commit lido) | Sem isso |
|---|---|---|---|
| B1 | credencial de máquina por conta, guardada em hash, revogável | `/api` só aceita cookie de sessão | nada funciona |
| B2 | chave externa única por conta em serviço, profissional, cliente e agendamento; listar **paginado**, adotar registro existente e `PUT by-key` | não há chave externa; as listas cortam em 500 clientes, 200 serviços e 200 profissionais (verificado) | não há pareamento; resposta perdida duplica |
| B3 | versão no agendamento e lista de mudanças com marca de remoção (ou parar de apagar de verdade); simulador fora da lista | apaga a linha: avulsa, em cascata com o cliente e em lote por contato | cancelamento por remoção só aparece na reconciliação |
| B4 | escrita com `ifVersion` → 409 | qualquer transição aceita, sem versão | duas telas se sobrescrevem |
| B5 | `GET account` com versão de contrato; `PUT/DELETE link` ("ligada" = ligação registrada e chave válida) | não há | sem checagem na ligação |
| B6 | enquanto ligada, travar criação, edição e exclusão dos campos que o Luminaris escreve em serviço, profissional e cliente com chave (recursos e cor seguem editáveis, inferido); serviço e profissional **sem** chave só aceitam ser inativados; destravar no desligamento ou na revogação da chave [F-10] [F-17] | editável | o Luminaris não percebe a edição de lá |
| B7 | enviar o aviso assinado ao endereço registrado (B5) a cada mudança de agenda [F-1] | não há aviso de saída (inferido) | mudança chega só na busca periódica |
| B8 | guardar documento e e-mail do cliente, e o bot pedir a quem é novo [F-4] | `Customer` não tem os campos | quase todo cliente novo cai em pendência |
| B9 | reconhecer o cliente por telefone normalizado, qualquer que seja o formato do provedor [F-5] | busca por texto exato | o cliente enviado pela base é duplicado lá |
| B10 | encaixe de integração (`integrationFit`, §2.1) que aceite sobrepor o profissional, início no passado e fora do horário [F-15] | recusa a sobreposição e o passado (verificado) | o agendamento da venda recusado fica sem ir |

## 4. Fases
| Fase | Itens | A revisão prova | Handoff |
|---|---|---|---|
| 0 | pesquisa LGPD (§6) + B1/B2/B5 combinados | texto citado do acervo; contrato aceito dos dois lados | antes do PR A |
| A (PR 1) | 1–7 | contra BotAdmin falso: chave nunca vaza; 409; contrato inválido recusado | fecha |
| B (PR 2) | 8–16 | segundo ciclo sem chamada; limite recusa só o item; nada é enviado antes do pareamento; nunca apaga cliente | fecha |
| C (PR 3) | 17–27 | aviso mal assinado recusado; reaplicar não muda; queda no meio não perde nem duplica; coincidência parcial não liga | fecha |
| D (PR 4) | 28–33 | BotAdmin fora = nada gravado; resposta perdida não duplica; venda finaliza com BotAdmin fora; venda sem profissional fica só local; cancelar a venda não desmarca o que o cliente marcou; avulso não vira pendência na volta | fecha |
| E (PR 5) | 34–36 | diferença plantada é corrigida; sem PII na trilha | fecha |

2+ PRs → `integration/botadmin-sync`. Revisor independente obrigatório (arquitetura e dado pessoal).

## 5. Forks
Todos decididos em 2026-12-03; nenhum pendente. Respostas na
[cédula](../plano/decisoes/D-2026-12-03-BOTADMIN-FORKS.md), caminhos no [PRE-ADR](../adr/PRE-ADR-INTEGRA-BOTADMIN.md).

| Fork | Decisão | Onde está no checklist |
|---|---|---|
| F-IB-14 cliente de outra unidade ou sem principal | marcar como avulso: nome e contato, sem chave | "Casos de cliente" |
| F-IB-15 venda recusada pelo BotAdmin | pedir o encaixe (B10); sem profissional habilitado fica só aqui; sem cadastro usa o avulso único | item 33 |
| F-IB-16 venda cancelada | só o nascido da venda é cancelado lá; o resto vira pendência | itens 33 e 34 |
| F-IB-17 registro sem par no BotAdmin | sem chave, só se permite inativar | item 16 e B6 |

## 6. Pendente de validação externa
- LGPD: papel de cada parte, base legal e contrato para (i) a base de clientes com nome e telefone ir ao BotAdmin,
  (ii) o BotAdmin pedir e guardar documento e e-mail, (iii) retenção da cópia e pedido de eliminação, inclusive de
  cliente apagado aqui (item 12). O avulso do F-IB-14 também envia nome e contato. **Não pesquisado nesta sessão**; é a
  fase 0, pelo acervo, e barra os itens 11 e 25 e o envio de nome e contato nos itens 28 e 33.

## 7. Insumos ausentes
- Horário de funcionamento da conta no BotAdmin: não vi campo de horário na unidade do Luminaris; até decidir, segue
  editado no BotAdmin (inferido).
- Recursos (sala/equipamento): fora da v1.
- Estado do WhatsApp do BotAdmin em produção (nota de lá, 2026-10-09, lida em parte).

## 8. Achados fora de escopo
- Telas do Luminaris para unidade ligada (ligar, pareamento, pendências, agenda chamando as rotas novas): nó de FE, na
  caixa de lacunas (`L-20261203-140444-573a`).

## 9. Dependências de merge
- `PRs 1432 e 1443 (integration/escala-base)` · antes da fase B · sem eles não há dias de trabalho para enviar
  (item 10); invertendo, envia-se de um campo que está sendo migrado.
- `L-20261126-180056-7893` (fuso do horário do profissional) · antes da fase B · horário enviado errado.
- B1, B2, B5 no BotAdmin · antes de ligar de verdade a fase A · só roda contra o falso.
- B6 · junto da fase B · edição lá some sob o próximo envio. B3 · antes da fase C · sem mudanças para buscar.
  B4 · antes da fase D · duas telas se sobrescrevem.
- B7, B8, B9 no BotAdmin · junto das fases C, C e B · sem aviso há atraso; sem documento, pendências; sem B9, duplicado.
- B10 no BotAdmin · antes de ligar de verdade a fase D · o encaixe da venda volta recusado.

## 10. Write-set
Fases A–E: `server/src/features/integrations/botadmin/**`, `server/src/controllers/BotAdminIntegrationController.ts`,
`server/src/controllers/__tests__/**`, `server/src/routes/botadmin.ts`, `server/src/jobs/BotAdminSyncScheduler.ts`,
`server/src/features/dynamicTables/rules/plugins/AppointmentsPlugin.ts`,
`server/src/features/dynamicTables/presets/modules/planning/AppointmentsModule.ts`,
`server/src/features/dynamicTables/presets/modules/core/**`, `server/prisma/migrations/**`.
O `DynamicTableService.ts` não é editado.
**Choke points:** `schema.prisma`, `lib/factory.ts`, `routes/index.ts`, `routes/docs.paths.ts`, `public/openapi.json`,
`audit/auditCanonical.ts`, `dtoShapeSnapshot.test.ts`, `test/helpers/db.ts`.

## Critérios de aceite (DoR)

Verificação contra o BotAdmin falso (item 7).

1. **Dado** uma unidade sem ligação, **quando** o dono da conta a liga com uma chave e `GET /integration/v1/account`
   responde com versão de contrato suportada, **então** a ligação guarda id da conta e fuso, registra o endereço do aviso
   e o segredo, marca `agendaProvider` na mesma transação, e chave e segredo não voltam em resposta (itens 1 e 2) —
   *Verificação:* `*.integration.test.ts`
2. **Dado** uma unidade ou uma conta do BotAdmin já ligada, **quando** se tenta uma segunda ligação, **então** responde
   409; unidade ou pendência de outro usuário responde 404 (item 3; §2.4) — *Verificação:* `*.integration.test.ts`
3. **Dado** uma versão de contrato não suportada ou uma resposta fora do contrato, **quando** o Luminaris a recebe,
   **então** a ligação não ativa e a resposta não é aplicada (itens 2 e 7) — *Verificação:* `*.integration.test.ts`
4. **Dado** cadastros de serviço e profissional já enviados, **quando** o ciclo roda de novo sem mudança, **então** não há
   chamada ao BotAdmin; um valor fora do limite recusa só aquele registro, com motivo visível e sem truncar (itens 13 e
   15) — *Verificação:* `*.integration.test.ts`
5. **Dado** um aviso com assinatura, conta ou horário inválidos, **quando** chega na rota de aviso, **então** responde
   401; e a mesma mudança aplicada duas vezes, ou uma versão mais velha, não altera nada (itens 18 e 19) —
   *Verificação:* `*.integration.test.ts`
6. **Dado** uma unidade ligada, **quando** se marca, remarca ou cancela e o BotAdmin não responde, **então** sai 503 e
   nada é gravado; repetir o mesmo `clientRequestId` não cria segundo agendamento (itens 28 e 29) —
   *Verificação:* `*.integration.test.ts`
- [ ] Marcar sem profissional em unidade ligada responde 400; horário ocupado ou versão velha no BotAdmin responde 409
  com o motivo (itens 30 e 31) — *Verificação:* `*.integration.test.ts`
- [ ] Eventos de ligação, desligamento, resolução de pendência e recusa entram na trilha sem nome, telefone, documento,
  chave ou segredo (item 36) — *Verificação:* `*.integration.test.ts`

- [ ] **Não funcional:** janela de aceite do aviso assinado = 5 minutos (item 18); ocorrências de chave ou segredo em
  resposta, log ou trilha = 0 (item 1) — *Verificação:* `*.integration.test.ts`

## Fora de escopo

- Telas do Luminaris para unidade ligada: nó de FE, na caixa (`L-20261203-140444-573a`, §8).
- O que o BotAdmin precisa construir no outro repositório (B1–B10, §3).
- Recursos (sala/equipamento): fora da v1 (§7).
- Escrita do sincronizador em venda, lançamento ou cadastro de cliente (§2.4).
- Apagar cliente no BotAdmin (item 12) e editar o `DynamicTableService.ts` (§10).
