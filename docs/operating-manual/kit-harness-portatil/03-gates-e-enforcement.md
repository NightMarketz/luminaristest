# 03 — Catálogo de gates e mapa regra → enforcement

## 1. Gates de envio (qualquer resposta ou PR) — OPS-001 **[V]**

Antes de fechar, aponte o artefato de cada gate **no próprio texto**. Qualquer "não" bloqueia.

| # | Gate | Artefato exigido |
|---|---|---|
| 1 | Objetivo, não palavras | a frase exata que responde ao objetivo do pedido |
| 2 | Grau visível | todo claim marcado `verificado` (rodei/li) · `inferido` (decorre de verificado) · `assumido` (plausível, não checado). Repetir um assumido não o promove |
| 3 | Ataque registrado | **qual** caso adversarial foi tentado e o resultado (vazio, zero, máximo, concorrente, re-execução, deletado-e-recriado) |
| 4 | Checagem falseável | ao menos uma checagem que **teria falhado** se a conclusão estivesse errada |
| 5 | Duas primeiras linhas | entregam a verdade **e** o risco principal; ordem fixa: resposta → raciocínio → risco |

**Mais** (OPS-007 item 4): a 1ª linha diz quantas lacunas foram registradas e onde, ou 0 (G5 fora do número, ao lado: `· G5: <m>`).

## 2. Protocolo de teto de capacidade — OPS-002 **[V]**

Sinais objetivos: (1) claim central revisado 2× sem fato novo · (2) teste de aceite não cabe em uma frase · (3) plano de verificação é "ler de novo" · (4) toda decomposição deixa uma peça cuja condição de verdade ninguém enuncia.

Ao disparar: **pare de aprofundar; converta raciocínio em checagem** da mais barata à mais cara — executar a expressão → escrever o teste que ficaria vermelho → bisseção → ler a fonte → só então pensar mais. Encolha o claim ao verificado; entregue o resto como pergunta aberta com o que a fecharia. **Nunca blefe continuidade** entre o verificado e o chutado.
Corolário estrutural: todo loop tem (1) condição de parada verificada por **avaliador externo ao executor** e (2) **teto duro de iterações** declarado antes. Bateu o teto → declara o aberto.

## 3. Graus de evidência — OPS-003 **[V]** (títulos e o auto-probe) · **[I]** (a leitura das duas sub-regras)
- **Instrumento que erra em silêncio não produz `verificado`:** faça auto-probe barato (o `-v` removeu alguma linha? o `grep` olhou o arquivo certo?). [V: exemplo `-v` está no mapa]
- **Mordida por mutação promove *observação*, não *captura*:** leitura [I] — matar mutante prova que o teste morde, não que cobre o requisito. Leia a seção original (`_OPERATING-GATES.md` linhas ~108–137) antes de adotar esta redação.

## 4. Risco silencioso primeiro — OPS-004 **[V]**
Risco = P(erro) × custo do erro **não pego**. (1) liste toda superfície tocada; (2) para cada uma: *se isto estiver errado, quem me avisa?* — compilador / teste / usuário / **ninguém**; (3) ordene "ninguém" primeiro; (4) escreva o risco silencioso nº 1 **por extenso** na entrega.

## 5. Cerimônia por risco — OPS-006 **[V]**
**Nível leve** só se **todas**: (1) `fix`/`test` de lacuna mapeada (não feature) · (2) ≤30 linhas de código de aplicação (testes não contam) · (3) nenhum arquivo de schema/migração · (4) nenhum arquivo da área crítica ou de auth. Qualquer "não" ⇒ nível completo. **Nos dois níveis:** instrumentação e correção viram **um PR com dois commits** — `test:` (falha pelo motivo certo) depois `fix:` (o faz passar), ambos com trailer `Lacuna: <id>`. **Prova:** o commit `test:` sozinho falha; o `fix:` o faz passar; cole os dois resultados no PR.

## 6. Catálogo de gates mecânicos

