# NOTA-METODO: rerun W7 (passos 1 e 5, sem modelo) em c9153d205

- **Commit testado:** `c9153d205` (origin/main, após #1633). Confirmado pelo dono no chat.
- **Ressalva:** o worktree `Luminaris-w7-pr1603` não tem mais `docs/` nem as pastas de evidência anteriores. Em origin/main, `4964557f1` (#1603) é outro PR (`max_completion_tokens`), não o W7 #1603.
- **Código:** exportado com `git archive c9153d205 | tar -x` para uma árvore sem `.git`. Dependências via `scripts/worktree-deps.mjs`. Server e front em build de produção.
- **Servidor de teste:** back na porta 4160, front na 3160 (`next start`). CORS: `ALLOWED_ORIGIN=http://localhost:3160`.
- **Banco:** cópia descartável `%TEMP%\luminaris-rb-w7-c9153d205.db`, com `prisma migrate deploy` aplicado. O `dev.db` real não foi tocado (MD5 `C94DAC69E6379716F93C859D631C0712` antes e depois).
- **Chave OpenAI:** usada somente nos passos 2–4, com autorização do dono no chat ("Pode usar a chave real"). A chave foi lida do cofre do OpenBot pelo driver, em memória, e passada ao back como variável de ambiente. Não foi impressa nem gravada em arquivo. `server/.env` da árvore de teste continua com apenas as três linhas `SEED_*`. Nos passos 1, 5 e 6 o back usou `sk-rehearsal-dummy-nao-real`.
- **Decisão do dono sobre a chave:** além do cofre, a chave também deve estar em `server/.env` do repo principal. Nesta rodada o arquivo do repo principal não foi alterado nem reverificado; a presença deve ser conferida só por contagem, sem imprimir o valor.
- **Runner:** `scripts/runbook-tela.mjs` executado a partir da árvore extraída. O runner não é DevTools; os prints e o log de rede são o artefato.
- **Efeito colateral:** a troca de idioma pela UI alterou o `locale` da conta `w7rr-u1` para `en` na cópia de teste (não no dev.db real). Depois do passo 6 o idioma foi trocado de volta para `pt` pela própria UI, na mesma cópia.
- **Passo 6 (modo escuro, PT, sem modelo):** modo escuro já estava ativo ao entrar (`dark antes=true`). Rodado com a mesma sequência do passo 5 em português. Pasta: `W7-2026-12-16-rerun-c9153d205-passo6-sem-modelo`. Conferido por print e texto; o tom neutro dos fundos foi avaliado a olho, sem medição de cor nem de raio dos cantos.

## Status dos passos do runbook W7 neste commit

| Passo | Estado | Motivo |
|---|---|---|
| 1 | PASSOU | Entrevista com IA, uma saudação, sem Debug |
| 2 | PASSOU | Entrevista com chave real até a pergunta fiscal (turno 4). Backend parado. Regime Simples Nacional, porte Não, "Criar sistema" → modal "Erro ao criar projeto" com "Tentar novamente" |
| 3 | PASSOU, com ressalva | "Tentar novamente" com backend no ar: 1 POST `/api/dashboard/create` (201) com o mesmo corpo do passo 2 (o driver também registra o OPTIONS de preflight). Tela foi para `/pt/dashboard`. Ressalva: o driver não registra o tipo de recurso (documento x navegação interna), então "a página não recarrega" não foi verificado pelo tipo de navegação |
| 4 | PASSOU | Duas abas do mesmo contexto (U2), ambas até a pergunta fiscal. Aba A criou (201). Aba B recebeu 403 "Setup já foi concluído" e mostrou "Seu sistema já foi criado.", "Ir para o painel", sem "Tentar novamente" |
| 5 | PARCIAL | Abas EN, Controle Total com modelo, "Select the tables" EN. Painel esquerdo da entrevista não conferido (exige entrevista) |
| 6 | EXECUTADO, SEM MODELO | PT com modo escuro: abas, Select the tables e entrevista (saudação). Achado: rótulos de categoria "SERVICES" e "SALES" ficaram em inglês na tela PT |
| 7 | FALHOU | Dono confirmou no chat: "Deveriam ter 8 tipos". O seletor tem 7 (Text, Number, Yes/No, Date, Date and time, Email, Phone). Nenhum 8º tipo existe no código, no contrato nem nos locales; o dono ainda não disse qual é. Demais verificações do passo 7 OK |
| 8 | FALHOU (divergência de produto/roteiro, a decidir) | Rodado após o dono mandar "segue os passos 8 e 9". Rota `CustomizeFields` respondeu **200** (roteiro pede 404); sem bolha de erro em inglês; "Finish conversation" não aparece. Ver seção abaixo |
| 9 | EXECUTADO; divergência registrada pelo driver, a confirmar | Mesmos passos em PT: 7 tipos, mensagem de sucesso, IA com 200 (mesma rota do passo 8). O driver registrou fundos azulados no modo escuro (ver seção abaixo); se o roteiro não pede essa checagem, a divergência cai |

## Passos 7–9 (usuário limpo w7rr-u3, cópia de teste)

- **Usuário:** `w7rr-u3` criado só na cópia de teste (0 tabelas, idioma pt). Motivo: a tela Entrevista com IA redireciona usuário que já tem tabelas (`setup.tsx`), e U1/U2 têm tabelas.
- **Escolha:** "Customizar" (nunca "Criar o sistema agora"). Nenhum sistema foi criado por U3.
- **Driver:** `w7-step7-driver.mjs` em %TEMP%, não o runner. Rótulos lidos dos arquivos de locale em tempo de execução. Método declarado: o runner não é DevTools; print e rede são o artefato.

| Tentativa | Pasta | Resultado |
|---|---|---|
| 1 | `...passo7-8-en-tentativa1-invalidada-driver-regex` | Driver parou por erro de regex (erro meu). Entrevista chegou ao painel |
| 2 | `...passo7-8-en-tentativa2` | Passo 7 incompleto: o checkbox Visible e o botão Salvar não foram achados pelo driver. Passo 8 rodou fora de ordem (ver abaixo) |
| 3 | `...passo7-8-en-tentativa3` | **Passo 7 executado por completo.** Parou após a divergência de contagem, conforme o roteiro |
| 4 | `...passo7-8-en-tentativa4-invalidada-front-fora` e `passo9-pt-escuro-tentativa4-invalidada-front-fora` | Falha de ambiente: front na 3160 tinha caído; driver não conectou (ERR_CONNECTION_REFUSED). Front reiniciado com `next start` na mesma árvore |
| 5 | `...passo7-8-en-tentativa4-invalidada-chave-expirada` e `passo9-pt-escuro-tentativa4-invalidada-chave-expirada` | Falha de ambiente, externa: OpenAI respondeu **401 "Your API key has expired"** em todas as chamadas do chat (112 linhas no log do back). Interromper; dono enviou nova chave pelo campo seguro do OpenBot (salva no mesmo caminho do cofre) |
| 6 | `...passo7-8-en-tentativa4` e `...passo9-pt-escuro-tentativa4` | **Válida.** Passos 7, 8 (EN) e 9 (PT) executados com a chave nova. Ver resultados abaixo |

**Passo 7 (EN), tentativa 3:**
- Painel direito abriu com a tabela LeadPipelines selecionada.
- "New field" abriu o formulário (print `s7-formulario-novo-campo-en.png`). O seletor de tipo tem 7 opções (`s7-seletor-tipo-en.txt`).
- "Visible" do campo Default: marcado → desmarcado.
- "Save changes" clicado; mensagem "Changes saved successfully!" presente (`s7-apos-salvar-texto-en.txt`).
- Nenhum texto em português detectado pelo driver no painel.
- **Divergência:** 7 opções de tipo contra 8 pedidas pelo roteiro. A tradução EN tem 7 chaves `onboardingFieldsType_*`, então a conta não bate com o produto deste commit. Pode ser erro do roteiro ou tipo faltando no produto; decisão do dono.

**Passo 8 (EN), tentativa 2, observação fora de ordem (não vale como resultado do passo):**
- Modo IA abriu com boas-vindas em inglês e o nome `LeadPipelines` em negrito. Placeholder em inglês, OK.
- O texto literal "Finish conversation" não aparece. A saudação usa "Finish the customization and create the system" (negrito em "Finish").
- Frase enviada: "I want to record the date of birth too." → `POST /api/dashboard/ai/CustomizeFields` respondeu **200**, com proposta da IA ("Add Date of Birth", botões Apply/Discard). Não houve bolha de erro em inglês nem 404.
- O roteiro espera 404 "enquanto o FE do W6 não sair" (ADR-W6 D1). Neste commit o FE já chama a rota e ela responde. Divergência a decidir: roteiro desatualizado ou rota que deveria estar desligada.

**Passo 8 (EN), tentativa 4 (ordem correta, depois da divergência do passo 7 e com ordem do dono para seguir):**
- Boas-vindas em inglês com `LeadPipelines` em negrito: OK. Placeholder em inglês: OK. Botão "Back to manual mode" presente.
- Negrito encontrado: `LeadPipelines`, "create the system now", "customize", "Add", "Remove", "Finish".
- "Finish conversation": **ausente** no texto da tela.
- Frase enviada: "I want to record the date of birth too." → `POST /api/dashboard/ai/CustomizeFields` **200** (`rede.txt`). Sem bolha de erro em inglês e sem 404.
- **Divergência a decidir.** O roteiro espera 404 "enquanto o FE do W6 não sair" (ADR-W6 D1, status Accepted). Neste commit o FE chama a rota e ela responde 200. A nota de H2 diz que o FE do W6 está no commit `3077cda9`, mas esse hash é um commit de docs (`docs(h2): desfecho geral...`) e **não é ancestral de `c9153d205`**. Ou seja, a premissa do 404 no roteiro W7 não bate com a história do repo. Causa provável: roteiro desatualizado; a confirmar pelo dono.

**Passo 9 (PT, modo escuro), tentativa 4:**
- Modo escuro ligado antes e depois (`modoEscuroAntes: true`).
- Mesmos passos em PT: tipos `Texto, Número, Sim/Não, Data, Data e Hora, E-mail, Telefone` (7). "Salvar Alterações" → mensagem de sucesso presente.
- IA: boas-vindas OK; negrito `LeadPipelines`, "criar o sistema agora", "customizar", "Adicionar", "Remover", "Finalizar"; `CustomizeFields` **200**; sem bolha de erro em português.
- **Medição de cores (driver):** fundos mais frequentes `rgb(59,130,246)` (18 elementos), `rgb(37,99,235)` (5), `rgb(30,58,138)` (2), mais outros; o driver marcou tom azulado. Não há no roteiro lido uma regra de cor com esse limite; confirmar se a checagem vale antes de tratar como defeito.

**Servidores:** back 4160 foi encerrado pelo driver ao fim de cada rodada. Front 3160 segue no ar (reiniciado após a tentativa 4 de ambiente). Limpeza de temporários não foi feita, por ordem do dono (só depois de todos os passos construídos e com o sinal do dono).

**Achados de hoje, fora dos passos:**
- Chave OpenAI do cofre expirou entre a tentativa 3 e a 4. Chave nova salva pelo campo seguro do OpenBot, mesmo caminho do cofre. Nenhum valor foi impresso.
- Pasta do repo principal `Luminaris` tem `tmp_ci_err.txt` não rastreado, que não foi criado nesta rodada. Não foi tocado.

## Tentativas dos passos 2–4 (chave real)

Cada tentativa tem pasta própria; nenhuma foi sobrescrita. Falha do driver não é resultado de produto.

| Tentativa | Pasta | Motivo da invalidação |
|---|---|---|
| 1 | `...passo2-3-4-tentativa1-invalidada-sem-confirmacao` | Driver respondeu "Isso está correto?" com outro texto; a IA ficou repetindo por 12 turnos |
| 2 | `...passo2-3-4-tentativa2-invalidada-driver-sem-botao-criar` | A escolha "criar × customizar" são botões (`CreationChoice`), não texto. Driver digitou respostas; a IA respondeu "Não entendi" |
| 3 | `...passo2-3-4-tentativa3-invalidada-seletor-fiscal` | Escolha por botão ok; as opções fiscais são rótulos, não botões, e o driver não as selecionou. Passo 4 não logou (sessão de U1 ainda ativa) |
| 4 | `...passo2-3-4-chave-real` | **Válida.** Resultado dos passos 2–4 acima |

Efeitos colaterais observados no backend (tentativa 4): o job de NFS-e logou entradas como `error` ("NFS-e do vencimento ... pendente: perfil fiscal da unidade: falta 'pTotTribEstCent'"). Não classificado; registrado para análise.

- **Senha:** grep na pasta de evidências por ocorrência do valor de `SEED_ACCOUNTING_PASSWORD`: 0 ocorrências.
- **Chave OpenAI:** grep nas pastas de evidência e logs por ocorrência do valor da chave: 0 ocorrências.
- **Passos 7–9 (tentativa 4), higiene:** `sk-` 0 ocorrências e senha de `SEED_ACCOUNTING_PASSWORD` 0 ocorrências nas duas pastas.

## Decisões do dono nesta rodada (chat)

1. Passo 7: "Deveriam ter 8 tipos" → passo 7 FALHOU. Qual é o 8º tipo: pendente (o dono respondeu "Não sei, procure"; a busca no repo não achou 8º tipo; o H2 diz que "Senha" não deve aparecer).
2. Passo 8 404: pesquisa feita (ADR-W6 D1 e nota H2 acima). Atualizar o roteiro W7 ou abrir defeito de produto: pendente.
3. "Segue os passos 8 e 9": executado.

- **Assinatura e desfecho:** em branco (sem ordem explícita do dono para assinar).
