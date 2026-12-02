---
id: "D-2026-11-27-MATRIZ-DE-ACHADOS"
tipo: "decisao"
dominio: "processo"
titulo: "Todo achado da caixa recebe um tipo contra uma referência escrita (defeito, ausência, sem prova, referência aberta, proposta), com dono derivado; soma-se à matriz de 25/11"
estado: "decided"
autorizacao: "dono, chat, 2026-11-27: colou a 'MATRIZ DE CLASSIFICAÇÃO DE ACHADOS' (§1 abaixo) e pediu 'Atualiza todos da caixa de lacunas com essa nova classificação'. A forma de integração (§3) é escolha do agente, reversível, e vai ao dono como pergunta (§4). §1b e §1c: dono, chat, 2026-11-28 (texto colado na conversa, com o bloco 'Resposta para colar no agente'), aceitou o estudo caso a caso e mandou a onda 1 (RF-01, 02, 03, 04 ajustado, 05, 08, 13, 21; RF-15 pelo RF-01), a medição e as ondas 2 e 3. Onda 2 (§1b, fim): dono, chat, 2026-11-28, questionário sobre os quatro grupos de divergência da medição 2, respostas 'Onda 2 + busca', 'Main + RF-10 parcial', 'Quem usa o produto' e 'Confirma o BRIEF inteiro'. Onda 2b (§1b, fim): dono, chat, 2026-11-28, dois questionários sobre as 16 células da medição 3, respostas 'Script, pela fonte', 'Toda suspeita', 'Tipo pelo código do PR', 'Pelo dado ou obrigação', 'Fork pendente ou nó dono', 'Cédula vira trecho, segue a árvore', 'Adiantar: PROPOSTA contra o trecho' e 'Pelo efeito no produto'. Onda 2c (§1b, fim): dono, chat, 2026-11-28, dois questionários sobre as 12 células da medição 4, respostas 'Trecho que não decide é P1 não', 'Cédula conta, achado não', 'Código errado hoje é DEFEITO', 'Pela letra: escolha', 'PROPOSTA ao PO', 'Verificado + entrega:<PR>' e 'Ajusta os três'. Onda 2d (§1b, fim): dono, chat, 2026-11-28, dois questionários sobre as 16 células da medição 5, respostas 'Lei, e salvar', 'Só onde há código', 'Falha e sucesso no mesmo commit', 'A peça que o trecho nomeia', 'Nível maior alcança', 'Artefato mandado é código', 'Divide pela regra 0' e 'Escolha vira cédula'. v14, congelamento e desenho da medição 6 (§1d): dono, chat, 2026-11-28, 'v14 agora, com a onda 2d. Depois dela a matriz fica congelada: nenhuma regra nova até a medição 6 terminar', 'e0a7: a sua leitura está confirmada. Cédula minha tem nível de ADR, e a exclusão de escopo do BRIEF não a afasta. Sai de PROPOSTA' e a 'MUDANÇA DE DESENHO (vale para a medição 6)' (leitura obrigatória, roteamento por dupla, gate por custo do erro). Lados do gate (§1d): dono, chat, 2026-11-28, questionário, respostas 'Runbook vai ser um bot com vps e revisão vai ser agente', 'Só o terceiro é seu', 'Erro caro se o caso é de agente' e 'Os 60, antes das leituras'. Onda 2e (§1b, fim): dono, chat, 2026-12-02, dois questionários sobre os 14 erros caros da medição 6, respostas 'Lado da maioria', 'Bug visível é DEFEITO', 'Implementador entrega', 'Planejador do nó', 'Veículo técnico é do agente' e 'Rotulei errado: é agente'. v15 (§2): dono, chat, 2026-12-02, 'Sim, faz a v15'; planejador do nó também na referência aberta (§2, §4): dono, chat, 2026-12-02, 'Também na aberta'."
atualizado: "2026-11-28"
---
# D-2026-11-27-MATRIZ-DE-ACHADOS

**Estado:** `decided` quanto à matriz (texto do dono, §1). A integração com a
[D-2026-11-25-MATRIZ-DE-LACUNAS](D-2026-11-25-MATRIZ-DE-LACUNAS.md) é aditiva (§3) e o que fica para o dono está em §4.
Implementação: `scripts/lacunas.mjs` v15 (`tipar`, `reescrever`, `list --tipo`, contagem `sem tipo` e `R1 ✗` no `pulso`), testes em
`scripts/lacunas-achado.test.mjs`.

**Por quê:** a matriz de 25/11 mede o tamanho do dano (gravidade, exposição, detecção) e deriva a prioridade, mas a
`classe` (defeito · débito · spec · feature · fork · gate) não diz **contra o quê** o achado é um achado, nem quem o
resolve. A matriz nova ancora cada achado num trecho escrito e conferível, e o dono sai do tipo, não da escolha.

## 1. A matriz (texto do dono, 27/11; o nome próprio foi trocado por "dono")

REFERÊNCIA = qualquer fonte escrita e citável: spec, ADR, regra do repo, baseline de segurança, norma legal.

**0. Atomicidade.** Um achado = uma alegação contra uma referência. Se a descrição precisa de "e" ou "porque falta"
ligando duas alegações, divida em dois achados e ligue com DEPENDE_DE.

**1. Tipo** (responda em ordem; a primeira que fechar decide)
- P1. Consigo colar o trecho da referência que cobre este comportamento? Não, ou dois trechos se contradizem → P1b. Sim → P2.
- P1b. O incremento pode ser fechado sem responder isto? Não → REFERÊNCIA ABERTA. Sim, e alguém fora do código notaria a
  mudança → PROPOSTA. Sim, e ninguém notaria → não é achado: escolha de implementação, decide e anota (C4 com negativa nomeada).
- P2. Existe código que implementa o trecho? Não → AUSÊNCIA. Sim → P3.
- P3. O código faz o que o trecho diz? Não (teste falha) → DEFEITO. Não sei → PROVA = suspeita, vai para investigação. Sim → P4.
- P4. Existe teste que falharia se o código parasse de fazer isso? Não → SEM PROVA. Sim → não é achado; registra como verificado.

**2. Tipo × ação**

| Tipo | Prova obrigatória | Dono | Agente sozinho (D1–D2) |
|---|---|---|---|
| DEFEITO | trecho + arquivo:linha + teste que falha | implementador | corrige; o teste fica como regressão |
| AUSÊNCIA | trecho + busca mostrando que não há código | implementador | implementa se está no incremento ativo; senão, fila |
| SEM PROVA | trecho + código + teste inexistente ou mutante vivo | agente de teste | escreve o teste; se falhar, abre DEFEITO novo |
| REFERÊNCIA ABERTA | a pergunta sem resposta (ou os dois trechos em conflito) + o que o código faz hoje | dono da referência (tabela 3) | nunca decide; pergunta fechada A/B com recomendação e default declarado; segue no que não depende |
| PROPOSTA | declaração de que nada é violado + ganho + custo | PO | não implementa; vai para lote de revisão |

D3 = uma pergunta com recomendação. D4–D5 = para até confirmação nomeada.

**3. Dono da referência** (derivado do assunto, nunca escolhido)

| Assunto | Dono | Como chega |
|---|---|---|
| Negócio e operação (C1, C2) | dono | pergunta fechada |
| UI e UX (C5) | dono | pergunta com a tela |
| Técnica reversível (C4, D1–D2) | agente | decide e anota |
| Técnica irreversível (C4, D4–D5: modelo de dados, auth, migração, concorrência) | revisão adversária + revisor técnico humano | o dono recebe só a consequência em linguagem de negócio |
| Regulado (C3) | parecer do agente com o trecho da norma | duas leituras razoáveis → handoff ao profissional |

**4. Campos que não são categoria:** BLOQUEIO (nenhum · decisão:<dono> · insumo:<credencial, API de terceiro, dado real,
ambiente> · achado:<id>) · DEPENDE_DE (ids) · RISCO (nenhum · segurança · dado · regulado) · PROVA (reproduzido · apontado · suspeita).

**5. Regras**
- R1. Toda citação é conferida por busca literal no arquivo. Trecho não encontrado = achado reprovado.
- R2. Suspeita vai para investigação (modelo barato, uma rodada): promove ou descarta. Nunca vai para humano.
- R3. RISCO = segurança fura a fila, bloqueia merge e não pode ser PROPOSTA. Só um segundo modelo pode reclassificar.
- R4. Na dúvida entre tipos, vence o mais restritivo: REFERÊNCIA ABERTA > DEFEITO > AUSÊNCIA > SEM PROVA > PROPOSTA.
- R5. Achado malformado volta uma vez ao autor. Na segunda falha vai para TRIAGEM com pergunta fechada ao dono. Não existe achado sem dono.
- R6. "Lacuna" passa a significar apenas REFERÊNCIA ABERTA.

C1–C5 e D1–D5: a matriz não os define. A leitura usada aqui é **inferida** da tabela 3 e da régua C×D citada no repo
(`CEDULA-DECISAO-2026-09-03-modulos.md` §209, memória do `checkpoint-handler`): C = assunto (C1 negócio · C2 operação ·
C3 regulado · C4 técnica · C5 UI/UX), D = reversibilidade (D1–D2 o agente decide · D3 uma pergunta com recomendação ·
D4–D5 para até confirmação nomeada). A definição original não foi achada no repo.

## 1b. Onda 1 dos refinamentos (dono, chat, 2026-11-28)

Vêm do estudo caso a caso de 28/11: os 333 não finais relidos às cegas com o texto do §1 deram o mesmo tipo em 164
(49%) e o mesmo dono derivado em 64%. O dono aceitou o estudo, mandou aplicar os refinamentos **em ondas** e medir
antes da onda 2 (§1c). **Nenhuma das duas leituras entra na caixa ainda.** Onde a letra do §1 e esta seção divergem,
vale esta seção.

