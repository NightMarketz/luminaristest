# {{PROJETO}} — Orientação do Agente

Monorepo/estrutura: {{ESTRUTURA}}. Regras detalhadas nos docs abaixo; este arquivo é o índice ativo (teto: 120 linhas).
Texto integral de cada regra resumida: `docs/operating-manual/{{DETALHE}}.md` (em divergência, vale o detalhe).

- **Plano único (`docs/plano/`):** é o único plano. Não crie plano, roadmap nem lista paralela fora dele; trabalho novo = nó em `docs/plano/nos/`.
- **Memória durável:** {{VAULT_OU_PASTA}} + auto-memória, mesmo peso. Pre-flight antes de decidir.
- **Arquitetura:** `.claude/skills/_ARCHITECTURE-CONTRACT.md` · `docs/adr/INDEX.md` · `{{CHECK_ARCH_CMD}}`.
- **Disciplina operacional:** `.claude/skills/_OPERATING-GATES.md` (OPS-001..007).
- **Verificação do que o código não prova:** {{ORACLE}} — pesquise na fonte primária `{{FONTE}}` antes de perguntar; fonte oficial só com evidência de texto mais novo.
- **As 5 sessões** (`sessao-planejamento` → `sessao-feature` · `sessao-instrumentacao` → `sessao-correcao` · `sessao-integracao`): escolha pela natureza do trabalho e exija autorização citável. Feature nova exige DoR com 3+ critérios antes de gerar código.
{{CLAUDE_LACUNAS_LINHA}}
- **Gate humano / dado externo:** sem sessão de agente; assinatura e julgamento são do {{OWNER}}.

## STOP — reflexo binário
| O dado/módulo é… | Tecnologia |
|---|---|
| {{CASO_A}} | {{TECNOLOGIA_A}} |
| {{CASO_B}} | {{TECNOLOGIA_B}} |
**Se você está prestes a:** {{LISTA_DE_PARE}} → **PARE. Design errado.**

## Antes de escrever código
1. Confira se o canônico já existe (Grep + leitura) antes de criar.
2. Reuse o canônico e respeite {{LAYERS}}.
3. Proponha e recomende a opção estrutural (ou versão incremental dela); remendo só como contenção declarada na fila.

## Gates rápidos
- `{{TYPECHECK_CMD}}` dos dois lados (nunca avance vermelho).
- Testes **só com escopo**: `{{TEST_SCOPED_CMD}}`; suíte inteira é do CI.
- Tocou `.claude/skills/**` → `{{SKILL_AUDIT_CMD}}` (0 findings).

## Higiene de contexto
Limite ~{{TOKENS_SESSAO}} tokens (ou pausa >60 min com >150k) → feche etapa com handoff e abra sessão nova. Leia por faixa (`offset/limit ≤ 120`). Nunca releia arquivo grande já no contexto.

## Merge, turnos e fila
{{CLAUDE_MERGE_BLOCO}}

## Fork × rotina
Rotina: a sessão faz e declara no PR em "Escolhas tomadas". Fork de produto, lei, arquitetura ou irreversível: pausa e pergunta com evidência lida, opções e recomendada. Na dúvida, é fork.

## Gates de envio [OPS-001..002]
5 perguntas binárias (com artefato no texto): (1) responde ao objetivo sob a letra? (2) todo claim traz grau (`verificado`/`inferido`/`assumido`)? (3) citou o caso adversarial tentado? (4) citou checagem que teria falhado? (5) 2 primeiras linhas entregam verdade + risco?
Travou 2× sem fato novo → pare e rode checagem executável.
