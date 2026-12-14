---
name: harness-ci-cd
description: Configura CI/CD do projeto a partir do `harness.config.json` — workflow (GitHub Actions ou GitLab CI) com jobs Governance, Quality e Security, hook pre-push, proteção de branch (gera o comando, não executa), migração de banco, estratégia de release, deploy e rollback. Use ao montar ou revisar o pipeline, quando o CI "passa mas não protege", ou ao definir regras de merge. Triggers "configura o CI", "pipeline", "regras de CI/CD", "proteção de branch", "release e deploy", "o que bloqueia o merge".
---

# harness-ci-cd (camadas L4–L5)

O CI é o **último gate mecânico**: tudo que o harness promete e não está no CI é só intenção. `<H>` = pasta `_harness`.

## Entradas do config
`ci_cd.{provider, jobs, ambientes, release, branch_protection, seguranca, migracoes, deploy}`, `qualidade.*`, `arquitetura.verificador`, `convencoes.branch_base`, `risco.*`, `fluxo.nivel`, e as variáveis `CI_SETUP_STEPS`, `CI_SEGURANCA_STEPS`, `CI_GITLAB_IMAGE_E_CACHE`, `CI_GITLAB_SEGURANCA`.

## Passos
1. **Provider**: `github-actions` → `templates/ci/github-actions.yml.tpl`; `gitlab-ci` → `templates/ci/gitlab-ci.yml.tpl`; outro → use o GitHub como modelo de **jobs** e traduza (peça a sintaxe ao dono). `nenhum` → só o hook pre-push (e registre lacuna `gate`).
2. **Preencha as 4 variáveis de CI** (elas **não** são derivadas de propósito): para a stack, copie de `presets-stack.md` §"Passos de CI por stack" e §Security. Grave-as em `variaveis`. Sem valor, o `renderizar` falha — é a proteção contra pipeline pela metade.
3. **Jobs** (de `ci_cd.jobs`):
   - **Governance** (N1+): `dor-gate --base origin/<base>` (só em PR), `auditar-harness`, teto do `CLAUDE.md`. Em N0, só a auditoria.
   - **Quality**: `TYPECHECK_CMD`, `CHECK_ARCH_CMD`, `TESTE_COMPLETO_CMD`. Cada comando que o config deixou `null` **some do job** e vira lacuna — não finja que roda.
   - **Security**: SAST + segredos + dependências, conforme `motor-de-decisao §4.3`. Em `criticidade ≥ alta`, Actions de terceiros fixadas por SHA.
4. **Renderize**: `node <H>/bin/renderizar.mjs --tpl <H>/templates/ci/github-actions.yml.tpl --config harness.config.json --out .github/workflows/ci.yml`. Arquivo existe? Mostre diff e peça `--forcar`; nunca sobrescreva em silêncio.
5. **Hook pre-push**: `renderizar` de `templates/hooks/pre-push.tpl` → `.githooks/pre-push`; `git config core.hooksPath .githooks` (**é configuração local**: explique ao dono; cada clone precisa disso — coloque a linha no `README`/`CLAUDE.md`).
6. **Proteção de branch** (`ci_cd.branch_protection`): gere o `gh api` (ou a UI/GitLab equivalente) com `required_status_checks.contexts = checks_obrigatorios`, squash-only, sem push direto, `required_approving_review_count = aprovacoes`. **Não execute**: é configuração persistente do servidor. Mostre o comando e peça o "sim".
7. **Migração** (`ci_cd.migracoes`): inclua o comando e o gate (banco com dado de formato real, ver tabela em `presets-stack.md`). Migração destrutiva = caminho vermelho (`red_paths`).
8. **Release/deploy/rollback**: grave a estratégia; **deploy automático só** se `criticidade ≤ media` e rollback testado. Sem rollback testado → manual + lacuna `gate` "testar rollback".
9. **Ordem de custo**: jobs baratos primeiro (`dor-gate`, `typecheck`), caros depois (`testes completos`, `SAST`); `concurrency: cancel-in-progress` para PR; cache de dependências.

## Saída
`.github/workflows/ci.yml` (ou `.gitlab-ci.yml`), `.githooks/pre-push`, comando de proteção de branch (no relatório), `ci_cd.*` completo no config.

## Verificação (binária)
- [ ] O YAML parseia: `node -e "require('yaml')"` indisponível? use `python -c "import yaml,sys;yaml.safe_load(open(sys.argv[1]))" <arquivo>` ou a validação do provider (`actionlint` se instalado) `[I]`.
- [ ] Todo `checks_obrigatorios` existe como nome de job no arquivo (auditoria A09 → exit 0).
- [ ] `grep -c '{{' <workflow>` → 0 (nenhum placeholder), e `${{ github… }}` do GitHub intacto.
- [ ] Cada comando do job roda local e sai 0 (ou está documentado como `null` + lacuna).
- [ ] O pre-push roda em < 60 s no repositório limpo `[I]` (se não, mova o pesado para o CI).

## Lacunas
Comando ausente (sem typecheck/SAST), proteção de branch não aplicada, rollback não testado, Actions sem SHA em projeto regulado, segredo de CI a criar → `lacunas.mjs add` com `classe=gate|debito`, `dominio=operacao|engenharia`, eixo `exposicao` ≥ `E3` quando envolve produção.
