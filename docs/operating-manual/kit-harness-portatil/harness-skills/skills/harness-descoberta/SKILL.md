---
name: harness-descoberta
description: Descobre, só lendo arquivos, a stack e o estado de governança de um projeto (linguagens, frameworks, ORM, testes, lint, tipos, arquitetura, segurança, CI, infra, docs existentes, git) e devolve o que NÃO se detecta. Use antes de configurar o harness, ao reauditar um projeto, ou quando o dono perguntar "o que esse repo usa?". Chamada pela harness-orquestradora (passo 1); pode rodar sozinha. Triggers "detecta a stack", "o que o projeto usa", "mapeia o repo", "descobre as convenções".
---

# harness-descoberta

Somente leitura: não instala, não executa build, não abre rede. `<H>` = pasta `_harness` ao lado desta skill.

## Entradas
Raiz do repositório (padrão: diretório atual). Nenhum campo do config é necessário.

## Passos
1. `node <H>/bin/detectar-stack.mjs --raiz . [--profundidade 3]` → JSON.
2. Para cada campo, classifique a evidência: `[V]` achada em arquivo (ex.: `go.mod`), `[I]` deduzida (ex.: `pytest` por pasta `tests/` sem dependência declarada).
3. **Monorepo**: se `monorepo = true`, repita por workspace (`server/`, `app/`…) e mantenha **uma** linha por workspace no resumo.
4. **Estilo de commit**: leia os 50 últimos (`git log -50 --format=%s`); é `conventional` se ≥ 60% casam `^(feat|fix|docs|chore|refactor|test|perf|ci)(\(.+\))?!?:`.
5. **Docs existentes**: liste `CLAUDE.md`, `AGENTS.md`, `.claude/`, `docs/adr`, `docs/plano`, `CONTRIBUTING.md`. Se já há `CLAUDE.md` > teto, anote (a `harness-contexto` precisa decidir sobre ele).
6. **Lacunas de detecção**: tudo em `perguntar[]` + os quatro blocos que nunca se detectam (`risco_e_oraculo`, `dono_e_forks`, `capacidade_e_modelos`, `fluxo_de_merge_e_revisao`).
7. **Armadilhas**: dois lockfiles (qual gerenciador?), dois frameworks de teste, CI desatualizado (workflow referencia script que não existe), `.env` versionado (anote **sem ler o valor**).

## Saída
Resumo ≤ 10 linhas (linguagem, framework, ORM, testes, lint/tipos, gerenciador, CI, infra, git) com a evidência de cada, e a lista de perguntas pendentes **na ordem do questionário**. Nunca devolva o JSON cru ao dono.

## Verificação (binária)
- [ ] O comando saiu 0 e o JSON parseou.
- [ ] Cada afirmação do resumo cita um arquivo.
- [ ] Nenhum valor de `.env`/segredo foi lido ou repetido.
- [ ] A lista de perguntas pendentes inclui os 4 blocos que nunca se detectam.

## Lacunas
Detector errou ou ficou cego (stack não suportada, estrutura fora do padrão) → registre como lacuna `classe=debito`, `dominio=engenharia`, local `_harness/bin/detectar-stack.mjs` com o caso concreto.
