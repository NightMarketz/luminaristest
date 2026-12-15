---
id: "BUILDER-VERTICAIS"
tipo: "plataforma"
dominio: "plataforma"
titulo: "Builder de verticais — preset como manifesto serializável, montado pelos módulos canônicos; ponte para o marketplace do P5"
estado: "inflight"
estado_detalhe: "15/12 (revisão contra a `main`): PR-0 a PR-6 em `main` (PR-5 e PR-6 pela pilha #1118, 06/11). Sobra o P5, que é horizonte e não tem BRIEF · Antes — 06/11: PR-6 (itens 30–34: entrevista com IA por categoria, base fixa travada na entrevista) implementado na branch claude/modulos-base-pr6, empilhado no #1114, sem merge · 06/11: PR-0..PR-4 em main pelo #1007 (31/10); PR-5 (itens 26–29: pontes no preset, BRIDGE_REQUIRES_MODULE, trava no módulo, VEN-PAC destravado) implementado em 06/11 na branch claude/modulos-base-pr5, sem merge · 31/10: F-BV-2 recortado em categorias com base fixa + submódulos (D-2026-10-31-MODULOS-BASE-SUBMODULOS, F-MB-1..6 e F-MS-1..8 ratificados) e BRIEF escrito (docs/accounting/BE-INCR-MODULOS-BASE-SUBMODULOS-brief.md, PR-0..PR-6); sem código, sem 'executa' · 21/10: PRE-ADR escrito (docs/adr/PRE-ADR-BUILDER-VERTICAIS.md, Proposed) — forks F-BV-1..7 PENDENTES; sem BRIEF, sem código · Registrado a pedido do dono (15/10), sem PRE-ADR e sem autorização de código. Próximo passo, quando pedido: PRE-ADR (preset TS → manifesto; verticais fora do molde 'venda'; separação camada operacional × kit contábil) · 06/11: F-BV-1..7 já ratificados em 21/10 (D-2026-10-21-CHAT-C-FORKS, todos a), a nota estava velha; F-BV-2 recortado em 31/10; nenhum fork pendente, BRIEF BE-INCR-MODULOS-BASE-SUBMODULOS espera executa"
depende_de: ["[[W5]]", "[[KIT-SETOR]]"]
ancora_sdd: "§IV.1 Fase P5"
autorizacao: "dono, chat, 2026-10-21: \"dispara os chats A, C e F agora\" — escopo: PRE-ADR, sessao-planejamento, só docs, sem código, sem 'executa' · **EXECUTA** (dono, chat, 2026-11-06, questionário): \"BUILDER-VERTICAIS,TEAMMATES,RAG-DOCUMENTOS\" — BRIEF BE-INCR-MODULOS-BASE-SUBMODULOS inteiro (PR-5 e PR-6), sem merge; antes, executa de 31/10 citado no #1002"
atualizado: "2026-12-15"
prs: ["#1114", "#1115", "#1118"]
---
# BUILDER-VERTICAIS — Builder de verticais (ponte para o marketplace do P5)