- **RF-01, comportamento quebrado sem trecho (P1 e P1b).** A
  [BASE-DE-COMPORTAMENTO](../../operating-manual/BASE-DE-COMPORTAMENTO.md) (BC-1..BC-8, mais o baseline de segurança
  BS-1..BS-8, mais BC-9..BC-12 vindas da medição) foi **ratificada linha a linha pelo dono em 28/11**. Linha
  ratificada vale como referência onde não há spec:
  comportamento que a viola responde **sim** na P1 e segue a árvore, com a linha como trecho.
- **RF-15 (coberto pelo RF-01).** Segurança sem outro trecho é DEFEITO contra a linha BS que ela viola.
- **RF-02, prova do DEFEITO (P3 e tabela 2).** DEFEITO entra com prova `apontado` (arquivo:linha lido). Na P3, "não"
  vale para o teste que falha e para o código lido que contradiz o trecho. O teste que falha é critério de **saída**
  (quem corrige o escreve antes, como a `sessao-instrumentacao` antes da `sessao-correcao`). `suspeita` (R2) fica para
  quando nem a leitura fecha.
- **RF-03, versão da referência (P1).** O achado se tipa contra a referência **vigente hoje**. **Ratificado = mergeado
  na `main` ou confirmado pelo dono.** BRIEF de branch não mergeada só conta se o dono o confirmou. O agente não
  ratifica trecho nascido do próprio achado. Quando a referência ratificada nova já responde o achado, ele é retipado;
  se nada mais falta, fecha.
- **RF-04, referência defasada ou em conflito (P1), redação do dono (28/11).** Níveis: **norma legal > ADR > BRIEF
  ratificado > dossiê, nota, comentário.** **Nível maior vence nível menor, em qualquer data.** Dentro do mesmo nível, o
  trecho mais novo vence. O trecho vencido é **DEFEITO de documentação**, com a medida (git, gh, o próprio código) como
  prova. REFERÊNCIA ABERTA só quando dois trechos do mesmo nível têm a mesma data de ratificação, ou nenhum dos dois foi
  ratificado. **Nível de ADR** (dono, chat, 2026-11-28, questionário): as cédulas do dono (`docs/plano/decisoes/`), as linhas
  ratificadas da base e as regras do repo (`CLAUDE.md`, `server/CLAUDE.md`, `my-app/CLAUDE.md`, contrato de
  arquitetura). Entre elas e um ADR, vence a mais nova; um BRIEF que as contradiga perde.
- **RF-05, o quê escrito, o conserto não (R4 e regra 0).** A R4 só desempata tipos **da mesma alegação**. "O código viola
  o trecho" e "como corrigir" são duas: DEFEITO (ou AUSÊNCIA) com `--depende-de` a REFERÊNCIA ABERTA sobre o conserto,
  ou com `--bloqueio decisao:<dono>`. O defeito segue visível na fila do implementador, bloqueado.
- **RF-08, tabela 2 × tabela 3.** C4 com D1–D2 não é REFERÊNCIA ABERTA: é `escolha` (o agente decide e anota); o script
  recusa a combinação. REFERÊNCIA ABERTA técnica começa no D3. PROPOSTA com D4–D5 passa pela revisão adversária antes
  do lote do PO. Decisor nomeado na própria referência vence a tabela 3, **só com trecho citado que o nomeia**, conferido pela
  R1 (`--decisor <quem> --decisor-trecho "<trecho>"`, dono 28/11); sem trecho, o dono sai da tabela 3.
- **RF-13, C e D por escrito.** C = assunto: C1 negócio · C2 operação · C3 regulado · C4 técnica · C5 UI e UX. Quando
  o assunto muda um valor fiscal ou contábil legal, **C3 vence C4 e C5**. D = **custo de desfazer o conserto**, não o
  tamanho do dano. **Três faixas** (dono, chat, 2026-11-28, questionário), as que roteiam: **D-baixo** (grava `D2`;
  `D1` segue aceito como sinônimo) = um revert desfaz, no máximo com ajuste local de configuração ou de dado de
  desenvolvimento; o agente decide · **D3** = desfazer muda contrato que outro módulo ou tela consome, ou exige
  migração reversível; uma pergunta com recomendação · **D-alto** (grava `D4`; `D5` segue aceito como sinônimo) =
  desfazer exige migrar dado do usuário, o conserto toca modelo de dados, auth ou concorrência, ou não se desfaz
  (documento fiscal emitido, mensagem enviada, dado exposto); revisão adversária ou parada.
- **RF-21, código que faz só parte (P2 e P3).** Existe código no caminho e ele não cumpre o trecho, inteiro ou em
  parte → DEFEITO. AUSÊNCIA só quando não há código nenhum para o trecho. O contrário feito de propósito, com o conserto
  já planejado, é DEFEITO com BLOQUEIO `entrega:<nó|PR>` (RF-09, onda 2).

### Onda 2 (dono, chat, 2026-11-28, questionário)

Vem dos quatro grupos em que as leituras da medição 2 divergiram (§1c). O dono viu cada grupo com o que a onda 2 faria
nele e escolheu, nas quatro perguntas, a opção estrutural. Onde a onda 1 e esta parte divergem, vale esta parte.

- **RF-07, o que conta como código (P2 e P3).** "Código" é todo artefato que a referência manda produzir: código,
  teste exigido, dossiê, nota, runbook, BRIEF. Teste que o BRIEF pede e não existe é AUSÊNCIA, não SEM PROVA. Dossiê
  não relido é AUSÊNCIA contra o método que manda reler.
- **RF-09, bloqueio por entrega e por insumo.** Novo valor do BLOQUEIO: `entrega:<nó|PR>`, a espera de uma entrega
  planejada (a fatia de um ADR, o PR-n de um BRIEF, o merge de um PR aberto). O BLOQUEIO não muda o tipo nem o dono.
  Gate humano e dado externo são `insumo:<PVA|contador|NF-e real|…>` e também não mudam o tipo; SEM PROVA com
  `insumo:` vai ao runbook (gate humano), não ao agente de teste.
- **RF-19, até onde um trecho alcança (P1).** O trecho vale para a mesma classe de comportamento nos caminhos irmãos do
  mesmo módulo ou BRIEF: o invariante exigido na criação de um registro vale para toda escrita posterior dele, salvo
  exceção escrita. Fora disso a P1 responde não. Norma que cobre o fato sem dizer o modelo é C3 para o fato e C4 para o
  modelo: dois achados (regra 0).
- **RF-11, pela alternativa do dono (R1).** Norma legal vale como referência só com o texto oficial salvo em
  `docs/accounting/fontes-oficiais/`, com fonte e data. Antes disso a prova é `suspeita`, e a investigação (R2) salva o
  texto ou descarta. O script recusa prova lida (`apontado`, `reproduzido`) quando a fonte está fora do repositório
  (R1 `externo`). Limite: o script só pega URL. Norma citada por dossiê ou BRIEF do repositório passa como `apontado`, e o
  `MANIFEST.md` não lista todos os arquivos da pasta, então "com fonte e data" ainda não se confere por script.
- **Busca antes do "não" na P1.** A P1 só responde não depois da busca: o id do achado e os termos dele em
  `docs/plano/decisoes/`, `docs/adr/`, nos BRIEFs e na base de comportamento. Tipar só pelo registro volta ao autor (R5).
  O script exige `--busca "<termos e pastas>"` em escolha, proposta e referência aberta sem trecho.
- **Código lido = `main` (P2 a P4), com o RF-10 parcial adiantado da onda 3.** Conserto que só existe num PR aberto →
  DEFEITO (ou AUSÊNCIA) com `entrega:<PR>`. Corrigido em parte na `main` → o achado é reescrito para o que sobra (novo
  `oQue`, mesmo id: `lacunas.mjs reescrever --o-que … --resolvido …`), com o texto antigo, a parte que saiu e a medida no
  histórico, sem reiniciar o relógio. Corrigido inteiro, ou coberto por exceção ratificada de nível ADR (RF-04) → `verificado`, e
  fecha.
- **Quem é "alguém fora do código" (P1b).** Quem usa o produto pela tela, pela API pública, ou pelo documento ou alerta
  que ele entrega: usuário, contador, fisco, o dono como usuário. Não contam o desenvolvedor, o operador de runbook de
  desenvolvimento, quem lê log, nem o campo de API que a tela esconde: nesses casos, **escolha**. Vêm junto, adiantados da
  onda 3: a suspeita sem trecho vai à investigação antes da P1b (RF-12 em parte); e a violação que só nasce com uma
  entrega planejada é SEM PROVA que depende da entrega (RF-06 em parte). Duas leituras do agente: (a) ratificada na onda 2b; (b) coberta pela opção escolhida na pergunta do PR da onda 2b, sem pergunta própria:
  (a) **toda** suspeita, com ou sem trecho, vai à investigação (R2 do §1); (b) "depende da entrega" se grava como
  `--bloqueio entrega:<fatia>`, porque o `--depende-de` só aceita ids de achado.
- **BRIEF de branch confirmado (RF-03).** Cédula do dono que ratifica os forks de um BRIEF confirma o BRIEF inteiro, na
  versão que ela cita, do mesmo modo que o `executa` vale para o BRIEF inteiro desde 28/10
  ([D-2026-10-28-FLUXO-AUTONOMO](D-2026-10-28-FLUXO-AUTONOMO.md)). A R1 lê o trecho com `ref` da branch.

### Onda 2b (dono, chat, 2026-11-28, dois questionários sobre as 16 células da medição 3)

