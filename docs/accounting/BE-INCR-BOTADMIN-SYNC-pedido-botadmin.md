# Pedido ao BotAdmin: integração com o Luminaris

**Data:** 2026-12-03. **Para:** quem for planejar e implementar no repositório `carloskbonet/BotAdmin`.

- **Isto é um pedido, não uma ordem de execução.** Nada foi alterado no BotAdmin, e nenhum código da integração foi
  escrito de nenhum dos lados.
- **Retrato do BotAdmin:** commit `02197fc4ef`. O que mudou lá depois disso não foi visto.
- **Grau de cada afirmação:** (V) verificado no código desse commit; (I) inferido pela sessão; (P) proposta deste
  pedido, sujeita ao que o BotAdmin decidir.
- O documento se basta. A origem é o BRIEF `BE-INCR-BOTADMIN-SYNC`, no repositório do Luminaris; em divergência, vale
  o BRIEF.

## 1. O combinado

Decisão do dono (03/12): *"Sincroniza as agendas, mas quem gerencia é o BotAdmin, de resto é o Luminaris que manda as
informações"*.

| Dado | Quem escreve | Cópia |
|---|---|---|
| Serviço, preço, profissional | Luminaris | BotAdmin (edição travada enquanto ligado) |
| Dias e horários em que o profissional trabalha (vêm da escala do departamento pessoal) | Luminaris | BotAdmin |
| Horário livre, marcação, remarcação, cancelamento | BotAdmin | Luminaris |
| "Atendido" e "faltou" | Luminaris | BotAdmin |
| Cliente da unidade: nome e telefone | Luminaris | BotAdmin |
| Documento, e-mail e endereço do cadastro do Luminaris | Luminaris | não vão |
| Conversa, WhatsApp, bot | BotAdmin | — |

*Escala* é assunto do departamento pessoal (quando a pessoa trabalha, folga, tira férias). *Horário livre* e marcação
para o cliente são do BotAdmin. A escala só alimenta o horário livre.

**Como se falam (decidido):** API REST do BotAdmin. O Luminaris inicia as duas direções e busca mudanças por cursor
(a cada 60 s e ao abrir a agenda). O BotAdmin ainda manda um aviso assinado "há mudança", sem dados. Sem MCP e sem banco
compartilhado. Uma conta do BotAdmin por unidade (filial) do Luminaris.

## 2. Resumo dos pedidos

| # | Pedido | Precisa para |
|---|---|---|
| B1 | Credencial de máquina por conta | qualquer chamada |
| B2 | Chave externa, listas paginadas, gravação por chave | pareamento e não duplicar |
| B3 | Versão no agendamento e lista de mudanças | trazer a agenda |
| B4 | Escrita condicionada à versão | duas telas não se sobrescreverem |
| B5 | Conta, versão do contrato, ligar e desligar | ligar |
| B6 | Travar no BotAdmin o que vem do Luminaris | um escritor por dado |
| B7 | Aviso assinado de mudança na agenda | encurtar o atraso |
| B8 | Documento e e-mail do cliente, pedidos pelo bot | reconhecer cliente novo (**barrado pela LGPD, §6**) |
| B9 | Reconhecer cliente por telefone normalizado | não duplicar a base enviada |
| B10 | Encaixe vindo da venda | a venda do Luminaris cria agendamento |

## 3. Pedidos em detalhe

### B1 — Credencial de máquina
- **Hoje (V):** `/api` só aceita o cookie de sessão; o cabeçalho `Bearer` foi retirado de propósito
  (`middleware/auth.ts`).
- **Pedido (P):** montagem separada, `/integration/v1`, com `Authorization: Bearer <chave>`; a regra do `/api` não muda.
  A chave é de uma conta, é gerada na tela do dono, mostrada uma vez, guardada só em hash e revogável.
- **Pronto quando:** sem chave, chave errada ou revogada → 401; a chave não abre nenhuma rota de `/api`; a chave de uma
  conta nunca lê nem grava outra; a chave não aparece em log.

### B2 — Chave externa, listas e gravação por chave
- **Hoje (V):** serviço, profissional, cliente e agendamento não têm chave externa. As listas cortam em 500 clientes,
  200 serviços e 200 profissionais; a lista de agendamentos também tem teto.
- **Pedido (P):**
  - chave externa opcional, **única por conta**, nos quatro; o valor é o id do registro no Luminaris;
  - listas de serviço, profissional e cliente **paginadas por cursor**, sem teto que corte a base;
  - "adotar": gravar a chave num registro que já existe (serviço, profissional, cliente e agendamento);
  - `PUT by-key`: cria se não existe, atualiza se existe;
  - o `PUT` **preserva o que o Luminaris não envia** (cor do profissional, recursos do serviço, observações do cliente).
