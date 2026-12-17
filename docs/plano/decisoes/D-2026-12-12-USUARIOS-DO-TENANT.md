---
id: "D-2026-12-12-USUARIOS-DO-TENANT"
tipo: "decisao"
dominio: "plataforma"
titulo: "Usuários de funcionário e papéis do tenant: forks F-UT-1..12 ratificados pelo dono"
estado: "decided"
autorizacao: "dono, questionário, 2026-12-12 (sessão 'custom-systems-level'): F-MP-24 (b) abriu o nó; F-UT-1..12 ratificados com as respostas do §2; código só com executa por fase (nenhum dado até 13/12)"
atualizado: "2026-12-13"
---
# D-2026-12-12-USUARIOS-DO-TENANT

> **Completada em 17/12/2026** por [D-2026-12-17-USUARIOS-DO-TENANT-EXECUTA](D-2026-12-17-USUARIOS-DO-TENANT-EXECUTA.md): o `executa` de UT-1 a UT-5 e da PR-PERM-NFCE foi dado. O texto
> abaixo fica como estava em 13/12, inclusive onde diz que nenhum `executa` foi dado.

**Estado:** `decided`. O §1 é a decisão que abriu o nó e o §2 é a ratificação dos forks do
[PRE-ADR-USUARIOS-DO-TENANT](../../adr/PRE-ADR-USUARIOS-DO-TENANT.md). As duas aconteceram no mesmo dia e no mesmo
questionário. Nó: [[USUARIOS-DO-TENANT]]. BRIEF: `docs/accounting/BE-INCR-USUARIOS-DO-TENANT-brief.md`.

**Fonte:** respostas ao questionário (`AskUserQuestion`) da sessão de planejamento de MODULOS-DE-PARCEIROS, em
12/12/2026. Cada rótulo foi conferido no transcript da sessão na máquina do dono, buscando por "Your questions have been
answered". Os horários estão em UTC.

## 1. Origem do nó: F-MP-24 (MODULOS-DE-PARCEIROS)

| Fork | Pergunta (resumo) | Resposta |
|---|---|---|
| F-MP-24 (20:24) | A função da tela (recepção, gerente…) é só organização do menu ou controle de acesso? Hoje o cliente tem um único login | "(b) Controle de acesso" (contra a recomendação "(a)") |

Consequência registrada no BRIEF de parceiros: a etapa "Telas" sai do E7.1 para o E7.6, que só abre depois deste nó.
O §F-MP-24 do BRIEF de parceiros está em `docs/accounting/modulos-de-parceiros/00-base.md` (PR #1592) e o E7.6 em
`docs/accounting/modulos-de-parceiros/e7.md` (PR #1597). Os dois vêm da divisão do #1583, fechado sem merge em 13/12.
Lacuna de origem: `L-20261212-202114-f7b2`.

## 2. Ratificação dos forks F-UT-1..12 (dono, questionário, 12/12/2026)

As perguntas abaixo estão resumidas. A resposta é o rótulo que o dono marcou, ou o texto livre que ele escreveu.

| Fork | Pergunta (resumo) | Resposta |
|---|---|---|
| F-UT-1 (22:13) | O que é o login do funcionário? Recomendado (a): `User` comum ligado à empresa por um vínculo novo | "(a) User comum (Recomendado)" |
| F-UT-2 (22:16) | O login do funcionário fica preso a uma empresa só? Recomendado (a) na v1 | "(a) Uma empresa (Recomendado)" |
| F-UT-3 (22:17) | Como as rotas sabem de qual empresa é o dado? Recomendado (b): `tenantUserId` separado de `userId`, migração por família de rotas, 403 até migrar | "(b) tenantUserId + 403 (Recomendado)" |
| F-UT-4 (22:25) | Como é o papel? Recomendado (b): papel por empresa com capacidades do núcleo + acesso por tabela + telas da função, somados | "(b) Papel por empresa (Recomendado)" |
| F-UT-5 (22:32) | O funcionário pode ser limitado a uma unidade? Recomendado (b): lista de unidades no vínculo, vazia = todas, fora = 404 | "(b) Unidades no membro (Recomendado)" |
| F-UT-6 (22:34) | Que acesso uma tela da função dá às tabelas dela? Recomendado (b): escrita onde há formulário ou kanban, leitura no resto | Texto livre, **fora das opções**: "Em vez de vc tentar advinhar, crie recomendados intuitivos e deixe o dono editar as permissões a vontade" |
| F-UT-7 (22:38) | Dono da empresa × `ADMIN`: hoje só o `ADMIN` da plataforma instala ou sincroniza módulo. Recomendado (b): o dono tem tudo da própria empresa, inclusive instalar módulo | "(a) Mantém só ADMIN" (**contra a recomendação**) |
| F-UT-7, efeito no guia (22:47) | Com a (a), o cliente não confirma nada sozinho no guia contínuo (módulo, tela, somente leitura). Era essa a intenção? | "Só a Luminaris confirma" |
| F-UT-8 (22:40) | Onde fica o registro de quem convidou, deu papel ou desligou? Recomendado (a): a trilha atual, com a unidade reservada `'*'` | "(a) Trilha atual, unidade '*' (Recomendado)" |
| F-UT-9 (22:40) | Como o funcionário recebe o convite? Recomendado (a): link de uso único, válido por 7 dias | "(a) Link de 7 dias (Recomendado)" |
| F-UT-10 (22:41) | O que acontece ao desligar? Recomendado (a): vínculo desligado e sessão derrubada na mesma transação; login e autoria preservados | "(a) Desliga e preserva (Recomendado)" |
| F-UT-11 (22:43) | Cobrar por funcionário? Recomendado (a) na v1: incluso, teto técnico de 50 (ativos + convites pendentes) | "(a) Incluso, teto 50 (Recomendado)" |
| F-UT-12 (22:44) | Quem gerencia os funcionários? Recomendado (b): o dono + quem tiver "gerenciar membros", com trava contra escalada | "(b) Dono + delegado (Recomendado)" |

## 3. Leitura do agente das duas respostas fora da recomendação

Esta seção é a leitura do agente. Ela vale até o dono corrigir.

- **F-UT-6, leitura (d):**
  - nada é deduzido em tempo de execução;
  - ao ligar uma tela com `persona` a um papel, o sistema grava no `TenantRole` concessões recomendadas: `form`/`kanban` → `WRITE`; só `table`/`calendar`/`chart`/`kpi` → `READ`;
  - as concessões gravadas valem na hora, e o dono as edita ou remove à vontade;
  - nova sincronização da tela nunca sobrescreve edição do dono;
  - os papéis iniciais recomendados também são editáveis.
  - Detalhe no PRE-ADR §3.3 e no item 25 do BRIEF.
- **F-UT-7 (a) com "Só a Luminaris confirma":**
  - instalar, sincronizar e pôr módulo em somente leitura continuam só `ADMIN` (`canAdministerPresets`);
  - não há capacidade `modules.manage`;
  - no guia contínuo, o dono da conta conversa e pede; o `ADMIN` da Luminaris confirma e aplica (itens 61–63 de `docs/accounting/modulos-de-parceiros/e7.md`, #1597);
  - a leitura de dado de tenant pelo `ADMIN` global segue como lacuna `L-20261212-220008-34d4`.

## 4. O que não muda

- O contador continua pelo `AccountantAssignment` e pelo `resolveGovernance`; não vira membro.
- O contrato §2.1 continua valendo: nenhum serviço novo entra no motor DynamicTable.
- Nenhum `executa` foi dado. Cada fase UT-1..UT-5 pede o seu, a começar pela UT-1.
