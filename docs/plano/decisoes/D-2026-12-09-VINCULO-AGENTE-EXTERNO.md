---
id: "D-2026-12-09-VINCULO-AGENTE-EXTERNO"
tipo: "decisao"
dominio: "plataforma"
titulo: "Agente externo (Grok Bot, agents_chat, BotAdmin…) entra no Luminaris pelo catálogo de ferramentas, como principal próprio vinculado ao usuário, sempre operado por ele; o servidor só devolve os campos da finalidade do vínculo; um modelo só de principal e concessão para chat, teammates e agente externo, nessa ordem"
estado: "decided"
autorizacao: "dono, chat, 2026-12-09: \"o cliente assim como BYOK, traz seu agente tbm, então ele conecta a conta do grok bot, do open bot ou agents_chat ou botAdmin para que possamos linkar a conta do agente externo à conta do nosso usuário\"; depois: \"Agentes externos sempre operados pelo usuário\"; depois da lista de onde o desenho podia estar errado e das respostas do agente a cada ponto, à pergunta \"Uso estas respostas como base do nó 'Vínculo de agente externo'?\": \"Sim pode usar essas respostas\"; depois da apuração de LGPD arts. 12 e 13, BotAdmin e OAuth do MCP, à pergunta \"Aprova a classificação de sensibilidade N0–N5 como está?\": \"Aprovar N0–N5\"; depois, sobre o item em aberto \"o tenant contrata o BotAdmin direto ou o Luminaris o oferece?\": \"O tenant contrata o BotAdmin direto como serviço adicional ao Luminaris\""
atualizado: "2026-12-09"
---
# D-2026-12-09-VINCULO-AGENTE-EXTERNO

**Estado:** `decided`. Nó: [[VINCULO-AGENTE-EXTERNO]]. Consome o [PRE-ADR-TEAMMATES](../../adr/PRE-ADR-TEAMMATES.md)
(classe de ferramenta no código, F-TM-12/13) e o dossiê LGPD `pesquisas-legais/lgpd-teammates-ia-mcp/relatorio.md`
(29/10). Não altera nenhum dos dois.

## A decisão

O cliente traz o próprio agente, como já traz a própria chave de IA (BYOK). Ele vincula a conta do agente externo à
conta dele no Luminaris. O agente usa o **mesmo catálogo de ferramentas** dos teammates (`TOOL_CLASS`), exposto por um
servidor MCP. Não existe um segundo conjunto de ferramentas só para agente externo.

**Agentes externos são sempre operados pelo usuário.** O tenant é o controlador; o Luminaris é o operador; o agente é
operador contratado pelo tenant (mesmo enquadramento do provedor BYOK no dossiê, art. 5º VI–VII e art. 39 da
Lei 13.709/2018).

## Contra quem a trava protege

Em ordem: (1) injeção de prompt, porque o agente lê mensagem de cliente; (2) token vazado; (3) o provedor do modelo do
agente receber o dado (conformidade, não ataque). **O usuário está fora do escopo**: ele é o controlador, vê tudo na tela
e pode abrir os próprios campos. A trava serve para minimizar dado e conter estrago, não para guardar segredo do dono.

## As regras

1. **Principal próprio.** O agente tem id, token e concessões próprios, ligados ao usuário e distintos dele. Hoje as
   policies comparam `actor.id === ownerId` (`teammates/policies`): um token que resolvesse para o `userId` passaria em
   todas como se fosse o dono. Permissão efetiva = concessão ∩ policy; sem concessão, nega.
2. **Só a porta do catálogo.** O agente nunca chama as rotas REST. Ferramenta de gestão de vínculo, token, credencial e
   auditoria é `PROIBIDA` para ele.
3. **O vínculo é assinado na tela do Luminaris**, com reautenticação, nunca pelo canal MCP. O agente só pede o vínculo;
   o pedido fica pendente até o humano aprovar (tela de consentimento do OAuth).
4. **O que o usuário assina é instrução ao operador (art. 39), não consentimento do titular (art. 7º I).** O vínculo
   registra agente, provedor, país, finalidade, categorias de campo, versão do termo, quem assinou, quando e revogação.
   Revogar corta o acesso na hora.
5. **A finalidade do vínculo define os campos** (art. 6º I e III). Ex.: "mensageria e agenda" recebe nome e telefone,
   não CPF nem dado financeiro. Não existe regra única "o bot não vê dado pessoal": é por vínculo.
