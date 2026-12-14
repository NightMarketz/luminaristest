# 01 — Princípios invariantes e as 16 camadas

> Princípio = vale em qualquer projeto. Camada = lugar onde o princípio vira artefato. Cada ficha tem:
> **Falha que previne · Mecanismo · Artefato · Enforcement · Parametrize · Origem · Teste de que funciona**.
> `M` = máquina (falha com exit code) · `A` = auto-reportado (depende do agente dizer a verdade; fecha só com revisão independente).

## Princípios (P1–P14)

| # | Princípio | Consequência prática |
|---|---|---|
| P1 | **O estado observável é a autoridade; o LLM só interpreta.** "PASSOU" nasce de reexecução, nunca de texto. | A prova é o CI do SHA, não o relatório do agente. |
| P2 | **Nenhuma checagem crítica depende do modelo lembrar dela.** | Regra pesada → script/CI; regra leve → doc sempre-ativo com ponteiro. |
| P3 | **Quem implementa não aprova.** | Revisor em contexto limpo, sem ler transcript nem relatório do executor. |
| P4 | **Cobertura antes de filtro.** | O revisor reporta tudo com severidade; filtrar por importância é passo separado. Nunca peça "só o grave" a quem acha. |
| P5 | **Gate que nunca falhou é gate não provado.** | Todo gate tem teste negativo e passa por sabotagem periódica. |
| P6 | **Escopo fechado.** O que está fora do escopo vai para a fila, não para o diff. | "Achado não é tarefa." |
| P7 | **Autorização citável.** Toda sessão abre com a frase do dono que a autoriza e o que ela cobre. | Sem autorização que cubra a ação, a sessão para e devolve. |
| P8 | **Contrato não se dosa; scaffolding sim.** | O que/never/invariante nunca é simplificado; passo-a-passo é testado por A/B ao trocar de modelo. |
| P9 | **Todo bug vira regra ou gate, e por classe.** | "Qual gate teria pego?" Varre a classe inteira, não o caminho único. |
| P10 | **Rotina decide e declara; fork para.** Na dúvida entre rotina e fork, é fork. | Seção "Escolhas tomadas" em todo PR; fork vai ao dono com evidência, opções e recomendada. |
| P11 | **Memória descreve; só gate segura.** | Diagnóstico sem gate vira a próxima pilha de PRs apostada no escuro. |
| P12 | **Trabalho não-landado é passivo.** | ≥3 itens com gate aberto → relate a fila, não construa frente nova. Drenar é sempre permitido. |
| P13 | **Capacidade e custo são parâmetros explícitos.** | Teto de sessões/dia, despachos por lacuna, vagas pesadas, tokens por sessão. |
| P14 | **O aparato também é custo.** Todo gate novo tem dono, teste negativo e critério de remoção. | Teto de linhas no arquivo sempre-ativo; moratória quando o aparato cresce mais que o produto. |

---

## L0 — Fonte de verdade e plano único
- **Falha que previne:** planos paralelos que divergem; "master map §N" que ninguém acha. [V]
- **Mecanismo:** uma pasta de plano com notas por nó (frontmatter JSON: `estado`, `prs`, `write_set`, `registros`, `autorizacao`), trilhos travados, decisões rejeitadas, decisões `D-AAAA-MM-DD-…`. Índice **gerado** (não versionado). Citação antiga resolve em uma tabela de âncoras.
- **Artefato:** `docs/plano/{nos,decisoes,trilhos,rejeitadas,gates,diferidos}/`, `_INDEX.md` (gerado), `_ANCORAS.md`, `README.md`.
- **Enforcement:** `M` `plano-vault.mjs check` (link `[[x]]` quebrado, frontmatter inválido, dependência inexistente → exit 1); `A` "não crie plano fora daqui".
- **Parametrize:** nomes das pastas; estados do nó (`planned|ready|inflight|blocked|human-open|done|decided`). [V]
- **Teste:** criar nó com dependência inexistente → `check` sai 1.

## L1 — Contexto sempre-ativo (o `CLAUDE.md`)
- **Falha que previne:** regra esquecida; contexto inflado que degrada raciocínio. [V]
- **Mecanismo:** raiz curta (teto F-3.2 ≤ 120 linhas) = índice + regras binárias + ponteiros; detalhe em `CLAUDE-RAIZ-DETALHE.md` (em divergência vale o detalhe); `CLAUDE.md` por escopo (`server/`, `my-app/`) para regras de camada.
- **Artefato:** `CLAUDE.md` (raiz), `<escopo>/CLAUDE.md`, `docs/operating-manual/<DETALHE>.md`.
- **Enforcement:** `M` `wc -l` no CI; `A` o agente lê.
- **Parametrize:** teto de linhas; lista de escopos.
- **Teste:** sessão nova cita a regra X sem você mencioná-la.

