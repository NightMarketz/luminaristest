---
id: "FE-INCR-DP"
tipo: "fe"
dominio: "pessoal"
titulo: "Telas do Departamento Pessoal: cadastros, vínculos e folha"
estado: "inflight"
estado_detalhe: "22/12 (revisão contra a `main`): PR-0 (listas paginadas, CPF mascarado, respostas em Zod) em `main` (#1633). Faltam PR-1 a PR-4; o PR-4 (folha e holerite) espera o PR-5 do F2 do [[PES-4]] · Antes — 15/12: BRIEF com 5 PRs (PR-0 de servidor, cadastros, pessoas e vínculos, eventos, folha); forks ratificados. O PR-4 (folha e holerite) espera o PR-5 do F2 do PES-4. Sem 'executa'."
depende_de: ["[[PES-4]]"]
autorizacao: "dono, chat, 2026-12-15: \"Sim, as telas\", em resposta a \"Começo planejando as telas que faltam?\". Escopo: BRIEF e nota, sem 'executa'; forks ratificados no mesmo dia (D-2026-12-15-TELAS-DP-ESCALA-OBRIGACOES)"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: ["#1633"]
write_set: ["docs/accounting/FE-INCR-DP-brief.md", "my-app/pages/pessoal/**", "my-app/features/pessoal/**", "my-app/components/layout/Navbar.tsx", "my-app/public/locales/pt/pessoal.json", "my-app/public/locales/en/pessoal.json", "my-app/next-i18next.config.js", "my-app/lib/services/dp.service.ts", "my-app/types/contracts/dp/**", "server/src/features/dp/**", "server/src/routes/dp.ts"]
registros: ["server/public/openapi.json", "server/src/features/accounting/dtos/__tests__/dtoShapeSnapshot.test.ts"]
---
# FE-INCR-DP — Telas do Departamento Pessoal: cadastros, vínculos e folha

**Estado:** `inflight` — 22/12 (revisão contra a `main`): PR-0 (listas paginadas, CPF mascarado, respostas em Zod) em `main` (#1633). Faltam PR-1 a PR-4; o PR-4 (folha e holerite) espera o PR-5 do F2 do [[PES-4]] · Antes — 15/12: BRIEF com 5 PRs (PR-0 de servidor, cadastros, pessoas e vínculos, eventos, folha); forks ratificados. O PR-4 (folha e holerite) espera o PR-5 do F2 do PES-4. Sem 'executa'.  
**Autorização:** frontmatter. Cobre o BRIEF e esta nota; não é `executa`.  
**Depende de:** [[PES-4]] (F0 e F1 na `main`; o PR-4 espera o PR-5 do F2)  
**Desbloqueia:** o uso do DP pela tela; reúne o `FE-INCR-DP-CADASTROS` citado no [[PES-4]]

## Docs

- [`FE-INCR-DP-brief.md`](../../accounting/FE-INCR-DP-brief.md) — checklist por PR, contratos, bordas e critérios de aceite
- Decisão: [[D-2026-12-15-TELAS-DP-ESCALA-OBRIGACOES]]
