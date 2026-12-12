# PRE-ADR-MODULOS-DE-PARCEIROS — Módulos de parceiros certificados como borda isolada, telas declarativas, cobrança adicional e repasse

- **Data:** 2026-12-12
- **Status:** **Accepted** — forks F-MP-1..9 e F-MP-10..14 **RATIFICADOS** pelo dono em 12/12/2026 (questionário; §8). Sem código,
  sem "executa".
- **Autorização:** dono, chat, 2026-12-12: "pode já desenhar" — cobre este PRE-ADR (só docs). Ratificação dos forks: dono,
  questionário, 2026-12-12 (§8), na sessão de planejamento que escreveu o nó e o BRIEF. Código só com `executa` por fase
  (F-MP-9).
- **Decisões de origem:** [D-2026-12-12-MODULOS-DE-PARCEIROS](../plano/decisoes/D-2026-12-12-MODULOS-DE-PARCEIROS.md) (MP-1..12).
- **Respeita:** `ADR-PERSISTENCE-BOUNDARY-user-designed-vs-law-designed.md`, `PRE-ADR-BUILDER-VERTICAIS.md` (F-BV-1..7, com a
  emenda do F-BV-6), `ADR-MODULE-BOUNDARIES.md`, `.claude/skills/_ARCHITECTURE-CONTRACT.md §2.1`, trilho T10.
- **Nó:** [`MODULOS-DE-PARCEIROS`](../plano/nos/MODULOS-DE-PARCEIROS.md) · BRIEF:
  [`BE-INCR-MODULOS-DE-PARCEIROS-brief.md`](../accounting/BE-INCR-MODULOS-DE-PARCEIROS-brief.md).

## TLDR

Dois caminhos para sistema custom, com o mesmo vocabulário:

1. **Dev certificado** escreve **módulos** que rodam **isolados** (processo próprio, hospedado pela Luminaris) e falam com o
   Luminaris só por API com escopo e por eventos. Ele entrega tabelas (DynamicTable), lógica (no processo dele) e
   **telas declarativas** — nunca código no navegador do assinante.
2. **Empresa + IA** monta **telas declarativas** com os blocos do catálogo (nossos e de parceiros). A IA gera a
   especificação; um validador fixo confere antes de ativar.

O padrão já existe no analytics: modelos em código (`TemplateRegistry`) + definições em dado (`analyticsDefinitions`).
Cobrança: assinatura própria via Asaas (Stripe no internacional, provedor como borda de país); módulo de parceiro é
**adicional** na fatura; repasse ao dev só sobre fatura paga.

## 1. Objetivo (sob a letra)

Permitir que (a) devs certificados publiquem módulos custom vendidos como adicional, e (b) empresas criem telas custom
com IA, **sem** que código de terceiro toque banco, razão, fiscal ou o navegador do assinante, e com retirada automática
de módulo que falha.

## 2. Evidência — código lido em 12/12/2026 (`main` 3674623ab) — verificado

| Fato | Onde |
|---|---|
| Não há cobrança de assinatura: nenhum model de assinatura, plano, fatura ou repasse; nenhuma integração Asaas/Stripe | `server/prisma/schema.prisma` (146 models), grep em `server/src` |
| As telas são imports fixos por categoria; fallback `GenericTabbedView` (587 linhas) | `my-app/pages/dashboard/index.tsx:22-51` |
| Login só com token do usuário (JWT); token de dispositivo só no DF-e; nenhum token de app/escopo | `server/src/middleware/auth.ts` |
| Único webhook é de entrada (DF-e); não há eventos de saída | `server/src/app.ts:53-55` |
| Portas `public/` só em `accountingBinding/` (MODULE-BOUNDARIES em andamento) | `server/src/features/*/public` |
| Analytics já tem código + dado lado a lado | `server/src/features/analytics/core/TemplateRegistry.ts`, `README.md` |
| 13 plugins de regra, todos nossos, no processo | `server/src/features/dynamicTables/rules/plugins/` |
| Não há rota para criar/alterar estrutura de tabela após instalar (só `install-table` e `sync-preset`) | `server/src/routes/dynamic-tables.ts:27-58` |
| O sync de preset perde `lifecycle`, `deleteConstraints`, `noOverlap`, `compositeUnique` | F-BV-7 / GAP-MAP #397; lacuna `L-20261127-005112-ebaa` |
| Registro de módulos com 7 categorias e trava por ponte contábil (`BRIDGE_REQUIRES_MODULE`) | `server/src/features/dynamicTables/presets/modules/registry.ts`, `presets/index.ts` |

## 3. Forma proposta

### 3.1 Peças

