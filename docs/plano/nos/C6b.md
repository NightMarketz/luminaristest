---
id: "C6b"
tipo: "regua"
dominio: "contabil"
titulo: "Pacote ampliado ao contador (tabela filha AccountingDeliveryItem)"
estado: "done"
estado_detalhe: "✅ #337/#338/#340 → 373d00d4 (17/09); residual FE-INCR-DELIVERY. **Emenda ABERTA (Fase 3.4 do plano pós-contador, sem BRIEF):** memória de cálculo, créditos por nota e item, aging conciliado, ficha do imobilizado, inventário, conciliação apurado × contabilizado × pago, XLSX (dependência nova? checar antes) — a memória de IRPJ/CSLL depende do [[X7]] · 29/09: emenda 3.4 PLANEJAR autorizado — XLSX já existe (exceljs; a triagem dizia 'só CSV'); agora: inventário (sem rota), ficha do imobilizado e aging exportáveis; memória de cálculo depois do X7"
depende_de: ["[[C6]]"]
autorizacao: "\"executa C6b\" (dono, 16/09); dono, 2026-09-29: Fase 3 — PLANEJAR a emenda (sem 'executa')"
prs: ["#324", "#336", "#337", "#338", "#340", "#954", "#957"]
ancora_sdd: "§M7.1 · §M5.1"
perfil_previsto: "precisa-de-planejamento"
perfil_evidencia: "EMENDA 3.4 (o nó segue done; BRIEF lido na íntegra) — regra 1: 11 forks F-C6bE pendentes. Depois deles: opus-medio (regra 2: nó de régua; 30 itens, zero migração, 5 exports reconstruídos do razão com tie-out)"
atualizado: "2026-10-28"
---
# C6b — Pacote ampliado ao contador (tabela filha AccountingDeliveryItem)

**Estado:** `done` — ✅ #337/#338/#340 → 373d00d4 (17/09); residual FE-INCR-DELIVERY. **Emenda ABERTA (Fase 3.4 do plano pós-contador, sem BRIEF):** memória de cálculo, créditos por nota e item, aging conciliado, ficha do imobilizado, inventário, conciliação apurado × contabilizado × pago, XLSX (dependência nova? checar antes) — a memória de IRPJ/CSLL depende do [[X7]] · 29/09: emenda 3.4 PLANEJAR autorizado — XLSX já existe (exceljs; a triagem dizia 'só CSV'); agora: inventário (sem rota), ficha do imobilizado e aging exportáveis; memória de cálculo depois do X7  
**Autorização:** "executa C6b" (dono, 16/09); dono, 2026-09-29: Fase 3 — PLANEJAR a emenda (sem 'executa')  
**Depende de:** [[C6]]  
**Desbloqueia:** [[FE-INCR-DELIVERY]]  
**PRs:** #324, #336, #337, #338, #340, #954, #957  
**Âncora no SDD consolidado:** §M7.1 · §M5.1

## Docs

- [`docs/accounting/BE-INCR-CONTADOR-PACKAGE-EXTENDED-brief.md`](../../accounting/BE-INCR-CONTADOR-PACKAGE-EXTENDED-brief.md)
- [`docs/accounting/BE-INCR-CONTADOR-PACKAGE-EXTENDED-execution-record.md`](../../accounting/BE-INCR-CONTADOR-PACKAGE-EXTENDED-execution-record.md)
- [`RACIOCINIO-ORDEM-POS-CONTADOR-2026-09-23.md`](../../accounting/RACIOCINIO-ORDEM-POS-CONTADOR-2026-09-23.md) — fila viva das fases pós-contador — Fase 3.4 (emenda: relatórios do pacote)
- [`docs/accounting/BE-INCR-CONTADOR-PACKAGE-EMENDA-3-4-brief.md`](../../accounting/BE-INCR-CONTADOR-PACKAGE-EMENDA-3-4-brief.md) — BRIEF da emenda 3.4 (29/09; planejar autorizado na decisão 16 de D-2026-09-29): AGORA = inventário, fichas do imobilizado, aging AP/AR conciliado na data e créditos por nota (5 `ExportKind` novos, zero migração); memória de cálculo e conciliação de tributos depois do [[X7]]; créditos por item → fork; 11 forks F-C6bE PENDENTES

## Evidência

