# Template de Definition of Ready (DoR) — Luminaris

> Contrato obrigatório de entrada para toda **feature nova** especificada via [`sessao-planejamento`](../../.claude/skills/sessao-planejamento/SKILL.md) e executada via [`sessao-feature`](../../.claude/skills/sessao-feature/SKILL.md).
>
> **Exceções explícitas (não exigem DoR separado):**
> - Correção de defeito em comportamento já especificado (`sessao-instrumentacao` → `sessao-correcao`), cujo contrato de entrada é o **teste-guarda vermelho** reproduzindo a lacuna.
> - PR exclusivamente documental, de refatoração estrutural sem mudança de comportamento observável ou de bump de dependência.

## Regras do gate de entrada

1. **Formato obrigatório (`Dado / Quando / Então`):** todo BRIEF ou spec de feature nova deve conter a seção `## Critérios de aceite (DoR)` com **no mínimo 3 cenários** verificáveis (incluindo pelo menos 1 caminho de erro/borda).
2. **Sem código antes do DoR:** se o BRIEF/spec alvo não contiver os critérios `Dado / Quando / Então` preenchidos (ou trouxer placeholders), a sessão de implementação **para antes de gerar código** e solicita o preenchimento do DoR.
3. **Vínculo com o Definition of Done (DoD):** cada critério `Dado / Quando / Então` deve apontar a camada de verificação correspondente em [`TESTES.md`](TESTES.md) (`unit`, `integration`, `acceptance`, `vitest` ou `runbook-tela`). Fluxos ponta a ponta HTTP + banco entram em `*.acceptance.test.ts` (executados pelo job `acceptance` do CI).
4. **Verificação adversarial:** o [`.claude/agents/revisor-independente.md`](../../.claude/agents/revisor-independente.md) confere a presença de pelo menos 3 critérios `Dado / Quando / Então` no passo 1 (antes de abrir o diff) e reprova PR de feature nova sem DoR válido.

---

## Template copiável (incluir no BRIEF / spec da tarefa)

```markdown
## Contexto
[1–2 frases descrevendo o problema ou incremento e o link para o nó em `docs/plano/nos/<ID>.md`]

## Critérios de aceite (DoR)
1. **Dado** [estado inicial / pré-condição concreta], **quando** [ação / chamada / evento], **então** [resultado observável e mensurável] — *Verificação:* [`*.acceptance.test.ts` | `*.integration.test.ts` | `*.test.ts` | `vitest`]
2. **Dado** [estado inicial], **quando** [ação], **então** [resultado observável] — *Verificação:* [...]
3. **Dado** [entrada inválida / condição de borda ou concorrência], **quando** [ação], **então** [erro tipado / recusa sem efeito colateral] — *Verificação:* [...]

## Fora de escopo
- [O que deliberadamente não será alterado nesta tarefa]

## Dependências e Write-set
- **Depende de:** [nós / PRs / ADRs ou `nenhuma`]
- **Write-set previsto:** [`server/src/features/<modulo>/**`, `my-app/features/<modulo>/**`]
```
