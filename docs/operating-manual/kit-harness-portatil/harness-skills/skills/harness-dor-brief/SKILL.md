---
name: harness-dor-brief
description: Instala o Definition of Ready e o BRIEF — `dor-gate` mecânico (feature nova exige ≥ N critérios binários em 4 camadas antes de gerar código), `DOR-TEMPLATE.md`, nó do plano e formato do BRIEF com write-set e fora de escopo. Use quando o agente começa a codar sem critério de aceite, quando "pronto" é vago, ou ao instalar o harness em N1+. Triggers "critério de aceite", "definition of ready", "DoR", "brief da feature", "o agente codou sem spec", "gate de pronto para começar".
---

# harness-dor-brief (camada L8)

**AC define o quê; DoD define quando parar.** Sem DoR válido, a feature não começa (o gate falha, não o humano lembra). `<H>` = pasta `_harness`.

## Entradas do config
`qualidade.{dor_min_criterios (padrão 3), dor_corte}`, `fluxo.nivel`, `arquitetura.tenancy` (vira item de DoR), `variaveis` (PROJETO, DOR_MIN).

## Passos
1. **Gate** (copiado pelo passo 0 da orquestradora, `instalar-gates`): `scripts/dor-gate.mjs` e `scripts/dor-gate.test.mjs`. Ausentes? `node <H>/bin/instalar-gates.mjs --alvo . --aplicar`. Confirme: `node scripts/dor-gate.test.mjs` ou `node --test scripts/dor-gate.test.mjs` → exit 0.
2. **Template**: `renderizar` de `templates/DOR-TEMPLATE.md.tpl` → `docs/operating-manual/DOR-TEMPLATE.md`. **O caminho é fixo** no gate; não mude. Os placeholders do template usam `[...]` (colchetes), nunca `<…>` — o gate os usa para reconhecer "ainda não preenchido".
3. **Corte (`dor_corte`)**: o gate só cobra BRIEFs **novos**, criados depois do commit de corte. Grave `git rev-parse HEAD` atual; `HARNESS_DOR_CORTE` sobrepõe em CI. Só o dono muda depois, só para frente. BRIEFs anteriores ficam isentos (não retroativo).
4. **Formato do BRIEF** — **alvo do gate** (`ehAlvo`): arquivo `.md` sob `docs/` cujo nome tem `brief` ou `spec` como palavra (ex.: `docs/plano/BRIEF-pagamentos.md`, `docs/specs/spec-exportacao.md`), fora de `docs/plano/decisoes/`. Nome fora dessa regra **não é cobrado**: documente a convenção no `CLAUDE.md`. Conteúdo: 4 camadas obrigatórias —
   1) caminho feliz · 2) negativos e bordas (falha externa, vazio, repetição/idempotência, permissão) · 3) requisito não funcional **com número** · 4) **fora de escopo declarado**.
   Formato do critério: `Dado / Quando / Então` (regra de negócio, fluxo condicional, máquina de estados) **ou** checklist binário (tela, validação, CRUD, restrição técnica).
5. **Teste rápido do AC** (cada critério): é binário (Passa/Falha inequívoco)? Livre de *rápido, seguro, limpo, escalável, intuitivo* sem métrica? Fala de comportamento, não de classe? Se falhar uma → reescreva.
6. **Write-set e dependências**: o BRIEF lista os arquivos que a sessão pode tocar. `sessao-feature` não sai dali (a `harness-papeis-sessoes` aplica).
7. **Nó do plano**: `renderizar` `no-do-plano.md.tpl` → `docs/plano/nos/<ID>.md` quando houver plano; **um único plano** por projeto (sem roadmaps paralelos).
8. **Orçamento (DoR de custo)**: se a tarefa estourar teto de tokens/iterações, **pare** e fatie — quase sempre é contexto mal delimitado, não falta de tentativa.
9. **No CI**: job Governance roda `node scripts/dor-gate.mjs --base origin/<base>` (só em PR). Exit: 0 ok · 1 BRIEF novo sem DoR válido · 2 uso/corte inválido.

## Saída
`scripts/dor-gate.mjs` (+ teste), `docs/operating-manual/DOR-TEMPLATE.md`, template de nó, regra no `CLAUDE.md` ("feature nova exige DoR com ≥ N critérios").

## Verificação (binária)
- [ ] `node --test scripts/dor-gate.test.mjs` → exit 0.
- [ ] Um BRIEF de teste **sem** critérios (criado depois do corte) faz `dor-gate --arquivo <brief>` sair **1**.
- [ ] O mesmo BRIEF com `DOR_MIN` critérios válidos nas 4 camadas sai **0**.
- [ ] `dor_corte` é um commit existente (`git cat-file -e <sha>^{commit}`) — auditoria A06.
- [ ] Nenhum `{{` ou `<…>` residual em `DOR-TEMPLATE.md`.

## Lacunas
Features em andamento sem BRIEF (isentas pelo corte) que merecem DoR retroativo; critério que depende de oráculo externo ainda indisponível (`certeza=assumido`); NFR sem medição possível → `lacunas.mjs add` `classe=spec`, `dominio=produto`.