- #957 (28/10, lacuna 10 da cédula `docs/plano/decisoes/D-2026-10-28-LACUNAS-EXECUTA-27-28.md`, PR #937): o job de export (os kinds do pacote e os SPED) não fica mais `PROCESSING` órfão quando a tx do EXPORTED falha depois do arquivo — volta a FAILED e o arquivo é apagado. Guardas e relatório no PR
- [`docs/accounting/CEDULA-DECISAO-2026-09-10-entrevista.md:45`](../../accounting/CEDULA-DECISAO-2026-09-10-entrevista.md)
- `docs/SDD-LUMINARIS.md:1162` → > | **C6b** pacote ampliado ao contador | B — nó novo do re-baseline | ✅ BRIEF em `main` (#324 `ce0c97e8`); 5 forks ✅ ratificados 16/09 (todos a); C11 ✅ #334 → `ready`, falta "executa". **Plano granular 16/09** (3 PRs seriais: período nos exports → conciliação+amostra → tabela filha/extras) F-C6b-6..8 ✅ (a) ratificados 16/09; **"executa" dado 16/09** — PR-1 ✅ #337 `daf76279` · PR-2 ✅ #338 `15c8bf53` · **PR-3 ✅ #340 `373d00d4`** → **✅ MERGEADO 2026-09-17, C6b `done`. Contábil 18/22 → 19/22.** Residual = `FE-INCR-DELIVERY` → **BRIEF ✅ 17/09 (sessão 6), 4 forks PENDENTES** | `BE-INCR-CONTADOR-PAC
- `docs/SDD-LUMINARIS.md:595` → > **🔁 FOLD 2026-09-17 — SESSÃO 5: "executa C6b" → C6b MERGEADO em 3 PRs seriais.** Plano granular #336 (`b7310a2c`) → **PR-1 #337 `daf76279`** (período nos 4 exports de relatório; F-C6b-6/7 → a: balancete usa o `asOf` antes aceito-e-ignorado, razão geral com abertura; review PASS + 1 MÉDIO fechado no PR) → **PR-2 #338 `15c8bf53`** (`EXPORT_BANK_RECONCILIATION` + `EXPORT_ENTRY_SAMPLE` sha256-rank por lançamento; review FAIL 2 ALTO — `'?'` alcançável no CSV, amostra por perna — + 1 MÉDIO → fix → delta PASS) → **PR-3 #340 `373d00d4`** (`AccountingDeliveryItem` + backfill idempotente, manifesto N-
- `docs/SDD-LUMINARIS.md:1690` → C6 --> C6b

## Emenda 28/10 — unicidade do extra por kind + período

- **Decisão:** `docs/plano/decisoes/D-2026-10-28-LACUNAS-EXECUTA-27-28.md`, item 2 (chega à `main` pelo PR #937) — "Chave kind+período (Recomendado)" (dono, AskUserQuestion, 2026-10-28).
- **Autorização de execução:** dono, chat, 2026-10-28: "Pode fechar as lacunas então?", com a escolha "Sessões paralelas" (uma sessão por lacuna). Nada mergeia sem OK.
- **O que muda:** `AccountingDeliveryService.resolveExtras` deixa de recusar o segundo extra do mesmo `kind`. O mesmo kind entra de novo quando os intervalos `[periodStart, periodEnd]` não se cruzam (fechados nas duas pontas: 31/01 e 01/02 não se cruzam). Intervalo sobreposto ou igual do mesmo kind continua 400 `DUPLICATE_KIND`. Vale para todo kind.
- **Ordem das checagens:** a de período ausente sobe para antes da de duplicata, porque a duplicata agora compara períodos. O job sem período segue com a mensagem própria.
- **Manifesto:** não há nome de arquivo nem ZIP; cada item é identificado por `jobId` (e `@@unique([deliveryId, jobId])`). Dois do mesmo kind não colidem; nada a desambiguar.
- **Limite herdado:** `extraJobIds` aceita até 20 ids (DTO). Os 12 meses de um export mensal cabem com mais 8 extras; acima disso é outra emenda.

## Linhas de origem (verbatim do SDD consolidado)

> Copiadas das tabelas das Partes II/III de `docs/SDD-LUMINARIS.md` (snapshot 23/09). O estado **vivo** é o frontmatter acima.

`SDD:1740`

| **C6b** | plan (BRIEF) | C6 ✅ | resposta 8 (cédula 10/09) |

## Fold 02/11 — forks ratificados por delegação

- [[D-2026-11-02-DELEGACAO-DONO]] §7 (dono, chat, 02/11: *"Faz e me substitui nas decisões"*): F-C6bE-1..11 da emenda 3.4 ratificados pela recomendação. Não é `executa`; o nó segue `done`.