| Gate | Onde roda | Falha quando | Saída | Parametrize |
|---|---|---|---|---|
| typecheck dos dois lados | local antes de empurrar + CI | erro de tipo | exit ≠ 0 | `{{TYPECHECK_CMD}}` |
| teste com escopo | local | teste do caminho falha | exit ≠ 0 | `{{TEST_SCOPED_CMD}}` (caminho **antes** da flag; integração `--runInBand`) |
| suíte completa | **só CI** (`FULL_SUITE=1` bloqueado local) | qualquer | job vermelho | — |
| `check:arch` | CI | import/camada proibida | exit 1 | regras de `{{LAYERS}}` |
| `dor-gate` | CI (passo `Governance`) | BRIEF novo sem DoR válido | 0 ok · 1 reprovado · 2 uso errado | corte (`--corte`) |
| `classe-risco` | maestro/revisor | — (classifica) | linha `verde|vermelho · revisor: … · lote: …` | `{{RED_PATHS}}` |
| `smoke-migration-gate` | CI/manual | migração não roda contra dado real | exit ≠ 0 | script do seu ORM |
| `debt-ledger-check` | CI | **[I]** débito sem registro (o script existe; o critério exato não foi lido) | exit ≠ 0 | — |
| `skill-audit` | ao tocar `.claude/skills/**` | finding ≠ 0 (golden ref ausente, anti-exemplo vivo, hotspot sem dono, clone cresceu, contrato violado) | 0 findings | **o agente não edita este diretório (deny)** |
| `plano-vault check` | CI | link/frontmatter/dependência inválidos | exit 1 | — |
| SAST + hook pre-push | CI + local | achado bloqueante | exit ≠ 0 | ferramenta do seu stack |
| `lacunas add` | no ato | falta `arquivo:linha`, evidência ou eixo; eixo trocado de classe | recusa | domínios, classes |
| `heavy-slot` | antes de teste de integração/build | sem vaga | espera e mostra o ocupante | `{{HEAVY_SLOTS}}` |

## 7. Mapa regra → enforcement (com gap declarado)  **[V]** (`_OPERATING-GATES.md` §Mapa)

Copie este formato para **toda** regra do seu `CLAUDE.md`. Regra sem linha aqui é aspiração.

| Regra | O que enforça hoje | Gap conhecido (declare) |
|---|---|---|
| OPS-001 gates de envio | checklist do reviewer + doc referenciado no `CLAUDE.md` | não é hook; depende do revisor independente |
| OPS-002 teto de capacidade | disciplina + revisor checa "pergunta aberta explícita" | sinais auto-reportados |
| OPS-003 graus | CBM-001 (estrutural) + revisor rejeita claim sem fonte | prosa livre não é lintável; auto-probe é auto-reportado, só vale se o relatório colar comando+resultado |
| OPS-004 risco silencioso | item 5 vira artefato obrigatório do relatório (FAIL de forma se ausente) | passos 1–4 são processo |
| OPS-005 fila | probe objetivo (`gh pr list`) — única OPS com fonte externa; `pulso` imprime `LOTE n/5 … SO-DRENA|ABERTO` | o revisor não vê a fila; item 8 (próximo passo+responsável) é só texto |
| OPS-006 cerimônia | predicado checável no diff (`git diff --numstat` + caminhos); commits `test:`→`fix:` provam a ordem | classificação declarada pelo agente; o veto do dono é o freio |
| OPS-007 lacuna | `lacunas add` recusa sem `arquivo:linha`/evidência/eixos; `sincronizar`/`triar`/`paradas`/`grupos` a cada ciclo; `tomar` com trava atômica e teto 3 | registro é auto-reportado: lacuna não registrada não aparece (freios: 1ª linha `LACUNAS NA CAIXA` e o revisor, que manda o pré-existente à caixa) |

**Regra de fechamento:** a metade auto-reportada de qualquer regra só fecha com **revisão independente**. É o enforcement de última instância.

## 8. Teste do gate (P5) — protocolo

1. **Controle negativo** por gate: um caso que **deve** falhar e falha (ex.: `dor-gate` com 2 critérios → 1).
2. **Controle positivo:** um caso que **deve** passar (3 critérios → 0).
3. **Sabotagem periódica:** injete um bug pequeno; a suíte tem de ficar vermelha. Rode **só** o teste-guarda que deve ficar vermelho, restaure, rode-o uma vez verde.
4. **Gate que passa 100% há muito tempo = sinal zero:** ou saturou (suba a barra) ou quebrou (teste-o).
5. **Cobertura que executa sem afirmar passa igual:** exija asserção do comportamento, não só linha coberta.
6. **Regra de repetição:** não repita gate sem ter editado o código que ele cobre.

## 9. O que **não** é gate (e por quê não virou)

- **Retornos + `PROVA` + hook `Stop` bloqueante** (BRIEF "Cerca de execução", 22/09): desenhado como único emissor de `PASSOU` por reexecução. **Aposentado em 10/11** — hoje "a prova é o CI do PR" e o implementador não grava `.claude/retornos/`. Lição: a prova mora onde o ambiente já a produz (CI), não em um segundo runner a manter. **[V]** (`implementador.md`)
- **Pipeline orquestrador → implementador → revisor com skills geradoras:** congelado em 10/11; valem o Contrato e os exemplos de referência. **[V]** (CLAUDE.md)
- **Skill que "lembra" de gate de fila:** skill só dispara quando invocada; o modo de falha real foi *ninguém invocar nada*. Por isso OPS-005 vive na camada sempre-ativa. **[V]**
