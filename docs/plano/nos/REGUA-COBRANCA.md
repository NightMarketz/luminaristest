---
id: "REGUA-COBRANCA"
tipo: "regua-f"
dominio: "financeiro"
titulo: "Régua de cobrança: passos por dias de atraso, multa e juros no recebimento, 2ª via e baixa por perda com o histórico da cobrança"
estado: "planned"
estado_detalhe: "22/12: BRIEF escrito (`BE-INCR-REGUA-COBRANCA`, parte avisar: 32 itens em 7 PRs, 38 critérios), sem fork novo. O nó foi cortado em dois BRIEFs: falta o `BE-INCR-REGUA-MORA-PERDA` (multa e juros no recibo, 2ª via emitida pelo passo e baixa por perda; lacuna L-20261222-181117-1b52). O WhatsApp (RC-PR-6) espera o código do BOTADMIN-SYNC e uma porta nova no BotAdmin. Sem `executa`, sem código"
depende_de: ["[[D-2026-12-22-VENDA-RECEBIVEL-FORKS]]", "[[VENDA-PARCELADA]]", "[[ESTORNO-PAGAMENTO]]", "[[EMAIL-CONECTORES]]", "[[BOTADMIN-SYNC]]"]
autorizacao: "dono, chat, 2026-12-22, questionário: \"Aceitar as recomendações, com reconferência (Recomendado)\" e \"Plano agora, código depois (Recomendado)\" (D-2026-12-22-LIDER-DE-MERCADO, #1731, Q11 (a): a régua vem depois do estorno). Ratifica F-VR-13 e F-VR-14; F-VR-12 respondido no mesmo dia, por questionário: \"E-Mail e Whatsapp\". Cobre só documento: esta nota e o BRIEF. Não há executa: nenhum código"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
write_set: ["server/src/features/accounting/dtos/CollectionDto.ts", "server/src/features/accounting/domain/collection/**", "server/src/features/accounting/models/Collection.model.ts", "server/src/features/accounting/repositories/Collection*Repository.ts", "server/src/features/accounting/policies/CollectionAccessPolicy.ts", "server/src/features/accounting/services/Collection*.ts", "server/src/features/accounting/public/collection.ts", "server/src/features/accounting/controllers/CollectionController.ts", "server/src/features/accounting/__tests__/collection/**", "server/src/features/email/templates/collection_*.ts", "server/src/features/email/services/EmailDeliveryService.ts", "server/src/jobs/CollectionScheduler.ts", "server/src/routes/collection.ts", "server/prisma/migrations/**", "my-app/pages/accounting/collection.tsx", "my-app/features/accounting/components/collection/**", "my-app/lib/services/collection.service.ts", "my-app/features/accounting/components/AccountsReceivablePanel.tsx", "my-app/public/locales/*/accounting.json", "my-app/__tests__/accounting/collection/**"]
registros: ["server/prisma/schema.prisma", "server/src/lib/factory.ts", "server/src/routes/index.ts", "server/src/routes/docs.paths.ts", "server/src/server.ts", "server/src/middleware/tenantMemberGate.ts", "server/src/features/accounting/domain/audit/auditCanonical.ts", "server/src/lib/logEvents.ts", "server/src/config/env.ts"]
perfil_previsto: "opus-medio"
perfil_evidencia: "BRIEF da parte avisar pronto: agendador idempotente com retomada por cursor, releitura do título na transação do envio, dois canais, 4 tabelas, nenhum lançamento. Revisor obrigatório em todos os PRs (dinheiro, lei e envio para fora). A parte de mora e perda segue precisa-de-planejamento até o segundo BRIEF"
---
# REGUA-COBRANCA — cobrar o título vencido e fechar o ciclo

**Estado:** `planned` — 22/12: BRIEF escrito (`BE-INCR-REGUA-COBRANCA`, parte avisar: 32 itens em 7 PRs, 38 critérios), sem fork novo. O nó foi cortado em dois BRIEFs: falta o `BE-INCR-REGUA-MORA-PERDA` (multa e juros no recibo, 2ª via emitida pelo passo e baixa por perda; lacuna L-20261222-181117-1b52). O WhatsApp (RC-PR-6) espera o código do BOTADMIN-SYNC e uma porta nova no BotAdmin. Sem `executa`, sem código  
**Autorização:** dono, chat, 22/12/2026 (campo `autorizacao`). Cobre esta nota e o BRIEF. **Não há `executa`.**  
**Depende de:** [[D-2026-12-22-VENDA-RECEBIVEL-FORKS]]; [[VENDA-PARCELADA]] (o título da venda); [[ESTORNO-PAGAMENTO]] (vem antes: Q11 (a) com a troca); [[EMAIL-CONECTORES]] (canal de e-mail, F-VR-12); [[BOTADMIN-SYNC]] (canal de WhatsApp, F-VR-12)  
**Desbloqueia:** a prova de "cobrança administrativa mantida" da baixa por perda no Lucro Real  
**PRs:** —  
**Régua:** régua F, seção F2 (Q10 (a), 22/12). Quarto dos quatro nós.

## Docs

