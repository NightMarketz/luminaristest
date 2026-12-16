---
id: "PACOTE-VALIDADE"
tipo: "plataforma"
dominio: "financeiro"
titulo: "Validade do pacote pré-pago e receita por não uso"
estado: "inflight"
estado_detalhe: "15/12 (revisão contra a `main`): código todo em `main`. Só falta o que é humano: comprovante assinado (passo 6 do H2), [[M2]] e contador · Antes — 06/11: H2-PACOTE-VALIDADE rodou em 04/11 (AI tester) e fechou BLOQUEADO só na P7; roteiro emendado (PV-A janela do job, PV-B venda por API; dono, questionário 06/11); falta o dono imprimir o comprovante do passo 6 e colher a assinatura; deploy ainda depende de M2 + I4 · 29/10 (fold #983): conferência do PACOTE-VALIDADE-PENDENCIAS F1–F3 contra a main — nada aberto em código (F1 #535; F2 #533, FIX-SALE-DATE-AS-WRITTEN done; F3 #534, FE-FIX-SALES-DATE-D1 done); sem PR de código. Segue inflight: sign-off H2-PACOTE-VALIDADE (humano), M2, I4; PE-6 e PE-FE-1..3 são externos · 11/10: PE-2 (presunção da 3.4) fechada por delegação — receita bruta da atividade, presunção de serviço (D-1 + decisão (b) do dono, [[D-2026-10-11-QUESTIONARIO-DONO]]); código no PR-1 do BE-INCR-H1-REFERENCIAL-3-4 (ECF/X7/X8 aceitam a 3.4; linha de memória RECEITA_NAO_USO) · Decisão de produto de 29/09: o pacote ganha prazo; vencido, o saldo do passivo 2.1.1 vira receita por não uso. Hoje não há vencimento nem baixa (busca por 'expir' em features/packages vazia). Tratamento contábil do vencido = pendente de validação externa (contador) · 29/09: BRIEF BE-INCR-PACOTE-VALIDADE escrito — o prazo já tem onde morar (catálogo `validityDays` + `CustomerPackageBalance.expiresAt` reservado, nenhum dos dois aplicado): zero migração de schema; 11 forks F-PV-1..11 PENDENTES (recomendação: prazo do catálogo copiado no crédito, validade por saldo com junção na recompra, conta 3.4, evento `sale.package.expired` pelo binding, passe no reconcile, E-1 não vence); PE-1..PE-6 (contador + jurídico) · 02/10: F-PV-1..11 ratificados por questionário + sub-forks 3b/9b/9c/9d; contra a recomendação: F-PV-3 b (backfill, prazo contado do deploy), F-PV-9 b (NFS-e do vencido em CONSUMO, cTribNac do pacote no perfil fiscal) e F-PV-9c b (emissão automática no job). Nenhum fork pendente; PE-1..PE-6 seguem dado externo (contador + jurídico); sem 'executa' · 02/10 (2ª rodada): backfill vira job no boot (F-PV-3c b, contra a recomendação), só saldos anteriores ao deploy (3e a, marca no JobWatermark); o incremento só vai a produção depois do PE-6 (3d); PACKAGE_EXPIRY_NFSE_PENDING e pacoteCTribNac→VENDA confirmados; pedidos prontos para o dono enviar: PEDIDO-CONTADOR-2026-10-02-PACOTE-VALIDADE (PE-1..PE-5) e PEDIDO-JURIDICO-2026-10-02-PACOTE-VALIDADE (PE-6) · 03/10: código + testes no PR #483, **retido aberto por decisão do dono** até o PE-6 (jurídico): o backfill roda no 1º boot de qualquer ambiente, sem flag ([[D-2026-10-03-INTEGRACAO-REKEY-ECF-X7]] §3); auto-merge desligado. ~~Próximo passo: resposta do PE-6 → OK do dono → merge → deploy~~ · 04/10: resposta do jurídico triada ([[D-2026-10-04-PACOTE-VALIDADE-TRIAGEM-JURIDICO]]): PE-6 **fechado pelo dono** (o texto se declara dossiê, não parecer; contra a recomendação); backfill **sai** (F-PV-3 volta a a); feriado nacional empurra o vencimento; 100% para a 3.4 fica; aviso ativo não é obrigatório; **deploy passa a exigir o nó FE** (validade em destaque na venda/comprovante + aceite registrado). Próximo passo: delta D1+D2 no #483 (sessão própria, autorização do dono) → OK do dono → merge; deploy = nó FE + M2 · 05/10: delta D1+D2 no #483 (`071bda48`: sai o backfill no boot; feriado nacional prorroga o vencimento); **#483 mergeado** (`2d1ddbe5`, OK de merge do dono 05/10, CI 13/13). Código em `main`, **não implantado**: o deploy espera o nó FE do F-JUR-4 (validade em destaque na venda/comprovante + aceite registrado) + M2 · 05/10 (tarde): #530 (FE: validade em destaque + aceite registrado, F-JUR-4) mergeado; a ponte do #483 lia data.date por scopeDay (o saldo vencia 2 dias antes do aceito) e foi corrigida no #530; #533 corrige a data da receita das pontes de venda. O código do F-JUR-4 está em main; **não implantado**: deploy = sign-off H2-PACOTE-VALIDADE (humano) + M2 + I4 (nenhum tenant com venda real postada com D-1); PE-FE-1..3 não travam"
autorizacao: "**EXECUTA** (dono, chat, 2026-10-29, [[D-2026-10-29-EMISSAO-SIMPLES-E-FINANCEIRO]]): \"vamos focar em fechar emissão de nota para mei, me e simples nacional agora além de fechar tudo do financeiro menos o gate de pagamento\" + questionário — só o código aberto do PACOTE-VALIDADE-PENDENCIAS; PE-6 segue externo; sem merge fora da classe de risco · dono, 2026-10-03: \"Executa o BE-INCR-PACOTE-VALIDADE — código e testes; não vai a produção antes do PE-6\" (antes: 2026-09-29 \"Validade por pacote\", só BRIEF)"
prs: ["#483", "#530", "#533", "#630", "#983"]
ancora_sdd: "—"
perfil_previsto: "opus-medio"
perfil_evidencia: "regra 1 não casa (F-PV-1..11 + 3b/9b/9c/9d ratificados 02/10; PE-1..6 são dado externo, não fork); regra 2: lançamento do saldo vencido (passivo → receita), saldo, tributo (NFS-e do vencido) e migração aditiva (FiscalProfile.pacoteCTribNac)"
atualizado: "2026-12-15"
---
# PACOTE-VALIDADE — Validade do pacote pré-pago e receita por não uso

