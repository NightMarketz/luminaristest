# Questionário da orquestradora

A orquestradora **só pergunta o que o `detectar-stack` não respondeu** (campo `perguntar[]`) e o que nunca se detecta (blocos A, B, C, H abaixo).
Regra de ouro: **uma pergunta por decisão, com contexto e uma opção recomendada**; nunca pergunta aberta sem resposta-padrão.
Use `AskUserQuestion` (até 4 perguntas por chamada, 2–4 opções, a recomendada primeiro com "(Recomendada)"). Cada resposta cai num campo do config; o campo está entre colchetes.

Pergunta já respondida por evidência (arquivo lido) **não é feita**: a orquestradora diz "detectei X em Y, vou usar" e segue. Dúvida entre rotina e fork? É fork (pergunte).

---

## Bloco A — Identidade e risco (nunca se detecta)  → obrigatório

| # | Pergunta | Opções (1ª = padrão) | Campo |
|---|---|---|---|
| A1 | Em que fase está o projeto? | `em-andamento` (já tem código) · `novo` (do zero) · `legado` (sem testes/doc) | `projeto.fase` |
| A2 | Qual o custo de um erro em produção? | **media** (retrabalho) · baixa (descartável) · alta (dinheiro/dado de cliente) · regulada (lei, fisco, saúde) | `risco.criticidade` |
| A3 | Quem diz se a saída está *certa*? (o oráculo) | humano (você) · fonte primária (lei, norma, spec) · cliente · **nenhum — só os testes** | `risco.oraculo.tipo` |
| A4 | Há ação irreversível? (publicar, cobrar, emitir, apagar, migrar dado real) — liste | texto livre; se vazio, `[]` | `risco.irreversiveis` |
| A5 | Trata dado pessoal/sensível? Há norma (LGPD, GDPR, HIPAA, PCI)? | sim/não + lista | `risco.dados_sensiveis`, `risco.conformidade` |

Efeito: `criticidade ∈ {alta, regulada}` ⇒ revisor independente obrigatório nos caminhos vermelhos, SHA fixado nas Actions, `nivel` mínimo N2.
`oraculo.tipo = nenhum` ⇒ a skill avisa que **o harness só garante coerência interna, não correção** e grava isso em `decisoes`.

## Bloco B — Capacidade (nunca se detecta)  → obrigatório

| # | Pergunta | Padrão | Campo |
|---|---|---|---|
| B1 | Quantas pessoas decidem/revisam? | 1 | `capacidade.humanos` |
| B2 | Quantos agentes em paralelo a máquina/plano aguenta? | 3 | `capacidade.agentes_simultaneos`, `max_subagentes` |
| B3 | Quais modelos usar por papel (planejar / implementar / revisar / barato)? | planejar=o mais forte; implementar=médio; revisar=o mais forte; barato=o menor | `capacidade.modelos` |
| B4 | Janela por sessão antes de fechar etapa (tokens)? | 180000 | `capacidade.tokens_sessao` |
| B5 | A máquina é fraca para tarefa pesada (build/teste completo)? Quantas vagas simultâneas? | 2 | `capacidade.vagas_pesadas` |

## Bloco C — Dono e forks (nunca se detecta)  → obrigatório

| # | Pergunta | Opções | Campo |
|---|---|---|---|
| C1 | Como você quer ser chamado nos documentos? | texto | `projeto.dono` |
| C2 | Que tipos de decisão são **só suas** (o agente para e pergunta)? | produto · regra de negócio crítica · arquitetura · irreversível · custo (marque várias) | `decisoes.forks_do_dono` → `LISTA_DE_PARE` |
| C3 | Idioma da documentação? | pt-BR / en / … | `projeto.idioma_docs` |

## Bloco D — Stack  → só o que o detector não achou

Perguntas geradas de `perguntar[]`: linguagem principal, gerenciador de pacotes (se há mais de um lockfile), framework web, banco, ORM, ferramenta de teste.
Formato: "Detectei `<evidência>`; confirma `<valor>`?" com `Sim` / `Outro`. Nunca pergunte o que o `package.json`/`go.mod`/`pyproject` já diz.

## Bloco E — Arquitetura  → obrigatório (a skill propõe, o dono ajusta)

