# 06 — Adaptação, armadilhas medidas, métricas e poda

## 1. Variáveis de parametrização

| Variável | O que é | Valor no Luminaris |
|---|---|---|
| `{{PROJETO}}` | nome | Luminaris |
| `{{ESTRUTURA}}` | layout | monorepo `server/` (Express+Prisma) + `my-app/` (Next, Pages Router) |
| `{{LAYERS}}` | cadeia de camadas | Route → Controller → Service → Repository → Prisma (+ Policy), Factory, DTO Zod, soft-delete |
| `{{BASE_BRANCH}}` | ramo principal | `main` |
| `{{ORACLE}}` | quem valida o que o código não prova | lei (acervo `ctresb/leis`), contador, dono |
| `{{FONTE}}` | fonte primária consultada antes de perguntar | acervo `ctresb/leis`; fonte oficial só com evidência de texto mais novo |
| `{{OWNER}}` | quem assina fork e gate | o dono |
| `{{RED_PATHS}}` | globs que forçam vermelho | ver `05` §2 |
| `{{TYPECHECK_CMD}}` | | `npx tsc --noEmit` (server e my-app, separados) |
| `{{TEST_SCOPED_CMD}}` | | `npx jest <caminho> --selectProjects unit` · `npx vitest run <caminho>` · `npm run test:changed` |
| `{{CHECK_ARCH_CMD}}` | | `npm run check:arch` |
| `{{SKILL_AUDIT_CMD}}` | | `node .claude/skills/skill-audit/skill-audit.mjs run` |
| `{{HEAVY_SLOTS}}` | vagas de trabalho pesado | 2 (`D-2026-11-04-RECURSOS-LOCAIS`) |
| `{{MODELO_*}}` | modelo por papel | planejamento: forte · implementação: médio (Sonnet) · revisão fiscal/arquitetural: topo (Opus) · barato: Haiku |
| `{{TOKENS_SESSAO}}` | teto de contexto por sessão | ~180k |
| `{{DOMINIOS}}` | domínios da matriz de lacunas | fiscal, contábil, dados, operação, produto, engenharia |
| `{{MIGRATE_CMD}}` | migração que pede confirmação | `prisma migrate` |
| `{{LACUNAS_CMD}}` | | `node scripts/lacunas.mjs` (global: `node "$HOME/.claude/tools/lacunas/lacunas.mjs"`) |

Limites numéricos que você também precisa **escolher** (valores do Luminaris entre parênteses): raiz ≤ linhas (120) · máx. rodadas de revisão (3) · fila do lote (5 itens / 2 dias) · despachos por lacuna (3) · sessões/dia por rotina (8) · posse (12 h) · subagentes/cartões (3) · sessões simultâneas do maestro (4) · vagas pesadas (2) · prazos P0/P1/P2 (1/7/30 d) · paradas (aberta 3 d, em-sessao 2 d, com-dono 3 d, em-pr 7 d) · cerimônia leve (≤30 linhas) · janela de revisão (07:30 / +3 h 30).

## 2. Adaptação por tipo de projeto **[P]**

| Projeto | Mantenha | Troque | Cuidado |
|---|---|---|---|
| **SaaS com regra de negócio crítica** (o caso do Luminaris) | tudo | `{{ORACLE}}` | o gargalo vira a validação humana; sem oráculo, PASS do revisor mede coerência, não correção |
| **API/lib open source** | L1–L8, L10 | `{{RED_PATHS}}` = API pública, versionamento, licença; oráculo = mantenedores | breaking change é "vermelho" por definição |
| **App mobile** | L1–L9 | gate de build de loja, assinatura, tela por `runbook-tela` | validação visual é humana; não gaste revisor em pixel |
| **Dados/ML** | L1–L8, L10 | "teste" = avaliação com conjunto fixo; DoR com **métrica numérica** em todo critério | dado real ≠ sintético (mesma lição do smoke de migração) |
| **Infra/IaC** | L1–L9 | `plan` obrigatório como gate; tudo que muda estado é `ask` | irreversível = fork por padrão |
| **Agência/projetos de cliente** | L5, L8, L10, L13 | o cliente é o `{{OWNER}}`; "aprova por número" vira aceite por entrega | contrato com cliente é o DoR |
| **Projeto pequeno solo** | **N0 + N1 parcial** | — | não instale turnos nem lote antes de existir fila |

