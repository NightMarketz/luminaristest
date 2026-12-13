---
id: "SIMULACAO-CENARIO"
tipo: "regua-f"
dominio: "fiscal"
titulo: "Simulação contábil e fiscal completa de 12 meses sobre um cenário informado pelo usuário (entrada em camadas, padrão realista com fonte, faixa), no motor do produto; salão de SP capital primeiro"
estado: "planned"
estado_detalhe: "13/12 (planejamento): F-SIM-9..15 do PR-0 RATIFICADOS pelo dono (D-2026-12-13-SIMULACAO-CENARIO-FORKS-PR0; F-SIM-15 = os 3 modos da página, IG/SZ/MM, contra a recomendação). BRIEF do PR-0 emendado (§5 ratificada, §11 DoR com 7 critérios, §12 fora de escopo, §13 dependências de merge). BRIEFs novos do PR-1..6 e do FE-INCR, cortados em 15 partes de até 15 arquivos e 800 linhas, com forks F-SIM-16..34 RATIFICADOS no mesmo dia (2ª rodada da D-2026-12-13; F-SIM-25 = (b) alíquota de referência sobre toda a compra, contra a recomendação). Sem executa. Posição na régua F não decidida pelo dono. 21/11: PRE-ADR ratificado com F-SIM-1..8; BRIEF do PR-0 escrito"
depende_de: ["[[EFICIENCIA-FISCAL]]", "[[LEGAL-PARAMS]]"]
autorizacao: "dono, chat, 2026-11-21: \"Autorizo\", em resposta a \"Autoriza a nota do nó e o BRIEF do PR-0 numa sessão nova?\" — cobre só esta nota e o BRIEF do PR-0: sem código, sem editar o artefato do simulador, sem commit, branch ou PR. PRE-ADR ratificado no mesmo dia (\"Ratifico\"); a ratificação não autoriza código (ORCH-006)"
ancora_sdd: "—"
atualizado: "2026-12-13"
prs: []
perfil_previsto: "precisa-de-planejamento"
perfil_evidencia: "PR-0: forks ratificados em 13/12; opus-baixo (1 DTO Zod no centro + extensão BR, refines com teste, snapshot + .gen.ts, emenda no ADR; sem rota nem serviço). PR-1..6 e FE: 19 forks ratificados em 13/12 (F-SIM-16..34); sonnet por parte (1a–1d, 2a–2b, 3a–3b, 4a–4b, 5a–5b, 6a–6d, FE-a–FE-b), opus só no revisor fiscal"
write_set: ["docs/adr/ADR-INCR-EFICIENCIA-FISCAL.md","server/src/features/accounting/dtos/ScenarioDto.ts","server/src/features/accounting/dtos/__tests__/ScenarioDto.test.ts","server/src/features/accounting/paises/br/dtos/CenarioBrDto.ts","server/src/features/accounting/paises/br/dtos/__tests__/CenarioBrDto.test.ts","server/src/features/accounting/paises/br/dtos/__tests__/fixtures/cenarioSalaoMinimo.ts","server/src/features/accounting/models/taxSimulation.ts","server/src/features/accounting/models/__tests__/taxSimulation*","server/src/features/accounting/paises/br/models/cenario/*.ts","server/src/features/accounting/paises/br/models/cenario/importacao/*.ts","server/src/features/accounting/paises/br/models/cenario/__tests__/*","server/src/features/accounting/paises/br/services/CenarioSimulacaoService.ts","server/src/features/accounting/paises/br/services/__tests__/cenarioSimulacao*","server/src/controllers/cenarioSimulacaoController.ts","server/src/controllers/__tests__/cenarioSimulacao*","server/src/routes/docs/accounting.cenario-simulacao.paths.ts","server/src/features/dp/paises/br/models/folha/decimoTerceiro.ts","server/src/features/dp/paises/br/models/folha/pagamentoFerias.ts","server/src/features/dp/paises/br/models/folha/rescisao.ts","server/src/features/dp/paises/br/models/folha/__tests__/*","server/prisma/data/legal_parameters_folha_especial_v1.sql","server/src/features/legalParameters/models/formatoLinha.ts","server/src/features/sectorKits/kits/beautySalon/kit.v7.ts","server/src/features/sectorKits/kits/beautySalon/__tests__/kit.v7*","my-app/features/accounting/components/simulacaoCenario/**","my-app/features/accounting/hooks/useCenarioSimulacao.ts","my-app/features/accounting/AccountingView.tsx","my-app/public/locales/pt/accounting.json","my-app/public/locales/en/accounting.json"]
registros: ["server/src/features/accounting/dtos/__tests__/__dto-shapes__.json","my-app/types/contracts/accounting/ScenarioDto.gen.ts","my-app/types/contracts/accounting/paises/br/CenarioBrDto.gen.ts","server/src/lib/factory.ts","server/src/routes/accounting.ts","server/src/routes/docs.paths.ts","server/public/openapi.json","server/src/__tests__/openapi-paths.test.ts","server/.dependency-cruiser.cjs","server/src/features/sectorKits/registry.ts"]
---
# SIMULACAO-CENARIO — Simulação completa de 12 meses sobre um cenário informado

