# Template de Definition of Ready (DoR) — {{PROJETO}}

> Contrato de entrada para toda **feature nova**: especificada via `sessao-planejamento`, executada via `sessao-feature`.
> Conferência mecânica: `scripts/dor-gate.mjs` (passo `Governance` do CI). O gate lê **este arquivo**: os `[...]` do bloco
> ```markdown abaixo são os placeholders que um BRIEF preenchido não pode mais conter. Não mude o formato do bloco.
>
> **Exceções (declare em linha própria `DoR: dispensado — <correcao|refatoracao|documental|bump> — <motivo>`):**
> correção de defeito já especificado (contrato de entrada = teste-guarda vermelho) · PR só de documentação, refatoração
> sem mudança observável ou bump de dependência.

## Alcance — só BRIEF novo
O gate vale para BRIEF/spec que **ainda não existia** no commit de corte (`qualidade.dor_corte` do `harness.config.json`).
Alvo = arquivo `.md` sob `docs/` cujo nome tem `brief` ou `spec` como palavra, fora de `docs/plano/decisoes/`.

## Regras do gate de entrada
1. **Mínimo de {{DOR_MIN}} critérios** na seção `## Critérios de aceite (DoR)`, incluindo pelo menos 1 de erro/borda, cobrindo as **4 camadas**:
   (1) caminho feliz; (2) negativos e bordas — falha externa, vazio, repetição/idempotência, permissão;
   (3) requisito não funcional **com número**, na linha `**Não funcional:**` (ou `não se aplica — motivo`);
   (4) fora de escopo declarado, na seção `## Fora de escopo`.
2. **Formato por comportamento:** `Dado / Quando / Então` para regra de negócio, fluxo condicional e máquina de estado;
   **checklist binário** para tela, validação, CRUD e restrição técnica. Palavra vaga (*rápido, seguro, limpo, escalável,
   intuitivo*) sem número ou referência reprova.
3. **Sem código antes do DoR:** BRIEF no alcance sem os critérios preenchidos → a sessão de implementação para e pede o DoR.
4. **Vínculo com o DoD:** cada critério aponta a camada de verificação (`unit`, `integration`, `acceptance`, `e2e`, `runbook-tela`).
5. **Verificação adversarial:** o `revisor-independente` confere o DoR **antes de abrir o diff** e reprova PR de feature nova sem DoR válido.

---

## Template copiável (incluir no BRIEF / spec da tarefa)

```markdown
## Contexto
[1–2 frases descrevendo o problema ou incremento e o link para o nó em `docs/plano/nos/<ID>.md`]

## Critérios de aceite (DoR)
1. **Dado** [estado inicial / pré-condição concreta], **quando** [ação / chamada / evento], **então** [resultado observável e mensurável] — *Verificação:* [camada de teste]
2. **Dado** [estado inicial], **quando** [ação], **então** [resultado observável] — *Verificação:* [camada de teste]
3. **Dado** [entrada inválida / condição de borda ou concorrência], **quando** [ação], **então** [erro tipado / recusa sem efeito colateral] — *Verificação:* [camada de teste]

<!-- Escolha o formato por comportamento (regra 2) e apague o que não usar. -->
- [ ] [comportamento observável que passa ou falha] — *Verificação:* [camada de teste]
- [ ] [entrada inválida ou borda: o que é recusado e o que o usuário vê] — *Verificação:* [camada de teste]

- [ ] **Não funcional:** [métrica] [≤ | ≥ | =] [número] [unidade], medido em [onde/como] — *Verificação:* [camada de teste]
<!-- Nada não funcional se aplica? Troque a linha acima por: **Não funcional:** não se aplica — [motivo] -->

## Fora de escopo
- [O que deliberadamente não será alterado nesta tarefa]

## Dependências e Write-set
- **Depende de:** [nós / PRs / ADRs ou `nenhuma`]
- **Write-set previsto:** [globs]
```
