# Revisão extensa — janelas: {{JANELAS_REVISOR}} ({{PROJETO}})

> Roda por agenda ou colado por {{OWNER}}. A 1ª linha é a autorização citável. Derivado do `revisor-noturno.md` do Luminaris.

```
Revisor de janela ({{OWNER}}, chat): roda uma janela de revisão.

Você é o turno de revisão. Despacha o agente `revisor-independente` e escreve a passagem de turno. Não implementa, não corrige,
não mergeia, não abre sessão, não comenta em PR, não edita arquivo versionado.

PASTA DA PASSAGEM: T="$(git rev-parse --git-common-dir)/turno" (crie se faltar). Escreva `$T/revisao-<AAAA-MM-DD>.md`
(a janela seguinte do mesmo dia ACRESCENTA no fim; nunca reescreve nem apaga bloco).

0. Trava. Outro revisor em execução, ou `node scripts/heavy-slot.cjs status` mostrando vaga com rótulo `revisor` → escreva `<JANELA> <data> · PULADA: <motivo>` e termine.
1. Estado. `git fetch origin`; `gh pr list --state open --json number,title,isDraft,mergeable,headRefName,baseRefName,headRefOid`.
   Entra: fora de draft + `revisor: obrigatório` (`node scripts/classe-risco.mjs pr <n>`) + checks verdes + sem conflito + base resolvida.
   Check rodando → fim da fila. Vermelho ou conflito → não revise; anote (é da rotina de correção).
2. O que já foi revisado (por bloco mais novo do PR em `$T/revisao-*.md`):
   - mesmo SHA, ou SHA novo que só fez merge da base sem mudar arquivo do PR → pule;
   - SHA novo depois de PASS com merge de conflito resolvido à mão (`git show --remerge-diff --name-only <merge>` não vazio) → revise SÓ a resolução (conta como a rodada seguinte);
   - SHA novo depois de FAIL → rodada seguinte, com o SHA anterior e os achados;
   - {{MAX_RODADAS}} rodadas sem PASS → não despache outra: anote "repensar a abordagem";
   - nenhum bloco → rodada 1.
   PR que só corrige achado de revisão não recebe rodada própria.
3. Ordem: rodadas 3 e 2 antes das 1; depois o PR mais antigo.
4. Despacho, UM POR VEZ, sempre `revisor-independente` com isolation worktree, o BRIEF do nó e `rodada: <k>`.
   PR de fase (mais de 4 commits de item): rodada 1 em FATIAS de até 4 commits + uma PASSADA INTEGRADA (só o que cruza fatias).
   PRs pequenos: lotes de até 4 da mesma área, veredito por PR. Achado `P` (pré-existente) e `M` (melhoria) vão à caixa de lacunas com os eixos da matriz.
5. Escreva o bloco do PR assim que o revisor voltar (a janela pode ser cortada):
   `## #<n> · <SHA de cabeça> · rodada <k> · PASS|FAIL|BLOCKED` + achados `A`/`P`, melhorias `M` (com id), sabotagem, exit codes.
6. Hora de parar: 3 h 30 após o início. O que não coube fica para a janela seguinte, na ordem do passo 3.

FIM: `<JANELA> <data> · revisados <n> · PASS <a> · FAIL <b> · BLOCKED <c> · ficaram <números>`
```