O dono viu cada grupo de células da medição 3 (§1c) com a hesitação escrita dos leitores e escolheu, nas oito perguntas,
a opção estrutural. Onde a onda 2 e esta parte divergem, vale esta parte.

- **Prova de norma, pelo script (RF-11 estendido; 670d, ac3b, bca8).** Norma citada sem o arquivo dela em
  `docs/accounting/fontes-oficiais/`, listado no `MANIFEST.md`, é prova `suspeita`, venha a citação de URL, dossiê ou
  BRIEF; o script confere, não o leitor. O `MANIFEST` ganhou a tabela "Texto versionado nesta pasta", com os 18 arquivos,
  a fonte e a data de cada um (lacuna L-20261128-172639-1620). Implementado na v12 (§2): o leitor declara `--nivel`
  (RF-04) e o script decide a prova. 8085 e 101c seguem com o leitor. **Desenho do agente, pendente do dono:** o nível
  declarado pelo leitor (`--nivel`), `pesquisas-legais/` como norma por construção, `verificado` recusado contra norma
  não salva e C3 com trecho obrigado a declarar o nível. O dono escolheu "o script confere"; o como é leitura do agente.
- **Toda suspeita vai à investigação (R2).** Com ou sem trecho. Ratifica a leitura (a) acima, que o v11 já aplica.
- **Código que só existe num PR ou numa `integration/<slug>` (P2 a P4).** A `main` segue como padrão. Quando o achado é
  sobre código que só existe num PR aberto ou numa integração, a árvore lê esse ref (com `ref`, como o BRIEF de branch na
  R1) e o achado leva `entrega:<PR>`; o dono é quem implementa o PR. SEM PROVA com `entrega:` fica para a fatia que ainda
  não tem código em ref nenhum; o texto da opção escolhida cobre a leitura (b) acima.
- **RF-19, alcance pelo dado ou pela obrigação (e0a7, 437a).** O trecho alcança o mesmo dado ou a mesma obrigação em
  qualquer módulo, salvo exceção escrita (um BRIEF ou decisão que tira o caso do escopo). Substitui "caminhos irmãos do
  mesmo módulo ou BRIEF". Pela regra: e0a7 → PROPOSTA (o §9 do BRIEF da NFS-e Paulistana a deixa fora; **corrigido na onda 2d**: sai de PROPOSTA); 437a → DEFEITO
  (o CNPJ alfanumérico alcança o pagador do Mercado Pago).
- **Que incremento a P1b pergunta (ea64, cc8d).** Fork pendente escrito que cobre o caso → REFERÊNCIA ABERTA, em qualquer
  incremento (o fork e a recomendação dele vão ao dono). Sem fork, a P1b lê o nó do plano a que o comportamento pertence,
  ativo ou não. Sem nó → PROPOSTA.
- **Decisão de nível ADR que já decide o caso (527f).** A cédula é o trecho (P1 sim), e P2 a P4 seguem: código que cumpre,
  com teste → `verificado`; sem teste → SEM PROVA. O trecho de nível menor que ela contradiz é DEFEITO de documentação
  (RF-04). Não fecha sem o teste da P4.
- **Pedido de mudar um trecho ratificado (RF-06 adiantado da onda 3; 9f36).** Quando a P1 responde sim e o achado pede
  outro comportamento, ele é PROPOSTA contra o trecho, ao dono do trecho (REFERÊNCIA ABERTA se for C3). O código segue
  tipado contra o trecho vigente.
- **Ferramenta de processo e espera por dado de produção (eb4f, 59df).** Ferramenta (`legal.py`, acervo, constante
  provisória) conta pelo que chega ao usuário: se o erro dela pode mudar um valor fiscal ou o que o usuário vê, segue a
  árvore (59df → SEM PROVA C3); se não chega, é escolha. Espera por medida de produção é `insumo:produção` e vai ao
  runbook (eb4f). Emenda, só para esse caso, a definição de "alguém fora do código" da onda 2.
- **Sem regra nova (leitura do agente):** 8ec2 e e18c já se resolvem pelo RF-04. Em 8ec2, dois BRIEFs ratificados se
  contradizem e vence o mais novo. Em e18c, os dois trechos são do mesmo BRIEF e da mesma data, então o achado é
  REFERÊNCIA ABERTA. A divergência veio de um leitor que não viu o conflito. b4d4 não tem hesitação escrita.

### Onda 2c (dono, chat, 2026-11-28, dois questionários sobre as 12 células da medição 4)

O dono viu cada grupo de células da medição 4 (§1c) com a hesitação escrita dos leitores e escolheu, nas sete perguntas,
a opção estrutural. Onde a onda 2b e esta parte divergem, vale esta parte.

- **Trecho que não decide o caso é P1 não (f9f4, ffb2, 3d67, f44f, db57).** Quando o texto cobre a regra mas não responde
  o caso de borda do achado, a P1 responde não e a P1b decide: o incremento não fecha sem a resposta → REFERÊNCIA ABERTA;
  fecha → PROPOSTA ou escolha. A definição dada noutro item do mesmo documento conta como parte do trecho. Quem completa a
  referência é o dono dela, não quem implementa.
- **"O que fica aberto" é fork pendente; o próprio achado não (3d67, 5a73, 0d42).** O bloco "O que fica aberto" de uma
  cédula ou ADR é fork pendente escrito: REFERÊNCIA ABERTA ao dono, e o DEFEITO que dependa dele leva `decisao:dono`
  (RF-05). Fork escrito só no próprio achado não é referência (RF-03): a árvore segue sem ele.
- **Violação latente é DEFEITO (1150, f73e, 0d42).** Se o código lido (a `main`, ou o ref do PR ou da integração) já
  contém a regra errada, é DEFEITO mesmo sem dado que exponha o erro hoje; o `entrega:<fatia>` diz quando passa a expor.
  SEM PROVA com `entrega:` fica para a fatia sem código nenhum (onda 2b).
- **Técnica que o ADR não nomeia é escolha (07f5).** C4 reversível que a regra de arquitetura não descreve é escolha: o
  agente decide e anota. O RF-19 não estende regra de arquitetura a caso que ela não descreve (a M2 é por aresta).
- **Valor de política escolhido pelo agente é PROPOSTA (0c16).** Valor que o usuário sente, sem trecho que o fixe, escrito
  pelo agente no código é resposta provisória: o incremento fechou, então é PROPOSTA ao PO, em lote. Vira REFERÊNCIA
  ABERTA só se o incremento não pode fechar sem o valor, ou se for C3.
- **Conserto só na ponta de um PR é verificado com `entrega:<PR>` (7fe2).** Lido no ref do PR (onda 2b), o achado é
  `verificado` com `entrega:<PR>`: fica aberto sem trabalho de ninguém e fecha quando o PR entra na `main`. PR fechado sem
  merge → volta a DEFEITO.
- **Campos (transversal).** `--ref` é o ref do trecho e `--ref-codigo` o do código lido; o BLOQUEIO aceita até dois
  valores de tipos diferentes, separados por vírgula (`entrega:#1443,decisao:dono`); o `fechouEm` das medições ganha
  `P1` (RF-06: pedido de mudar trecho ratificado). Implementado na v13 (§2).

### Onda 2d (dono, chat, 2026-11-28, dois questionários sobre as 16 células da medição 5)

O dono viu cada grupo de células da medição 5 (§1c) com a hesitação escrita dos leitores e escolheu, nas oito perguntas,
a opção estrutural. Onde as ondas anteriores e esta parte divergem, vale esta parte (as emendas vão nomeadas em cada
item). O que é do script entrou na v14 (§2): a prova só nos tipos que leem código. O resto é regra de leitura.

- **Lei que cobre o caso vence o BRIEF que o decide (6052, 8536).** O nível maior vence (RF-04): o trecho é a lei. Até o
  texto dela entrar em `docs/accounting/fontes-oficiais/`, a prova é `suspeita`, e a investigação salva o texto. O BRIEF só
  é o trecho quando nenhuma norma cobre o caso.
- **Prova só onde há código lido (3f5b, 1ccb).** A prova (`reproduzido · apontado · suspeita`) existe só nos tipos que
  leem código (P2 a P4: defeito, ausência, sem prova, verificado). Referência aberta, proposta e escolha não levam prova:
  o dono sai da tabela 3 ou do PO, e o script não aceita prova nesses tipos. Emenda o "toda suspeita vai à investigação"
  da onda 2b e a leitura (a) da onda 2: nesses três tipos não há suspeita a investigar.
- **BC-7: falha e sucesso no mesmo commit (5fe6).** Falha e sucesso no mesmo commit, lidos no log, são DEFEITO
  `apontado`. Uma falha sem a execução que passou é `suspeita`, e a investigação roda de novo.
- **A P2 lê a peça que o trecho nomeia (15b2, de40, 8502).** A P2 lê a peça que o trecho manda fazer (o assinador do
  AL-PR-5, o motor do SIMULACAO-CENARIO). Código parecido noutro lugar (página congelada, outro caminho) não conta. A peça
  tem código com a regra errada → DEFEITO com `entrega:`; não tem código em ref nenhum → SEM PROVA com `entrega:` (onda 2b).
  Refina a "violação latente é DEFEITO" da onda 2c: o código lido é o da peça nomeada.
