---
id: "D-2026-12-12-MODULOS-DE-PARCEIROS"
tipo: "decisao"
dominio: "plataforma"
titulo: "Módulos de parceiros certificados: borda isolada, adicional na assinatura, repasse por fatura paga"
estado: "decided"
autorizacao: "dono, chat, 2026-12-12 (sessão 'custom-systems-level'): lista de decisões citada no §1; 'pode já desenhar' cobre o desenho (PRE-ADR), não código · dono, questionário, 2026-12-12: F-MP-1..14 ratificados e leitura do §2 confirmada (§4); código só com executa por fase"
atualizado: "2026-12-12"
---
# D-2026-12-12-MODULOS-DE-PARCEIROS

**Estado:** `decided`. §1 é o que o dono disse; a leitura do agente (§2) foi **confirmada** pelo dono em 12/12; os forks do
[PRE-ADR-MODULOS-DE-PARCEIROS](../../adr/PRE-ADR-MODULOS-DE-PARCEIROS.md) foram ratificados no mesmo dia (§4). Nó:
[[MODULOS-DE-PARCEIROS]].

**Emenda:** F-BV-6 de [D-2026-10-21-CHAT-C-FORKS](D-2026-10-21-CHAT-C-FORKS.md) ("só o dono publica até o P5") passa a
admitir **dev certificado**, que submete e é avaliado pela Luminaris. O resto da D-2026-10-21 não muda.

## 1. O que o dono decidiu (texto do chat, 12/12)

| # | Decisão | Cédula |
|---|---|---|
| MP-1 | Quem constrói módulo custom é **só dev certificado**. O dev submete código no padrão Luminaris; a Luminaris avalia; se passar, vira módulo custom que o assinante pode selecionar. | "Com certeza será só dev certificado" · "o dev submete o código que tem nosso padrão e nós vamos avaliar se está de acordo, se passar, vira módulo custom" |
| MP-2 | Além do dev, a **empresa define telas custom pela construção com IA**. | "teríamos as duas opções com dev construindo e empresa definindo telas custom pela construção com ia" |
| MP-3 | Cobrança em **assinatura pelo Asaas**; **Stripe** quando virar internacional. Desenhar já; vem depois. | "Isso vem depois pode já desenhar que vai ser em assinatura pelo asaas e stripe quando virar internacional" |
| MP-4 | **Cada módulo é extra na base**, cobrado como adicional. | "Cada módulo é extra na base. E cobrando como adicional" |
| MP-5 | **Repasse sempre depois de fatura paga.** O dev ganha uma porcentagem da assinatura do usuário que usa o módulo. | "Repasse sempre depois de fatura paga" |
| MP-6 | A regra de merge/publicação de módulo de parceiro entra **bem depois**; módulo custom é **borda**. | "Essa regra entra bem depois a de tabela de quem Mergeia, até pq módulo custom vai ser considerado borda" |
| MP-7 | Junto com o código, **infraestrutura de autoheal**; com muitos bugs, **alerta e sai do ar**. | "Tem que ter junto com o código uma infraestrutura de autoheal e se tiver muitos bugs é alertado e sai do ar" |
| MP-8 | Dev que **não atualiza** o módulo **perde direito** se o módulo ficar **sem usuários por longo período**. | "Dev que não atualiza módulo vai perder direito caso não tenha usuários por um longo período" |
| MP-9 | O dev recebe um **kit de parceiro** (não o monorepo). | "Kit de parceiro" |
| MP-10 | O módulo é **borda que se comunica com o Luminaris, isolada** — também para facilitar a manutenção. | "Vamos considerar o módulo como borda que se comunica com o Luminaris, mas vai ser isolado" |
| MP-11 | O dev é dono do código até aplicar; **ao aplicar, cede todos os direitos** à Luminaris, que **paga de acordo com o uso**. | "O dono do código é o dev, ao aplicar pra Luminaris ele cede todos os direitos e pagamos de acordo com uso" |
| MP-12 | Dev que trata dado do cliente **tem responsabilidade**; recomendação do dono: **telas agnósticas**. | "Quando o dev trata dados do cliente ele tem que ter responsabilidade. Recomendo a telas que sejam agnosticas" |

## 2. Leitura do agente — CONFIRMADA pelo dono (questionário, 12/12: "Confirmo as 5")

- **MP-8 × MP-11:** com cessão total, o código já é da Luminaris; o "direito" que se perde é o **direito à remuneração**
  (e o módulo sai do catálogo para novos assinantes). Quem já usa segue até migrar.