## L2 — Contratos de arquitetura como código
- **Falha que previne:** desvio de camada, serviço injetado onde não pode, duplicação do canônico. [V]
- **Mecanismo:** contrato com seções numeradas (§2.1 fronteiras, §2.3 transação), critério de reuso (`_REUSE-CRITERION`), ADRs com índice, tabela **STOP** ("se você está prestes a X → PARE"), `check:arch` que falha no CI, `skill-audit` para os próprios contratos.
- **Artefato:** `_ARCHITECTURE-CONTRACT.md`, `docs/adr/INDEX.md`, `ADR-ARCH-BOUNDARIES.md`, script `check:arch`.
- **Enforcement:** `M` `check:arch`, `skill-audit` (0 findings); `A` "confira o canônico antes de criar".
- **Parametrize:** cadeia de camadas `{{LAYERS}}`, tabela STOP do seu domínio, lista de choke points.
- **Teste:** injete um import proibido → `check:arch` fica vermelho.

## L3 — Papéis (agentes) e modelo por papel
- **Falha que previne:** o mesmo agente planejando, codando e se aprovando; custo de modelo grande em tarefa mecânica. [V]
- **Mecanismo:** 4 papéis com `model:` e `tools:` no frontmatter. `planejador` (modelo de planejamento, sem código), `implementador` (modelo médio, não mergeia), `revisor-independente` (modelo forte, só leitura + Bash, worktree isolada), `classificador` (modelo barato, só Read/Grep/Glob, rótulo fechado).
- **Artefato:** `.claude/agents/<papel>.md` (4) + `agents/evals/`.
- **Enforcement:** `M` `tools:` limita capacidade; `A` regras no corpo.
- **Parametrize:** modelo por papel, quem pode mergear (no Luminaris: só a rotina maestro).
- **Teste:** `classificador` recusa-se a opinar (devolve `PRECISA-DE-LEITURA` ao precisar de >3 arquivos).

## L4 — Modos de sessão (skills de ofício)
- **Falha que previne:** sessão "faz tudo" e toca o que não devia. [V]
- **Mecanismo:** 5 sessões estreitas, cada uma com **roteamento** (quando NÃO é esta), **formulário preenchido antes** (lacuna, autorização, localização, teste-guarda), **definição de pronto única**, **regras de escopo invioláveis**, **sequência obrigatória**.

| Sessão | Entra com | Sai com | Não pode |
|---|---|---|---|
| planejamento | item autorizado sem spec | BRIEF com checklist numerado e forks pendentes | escrever código, ratificar fork |
| feature | BRIEF + forks ratificados + DoR | comportamentos implementados, contratos antes da lógica | implementar sem DoR |
| instrumentação | lacuna sem teste | teste-guarda que falha pelo motivo certo | tocar código de aplicação |
| correção | teste-guarda vermelho | teste verde com diff mínimo | tocar arquivo fora da localização; criar arquivo (sem `Write`) |
| integração | branch já revisada | branch transportada ao alvo | melhorar, consertar gate que falhe depois |
- **Enforcement:** `M` `allowed-tools` por skill; `A` formulário. **Parametrize:** nomes, tools. **Teste:** pedir à correção que crie arquivo → ela para e reporta.

## L5 — Entrada: DoR/BRIEF
- **Falha que previne:** codar sobre requisito ambíguo; "pronto" sem definição. [V]
- **Mecanismo:** BRIEF novo exige `## Critérios de aceite (DoR)` com ≥3 critérios (1 de erro/borda), 4 camadas (feliz · negativos/bordas · não funcional **com número** · fora de escopo), formato `Dado/Quando/Então` (regra) ou checklist binário (tela/CRUD/validação), cada critério com *Verificação:* apontando a camada de teste. Dispensa explícita: `DoR: dispensado — <correcao|refatoracao|documental|bump> — <motivo>`. Alcance só para BRIEF novo (corte por commit).
- **Artefato:** `DOR-TEMPLATE.md`, `scripts/dor-gate.mjs` (+ teste), passo `Governance` no CI.
- **Enforcement:** `M` exit 0/1/2; **não pega** qualidade do critério, feature sem BRIEF, emenda em BRIEF antigo. [V]
- **Parametrize:** corte (`--corte <sha>`), caminho do template.
- **Teste:** BRIEF com 2 critérios → exit 1.

