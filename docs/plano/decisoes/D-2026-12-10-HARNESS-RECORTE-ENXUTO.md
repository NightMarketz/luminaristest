---
id: "D-2026-12-10-HARNESS-RECORTE-ENXUTO"
tipo: "decisao"
dominio: "processo"
titulo: "Recorte enxuto do programa HARNESS (F-I reduzidas a 1 lote de 5 peças; J/LGPD desacoplado)"
estado: "decided"
autorizacao: "dono, chat OpenBot (dr eggbot v2), 2026-12-10: 'Pode alterar o planejamento' após diagnóstico dos 16 blocos de F-I"
atualizado: "2026-12-10"
---
# D-2026-12-10-HARNESS-RECORTE-ENXUTO

**Estado:** `decided` — emenda de escopo aprovada pelo dono em 2026-12-10.

**Emenda:** [D-2026-12-02-LINHA-DETERMINISTICA](D-2026-12-02-LINHA-DETERMINISTICA.md), [[HARNESS]], [[HARNESS-LGPD]] e
[HARNESS-LINHA-DETERMINISTICA-brief.md](../../operating-manual/HARNESS-LINHA-DETERMINISTICA-brief.md).

## 1. Diagnóstico que motivou o recorte (medido em 2026-12-10)

- Dos últimos 50 commits na `main`, 41 eram de processo, governança, harness ou infra contra 9 de produto/bugs, além de
  14 commits acumulados na branch longa `integration/harness`.
- Parte relevante das fases H e I já foi entregue fora do programa original (deploy/rollback e restore-check na `main`;
  detectores 0-token e ponte OpenBot/T3 em `Shared/frota/`).
- Manter F, G, H e I inteiras criaria duplicação com OpenBot/T3 e alto custo contínuo de manutenção (6 subagentes
  extras, Bancada RS/golden tasks e gates de metadados de baixo retorno imediato).

## 2. Itens já entregues (não reconstruir)

- **Fases `P0`, `C`, `B`, `D`, `E-1`, `E-2` e `CF-1`** (entregues na `main` e em `integration/harness`).
- **`H4` (deploy/rollback por digest) e `H5` (`server/scripts/restore-check.mjs`):** já entregues na `main` (PRs `#1537`
  e `#1553`).
- **Parte do `H6` (`/health`, `/health/live`, `/health/ready` devolvendo `release`):** já entregue em `server/src/app.ts`;
  falta apenas gravar `release` em `server/src/lib/logger.ts`.
- **`I1`, `I4` e `I5` (detectores 0-token `SEM_MUDANCA` e ponte OpenBot <-> T3):** já operam fora do repositório em
  `Shared/frota/` (`orquestrador_0token.py`, `vigia_t3_0token.py`, `listener_pr_0token.py`, `portao_t3_0token.py`). Não
  duplicar em `harness/detect/` nem em `harness/rotinas/`.

## 3. Escopo mantido até o fecho (`K3`)

Depois de fechar o essencial da **`E-3`** (cadeia de suprimento, migração, contrato API/FE; fora perfumaria que ainda
não dói como a11y/i18n/tokens), as fases F-I ficam reduzidas a **1 lote enxuto de 5 peças** mais o fechamento de `K3`:

1. **`J3` + `H2` (+ `H6` no logger):** `server/src/lib/pii/mascara.ts` (PR próprio na `main`), CLI `harness/sanitize/` e
   campo `release` no `server/src/lib/logger.ts`.
2. **`F2` (`harness/context/montar.ts`):** montagem de contexto sob medida por `allowed_paths`, chamando `cbm_compact.py`
   e `*_ptc.py` quando disponíveis na máquina.
3. **`I3` (trava mecânica de concorrência no despacho):** recusa com saída 4 acima de 3 builders, acima de 2 vagas do
   `heavy-slot` ou com `write_set` cruzando builder ativo via `scripts/paralelo.mjs`.
4. **`G1` + `G3` (enxuto):** `harness/evidence/compilar.ts` (0 token, `manifest.json` com SHA-256 + dossiê do `legal.py`
   quando parâmetro legal muda) e evento `pacote_pronto`/`EVIDENCE_READY` na fila do dono (sempre sem assinar sozinho).
5. **`F1` (parcial):** confinar escrita do `.claude/agents/revisor-independente.md` a `**/__adversarial__/**` e adotar
   Output Envelope JSON enxuto para leitura determinística do veredito.

## 4. Itens congelados / adiados (fora deste programa)

Não entram na `integration/harness` nem podem ser despachados pela maestro sem nova decisão do dono:

- **`F1` (6 subagentes novos):** `gardening`, `migration-planner`, `integration-adapter`, `incident-triage`,
  `merge-resolver` e `dependency-auditor`.
- **`H3` + `C7`:** 10 golden tasks, Bancada RS por skill/papel e runner bloqueante de promoção.
- **`I2`:** cálculo automático `p90 x 1,5` com `CIRCUIT_BREAKER_TRIPPED` (mantém teto fixo + relatório do Tokens
  Optimizer).
- **`G4`, `G6` e `G2`:** gate de `task_id`/`spec_id`/`spec_hash` no trailer de todo PR, trilha ferramenta-a-ferramenta em
  `PostToolUse` e tag GPG assinada (manifesto SHA-256 basta).
- **`H1`:** fast-track formal de `incidente_critico` (adiado até operação com clientes em produção).

## 5. Desacoplamento de `HARNESS-LGPD` e regra pós-fecho

- **`[[HARNESS-LGPD]]` (`J1`, `J2`, `J4`):** desacoplado das fases F-I do `[[HARNESS]]`. Passa a rodar como trabalho de
  produto e compliance em `integration/lgpd` assim que `J3` estiver na `main`.
- **Pós-fecho (`K3`):** ao mergear `integration/harness` na `main`, pausar a expansão do harness e priorizar entrega de
  produto e fechamento dos PRs abertos; nova peça de harness só entra quando uma dor recorrente em produto/PR justificar.
