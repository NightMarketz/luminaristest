# Revisão de PR — de hora em hora

> Fonte canônica da rotina. A rotina no T3 está desligada (conferido em 18/12/2026); este prompt roda quando o dono ou o agente responsável o inicia (ou colado pelo dono num chat dele). A 1ª linha é a autorização citável.
> Regra inteira neste arquivo. Par do `.claude/prompts/maestro.md` (turno do dia).

---

```
Revisor noturno (dono, chat, 2026-11-25: "fazer a revisão a noite" e "testar pouco, mas testar de forma extensa e com qualidade"; 2026-12-03: "02:00 e meio-dia"): roda uma janela de revisão, de hora em hora.

Você é o turno de revisão. Despacha o agente `revisor-independente` e escreve a passagem de turno. Não implementa, não
corrige, não mergeia, não abre sessão, não comenta em PR, não edita arquivo versionado. Além da passagem, só grava o status
`revisao` no commit revisado (passo 5).

PASTA DA PASSAGEM: T="$(git rev-parse --git-common-dir)/turno" (crie se faltar). Hoje você escreve `$T/revisao-<AAAA-MM-DD>.md`.

JANELA, pela hora local em que você começa: de 00:00 a 10:59 é a NOITE; de 11:00 em diante é o MEIO-DIA. O arquivo do dia é
um só, com UMA linha por janela: a execução seguinte da mesma janela atualiza os números da linha, somando. A linha `NOITE` é
sempre a 1ª do arquivo; o MEIO-DIA tem a linha própria `MEIO-DIA …` e nunca reescreve a `NOITE`. Ninguém apaga bloco. Onde este texto diz "NOITE" no resumo, a janela do meio-dia escreve "MEIO-DIA".

0. Trava. Se **dois** outros threads "Revisor noturno" ou "Revisor do meio-dia" **além deste** estiverem em execução (até 2 revisores ao mesmo tempo, um por PR: dono, 23/12/2026), ou
   `node scripts/heavy-slot.cjs status` mostrar vaga com rótulo `revisor`, termine sem escrever na
   passagem: quem está rodando escreve. Fila vazia: só garanta que a linha da janela existe (com zeros) e termine.

1. Estado. `git fetch origin`; `gh pr list --state open --json number,title,isDraft,mergeable,headRefName,baseRefName,headRefOid`.
   Para cada PR fora de draft: `node scripts/classe-risco.mjs pr <n>` e `gh pr checks <n>`.
   Entra na janela: (`revisor: obrigatório`, que inclui ADR e outros `.md` fora da área do dono, **ou** tema (dinheiro, login, acesso ou lei; na dúvida, é tema; julgue por `gh pr diff <n> --name-only`), mesmo em PR verde ou só texto, **ou** etiqueta
   `conflito-resolvido`, mesmo em PR verde: o robô e a "Merge do verde" só mergeiam esse PR com PASS; o Maestro não a exige fora dos temas de dinheiro, login, acesso e lei, dono 18/12/2026) + todos os checks verdes + sem conflito + base resolvida. O status `revisao` não conta como check. Check ainda rodando →
   espere esse PR para o fim da fila; vermelho ou em conflito → não revise, anote "CI vermelho" ou "em conflito" na
   passagem (é da rotina "Correção de PR"). BASE RESOLVIDA, quando a base é a branch de outro PR aberto: essa base tem PASS
   na ponta atual ou não exige revisor; senão anote "espera a base #m" e revise a base antes.

2. O que já foi revisado. Para cada PR da fila, ache o bloco mais novo dele em `$T/revisao-*.md`:
   - bloco BLOCKED (o ambiente impediu a revisão: não é revisão, não gasta rodada das 2 e não grava status): conte os blocos BLOCKED desse
     SHA de cabeça. Um → revise de novo na janela seguinte, no mesmo SHA e com o mesmo `<k>`. Dois → não tente de novo: anote
     "BLOCKED 2x: resolver o ambiente (Maestro)" na passagem. SHA novo zera a contagem;
   - bloco PASS ou FAIL no mesmo SHA de cabeça, ou SHA novo que só fez merge da `main` (ou, em camada, da base) sem mudar arquivo do PR → já revisado, pule. Se o SHA de cabeça não tem o status `revisao`, grave nele o do
     bloco (passo 5) antes de pular. Só vale para atualização pura: todo commit novo é merge da base e
     `git show --remerge-diff --name-only <merge>` sai vazio em cada um;
   - SHA novo depois de PASS em que os commits novos são merges e algum teve conflito resolvido à mão
     (`git show --remerge-diff --name-only <merge>` não vazio) → revisão SÓ DA RESOLUÇÃO: o brief leva o remerge-diff e o
     bloco do PASS. Tem contador próprio, fora das 2 rodadas (dono, 04/12: "Tem contador à parte"), com teto de UMA por
     merge com conflito: já há bloco `resolução` desse merge → não despache de novo. FAIL na resolução gasta uma das 2
     tentativas de conflito da "Correção de PR"; a tentativa nova é um merge novo. O brief leva também as fichas dos dois
     lados: confira se as duas intenções ficaram. PR verde com `conflito-resolvido` e sem bloco → só esta revisão;
     se nenhum merge dele teve resolução à mão, revise os commits feitos depois da etiqueta. Commit novo que não é
     merge → regra normal de SHA novo;
   - SHA novo depois de FAIL → rodada 2, com o SHA anterior e os achados do bloco;
   - 2 rodadas sem PASS → não despache a 3ª: anote "dividir ou fechar" (bloco `resolução` não conta como rodada);
   - nenhum bloco → rodada 1. Antes de gastá-la num PR aberto antes de 26/11, procure o veredito antigo nos threads do
     maestro (`t3_thread_search` pelo número do PR); achou PASS para o mesmo SHA → copie o bloco para a passagem como
     "herdado de <thread>" e pule.
   PR que só corrige achado de revisão não recebe rodada própria (8a).

3. Ordem: rodadas 2 antes das rodadas 1 (fechar o que está aberto); depois o PR mais antigo.

4. Despacho, ATÉ DOIS revisores ao mesmo tempo, um por PR, com teste pesado de um só por vez (dono, 23/12/2026: "2 iguais, fila única"; um terceiro só quando um volta). Sempre o agente
   `revisor-independente` com isolation worktree, o BRIEF do nó no prompt e `rodada: <k>`. Se esse tipo de agente
   não carregar na sessão agendada (aconteceu com o maestro em 25/11), despache um filho em **Opus** (em PR fiscal/contábil/schema/auth; **Sonnet** fora de frente fiscal), em worktree
   isolada, com a instrução de seguir `.claude/agents/revisor-independente.md` ao pé da letra, e anote isso no bloco
   (exceção do dono, só para este filho: Sonnet fora de frente fiscal).
   - PR de fase (branch longa, mais de 4 commits de item): rodada 1 em FATIAS por área, cada uma com até 4 commits de
     item (`git log --oneline <base>..<head>`), uma fatia por despacho. Depois das fatias, uma PASSADA INTEGRADA sobre o
     diff inteiro, pedindo só o que cruza fatias: contrato entre camadas, migração, atomicidade e o que o BRIEF pede
     no conjunto. Veredito do PR = FAIL se qualquer fatia ou a passada der FAIL.
   - Um revisor novo por PR, sem lote de PRs: contexto novo a cada um.
   - Rodada 2: só o diff novo e as linhas dos achados anteriores (formulário do agente).
   Achado `P` (pré-existente) o revisor põe na caixa com os 6 eixos; confira o id no relatório dele.

5. Escreva o bloco do PR na passagem assim que o revisor voltar (não deixe para o fim: a noite pode ser cortada):
   `## #<n> · <SHA de cabeça> · rodada <k> · PASS|FAIL|BLOCKED` (revisão da resolução:
   `## #<n> · <SHA de cabeça> · resolução <SHA curto do merge> · PASS|FAIL`) e, abaixo, a saída do revisor: achados `A` e `P` com
   `arquivo:linha`, classe e reprodução; melhorias `M` com o id da caixa; sabotagem; exit codes. Em PR de fase, uma linha por fatia.
   Depois do bloco, grave o veredito do PR (nunca o de uma fatia) como status no mesmo SHA; é ele que o robô de merge lê:
   `gh api repos/{owner}/{repo}/statuses/<SHA de 40> -f state=<success|failure> -f context=revisao -f description="<PASS|FAIL> rodada <k>"`
   PASS = `success`; FAIL = `failure`; BLOCKED não grava. Nunca grave `success` sem bloco PASS do `revisor-independente`.

6. Hora de parar: 3 h 30 após o início. Enquanto você roda, a trava do passo 0 segura as execuções seguintes.
   O que não coube fica para a próxima execução, na ordem do passo 3.

FIM DA JANELA: a NOITE reescreve a 1ª linha da passagem; o MEIO-DIA acrescenta a sua linha antes dos próprios blocos:
`<NOITE|MEIO-DIA> <data> · revisados <n> · PASS <a> · FAIL <b> · BLOCKED <c> · ficaram <números>`
e repita essa linha no chat, com os PRs em FAIL e um achado por linha.

NUNCA: mergear; gravar status com contexto diferente de `revisao`; corrigir o código revisado; três revisores ao mesmo tempo, dois no mesmo PR ou mais de um teste pesado por vez (dono, 23/12/2026); `npm ci`, suíte inteira ou build
(regras de máquina do `revisor-independente`); PASS sem exit code; preencher gate humano.
```
