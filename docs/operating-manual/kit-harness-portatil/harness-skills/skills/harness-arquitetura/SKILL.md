---
name: harness-arquitetura
description: Define e faz cumprir a arquitetura do projeto — camadas e direção de dependência, fronteiras entre tecnologias, tenancy, bloco STOP — instalando um verificador que QUEBRA O BUILD na violação (dependency-cruiser, import-linter, ArchUnit, deptrac, go-arch-lint…). Use ao definir ou formalizar arquitetura, quando o agente "inventa" estrutura, ou antes de aceitar código de agente em camada errada. Triggers "defina a arquitetura", "camadas do projeto", "verificador de arquitetura", "o agente quebrou a camada", "regras de dependência".
---

# harness-arquitetura (camada L3)

Regra escrita sem gate é sugestão. Aqui toda regra de camada vira **comando que falha**. `<H>` = pasta `_harness`.

## Entradas do config
`arquitetura.{estilo, camadas, verificador, tenancy, persistencia, fronteiras[], stop[]}`, `stack.*`, `qualidade.{typecheck, teste_escopo}`. Presets: `<H>/references/presets-stack.md`.

## Passos
1. **Camadas**: se `arquitetura.camadas` está vazio, derive da árvore de pastas (ex.: `routes → controllers → services → repositories → db`) e **mostre ao dono** a ordem e o que importa o quê. Ele confirma; você grava.
2. **Direção**: regra = "camada de cima pode importar a de baixo; nunca o contrário; pulo de camada só se declarado". Monte a matriz proibida (n×n) e liste as ≤ 3 exceções atuais (código real que já viola) — **não** conserte agora; elas viram baseline.
3. **Verificador**: escolha pela stack (`presets-stack.md` §"Verificador de arquitetura"). Gere o arquivo de regras (`.dependency-cruiser.cjs`, `.importlinter`, `deptrac.yaml`, `.go-arch-lint.yml` ou teste ArchUnit/NetArchTest) **a partir de `camadas`**; nunca escreva à mão uma lista que já está no config.
4. **Baseline**: as violações existentes entram num arquivo de baseline versionado (`arquitetura-baseline.json` ou o formato da ferramenta), com data. O gate falha só em violação **nova**. Um contador de baseline que só desce é lacuna `debito`.
5. **Prova de vida do gate (obrigatória)**: plante uma violação (um `import` proibido num arquivo temporário), rode `CHECK_ARCH_CMD`, confirme **exit ≠ 0**, remova. Gate que nunca falhou não conta como gate.
6. **Fronteiras de tecnologia** (`arquitetura.fronteiras[]`): para cada par "se o dado é X → tecnologia A; se Y → B", escreva uma linha em `docs/operating-manual/ARQUITETURA-CONTRATO.md` com a tabela de decisão e o `PARE` correspondente (viram a seção STOP do `CLAUDE.md`).
7. **Tenancy/escopo** (`arquitetura.tenancy`): se há multi-tenant, registre **onde** o escopo entra (middleware/repositório) e um teste de isolamento por tenant como item de DoR de toda feature nova.
8. **Gate no CI e no pre-push**: grave o comando em `arquitetura.verificador` (vira `CHECK_ARCH_CMD`) e confira que `harness-ci-cd` o inclui no job Quality.

## Saída
Arquivo de regras do verificador, baseline, `ARQUITETURA-CONTRATO.md`, `arquitetura.verificador` no config, STOP atualizado no `CLAUDE.md`.

## Verificação (binária)
- [ ] `CHECK_ARCH_CMD` sai 0 no repositório limpo (com baseline).
- [ ] Com a violação plantada, sai ≠ 0 (e o plantio foi removido: `git status` limpo).
- [ ] O arquivo de regras tem **uma** regra por par proibido e cita `arquitetura.camadas`.
- [ ] Cada `fronteira` tem um `PARE` no `CLAUDE.md`.
- [ ] Stack sem verificador maduro (Rust, shell): registrada a alternativa (crate por camada) **ou** lacuna aberta.

## Lacunas
Violações do baseline, camada ambígua, módulo que não cabe em nenhuma camada, decisão de fronteira pendente → `lacunas.mjs add` com `classe=debito|fork`, `dominio=engenharia`, local = arquivo:linha. Decisão de arquitetura é **fork do dono**: pergunte, não decida.