| Peça | O que é | Fica onde |
|---|---|---|
| **Manifesto do módulo** | Zod, `id@versão`: tabelas (DynamicTable), telas declarativas, escopos de dados pedidos, eventos assinados, preço do adicional, contato e versão mínima da API | Formato público no kit; cópia aprovada no catálogo |
| **Especificação de tela** | Zod: blocos do catálogo ligados a tabelas/campos, filtros, indicadores (analytics). Sem código | Dado por tenant (tela da empresa) ou no manifesto (tela do módulo) |
| **Catálogo de blocos** | Componentes React nossos (tabela, formulário, quadro, calendário, gráfico, indicador…). Bloco novo de parceiro = PR revisado nosso, não código do dev no front | `my-app` |
| **Runtime isolado** | Um contêiner por módulo (não por tenant), hospedado pela Luminaris, sem rede para o banco; fala só com a API pública | Infra |
| **API pública + token de módulo** | Subconjunto versionado da API (`/v1`), token por (módulo, tenant instalado) com escopos que o assinante aprova na instalação | `server` (nova feature de plataforma) |
| **Eventos de saída** | Outbox → entrega ao módulo com retentativa e chave de idempotência | `server` |
| **Autoheal** | Checagem de saúde, reinício, disjuntor, orçamento de erro; estoura → alerta ao dev e ao dono e o módulo sai do ar | Infra + painel |
| **Kit de parceiro** | Repositório modelo, tipos gerados do `/v1`, CLI `validate` / `test` / `submit` / `events`; **sem imagem do Luminaris** — o dev usa um sandbox hospedado com token por parceiro (F-MP-21 c do BRIEF, dono, 12/12/2026) | Kit público; o acesso ao sandbox e a submissão é que são do dev certificado |
| **Cobrança** | Plano, assinatura, adicional, fatura, repasse — Prisma first-class (dinheiro + atomicidade); provedor por interface: Asaas (BR), Stripe (internacional) | `server` (nova feature `billing`) |

### 3.2 Fronteiras que não mudam

- O módulo **nunca** grava razão, fiscal, arquétipo ou ponte contábil. Escreve só documentos operacionais pela API; as
  pontes da Luminaris traduzem (T10).
- Nada de terceiro dentro do motor DynamicTable ou do motor de plugins (Contrato §2.1). Validação simples vai declarada
  no manifesto e é executada pelo motor; lógica de verdade roda no contêiner do módulo.
- O navegador do assinante só executa código da Luminaris (MP-12, telas agnósticas).

### 3.3 Ciclo de vida do módulo

1. **Submissão** pelo CLI do kit → gates automáticos: tipos, lint, testes do kit, SAST, validação do manifesto, testes de
   contrato contra o `/v1`, varredura de escopo (o que o módulo lê/grava × o que declarou).
2. **Revisão humana** da Luminaris → aprova ou devolve.
3. **Cessão** assinada (MP-11) → entra no catálogo com preço do adicional.
4. **Instalação** pelo assinante: aprova escopos → tabelas criadas → token emitido → adicional entra na próxima fatura.
5. **Operação** com autoheal; estouro do orçamento de erro → fora do ar (dados ficam; telas mostram "módulo indisponível").
6. **Versão nova** passa pelo mesmo ciclo; atualização dos tenants depende do sync completo (F-BV-7).
7. **Perda de direito** (MP-8): sem atualização e sem assinante por N meses → sai do catálogo e o repasse cessa.

### 3.4 Dinheiro

Fatura paga (webhook do provedor) → apuração por adicional → lançamento de repasse ao dev → pagamento no ciclo seguinte.
Reembolso ou estorno da fatura depois do repasse: compensa no próximo (F-MP-6). A modalidade fiscal do pagamento ao dev
vem da pesquisa `pesquisas-legais/repasse-dev-modulo-parceiro/` (F-MP-7).

## 4. Forks — RATIFICADOS em 12/12/2026 (respostas no §8; o texto abaixo é a proposta)

### F-MP-1 — Onde o módulo roda
- (a) Contêiner hospedado pela Luminaris. (b) Servidor do dev (estilo webhook externo).
- **Recomendação: (a).** Autoheal e retirada do ar (MP-7) só são confiáveis se a infra é nossa; o dado do cliente não sai
  do nosso perímetro.

### F-MP-2 — Números do autoheal
- (a) Proposta inicial: reinício automático até 3× em 10 min; alerta com taxa de erro > 2% em 1 h; fora do ar com > 10% em
  1 h ou 3 alertas em 7 dias. (b) Outros números.
- **Recomendação: (a)** como ponto de partida, medido no painel e recalibrado.

### F-MP-3 — Dado pessoal
- (a) Escopo por tabela **e** por campo; campo marcado como pessoal só com escopo explícito que o assinante vê na
  instalação; acesso registrado. (b) Escopo só por tabela.