## 3. Equivalência com papéis de uma software house (para quem for explicar a estrutura)

| Software house | Harness | Onde está |
|---|---|---|
| PO / PM | dono + `D-…` + plano | L0, L13 |
| Refinamento + DoR | `sessao-planejamento` + `dor-gate` | L4, L5 |
| Tech lead / arquiteto | contrato + ADR + `check:arch` | L2 |
| Dev | `implementador` (+ `sessao-feature`) | L3, L4 |
| QA | teste-guarda (`instrumentacao`) + CI + revisor adversarial | L4, L7, L8 |
| Code review por par | `revisor-independente` | L8 |
| Release / DevOps | `classe-risco` + CI + maestro | L7, L9 |
| Scrum master / cerimônias | turnos + passagem + `pulso` | L11 |
| Gestão de débito | fila de lacunas | L10 |
| Wiki | plano + vault + auto-memória | L0, L12 |
| Compliance | oráculo + gates humanos | L13 |

## 4. Armadilhas medidas (cada uma já custou algo)
**Grau:** a existência e o título de cada armadilha são **[V]** (índice de memória, `_OPERATING-GATES.md` OPS-005, `revisor-independente.md`, `implementador.md`); a coluna "Contramedida" resume o título da memória e é **[I]** — não abri cada arquivo de memória. Linhas com número (15/07, 22/09, 46 processos) vêm direto das fontes.

| Armadilha | Sintoma | Contramedida |
|---|---|---|
| **Memória sem gate** (n=1, 15/07) | diagnóstico "o gargalo é validação humana" virou memória; 5 PRs foram empilhados em cima, pilha de 4 níveis apostando num smoke nunca rodado contra dado real; um fix crítico READY ficou parado | OPS-005: ≥3 não-landados com gate aberto → relate a fila. **Memória descreve; só gate segura** |
| **Doc descreve script que não existe** | harness "só viveu numa máquina" (22/09) | todo script citado existe no repo com teste |
| **Rerun durante instabilidade** | mata a run boa | não reexecute CI sem diagnóstico |
| **Merge + delete encadeados** | fecham PR órfão | confirmar `state == MERGED` antes de apagar/seguir |
| **Squash de pai quebra os filhos** | pilha de PRs conflita | máx. 2 níveis; fora de integração, filho sobre pai não mergeado é proibido |
| **Squash de WIP = reset no merge-base** | perde histórico | merge da base para a integração, 1 commit por item |
| **Revisor sobreposto na máquina** | PC travou (5 revisores + `npm ci` + `tsc` 2–3× + suítes) | um revisor por vez; `heavy-slot`; `tsc` 1× por tsconfig; sem suíte inteira local |
| **Dev server serve código velho** | "funciona" que é do commit antigo | reinicie do commit |
| **Worktree sem deps/`.env`** | cliente do ORM velho, falso vermelho | `worktree-deps` + `generate` |
| **Gate × ambiente** | gate verde local, vermelho no CI (ou o inverso) | declare a classe de ambiente do predicado |
| **Falso verde** | repo real nunca exercitado; snapshot não vê refine; relatório com 1 só demonstrativo | teste mistura naturezas; fixture de dado real |
| **`--depth` local corta tudo** | corta o histórico de todas as worktrees | simule o passo de CI em clone descartável; reparo `fetch --unshallow` |
| **Param aceito e ignorado** | bug silencioso | implemente ou responda 400 |
| **Efeito irreversível antes do gate** | 400 com efeito feito | gate autoritativo **dentro** da transação |
| **Instrumento que erra em silêncio** | "verificado" com `grep` no arquivo errado | auto-probe; cole comando + resultado no relatório |
| **Instrução conservadora no revisor** | recall cai; o modelo acha o bug e decide não reportar | cobertura antes de filtro (P4) |
| **Juiz com viés** | self-preference, posição, formatação | rubrica antes do veredito, alternar ordem, cegar autoria, família de modelo diferente |
| **Vitória prematura em trabalho longo** | executor marca "done" | lista de done fora do poder de edição do executor; marcar exige passar na verificação |
| **Skill que depende de ser invocada** | ninguém invocou nada | regra crítica na camada sempre-ativa, não em skill |
| **`.claude/retornos` + `PROVA`** | segundo runner a manter | aposentado em 10/11; a prova é o CI do SHA |