**Estado:** `inflight` — 15/12 (revisão contra a `main`): código todo em `main`. Só falta o que é humano: comprovante assinado (passo 6 do H2), [[M2]] e contador · Antes — 06/11: H2-PACOTE-VALIDADE rodou em 04/11 (AI tester) e fechou BLOQUEADO só na P7; roteiro emendado (PV-A janela do job, PV-B venda por API; dono, questionário 06/11); falta o dono imprimir o comprovante do passo 6 e colher a assinatura; deploy ainda depende de M2 + I4 · 29/10 (fold #983): conferência do PACOTE-VALIDADE-PENDENCIAS F1–F3 contra a main — nada aberto em código (F1 #535; F2 #533, FIX-SALE-DATE-AS-WRITTEN done; F3 #534, FE-FIX-SALES-DATE-D1 done); sem PR de código. Segue inflight: sign-off H2-PACOTE-VALIDADE (humano), M2, I4; PE-6 e PE-FE-1..3 são externos · 11/10: PE-2 (presunção da 3.4) fechada por delegação — receita bruta da atividade, presunção de serviço (D-1 + decisão (b) do dono, [[D-2026-10-11-QUESTIONARIO-DONO]]); código no PR-1 do BE-INCR-H1-REFERENCIAL-3-4 (ECF/X7/X8 aceitam a 3.4; linha de memória RECEITA_NAO_USO) · Decisão de produto de 29/09: o pacote ganha prazo; vencido, o saldo do passivo 2.1.1 vira receita por não uso. Hoje não há vencimento nem baixa (busca por 'expir' em features/packages vazia). Tratamento contábil do vencido = pendente de validação externa (contador) · 29/09: BRIEF BE-INCR-PACOTE-VALIDADE escrito — o prazo já tem onde morar (catálogo `validityDays` + `CustomerPackageBalance.expiresAt` reservado, nenhum dos dois aplicado): zero migração de schema; 11 forks F-PV-1..11 PENDENTES (recomendação: prazo do catálogo copiado no crédito, validade por saldo com junção na recompra, conta 3.4, evento `sale.package.expired` pelo binding, passe no reconcile, E-1 não vence); PE-1..PE-6 (contador + jurídico) · 02/10: F-PV-1..11 ratificados por questionário + sub-forks 3b/9b/9c/9d; contra a recomendação: F-PV-3 b (backfill, prazo contado do deploy), F-PV-9 b (NFS-e do vencido em CONSUMO, cTribNac do pacote no perfil fiscal) e F-PV-9c b (emissão automática no job). Nenhum fork pendente; PE-1..PE-6 seguem dado externo (contador + jurídico); sem 'executa' · 02/10 (2ª rodada): backfill vira job no boot (F-PV-3c b, contra a recomendação), só saldos anteriores ao deploy (3e a, marca no JobWatermark); o incremento só vai a produção depois do PE-6 (3d); PACKAGE_EXPIRY_NFSE_PENDING e pacoteCTribNac→VENDA confirmados; pedidos prontos para o dono enviar: PEDIDO-CONTADOR-2026-10-02-PACOTE-VALIDADE (PE-1..PE-5) e PEDIDO-JURIDICO-2026-10-02-PACOTE-VALIDADE (PE-6) · 03/10: código + testes no PR #483, **retido aberto por decisão do dono** até o PE-6 (jurídico): o backfill roda no 1º boot de qualquer ambiente, sem flag ([[D-2026-10-03-INTEGRACAO-REKEY-ECF-X7]] §3); auto-merge desligado. ~~Próximo passo: resposta do PE-6 → OK do dono → merge → deploy~~ · 04/10: resposta do jurídico triada ([[D-2026-10-04-PACOTE-VALIDADE-TRIAGEM-JURIDICO]]): PE-6 **fechado pelo dono** (o texto se declara dossiê, não parecer; contra a recomendação); backfill **sai** (F-PV-3 volta a a); feriado nacional empurra o vencimento; 100% para a 3.4 fica; aviso ativo não é obrigatório; **deploy passa a exigir o nó FE** (validade em destaque na venda/comprovante + aceite registrado). Próximo passo: delta D1+D2 no #483 (sessão própria, autorização do dono) → OK do dono → merge; deploy = nó FE + M2 · 05/10: delta D1+D2 no #483 (`071bda48`: sai o backfill no boot; feriado nacional prorroga o vencimento); **#483 mergeado** (`2d1ddbe5`, OK de merge do dono 05/10, CI 13/13). Código em `main`, **não implantado**: o deploy espera o nó FE do F-JUR-4 (validade em destaque na venda/comprovante + aceite registrado) + M2 · 05/10 (tarde): #530 (FE: validade em destaque + aceite registrado, F-JUR-4) mergeado; a ponte do #483 lia data.date por scopeDay (o saldo vencia 2 dias antes do aceito) e foi corrigida no #530; #533 corrige a data da receita das pontes de venda. O código do F-JUR-4 está em main; **não implantado**: deploy = sign-off H2-PACOTE-VALIDADE (humano) + M2 + I4 (nenhum tenant com venda real postada com D-1); PE-FE-1..3 não travam  
**Autorização:** dono, 2026-10-03: "Executa o BE-INCR-PACOTE-VALIDADE — código e testes; não vai a produção antes do PE-6" (antes: 2026-09-29 "Validade por pacote", só BRIEF)
**Depende de:** —
**Desbloqueia:** —
**Âncora no SDD consolidado:** —
**PRs:** #483, #530, #533, #630, #983  

Origem: [[D-2026-09-29-ENTREVISTA-ONDAS-E-1O-CLIENTE]] (decisão 18). Vizinho: a linha do GAP-MAP Nível 5 sobre cancelar/devolver venda de pacote (decisão
17, só registro) — o mesmo `SaleReversalBridge` e o mesmo `PackageBalanceService` estão nos dois.

## Docs

- [`docs/accounting/BE-INCR-PACOTE-VALIDADE-brief.md`](../../accounting/BE-INCR-PACOTE-VALIDADE-brief.md) — BRIEF 29/09: checklist de 22 itens, contratos, **11 forks F-PV-1..11** (✅ ratificados 02/10, + 3b/9b/9c/9d — [[D-2026-10-02-PACOTE-VALIDADE-FORKS]]; efeitos no §5.2), PE-1..PE-6 (tratamento contábil do vencido e efeito fiscal com o contador; validade no direito do consumidor com o jurídico), fronteira com o E-1 (§2). Não autoriza código: exige os forks ratificados + "executa"
- [`docs/accounting/PESQUISA-LEGAL-PACOTE-VALIDADE-2026-09-29.md`](../../accounting/PESQUISA-LEGAL-PACOTE-VALIDADE-2026-09-29.md) — pesquisa legal de PE-1..PE-6 (pedido do dono, 29/09). Não decide nada. Achados:
  - CPC 47 B46 tem 2 ramos, e o dono escolheu o 2º;
  - NBC TG 1002, item 23.7 (microentidade reconhece a receita na nota);
  - Simples a partir de 2027 reconhece a receita na emissão do documento fiscal (Res. CGSN 190/2026);
  - regulamento da CBS existe (Decreto 12.955/2026, art. 11 § 6º → art. 57);
  - CC art. 132 § 1º (vencimento em feriado vai para o dia útil seguinte);
  - não há lei específica de validade de crédito pré-pago.
- [`docs/accounting/PESQUISA-JURISPRUDENCIA-PACOTE-VALIDADE-2026-09-29.md`](../../accounting/PESQUISA-JURISPRUDENCIA-PACOTE-VALIDADE-2026-09-29.md) — jurisprudência dos pontos em aberto (pedido do dono, 29/09). Só análogos. Achados:
  - STJ REsp 1.321.655 e 1.580.278: perda integral do valor antecipado é abusiva, retenção até 20%;
  - TJRS 70080293178 (secundária): validade de vale-presente informada é aceita;
  - STF Tema 581: disponibilidade como serviço, contra-argumento no ISS;
  - SC Cosit 144/2023: preço independe da denominação;
  - nenhuma decisão sobre IBS/CBS nem sobre CARF/breakage.

## Fold 02/10 — ratificação

- [[D-2026-10-02-PACOTE-VALIDADE-FORKS]]: F-PV-1..11 decididos por questionário. Três escolhas contra a recomendação:
  - **F-PV-3 (b)**: backfill dos saldos antigos, com o prazo contado do deploy (3b a);
  - **F-PV-9 (b)**: NFS-e do vencido em `CONSUMO`, com o `cTribNac` do pacote no perfil fiscal (9b a), o que fecha
    também a lacuna do pacote `VENDA`;
  - **F-PV-9c (b)**: a emissão é automática no passe do job, com âncora na venda de origem mais recente (9d a).
- Efeitos no checklist: BRIEF §5.2 (itens 2a, 9.5, 13a, 14a). Não é "executa". PE-1..PE-6 continuam do contador e do
  jurídico. O PE-6 vira pré-condição do ~~CLI de backfill em produção~~ **deploy do incremento** (2ª rodada, F-PV-3d) e o
  PE-4 do uso da NFS-e do vencido.
- **2ª rodada 02/10** ([[D-2026-10-02-PACOTE-VALIDADE-FORKS]] §2ª rodada): F-PV-3c (b) job no boot, contra a
  recomendação; 3d deploy só após o PE-6; 3e (a) só saldos anteriores ao deploy. Item 9.5 e 13a confirmados.
- **Pedidos prontos (o dono envia):** [`PEDIDO-CONTADOR-2026-10-02-PACOTE-VALIDADE.md`](../../accounting/PEDIDO-CONTADOR-2026-10-02-PACOTE-VALIDADE.md)
  (PE-1..PE-5; prioridade PE-4 e PE-1 iv) e [`PEDIDO-JURIDICO-2026-10-02-PACOTE-VALIDADE.md`](../../accounting/PEDIDO-JURIDICO-2026-10-02-PACOTE-VALIDADE.md) (PE-6).

## Fold 04/10 — triagem do PE-6 (jurídico)

- [[D-2026-10-04-PACOTE-VALIDADE-TRIAGEM-JURIDICO]]: perguntas 1 e 4 = dado; 2, 3 e 6 = crítica (forks reabertos e
  decididos); 5 = confirmação. Evidência na íntegra:
  [`RESPOSTA-JURIDICO-2026-10-04-PACOTE-VALIDADE.md`](../../accounting/RESPOSTA-JURIDICO-2026-10-04-PACOTE-VALIDADE.md).
- **PE-6 fechado pelo dono (F-JUR-0, contra a recomendação):** o texto diz *"Não substitui parecer de advogado"* e
  deixa 7 conferências abertas (seção 6). A trava do F-PV-3d cai.
- **Delta no #483 (BRIEF §5.3):** D1 tira o backfill no boot (F-PV-3 volta a a); D2 faz o feriado nacional empurrar o
  último dia válido. Não aplicado; precisa de sessão própria com autorização. Com o D1, o merge não grava prazos no 1º
  boot, e o motivo da retenção de 03/10 some. O merge segue esperando o OK do dono.
- **Deploy:** delta aplicado + nó FE (validade em destaque + aceite registrado, F-JUR-4; nó ainda não aberto) + M2.
  PE-1..PE-5 (contador) seguem abertos.

## Fold 06/11 — parados no dono ([[D-2026-11-06-PARADOS-NO-DONO]])

- A execução de 04/11 do `RUNBOOK-H2-PACOTE-VALIDADE.md` (AI tester) conferiu os passos 1–5, o PDF do 6 e os passos 7–11. Fechou BLOQUEADO só na P7, que é papel e assinatura.
- O dono escolheu "Ajustar o roteiro" para PV-A e PV-B, e a emenda de 06/11 entrou nos passos 7 e 9. Nenhum código.
- **Falta, e só o dono faz:** imprimir o comprovante do passo 6 e colher a assinatura do cliente (F-FE-PV-3 b).
