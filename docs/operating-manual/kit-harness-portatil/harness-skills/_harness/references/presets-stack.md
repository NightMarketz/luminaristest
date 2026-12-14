# Presets por stack

Usados pela `harness-arquitetura` (verificador de camadas, typecheck, teste com escopo) e pela `harness-ci-cd` (preenche
`CI_SETUP_STEPS`, `CI_SEGURANCA_STEPS`, `CI_GITLAB_*`). **Todo comando aqui é [P]**: conhecido do ecossistema, não executado neste kit.
A skill roda o comando no projeto (`--help` ou execução real) antes de gravá-lo no config; se falhar, pergunta ao dono.
Se o `detectar-stack` achou um script em `package.json`/`Makefile`, ele **vence** o preset.

Legenda de coluna: **typecheck** = prova de tipos sem gerar saída · **teste c/ escopo** = roda só o caminho tocado (`<caminho>` literal) ·
**arquitetura** = verificador de camadas/dependências · **SAST** = análise estática de segurança · **deps** = instalação reprodutível.

## Tabela rápida

| Stack | typecheck | teste c/ escopo | arquitetura | SAST | deps (CI) |
|---|---|---|---|---|---|
| TypeScript / Node (npm) | `npx tsc --noEmit` | `npx vitest run <caminho>` ou `npx jest <caminho>` | `npx depcruise src --config` ou `npx madge --circular src` ou ESLint `import/no-restricted-paths` | `semgrep --config auto --error` ou CodeQL | `npm ci` |
| TypeScript (pnpm / yarn) | idem | idem com `pnpm exec` / `yarn` | idem | idem | `pnpm install --frozen-lockfile` / `yarn install --immutable` |
| Python | `mypy .` ou `pyright` | `pytest <caminho>` | `import-linter` (`lint-imports`) | `bandit -r . -ll` + `semgrep` | `pip install -r requirements.txt` ou `poetry install` / `uv sync --frozen` |
| Go | `go vet ./...` (tipo já é do compilador: `go build ./...`) | `go test <pacote>/...` | `go-arch-lint check` ou `depguard` no `golangci-lint` | `gosec ./...` | `go mod download` |
| Rust | `cargo check --all-targets` | `cargo test <nome-ou-modulo>` | `cargo deny check` (dependências) + módulos `pub(crate)`; ou `cargo-modules` | `cargo audit` | `cargo fetch --locked` |
| Java (Maven) | `mvn -q -DskipTests compile` | `mvn -q -Dtest=<Classe> test` | **ArchUnit** (teste JUnit) | `spotbugs` + `semgrep` ou CodeQL | `mvn -q dependency:go-offline` |
| Java / Kotlin (Gradle) | `./gradlew compileJava` | `./gradlew test --tests <Classe>` | ArchUnit | CodeQL / `semgrep` | `./gradlew --no-daemon dependencies` |
| .NET | `dotnet build --no-restore -warnaserror` | `dotnet test --filter <Nome>` | **NetArchTest** / ArchUnitNET (teste) | `dotnet list package --vulnerable` + CodeQL | `dotnet restore --locked-mode` |
| PHP | `vendor/bin/phpstan analyse` ou `psalm` | `vendor/bin/phpunit <caminho>` | `deptrac analyse` | `semgrep` / `psalm --taint-analysis` | `composer install --no-interaction --prefer-dist` |
| Ruby | `bundle exec srb tc` (Sorbet, se houver) | `bundle exec rspec <caminho>` | `packwerk check` | `brakeman -q --no-pager` | `bundle install --jobs 4` |

Quando a stack **não tem tipo estático** (Ruby sem Sorbet, PHP sem PHPStan, Python sem mypy): o gate `typecheck` vira `lint` + teste;
registre isso em `decisoes.escolhas_tomadas` ("sem typecheck: custo de adotar > benefício agora") e abra lacuna `classe=debito`.

## Verificador de arquitetura — o que cobrar

Qualquer que seja a ferramenta, a regra mínima é **a camada de baixo não importa a de cima** e **a camada X só fala com a vizinha**.
Gere o arquivo de regras a partir de `arquitetura.camadas` do config, na ordem declarada (topo → base):

