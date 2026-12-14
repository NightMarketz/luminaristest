# Gerado pela skill harness-ci-cd (GitLab CI). Nomes de job = checks que a proteção de branch deve exigir.
stages: [governance, quality, security]

default:
  interruptible: true

Governance:
  stage: governance
  image: node:20
  variables:
    GIT_DEPTH: "0"
  script:
    # `if` devolve o exit do dor-gate quando o ramo é tomado; nada de `|| true` (mascararia o exit code).
    {{CI_DOR_GITLAB}}
    - node .claude/skills/_harness/bin/auditar-harness.mjs

Quality:
  stage: quality
  {{CI_GITLAB_IMAGE_E_CACHE}}
  script:
    - {{TYPECHECK_CMD}}
    - {{CHECK_ARCH_CMD}}
    - {{TESTE_COMPLETO_CMD}}

Security:
  stage: security
  {{CI_GITLAB_SEGURANCA}}
