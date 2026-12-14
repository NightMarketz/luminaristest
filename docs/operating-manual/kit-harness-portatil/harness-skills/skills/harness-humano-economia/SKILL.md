---
name: harness-humano-economia
description: Instala a camada humana e de economia do harness — gates humanos com runbook (assinatura e julgamento são do dono, sem sessão de agente), regra "fork × rotina", fila do dono com opção recomendada, modelo por papel, higiene de contexto e orçamento de tokens, memória durável. Use quando o agente decide o que é do dono, quando as sessões estouram contexto/custo, ou ao instalar o harness em N1+. Triggers "gate humano", "o dono decide", "economizar tokens", "modelo por tarefa", "runbook", "memória do projeto", "fork de produto".
---

# harness-humano-economia (camadas L14 + economia)

O harness para **onde só humano decide** e **gasta o mínimo onde o modelo basta**. `<H>` = pasta `_harness`.

## Entradas do config
`projeto.dono`, `decisoes.forks_do_dono`, `risco.{oraculo, irreversiveis}`, `capacidade.{modelos, tokens_sessao}`, `variaveis` (OWNER, LISTA_DE_PARE, ORACLE, FONTE, MODELO_*).

## Passos
1. **Fork × rotina** (regra do `CLAUDE.md`): escolha de **rotina** a sessão faz e declara no PR ("Escolhas tomadas"); pausa e pergunta **só** em fork de produto, de lei/regra crítica, de arquitetura ou irreversível. **Na dúvida entre rotina e fork, é fork.** Campo de formulário com placeholder continua parando a sessão.
2. **`LISTA_DE_PARE`** (de `decisoes.forks_do_dono`): o que o agente **nunca** decide. Vira uma linha no raiz.
3. **Gates humanos** (`risco.irreversiveis` e oráculo humano): para cada um, `renderizar` `runbook-gate-humano.md.tpl` → `docs/operating-manual/runbooks/<ID>.md`: pré-condições com evidência, passos, **assinatura do dono**, o que fazer em FALHOU. Regra: o agente **prepara e acompanha**, **não preenche evidência, não marca desfecho, não assina**.
4. **Fila do dono**: um arquivo do dia (`docs/operating-manual/fila-do-dono/AAAA-MM-DD.md` ou o que o dono preferir) com tudo que depende dele, **sem repetir item** e com **uma opção recomendada por item** (formato `Decisão · contexto · recomendada · alternativa · custo de não decidir`).
5. **Dúvida de regra de produto**: antes de pausar, consulte uma referência (outro produto/norma do domínio, definida com o dono em `decisoes`); ela diz quando responde e quando a pausa continua. Sem referência definida, pausa.
6. **Economia de tokens** (copie para o `CLAUDE.md` só as que valem; resto em `CLAUDE-RAIZ-DETALHE.md`):
   - **Modelo e esforço por tarefa**: padrão = o médio com esforço médio para codar/revisar/testar; o forte **só** para planejamento inicial ou impasse arquitetural; subagente de busca/leitura = o menor. `capacidade.modelos` é a fonte.
   - **Leitura enxuta**: nunca `cat`/`sed`/`head` em série; leia por faixa (≤ 120 linhas, ~22 KB); reduza a saída na origem; **nunca mascare exit code com `| tail`**; saída < 20 mil caracteres.
   - **UI sem imagem no contexto**: valide tela com script e asserções devolvendo JSON curto; screenshot só se o dono pedir.
   - **Higiene de sessão**: 1 conversa/worktree por tarefa; fechar etapa com handoff perto do limite (`tokens_sessao`); ao compactar, preservar **caminho + faixa de linhas dos arquivos em edição, decisões e invariantes do BRIEF**.
   - **Orçamento**: estourou teto de tokens/iterações → **pare e fatie**; o problema é contexto mal delimitado.
7. **Memória durável**: duas camadas de **mesmo peso** — (a) arquivos de memória do agente (`MEMORY.md` + um fato por arquivo) e (b) base de notas do dono (vault/wiki). Consulte as duas no pré-voo; grave **decisões, correções e armadilhas** (com *por quê* e *como aplicar*), **não** estrutura de código nem histórico git.
8. **Critérios de aceite e quando parar**: AC (comportamento, binário) × DoD (typecheck, lint, testes, CI/review) — passou nos dois, **encerra**; melhoria adicional vira item da caixa, nunca novo ciclo de polimento no mesmo PR. Limite anti-ping-pong: > 2 rodadas de comentários sem convergência → escale ao dono.

## Saída
Runbooks de gate humano, regra fork×rotina e `LISTA_DE_PARE` no `CLAUDE.md`, fila do dono (modelo), seção de economia, política de memória.

## Verificação (binária)
- [ ] Cada item de `risco.irreversiveis` tem um runbook correspondente (contagem igual).
- [ ] Nenhum runbook tem campo "assinado por" preenchido pelo agente (vazio, para o dono).
- [ ] `CLAUDE.md` contém `LISTA_DE_PARE` com ≥ 1 item **ou** `decisoes` registra "dono não definiu" e há lacuna aberta.
- [ ] A fila do dono de exemplo tem 1 recomendada por item.
- [ ] `capacidade.modelos` cobre os 4 papéis (nenhum `null`).

## Lacunas
Oráculo humano sem disponibilidade (o gate nunca fecha), runbook sem pré-condição verificável, política de memória sem dono → `classe=gate|fork`, `dominio=operacao`, `impacto=G2`.