- **MP-10 × MP-1:** "isolado" substitui o desenho anterior de código **dentro** do monorepo. O módulo roda em processo
  próprio e só fala com o Luminaris por API com escopo; nunca acessa o banco, o razão ou o fiscal.
- **MP-12:** "tela agnóstica" = tela **declarativa** (especificação de blocos ligada a tabelas), renderizada pelo front do
  Luminaris. O código do dev não roda no navegador do assinante e não recebe dado que a tela não pediu.
- **MP-4 × MP-5:** o percentual incide sobre o **valor do adicional** daquele módulo, não sobre a mensalidade base.
- **MP-4, alcance (dono, 12/12/2026, F-MP-29 a do BRIEF):** "cada módulo" é **módulo de parceiro**; todo o núcleo
  (`MODULE_REGISTRY`) é incluso no plano padrão.
- **MP-11:** a modalidade fiscal do repasse foi pesquisada (dossiê `pesquisas-legais/repasse-dev-modulo-parceiro/`) e
  decidida no F-MP-7 (§4: só PJ); o contrato de cessão e os termos de responsabilidade por dado pessoal (MP-12) são insumo
  externo.

## 3. O que não muda

- Contabilidade, fiscal, arquétipos e pontes contábeis seguem **só da Luminaris** (T10; módulo contábil imutável).
- Contrato §2.1: nada de terceiro roda dentro do motor DynamicTable nem do motor de plugins.
- Go-live em 2027: a ordem de execução sai do PRE-ADR e exige `executa` por PR.

## 4. Ratificação dos forks do PRE-ADR (dono, questionário, 12/12/2026)

Pergunta e resposta como foram feitas (resumo da pergunta; a resposta é o rótulo escolhido).

| Fork | Pergunta | Resposta |
|---|---|---|
| F-MP-1 | Onde roda o código do dev certificado? | "(a) Contêiner nosso (Recomendado)" |
| F-MP-2 | Números iniciais do autoheal | "(a) Proposta inicial (Recomendado)" — reinício 3× em 10 min; alerta > 2%/1 h; fora do ar > 10%/1 h ou 3 alertas/7 dias |
| F-MP-3 | Escopo de acesso a dado pessoal | "(a) Tabela + campo (Recomendado)" |
| F-MP-4 | Tela do módulo do parceiro | "(a) Só declarativa (Recomendado)" |
| F-MP-5 | Base do percentual do dev | "(a) Líquido da taxa (Recomendado)" |
| F-MP-6 | Estorno depois do repasse apurado | "(a) Compensa + carência (Recomendado)" |
| F-MP-7 | Quem o dev pode ser para receber | **"(b) Só PJ"** (contra a recomendação "PF e PJ, sem MEI") |
| F-MP-7 (detalhe) | "Só PJ" inclui optante do Simples? | "PJ Simples + regular (Recomendado)" — MEI fora |
| F-MP-8 | Prazo da perda de direito | "(a) 6 meses + aviso em 3 (Recomendado)" |
| F-MP-9 | Ordem de execução | "(a) Incremental E0..E6 (Recomendado)" — um nó, `executa` por fase |
| F-MP-10 | E0: fonte da verdade da fatura | "Fatura nossa com linhas (Recomendado)" — cobrança avulsa no provedor por fatura |
| F-MP-11 | E0: fatura vencida e não paga | "Aviso → só leitura em 15d (Recomendado)" |
| F-MP-12 | E6: módulo instalado no meio do ciclo | "Proporcional na próxima (Recomendado)" |
| F-MP-13 | E5/E6: quem define preço do adicional e percentual | "Luminaris por módulo (Recomendado)" |
| F-MP-14 | E4: onde ficam os contêineres | **"Mesma VPS do Luminaris"** (contra a recomendação "VPS separada") |
| Leitura §2 | Confirma as 5 leituras? | "Confirmo as 5 (Recomendado)" |

Efeito do F-MP-7 (b): o repasse vai só a PJ; o parceiro sem CNPJ não completa o cadastro de recebimento. Some do
desenho a retenção de IRRF progressivo e o R-4010 que o PF exigiria.

Efeito do F-MP-14: os contêineres dividem a máquina com o Luminaris, então o E4 tem de impor teto de CPU, memória,
disco e processos por contêiner e reservar recurso para o Luminaris; o BRIEF põe os números no DoR do E4.