- [[D-2026-12-22-VENDA-RECEBIVEL-FORKS]] — a cédula, com a resposta literal do F-VR-12
- [`PRE-ADR-VENDA-RECEBIVEL`](../../adr/PRE-ADR-VENDA-RECEBIVEL.md) — §7 (desenho e lançamentos), §10, §10.1, §11
- [[D-2026-12-19-EMAIL-TRES-LIGACOES]] — o e-mail sai pela caixa do cliente por OAuth
- [[D-2026-12-03-BOTADMIN-AGENDA]] — o WhatsApp do cliente é do BotAdmin
- BRIEF (parte avisar): [`BE-INCR-REGUA-COBRANCA`](../../accounting/BE-INCR-REGUA-COBRANCA-brief.md)
- BRIEF (mora, 2ª via e perda): ainda não existe (`BE-INCR-REGUA-MORA-PERDA`)

## O que é

Uma política de cobrança com passos por dias de atraso. Cada passo gera um evento por título (aviso, tarefa para uma
pessoa, 2ª via). No recebimento em atraso entram multa e juros. No fim do ciclo, o título sem solução é baixado como
perda, e o histórico dos passos serve de prova da cobrança.

## Forks que valem aqui

| Fork | Decisão | O que o BRIEF herda |
|---|---|---|
| F-VR-12 | e-mail e WhatsApp ("E-Mail e Whatsapp") | e-mail pelo [[EMAIL-CONECTORES]] (OAuth); WhatsApp pelo BotAdmin, nunca nativo; tarefa manual quando o cliente não tem canal |
| F-VR-13 (a) | multa e juros reconhecidos no recebimento, sem provisão | reusar as classes de encargo da baixa bancária (`JUROS_MORA`, `MULTA_MORA` → `3.5.1`, `3.5.2`; `BankSettlement.model.ts:61-65, 110-112`); em 2027 a mora recebida entra na receita bruta do Simples, com alerta |
| F-VR-14 (a) | baixa por perda na régua (`ar.writeoff`), com gate no Lucro Real (Lei 9.430, art. 9º §7º) | conta nova **`4.8 Perdas com Créditos de Clientes`** |

## O que o BRIEF tem de cobrir

1. **Colisão da conta `4.8`.** O PRE-ADR propunha `4.5`, que é "Tributos sobre o Lucro" nos kits
   (`sectorKits/domain/kits/_shared/conteudoFiscalCanonico.ts:79`). `4.6` e `4.7` estão ocupadas
   (`ChartOfAccountsFixture.ts:127, 131`). `4.8` só aparece em fixture de teste (verificado, grep em `server/src`). Antes
   de fixar o código, confira os kits e as contas que um tenant já criou.
2. A 2ª via usa a tela de cobrança do F5, que já existe (`my-app/features/accounting/components/ChargeReceivableModal.tsx`).
3. O teto de multa: concilie o `lateFeeBps ≤ 200` do PRE-ADR §7 com o F-CNAB-8 (b), que não põe teto no boleto.
4. O job da régua repetido não manda o mesmo passo duas vezes (um evento por título, versão da política e passo).

**Situação em 22/12:** o item 4 e o teto de multa do item 3 estão no `BE-INCR-REGUA-COBRANCA` (texto do aviso, teto de
2% para todos). Os itens 1 e 2 (conta `4.8` e 2ª via) e o lançamento da multa e dos juros passam ao segundo BRIEF. A
conta `4.8` nasce no PR-0 do estorno (`origin/dev/brief-estorno-pagamento`).

## O que o F-VR-12 pede ao BRIEF (dono, 22/12)

Resposta escrita pelo dono: "E-Mail e Whatsapp".

1. **O envio pelo BotAdmin é peça nova.** [[BOTADMIN-SYNC]] não tem porta de envio de mensagem: o
   `PRE-ADR-INTEGRA-BOTADMIN` põe "campanhas" e "conciliação de pagamento pelo WhatsApp" fora (§4), e o BRIEF
   `BE-INCR-BOTADMIN-SYNC` só troca agenda e cadastro. Verificado por busca de "mensagem", "whatsapp" e "envio" nos três
   documentos; o código do BotAdmin não foi lido. O BRIEF da régua tem de trazer o contrato do pedido de envio
   (quem chama, autenticação, repetição, retorno de entregue ou falhou) e o pedido ao time do BotAdmin.
2. O servidor ainda não envia e-mail (`docs/plano/nos/EMAIL-CONECTORES.md:20`). Contas além do Gmail da empresa dependem
   da resposta do advogado a L-EMAIL-1.
3. Escolhas de rotina da sessão coordenadora, a confirmar no BRIEF (inferido): o nó só fecha com os dois canais; o BRIEF
   corta em fatias para o e-mail não esperar o WhatsApp; a tarefa manual continua como saída quando o cliente não tem
   canal.
4. Mensagem de cobrança a pessoa física por WhatsApp: a base legal e o texto do aviso não foram pesquisados. Entra como
   pendência de validação do BRIEF, não como item decidido.

## Pendências externas (PRE-ADR §11)

- P-VR-1 (advogado): multa acima de 2% em parcela sem juros.
- P-VR-2 (advogado e contador): teto dos juros de mora com pessoa física; competência ou recebimento.
- P-VR-8 (contador): natureza e referencial da conta `4.8`.

## Fora deste nó

WhatsApp nativo do Luminaris (o envio é sempre pelo BotAdmin); compensação com o que o salão deve ao parceiro (`TESOURARIA`).