6. **Pseudonimização por padrão; dado pseudonimizado continua tratado como dado pessoal** (termo e log valem do mesmo
   jeito). Conferir LGPD arts. 12 e 13 no acervo antes do PRE-ADR. O token só é resolvido no servidor para ação que o
   próprio Luminaris executa (ex.: emitir nota). Mensagem a cliente continua com o BotAdmin
   (decisão do dono de 03/12, registrada na memória: o BotAdmin faz WhatsApp e agenda, sem versão nativa): ele recebe o telefone em claro pelo vínculo de mensageria.
7. **DynamicTable nega por padrão.** O sistema não sabe o que uma coluna criada pelo usuário guarda: só sai coluna que o
   usuário marcou no vínculo. Texto livre (observações) fica fora por padrão.
8. **Campo escondido não é consultável.** Filtro, ordenação, agregação e contagem são validados contra a lista de
   campos expostos (400 fora dela). Um teste percorre todo parâmetro de ferramenta que referencia campo. Lacuna
   `L-20261209-055644-8fea`.
9. **Destino travado.** Ação que resolve token só mira destino derivado do próprio registro ou destino cadastrado;
   destino livre é `PROIBIDA`. Mensagem de erro nunca repete valor. Exportação, PDF e anexo ficam fora do v1 para
   agente externo.
10. **Três faixas de confirmação**, contra o carimbo: leitura dentro da concessão é automática; proposta rotineira vai
    em lote com resumo e amostra; dinheiro, fiscal, envio externo e configuração são uma por vez com o conteúdo literal.
    Teto diário por vínculo (valor e número de envios).
11. **Log por envio** (art. 37): quando, qual vínculo, quais categorias de campo, quantos registros; sem o conteúdo.
12. **Uma VPS por cliente (M2):** o servidor MCP roda por instância, **desligado por padrão**, ligado pelo usuário, atrás
    do mesmo proxy, com limite de taxa. Sem gateway central (concentraria o dado de todos os clientes).
13. **Onboarding:** o onboarding próprio continua o caminho padrão. Agente externo só faz onboarding como proposta,
    chamando o mesmo `buildQuickPreset`, e o setup continua one-shot (`canProvision`).

## Ordem

Um modelo só de principal e concessão, aplicado nesta ordem: (1) o chat agente que já existe (lacuna
`L-20261209-055640-840f`: manda dado ao provedor de IA sem lista de campos nem log por envio); (2) os teammates; (3) o
servidor MCP para agente externo. Pelo go-live em 2027, o passo 3 vem depois do essencial.

## Apurado em 09/12, depois da decisão

**LGPD arts. 12 e 13** (dossiê `pesquisas-legais/lgpd-pseudonimizacao-agente-externo/relatorio.md`, acervo ctresb/leis,
texto compilado de 13/10): o token continua dado pessoal. Só o anonimizado sai da lei, e só se não puder ser revertido
"utilizando exclusivamente meios próprios" (art. 12); o Luminaris guarda a tabela token → dado e reverte na hora, que é a
pseudonimização do art. 13 §4º. **A regra 6 fica confirmada.** Leitura em aberto, já resolvida pela mais segura: "meios
próprios" do agente (sem a tabela) × de quem trata o dado na cadeia; o nó adota a segunda.

**BotAdmin** (lido no repositório `carloskbonet/BotAdmin`, privado, `main` de 07/12): é **SaaS multiusuário** numa
instância só — frontend na Vercel, API no Render região `virginia` (EUA), banco Postgres no Neon `sa-east-1` (São Paulo)
(`render.yaml:7`, `DEPLOY.md:123`). Cada usuário guarda a própria chave OpenAI (BYOK), canais WhatsApp/Instagram por Meta
ou Twilio com credencial do usuário. Não há arquivo de MCP nem de OAuth no repositório (busca por nome de arquivo).
Consequências:
- "Operado pelo usuário" vale para **configuração e chave de IA**, não para a **infraestrutura**: quem opera o
  deploy do BotAdmin é operador do tenant **contratado diretamente pelo tenant**, como o provedor BYOK do dossiê de 29/10.
  O dono decidiu que é assim (seção "BotAdmin: contratação" abaixo). Se o Luminaris um dia vender, cobrar ou embutir o
  BotAdmin, ele vira **suboperador do Luminaris** e esta decisão precisa ser revista.
- A API nos EUA já é transferência internacional (art. 33) de todo dado que passa pelo BotAdmin, com ou sem Luminaris.
- Para vincular ao Luminaris, o BotAdmin precisa ganhar cliente MCP com OAuth (trabalho no repositório dele).