| # | Pergunta | Como a skill ajuda | Campo |
|---|---|---|---|
| E1 | Quais camadas e em que ordem? | detecta pastas (`controllers/`, `services/`, `repositories/`, `domain/`…) e propõe a ordem | `arquitetura.camadas` |
| E2 | Há algo que o agente **nunca** deve fazer? ("se vai fazer X → PARE") | 3 sugestões a partir da stack (ex.: ORM dentro de controller) | `arquitetura.stop[]` |
| E3 | Há fronteira entre duas tecnologias para o mesmo tipo de dado? (ex.: tabela dinâmica × tabela fixa) | só pergunta se detectar 2+ ORMs/stores | `arquitetura.fronteiras[]` |
| E4 | Multi-tenant? Qual o escopo (empresa, conta, usuário)? | procura `tenant`/`orgId`/`accountId` no schema | `arquitetura.tenancy` |
| E5 | Aceita instalar um verificador de camadas que **quebra o build**? | explica o gate; padrão = sim | `arquitetura.verificador` |

## Bloco F — Convenções  → obrigatório com padrão detectado

| # | Pergunta | Padrão | Campo |
|---|---|---|---|
| F1 | Estilo de commit? | o detectado em `git log` (conventional se ≥ 60% dos 50 últimos) | `convencoes.commits` |
| F2 | Branch base e prefixo? | o detectado (`main`/`master`/`develop`); prefixo `claude/` | `convencoes.branch_base`, `prefixo_branch` |
| F3 | Idioma de identificadores e mensagens de commit? | o detectado | `convencoes.idioma_codigo` |
| F4 | Teto de linhas do `CLAUDE.md` raiz? | 120 | `convencoes.limite_raiz_linhas` |
| F5 | Lint/format já existentes? | detectados | `convencoes.lint`, `format` |

## Bloco G — CI/CD  → obrigatório (a skill propõe a partir do detectado)

| # | Pergunta | Opções | Campo |
|---|---|---|---|
| G1 | Onde roda CI? | github-actions · gitlab-ci · outro · nenhum | `ci_cd.provider` |
| G2 | Que checks **bloqueiam** o merge? | Governance (DoR + auditoria) · Quality (tipos+testes+arquitetura) · Security (SAST+segredos+deps) | `ci_cd.branch_protection.checks_obrigatorios` |
| G3 | Ambientes? | local, staging, produção (marque) | `ci_cd.ambientes` |
| G4 | Como sai uma versão? | ver tabela de estratégia em `presets-stack.md` | `ci_cd.release` |
| G5 | Deploy automático ou manual? Rollback? | **manual** (recomendado até haver teste de rollback) | `ci_cd.deploy` |
| G6 | Há migração de banco? Gate? | detectada pelo ORM | `ci_cd.migracoes` |
| G7 | Quantas aprovações humanas exige o PR? | 0 se há revisor independente; 1 se não | `ci_cd.branch_protection.aprovacoes` |

`branch_protection` é configuração **do servidor** (GitHub/GitLab), não de arquivo: a skill gera o comando/`gh api` e **não o executa** sem pedido explícito (configuração persistente).

## Bloco H — Fluxo e nível de adoção  → obrigatório

| # | Pergunta | Opções | Campo |
|---|---|---|---|
| H1 | Quanto harness quer agora? | **N0** só regras (CLAUDE.md + deny) · N1 + DoR + lacunas + revisor · N2 + merge por risco + execução isolada · N3 + turnos agendados | `fluxo.nivel` |
| H2 | Merge automático do que é verde? | só em N2+; padrão não | `fluxo.merge.automatico_verde` |
| H3 | Caminhos "vermelhos" (risco alto)? | a skill propõe a partir de A2/E (auth, pagamento, schema, CI, regra de agente); dono ajusta | `red_paths[]` |
| H4 | Rotinas agendadas? Horários? | só em N3 | `fluxo.turnos` |
| H5 | Fila de lacunas: domínios e qual é o "crítico"? | propostos a partir do negócio | `fluxo.lacunas.dominios`, `dominio_critico` |

## Fim do questionário

A orquestradora **repete o resumo em 12 linhas** ("o que vou instalar, no nível N?, com estes comandos") e pede um "sim" **antes** de qualquer escrita.
Resposta "não" a um item volta só àquele bloco. Nada é escrito antes do sim; depois do sim, `instalar --aplicar` e `validar-config`.
