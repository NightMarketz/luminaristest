---
id: "PAIS-NA-BORDA"
tipo: "plataforma"
dominio: "plataforma"
titulo: "País na borda: centro em inglês, país em features/<dominio>/paises/<cc>/; guarda P1/P2 no check:arch e fatias F0–F8 do existente (ADR-PAIS-NA-BORDA)"
estado: "inflight"
estado_detalhe: "23/12: **F1 completa** (B4b em `main`, #1769). BRIEFs de F2, F4, F5, F6, F7 e F8 escritos, com os 14 forks **ratificados** em (a) pelo dono no mesmo dia e **as seis com `executa`** ('Executa as seis'). **Prazo novo: tudo até 31/12/2026** (dono, 23/12), 48 PRs em 8 dias, sem folga. Ordem: F2 → F4 (paralela) → F5 → F6 e F8; F7 depois do motor da folha ([[PES-4]]), que precisa entrar até 26/12 · Antes — 22/12 (revisão contra a `main`): F1: A′1 a A′3 em `main` (#1614, #1615, #1617) e, da série B, B1 (#1670), B2 (#1675), B3 (#1679), B3b (#1686) e B4a (#1694). **Falta só a B4b** (os importadores restantes e a saída da reexportação de `Lalur.model`), prazo 15/01/2027. F3 em `main` (#1619, #1624, #1631, #1635): o PR-0 do [[CICLO-FISCAL]] não espera mais nada daqui · Antes — 17/12: F0 em `main` (#1584). F1: A′1 a A′3 em `main` (#1615, #1614, #1617); B1 a B4b com `executa` do dono (16/12), sem merge, prazo 15/01/2027, uma por vez; B1 em `main` (#1670); B2 em PR. F3 em `main`: PR-F3-P (#1619), PR-F3-2 (#1624) e PR-F3-3 (#1631, #1635) · Antes — 24/11: ADR-PAIS-NA-BORDA Accepted (R1–R7, F-PBA-1..7 na recomendação, F-PNT-PB-1 → b; [[D-2026-11-24-ADR-PAIS-NA-BORDA-FORKS]]). Os 5 BRIEFs com executa foram emendados pela regra (PR #1338). Fatias F0–F8 com prazo (F-PBA-6 a); a F0 (guarda) é o item 0 do PR-0 do montador único; F1..F8 pedem BRIEF e executa próprios. Próximo: BRIEF da F1 (razão × fiscal BR) e o da F3 (registro de formato de LegalParameter por domínio e país), que vem antes do PR-0 do CICLO-FISCAL e do PR-P0 da ponte do DP (F-PBA-7 a)"
depende_de: ["[[D-2026-11-15-PAIS-NA-BORDA]]", "[[D-2026-11-24-FORKS-DA-CAIXA-E-PAIS-NA-BORDA]]", "[[D-2026-11-24-ADR-PAIS-NA-BORDA-FORKS]]"]
autorizacao: "dono, chat, 2026-11-24, questionário (AskUserQuestion) a pedido dele: ratifica o ADR-PAIS-NA-BORDA e os prazos e o dono das fatias (F-PBA-6 a: o nó nasce neste fold) — não é executa de nenhuma fatia; a F0 roda dentro do executa do BRIEF do montador único (D-2026-11-24-FORKS-DA-CAIXA-E-PAIS-NA-BORDA §4 e §6) · dono, 2026-12-16, repassado pelo Maestro: 'Executa B1 a B4b' — F1, B1..B4b (e B3b, se a B3 passar do teto), antes do PR-4 do MODULE-BOUNDARIES; sem merge e sem deploy · dono, chat, 2026-12-23: 'Ratificar os 14' (F-PBF2-1 e 2, F-PBF4-1, F-PBF5-1 e 2, F-PBF6-1 a 4, F-PBF7-1 a 3, F-PBF8-1 e 2, todos em (a)) e 'muda as datas, quero tudo para antes do fim do ano' — ratificação e prazo · **EXECUTA DE F2, F4, F5, F6, F7 e F8** (dono, chat, 2026-12-23): 'Executa as seis', em resposta a 'Dá o `executa` das seis fatias do país na borda (F2 e F4 a F8)?'. Cobre o BRIEF inteiro de cada fatia; na F6, as ondas 2 a 6 quando o BRIEF da onda nascer sem fork. Não cobre o motor da folha (PES-4, #1326, #1425 e #1427), nem merge fora da regra do Maestro, nem deploy · dono, 2026-12-23: 'Sim, libera' (chat) e 'Libera por critério' (questionário) — F-PBF2-3 (a): a L6 libera por nome as portas puras · dono, chat, 2026-12-24: 'Sim, planeja a tela' — só o BRIEF da F9 (front) — e 'Ratificar as três' (F-PBF9-1 a 3, em (a)); sem executa"
ancora_sdd: "§IV.1 (P-i18n, lei preventiva)"
atualizado: "2026-12-24"
prs: ["#1338", "#1334", "#1341", "#1428", "#1433", "#1584", "#1614", "#1615", "#1617", "#1619", "#1624", "#1631", "#1635", "#1670", "#1675", "#1679", "#1686", "#1694", "#1769", "#1844", "#1828", "#1849", "#1851"]
perfil_previsto: "precisa-de-planejamento"
perfil_evidencia: "cada fatia F1..F8 pede BRIEF próprio; a F0 está no BRIEF do montador único (item 0)"
write_set: ["docs/adr/ADR-PAIS-NA-BORDA.md", "docs/adr/ADR-ARCH-BOUNDARIES.md", "docs/accounting/BE-INCR-PAIS-NA-BORDA-*-brief.md", "scripts/classe-risco.mjs", "scripts/classe-risco.test.mjs", "server/.dependency-cruiser.cjs", "server/.dependency-cruiser-known-violations.json", "server/src/features/platform/**", "server/src/features/*/public/**", "server/src/features/*/domain/audit/**", "server/src/features/*/paises/br/domain/audit/**", "server/src/features/accounting/models/{dates,money,AccountingScope,resolveAccountingScopeInternal,ReleaseReport.model,janelaEventos}.ts", "server/src/features/accounting/services/{AuditService,CollectionChargeService,PscProviderService}.ts", "server/src/features/accounting/services/bridges/**", "server/src/features/accounting/repositories/{IAuditRepository,AuditRepository}.ts", "server/src/features/accounting/adapters/**", "server/src/features/tenantAccess/**", "server/src/features/legalParameters/services/LegalParameterService.ts", "server/src/features/teammates/models/Teammate.model.ts", "server/src/features/accountingBinding/services/BindingValidationService.ts", "server/src/jobs/{accountingSyncReconcile.job,DfePollScheduler}.ts", "server/src/features/dynamicTables/{ports,paises/br,models,dtos}/**", "server/src/features/dynamicTables/services/{SchemaValidator,proposalDataCheck}.ts", "server/src/features/dynamicTables/domain/ValidationUtils.ts", "server/src/features/dynamicTables/public/proposalData.ts", "my-app/types/contracts/dynamicTables/**"]
registros: ["server/src/lib/factory.ts", "server/.dependency-cruiser.cjs", "server/src/features/dynamicTables/dtos/__tests__/__dto-shapes__.json"]
---
# PAIS-NA-BORDA — conceito universal no centro, país na borda