## L6 — Execução isolada
- **Falha que previne:** sessões pisando umas nas outras; máquina saturada; PR gigante. [V]
- **Mecanismo:** worktree por tarefa; dependências por **depósito compartilhado** (hash do lockfile → junções, nunca `npm ci` por worktree); semáforo de trabalho pesado (vagas por máquina, trava `wx`, órfã se PID morto ou >6 h, no-op em CI); **branch longa** `integration/<slug>` para 2+ PRs (PR por fase, nasce em draft, **1 commit por item do BRIEF com o id no título**); remoção só por `git worktree remove`.
- **Artefato:** `scripts/{worktree-deps.mjs,heavy-slot.cjs}`, `worktrees-paradas.mjs`, prompt `limpeza-de-worktrees.md`.
- **Enforcement:** `M` vagas/locks; `A` convenção de commit. **Parametrize:** `{{HEAVY_SLOTS}}`, nome do depósito. **Teste:** 3º pedido de vaga com 2 vagas ocupadas espera e imprime quem ocupa.

## L7 — Gates mecânicos (a esteira)
- **Falha que previne:** "parece passar". [V]
- **Mecanismo:** CI único como prova; typecheck dos dois lados; testes **com escopo** (nunca suíte inteira local); `check:arch`; `dor-gate`; `smoke-migration-gate`; `debt-ledger-check`; `skill-audit` ao tocar skills; SAST bloqueante e hook pre-push (decisão de 01/12). Catálogo completo em `03`.
- **Parametrize:** `{{TYPECHECK_CMD}}`, `{{TEST_SCOPED_CMD}}`. **Teste:** sabotagem de um comportamento → o teste-guarda fica vermelho.

## L8 — Revisão independente
- **Falha que previne:** auto-aprovação; correlação de erro entre quem fez e quem checa. [V]
- **Mecanismo:** ordem obrigatória — (1) lê `REVIEW.md` **da base**, BRIEF e contratos **antes do diff** e escreve em ≤5 linhas o que o diff DEVERIA conter; (2) só então o diff; (3) lê o CI do SHA e reporta cada check real; roda só o gate que o CI não cobre, com exit code real; (4) **um caso adversarial executado** (sabotagem restaurada depois); (5) veredito `PASS|FAIL|BLOCKED` (nunca PASS sem exit code). Rodadas 2 e 3 revisam só o diff novo; rodada 3 aberta termina com "Repensar a abordagem:". **Não há rodada 4.** Fatias de até 4 commits + passada integrada para PR de fase; lote de até 4 PRs pequenos.
- **Saída fixa:** contagem · rodada+SHA · veredito · por item da spec · exit codes · achados `A` (dão FAIL) · pré-existentes `P` e melhorias `M` (não dão FAIL, vão à fila) · segurança (4 itens) · sabotagem · "checagem que teria falhado se eu estivesse errado" + vieses.
- **Enforcement:** `M` veredito exige exit codes; `A` independência (não ler retornos nem transcript). **Parametrize:** modelo (forte em área crítica; médio fora dela), máx. rodadas (3). **Teste:** PR com bug plantado → FAIL com reprodução executável.

## L9 — Risco e merge
- **Falha que previne:** merge manual de tudo (gargalo) ou merge automático de tudo (risco). [V]
- **Mecanismo:** `classe-risco` classifica o PR por **lista de caminhos vermelhos** (cada um com o porquê). Verde → merge squash automático (CI verde, MERGEABLE, fora de draft). Vermelho → tabela indexada pela linha impressa (`revisor:` × `lote:`). Em dúvida, vermelho; a lista só cresce por decisão do dono. Confirmação pós-merge (`state == MERGED`) antes do próximo; merge em série relê `mergeable`. Pilha (PR sobre PR) fora de integração é proibida; dentro, máx. 2.
- **Parametrize:** `{{RED_PATHS}}` (a maior parte do trabalho de adaptação). **Teste:** PR que toca auth sai `vermelho`.