- **Pronto quando:** repetir o mesmo `PUT` não cria segundo registro; uma conta com mais de 500 clientes é lida inteira;
  adotar com chave já usada → 409; reenviar um agendamento sem mudar o início não é recusado por o horário já ter
  passado.

### B3 — Versão e lista de mudanças
- **Hoje (V):** o agendamento não tem versão e é apagado de verdade em três caminhos: exclusão de um agendamento,
  exclusão de um cliente (em cascata) e limpeza em lote por contato (`deleteForCustomerContact`).
- **Pedido (P):** número de versão que cresce a cada alteração; lista de mudanças por cursor, paginada, com **marca de
  remoção** que cubra os três caminhos (ou parar de apagar a linha). Os agendamentos do simulador (contato `simulador`)
  ficam **fora** da lista.
- **Pronto quando:** criar, remarcar, mudar status e apagar (pelos três caminhos) aparecem na lista; ler de novo com o
  mesmo cursor devolve o mesmo; nenhuma mudança se perde entre duas páginas, mesmo com gravações simultâneas; teste do
  simulador não gera item.

### B4 — Escrita condicionada à versão
- **Hoje (V):** qualquer mudança de status é aceita, e não há versão.
- **Pedido (P):** `ifVersion` opcional; diferente da atual → 409 com código próprio, distinto do choque de horário.
- **Pronto quando:** duas gravações sobre a mesma versão: uma passa, a outra recebe 409 e não altera nada.

### B5 — Conta, versão do contrato e ligação
- **Hoje (V):** não há.
- **Pedido (P):** `GET /integration/v1/account` com id da conta, fuso, horizonte em dias e `contractVersion: 1`.
  `PUT /integration/v1/link` registra o endereço do aviso e o segredo (guardado cifrado; só `https`, nunca endereço de
  rede interna); `DELETE` desfaz. **"Conta ligada" é: ligação registrada e a chave dela válida.**
- **Pronto quando:** repetir o `PUT` atualiza sem duplicar; depois do `DELETE` ou da revogação a conta não está ligada.

### B6 — Trava enquanto ligada
- **Decidido pelo dono:** *"Travado no Luminaris, se estiver com conexão com o Luminaris deve travar as edições"*.
- **Leitura (I):** enquanto a conta estiver ligada, o BotAdmin recusa **criar, alterar e apagar**:
  - serviço: nome, duração, preço, descrição, ativo;
  - profissional: nome, função, ativo, serviços que executa, horários e exceções de data;
  - cliente que tem chave externa: nome, canal, contato e a exclusão.
- **Continua editável lá (I):** recursos e o vínculo recurso–serviço, cor, observações, horário de funcionamento da
  conta, cliente sem chave e a agenda inteira.
- Queda de rede **não** destrava. Destrava o desligamento (`DELETE link`) ou a revogação da chave na tela do dono.
- **Serviço ou profissional sem chave (decidido pelo dono):** enquanto ligada, só aceita **ser inativado**: sem criar,
  editar nem apagar; sem reativar (I). É como se aposenta o que sobrou do pareamento. Cliente sem chave não entra nesta
  regra e continua editável.
- **Pronto quando:** a recusa vale na API da tela, não só no botão escondido; a tela diz por que está travado; o bot
  continua marcando.

### B7 — Aviso assinado
- **Hoje (I):** não há envio de aviso para fora quando a agenda muda.
- **Pedido (P):** a cada mudança de agenda numa conta ligada (B5): `POST` no endereço registrado, corpo `{}`, cabeçalhos `X-BotAdmin-Account`, `X-BotAdmin-Timestamp` e
  `X-BotAdmin-Signature = HMAC-SHA256(segredo, timestamp + "." + corpo)`.
- Envio de melhor esforço: pode juntar várias mudanças num aviso, e aviso perdido não é problema, porque a busca
  periódica continua. Falha no aviso nunca atrasa nem desfaz a marcação.
- **Pronto quando:** o Luminaris fora do ar não afeta o bot; depois do desligamento nenhum aviso sai.

### B8 — Documento e e-mail do cliente
- **Decidido pelo dono:** para reconhecer cliente sem chave, conferir *"Telefone, nome e algum documento (cpf, cnpj ou
  algo assim, se não tiver, dai email)"*; sem isso, o atendimento entra no Luminaris como avulso, com pendência.
- **Hoje (V):** `Customer` não tem documento nem e-mail.
- **Pedido (P):** campos opcionais de documento e e-mail; o bot pede a quem é cliente novo; os dois vêm na lista de
  mudanças.
