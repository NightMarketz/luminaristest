# Template de Definition of Ready (DoR) — Luminaris

> Contrato obrigatório de entrada para toda **feature nova** especificada via [`sessao-planejamento`](../../.claude/skills/sessao-planejamento/SKILL.md) e executada via [`sessao-feature`](../../.claude/skills/sessao-feature/SKILL.md).
>
> **Exceções explícitas (não exigem DoR separado):**
> - Correção de defeito em comportamento já especificado (`sessao-instrumentacao` → `sessao-correcao`), cujo contrato de entrada é o **teste-guarda vermelho** reproduzindo a lacuna.
> - PR exclusivamente documental, de refatoração estrutural sem mudança de comportamento observável ou de bump de dependência.

## Alcance — só BRIEF novo

O gate vale para BRIEF/spec que **ainda não estava na `main` quando este template entrou**. BRIEF anterior segue como está: não é devolvido ao planejamento nem reprovado por falta da seção.

A conferência mecânica é [`scripts/dor-gate.mjs`](../../scripts/dor-gate.mjs), passo do check obrigatório `Governance – OPS-001 layer present`: julga o BRIEF/spec novo que o PR cria, edita ou renomeia. O BRIEF coberto pelas exceções acima declara, em linha própria, `DoR: dispensado — <correcao|refatoracao|documental|bump> — <motivo>`.

Para conferir, compare o commit que criou cada arquivo: `git log origin/main --diff-filter=A --format="%h %cs" -- <arquivo>`. BRIEF com commit anterior ao deste template está fora do gate; BRIEF sem commit na `main` está dentro.

## Regras do gate de entrada

1. **Formato obrigatório (pelo tipo de comportamento):** todo BRIEF ou spec de feature nova dentro do alcance acima deve conter a seção `## Critérios de aceite (DoR)` com **no mínimo 3 critérios** verificáveis (incluindo pelo menos 1 caminho de erro/borda; o item não funcional conta como critério) e cobrir as **4 camadas**:
   1. **Caminho feliz.**
   2. **Negativos e bordas:** falha externa, vazio, repetição/idempotência e permissão.
   3. **Requisito não funcional com número**, na linha `**Não funcional:**` dentro da própria seção. Se nada não funcional se aplica, a linha diz `não se aplica — motivo`.
   4. **Fora de escopo declarado**, na seção `## Fora de escopo`.

   O formato de cada critério segue o comportamento:
   - **`Dado / Quando / Então`:** regra de negócio, fluxo condicional e máquina de estado.
   - **Checklist binário:** tela, validação, CRUD e restrição técnica. Cada item é um comportamento observável que passa ou falha, sem palavra vaga (*rápido, seguro, intuitivo*) sem número ou referência.
2. **Sem código antes do DoR:** se o BRIEF/spec alvo, dentro do alcance, não contiver os critérios preenchidos no formato da regra 1 (ou trouxer placeholders), a sessão de implementação **para antes de gerar código** e solicita o preenchimento do DoR.
3. **Vínculo com o Definition of Done (DoD):** cada critério, cenário ou item de checklist, deve apontar a camada de verificação correspondente em [`TESTES.md`](TESTES.md) (`unit`, `integration`, `acceptance`, `vitest` ou `runbook-tela`; em BRIEF cujo alvo é script de processo, `node --test` sobre `scripts/*.test.mjs`). Fluxos ponta a ponta HTTP + banco entram em `*.acceptance.test.ts`, do projeto Jest e do job `acceptance`.
4. **Verificação adversarial:** o [`.claude/agents/revisor-independente.md`](../../.claude/agents/revisor-independente.md) confere a presença de pelo menos 3 critérios no formato da regra 1 no passo 1 (antes de abrir o diff) e reprova PR de feature nova, dentro do alcance, sem DoR válido.

---

## Template copiável (incluir no BRIEF / spec da tarefa)

BRIEF novo abre com o resumo para o dono, antes de `## Contexto`: o formato está em [`sessao-planejamento`](../../.claude/skills/sessao-planejamento/SKILL.md), "Resumo para o dono". O resumo não é conferido pelo `dor-gate.mjs` e não conta como critério de aceite.

```markdown
## Contexto
[1–2 frases descrevendo o problema ou incremento e o link para o nó em `docs/plano/nos/<ID>.md`]

## Critérios de aceite (DoR)
1. **Dado** [estado inicial / pré-condição concreta], **quando** [ação / chamada / evento], **então** [resultado observável e mensurável] — *Verificação:* [`*.acceptance.test.ts` (regra 3) | `*.integration.test.ts` | `*.test.ts` | `vitest`]
2. **Dado** [estado inicial], **quando** [ação], **então** [resultado observável] — *Verificação:* [...]
3. **Dado** [entrada inválida / condição de borda ou concorrência], **quando** [ação], **então** [erro tipado / recusa sem efeito colateral] — *Verificação:* [...]

<!-- Escolha o formato por comportamento (regra 1) e apague o que não usar. Tela, validação, CRUD ou restrição técnica usam os itens de checklist abaixo; feature com os dois tipos de comportamento mistura os dois formatos. -->
- [ ] [comportamento observável que passa ou falha] — *Verificação:* [...]
- [ ] [...] — *Verificação:* [...]
- [ ] [entrada inválida ou borda: o que é recusado e o que o usuário vê] — *Verificação:* [...]

- [ ] **Não funcional:** [métrica] [≤ | ≥ | =] [número] [unidade], medido em [onde/como] — *Verificação:* [...]
<!-- Nada não funcional se aplica? Troque a linha acima por: **Não funcional:** não se aplica — [motivo] -->

## Fora de escopo
- [O que deliberadamente não será alterado nesta tarefa]

## Dependências e Write-set
- **Depende de:** [nós / PRs / ADRs ou `nenhuma`]
- **Write-set previsto:** [`server/src/features/<modulo>/**`, `my-app/features/<modulo>/**`]
```