## L10 — Fila de lacunas
- **Falha que previne:** débito "que não toquei" morrendo no relatório. [V]
- **Mecanismo:** `add` recusa entrada sem `arquivo:linha` e evidência; **matriz de 6 eixos** (`dominio`, `gravidade|impacto G1–G5`, `exposicao E1–E4`, `deteccao silencioso|ruidoso`, `certeza verificado|inferido|assumido`, `gatilho`); prioridade P0–P3 **derivada**, nunca digitada; meta do dreno = P0 + P1 + P2 do domínio crítico; G5 (nit) fora da contagem; **caixa de expansão** (G1–G4 fora da meta, não despachada). Estados e limites em `02`. Posse por lacuna (12 h), teto de 3 despachos (o 4º vira `com-dono`), `pulso` (1ª linha: estados/paradas; 2ª: `LOTE n/5 … SO-DRENA|ABERTO`).
- **Enforcement:** `M` recusas do script; `A` o agente registrar (gap declarado: lacuna não registrada não aparece — fecha por 1ª linha `LACUNAS NA CAIXA: n` + revisor). **Parametrize:** domínios, prazos P0 1 d / P1 7 d / P2 30 d. **Teste:** `add` sem eixos → recusado.

## L11 — Turnos e passagem
- **Falha que previne:** rotina agendada sem memória da anterior; duas rotinas na mesma tarefa. [V]
- **Mecanismo:** rotinas sem estado próprio; **passagem de turno** em `<git-common-dir>/turno/` (`revisao-<data>.md`, `maestro-<data>.md`, `correcao-<data>.md`, `dono-*.md`). Cada rotina começa **medindo** (não confia em nota que diga "aberto"). Rotinas: **maestro** (dia: merge do verde, abre sessões de nós com `executa`, drena lacunas), **revisor** (janelas 02:00 e 12:00, um revisor por vez), **correção de PR**, **merge do verde**, **merge do lote**, **limpeza de worktrees**. "Todo PR sai de cada rodada com um próximo passo e um responsável."
- **Parametrize:** horários, nomes, pasta. **Teste:** maestro sem `revisao-<hoje>` cai no recuo (despacha o revisor).

## L12 — Memória durável
- **Falha que previne:** reaprender o mesmo erro; conhecimento só na cabeça. [V]
- **Mecanismo:** duas camadas de **mesmo peso** — auto-memória (`MEMORY.md` índice de 1 linha por fato + um arquivo por fato com `name/description/type`) e vault externo (busca por script). Tipos: `user|feedback|project|reference`; `feedback`/`project` levam **Why** e **How to apply**. Memória cita o `[[outro]]`.
- **Regra:** o que o repo já registra (estrutura, git, CLAUDE.md) não vira memória. **Teste:** nova sessão encontra a memória por `vault-search`.

## L13 — Fronteira humana
- **Falha que previne:** o agente decidindo o que é do dono (lei, produto, irreversível); gate humano marcado "feito" sem evidência. [V]
- **Mecanismo:** `RUNBOOK-FORMAT` (gate humano **sem sessão de agente**: o agente prepara pré-condições com evidência e entrega o runbook em branco; **não** preenche evidência, não marca desfecho, não assina); fila única do dono por dia (`fila-do-dono`) com **uma opção recomendada por item**; perguntas por questionário com contexto; `consulta-odoo` (oráculo de regra de produto) antes de parar por dúvida de comportamento.
- **Parametrize:** `{{OWNER}}`, `{{ORACLE}}`. **Teste:** gate humano nunca tem desfecho gravado por agente.

## L14 — Economia e capacidade
- **Falha que previne:** contexto inflado, custo descontrolado, PC travado. [V]
- **Mecanismo:** modelo por papel; leitura por faixa (`offset/limit ≤ 120`); saída reduzida na origem; UI validada por script com JSON curto (screenshot só sob pedido); sessão com limite ~180k tokens (ou pausa >60 min com >150k) → handoff; compactação preservando arquivo+faixa em edição, decisões e invariantes; PTC local (um turno de script em vez de 10 leituras); subagentes ≤3, cartões ≤3, trabalho pesado em ≤2 vagas.
- **Parametrize:** todos os números. **Teste:** sessão que passa de 180k fecha etapa com handoff.

## L15 — Governança do próprio harness
- **Falha que previne:** o aparato virar o produto. [V]
- **Mecanismo:** decisões `D-…` datadas; **moratória** de aparato de auditoria quando o oráculo externo está aberto há >14 d (revogada em 02/12, mas o limite anti-laço continua); gate novo entra como **nó do plano**; `skill-audit` em loop até 0 findings; **mapa regra → enforcement** com *gap conhecido* por regra (ver `03`); `settings.json` e `skill-audit` protegidos por `deny` (o agente não edita o próprio freio).
- **Teste:** toda regra do `CLAUDE.md` aparece no mapa com enforcement e gap.