- **Barrado:** coletar dado pessoal novo depende da pesquisa de LGPD (§6), que ainda não foi feita. Não implementar antes.

### B9 — Cliente por telefone normalizado
- **Hoje (V):** o cliente é achado por texto exato do par canal + contato. O número que chega pela Meta vem sem `+`; pelo
  Twilio, como o provedor manda, sem o prefixo `whatsapp:`.
- **Pedido (P):** comparar telefone só em dígitos; número brasileiro de 10 ou 11 dígitos ganha 55; comparar com e sem o
  nono dígito. Instagram traz um id, não um telefone: fica como está.
- **Pronto quando:** cliente enviado pelo Luminaris como `manual` ou `whatsapp` e que depois escreve pelo WhatsApp cai no
  mesmo cadastro. Como o canal faz parte da comparação, decidir junto o caso `manual` → `whatsapp`.

### B10 — Encaixe vindo da venda
- **Contexto (V):** no Luminaris, vender um serviço que exige agendamento cria um agendamento sozinho, com uma hora de
  duração, proposto para uma hora depois. Na versão que traz a escala (ainda fora da principal), ele vai para o primeiro
  horário livre do mesmo dia e, sem nenhum, fica no proposto como encaixe. Pode vir sem profissional e sem cliente
  cadastrado.
- **Decidido pelo dono:** ele é criado no BotAdmin, que passa a aceitar o encaixe vindo do Luminaris.
- **O que o BotAdmin faz hoje (V):**
  - `allowOverbook` só ignora falta de **recurso**; choque de horário **do mesmo profissional** é recusado mesmo com ele;
  - início no passado é recusado (o envio pode atrasar mais de uma hora se algo estiver fora do ar);
  - profissional é obrigatório, tem de estar ativo e executar o serviço;
  - cliente sem contato vira **um cadastro novo a cada vez**.
- **Pedido (P):** marca `integrationFit` (nome proposto), só pela credencial de integração, que aceite falta de recurso,
  choque do mesmo profissional, início no passado e horário fora do expediente, sem liberar nada disso para o bot.
  Profissional continua obrigatório, ativo e habilitado: sem isso o Luminaris nem envia.
- **Cliente:** venda sem cadastro usa um **cliente avulso único** por conta, de chave reservada `luminaris-avulso`, canal
  `manual`, contato vazio e nome "Cliente avulso (venda)"; não pode virar um registro novo a cada venda.
- **Cancelamento:** se a venda for cancelada ou devolvida, o Luminaris cancela lá só o agendamento que nasceu dela.
- **Pronto quando:** o encaixe aparece na agenda e **ocupa a hora para o bot**; mudar o status ou cancelar depois não
  reexige as checagens dispensadas (P); sem a marca, nada muda.

## 4. Regras de lá que o contrato precisa respeitar

- **O dia do profissional só estreita o da conta (V).** O horário efetivo é o cruzamento dos dois, e conta fechada veta
  todos. Quem a escala põe para trabalhar num dia fechado na conta (o padrão é segunda a sexta, 9h às 18h) não fica
  disponível. **O horário de funcionamento tem de ser ajustado no BotAdmin.**
- **Data sem exceção herda (V).** Folga e férias precisam chegar como data explicitamente fechada
  (`{ enabled: false, intervals: [] }`; o booleano que o tipo de lá ainda aceita é marcado como legado); não enviar a
  data não fecha. Depois da última data enviada vale o horário herdado, por isso o Luminaris envia o horizonte + 14 dias.
- **Profissional sem serviço vinculado não é marcável (V).**
- **Marcação manual não confere horário de funcionamento (V)**; confere choque do profissional, recurso, passado e
  profissional habilitado.
- **Limites de campo (V):** os do contrato abaixo são os dos DTOs de lá. O Luminaris recusa o registro que estourar, sem
  truncar.

## 5. Contrato proposto (v1)

