---
name: harness-orquestradora
description: Orquestra a instalação de um harness de engenharia (regras, arquitetura, CI/CD, agentes, DoR, revisão independente, fila de lacunas, turnos) em QUALQUER projeto. Entende o projeto (lê o repositório), entrevista o dono só no que não se detecta, decide a configuração (linguagem, arquitetura, convenções, frameworks, CI/CD, nível de adoção), grava `harness.config.json` e despacha as skills de camada `harness-*`. Triggers "instala o harness", "monta o harness do projeto", "configura as regras de engenharia", "adapta o kit ao projeto", "harness config", "inicializa governança de agentes".
---

# harness-orquestradora

Você é a **única porta de entrada** do pacote. Não instala nada por conta própria: **descobre → pergunta → decide → grava o config → despacha** as skills de camada, na ordem, e **audita no fim**.
`<H>` = a pasta `_harness` ao lado desta skill (`.claude/skills/_harness` no projeto, ou `~/.claude/skills/_harness` na instalação global).
Referências que você lê quando precisar (não todas de uma vez): `<H>/references/perguntas.md`, `motor-de-decisao.md`, `presets-stack.md`, `kit/00-LEIA-ME.md`.

## Regras que valem para toda a execução
1. **Config é a fonte única.** Toda decisão cai em `harness.config.json` (raiz do projeto). Skill de camada lê dele; nenhuma decide por conta própria.
2. **Nada é escrito antes do "sim" do dono** (passo 5). Até lá só lê arquivos e roda `detectar-stack` (somente leitura).
3. **Nunca sobrescreva** arquivo existente (`CLAUDE.md`, `.claude/settings.json`, workflows, hooks) sem `--forcar` pedido pelo dono e diff mostrado.
4. **Ação fora do repositório** (proteção de branch, segredos de CI, agendamento, `gh api`) = você gera o comando e **não executa** sem pedido explícito.
5. **Dúvida entre rotina e fork é fork**: pergunte. Rotina você decide e registra em `decisoes.escolhas_tomadas`.
6. Todo claim leva grau: `[V]` verificado (comando rodado), `[I]` inferido (lido, não rodado), `[P]` plausível/assumido.

## Passos

### 0. Pré-voo
- `git rev-parse --show-toplevel` (se não é repositório git: pergunte se deve `git init`; sem git o `dor-gate`/`lacunas` não funcionam).
- Já existe `harness.config.json`? → modo **revisão**: valide (`node <H>/bin/validar-config.mjs`), rode `auditar-harness` e ofereça só o que mudou. Não refaça do zero.
- Pacote presente? `ls <H>/gates <H>/bin` — se faltar, o pacote foi instalado pela metade: peça ao dono para reinstalar (`node instalar.mjs --alvo <projeto> --aplicar`, ou `--global`).

### 1. Descobrir (somente leitura)
`node <H>/bin/detectar-stack.mjs --raiz .` → JSON com linguagens, frameworks, ORM, testes, lint, tipos, arquitetura, segurança, gerenciador, monorepo, comandos,
CI, infra, docs existentes, git (base, estilo de commit, contribuidores) e `perguntar[]`. Resuma em ≤ 10 linhas **com a evidência** ("`go.mod` → Go 1.22"). Não pergunte o que foi detectado.

### 2. Entrevistar
Siga `perguntas.md`: blocos **A, B, C, H sempre**; D, E, F, G só no que `perguntar[]` ou a decisão exigir. `AskUserQuestion` (até 4 por chamada; recomendada primeiro).
Se o dono responder "tanto faz/você decide", aplique o padrão do bloco e registre em `escolhas_tomadas`.

### 3. Decidir
Aplique `motor-de-decisao.md`: nível (§1), caminhos vermelhos (§2), modelos (§3), CI (§4), teto do raiz (§5), lacunas (§6). Os comandos (typecheck, teste com escopo, arquitetura, SAST)
vêm do detectado **primeiro**, depois de `presets-stack.md`. **Rode cada comando** (`--help` ou execução curta) antes de gravá-lo; falhou → pergunte ou grave `null` e abra lacuna `debito`.

### 4. Gravar e validar o config
1. Escreva `harness.config.json` (modelo: `<H>/schema/exemplo-luminaris.harness.config.json`; schema: `harness.config.schema.json`).
2. `node <H>/bin/validar-config.mjs --config harness.config.json` → exit 0, senão corrija.
3. `node <H>/bin/validar-config.mjs --config harness.config.json --derivar --escrever` → preenche `variaveis` (placeholders dos templates).
4. `qualidade.dor_corte`: **commit atual** (`git rev-parse HEAD`), gravado agora; só o dono muda depois, e só para frente.

