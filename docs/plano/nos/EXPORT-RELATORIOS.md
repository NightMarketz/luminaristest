---
id: "EXPORT-RELATORIOS"
tipo: "regua-f"
dominio: "contabil"
titulo: "Exportação de relatórios: diário, fluxo de caixa, vencidos e caixa projetado em CSV e planilha, PDF dos oito relatórios e geração fora do pedido"
estado: "planned"
estado_detalhe: "22/12: nó aberto com o PRE-ADR-ENTREGA Accepted. Sem BRIEF, sem `executa`, sem código"
depende_de: ["[[D-2026-12-22-ENTREGA-FORKS]]"]
autorizacao: "dono, chat, 2026-12-22, questionário: \"Plano agora, código depois (Recomendado)\" (D-2026-12-22-LIDER-DE-MERCADO, #1731, linha \"Entrega | PRE-ADR novo\") e as respostas aos forks F-EN-1..5 nos 8º e 9º questionários (D-2026-12-22-ENTREGA-FORKS). Cobre só documento: esta nota e o BRIEF. Não há executa: nenhum código"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
write_set: ["server/src/features/accounting/dtos/DataExchangeDto.ts", "server/src/features/accounting/services/DataExchangeExportService.ts", "server/src/features/accounting/models/DataExchange.model.ts", "server/src/lib/pdf.ts", "server/src/lib/spreadsheet.ts", "server/src/lib/reportPdfHtml/**", "server/src/controllers/dataExchangeController.ts", "server/src/routes/docs/**", "my-app/lib/services/dataExchange.service.ts", "my-app/features/accounting/components/**", "my-app/public/locales/*/accounting.json"]
registros: ["server/src/lib/factory.ts"]
perfil_previsto: "precisa-de-planejamento"
perfil_evidencia: "sem BRIEF. Depois dele, previsão sonnet: aditivo sobre o DataExchange; PDF medido no Chromium"
---
# EXPORT-RELATORIOS — o que falta exportar

**Estado:** `planned` — 22/12: nó aberto com o PRE-ADR-ENTREGA Accepted. Sem BRIEF, sem `executa`, sem código  
**Autorização:** dono, chat, 22/12/2026 (campo `autorizacao`). Cobre esta nota e o BRIEF. **Não há `executa`.**  
**Depende de:** [[D-2026-12-22-ENTREGA-FORKS]]  
**Desbloqueia:** [[ALERTAS-ASSINATURAS]] (o anexo do relatório agendado)  
**PRs:** —

## Docs

- [`PRE-ADR-ENTREGA`](../../adr/PRE-ADR-ENTREGA.md) — §1 (E3 a E9), §4 (desenho, tetos e relatório grande)
- BRIEF: ainda não existe

## O que é

CSV e planilha de balancete, razão, balanço e DRE **já existem** (`DataExchangeDto.ts:15-31`). Falta:

1. Diário, fluxo de caixa, vencidos e caixa projetado em CSV e planilha.
2. PDF dos oito relatórios, como "relatório gerencial".
3. Geração fora do pedido HTTP, uma geração de PDF por vez, tetos de linhas e de tempo.
4. Botão de exportar em cada tela de relatório.

Sem modelo novo: reusa o `DataExchangeJob`. Não usa e-mail e não depende de [[EMAIL-CONECTORES]].

## Fora

Livro Diário e Razão como livro oficial (`L-20261222-152450-9021`, sem norma lida). Consolidado de várias unidades.
Exportação por funcionário (hoje a família é "só dono").

## Em aberto, para o BRIEF

- Medir no Chromium os tetos propostos (5 000 linhas e 60 s por PDF).
- Conferir se as telas que já exportam esperam o job em `PROCESSING`.