## 5. Métricas de saúde do harness **[V]** quando vêm de `pulso`/`painel-da-linha`; **[P]** as demais

| Métrica | Fonte | Saudável quando |
|---|---|---|
| `LOTE n/5 · mais velho d d` | `pulso` linha 2 | `ABERTO` (não `SO-DRENA`) |
| Lacunas da meta atrasadas | `list --prioridade atrasada` | 0 |
| `paradas` | `list --paradas` | vazio |
| `SESSOES HOJE n/8` | `pulso --rotina` | < teto |
| Rodadas por PR até PASS | passagem `revisao-*` [P] | média ≤ 1,5; 3 rodadas = "repensar" (investigue a causa) |
| % de gates auto-reportados vs. máquina | mapa regra → enforcement [P] | sobe a % de máquina ao longo do tempo |
| Idade do PR mais velho fora de draft | `gh pr list` [P] | ≤ 2 dias |
| Achados `P`/`M` que viram lacuna | bloco do revisor [P] | 100% com id `L-…` |
| Custo por PR mergeado | uso de tokens/sessões [P] | estável ou caindo |

## 6. Como podar (P14) **[P]**, calibrado pelo episódio da moratória **[V]**

- **Gatilho de moratória:** oráculo externo aberto há >14 d **e** aparato novo sendo proposto → congela aparato novo. (No Luminaris foi revogada em 02/12, mas o **limite anti-laço** do T3 continua.)
- **Todo gate novo nasce com** dono, teste negativo, linha no mapa regra → enforcement e **critério de remoção** (T10).
- **Revisão trimestral do mapa:** gate que passa 100% há >90 dias → sabotagem; se não morde, apague ou suba a barra. Regra sem enforcement e sem gap declarado → apague.
- **Teto de linhas do arquivo sempre-ativo** (120): estourou → mova para o detalhe, nunca engorde a raiz.
- **Geradoras e pipelines congelados** (10/11): regra de custo — o que não é invocado nem mantido sai do caminho crítico.

## 7. Plano de transplante em 14 dias **[P]**

| Dia | Entrega | Prova |
|---|---|---|
| 1 | N0: `CLAUDE.md`, `settings.json`, CI mínimo, gates de envio | uma sessão nova cita os 5 gates |
| 2–3 | `OPERATING-GATES.md` + mapa regra→enforcement inicial | cada regra tem linha e gap |
| 4 | agentes (4) + `classificador` na taxonomia | rótulo `FORA-DA-TAXONOMIA` funciona |
| 5 | skills de sessão (5) e roteador | pedido ambíguo não cai em sessão errada |
| 6 | `dor-gate` + `DOR-TEMPLATE` no CI | BRIEF de 2 critérios falha |
| 7 | `lacunas` (add/list/show/set) | `add` sem evidência é recusado |
| 8 | `REVIEW.md` + `revisor-independente` em worktree | PR com bug plantado → FAIL com reprodução |
| 9 | `classe-risco` com `{{RED_PATHS}}` | PR de auth sai `vermelho` |
| 10 | `worktree-deps` + `heavy-slot` | 3º pedido de vaga espera |
| 11 | `tomar/soltar/triar/sincronizar/pulso` | 4º `tomar` sai com 4 |
| 12 | maestro e revisor em modo manual (colar o prompt) | existem `turno/maestro-*` e `turno/revisao-*` |
| 13 | agendar maestro e revisor; fila do dono | um ciclo completo sem você |
| 14 | primeira poda: sabotagem de 3 gates + revisão do mapa | gates mordem; gaps declarados |

## 8. Limites do kit (o que ele **não** fecha) **[V]** (`PORTABLE-GUIDE.md`)

O resíduo é o **raciocínio novo, single-shot, sem verificador possível** (design sutil que nenhum teste pega; invariante cross-domain que só existe na cabeça de quem desenha). Mitigação: revisão independente em dose máxima (N amostras + juiz) ou honestidade estruturada (declarar o aberto). Se o seu projeto vive disso (pesquisa, protocolo, criptografia), os gates ajudam mas não substituem o melhor raciocínio disponível — aí o modelo mais forte importa.

**Dois pontos fracos que viajam junto com o harness (do Luminaris):**
1. **Oráculo externo humano.** Sem ele, PASS prova coerência, não correção do domínio.
2. **Feedback de uso real.** O harness otimiza entrega verificada; só cliente real fecha o ciclo de produto.
