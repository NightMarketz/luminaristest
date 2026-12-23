---
id: "D-2026-12-22-DINHEIRO-FORKS"
tipo: "decisao"
dominio: "financeiro"
titulo: "Dinheiro — os 5 forks (F-DN-1..5) do PRE-ADR-DINHEIRO ratificados na recomendação; a cota do profissional-parceiro é separada já na venda e ganha nó próprio"
estado: "decided"
autorizacao: "dono, chat, 2026-12-22, questionário: \"Já na venda (Recomendado)\" (F-DN-2) e \"Aceitar as 5 (Recomendado)\" (F-DN-1, F-DN-3, F-DN-4 e F-DN-5; o quinto item da pergunta é o F-FA-14, de outro documento). Registro geral em D-2026-12-22-LIDER-DE-MERCADO (#1731). Não é executa: nenhum código"
atualizado: "2026-12-22"
---
# D-2026-12-22-DINHEIRO-FORKS — cédula de tesouraria, adquirente e alçada

**Estado:** `decided`  
**Autorização:** dono, chat, 2026-12-22, questionário. Não é "executa": nenhum código.  
**Depende de:** [[D-2026-12-22-LIDER-DE-MERCADO]]  
**Desbloqueia:** [[TESOURARIA]], [[CONC-ADQUIRENTE]], [[ALCADA-PAGAMENTO]], [[REPASSE-PARCEIRO]]

Os cinco forks do [`PRE-ADR-DINHEIRO`](../../adr/PRE-ADR-DINHEIRO.md) §8 estão decididos, todos na opção recomendada.
Sobra uma pergunta, ao contador, que não trava o planejamento (P-DN-1, abaixo).

## Perguntas e respostas (literais)

| Fork | Pergunta feita ao dono | Resposta | Vale |
|---|---|---|---|
| F-DN-2 | "Profissional-parceiro (Lei do Salão Parceiro). Exemplo: serviço de R$ 100 em que R$ 60 são do parceiro pelo contrato. Pelo que li no código, o balanço registra R$ 100 como receita do salão. A lei diz que a parte do parceiro não é receita do salão. Quando separar os R$ 60?" | "Já na venda (Recomendado)": "O salão registra R$ 40 de receita e R$ 60 a pagar ao parceiro. Balanço e fiscal batem todo dia. É a mudança mais delicada, porque mexe no lançamento da venda; confirmo com o contador se a dívida nasce na venda ou no recebimento." | (a) |
| F-DN-1, F-DN-3, F-DN-4, F-DN-5 | "Cinco escolhas menores, com a minha recomendação: (1) vender em dinheiro não exige caixa aberto; a conferência mostra a diferença. (2) O extrato da maquininha entra primeiro por planilha com colunas mapeadas, que serve a qualquer marca. (3) O número da transação do cartão (NSU) é opcional; sem ele, o sistema sugere e uma pessoa confirma. (4) A aprovação por valor vale para toda saída para fora da empresa: conta, adiantamento e reembolso; sangria e transferência ficam de fora. (5) Fechar dezembro sem a revisão anual assinada do contador só avisa, não impede. Aceita?" | "Aceitar as 5 (Recomendado)" | F-DN-1 (a), F-DN-3 (a), F-DN-4 (a), F-DN-5 (b) |

O item (5) da segunda pergunta é o F-FA-14, do fechamento assistido. Não é deste documento.

## Tabela

| Fork | Assunto | Opção | O que o BRIEF herda | Nó |
|---|---|---|---|---|
| F-DN-1 | venda em dinheiro e caixa aberto | (a) não exige | a sessão de caixa confere o saldo do razão; a venda não sabe de sessão | [[TESOURARIA]] |
| F-DN-2 | cota do profissional-parceiro no balanço | (a) separada já na venda | muda o lançamento do `sale.finalized` e o da devolução; o amarre fiscal acompanha; vínculo de unidade instalada é recompilado | [[REPASSE-PARCEIRO]] |
| F-DN-3 | primeiro formato do extrato da adquirente | (a) planilha com colunas mapeadas | mapeamento salvo por adquirente; o encaixe para leitor próprio fica pronto, sem leitor | [[CONC-ADQUIRENTE]] |
| F-DN-4 | NSU na venda em cartão | (a) opcional | sem NSU, sugestão por data, valor e bandeira, e confirmação de uma pessoa | [[CONC-ADQUIRENTE]] |
| F-DN-5 | o que passa pela alçada | (b) toda saída para fora da empresa | título a pagar, adiantamento a fornecedor e reembolso a cliente; sangria e transferência ficam de fora | [[ALCADA-PAGAMENTO]] |

**Respondido sem ir ao dono:** diferença de caixa e limite dela, pelo Odoo (`RESPONDIDO — D-2026-12-03-ODOO`, PRE-ADR §6.1).

## O nó que a resposta do F-DN-2 pediu

O PRE-ADR punha o repasse ao parceiro como último incremento de `TESOURARIA`. Com a opção (a), a peça muda o lançamento
da venda, que é o vínculo contábil de cada unidade. Ela ganhou nó próprio, [[REPASSE-PARCEIRO]], por três motivos:
espera a resposta do contador e a lei dos tributos retidos; mexe no mesmo arquétipo que a [[VENDA-PARCELADA]] e entra
depois dela; e o revisor precisa olhar uma coisa só. O dono confirmou o nó próprio
(chat, 22/12/2026, 9º questionário: "Aceitar as 8 (Recomendado)", item 8: "O repasse ao profissional-parceiro ganha um
item próprio no plano, porque muda o lançamento da venda.").

## Pergunta que fica aberta (ao contador)

**P-DN-1:** "A cota-parte do profissional-parceiro entra no passivo na data da venda ou só quando o cliente paga?"

- **Leitura mais segura, adotada até a resposta:** na venda, junto com a receita.
- **Se a resposta for "na venda":** nada muda.
- **Se for "no recebimento":** a venda credita uma conta de espera e um lançamento novo, na liquidação, leva o valor
  para `2.1.2.02`. Uma conta e um lançamento a mais; nenhuma entidade muda.

Fundamento e trechos: [`pesquisas-legais/pre-adr-dinheiro/relatorio.md`](../../../pesquisas-legais/pre-adr-dinheiro/relatorio.md), §§ 1 e 4.