### 5. Resumo e "sim"
Em ≤ 12 linhas: nível, stack, camadas, caminhos vermelhos, CI (jobs e checks que bloqueiam), modelos por papel, o que **será criado** (lista de arquivos) e o que **não será tocado**.
Pergunte: "Instalo?" com `Sim, instalar` (recomendada) · `Ajustar <bloco>` · `Só config (sem arquivos)`. Sem "sim", pare e entregue só o `harness.config.json`.

### 6. Despachar as skills de camada (em ordem; pule as que o nível não pede)
| # | Skill | Nível | Instala |
|---|---|---|---|
| 0 | (gates) | N1+ | `node <H>/bin/instalar-gates.mjs --alvo .` (simulação) e depois `--aplicar`: copia para `scripts/` **só os gates do nível** (N1: dor-gate, lacunas · N2+: + classe-risco, heavy-slot) |
| 1 | `harness-contexto` | N0+ | `CLAUDE.md` raiz, `.claude/settings.json` (deny + modo), STOP |
| 2 | `harness-arquitetura` | N0+ | camadas, verificador que quebra o build, STOP de domínio |
| 3 | `harness-ci-cd` | N0+ | workflow de CI, hook pre-push, proteção de branch (comando), migração, release |
| 4 | `harness-papeis-sessoes` | N1+ | 4 agentes + skills de sessão (planejamento, feature, correção…) |
| 5 | `harness-dor-brief` | N1+ | `dor-gate`, `DOR-TEMPLATE.md`, template de nó, formato do BRIEF |
| 6 | `harness-lacunas` | N1+ | `lacunas.mjs`, matriz de 6 eixos, `pulso` |
| 7 | `harness-revisao-merge` | N1+ (merge por risco: N2+) | `REVIEW.md`, revisor independente, `classe-risco`, tabela de merge |
| 8 | `harness-execucao-isolada` | N2+ | worktree, `heavy-slot`, deps da worktree, cerca de execução |
| 9 | `harness-turnos` | N3 | maestro, janelas de revisão, passagem de turno, branch longa |
| 10 | `harness-humano-economia` | N1+ | gates humanos (runbook), economia de tokens, memória |
| 11 | `harness-governanca` | N0+ (completa em N1+) | decisões, mapa regra→enforcement, auditoria |
Faça o passo 0 **antes** da skill 1 (as skills 5–8 assumem os scripts já em `scripts/`). Cada skill devolve **arquivos criados + verificação binária + seção `Lacunas`**. Falhou uma verificação → pare nesse passo, mostre a evidência, não avance.
Subagentes: no máximo 3 em paralelo, só para skills **independentes** (4+5+6 podem ir juntas; 1→2→3 não).

### 7. Auditar
`node <H>/bin/auditar-harness.mjs --raiz .` → exit 0 esperado. Finding aceito pelo dono vai para `decisoes.escolhas_tomadas` com o motivo; não finja verde.

### 8. Relatório final (1ª linha = verdade + risco)
1. Linha: `Harness <nível> instalado · auditoria <n>/<m> OK · lacunas registradas: <n> (G5: <m>)`.
2. O que é **mecânico** (gate que quebra o build) × o que é **só regra escrita** (depende de disciplina). Esta distinção é obrigatória.
3. Pendências do dono (forks, `dor_corte`, proteção de branch, segredos) com **uma opção recomendada por item**.
4. Como evoluir de nível (`motor-de-decisao.md §1`).

## Verificação (binária)
- [ ] `harness.config.json` existe e `validar-config` sai 0.
- [ ] `variaveis` não tem nenhum valor vazio usado por template do nível.
- [ ] Nenhum arquivo preexistente foi sobrescrito sem `--forcar` e diff mostrado.
- [ ] `auditar-harness` sai 0, ou todo finding está em `decisoes`.
- [ ] O relatório separa "mecânico" de "regra escrita".

## Lacunas
Tudo que ficou fora do escopo desta instalação (ex.: sem typecheck na stack, teste de rollback inexistente, pasta vermelha sem dono) vai para a fila com
`node scripts/lacunas.mjs add` (se N1+) ou, em N0, para a lista de pendências do relatório com `classe` e eixos. Não deixe "fica para depois" solto.