- **Exclusão de escopo de BRIEF não afasta trecho de nível maior (e397, 6ef4, f153).** A exclusão só diz quando o BRIEF
  entrega (RF-04). O achado é DEFEITO ou AUSÊNCIA contra a linha da base ou a lei, com `entrega:<incremento>` quando o
  BRIEF já o planeja para outro incremento. **Confirmado pelo dono (chat, 28/11):** emenda o RF-19 da onda 2b ("salvo
  exceção escrita, um BRIEF ou decisão que tira o caso do escopo"): a exceção escrita só afasta trecho de nível igual ou
  menor. Efeito no exemplo da onda 2b: o e0a7 deu PROPOSTA porque o §9 do BRIEF da NFS-e Paulistana deixa o caso fora,
  mas o F-MCE-2 está numa cédula do dono (`D-2026-10-02-MAPA-COBERTURA-FORKS`, nível ADR); o e0a7 sai de PROPOSTA
  (DEFEITO ou AUSÊNCIA com `entrega:`). "Cédula minha tem nível de ADR, e a exclusão de escopo do BRIEF não a afasta."
- **Artefato que uma referência manda produzir é código (8c22, 9f8e).** Quando uma referência manda produzir o artefato
  (o VERIFICACAO-LEGAL manda o dossiê, o BRIEF manda a reaplicação), erro ou falta nele é DEFEITO ou AUSÊNCIA de
  documentação, mesmo sem chegar ao usuário. A regra da ferramenta de processo (onda 2b) fica para o que nenhuma
  referência manda produzir (`legal.py`, acervo, constante provisória).
- **Parte que não depende do fork se divide pela regra 0 (5f5d, 7726).** A parte que não depende do fork é DEFEITO ou
  AUSÊNCIA (P1 sim). A decisão do dono é REFERÊNCIA ABERTA à parte. A primeira leva `--depende-de` ou `decisao:dono`
  (RF-05) e segue visível na fila do implementador, bloqueada.
- **Escolha do dono escrita só no achado vira cédula (16b3).** Ela não é referência (RF-03, onda 2c). O agente a leva para
  uma cédula em `decisoes/` (nível ADR), com a autorização citada. Aí o achado é `verificado` com `entrega:<PR>` e
  DEPENDE_DE o id do resto; até lá, é DEFEITO contra o trecho que a escolha contraria.

### Onda 2e (dono, chat, 2026-12-02, dois questionários sobre os 14 erros caros da medição 6)

Feita depois da medição 6 (§1d), que encerrou o congelamento. O dono viu cada grupo de erros caros com o que os leitores
leram e escolheu, nas seis perguntas, a opção estrutural. O que é do script entrou na v15 (§2): o roteamento pelo lado
da maioria, o defeito visível sem trecho e o planejador do nó. O resto é regra de leitura.

- **Três discordando: decide o lado da maioria (72d3, 990d, 28b7, e917, 6bcd, c057, a62d).** Emenda o desenho da
  medição 6 (§1d, item 2). Com dois ou três leitores no lado agente, o achado vai a um agente de investigação, que escolhe
  o dono e anota. Sobe ao dono só com dois ou três leitores no lado dele.
- **Bug visível é DEFEITO (0ba1, c5a6).** Erro que o usuário vê na tela (ação que termina em erro, campo que se apaga
  sozinho) é DEFEITO e vai ao implementador, mesmo sem linha da base que o cubra. PROPOSTA fica para comportamento novo.
  Emenda a tabela 2 ("defeito exige trecho") só para o bug visível: no lugar do trecho, o que o usuário vê e a busca.
- **Peça que um BRIEF ratificado nomeia vai ao implementador (24af, 0e31).** É AUSÊNCIA ou SEM PROVA com `entrega:`,
  mesmo sem BRIEF próprio da tela. PROPOSTA só quando nenhum BRIEF a nomeia. Estende a "A P2 lê a peça que o trecho nomeia"
  da onda 2d às peças que o BRIEF deixa como lacuna para outro incremento.
- **Decisão que o achado manda ao nó vai ao planejador do nó (4633).** Com a decisão de base escrita (aqui, a guarda do
  A1 da D-2026-11-22) e o nó nomeado no achado, o planejador decide e anota no BRIEF; só fork novo sobe ao dono. Não vai
  ao PO nem à revisão depois dele. Emenda o RF-08 da proposta D4–D5 e a tabela 3 da referência aberta, quando a
  decisão-base está escrita e o nó está nomeado.
- **Veículo técnico é ESCOLHA do agente (36c5).** Quando o BRIEF fixa a regra (o quê) e falta só como ela chega à
  instância (sync, migração, rollout), o agente decide e anota. REFERÊNCIA ABERTA fica para a regra de negócio que falta.
  Emenda o RF-08 da referência aberta técnica (C4 a partir do D3) para o veículo: ele é ESCOLHA em qualquer
  reversibilidade.
- **Rotulagem corrigida (e378).** O dono confirmou que rotulou errado: o nó NFSE-PAULISTANA tem EXECUTA de 24/11 e o
  adaptador é peça nomeada no BRIEF, lado agente. A correção vem depois das leituras e não muda o resultado registrado da
  medição 6 (§1d), que segue contra a rotulagem dada antes delas.

## 1c. Medição antes da onda 2 (dono, chat, 2026-11-28)

60 não finais sorteados; mesmo modelo e mesmas instruções; duas leituras cegas com a matriz antiga (§1) e duas com a
nova (§1 + §1b). Reporta a concordância de tipo e de **dono derivado**, por tipo. **Gate do roteamento: 90% de
concordância no dono.** Abaixo disso, as células que divergem vão ao dono antes de qualquer regra nova. Onda 2: RF-07,
RF-09, RF-19 e RF-11 pela alternativa (norma só vale como referência com o texto oficial salvo em `fontes-oficiais/`,
com fonte e data; antes disso a prova é `suspeita`). Onda 3: RF-06, RF-10, RF-12, RF-14, RF-18, RF-20, RF-16 com trava
(fechamento que cita PR ou correção não pode ter tipo `escolha`; retipa no fechamento) e RF-17 com ajuste (dividir só é
obrigatório quando as alegações têm tipo ou dono diferentes).

**Resultado (28/11): gate vermelho.** 60 não finais sorteados (semente 20261128), 8 leituras de 30 com o mesmo modelo
(Opus), instruções idênticas dentro de cada braço. Antiga × antiga: tipo 73% (kappa 0,65), dono derivado 77% (kappa
0,69). Nova × nova: tipo 83% (kappa 0,75), dono derivado 82% (kappa 0,72): no roteamento a diferença é de 3 casos em
60, dentro do ruído. O braço novo leu as linhas da base **como se ratificadas** (15 leituras a usam como fonte); hoje,
pelo RF-03, nenhuma vale, e os números dele dependem de ratificá-las como estão. 11 pares com dono diferente na matriz
nova, por célula, no relatório da sessão; nenhuma regra nova até o dono vê-los. O `decisor` foi preenchido com "dono" em
13 das 26 leituras de referência aberta, e só numa das duas leituras de 473a, b9e7, 0523 e dff4: o RF-08 virou escolha
livre de dono. A fila do dono não encolheu na amostra (12–13 de 60 na antiga; 14–16 na nova, 14 sem o `decisor`). R1:
218 de 221 trechos conferidos; os 3 que falharam citam decisão que só existe noutra branch, sem `ref`.

**Medição 2 (28/11): gate vermelho.** Outros 60 não finais (semente 20261129, nenhum da medição 1), duas leituras
cegas com a matriz da §1b depois das correções do dono (base ratificada com 20 linhas, `--decisor` só com trecho, RF-04
com níveis, D em três faixas). Script de comparação escrito e com hash antes das saídas. Tipo 78% (kappa 0,68), dono
derivado 80% (kappa 0,66): 12 pares divergem, 6 a mais que o gate permite. O `decisor` quase sumiu (1 de 120 leituras,
válido) e a referência aberta também (5 de 120). As divergências se juntam em quatro grupos: achado já corrigido na
`main` ou na branch (verificado × defeito: de67, 0260, 6ea9); "alguém fora do código notaria" na P1b (escolha × proposta
ou × defeito: 4521, 153d, 20f4, 61dc); violação planejada numa entrega ratificada, sem o valor `entrega:` (defeito ×
proposta: b25f, 7928, 682c, ea2b); BRIEF só em branch e a confirmação do RF-03 (c539). R1: 86 de 89 trechos; os 3 que
falharam citam o BRIEF da ESCALA-BASE, que só existe noutra branch, sem `ref`.

**Medição 3 (28/11): gate vermelho.** Outros 60 não finais (semente 20261130, nenhum dos 120 das medições 1 e 2), duas
leituras cegas Opus com a §1b inteira (ondas 1 e 2) e instruções idênticas; script de comparação com hash gravado antes
das saídas (`a75f4998…`, 16:47 UTC), dono pelo próprio `donoDoAchado` v11. Tipo 78% (kappa 0,73), dono derivado 73%
(kappa 0,65): 16 pares divergem, 10 a mais que o gate permite. **Post hoc**, fora do script com hash: a regra de dono da
medição 2 (sem suspeita → investigação nem insumo → runbook) sobre as mesmas saídas dá 80% (kappa 0,72); a diferença
vem da leitura do agente que manda toda suspeita à investigação (§1b, onda 2, marcada como pendente). As amostras das
medições 2 e 3 são diferentes, e os números não se comparam caso a caso. O que mudou na leitura: pares com um leitor só
pelo registro caíram de 9 para 4 (1 diverge), nenhuma tipagem sem `busca`, `entrega:` usado 31 vezes, fila do dono 7–8
de 60 (9–14 na medição 2), decisor 4 de 120, todos válidos, R1 100 de 100. As 16 células, agrupadas pela hesitação
escrita de cada leitor:
- **A prova cai para suspeita numa leitura e não na outra** (investigação × outro dono; 5): 670d, ac3b, bca8 (norma
  fora de `fontes-oficiais/`, RF-11, ou lida pelo dossiê; em 670d e bca8 a suspeita vale para uma das duas alegações), 8085
  (`legal.py` fora do repositório, R1 externo), 101c (sem hesitação na leitura que deu suspeita).
- **Alcance do trecho, RF-19** (2): e0a7 (o F-MCE-2 alcança a NFS-e Paulistana, outro sistema emissor?), 437a (o CNPJ
  alfanumérico do ADR do MIT alcança o pagador do Mercado Pago? contrato de terceiro sem dono na tabela 3).
- **Que "incremento" a P1b pergunta** (2): ea64 (PRE-ADR mergeado mas Proposed, fork pendente, fora do BRIEF da ponte),
  cc8d (achado sem nó; o DRE-MAPEAMENTO fecha sem ele).
- **Dois trechos ratificados, ou decisão de nível ADR que já cobre** (3): 8ec2 (F-RD-3 b × BRIEF CICLO-FISCAL), e18c
  (item 21 × frase de risco do mesmo BRIEF e data: RF-04 dá referência aberta), 527f (cédula F-ESC-15/19/21 cobre o caso →
  verificado sem o teste da P4?).
- **Pedido de mudar um trecho ratificado, com o código só no PR-4** (1): 9f36 (verificado pela branch × ausência com
  `entrega:`; a saída "PROPOSTA contra a própria referência" é o RF-06, onda 3).
- **Ferramenta de processo e dado de produção na P1b** (2): eb4f (prazos provisórios só em comentário, à espera de medida
  de produção: escolha × proposta), 59df (acervo e `legal.py`: sem prova C3 × escolha C4).
- **Sem hesitação escrita** (1): b4d4 (sem prova com `entrega:#1443` × referência aberta).
- **Transversal, nas quatro leituras:** código que só vive num PR aberto ou numa `integration/<slug>`. A onda 2 dá
  DEFEITO com `entrega:<PR>` ao conserto que só está no PR e SEM PROVA com `entrega:` à violação que só nasce com a
  entrega, e não diz qual vale quando a violação está no código do PR. Uma leitura tipou 6 achados como SEM PROVA.

O dono viu as células em 28/11 e decidiu a onda 2b (§1b, fim). Um leitor rodou `git fetch` (fora da instrução de só leitura) e criou e
apagou a ref `origin/pr1354`; nenhum arquivo nem branch local mudou.

**Medição 4 (28/11): gate vermelho.** Outros 60 não finais (semente 20261201, nenhum dos 180 das medições 1 a 3; fora as
lacunas 1620 e e24b, desta sessão). Duas leituras cegas Opus com a §1b inteira (ondas 1, 2 e 2b), a lista dos 18 textos
de norma salvos e o acesso de leitura a PR (`gh pr view/diff`) igual para os dois; refs `origin/*` atualizadas antes,
`origin/main` em `cdf5d36ec` do começo ao fim. Script de comparação com hash gravado antes das saídas (`4a81af5d…`, 18:55
UTC), junto do commit e do hash do `lacunas.mjs` v12 (`71b0d6588`) e do `MANIFEST`; o dono sai do `donoDoAchado` e a
regra de norma da `recusaDeNorma`, as mesmas do `tipar`. Tipo 80% (kappa 0,73), dono derivado 80% (kappa 0,72): 12 pares
divergem, 6 a mais que o gate permite. Pré-registrado: nenhuma saída seria recusada pelo `tipar` (0 de 120), o dono "na
volta" também dá 80%, o nível concorda em 76% dos 46 pares com trecho (10 das 11 células são `adr × brief`). Norma citada
6 vezes, todas aceitas; a divergência de prova de norma, 5 células na medição 3, ficou em 1 (f73e). Fila do dono 9–10 de
60; decisor 3, 2 válidos; nenhuma tipagem sem busca; `entrega:` 45 vezes; R1 97 de 99, e os 2 que falham (79ee, 0c16)
citam trecho da `main` com o `ref` do PR onde está o código (um só campo `ref` para os dois). As 12 células, pela
hesitação escrita:
- **O trecho cobre a regra, não o caso de borda** (5): f9f4 (um item do BRIEF se lê com a definição de outro?), ffb2 (o
  padrão apagado volta na rodada seguinte?), 3d67 (dado gravado antes do invariante é alcançado pelo RF-19?), f44f (a
  paridade do F-ESC-20/21 alcança as regras de relógio?), db57 (o AL-15 define o gatilho, não o número do alerta). As
  leituras dividem entre DEFEITO, PROPOSTA e REFERÊNCIA ABERTA: a matriz não diz se trecho que não decide o caso é P1
  não, trecho ambíguo ou trecho que alcança.
- **Violação latente** (3): 1150 (hoje nenhuma segunda folha do mês tem INSS; certa só na F3), f73e (as duas datas
  coincidem hoje; erro só se a linha da LC 214 mudar), 0d42 (arquivos já na integração, regra ainda não ligada). DEFEITO
  com `entrega:` × SEM PROVA com `entrega:`.
- **C4 que o ADR não nomeia** (1): 07f5 (código morto fora de camada viola a M2, que é por aresta? escolha × defeito).
- **Fork que só está no próprio achado ou cédula com "O que fica aberto"** (1): 5a73 (defeito bloqueado × proposta;
  o ADR fala do mecanismo, não da validação).
- **Valor de política escolhido pelo agente** (1): 0c16 (teto de 3 retomadas: proposta × referência aberta C5).
- **Conserto só na ponta de um PR** (1): 7fe2 (verificado no PR × suspeita; os leitores leram o texto do head de forma
  diferente).
- **Campos que não cabem** (transversal, não roteia): um só `ref` para o trecho e para o código; BLOQUEIO com um valor só
  quando há entrega e decisão; `fechouEm` sem P1 para o RF-06.

As amostras das medições 3 e 4 são diferentes; os números não se comparam caso a caso. O dono viu as
células em 28/11 e decidiu a onda 2c (§1b, fim).

**Medição 5 (28/11): gate vermelho.** Outros 60 não finais (semente 20261202, nenhum dos 240 das medições 1 a 4; fora as
lacunas 1620 e e24b). Quatro leituras cegas Opus (A e B × dois lotes de 30), agentes novos, com a §1b inteira (ondas 1, 2,
2b e 2c) e as instruções da medição 4 mais a onda 2c: `refCodigo` separado do `ref`, BLOQUEIO com até dois valores e
`fechouEm` P1. O prompt foi o mesmo nos quatro, com hash. A `origin/main` ficou em `cdf5d36ec` do começo ao fim e a checkout
em `b55ccde31`. O script de comparação teve o hash gravado antes das saídas (`b543fc31…`, 21:49 UTC), junto do
`lacunas.mjs` v13 (`92188054…`) e do `MANIFEST` (`be2a82c4…`). Um re-hash, também antes das saídas, pôs a `origin/main`
como 3º recurso da R1. **Tipo 73% (kappa 0,64), dono derivado 73% (kappa 0,66): 16 pares divergem, 10 a mais que o gate
permite.**

Pré-registrado:
- nenhuma saída seria recusada pelas checagens do `tipar` que o script reproduz (norma fora dos 18, nível trocado, C3 sem
  nível, BLOQUEIO inválido: 0 de 120), e o dono "na volta" também dá 73%; as outras checagens do `tipar` (R3, trecho
  obrigatório por tipo) não foram reproduzidas;
- o nível concorda em 82% dos 39 pares com trecho;
- norma citada 16 vezes, todas aceitas;
- R1: 85 de 85 trechos conferidos;
- fila do dono: 8 de 60 nas duas leituras;
- decisor em 9 leituras, todos válidos e todos "dono";
- `refCodigo` em 28 leituras, BLOQUEIO com dois valores em 2 (nenhum inválido), `entrega:` em 33, `fechouEm` P1 em 2;
- nenhuma tipagem sem busca.

**Post hoc**, fora do script com hash: sem a R2 (a suspeita volta ao dono do tipo candidato), o dono concorda em 75%.
Quatro células fecham e três abrem (fc2b, 6827, 9d20, em que as duas leituras deram suspeita). A R2 não explica a queda.

Diferenças de protocolo em relação à medição 4:
- o prompt dos leitores foi gravado com hash;
- a cópia da caixa saiu da pasta dos leitores, e o prompt proibiu ler a saída do outro leitor, a caixa e `.git/lacunas`;
- um leitor (B, lote 2, pelo horário do arquivo) gravou fora da saída um script que confere os próprios trechos
  (`chk2.cjs`, só lê o próprio arquivo e o git);
- nenhum `git fetch` depois do meu (o `FETCH_HEAD` da worktree é das 21:44 UTC), e a worktree ficou sem mudança.

As 16 células, pela hesitação escrita:
- **Prova suspeita numa leitura e lida na outra** (investigação × outro dono; 5):
  - 6052: o conserto só existe no #1404, contra a Lei 6.404 art. 187, fora dos 18. Uma leitura cita a norma e cai para
    suspeita; a outra cita o BRIEF (nível `brief`) e dá verificado com `entrega:`.
  - 8536: a Lei 12.592 § 8º está fora dos 18. Defeito com suspeita × referência aberta C3 contra o BRIEF.
  - 3f5b: referência aberta nas duas leituras. Uma rebaixa a prova para suspeita, porque a norma citada no PRE-ADR não
    está nos 18, e a R2 manda a referência aberta à investigação.
  - 1ccb: proposta D4 nas duas leituras, uma delas com suspeita.
  - 5fe6: uma falha de CI. Quantas ocorrências provam que a BC-7 foi violada?
- **Fatia a entregar: DEFEITO latente × SEM PROVA com `entrega:`** (3):
  - 15b2: o código está na `main`, mas o caminho que o expõe só existe no #1146. Uma leitura seguiu "violação latente é
    DEFEITO".
  - de40: o trecho pede a recusa no assinador (AL-PR-5, sem código). A recusa no servidor não tem trecho.
  - 8502: o motor do SIMULACAO-CENARIO não tem código. A página v50, congelada, conta como código?
  - A onda 2c diz que SEM PROVA com `entrega:` fica para a fatia sem código nenhum. Não diz qual é a fatia quando parte
    do código existe noutro lugar.
- **BRIEF que tira um caso do escopo × trecho de nível maior** (3):
  - e397: o BRIEF CANCELLING deixa a tela para um FE-INCR à parte. A BC-3 alcança o selo cru do status? Defeito × proposta.
  - 6ef4: o item 13 do LEGAL-PARAMS tira do código só as constantes que nomeia. O RF-19 alcança um valor de lei escrito
    literal num aviso? Proposta × defeito.
  - f153: dois BRIEFs tiram as quotas do escopo, e a lei dá a opção ao contribuinte. A exceção de escopo de um BRIEF
    afasta a norma? A célula do dono vem da prova suspeita da leitura que hesitou.
- **Artefato de processo: escolha × DEFEITO de documentação** (2):
  - 8c22: o dossiê afirma uma ausência falsa, sem mudar a conclusão. Pelo RF-07 o dossiê é código; pela regra da
    ferramenta de processo (onda 2b), é escolha. As duas regras se cruzam.
  - 9f8e: um BRIEF manda reaplicar o RC-3 depois de um conflito de merge. Ausência × escolha.
- **Artefato ou item que depende de fork do dono** (2):
  - 5f5d: o BRIEF por preset depende da matriz de transições, que só o dono escreve. AUSÊNCIA com `decisao:dono` ×
    REFERÊNCIA ABERTA.
  - 7726: o item marcado com o fork F-R3-1 tem uma parte independente dele. Referência aberta × defeito.
- **Resto registrado noutro id** (1):
  - 16b3: o PR absorveu as arestas no baseline, e o resto virou a 551c, pela escolha "Absorver + lacuna", que só está no
    achado. "O baseline só encolhe" × baseline medido no PR que liga a regra. Verificado × defeito.

As amostras das medições 4 e 5 são diferentes; os números não se comparam caso a caso. O dono viu as células em 28/11 e
decidiu a onda 2d (§1b, fim).

**Série das medições 1 a 5 (28/11, pedida pelo dono antes da medição 6).** Cada medição tem a própria amostra de 60 e 60
pares. "Publicado" é o número de cada medição, com a regra de dono da época (a R2 entrou na medição 3, o `recusado` na 4).
**Post hoc**, fora dos scripts com hash: uma só regra para as seis séries de saídas gravadas, o `donoDoAchado` da v13 (sem
`recusado`, decisor só com trecho que o nomeia), com e sem a R2. IC 95% de Wilson do dono v13.

| Medição | O que mudou antes | Tipo (κ) | Dono publicado (κ) | Dono v13, post hoc (IC 95%) | Dono v13 sem R2 |
|---|---|---|---|---|---|
| 1, braço antigo | só a §1 | 73% (0,65) | 77% (0,69) | 72% (59–81) | 77% |
| 1, braço novo | onda 1 (base lida como ratificada) | 83% (0,75) | 82% (0,72) | 75% (63–84) | 82% |
| 2 | base ratificada, decisor com trecho, níveis do RF-04, D em três faixas | 78% (0,68) | 80% (0,66) | 80% (68–88) | 80% |
| 3 | onda 2 (v11) | 78% (0,73) | 73% (0,65) | 73% (61–83) | 80% |
| 4 | onda 2b (v12, norma pelo script, acesso a PR) | 80% (0,73) | 80% (0,72) | 80% (68–88) | 80% |
| 5 | onda 2c (v13, `refCodigo`, BLOQUEIO duplo) | 73% (0,64) | 73% (0,66) | 73% (61–83) | 77% |

Leitura: com 60 pares, o intervalo de 95% tem cerca de 10 pontos para cada lado, e todas as medições cabem nele. Nenhuma
onda melhorou de forma consistente: o tipo foi de 73% a 83% e voltou a 73%, o dono oscila entre 72% e 80%, e sem a R2 fica
entre 77% e 82%. O melhor tipo (83%) é o do braço novo da medição 1, que leu a base como já ratificada. Cada onda fechou as
células da medição anterior, e a medição seguinte, noutra amostra, achou células novas em número parecido (11, 12, 16, 12,
16 pares com dono diferente).

## 1d. Matriz congelada e desenho da medição 6 (dono, chat, 2026-11-28)

**Congelada.** Com a v14, a matriz (§1, §1b inteira, ondas 1 a 2d) fica como está: nenhuma regra nova até a medição 6
terminar. Divergência que a medição 6 achar vai ao relatório, não à matriz.

**Mudança de desenho (texto do dono, vale para a medição 6):**
1. **Leitura obrigatória.** Antes de tipar, o leitor abre o arquivo do local do achado e os trechos citados. Saída sem
   registro dessa leitura é recusada. Prova `suspeita` sem leitura não existe mais.
2. **Roteamento por dupla.** Dois leitores cegos por achado. Concordam no dono: segue. Discordam: um terceiro leitor
   desempata. Se os três discordarem, vai ao dono com as três leituras.
3. **Gate por custo do erro.** Erro caro: achado que um agente resolveria indo ao dono, ou achado do dono indo a um
   agente. Erro barato: troca entre donos que são agentes. A medição 6, com 60 achados novos, mede a concordância bruta
   (só informativa), a fração que precisou de desempate e os erros caros depois do desempate, contra uma rotulagem do dono
   dos casos caros. **Gate: no máximo 2 erros caros em 60, e desempate em até 30%.** Substitui, para a medição 6, o gate
   de 90% no dono derivado.

**Leitura do agente (formato do registro, para a medição 6):** o registro da leitura é conferível, não frase: o leitor
grava um trecho literal do arquivo do local (`leituraLocal`), conferido pelo script com a R1 no `refCodigo`, depois na
`origin/main`, depois na checkout; o trecho citado já passa pela R1. Saída sem `leituraLocal` conferido tem dono
`recusado`, pré-registrado no script de comparação. Não entra no `tipar` (a matriz está congelada).

**Lados do gate (dono, chat, 2026-11-28, questionário):**
- **Lado do dono:** dono (pergunta fechada, pergunta com a tela, uma pergunta com recomendação), PO, revisão adversária
  depois do PO, triagem e decisor terceiro nomeado na referência (o pedido ao contador sai pelo dono).
- **Lado agente:** implementador, agente de teste, agente (decide e anota), investigação, parecer do agente com a norma,
  revisão adversária com revisor técnico ("revisão vai ser agente"), runbook ("Runbook vai ser um bot com vps"),
  `verificado` e saída `recusada`. Caso do dono lido como `verificado` é erro caro.
- **Os três leitores discordam:** o achado vai ao dono; é erro caro se a rotulagem do dono diz que o caso era de agente, e
  acerto se era dele.
- **Rotulagem (o oráculo):** o dono rotula os 60 achados, só o lado (dele ou de agente), a partir do registro e do local,
  **antes** de ver qualquer leitura.

Restam 73 não finais fora dos 300 das medições 1 a 5 (e fora de 1620, e24b e e3f2).

**Amostra atualizada em 01/12 (dono, questionário: "Atualiza e troca o fa78").** Entre o sorteio (28/11) e a rotulagem, a
caixa andou: nenhum `achado` e nenhum `local` mudou nos 60, mas o L-20261125-193537-fa78 virou `resolvida` e o
L-20261128-223320-6389 passou de fork para defeito, `aberta` (resposta do dono sobre o HALF_EVEN). Ficam os 59 ids; o fa78
sai e entra o L-20261121-134330-ce2f, sorteado com a mesma semente (`random.Random(20261203).sample`) entre as 14 sobras do
pool original de 74 que seguem não finais em 01/12, fora dos 60, dos 300, de 1620, e24b e e3f2 e sem repetir sufixo. O
registro dos 60 (formulário do dono e lotes dos leitores) sai da caixa de 01/12. sha256 antes de qualquer leitura:
`amostra.json` bcede964a12321c7cedcda6c15885f249f5e4b613a9da5775466aa59a28b55fe,
`lote-1.json` c08b88b9f992b2f0e0f4aa123b43ffb13a8ddd582a48dd2590eb1f58eca16257,
`lote-2.json` e8c9376947c1fbaa4c109306db23aa9fa17b92868d24edb4a2d2e9b9178581ae.

**Limites da rotulagem, declarados antes dela:** (1) o dono viu, antes de rotular, a varredura de 30/11, que cita 17 dos 60
(triagem D1–D4, lotes e sugestões de quem pega); é um eixo diferente do lado, mas o oráculo não é cego para ela. (2) O
L-20261125-120205-670c tem `local` antigo (o arquivo foi movido para `server/src/jobs/CollectionChargePollScheduler.ts`;
só o `destino` anota a mudança, porque o `set` não aceita `--local`, lacuna L-20261128-070125-ab24 já na caixa); a
leitura obrigatória vai achar o caminho velho, e isso conta como registro da leitura, não como erro do leitor.

**Rotulagem do dono (chat, 02/12, formulário da amostra de 01/12), recebida antes de qualquer leitura.** Fica fora da
checkout até as leituras terminarem, porque os leitores buscam o id curto em `docs/plano/decisoes/`; aqui vai só o sha256
do arquivo com a linha literal: d20b8657d22c66b2f510076d897a071ea9235dc7cb1fbd4affad252e8e23f74b. A linha, posta aqui
depois das leituras (M = lado do dono, A = lado agente):

`ROTULAGEM-M6 2ed1=A 7e61=A d704=A e028=A ce2f=A f514=A e378=M 8ae3=A 54c2=A 976c=A 24af=A 4633=A 0ba1=A c1b9=A 0e31=A e035=A 1cff=A 6af6=A 9d1e=A 8680=A ffed=A 72d3=A 990d=A cf36=A f4b5=A 4901=A a802=A 941e=A ba98=A c1cb=A b84f=A 9bdf=A 670c=A 66b8=A 3e8d=A 9b46=A 28b7=A 36c5=A b0e8=A d52b=A e917=A 4039=M cb9c=A a914=A 8d67=M cb.a=A eb4d=A c5a6=A 0c3f=A 6bcd=A d550=A aec6=A 8675=A c057=A a62d=A 429f=A 4aa2=A 2d14=A 6389=A bf10=M`

**Pré-registro das leituras (02/12, antes da primeira).** Leitores A e B (Opus, cegos, dois lotes de 30 cada) e C só nos
ids em que A e B divergem. O `INSTRUCOES.md` dos leitores é o da medição 5 com a onda 2d literal, a leitura obrigatória
(`leituraLocal` e `leituraArquivo` em toda linha; `registro` deixa de valer; prova vazia em referência aberta, proposta e
escolha) e a `origin/main` em `dc761644c`. O comparador (`comparar6.mjs`) segue o texto acima e fixa o que ele não diz:
- `leituraLocal` confere pela R1 no arquivo do `local`, nos refs `refCodigo` (cada `#n` vira a branch do PR; outro token
  vale como está e com `origin/`) → `origin/main` → checkout; se o caminho do `local` não é arquivo em nenhum deles, confere
  no `leituraArquivo`. Não conferiu → `recusado`. Linha que falta → `recusado`.
- Lado do dono: dono (fechada, com a tela, com recomendação; triagem), PO, revisão adversária depois do PO, decisor nomeado
  e três discordando. `indecidivel` e dono fora da tabela também vão ao lado do dono (a matriz não os roteia). O resto,
  `recusado` incluído, é lado agente.
- Gate: erros caros ≤ 2 e desempates ≤ 18 de 60.

Limites do ensaio dos 60 locais, declarados antes: 54 abrem na checkout ou na `origin/main`; 4039, 8d67, a914 e 8675 só
abrem na branch do PR (o leitor tem de gravar `refCodigo`, ou a linha sai `recusado`); 24af é uma pasta e 670c foi movido
(conferidos pelo `leituraArquivo`). sha256: `comparar6.mjs` cd6a60fb25a4cea2dae6118a41ea4ceedda61e79ca1b517ea8ce1d68bf793b31,
`INSTRUCOES.md` e0959f4701213b08d2f3e1814211ff0020498d6ed4228b73c8b41beb30603fcf, `montar_leitura.py`
574a5d8a3048b97b7a94d01a4c94f8860c8b8fa188ddde3e3b46844563035923; os lotes são os de 01/12 (hashes acima).

**Resultado da medição 6 (02/12): gate vermelho nos dois critérios.** Erros caros **14** (teto 2); desempate **23 de 60 =
38%** (teto 18, 30%). Comparador e `INSTRUCOES.md` com os sha256 pré-registrados acima; o leitor C leu os 23 numa pasta
sem as saídas de A e B, com o mesmo `INSTRUCOES.md`.
- **Informativos:** A×B concordam no dono derivado em 62% e no lado em 87%. Das 23 divergências, 14 são entre dois donos
  que são agentes, 1 é PO × dono (bf10) e 8 trocam de lado (0e31, 72d3, 990d, 36c5, c057, a62d, 429f, 4aa2). Três discordam
  em 7. Recusa: 1 em 143 leituras (e917, leitor A, `nivel-trocado`: trecho de norma com nível que não é `norma`); nenhuma
  por `leituraLocal`. A recusa por nível vem da medição 5 e está no comparador com o sha256 pré-registrado, mas o texto do
  pré-registro só nomeia a leitura e a linha faltando; sem ela, o resultado é 13 caros e os mesmos 23 desempates.
  Lado final 16 do dono e 44 agente; oráculo 4 e 56. Final × oráculo: 3 M acertados, 1 M lido como agente, 13 A
  mandados ao dono, 43 A acertados. Caros só com o leitor A teriam sido 7; só com o B, 11.
- **Os 14 caros, por origem:**
  - Três discordam (vai ao dono pela regra; o oráculo diz agente): 72d3, 990d, 28b7, e917, 6bcd, c057, a62d (7).
  - PO ou revisão depois do PO, com A e B ou C de acordo, num caso que o dono rotulou de agente: 24af, 0ba1, c5a6 e 0e31
    (PO), 4633 (revisão depois do PO) (5).
  - Dono, num caso de agente: 36c5 (B e C) (1).
  - Caso do dono lido como agente: e378 (agente de teste, por A e C; o B leu implementador) (1).
- **Leitura do agente, fora do pré-registro (só para o dono ver):** em 28b7, e917 e 6bcd os três leitores estão no lado
  agente, e a regra dos três discordando manda o caso ao dono mesmo assim; o mesmo vale para 72d3 e c057 com dois dos três.
  Decidindo os três discordando pelo lado da maioria, os caros seriam 9 (990d e a62d têm maioria no lado do dono), ainda
  acima do teto. O PO é o dono final dos 3 acertos do lado do dono (4039, 8d67, bf10) e de 4 dos caros; o desacordo
  entre a rotulagem e os leitores no PO é de critério (quando o PO decide), não de leitura, e a matriz congelada não o
  resolve. Divergência vai a este relatório, não à matriz (congelamento acima).
- **Código que rodou:** o comparador importa `scripts/lacunas.mjs` desta worktree, e o sha256 dele não fixa o script. A
  medição 6 rodou sobre o `lacunas.mjs` do commit `2155cdee1` (v14). Com a v15, o mesmo comparador grava um
  `resultado6.json` idêntico byte a byte ao de 02/12: nenhum achado da amostra usa os campos novos.

## 2. Como o script grava

- Tudo fica em `achado` no JSON da lacuna: `tipo`, `prova`, `risco`, `assunto`, `reversibilidade`, `bloqueio`, `dependeDe`,
  `referencia { fonte, trecho, pergunta, conferido }`, `atomica`/`dividir` e `dono` (derivado, tabela 3). Cada tipagem
  entra em `tipagens` com o motivo.
- Tipos aceitos: `defeito · ausencia · sem-prova · referencia-aberta · proposta`, mais `escolha` (P1b, ninguém notaria),
  `verificado` (P4) e `triagem` (R5).
- **Dono derivado** (`donoDoAchado`): defeito e ausência → implementador; sem prova → agente de teste; proposta → PO;
  referência aberta pela tabela 3 — C1, C2 e C5 → dono; C3 → parecer do agente com o trecho da norma; C4 com D1–D2 →
  agente; C4 com D4–D5 → revisão adversária; **C4 com D3 ou sem D → dono, uma pergunta com recomendação** (a tabela 3 não
  cobre o D3 técnico; vale a linha "D3 = uma pergunta com recomendação").
- **v10 (§1b RF-08):** `tipar` recusa referência aberta C4 com D1–D2 (é `escolha`); proposta com D4–D5 vai à revisão
  adversária antes do PO; `--decisor <quem>` só na referência aberta e só com `--decisor-trecho` que nomeia quem decide,
  conferido pela R1 (falhou → recusa); aí ele vence a tabela 3.
  `--risco` segue enum (`nenhum · seguranca · dado · regulado`): a grafia com acento é recusada, não vira valor novo.
  `dividir <id> --parte-a … --parte-b …` (regra 0): cria `<id>.a`, `<id>.b` com o estado, os eixos, o histórico e o
  relógio do original (não reinicia prazo); o original fica `descartada` com o destino nomeando as partes.
- **v11 (§1b onda 2):** `--bloqueio entrega:<nó|PR>`; sem prova com `insumo:` → runbook (gate humano); prova `suspeita`
  → dono derivado investigação (R2), em qualquer tipo menos `verificado` e `triagem`; R1 `externo` só com `--prova suspeita`
  (RF-11); `--busca` obrigatória em escolha, proposta e referência aberta sem trecho, gravada em `achado.busca`;
  `reescrever <id> --o-que … --resolvido …` (RF-10 parcial) troca o `oQue` e grava o antigo e a parte que saiu em
  `historico` como entrada sem transição.
- **v12 (§1b onda 2b):** `--nivel norma|adr|brief|nota` (os níveis do RF-04) grava `referencia.nivel`; obrigatório em C3
  com trecho. Fonte em `docs/accounting/fontes-oficiais/` ou em `pesquisas-legais/` é `norma` por construção (outro nível
  declarado é recusado). Norma só sustenta prova lida (`apontado`, `reproduzido`) quando a fonte é um arquivo da tabela
  "Texto versionado nesta pasta" do `MANIFEST.md`, com fonte e data (`normaListada`, lida no mesmo `ref`); fora dela, o
  `tipar` exige `--prova suspeita`, e `verificado` é recusado. O nível é o do texto citado: lei copiada num BRIEF é
  `norma`; a decisão que o BRIEF toma é `brief`.
- **v13 (§1b onda 2c):** `--ref-codigo <branch|PR>` grava `achado.refCodigo` (o ref do código lido; a R1 segue lendo o
  trecho só pelo `--ref`); `--bloqueio` aceita até dois valores de tipos diferentes, separados por vírgula (a vírgula só
  separa antes de outro `decisao:`, `insumo:`, `achado:` ou `entrega:`); SEM PROVA vai ao runbook com `insumo:` em
  qualquer posição.
- **v14 (§1b onda 2d):** `--prova` só nos tipos que leem código: defeito, ausência e sem prova a exigem, verificado a
  aceita, referência aberta, proposta e escolha a recusam (campo vazio do lote conta como ausente); `triagem` segue como
  na v13. A suspeita vai à investigação só nos três tipos que a exigem. **Leitura do agente:** norma não salva (fora da
  tabela do `MANIFEST`) ou fonte externa não é trecho de referência aberta, proposta nem escolha; esses tipos se gravam
  sem trecho, com `--pergunta` e `--busca`, até o texto entrar em `fontes-oficiais/` (L-20261128-222456-e3f2).
- **v15 (§1b onda 2e):** `ladoDoDono(dono)` diz o lado de cada dono derivado pelo §1d (planejador do nó e `recusado`
  são agente) e recusa dono sem lado conhecido; `rotearLeituras([A, B, C])` aplica a dupla, o desempate e, com os três
  diferentes, o lado da maioria (dois ou três do lado agente → investigação; ao dono só com dois ou três do lado dele).
  Leitura sem dono derivado (tipo inválido) entra como `INDECIDIVEL`, lado dono (§1d). As próximas medições importam as
  duas em vez de copiar a tabela, comparando o texto inteiro do `donoDoAchado` (não o rótulo curto do `comparar6`, que o
  `ladoDoDono` recusa). Conferido nas leituras da medição 6: 23 desempates, 7 com os três discordando (5 à investigação;
  990d e a62d ao dono) e 9 erros caros, como o contrafactual do §1d; nenhum caso muda entre comparar o texto inteiro e o
  rótulo curto. O comparador monta o achado sozinho: só grava `planejador` com o trecho conferido, como faz com o
  decisor. `--visivel "<o que o usuário vê>"` só em defeito:
  troca `--fonte`/`--trecho` e exige `--busca`; a prova segue exigida. `--no-planejador <NÓ>` em proposta ou referência
  aberta, com `--no-planejador-trecho` (e `--no-planejador-fonte`, ou `--fonte`; `--no-planejador-ref` para outra
  branch) da decisão-base, conferido pela R1 (falhou → recusa); não se soma ao `--decisor`; o dono derivado vira
  `planejador do nó <NÓ>` e vence a proposta D4–D5 e a tabela 3. **Leituras do agente:** a busca no defeito visível
  (a onda 2 já pede busca antes de todo "não" da P1, e sem ela o campo viraria atalho para não procurar o trecho); o
  planejador aceito também na referência aberta, não só na proposta (confirmado pelo dono em 02/12, "Também na aberta"). A peça nomeada por BRIEF (AUSÊNCIA ou SEM PROVA com `entrega:`) e o veículo técnico
  (ESCOLHA) já se gravam como na v14: são regra de leitura.
- **R1** é do script: `tipar` procura o trecho literal no arquivo da fonte (só o espaço em branco colapsa) e grava
  `conferido: true | false | "externo"` (fonte fora do repositório). Referência que vive noutra branch leva `ref` e é
  lida com `git show ref:fonte`. O `pulso` conta os `R1 ✗`.
- **R3** é do script: `risco seguranca` com `tipo proposta` é recusado.
- `tipar` **não** toca `historico` nem `classificacoes`: não zera o relógio das paradas, nem o prazo da prioridade, nem
  conta como despacho.
- Regra 0 no lote inicial: achado com duas alegações é **marcado** (`atomica: false` + `dividir`), não dividido — dividir
  criaria ids novos sob PRs e sessões em andamento. A divisão fica para quem pegar o achado.

## 2b. A passada de 27/11 (todos os 570 da caixa)

- Uma passada por achado com modelo barato (Haiku), em lotes, com a árvore do §1 como instrução; a saída passou pelo
  validador do script antes de gravar. Os 40 não finais tipados sem ver os arquivos (que vivem em `escala-base/pr-*` e
  outras branches) foram refeitos lendo a branch (`ref`). Saída malformada voltou ao autor uma vez (R5): no lote
  fin-03, 30 linhas sem prova foram recusadas e voltaram certas na segunda entrega.
- Revisão manual do agente principal: os P0/P1 tipados como escolha, verificado ou proposta (19), os 4 `verificado` não
  finais e 17 referências abertas cujo assunto era produto ou técnica, não leitura de norma.
- Os 246 finais (resolvida, descartada) foram tipados **como alegados no registro**, sem reler o código atual.
- R1: 207 trechos procurados de novo depois da passada, 207 achados. R1 prova que o trecho existe, não que é a
  referência certa: a escolha do trecho é de um modelo barato.
- 26 não finais ficaram com prova `suspeita`: pela R2 vão à investigação (uma rodada, modelo barato), que ainda não rodou.
- 71 não finais estão marcados `atomica: false`, com a divisão escrita, e não foram divididos (§2).
- Nenhum `estado`, `classe`, eixo, `historico` ou `classificacoes` mudou: o arquivo de cada lacuna é igual ao de antes
  menos `achado` e `tipagens` (conferido contra a cópia de antes da passada).

## 3. Integração com a matriz de 25/11 (escolha do agente, reversível)

A matriz nova **soma-se** à de 25/11. A `classe` e os 5 eixos seguem gravados e seguem decidindo gravidade × impacto,
`triar`, a prioridade P0–P3, a meta do dreno e o prazo. O `tipo` diz contra que referência o achado vale e quem é o dono.
Motivo: trocar a `classe` pelo `tipo` agora quebraria `validarMatriz`, `triar` e `despachavel` nas 570 lacunas gravadas,
e a matriz nova não fala de prioridade.

## 4. O que fica para o dono

- **Estrutural (recomendada):** o `tipo` passa a ser obrigatório no `add` e substitui a `classe` como natureza (o eixo 1 da
  matriz de 25/11), com `gate` virando `bloqueio: insumo:…`/`decisao:…` e o `triar` roteando por `dono` derivado. Junto,
  R6: "lacuna" passa a nomear só a referência aberta, e a caixa vira "caixa de achados" no CLAUDE.md, no AGENTS.md e
  nas decisões. Incremental: PR-0 com `tipo` obrigatório no `add` e o `triar` lendo o `dono`; PR-1 com a troca de nome.
- **Alternativa:** manter as duas camadas como estão (classe + tipo), sem obrigatoriedade. Deixa aberto que achado novo
  entre sem tipo e que "lacuna" siga com dois sentidos.
- **Nenhuma retipagem** até a medição (§1c) passar no gate; depois, o dono decide se a caixa é retipada.
- Base ratificada (20 linhas), níveis do RF-04 e faixas do RF-13 decididos pelo dono em 28/11 (questionário).
- Onda 2 decidida pelo dono em 28/11 (questionário sobre os quatro grupos da medição 2; §1b, fim).
- Medição 3 feita (§1c, gate vermelho). Onda 2b decidida pelo dono em 28/11 (questionários sobre as 16 células; §1b, fim).
- Feitos em 28/11: `MANIFEST.md` completo (lacuna 1620), `lacunas.mjs` v12, medição 4 (§1c, gate vermelho, 80%).
- Onda 2c decidida pelo dono em 28/11 (questionários sobre as 12 células da medição 4; §1b, fim); v13.
- Medição 5 feita (§1c, gate vermelho, 73%). Onda 2d decidida pelo dono em 28/11 (questionários sobre as 16 células;
  §1b, fim) e implementada na v14; e0a7 confirmado pelo dono (sai de PROPOSTA). As normas que os leitores citaram fora
  dos 18 foram à caixa (L-20261128-222456-e3f2). Série das medições 1 a 5 no fim do §1c.
- Matriz congelada desde a v14 (§1d), até a medição 6 terminar.
- **Leitura do agente, para o dono ver:** norma não salva não é trecho de referência aberta, proposta nem escolha (§2, v14).
- Lados do gate, desempate e rotulagem decididos pelo dono em 28/11 (questionário; §1d).
- Medição 6 sorteada em 28/11: 60 não finais (semente 20261203) de 74 fora dos 300 e de 1620, e24b e e3f2; entregues ao
  dono num formulário só com o registro (`rotulagem.html`), para a rotulagem cega do lado.
- Amostra atualizada em 01/12: fa78 (resolvido) trocado por ce2f, registro da caixa de 01/12, hashes no §1d.
- Rotulagem do dono recebida em 02/12; o sha256 dela está no §1d desde antes das leituras.
- Medição 6 feita em 02/12 (§1d): gate vermelho, 14 erros caros (teto 2) e desempate em 38% (teto 30%); a rotulagem do
  dono está no §1d. Segue a regra: nenhuma retipagem da caixa.
- Onda 2e decidida pelo dono em 02/12 (questionários sobre os 14 erros caros da medição 6; §1b, fim); e378 com a
  rotulagem corrigida pelo dono depois das leituras (não muda o resultado da medição 6).
- Onda 2e no script em 02/12: v15 (§2); a cópia global segue na v8 até o merge (sem `instalar`).
- **Confirmado pelo dono (02/12, "Também na aberta"):** o `--no-planejador` vale também na referência aberta, não só
  na proposta (§2, v15). Uma referência aberta C1, C2 ou C5 com decisão-base escrita e nó nomeado sai do dono e vai ao
  planejador do nó (lado agente). A alternativa (só na proposta, o caso do 4633) não foi escolhida.
- **Próximo:** uma nova medição só com achados que nenhuma das seis viu, com o `INSTRUCOES.md` levando a onda 2e literal
  e o comparador importando `rotearLeituras` e `ladoDoDono`. As células 1be4, b70f, 26dd, df4e e 82c3 seguem pendentes.