**Estado:** `planned` — 13/12 (planejamento): F-SIM-9..15 do PR-0 RATIFICADOS ([D-2026-12-13](../decisoes/D-2026-12-13-SIMULACAO-CENARIO-FORKS-PR0.md)). BRIEFs do PR-1..6 e do FE-INCR escritos, com forks F-SIM-16..34 RATIFICADOS no mesmo dia (F-SIM-25 = (b), contra a recomendação). Sem 'executa'. (21/11: PRE-ADR ratificado com F-SIM-1..8; BRIEF do PR-0 escrito.)  
**Autorização:** dono, chat, 2026-11-21: "Autorizo", em resposta a "Autoriza a nota do nó e o BRIEF do PR-0 numa sessão nova?" — cobre só esta nota e o BRIEF do PR-0 (sem código, sem editar o artefato, sem commit, branch ou PR). O PRE-ADR foi ratificado no mesmo dia ("Ratifico") e a ratificação não autoriza código (ORCH-006).  
**Depende de:** [[EFICIENCIA-FISCAL]] (dono da D8 que o PR-0 emenda: "simuladores são funções puras sobre o razão/subrazão" passa a aceitar o cenário informado; `simularRegimeAno`, `TaxSimulationDto`), [[LEGAL-PARAMS]] (`LinhaLegal` com vigência: o cenário nunca traz número de lei)  
**Desbloqueia:** `FE-INCR` da tela do cenário (nó posterior, sem nota), que substitui a página-protótipo; o cenário como ponto de partida do onboarding (PRE-ADR F-SIM-1, I)  
**Âncora no SDD consolidado:** —  
**Régua:** régua F, **posição PENDENTE** — a ordem na régua F é decisão do dono (PRE-ADR, "Próximo passo" 3). `FILA-ORDEM` não foi tocada.

## Escopo (PRE-ADR §3 e §6)

- **Onde vive (F-SIM-1 c):** no motor do produto (`features/accounting`, `features/dp`). A página
  `pesquisas-legais/parecer-salao-sp-4-pessoas/artefatos/simulador-tributario-salao.html` (artefato `4T2JYWqnJXm9e6p2aUfDLu`)
  fica como protótipo e oráculo de regressão; congela depois da rodada de texto em curso (F-SIM-8).
- **Sem estado (F-SIM-2 a):** o cenário é entrada de requisição; nada é gravado, nem sugestão. O `module-boundary-selector`
  roda antes da etapa que precisar guardar.