```ts
// Authorization: Bearer <chave>   (uma chave = uma conta)
Account    = { accountId: string, timezone: string, horizonDays: number, contractVersion: 1 }
Key        = string                                   // 1..120; id do registro no Luminaris
DayHours   = { enabled: boolean, intervals: { start: 'HH:MM', end: 'HH:MM' }[] /* ≤5 */ }
ServiceUp  = { name /*≤80*/, durationMin /*5..1440*/, priceCents /*inteiro 0..10_000_000*/,
               description? /*≤2000*/, active: boolean }
EmployeeUp = { name /*≤80*/, role? /*≤60*/, active: boolean, serviceKeys: Key[] /*≤100*/,
               weekly: DayHours[7] | null /* null na v1 */,
               dateOverrides?: Record<'YYYY-MM-DD', DayHours> /*≤366; folga = {enabled:false, intervals:[]}*/ }
CustomerUp = { name /*1..120*/, channel: 'whatsapp'|'manual', contact /*≤120; pode ser vazio se manual*/ }
Change     = { version: number, deleted: boolean, id: string, externalKey: Key|null,
               startAt: string /*ISO UTC*/, endAt: string,
               status: 'pending'|'confirmed'|'completed'|'cancelled'|'no_show',
               serviceId: string|null, serviceKey: Key|null, employeeId: string, employeeKey: Key|null,
               customer: { id: string, externalKey: Key|null, name: string,
                           channel: 'whatsapp'|'instagram'|'manual', contact: string,
                           taxId?: string, email?: string /* B8 */ } | null,
               notes?: string /*≤1000*/ }
// Em remoção: { version, deleted: true, id, externalKey } bastam (P).

GET    /integration/v1/account                                  → Account
PUT    /integration/v1/link          { callbackUrl, secret }
DELETE /integration/v1/link
GET    /integration/v1/{services|employees|customers}?cursor=
       → { items: { id, externalKey: Key|null, name, contact? }[], nextCursor }
POST   /integration/v1/{services|employees|customers|appointments}/:id/key   { key }
PUT    /integration/v1/services/by-key/:key     ServiceUp   → { id }
PUT    /integration/v1/employees/by-key/:key    EmployeeUp  → { id }
PUT    /integration/v1/customers/by-key/:key    CustomerUp  → { id }     // 409: contato já é de outro
       // contato vazio nunca conta como repetido: há vários clientes sem telefone
GET    /integration/v1/appointments/changes?cursor=&limit=  → { items: Change[], nextCursor, hasMore }
GET    /integration/v1/appointments?from=&to=&cursor=       → { items: Change[], nextCursor }  // inclui cancelados
PUT    /integration/v1/appointments/by-key/:key
       { serviceKey, employeeKey, startAt, endAt?, customer: { externalKey } | { name, channel, contact },
         notes?, integrationFit?: true, ifVersion? }         → Change   // integrationFit: B10
POST   /integration/v1/appointments/:id/status  { status, ifVersion? }   → Change
```

- Para remarcar ou cancelar um agendamento criado pelo bot, o Luminaris primeiro adota (grava a chave) e depois usa o
  `PUT by-key` ou a rota de status (P).
- **Erros (P):** 400 corpo inválido ou regra recusada; 401 chave; 404 id ou chave desconhecida; 409 com `code` que
  distinga choque de horário, falta de recurso, versão velha, contato duplicado e chave já usada. O Luminaris mostra o
  motivo à recepção, então o `code` precisa ser estável.

## 6. O que ainda não está decidido

As perguntas de desenho foram respondidas pelo dono em 03/12. Duas mudam o que chega ao BotAdmin:

- o cliente de outra unidade, ou sem unidade principal, marcado pela tela do Luminaris vai como **avulso** (nome e
  contato, sem chave), e o BotAdmin pode abrir um registro próprio para ele;
- venda cancelada ou devolvida só cancela lá o agendamento que a própria venda criou; o marcado pelo bot continua
  marcado.

| Ponto | Situação |
|---|---|
| **LGPD** — base de clientes indo ao BotAdmin, nome e contato enviados na marcação, documento e e-mail novos, retenção e eliminação | **não pesquisado**. Barra o envio de clientes e o B8 |
| Horário de funcionamento da conta | segue editado no BotAdmin (I) |
| Recursos (sala, equipamento) | fora da v1; seguem só no BotAdmin |
| WhatsApp do BotAdmin em produção | não conferido |

## 7. Ordem sugerida

| Etapa | No BotAdmin | Destrava no Luminaris |
|---|---|---|
| 0 | concordar com o contrato (B1, B2, B5) | construir contra um BotAdmin falso |
| 1 | B1, B5, B2 | ligar de verdade e parear |
| 2 | B6, B9 | enviar serviços, profissionais, dias de trabalho e clientes (clientes só depois da LGPD) |
| 3 | B3, B7 | trazer a agenda |
| 4 | B4, B10 | marcar pela tela do Luminaris e o agendamento da venda |
| quando a LGPD liberar | B8 | menos pendências de cliente |

Do lado do Luminaris, o envio dos dias de trabalho ainda espera a escala entrar na versão principal dele.

**Teste conjunto mínimo (P):** ligar; parear sem duplicar; encaixe da venda sobre horário ocupado entra e o bot não
oferece aquela hora; bot marca e aparece no Luminaris; Luminaris marca num horário
ocupado e recebe 409; apagar um cliente no BotAdmin cancela a cópia; derrubar o Luminaris e o bot continuar marcando;
desligar e a edição destravar.
