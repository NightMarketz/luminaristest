---
id: "D-2026-12-03-BOTADMIN-FORKS"
tipo: "decisao"
dominio: "plataforma"
titulo: "Integração Luminaris ↔ BotAdmin — os 17 forks (F-IB-1..17) decididos em questionário"
estado: "decided"
autorizacao: "dono, chat, 2026-12-03: \"Sim, abrir questionário\" e, para F-IB-14..17, \"Sim, abrir\", com as respostas abaixo"
atualizado: "2026-12-03"
---
# D-2026-12-03-BOTADMIN-FORKS — cédula da integração com o BotAdmin

**Estado:** `decided`  
**Autorização:** dono, chat, 2026-12-03, questionário. Não é "executa": nenhum código.  
**Depende de:** [[D-2026-12-03-BOTADMIN-AGENDA]]  
**Desbloqueia:** [[BOTADMIN-SYNC]]

Desenho e caminhos de cada fork: [`PRE-ADR-INTEGRA-BOTADMIN`](../../adr/PRE-ADR-INTEGRA-BOTADMIN.md).

| Fork | Assunto | Resposta do dono (literal) | Contra a recomendação? |
|---|---|---|---|
| F-IB-1 | transporte | "API mais aviso do BotAdmin" | sim: o aviso entra já na v1 |
| F-IB-2 | marcar pela tela do Luminaris | "Pede ao BotAdmin (Recomendado)" | não |
| F-IB-3 | unidades | "Uma conta por unidade (Recomendado)" | não |
| F-IB-4 | cliente do WhatsApp | "Precisa garantir que não venha duplicado, então bate mais informações para garantir"; depois "Telefone, nome e algum documento (cpf, cnpj ou algo assim, se não tiver, dai email)"; sem nenhum cadastro: "Avulso e pendência (Recomendado)" | sim: regra de conferência própria |
| F-IB-5 | quais clientes vão | "Base inteira"; dados: "Nome e telefone (Recomendado)"; por conta: "Só os da unidade" | sim |
| F-IB-6 | atendido / faltou | "Luminaris (Recomendado)" | não |
| F-IB-7 | a cópia da agenda | "Mesma agenda, travada (Recomendado)" | não |
| F-IB-8 | estado da integração | "Tabelas fixas (Recomendado)" | não |
| F-IB-9 | dias de trabalho do profissional | primeiro: "Escala é diferente de horario livre. Escala é de departamento pessoal, o BotAdmin marca para clientes, vc está confundindo as coisas"; à pergunta refeita: "Luminaris informa (Recomendado)" | não |
| F-IB-10 | edição no BotAdmin | "Travado no Luminaris, se estiver com conexão com o Luminaris deve travar as edições" | trava pelo estado da ligação |
| F-IB-11 | primeira ligação | "Pareamento assistido (Recomendado)" | não |
| F-IB-12 | agendamento criado pela venda | "Cria e envia (Recomendado)" | não |
| F-IB-13 | serviços por unidade | "Todos os ativos (Recomendado)" | não |
| F-IB-14 | cliente de outra unidade ou sem principal | "Marcar como avulso (Recomendado)" | não |
| F-IB-15 | venda recusada pelo BotAdmin | "Pedir encaixe ao BotAdmin (Recomendado)" | não |
| F-IB-16 | cancelar a venda | "Só o nascido da venda (Recomendado)" | não |
| F-IB-17 | registro sem par no BotAdmin | "Só permitir inativar (Recomendado)" | não |

**O que cada opção de F-IB-14..17 dizia no questionário:**
- 14: vão só nome e contato, sem vincular ao cadastro; aqui o agendamento continua apontando para o cliente escolhido; o
  BotAdmin pode abrir um registro próprio.
- 15: o BotAdmin passa a aceitar, só vindo do Luminaris, horário ocupado e início no passado; sem profissional habilitado
  fica só aqui, com pendência; venda sem cliente cadastrado usa um "avulso" único; o encaixe ocupa a hora para o bot.
- 16: o agendamento criado pela própria venda é cancelado lá; o que o cliente marcou pelo BotAdmin continua marcado e
  vira pendência.
- 17: dá para aposentar o que sobrou, sem criar nem editar nada lá.

**Complemento de F-IB-16, confirmado depois:** à pergunta "Venda cancelada: a cópia daqui deve ficar cancelada até
alguém resolver a pendência?", o dono respondeu "Manter cancelada". As duas agendas divergem de propósito até a
pendência fechar.

**Leituras da sessão em F-IB-15..17 (grau: inferido; detalhe no item 33 do BRIEF):**
- "Pelo BotAdmin" em F-IB-16 vale para tudo que não nasceu da venda, inclusive o marcado pela tela do Luminaris e o vindo
  do pareamento.
- A pendência fecha cancelando lá, ou por "ignorar", que volta a cópia a marcada.
- A linha sem profissional fica só no Luminaris; ganha um pelo comando de remarcar, que então a cria no BotAdmin.
- O encaixe também dispensa falta de recurso e horário fora do expediente.
- Registro sem par e sem chave não pode ser reativado.

**Vocabulário (da correção em F-IB-9):** *escala* é do departamento pessoal (quando a pessoa trabalha, folga, férias).
*Horário livre* para o cliente e a marcação são do BotAdmin. A escala só informa a ele quando o profissional trabalha.

**Leitura da sessão em F-IB-4 com F-IB-5 (grau: inferido):** os clientes da base enviada voltam do BotAdmin já com a
chave do Luminaris, reconhecidos lá só pelo contato. A conferência de telefone, nome e documento vale para quem chega
sem chave, ou seja, fora da base.

F-IB-14 surgiu ao escrever as respostas dos 13 primeiros; F-IB-15 a 17, ao escrever o pedido ao BotAdmin.

**Leitura da sessão em F-IB-10 (grau: inferido):** a edição trava **no BotAdmin** enquanto a conta estiver ligada ao
Luminaris; uma queda de rede não destrava, desligar a integração destrava.
