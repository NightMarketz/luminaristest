---
tipo: "destino"
secao_sdd: "§IV.4"
titulo: "Pendências vivas dos planos técnicos antigos"
---
> Migrado **verbatim** do `SDD-LUMINARIS.md` (snapshot de 23/09/2026) em 2026-12-02, linhas 2497–2527 do arquivo original, quando o SDD foi retirado do repositório (`git show cdf5d36ec:docs/SDD-LUMINARIS.md`). Só os caminhos relativos dos links foram ajustados. **Horizonte: definição de pronto e gatilhos; não é fila.**

# IV.4 Pendências vivas dos planos técnicos antigos

> **Pendências herdadas — NÃO ratificadas, NÃO são fila.** Triagem somente-leitura de 2026-09-23 (agente separado,
> grep em `634adab8`) dos 7 planos técnicos antigos. Documentos inteiramente fechados ou obsoletos:
> `SKILLS_PLAN.md` (taxonomia de skills substituída), `reports/kpi_engine_roadmap.md`, `server/TEST_ROLLOUT_PLAN.md`
> (amostra de 3 confirma FEITO; Stage 7 obsoleta por SQLite). Ausência de grep é evidência fraca — **reconfirme
> antes de agir**. Cada item só vira trabalho entrando na §M5.1 com autorização citável do dono.

| # | Pendência | Estado | Evidência | Fonte |
|---|---|---|---|---|
| H-1 | Histórico do chat/LLM vem do **cliente** — servidor não carrega histórico próprio | ABERTO | `ChatDto.ts:15`, `ChatService.ts:121` | `REVIEW_BACKLOG.md:145` |
| H-2 | `@@unique([userId, internalName])` na DynamicTable (hoje só `@@index([userId])`) | ABERTO | `schema.prisma` model DynamicTable | `reports/plano_atomicidade_tenancy.md:297-305` (A2.4) |
| H-3 | Defesa contra prompt injection (delimitador/nonce) | ABERTO (inferido) | nada em `features/chat` | `reports/plano_de_correcoes.md:178` (4.8) |
| H-4 | Hardening HTTP: `json()` sem `limit`; rate limit no `/register`; request-id no log; `npm audit` bloqueante; Dependabot | ABERTO | `app.ts:50`; `auth.ts:17`; `ci.yml:52` `continue-on-error`; sem `.github/dependabot.yml` | `server/BACKEND_HARDENING_PLAN.md:206-229` |
| H-5 | Normalização de e-mail (lowercase) em `features/users` | ABERTO | nenhum `toLowerCase` | `REVIEW_BACKLOG.md:185`; `BACKEND_HARDENING_PLAN.md:230` |
| H-6 | Watchdog/fila para documento preso em `PROCESSING` | ABERTO (inferido) | nenhum job de watchdog | `reports/plano_de_correcoes.md:176` (4.5) |
| H-7 | Script de backfill para pontos Qdrant legados sem `userId` | ABERTO / NÃO VERIFICADO | nenhum script em `server/scripts/` | `plano_atomicidade_tenancy.md:81-85` (B1.5) |
| H-8 | Matriz de tenancy cross-recurso (`tenancy.spec.ts`) | ABERTO (parcial) | há isolamento por feature, não matriz | `plano_atomicidade_tenancy.md:152-153` (B3.3) |
| H-9 | Superfície órfã: chatMessages get/update/delete e chatInstances `getInstanceById` sem rota; type guards `isXDto` sem uso | ABERTO | `ChatMessageService.ts:141,216,259`; `ChatInstanceService.ts:94`; `ChatInstanceDto.ts:116-143` | `REVIEW_BACKLOG.md:37-49,149-156` |
| H-10 | `search` × `searchVectors` duplicados | ABERTO | `VectorRepository.ts:130,226` | `REVIEW_BACKLOG.md:141` |
| H-11 | Testes dos side-effects profundos do finalize do SalesPlugin | ABERTO | o próprio teste admite: `plugins.integration.test.ts:16-19` | `REVIEW_BACKLOG.md:96` |
| H-12 | Validador de cross-reference dos módulos de preset | ABERTO (inferido) | sem teste de `immutableAfter` em `presets/__tests__` | `REVIEW_BACKLOG.md:114` |
| H-13 | Asterisco de `requiredIf` no DynamicForm (FE) | ABERTO | `requiredIf` ausente em `my-app` | `REVIEW_BACKLOG.md:237` |
| H-14 | Ordem das abas do dashboard por `updatedAt` | ABERTO | `DashboardLayoutRepository.ts:56` | `REVIEW_BACKLOG.md:159` |
| H-15 | TOCTOU do último admin (fora de tx; pouco relevante sob SQLite) | ABERTO | `UserService.ts:211,285` | `REVIEW_BACKLOG.md` |
| H-16 | `as any` sistêmico — 424 → 244 em `server/src` | ABERTO (parcial) | contagem por grep | `reports/plano_de_correcoes.md` (3.8) |
| H-17 | **Decisões de produto pendentes:** persistir reports; diretório de equipe; `structuredData` (religar UI ou aposentar — FE não chama `/api/structured-data`); RBAC `AccountMember` | ABERTO (produto — do dono) | nenhum model/rota | `REVIEW_BACKLOG.md:239-253`; `plano_de_correcoes.md:140` (3.3) |
| H-18 | Não verificados: redação de PII em log (2.3), doc LGPD (2.12), focus trap do Modal (3.5), hooks de chat duplicados (3.10), 4.3/4.7/4.9; `description` morto no preset, delta de erro do login no FE, vetores Qdrant legados, labels PT | NÃO VERIFICADO | — | `plano_de_correcoes.md`; `REVIEW_BACKLOG.md` |