- **Entrada em camadas (F-SIM-3 c):** mês típico + sazonalidade → mês a mês → evento; toda camada nasce com padrão.
- **Anos (F-SIM-4 b):** 2027, com 2026 como histórico (RBT12, ano anterior, abertura).
- **Alcance (F-SIM-5 b):** núcleo neutro, município/UF/convenção/setor na borda; salão de SP capital primeiro.
- **Padrão realista (F-SIM-6 a + b, F-SIM-7 a):** cada padrão de mercado com fonte citável, data e faixa; o kit setorial
  carrega campos e valores; resultado em faixa quando campo de peso alto é padrão.
- **Sequência (PRE-ADR §6):** PR-0 contrato · PR-1 motor de 12 meses (Simples, Presumido, Real com saldos transportados) ·
  PR-2 folha por pessoa e encargos · PR-3 revenda fora do Simples e créditos · PR-4 caixa e patrimônio em memória ·
  PR-5 camadas, padrões, proveniência, sensibilidade, faixa · PR-6 importação de documentos · FE-INCR tela.

## Gatilho

- Pedido do dono, 21/11: *"O que queremos é que fique uma simulação completa, os dados realmente vão ser todos entregues pelo
  usuário"*, e *"melhor pedir, mas deixar um valor padrão realista"*.
- Dois motores divergentes: a página calcula um mês típico repetido (DAS de 2026 no centavo dos exemplos 2 e 8 do manual do
  PGDAS-D); o `simularRegimeAno` lê só o razão real e se declara aproximado no Real e no Presumido
  (`server/src/features/accounting/models/taxSimulation.ts:364-385`).
- Lacunas de origem: `L-20261121-181921-ea2b` (o que o modelo não representa) e `L-20261121-181428-60ca` (padrão realista).
- Registradas no planejamento do PR-0: `L-20261121-194911-ffd3` (`LOCACAO_MOVEL`, retenções e deduções sem origem no cenário),
  `L-20261121-194911-d4b1` (status do ADR-INCR-EFICIENCIA-FISCAL desatualizado), `L-20261121-194913-57da` (ratificação dos
  F-SIM sem cédula em `decisoes/`).

## Docs

- [`PRE-ADR-SIMULACAO-COMPLETA-12-MESES.md`](../../adr/PRE-ADR-SIMULACAO-COMPLETA-12-MESES.md) — **RATIFICADO (21/11)**: fatos (§1),
  F-SIM-1..8 com as respostas do dono (§2), checklist candidato de 17 itens (§3), pendências externas (§4), esboço do
  contrato (§5), sequência PR-0..6 (§6), insumos ausentes (§7), destino das lacunas do simulador (§8), write-set (§10)
- [`BE-INCR-SIMULACAO-CENARIO-PR0-brief.md`](../../accounting/BE-INCR-SIMULACAO-CENARIO-PR0-brief.md) — **BRIEF do PR-0 (21/11)**:
  emenda à D8 e à I-5 redigida (item 1), rastreio campo a campo do que o motor lê (§2), 19 itens, contrato esboçado (§4),
  forks F-SIM-9..15 (§5, **ratificados em 13/12**), write-set do PR-0 (§9.1); emendado em 13/12: `revenueProfile` com os 3
  modos, `MAX_CENTS` importado, §11 DoR (7 critérios), §12 fora de escopo, §13 dependências de merge
- [`D-2026-12-13-SIMULACAO-CENARIO-FORKS-PR0.md`](../decisoes/D-2026-12-13-SIMULACAO-CENARIO-FORKS-PR0.md) — a ratificação de
  F-SIM-9..15 (dono, questionário, 13/12)