**Estado:** `inflight` — 23/12: **F1 completa** (B4b em `main`, #1769). BRIEFs de F2, F4, F5, F6, F7 e F8 escritos, com os 14 forks **ratificados** em (a) pelo dono no mesmo dia e **as seis com `executa`** ('Executa as seis'). **Prazo novo: tudo até 31/12/2026** (dono, 23/12), 48 PRs em 8 dias, sem folga. Ordem: F2 → F4 (paralela) → F5 → F6 e F8; F7 depois do motor da folha ([[PES-4]]), que precisa entrar até 26/12 · Antes — 22/12 (revisão contra a `main`): F1: A′1 a A′3 em `main` (#1614, #1615, #1617) e, da série B, B1 (#1670), B2 (#1675), B3 (#1679), B3b (#1686) e B4a (#1694). **Falta só a B4b** (os importadores restantes e a saída da reexportação de `Lalur.model`), prazo 15/01/2027. F3 em `main` (#1619, #1624, #1631, #1635): o PR-0 do [[CICLO-FISCAL]] não espera mais nada daqui · Antes — 17/12: F0 em `main` (#1584). F1: A′1 a A′3 em `main` (#1615, #1614, #1617); B1 a B4b com `executa` do dono (16/12), sem merge, prazo 15/01/2027, uma por vez; B1 em `main` (#1670); B2 em PR. F3 em `main`: PR-F3-P (#1619), PR-F3-2 (#1624) e PR-F3-3 (#1631, #1635) · Antes — 24/11: ADR-PAIS-NA-BORDA Accepted (R1–R7, F-PBA-1..7 na recomendação, F-PNT-PB-1 → b; [[D-2026-11-24-ADR-PAIS-NA-BORDA-FORKS]]). Os 5 BRIEFs com executa foram emendados pela regra (PR #1338). Fatias F0–F8 com prazo (F-PBA-6 a); a F0 (guarda) é o item 0 do PR-0 do montador único; F1..F8 pedem BRIEF e executa próprios. Próximo: BRIEF da F1 (razão × fiscal BR) e o da F3 (registro de formato de LegalParameter por domínio e país), que vem antes do PR-0 do CICLO-FISCAL e do PR-P0 da ponte do DP (F-PBA-7 a)  
**Autorização:** frontmatter. Cada fatia pede `executa` próprio do dono.

## Fatias (ADR §5; prazos do dono de 23/12/2026)

| # | Fatia | Prazo | Onde está |
|---|---|---|---|
| F0 | Guarda `P1`/`P2` + ajustes G1–G5 | com o 1º PR de código emendado | item 0 do PR-0 do montador único (`EFICIENCIA-FISCAL`) |
| F1 | Razão × fiscal BR em `features/accounting` | 18/12/2026 para A′1..A′3; 15/01/2027 para B1..B4b (F-PBF1-14 a, dono 13/12) | BRIEF de 24/11 revisado em 13/12: metade feita pelo #1356; todos os forks ratificados em 13/12 (F-PBF1-11 b e 12 b contra a recomendação; 13 a e 14 a); 8 PRs; A′1..A′3 em `main` (#1615, #1614, #1617); série B em `main`: B1 (#1670), B2 (#1675), B3 (#1679), B3b (#1686), B4a (#1694) e B4b (#1769). **Fatia completa** |
| F2 | Primitivas de plataforma, allowlist por domínio, slots de moeda e fuso | 25/12/2026 | [BRIEF](../../accounting/BE-INCR-PAIS-NA-BORDA-F2-brief.md) de 23/12, com `executa` de 23/12; 6 PRs; forks F-PBF2-1 e 2 ratificados |
| F3 | Registro de formato de `LegalParameter` por domínio e país; vigência em código depois do F-ML-0 | **antes** do PR-0 do ciclo e do PR-P0 da ponte | em `main`: PR-F3-P (#1619), PR-F3-2 (`a381`, #1624) e PR-F3-3 (`675c`, #1631 e #1635); forks F-F3-10..14 ratificados em 13/12 |
| F4 | Formato de documento do motor DynamicTable por registro | 24/12/2026 | [BRIEF](../../accounting/BE-INCR-PAIS-NA-BORDA-F4-brief.md) de 23/12, com `executa` de 23/12; 1 PR; fork F-PBF4-1 ratificado |
| F5 | Fiscal BR com nome de instância e o escopo `LEGADO_BR` | 28/12/2026 | [BRIEF](../../accounting/BE-INCR-PAIS-NA-BORDA-F5-brief.md) de 23/12, com `executa` de 23/12; 13 PRs; forks F-PBF5-1 e 2 ratificados |
| F6 | Models mistos (27), em 6 ondas | 31/12/2026 | [BRIEF](../../accounting/BE-INCR-PAIS-NA-BORDA-F6-brief.md) de 23/12, com `executa` de 23/12; método, 6 ondas e a onda 1 completa (3 PRs); as ondas 2 a 6 pedem BRIEF próprio; forks F-PBF6-1 a 4 ratificados |
| F7 | DP existente | 30/12/2026 | [BRIEF](../../accounting/BE-INCR-PAIS-NA-BORDA-F7-brief.md) de 23/12, com `executa` de 23/12; 5 PRs, depois do motor da folha; forks F-PBF7-1 a 3 ratificados |
| F8 | Libs fiscais puras de `lib/` | 31/12/2026 | BRIEF no #1844 (`docs/accounting/BE-INCR-PAIS-NA-BORDA-F8-brief.md`), separado do #1828 pelo dono em 24/12 ('Sim, divide'); `executa` de 23/12, que só vale para código com esse BRIEF na `main`; 5 PRs; forks F-PBF8-1 e 2 ratificados |
| F9 | A tela (`my-app`): 70 arquivos do Brasil para `paises/br` e trava `U12` | 04/01 a 22/01/2027 (F-PBF9-1 a) | [BRIEF](../../accounting/FE-INCR-PAIS-NA-BORDA-F9-brief.md) de 24/12, **sem `executa`**; 8 PRs; forks F-PBF9-1 a 3 ratificados em (a) em 24/12 |
| — | Fim da convivência (`LEGADO_BR` vazio) | 31/12/2026 | — |

## Calendário até 31/12/2026 (dono, 23/12: *"quero tudo para antes do fim do ano"*)

São 48 PRs de código, com `executa` de 23/12.

| Dia | F2 e F4 | F5 | F6 (E cria, T troca a leitura, C apaga) | F7 | F8 |
|---|---|---|---|---|---|
| qui 24/12 | F2-1, F2-2, F2-3 · F4 | — | BRIEF da W2 | — | — |
| sex 25/12 | F2-4, F2-5 (sozinho), F2-6 | P1 | BRIEF da W3 | — | F8-1 |
| sáb 26/12 | — | P2 a P6 | W1-E · BRIEFs da W4 e da W5 | motor da folha e ponte na `main` ([[PES-4]]) | — |
| dom 27/12 | — | M1, M2, M3 | W2-E | F7-1 | — |
| seg 28/12 | — | M4, M5, M6, C1 | W3-E | F7-2, F7-3 | — |
| ter 29/12 | — | — | W1-T, W2-T, W3-T, W4-E, W5-E · BRIEF da W6 | F7-4 | F8-2, F8-3 |
| qua 30/12 | — | — | W1-C, W2-C, W3-C, W4-T, W5-T, W6-E, W6-T | F7-5 | F8-4 |
| qui 31/12 | — | — | W4-C, W5-C, W6-C | — | F8-5; `LEGADO_BR` vazio |

- **O que segura a data, em ordem:** F2-4 → F2-5 → P2 a P6 → M1 a M6 → T das ondas → C das ondas → F8-5. É uma fila só, sem dia de folga.
- **Motor da folha até 26/12.** O `executa` de 23/12 cobriu só o PR-3 (#1798). Faltam os 3 commits que restam na `integration/dp-f2-motor`: o PR-4 (#1326)
  e as partes já escritas da ponte (#1425 e #1427), hoje marcados "sem merge na main". Sem o ok do dono,
  a F7, a W6 e o F8-5 (CPF e CNPJ) passam de 31/12.
- **Fiscal dos outros nós:** PR que edita arquivo da F5 entra até 26/12 ou espera a M6 (28/12). Em 23/12 eram três abertos: #1719, #1826 e #1830.
- **`schema.prisma`:** 13 PRs daqui mexem nele (E e C das ondas e o F7-4), um por vez, com pico de 4 no dia 30.
- **Data não dispensa prova.** Se a cópia não bater, um golden mudar ou a revisão reprovar, o PR espera e a data cai, não o critério.

## Docs

- [`ADR-PAIS-NA-BORDA.md`](../../adr/ADR-PAIS-NA-BORDA.md) e [`PRE-ADR-PAIS-NA-BORDA.md`](../../adr/PRE-ADR-PAIS-NA-BORDA.md).
- Decisões: [[D-2026-11-15-PAIS-NA-BORDA]], [[D-2026-11-24-FORKS-DA-CAIXA-E-PAIS-NA-BORDA]], [[D-2026-11-24-ADR-PAIS-NA-BORDA-FORKS]].
- BRIEF da F3: [`BE-INCR-PAIS-NA-BORDA-F3-brief.md`](../../accounting/BE-INCR-PAIS-NA-BORDA-F3-brief.md) (24/11, revisado em 13/12; F-F3-1..14 ratificados em [[D-2026-11-26-PAIS-NA-BORDA-F3-FORKS]]).
- BRIEF da F1: [`BE-INCR-PAIS-NA-BORDA-F1-brief.md`](../../accounting/BE-INCR-PAIS-NA-BORDA-F1-brief.md) (24/11, revisado em 13/12; todos os forks ratificados em 13/12 em [[D-2026-11-26-PAIS-NA-BORDA-F3-FORKS]]; B1..B4b com `executa` de 16/12).
- BRIEFs de 23/12 (F2, F4, F5, F6, F7 e F8): links na tabela acima. Achados fora de escopo: `L-20261223-200557-6d4d` e `L-20261223-200603-8e34`.
- BRIEF da F9 (tela, 24/12): link na tabela. Atende `L-20261224-102354-f63c` e `L-20261223-211326-11cc`; o `write_set` da tela entra nesta nota com o `executa`,
  para não travar lote de outro nó até janeiro.
- BRIEFs emendados pela regra (24/11): [[EFICIENCIA-FISCAL]] (montador único), [[CICLO-FISCAL]], [[NFSE-PAULISTANA]],
  [[PES-4]] (ponte do DP), [[SIMULACAO-CENARIO]] (PR-0).
