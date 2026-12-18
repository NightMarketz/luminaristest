---
id: "D-2026-09-23-SONNET-PARA-OPUS-LOW"
tipo: "decisao"
dominio: "governanca"
titulo: "Papéis que eram Sonnet passam a Opus 5.5 com esforço low"
estado: "decided"
estado_detalhe: "Revogada; regra vigente em docs/operating-manual/MODEL-TUNING.md (seção Divisão de papéis)"
autorizacao: "dono, 2026-09-23 (\"todas as sessões que deveriam ser sonnet vão ser opus 5.5 no baixo\")"
atualizado: "2026-12-02"
---
# D-2026-09-23-SONNET-PARA-OPUS-LOW — Papéis que eram Sonnet passam a Opus 5.5 com esforço low

> Revogada; regra vigente em docs/operating-manual/MODEL-TUNING.md (seção Divisão de papéis)

**Estado:** `decided`  
**Autorização:** dono, 2026-09-23  
**Depende de:** —  
**Desbloqueia:** —  

## Decisão

Todo papel de agente ou sessão que era despachado com **Sonnet** passa a **Opus 5.5 com esforço `low`**. Aplicado em:
- `.claude/agents/executor.md`: `model: opus` + `effort: low`;
- `docs/operating-manual/CERCA-DE-EXECUCAO-brief.md` (item 6);
- `docs/accounting/ORQUESTRADOR-PASSOS-9-13.md` (emenda; os esforços `medium` dos passos viram `low`).

Continuam como estavam: Haiku (`classificador`) e Opus sem dial (`revisor-independente`). O `docs/SDD-LUMINARIS.md` é snapshot congelado e não é editado.

## Emenda de 29/11/2026 (escrita em 02/12/2026)

**Esta decisão deixou de valer em 29/11/2026.** O texto acima fica como registro.

- **O que vale hoje (dono, 29/11):** `planejador` em Fable, `implementador` em Sonnet, `revisor-independente` em Opus,
  `classificador` e qualquer subagente de busca, leitura ou coleta em Haiku. A fonte é o campo `model:` de cada
  arquivo em `.claude/agents/`; o resumo está em `docs/operating-manual/MODEL-TUNING.md` (seção "Divisão de papéis").
- **O `executor.md` citado acima não existe mais:** foi aposentado em 10/11 e substituído pelo `implementador`.
- **Teste do Sonnet 5.5 na faixa 1** (opção de 10/11, `D-2026-11-10-METODO-FABLE-5-2`, que suspendia esta decisão só
  nesses itens): acabou sem resultado registrado. Sonnet virou o padrão por decisão do dono, não pelo teste.
- **Autorização desta emenda:** dono, chat, 2026-12-02: "o que foi definido e não feito, você faz agora". Ler a decisão
  de 29/11 como resposta ao fork F-MR-7 do `METODO-REGUA-DE-MERGE-brief.md` é **inferido**: o dono não respondeu a
  esse fork com uma frase própria.