**OAuth do MCP** (especificação MCP revisão 2026-07-28, `modelcontextprotocol.io/specification/latest/basic/authorization`):
o F-TM-13 do TEAMMATES trata o Luminaris como **cliente** MCP. Para o agente externo, o Luminaris é o **servidor**, e
isso é trabalho deste nó, não pré-requisito herdado. O que a especificação exige do lado do servidor:
- OAuth 2.1; o servidor MCP **MUST** publicar Protected Resource Metadata (RFC 9728) e indicar o servidor de
  autorização no `WWW-Authenticate` ou em URI conhecida; o servidor de autorização **MUST** ter metadata (RFC 8414 ou
  OIDC Discovery).
- Token só no cabeçalho `Authorization: Bearer`, nunca na query string; o servidor **MUST** validar a audiência
  (RFC 8707) e **MUST NOT** repassar o token do agente a outro serviço.
- Escopos anunciados no `WWW-Authenticate`; falta de escopo responde 403 `insufficient_scope`, e o cliente pede mais
  escopo (step-up). Aqui o step-up volta à tela de consentimento do Luminaris (regra 3).
- Registro de cliente, em ordem de preferência: pré-registro; **Client ID Metadata Document** (`client_id` é uma URL
  https do agente); Dynamic Client Registration, **descontinuado** nesta revisão. O cliente usa PKCE S256.
- Autorização é opcional no protocolo; aqui é obrigatória.

Desenho que decorre disso (proposta para o PRE-ADR): cada instância do M2 é o próprio servidor de autorização (o login do
usuário já está nela), emite token com audiência = URL da instância, escopo = finalidade do vínculo, e aceita só
`client_id` de uma lista de agentes que o usuário aprovou.

## BotAdmin: contratação (dono, chat, 2026-12-09: "O tenant contrata o BotAdmin direto como serviço adicional ao Luminaris")

- O BotAdmin é **operador do tenant**, contratado por ele direto: contrato, termos de uso, cobrança e a base da
  transferência internacional (art. 33, API nos EUA) ficam entre o tenant e o BotAdmin. O Luminaris não é parte nem
  suboperador.
- "Serviço adicional" quer dizer que o Luminaris pode apresentar o BotAdmin como complemento, sem vender, cobrar nem
  embutir. Se isso mudar, vale a última frase da consequência acima.
- Do lado do Luminaris nada muda nas regras: ele envia ao BotAdmin só o que o termo do vínculo instrui (regra 4,
  art. 39), só pela finalidade de mensageria e agenda (classificação N2) e registra cada envio (regra 11, art. 37).
- A tela do vínculo mostra ao tenant que o BotAdmin é contratado à parte e roda nos EUA (provedor e país do vínculo, regra 4).

## Em aberto (não decidido aqui)

- **OpenBot:** a nota [[TEAMMATES]] registra (29/10) que é app desktop de terceiro, sem API e com licença PolyForm
  Noncommercial 1.0.0. Não foi verificado se ele funciona como cliente MCP. Grok Bot e agents_chat também não.
- **Pergunta ao advogado:** "Um termo de vinculação assinado pelo tenant, que instrui o Luminaris a enviar categorias
  de campo definidas a um agente de terceiro, cumpre o art. 39 sem DPA direto tenant↔agente? Em que casos precisa de
  cláusulas-padrão da ANPD além dele?"
- **Lacunas L1 e L2 do dossiê** (termos de API de cada provedor; região da VPS) valem também para cada agente externo.

## Classificação de sensibilidade (dono, chat, 2026-12-09: "Aprovar N0–N5")

| Nível | O que entra | Para o agente externo |
|---|---|---|
| N0 Estrutura | nome de tabela e campo, schema, contagem sem filtro em campo oculto | sempre (é a descoberta) |
| N1 Operacional | status, datas, quantidades, preço de catálogo, horário livre, token do registro | aberto pelas finalidades que o pedem |
| N2 Contato | nome, telefone, e-mail, endereço | só finalidades mensageria, agenda e cobrança |
| N3 Pessoal e financeiro | CPF, RG, dado bancário, salário, saldo ou valor por pessoa identificável | só com marcação campo a campo pelo usuário, sempre `PROPOSTA` |
| N4 Sensível (art. 5º II) | saúde (ex.: alergia na ficha do salão), biometria, dado de criança | fora do v1 (`PROIBIDA`) |
| N5 Segredo | senha, token, credencial, certificado A1, chave de IA | `PROIBIDA` sempre |

- Texto livre e anexo: N3 até o usuário dizer o contrário.
- Coluna de DynamicTable criada pelo usuário: N3 até ser classificada; coluna de preset já vem classificada pelo preset.
- Model Prisma first-class: classificado no código pelo módulo dono, como a allowlist de auditoria.