- **Recomendação: (a)** — é o que torna a responsabilidade do dev (MP-12) verificável.

### F-MP-4 — Tela do módulo
- (a) Só declarativa (blocos do catálogo). (b) Declarativa + bloco próprio em iframe isolado.
- **Recomendação: (a)**, como o dono recomendou (MP-12). Bloco que falta vira PR nosso no catálogo, pedido pelo parceiro.

### F-MP-5 — Base do percentual
- (a) Sobre o valor do adicional pago, líquido da taxa do provedor de pagamento. (b) Bruto.
- **Recomendação: (a).** Percentual em número é decisão do dono.

### F-MP-6 — Estorno depois do repasse
- (a) Compensa no repasse seguinte. (b) Retém o repasse por N dias após o pagamento.
- **Recomendação: (a) + carência curta** igual ao prazo de contestação do meio de pagamento.

### F-MP-7 — Modalidade fiscal do repasse
- Dossiê `pesquisas-legais/repasse-dev-modulo-parceiro/relatorio.md` (12/12). Fork de lei: o dono decide.
- (a) Aceitar dev **PF** (cessão de direitos autorais) e **PJ**; MEI fora (Anexo XI da Res. CGSN 140 sem CNAE 62.xx).
  Para a Luminaris, a PF não gera INSS patronal (Lei 8.212 art. 28 §9º "v"; Dec. 3.048 art. 214 §9º XXI; IN RFB 2.110
  art. 34 XX) e só retém IRRF progressivo; a PJ do regime regular dá crédito integral de CBS a partir de 2027 (LC 214
  art. 47). (b) Só PJ.
- **Recomendação: (a)**, com contrato que **separa** o preço da cessão (percentual) do preço de qualquer manutenção:
  manutenção é serviço de contribuinte individual (20% patronal) se o dev for PF — e MP-8 (atualização) toca nisso.
- Rodada 2 do dossiê (§6), para o contrato de cessão:
  - cessão **escrita** e o dev **não** contratado para desenvolver (senão a Lei 9.609 art. 4º dá os direitos ao
    contratante e o pagamento vira serviço);
  - cada versão nova cedida por **aditivo**;
  - MP-8 redigido como **condição** para manter a participação, não como obrigação remunerada de atualizar.
- Para a PJ do dev: sem retenção de IRRF sobre royalty a PJ residente (FAQ EFD-Reinf 2.13.9) e dispensa de retenção para
  optante do Simples (IN RFB 765/2007 art. 1º; IN SRF 459/2004 art. 3º).
- No Lucro Real, a cessão total é **intangível amortizável** (Lei 4.506 art. 71 par. único "c"), não despesa do mês.
- Ao pagar PF: EFD-Reinf R-4010, natureza 13010.
- Perguntas que a lei não responde: §6 "Perguntas que a lei nao responde" do relatório.

### F-MP-8 — Prazo da perda de direito (MP-8)
- (a) 6 meses sem assinante **e** sem versão nova. (b) 12 meses.
- **Recomendação: (a)**; com aviso ao dev em 3 meses.

### F-MP-9 — Ordem
- (a) Incremental da estrutural (§5). (b) Tudo num nó só.
- **Recomendação: (a).** E0 é necessário mesmo sem parceiros (a assinatura base também precisa de cobrança para o go-live).

## 5. Ordem incremental proposta

| Etapa | Entrega | Vale sem parceiro? |
|---|---|---|
| E0 | `billing`: plano, assinatura, fatura via Asaas (interface de provedor; Stripe depois) | Sim — cobrança da base |
| E1 | Especificação de tela + catálogo de blocos + menu montado pelo registro; prova: Kanban reescrito só com isso | Sim — telas da empresa com IA |
| E2 | Rotas de estrutura de tabela versionadas + sync completo (F-BV-7) | Sim — editor pós-instalação |
| E3 | API `/v1`, token de módulo com escopos, eventos de saída | Parcial |
| E4 | Runtime isolado + autoheal + painel de saúde | Não |
| E5 | Kit de parceiro + submissão + catálogo | Não |
| E6 | Adicional na fatura + repasse por fatura paga | Não |

## 6. Pendente de validação externa

- Pesquisa legal/fiscal do repasse: feita (F-MP-7); restam as ambiguidades do §4 do relatório para o contador.
- Contrato de cessão total de direitos (MP-11) e termo de responsabilidade por dado pessoal (MP-12): redação jurídica.
- Condições comerciais do Asaas (split, taxas) e do Stripe: cotação.

## 7. Riscos (inclui vieses do autor)