- **JS/TS** — `dependency-cruiser`: uma regra `forbidden` por par proibido; `name: no-<baixo>-importa-<cima>`, `severity: error`.
- **Python** — `import-linter`: contrato `layers` com `layers = [a, b, c]` e `containers = [pacote]`.
- **Go** — `go-arch-lint`: `components` + `deps` com `mayDependOn`.
- **Java/.NET** — teste de arquitetura: `layeredArchitecture().layer(..).whereLayer(..).mayOnlyBeAccessedByLayers(..)` (ArchUnit) / `Types.InAssembly(..).Should().NotHaveDependencyOn(..)` (NetArchTest).
- **PHP** — `deptrac.yaml` com `layers` + `ruleset`.
- **Rust** — sem verificador de camada maduro: use um *workspace* com um crate por camada e deixe o `Cargo.toml` proibir a dependência.

O comando final vai para `qualidade.check_arch` (`CHECK_ARCH_CMD`). O gate precisa **falhar numa violação plantada** — a `harness-arquitetura` planta uma, confere o exit ≠ 0 e a remove.

## Passos de CI por stack (preenchem `CI_SETUP_STEPS`)

GitHub Actions — cada item é uma lista YAML já indentada em 6 espaços (o renderizador preserva a indentação do placeholder):

- **Node/npm**
  ```yaml
  - uses: actions/setup-node@v4
    with: { node-version: 'lts/*', cache: npm }
  - run: npm ci
  ```
- **Python** — `actions/setup-python@v5` (`cache: pip`) + `pip install -r requirements.txt`
- **Go** — `actions/setup-go@v5` (`go-version-file: go.mod`) + `go mod download`
- **Rust** — `dtolnay/rust-toolchain@stable` + `Swatinem/rust-cache@v2`
- **Java** — `actions/setup-java@v4` (`distribution: temurin`, `cache: maven|gradle`)
- **.NET** — `actions/setup-dotnet@v4` + `dotnet restore`
- **PHP** — `shivammathur/setup-php@v2` + `composer install`
- **Ruby** — `ruby/setup-ruby@v1` (`bundler-cache: true`)

`CI_SEGURANCA_STEPS` (GitHub): `semgrep` via `returntocorp/semgrep-action` ou `github/codeql-action/init`+`analyze`; varredura de segredo com
`gitleaks/gitleaks-action@v2`; dependência com `actions/dependency-review-action@v4` (em PR). GitLab: `include: template: Security/SAST.gitlab-ci.yml`
e `Security/Secret-Detection.gitlab-ci.yml` (**[P]** nomes de template — confira na versão do GitLab do dono).

**Versões de Action são [P]**: fixe por SHA se `risco.criticidade` for `alta` ou `regulada` (a skill pergunta; padrão = tag maior).

## Banco e migração (preenche `ci_cd.migracoes`)

| ORM / ferramenta | Comando de aplicar | Gate que importa |
|---|---|---|
| Prisma | `npx prisma migrate deploy` | aplicar a migração num banco com **dado de formato real** (fixture exportada), não vazio |
| Alembic | `alembic upgrade head` | `alembic check` + subir e descer 1 revisão |
| Django | `python manage.py migrate` | `makemigrations --check --dry-run` |
| Flyway / Liquibase | `flyway migrate` / `liquibase update` | `validate` antes do `migrate` |
| EF Core | `dotnet ef database update` | script idempotente (`dotnet ef migrations script --idempotent`) revisado |
| Rails | `bin/rails db:migrate` | `db:migrate:status` limpo no CI |
| Sem ORM | `psql -f` / `sqlite3` | arquivo numerado, aplicado em ordem, em banco de fixture |

Regra transversal: migração destrutiva (DROP, ALTER que perde dado) é caminho vermelho + exige `decisoes` do dono. A `harness-ci-cd` marca `migracoes.gate` em `ci_cd.branch_protection.checks_obrigatorios`.

## Estratégia de release e deploy — escolhas comuns

| Perfil | `release.estrategia` | `deploy.estrategia` | `deploy.rollback` |
|---|---|---|---|
| Biblioteca publicada | `semver-por-tag` | `publicar-no-registro` | `deprecate` + versão corretiva (não existe "despublicar") |
| Serviço web com 1 ambiente | `trunk-continuo` | `manual` ou `automatico-na-main` | reimplantar imagem anterior |
| Serviço web com staging | `trunk + promocao` | `automatico-em-staging, manual-em-producao` | reimplantar + restaurar backup |
| Aplicativo móvel | `release-train` | loja | congelar rollout + versão corretiva |
| Regulado / fiscal | `trunk + janela` | `manual com checklist assinado` | backup verificado **antes** de cada deploy |

Se o dono não decide, a skill grava `trunk-continuo` + `manual` (o mais seguro por padrão), anota em `escolhas_tomadas` e **não** automatiza deploy.