**Estado:** `inflight` — 15/12 (revisão contra a `main`): PR-0 a PR-6 em `main` (PR-5 e PR-6 pela pilha #1118, 06/11). Sobra o P5, que é horizonte e não tem BRIEF · Antes — 06/11: PR-6 (itens 30–34: entrevista com IA por categoria, base fixa travada na entrevista) implementado na branch claude/modulos-base-pr6, empilhado no #1114, sem merge · 06/11: PR-0..PR-4 em main pelo #1007 (31/10); PR-5 (itens 26–29: pontes no preset, BRIDGE_REQUIRES_MODULE, trava no módulo, VEN-PAC destravado) implementado em 06/11 na branch claude/modulos-base-pr5, sem merge · 31/10: F-BV-2 recortado em categorias com base fixa + submódulos (D-2026-10-31-MODULOS-BASE-SUBMODULOS, F-MB-1..6 e F-MS-1..8 ratificados) e BRIEF escrito (docs/accounting/BE-INCR-MODULOS-BASE-SUBMODULOS-brief.md, PR-0..PR-6); sem código, sem 'executa' · 21/10: PRE-ADR escrito (docs/adr/PRE-ADR-BUILDER-VERTICAIS.md, Proposed) — forks F-BV-1..7 PENDENTES; sem BRIEF, sem código · Registrado a pedido do dono (15/10), sem PRE-ADR e sem autorização de código. Próximo passo, quando pedido: PRE-ADR (preset TS → manifesto; verticais fora do molde 'venda'; separação camada operacional × kit contábil) · 06/11: F-BV-1..7 já ratificados em 21/10 (D-2026-10-21-CHAT-C-FORKS, todos a), a nota estava velha; F-BV-2 recortado em 31/10; nenhum fork pendente, BRIEF BE-INCR-MODULOS-BASE-SUBMODULOS espera executa  
**Autorização:** dono, chat, 2026-10-21: "dispara os chats A, C e F agora" — só o PRE-ADR (só docs, sem código, sem 'executa'). BRIEF e código seguem sem autorização. Antes: o registro do nó foi pedido no chat
em 15/10: *"Registra o builder de verticais como nó no vault (depende de W5 e KIT-SETOR), sem autorizar código ainda."*  
**Depende de:** [[W5]], [[KIT-SETOR]]  
**Desbloqueia:** [[P5]] (marketplace de presets — horizonte)  
**Âncora no SDD consolidado:** §IV.1 Fase P5

## Docs

- [`PRE-ADR-BUILDER-VERTICAIS.md`](../../adr/PRE-ADR-BUILDER-VERTICAIS.md) — 21/10, Proposed: manifesto Zod por referência a módulos (F-BV-1), unificação módulo×tabela (F-BV-2), vertical fora de 'venda' = ponte em código (F-BV-3), operacional × kit separados (F-BV-4), onde mora (F-BV-5), quem publica (F-BV-6), upgrade (F-BV-7) — todos PENDENTES
- [`D-2026-10-31-MODULOS-BASE-SUBMODULOS.md`](../decisoes/D-2026-10-31-MODULOS-BASE-SUBMODULOS.md) — 31/10, decided: corte do F-BV-2 em categorias com base fixa e submódulos de uma tabela (F-MB-1..6) + forks do BRIEF (F-MS-1..8)
- [`BE-INCR-MODULOS-BASE-SUBMODULOS-brief.md`](../../accounting/BE-INCR-MODULOS-BASE-SUBMODULOS-brief.md) — 31/10: BRIEF do corte (PR-0..PR-6, itens 0–34); código só com 'executa'

## O que é

Uma ferramenta **interna** (o dono e a IA do wizard) que monta um vertical novo a partir dos módulos canônicos de
`presets/modules/` e do kit de setor, e grava o resultado como **manifesto serializável e versionado**. O
marketplace (P5) vem depois e usa esse mesmo formato.

Ordem combinada no chat (15/10): W5 (fonte única de presets) → fechar o KIT-SETOR → preset vira manifesto → builder → P5.

## Estado medido no código (15/10)

- Os presets são **código TS**, não dado: `server/src/features/dynamicTables/presets/systems/*.ts` importa os
  módulos. O vertical 2 (`AestheticClinicPreset.ts`, 72 linhas) é só composição mais um módulo novo.
- O kit contábil já é dado versionado: `server/src/features/sectorKits/` + `accountingBinding/`.
- `presets/modules/registry.ts` tem `aiDescription` sem consumidor ([[W5]]).

## Perguntas que o PRE-ADR tem de responder

1. **Formato:** preset TS → manifesto (Zod) sem quebrar o salão e a clínica.
2. **Verticais fora do molde "venda":** as pontes contábeis acham a tabela pelo `internalName` `sales`/`saleItems`
   (invariante do [[P2]]). Locação, obra, assinatura etc. pedem arquétipo + ponte novos — **código revisado**, nunca
   preset ([[T10]], [[R-motor-regras]]).
3. **Duas camadas:** operacional (tabelas, campos, telas — risco baixo) × kit contábil/fiscal (binding, plano,
   referencial — exige validador determinístico + aceite do contador, como no [[KIT-SETOR]]).
4. **Quem publica:** só o dono (catálogo) ou terceiros (marketplace). A resposta muda revisão, versão e isolamento.

## Riscos

- Os gates humanos (Bloco A) seguem como gargalo; um 3º vertical antes do [[H3]] amplia o que fica sem validação.

## Achado 2026-10-19 (sem mudança de estado — [[D-2026-10-19-ACHADOS-NA-FILA]])

- **Só o CRM é "módulo"**: `MODULE_REGISTRY` tem 5 chaves (CRM-0, 1, 2A, 2B, 3). As 17 tabelas do salão são compostas à mão
  na suíte; "ligar depois", `freeSelects`, `moduleViews` e remoção por módulo só existem para CRM; o resto remove tabela a
  tabela por `meta`. Dois mecanismos para a mesma pergunta — o PRE-ADR deve decidir se o manifesto unifica.
- **Customização pós-instalação com perda**: o sync de preset só propaga campos, opções de select e `immutableAfter`
  (`lifecycle`, `deleteConstraints`, `noOverlap`, `compositeUnique` nunca chegam a tenant instalado; o sync desfaz
  `selectOverrides` — GAP-MAP #397).
- **E-commerce de produto físico hoje**: não há vertical; o mais perto é o salão aparado no Controle Total, com o kit
  contábil do salão. Faltam pedido/frete/rastreio, variantes, canal/marketplace, devolução como fluxo. É o caso de uso
  que este nó descreve.

## Fold 06/11 — parados no dono ([[D-2026-11-06-PARADOS-NO-DONO]])

- Os forks F-BV-1..7 já foram ratificados em 21/10, todos (a) ([[D-2026-10-21-CHAT-C-FORKS]] l. 51–57). O F-BV-2 foi recortado em 31/10 ([[D-2026-10-31-MODULOS-BASE-SUBMODULOS]]). Não há fork pendente. O próximo passo é o `executa` do BRIEF do corte.
