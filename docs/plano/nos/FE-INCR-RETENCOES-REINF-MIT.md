---
id: "FE-INCR-RETENCOES-REINF-MIT"
tipo: "fe"
dominio: "fiscal"
titulo: "Telas de retenções na fonte, EFD-Reinf e arquivo do MIT"
estado: "planned"
estado_detalhe: "15/12: BRIEF com 4 PRs (cadastro de regime e perfil, aba Retenções, aba Obrigações com a Reinf, MIT); fork ratificado. Retenções sofridas e transmissão ficam fora. Sem 'executa'."
depende_de: ["[[RETENCOES-FONTE]]", "[[EFD-REINF]]", "[[X9]]"]
autorizacao: "dono, chat, 2026-12-15: \"Sim, as telas\", em resposta a \"Começo planejando as telas que faltam?\". Escopo: BRIEF e nota, sem 'executa'; forks ratificados no mesmo dia (D-2026-12-15-TELAS-DP-ESCALA-OBRIGACOES)"
ancora_sdd: "—"
atualizado: "2026-12-15"
prs: []
write_set: ["docs/accounting/FE-INCR-RETENCOES-REINF-MIT-brief.md", "my-app/features/accounting/**", "my-app/lib/services/withholdings.service.ts", "my-app/lib/services/reinf.service.ts", "my-app/lib/services/mitExports.service.ts", "my-app/lib/services/counterparties.service.ts", "my-app/lib/services/accountingDelivery.service.ts", "my-app/public/locales/pt/accounting.json", "my-app/public/locales/en/accounting.json", "server/src/features/accounting/dtos/MitExportDto.ts", "server/src/features/accounting/dtos/WithholdingProfileDto.ts"]
registros: ["server/src/features/accounting/dtos/__tests__/dtoShapeSnapshot.test.ts"]
---
# FE-INCR-RETENCOES-REINF-MIT — Telas de retenções na fonte, EFD-Reinf e arquivo do MIT

**Estado:** `planned` — 15/12: BRIEF com 4 PRs (cadastro de regime e perfil, aba Retenções, aba Obrigações com a Reinf, MIT); fork ratificado. Retenções sofridas e transmissão ficam fora. Sem 'executa'.  
**Autorização:** frontmatter. Cobre o BRIEF e esta nota; não é `executa`.  
**Depende de:** [[RETENCOES-FONTE]], [[EFD-REINF]], [[X9]] (o que cada tela usa já está na `main`)  
**Desbloqueia:** o cadastro do perfil de retenção, a Reinf e o MIT pela tela

## Docs

- [`FE-INCR-RETENCOES-REINF-MIT-brief.md`](../../accounting/FE-INCR-RETENCOES-REINF-MIT-brief.md) — checklist por PR, contratos, bordas e critérios de aceite
- Decisão: [[D-2026-12-15-TELAS-DP-ESCALA-OBRIGACOES]]