- **Escopo grande antes do go-live:** E3–E6 só se pagam com parceiros; E0–E2 se pagam sozinhos. Viés do autor: entusiasmo
  com plataforma; o freio é a coluna "vale sem parceiro?".
- **Catálogo de blocos pobre** empurra parceiros a pedir iframe (F-MP-4 b); medir pedidos antes de abrir.
- **Gate humano como gargalo:** revisão de submissão soma ao lote do dono; o kit e os gates automáticos precisam barrar
  a maior parte antes da revisão.

## 8. Ratificação — dono, questionário, 12/12/2026

Perguntas feitas com o contexto de cada fork e a recomendação primeiro; respostas literais na
[D-2026-12-12-MODULOS-DE-PARCEIROS](../plano/decisoes/D-2026-12-12-MODULOS-DE-PARCEIROS.md) §4. Onde a decisão diverge
do texto do §4, vale esta seção.

| Fork | Decisão | Efeito |
|---|---|---|
| F-MP-1 | **(a)** contêiner hospedado pela Luminaris, um por módulo | E4 desenha o runtime em infra nossa; o servidor do dev não entra |
| F-MP-2 | **(a)** reinício até 3× em 10 min; alerta > 2% de erro em 1 h; fora do ar > 10% em 1 h ou 3 alertas em 7 dias | Números iniciais do E4, recalibrados pelo painel |
| F-MP-3 | **(a)** escopo por tabela **e** por campo; campo pessoal só com escopo explícito visto na instalação; acesso registrado | E3 marca campo pessoal no schema da DynamicTable e registra acesso |
| F-MP-4 | **(a)** tela do módulo só declarativa | Sem iframe; bloco que falta é PR nosso no catálogo (E1) |
| F-MP-5 | **(a)** percentual sobre o adicional pago, líquido da taxa do provedor | E6 guarda a taxa por cobrança |
| F-MP-6 | **(a)** carência igual ao prazo de contestação + compensação no repasse seguinte (saldo negativo carrega) — **emendado pelo F-MP-18 (b) do BRIEF (dono, 12/12/2026): carência única de 30 dias**, porque o Pix admite devolução por 90 dias (Res. BCB 1/2020 art. 41-A II) e o cartão ≈ 120 | E6 |
| F-MP-7 | **(b) só PJ**; detalhe: **PJ do Simples e do regime regular; MEI fora** | **Diverge da recomendação.** Sem PF: sem IRRF progressivo e sem EFD-Reinf R-4010 do repasse. Royalty a PJ residente: sem retenção na fonte e sem informar na EFD-Reinf (FAQ EFD-Reinf 2.13.9, relatório §6 item 2). Do optante do Simples guarda-se a declaração de optante, que dispensa a retenção se o pagamento for requalificado como serviço (IN RFB 765/2007 art. 1º; IN SRF 459/2004 art. 3º II). O cadastro do parceiro guarda CNPJ, regime e a declaração |
| F-MP-8 | **(a)** 6 meses sem assinante **e** sem versão nova; aviso em 3 meses | E5/E6 |
| F-MP-9 | **(a)** incremental E0..E6, um nó, `executa` por fase | Nó `MODULOS-DE-PARCEIROS`, BRIEF por fase |
| F-MP-10 (novo, do BRIEF) | **fatura nossa com linhas** (base + uma por adicional), uma cobrança avulsa no provedor por fatura; o provedor só cobra e avisa por webhook | E0 não usa o objeto "assinatura" do Asaas; Stripe entra pela mesma interface |
| F-MP-11 (novo) | **aviso → só leitura com 15 dias de atraso**; aviso no vencimento e a cada 5 dias; volta no webhook de pagamento | E0; nada é apagado e a exportação segue liberada |
| F-MP-12 (novo) | **proporcional na próxima fatura**; desinstalar para de cobrar no ciclo seguinte, sem devolução do ciclo em curso | E6 |
| F-MP-13 (novo) | **Luminaris fixa preço do adicional e percentual por módulo** no aceite, com a versão do contrato; mudança só por aditivo, no ciclo seguinte | E5/E6 |
| F-MP-14 (novo) | **mesma VPS do Luminaris** (contra a recomendação "VPS separada") | E4 impõe teto de CPU/memória/disco/processos por contêiner e reserva para o Luminaris |

**Leitura do agente (decisão §2):** confirmada pelo dono nas 5 linhas.

**O que continua no contador/advogado:** cláusulas do contrato de cessão (separar cessão de manutenção, aditivo por
versão, MP-8 como condição — relatório §6), e as perguntas do relatório §6 que valem para PJ (Anexo do Simples do dev,
amortização no Lucro Real). Isso não trava E0–E5; trava a ativação do repasse em produção (E6).
