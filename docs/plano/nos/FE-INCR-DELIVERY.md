---
id: "FE-INCR-DELIVERY"
tipo: "fe"
dominio: "contabil"
titulo: "Tela do pacote ao contador (consome C6b; files[].kind = ExportKind)"
estado: "done"
estado_detalhe: "✅ MERGEADO #436 `c793b4bb` (29/09): PR-D1 (GET /accounting/delivery) + PR-D2 (DeliveryPanel); residual = sign-off de browser (H2) · BRIEF ✅ 17/09. Forks decididos 28/09 sob delegação: F-FE-DL-1..4 → a; F-FE-DL-5 → a (PR-D1 BE GET /delivery → PR-D2 FE). Sequência mestre passo 8: PR-D1 (GET /accounting/delivery com items[]) e PR-D2 (DeliveryPanel: contadores + perfil, montar/confirmar pacote, histórico com retry) abertos 28/09"
depende_de: ["[[C6b]]"]
autorizacao: "dono, chat, 2026-09-28: \"Planeja com granularidade\" + \"pode decidir tudo\" (forks decididos sob delegação — D-2026-09-28-FE-CONTRATO-GERADO-E-FORKS-FE) — plano e forks; EXECUTA: \"Me da o prompt para a proxima sessão que vai fazer o 1 a 4 que destrava, cria pr e mergeia esse aqui\" (lançamento da sessão de execução, passos 5–9) + \"Pode criar pr e comittar\""
ancora_sdd: "§III.1 (fora da régua)"
prs: ["#436"]
atualizado: "2026-09-29"
---
# FE-INCR-DELIVERY — Tela do pacote ao contador (consome C6b; files[].kind = ExportKind)

**Estado:** `done` — ✅ MERGEADO #436 `c793b4bb` (29/09): PR-D1 (GET /accounting/delivery) + PR-D2 (DeliveryPanel); residual = sign-off de browser (H2) · BRIEF ✅ 17/09. Forks decididos 28/09 sob delegação: F-FE-DL-1..4 → a; F-FE-DL-5 → a (PR-D1 BE GET /delivery → PR-D2 FE). Sequência mestre passo 8: PR-D1 (GET /accounting/delivery com items[]) e PR-D2 (DeliveryPanel: contadores + perfil, montar/confirmar pacote, histórico com retry) abertos 28/09  
**Autorização:** dono, chat, 2026-09-28: "Planeja com granularidade" + "pode decidir tudo" (forks decididos sob delegação — D-2026-09-28-FE-CONTRATO-GERADO-E-FORKS-FE) — plano e forks; EXECUTA: "Me da o prompt para a proxima sessão que vai fazer o 1 a 4 que destrava, cria pr e mergeia esse aqui" (lançamento da sessão de execução, passos 5–9) + "Pode criar pr e comittar"  
**Depende de:** [[C6b]]  
**Desbloqueia:** —  
**Âncora no SDD consolidado:** §III.1 (fora da régua)
**PRs:** #436  

## Docs

- [`docs/accounting/FE-INCR-DELIVERY-brief.md`](../../accounting/FE-INCR-DELIVERY-brief.md)
- [`docs/accounting/FE-ONDA1-brief-2026-09-28.md`](../../accounting/FE-ONDA1-brief-2026-09-28.md) — plano granular da Onda 1 de FE (28/09)
- [`docs/accounting/DECISOES-FE-CONTRACT-TYPES-2026-09-28.md`](../../accounting/DECISOES-FE-CONTRACT-TYPES-2026-09-28.md) — sequência mestre (§4) e contrato gerado
- Decisão: [[D-2026-09-28-FE-CONTRATO-GERADO-E-FORKS-FE]]

## Evidência

- `docs/SDD-LUMINARIS.md:1513` → F-FE-RV-1..4 [H]**; `FE-INCR-DELIVERY` (consome C6b; `files[].kind` = `ExportKind` **registrado como contrato**) — **✅ BRIEF
- `docs/SDD-LUMINARIS.md:1162` → > | **C6b** pacote ampliado ao contador | B — nó novo do re-baseline | ✅ BRIEF em `main` (#324 `ce0c97e8`); 5 forks ✅ ratificados 16/09 (todos a); C11 ✅ #334 → `ready`, falta "executa". **Plano granular 16/09** (3 PRs seriais: período nos exports → conciliação+amostra → tabela filha/extras) F-C6b-6..8 ✅ (a) ratificados 16/09; **"executa" dado 16/09** — PR-1 ✅ #337 `daf76279` · PR-2 ✅ #338 `15c8bf53` · **PR-3 ✅ #340 `373d00d4`** → **✅ MERGEADO 2026-09-17, C6b `done`. Contábil 18/22 → 19/22.** Residual = `FE-INCR-DELIVERY` → **BRIEF ✅ 17/09 (sessão 6), 4 forks PENDENTES** | `BE-INCR-CONTADOR-PAC
