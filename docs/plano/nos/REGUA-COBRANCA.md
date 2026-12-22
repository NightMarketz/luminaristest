---
id: "REGUA-COBRANCA"
tipo: "regua-f"
dominio: "financeiro"
titulo: "Régua de cobrança: passos por dias de atraso, multa e juros no recebimento, 2ª via e baixa por perda com o histórico da cobrança"
estado: "planned"
estado_detalhe: "22/12: nó aberto com o PRE-ADR Accepted. F-VR-13 e F-VR-14 ratificados; F-VR-12 (canal) PENDENTE com o dono. Sem BRIEF, sem `executa`, sem código"
depende_de: ["[[D-2026-12-22-VENDA-RECEBIVEL-FORKS]]", "[[VENDA-PARCELADA]]", "[[ESTORNO-PAGAMENTO]]", "[[EMAIL-CONECTORES]]?"]
autorizacao: "dono, chat, 2026-12-22, questionário: \"Aceitar as recomendações, com reconferência (Recomendado)\" e \"Plano agora, código depois (Recomendado)\" (D-2026-12-22-LIDER-DE-MERCADO, #1731, Q11 (a): a régua vem depois do estorno). Ratifica F-VR-13 e F-VR-14 e cobre só documento: esta nota e o BRIEF. F-VR-12 não está ratificado. Não há executa: nenhum código"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
perfil_previsto: "precisa-de-planejamento"
perfil_evidencia: "sem BRIEF, com o F-VR-12 pendente e P-VR-1 e P-VR-2 abertas com advogado e contador. Depois deles, previsão opus-medio: job agendado idempotente, lançamento de baixa por perda em conta nova e gate fiscal no Lucro Real; revisor obrigatório (dinheiro e lei)"
---
# REGUA-COBRANCA — cobrar o título vencido e fechar o ciclo

**Estado:** `planned` — 22/12: nó aberto com o PRE-ADR Accepted. F-VR-13 e F-VR-14 ratificados; F-VR-12 (canal) PENDENTE com o dono. Sem BRIEF, sem `executa`, sem código  
**Autorização:** dono, chat, 22/12/2026 (campo `autorizacao`). Cobre esta nota e o BRIEF. **Não há `executa`.**  
**Depende de:** [[D-2026-12-22-VENDA-RECEBIVEL-FORKS]]; [[VENDA-PARCELADA]] (o título da venda); [[ESTORNO-PAGAMENTO]] (vem antes: Q11 (a) com a troca); [[EMAIL-CONECTORES]] (pontilhada: só se o F-VR-12 mantiver o e-mail)  
**Desbloqueia:** a prova de "cobrança administrativa mantida" da baixa por perda no Lucro Real  
**PRs:** —  
**Régua:** régua F, seção F2 (Q10 (a), 22/12). Quarto dos quatro nós.

## Docs

- [[D-2026-12-22-VENDA-RECEBIVEL-FORKS]] — a cédula, com a pergunta do F-VR-12
- [`PRE-ADR-VENDA-RECEBIVEL`](../../adr/PRE-ADR-VENDA-RECEBIVEL.md) — §7 (desenho e lançamentos), §10, §10.1, §11
- [[D-2026-12-19-EMAIL-TRES-LIGACOES]] — o e-mail sai pela caixa do cliente por OAuth
- BRIEF: ainda não existe

## O que é

Uma política de cobrança com passos por dias de atraso. Cada passo gera um evento por título (aviso, tarefa para uma
pessoa, 2ª via). No recebimento em atraso entram multa e juros. No fim do ciclo, o título sem solução é baixado como
perda, e o histórico dos passos serve de prova da cobrança.

## Forks que valem aqui

| Fork | Decisão | O que o BRIEF herda |
|---|---|---|
| **F-VR-12** | **PENDENTE — volta ao dono** | recomendada: e-mail e tarefa manual, sem WhatsApp próprio; o canal de e-mail passou a ser o [[EMAIL-CONECTORES]] |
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

## O que espera o dono

**F-VR-12.** Por onde a régua avisa o cliente na v1? Opções e recomendação (a) na cédula. O servidor ainda não envia
e-mail (`docs/plano/nos/EMAIL-CONECTORES.md:20`). Resposta: **PENDENTE**.

## Pendências externas (PRE-ADR §11)

- P-VR-1 (advogado): multa acima de 2% em parcela sem juros.
- P-VR-2 (advogado e contador): teto dos juros de mora com pessoa física; competência ou recebimento.
- P-VR-8 (contador): natureza e referencial da conta `4.8`.

## Fora deste nó

WhatsApp próprio do Luminaris; compensação com o que o salão deve ao parceiro (`TESOURARIA`).
