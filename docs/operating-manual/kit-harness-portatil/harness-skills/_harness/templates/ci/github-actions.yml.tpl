name: ci
# Gerado pela skill harness-ci-cd. Os checks abaixo são os nomes que a proteção de branch deve exigir.
on:
  pull_request:
    branches: [{{BASE_BRANCH}}]
  push:
    branches: [{{BASE_BRANCH}}]

concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: true

jobs:
  governance:
    name: Governance
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      {{CI_DOR_STEP}}
      - name: Auditoria do harness
        run: node .claude/skills/_harness/bin/auditar-harness.mjs

  quality:
    name: Quality
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      {{CI_SETUP_STEPS}}
      - name: Typecheck
        run: {{TYPECHECK_CMD}}
      - name: Arquitetura (fronteiras de camada)
        run: {{CHECK_ARCH_CMD}}
      - name: Testes (suíte completa — só o CI roda)
        run: {{TESTE_COMPLETO_CMD}}

  security:
    name: Security
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      {{CI_SEGURANCA_STEPS}}
