---
name: harness-turnos
description: Instala a operação por turnos agendados (nível N3) — maestro do dia (merge do verde, fila de nós, lacunas), janelas de revisão, passagem de turno em `<git-common-dir>/turno/`, modo SÓ-DRENA e limites de custo. Use quando o dono quer que o harness trabalhe sem ele por horas, ou ao instalar N3. Triggers "turnos agendados", "maestro", "rotina diária de merge", "revisão noturna", "passagem de turno", "automatizar o dia".
---

# harness-turnos (camada L13)

Cada execução agendada **começa sem memória da anterior**: a única ponte é a **passagem de turno** em arquivo. `<H>` = pasta `_harness`. Só N3.

## Entradas do config
`fluxo.{nivel = N3, turnos.{maestro, revisor[]}, merge, revisao, branch_longa, lacunas.{teto_despachos, teto_sessoes_dia, limite_lote}}`, `capacidade.{max_sessoes_dia, max_subagentes}`, `variaveis` (HORARIO_MAESTRO, JANELAS_REVISOR, LACUNAS_CMD, LIMITE_LOTE, MAX_RODADAS, MAX_SUBAGENTES, MAX_SESSOES_DIA, TETO_DESPACHOS, OWNER).

## Pré-requisitos (se faltar, **pare** e chame a skill)
`harness-papeis-sessoes` (agentes), `harness-revisao-merge` (`classe-risco` + tabela), `harness-lacunas` (`lacunas.mjs`), `harness-execucao-isolada` (`heavy-slot`, worktree). N3 sem eles = automação sem cerca.

## Passos
1. **Prompts**: `renderizar` de `templates/prompts/maestro.md.tpl` → `.claude/prompts/maestro.md` e `templates/prompts/revisor-janela.md.tpl` → `.claude/prompts/revisor-janela.md`. A 1ª linha de cada um é a **autorização citável do dia** (o dono cola ou a agenda dispara).
2. **Passagem de turno**: pasta `T="$(git rev-parse --git-common-dir)/turno"` (compartilhada entre worktrees, **fora** do versionamento). Arquivos: `maestro-AAAA-MM-DD.md`, `revisao-AAAA-MM-DD.md` (janela seguinte do mesmo dia **acrescenta**, nunca reescreve). Template: `passagem-de-turno.md.tpl`.
3. **Ciclo do maestro** (já no prompt): estado → PRs por classe → fila de nós (≤ `max_subagentes`) → lacunas (`sincronizar`/`triar`/`list`) → resumo. **Não implementa nada.**
4. **Janela de revisão**: trava → estado → o que já foi revisado (por SHA) → ordem (rodadas 3 e 2 antes de 1) → despacho **um por vez** → bloco do PR escrito logo que o revisor volta → para às 3 h 30.
5. **Limites de custo** (aplicados pelo script/prompt, não pela boa vontade): `teto_despachos` por lacuna; `teto_sessoes_dia` por rotina; **posse de lacuna** por 12 h; **modo SÓ-DRENA** quando `pulso` o imprime (fila > `limite_lote`, ou item aberto > 2 dias): a rotina que despacha só drena.
6. **Agendamento (não executar sem "sim")**: gere, para a plataforma do dono, a definição da agenda (cron/Task Scheduler/rotina do app): `maestro` em `HORARIO_MAESTRO`, janelas de revisão em `JANELAS_REVISOR`. Deixe o dono criar ou autorizar; é configuração persistente fora do repositório.
7. **Falha segura**: ausência de passagem de turno do dia anterior ⇒ o maestro **não confia** em nenhum estado ("aguarda a próxima janela") e anota `PULADA: sem passagem`. Revisor não consegue vaga pesada ⇒ `PULADA`.
8. **Sem comentário público em PR** pelas rotinas; contexto vai no resumo. **Nenhuma rotina abre rotina.**
9. **Fila do dono**: ao fim, consolide o que depende de humano em **um arquivo do dia**, sem repetir, com **uma opção recomendada por item**.

## Saída
`.claude/prompts/{maestro,revisor-janela}.md`, definição de agenda (para o dono criar), pasta de turno documentada no `CLAUDE.md`.

## Verificação (binária)
- [ ] `grep -c '{{' .claude/prompts/*.md` → 0.
- [ ] Os prompts citam só scripts que existem: auditoria A07 → exit 0 (`classe-risco`, `lacunas`, `heavy-slot`).
- [ ] Simulação a seco: rode o maestro com **0 PRs e 0 lacunas** e confira que escreve `maestro-<data>.md` e sai sem abrir sessão `[V]`.
- [ ] `lacunas.mjs pulso` imprime `SO-DRENA` quando a fila do lote é forçada acima do limite (teste em repositório temporário).
- [ ] A agenda está **proposta**, não criada (nenhum cron/tarefa nova sem confirmação).

## Lacunas
Horário que colide com o do dono, custo diário estimado acima do orçamento, rotina sem modo de falha testado, janela que nunca termina → `classe=gate|debito`, `dominio=operacao`.
