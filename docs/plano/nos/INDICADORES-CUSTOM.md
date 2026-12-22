---
id: "INDICADORES-CUSTOM"
tipo: "plataforma"
dominio: "plataforma"
titulo: "Indicadores personalizáveis: um cadastro só (no cadastro neutro de relatórios), catálogo fechado de fontes, conjunto pronto por kit de setor, lido pelo cartão do painel, pelo alerta e pelo relatório agendado"
estado: "planned"
estado_detalhe: "22/12: nó aberto com o BRIEF `BE-INCR-INDICADORES-CUSTOM` (9 PRs, 46 critérios). Sem `executa`, sem código. Forks respondidos em 22/12: F-IC-1 (a), escolha da coordenação (o B1 do cadastro neutro sai por este nó, no IC-PR-2); F-IC-2 (a), dono: indicador combina módulos, com travas de unidade, período e permissão. IC-PR-0 e IC-PR-1 soltam o alerta"
depende_de: ["[[KIT-SETOR]]", "[[D-2026-12-22-GERENCIAL-FORKS]]"]
autorizacao: "SÓ PLANEJAMENTO, NÃO HÁ EXECUTA. dono, chat, 2026-12-22, 12º questionário (1º bloco), F-AA-2: \"indicadores devem ser 100% custom, com preset de indicadores padrões para cada negócio\"; mais \"Plano agora, código depois (Recomendado)\" e \"Passar o Odoo na régua inteira\" (D-2026-12-22-LIDER-DE-MERCADO, #1731). F-IC-2, dono, chat, 2026-12-22: \"Pode misturar\". Cobre esta nota e o BRIEF. Não cobre código"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
write_set: ["server/src/features/reports/**", "server/src/features/accounting/public/**", "server/src/features/crm/services/CrmReportService.ts", "server/src/features/crm/repositories/**", "server/src/features/crm/public/**", "server/src/features/dynamicTables/public/**", "server/src/features/sectorKits/dtos/SectorKitDto.ts", "server/src/features/sectorKits/domain/kits/*/kit.v7.ts", "server/src/features/sectorKits/domain/kits/*/published.json", "server/src/features/sectorKits/domain/registry.ts", "server/src/routes/indicators.ts", "server/src/controllers/indicatorsController.ts", "server/src/features/accounting/domain/audit/auditCanonical.ts", "server/src/features/accounting/dtos/DataExchangeDto.ts", "server/src/features/accounting/services/DataExchangeExportService.ts", "server/src/features/alerts/dtos/ReportSubscriptionDto.ts", "server/prisma/migrations/**", "my-app/features/indicators/**", "my-app/pages/dashboard/indicators.tsx", "my-app/lib/services/indicators.service.ts", "my-app/public/locales/*/indicators.json", "my-app/components/widgets/indicator/**", "my-app/components/widgets/dashboard-grid/**"]
registros: ["server/prisma/schema.prisma", "server/src/lib/factory.ts", "server/src/routes/index.ts", "server/src/middleware/tenantMemberGate.ts", "server/src/routes/docs.paths.ts", "server/src/routes/docs/**", "server/public/openapi.json", "server/.dependency-cruiser.cjs"]
perfil_previsto: "opus-medio"
perfil_evidencia: "BRIEF: IC-PR-0 a 5 e 8 leem dado contábil, trazem migration ou contrato que dispara e-mail (revisor obrigatório); IC-PR-6 e 7 são tela (sonnet-medio)"
---
# INDICADORES-CUSTOM — indicadores do dono, com conjunto pronto por negócio

**Estado:** `planned` — 22/12: BRIEF escrito (9 PRs, 46 critérios). Sem `executa`, sem código. Forks respondidos.  
**Autorização:** dono, chat, 22/12/2026 (campo `autorizacao`). Cobre esta nota e o BRIEF. **Não há `executa`.**  
**Depende de:** [[KIT-SETOR]] (conjunto por setor). O cadastro neutro (F-GE-3 (a)) nasce aqui, no IC-PR-2; o [[RB-CONTABIL]] vem
depois e o consome (F-IC-1).  
**Desbloqueia:** o alerta de indicador do nó `ALERTAS-ASSINATURAS` (branch `dev/brief-alertas`, AA-PR-6 a 8).  
**PRs:** —

## Docs

- [`BE-INCR-INDICADORES-CUSTOM-brief.md`](../../accounting/BE-INCR-INDICADORES-CUSTOM-brief.md) — BRIEF 22/12, 9 PRs
- [`PRE-ADR-GERENCIAL`](../../adr/PRE-ADR-GERENCIAL.md) §3.3 — o cadastro neutro em que o indicador entra
- [`ADR-ANALYTICS-DEFS-write-unblock`](../../adr/ADR-ANALYTICS-DEFS-write-unblock.md) — por que `analyticsDefinitions` segue congelada
- [[D-2026-12-22-GERENCIAL-FORKS]] — F-GE-3 (a)

## O que é

O dono monta o indicador que quiser: escolhe a fonte (razão, a receber, a pagar, caixa previsto, CRM ou tabela dele),
a conta ou o campo, o filtro, o período e a unidade de medida. Cada kit de setor traz um conjunto pronto, que ele pode
mudar, copiar ou tirar. Não há fórmula escrita nem SQL: o catálogo de fontes é fechado e a conta tem forma fixa.

O indicador é uma linha do cadastro neutro de relatórios (`kind = 'indicator'`), com chave estável e unidade. O cartão
do painel, o alerta e o arquivo agendado leem pela mesma porta (`IndicatorSource`).

## Regra de convivência

Número único que vai a cartão, alerta ou arquivo nasce só deste cadastro. O `features/analytics` segue desenhando
gráfico na tela de análises e não ganha indicador novo. A retirada dos blocos de KPI antigos é fork na caixa
(`L-20261222-184618-e739`).

## Forks (respondidos em 22/12)

| Fork | Pergunta | Decisão | Quem |
|---|---|---|---|
| F-IC-1 | Quem cria as colunas do cadastro neutro (B1 do PRE-ADR)? | (a) este nó, no IC-PR-2; o [[RB-CONTABIL]] começa no B2 | coordenação, rotina de plano (não é fala do dono) |
| F-IC-2 | Um indicador pode combinar medidas de módulos diferentes? | (a) pode, com permissão por fonte na execução | dono: "Pode misturar" |

Na mistura valem três travas do BRIEF: mesma unidade nos dois lados, um período só e permissão de todos os termos
antes de ler. O ticket médio de fábrica não mistura: sai todo do razão (lançamentos `sale.finalized` e `sale.returned`),
e a venda de pacote fica fora sozinha.

## Corte

IC-PR-0 contrato · IC-PR-1 fontes contábeis, conjunto comum e a porta viva (**solta o alerta**) · IC-PR-2 cadastro ·
IC-PR-3 fontes do CRM e de tabela do usuário · IC-PR-4 conjunto por kit (v7) · IC-PR-5 rotas · IC-PR-6 tela ·
IC-PR-7 cartão no painel · IC-PR-8 arquivo do painel no duto de exportação.

## Fora deste nó

Fórmula escrita; abrir a funcionário; consolidado de várias unidades (`L-20261222-184620-72e9`); soma no banco para
tabela dinâmica (`L-20261222-184619-0627`); o alerta em si; gráfico com série ou dimensão ([[RB-CONTABIL]]).