- BRIEFs de 13/12, todos com DoR, NFR com número, fora de escopo, write-set e dependências de merge:
  - [`BE-INCR-SIMULACAO-CENARIO-PR1-brief.md`](../../accounting/BE-INCR-SIMULACAO-CENARIO-PR1-brief.md) — motor de 12 meses
    (1a meses + Simples · 1b rota e serviço · 1c Presumido e Real trimestral · 1d Real por estimativa); F-SIM-16..19, 21, 23, 24
  - [`BE-INCR-SIMULACAO-CENARIO-PR2-brief.md`](../../accounting/BE-INCR-SIMULACAO-CENARIO-PR2-brief.md) — folha por pessoa
    (2a 13º, férias e rescisão no DP · 2b folha do cenário e CPP); F-SIM-20; dossiê `pesquisas-legais/simulacao-cenario-folha-pr2/`
  - [`BE-INCR-SIMULACAO-CENARIO-PR3-brief.md`](../../accounting/BE-INCR-SIMULACAO-CENARIO-PR3-brief.md) — revenda fora do
    Simples e créditos (3a ICMS · 3b CBS/IBS pela alíquota de referência); F-SIM-22, 25
  - [`BE-INCR-SIMULACAO-CENARIO-PR4-brief.md`](../../accounting/BE-INCR-SIMULACAO-CENARIO-PR4-brief.md) — caixa e patrimônio
    (4a vencimentos e caixa · 4b DRE e balanço gerenciais); F-SIM-26..28
  - [`BE-INCR-SIMULACAO-CENARIO-PR5-brief.md`](../../accounting/BE-INCR-SIMULACAO-CENARIO-PR5-brief.md) — proveniência,
    sensibilidade e faixa (5a · 5b); F-SIM-29..31
  - [`BE-INCR-SIMULACAO-CENARIO-PR6-brief.md`](../../accounting/BE-INCR-SIMULACAO-CENARIO-PR6-brief.md) — importação de
    documentos (6a NFS-e e OFX · 6b–6d PGDAS-D, maquininha, folha, à espera dos arquivos de exemplo); F-SIM-32
  - [`FE-INCR-SIMULACAO-CENARIO-brief.md`](../../accounting/FE-INCR-SIMULACAO-CENARIO-brief.md) — tela (FE-a formulário em
    camadas · FE-b resultado, faixa e importação); F-SIM-33, 34
- [`ADR-INCR-EFICIENCIA-FISCAL.md`](../../adr/ADR-INCR-EFICIENCIA-FISCAL.md) — D8 (linhas 222–225) e I-5 (linha 561), que o PR-0 emenda
- Oráculo: `pesquisas-legais/parecer-salao-sp-4-pessoas/artefatos/conferencia-pgdas-manual.js` (22 valores oficiais do manual do
  PGDAS-D de 2026)

## O que espera o dono

- **Posição na régua F** (não decidida).
- **`executa`** por parte (PR-0, depois 1a–1d, 2a–2b, 3a–3b, 4a–4b, 5a–5b, 6a, FE-a–FE-b), na ordem das dependências de
  merge de cada BRIEF. Todos os forks F-SIM-9..34 estão ratificados ([D-2026-12-13](../decisoes/D-2026-12-13-SIMULACAO-CENARIO-FORKS-PR0.md)).
- **Arquivos de exemplo** do PGDAS-D, de 2 maquininhas e da folha para o 6b–6d (`L-20261213-044135-2d8a`).

## Evidência

- `server/src/features/accounting/models/taxSimulation.ts:151-180` — `MesRegimeEntrada` e `EntradaRegime`, o seam que o cenário
  vai alimentar; `:360-387` — `simularRegimeAno` e os avisos de aproximação.
- `server/src/features/accounting/services/TaxSimulationService.ts:190-286` — o razão montando a `EntradaRegime`; `:451-463` —
  padrões do perfil (`perfilSimulado`).
- `server/src/features/accounting/models/simplesCalc.ts:56-108` — `ApuracaoInputSchema` (`cTribNac` `^\d{6}$`, naturezas).
- `server/src/features/accounting/dtos/TaxSimulationDto.ts:9-13` — convenção de centavos dos DTOs de simulação.
- `server/src/features/sectorKits/kits/_shared/catalogoServicosFiscais.ts` — o kit do salão só traz códigos, sem valor de mercado.
