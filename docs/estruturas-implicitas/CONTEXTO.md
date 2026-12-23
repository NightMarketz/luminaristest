# Contexto do repositório para a auditoria de estruturas implícitas

> **Retrato de 10/11/2026.** Contexto daquela data; o estado atual dos achados é o do [CORRECOES.md](CORRECOES.md); executar exige autorização própria do dono.

> **Confirmado pelo dono em 2026-11-10** (chat: mandou disparar a descoberta dos demais temas com o contexto como estava). Mudança
> neste arquivo depois da confirmação é do dono; a skill `estruturas-implicitas` só o lê.

Este arquivo é preenchido uma vez e colado igual no campo `{{BLOCO_DE_CONTEXTO}}` dos prompts de descoberta e de implementação.
O bloco é a seção abaixo. As duas seções seguintes preenchem os campos que os blocos de tema deixam por repositório.

## Contexto do repositório

- **Stack:** monorepo TypeScript.
  - `server/`: Express + Prisma sobre SQLite, camadas Route→Controller→Service→Repository→Prisma (+ Policy), DTO em Zod 4, Jest
    (projetos `unit` e `integration`), `fast-check` presente.
  - `my-app/`: Next.js Pages Router, React, Vitest. Sem biblioteca de estado, sem Zod e sem `fast-check`.
- **Escopo da varredura:** `server/src/**`, `server/prisma/schema.prisma` e `my-app/**` (código de aplicação).
- **Fora de escopo:** `node_modules/`, `.next/`, `dist/`, `docs/`, `scripts/`, `governance/`, `.claude/`, o repositório da landing.
  Arquivos de teste e `server/prisma/migrations/**` são lidos só como evidência.
- **Pasta dos inventários:** `docs/estruturas-implicitas/`
- **Testes** (sempre com escopo; a suíte inteira é do CI, regra em `docs/operating-manual/TESTES.md`):
  - server, unidade: `cd server && npx jest <caminho> --selectProjects unit`
  - server, integração, um arquivo por vez: `cd server && npx jest <caminho> --selectProjects integration --runInBand --forceExit`
  - front: `cd my-app && npx vitest run <caminho>`
  - tudo que depende do que mudou: `npm run test:changed` (em `server/` e em `my-app/`)
- **Tipos:** `cd server && npx tsc --noEmit` e `npx tsc --noEmit -p tsconfig.test.json`; `cd my-app && npx tsc --noEmit` e `npm run test:types`
- **Lint:** `cd server && npm run lint`; `cd my-app && npm run lint:gate`. Fronteiras: `npm run check:arch` nos dois.
- **Build:** `cd server && npm run build`; `cd my-app && npm run build`
- **Zonas proibidas:**
  - `server/prisma/schema.prisma` e `server/prisma/migrations/**`;
  - valores persistidos de status e de enum (os literais das constantes `*_STATUSES` e qualquer literal gravado em coluna);
  - contratos de API: `server/public/openapi.json`, o snapshot de DTO (`dtoShapeSnapshot`) e os tipos de payload gerados para o front;
  - autenticação e sessão: `server/src/middleware/auth.ts`, `server/src/routes/auth.ts`, `withAuth`;
  - pagamento: provider de cobrança, `CollectionCharge`, `PaymentAccount` e o webhook;
  - transmissão fiscal e assinatura: envio, cancelamento e inutilização de DF-e, assinador local, Reinf;
  - `DynamicTableService.ts` e o motor de plugins (reflexo STOP do `CLAUDE.md`);
  - baselines de gate (`.dependency-cruiser-known-violations.json` só encolhe);
  - `docs/plano/gates/**` e runbooks de gate humano; `docs/audit/**` não se recria.
- **Convenções do projeto que prevalecem:** `CLAUDE.md` (raiz, `server/`, `my-app/`), `.claude/skills/_ARCHITECTURE-CONTRACT.md`,
  `.claude/skills/_OPERATING-GATES.md`, `.claude/skills/_REUSE-CRITERION.md`, `docs/adr/` (índice em `docs/adr/INDEX.md`),
  `docs/operating-manual/TESTES.md` e `docs/plano/decisoes/D-2026-10-28-FLUXO-AUTONOMO.md`.

## Formas-alvo por tema

Os blocos de tema têm um campo `{{...}}` na forma-alvo. O valor para este repositório:

| Tema | Campo | Valor |
|---|---|---|
| A (SM) | forma em TypeScript | união discriminada para os estados, tabela de transições `as const` como fonte única, switch exaustivo com verificação `never`. Neste repositório a tabela é `<X>_TRANSITIONS satisfies TransitionTable<Status>` sobre `<X>_STATUSES as const` (`server/src/lib/lifecycle.ts`, forma do `docs/adr/PRE-ADR-LIFECYCLE-TRANSITIONS.md`), e a escrita de status no repositório é por CAS (`updateMany` com o status de origem no `where`) |
| B (INV) | biblioteca de teste de propriedade | `fast-check`, só em `server/`. Em `my-app/` não há: a propriedade se escreve no server ou vira teste de exemplo em Vitest |
| C (BRD) | biblioteca de validação | Zod 4 nos DTOs de `server/`, com o tipo derivado do schema. O front usa os tipos gerados do snapshot de DTO e não importa do backend |

Os temas D, E, F e G não têm campo a preencher.

## Parâmetros

- **N** (item 3 do fechamento): 10.

## Encaixe com as regras do Luminaris

- A skill existe por exceção do dono (chat, 2026-11-09) à regra "não monte aparato de auditoria novo" do `CLAUDE.md`.
- Achado de Classe = Correção aprovado não é implementado de mão livre: vira linha priorizada no `docs/operating-manual/GAP-MAP.md` e
  entra pela `sessao-instrumentacao` e depois pela `sessao-correcao`.
- Um PR por ficha, pilha de no máximo 2, nenhuma sessão mergeia fora da maestro.
- No tema G a descoberta não pesquisa norma. Suspeita vira questão aberta, e a conferência segue
  `docs/operating-manual/VERIFICACAO-LEGAL.md` na triagem.
- No tema F, o isolamento entre clientes do módulo contábil é o `AccountingScope`.
