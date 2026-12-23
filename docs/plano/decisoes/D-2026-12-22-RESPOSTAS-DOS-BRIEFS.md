---
id: "D-2026-12-22-RESPOSTAS-DOS-BRIEFS"
tipo: "decisao"
dominio: "financeiro"
titulo: "Respostas do dono aos forks dos BRIEFs das ondas 1 e 2: login, segundo fator, planilha, estoque com valor, pacote e venda parcelada"
estado: "decided"
autorizacao: "dono, chat, 2026-12-22, cinco questionários no mesmo dia; as falas estão literais no corpo. Não é executa: nenhum código"
atualizado: "2026-12-22"
---
# D-2026-12-22-RESPOSTAS-DOS-BRIEFS — respostas aos forks dos BRIEFs das ondas 1 e 2

**Estado:** `decided`  
**Autorização:** dono, chat, 2026-12-22. Não é "executa": nenhum código.  
**Depende de:** [[D-2026-12-22-LIDER-DE-MERCADO]], [[D-2026-12-22-VENDA-RECEBIVEL-FORKS]]

Entre aspas, a fala ou a opção que o dono marcou. O efeito de cada resposta está no BRIEF citado.

## Login

| Fork | Resposta | O que vale |
|---|---|---|
| F-SS-1, F-SS-2 (cookie, `BE-INCR-FIX-AUTH-CONTA-19`) | "Aceitar as duas (Recomendado)" | Cookie `Strict` com conferência de origem; depois da troca, só o cookie abre a sessão. Integração futura terá chave própria |
| F-2F-2 (quem libera o funcionário) | "Dono do salão e Luminaris (Recomendado)" | O dono libera só os próprios funcionários, com a senha dele e registro. A Luminaris também |
| F-2F-4 (recuperação) | "Código igual carteira crypto" | Leitura da sessão: frase de 12 palavras, mostrada uma vez. Diferença declarada: depois de usada, é trocada |
| F-2F-5 (dono sem aparelho e sem frase) | "A equipe libera (Recomendado)" e "Vídeo, documento e 24h agora, depois reconhecimento facial" | Vídeo com documento conferido com o CNPJ da conta; libera 24 h depois, com aviso aos contatos cadastrados. Reconhecimento facial é outra entrega (`L-20261222-145903-afd5`) |

## Importação por planilha (`BE-INCR-IMPORTACAO-PLANILHA`)

| Fork | Resposta | O que vale |
|---|---|---|
| F-IP-2, F-IP-3 | "Desfazer sempre e apagar cedo (Recomendado)" | Desfaz sem prazo; o que foi usado ou editado fica e sai listado. Arquivo apagado ao confirmar, ou em 7 dias sem confirmar; dado pessoal da prévia sai em 30 dias |
| F-IP-5 | "Sim, opcional (Recomendado)" | E-mail do cliente deixa de ser obrigatório na tela e na planilha; preenchido, não repete |

## Estoque com valor (BRIEF em reescrita)

| Fork | Resposta | O que vale |
|---|---|---|
| F-EV-1 | "Pesquise, mas acho que tem que lançar como custo não?" e, depois da pesquisa, "Lançar no estoque (Recomendado)" | A entrada inicial é ativo, pelo custo de aquisição (Lei 6.404/1976, art. 183, II), contra conta provisória de abertura. Vira custo na venda. Não conta em dobro com o balanço de abertura importado |
| F-EV-6 | "Barrar entrada e saída (Recomendado)" | Produto de venda não muda de quantidade à mão, na tela nem na API. Uso interno segue à mão |

## Pacote (BRIEF próprio) e venda parcelada (`BE-INCR-VENDA-PARCELADA`)

| Fork | Resposta | O que vale |
|---|---|---|
| F-E1D-10 | "Volta ao pacote (Recomendado)" | Serviço pago com saldo e devolvido: o valor volta ao saldo do pacote |
| F-E1D-11 | "Aqui depende da lei do consumidor", "Pesquise o preço por pacote, não só a lei que deve devolver o preço" e, depois da pesquisa, "O que foi baixado do saldo (Recomendado)" | Pacote não pago e usado em parte: cancela na hora; o cliente deve a soma do que foi baixado do saldo, como conta a receber, sem multa |
| F-VP-1 | "Cada parcela transfere (Recomendado)" | A venda lança como hoje; cada parcela passa o seu valor de `1.1.2.01` para `1.1.2.03` |
| Pacote por sessões (`L-20261222-145541-6cf6`) | "Sim, na onda 2 (Recomendado)" | Autoriza o **planejamento**, depois da devolução e da venda parcelada. A sessão vale o preço do pacote dividido pelo número de sessões. O pacote em reais continua |

## 11º questionário: entrega, estorno, comissão e cartão

| Fork | Resposta | O que vale |
|---|---|---|
| F-RS-1 (`BE-INCR-RECUPERAR-SENHA`) | "Equipe gera link, depois vamos adicionar auth por 2 fatores" (texto livre) | Até existir a tela de funcionários, a equipe gera o link de uso único a pedido do dono do salão, com registro. Leitura da sessão: o "depois" é o segundo fator do #1746, que já cobre o funcionário |
| F-EX-1 (`BE-INCR-EXPORT-RELATORIOS`) | "Guardar para sempre" | O arquivo gerado não é apagado. A recomendação era apagar em 30 dias; o dono viu o custo de disco e escolheu guardar |
| F-EC-1 (`BE-INCR-EMAIL-CONECTORES`) | "Sim, um por queda (Recomendado)" | Caixa do salão caiu: um e-mail ao dono pela caixa da Luminaris, por queda |
| F-EP-1 (`BE-INCR-ESTORNO-PAGAMENTO`) | "Só a perda espera (Recomendado)" | Abertura e ganho da contestação lançam sozinhos; a perda, que reabre a cobrança, espera uma pessoa |
| F-CM-3 (`BE-INCR-COMISSAO-FUNCIONARIO`) | "Por parcela, com opção (Recomendado)" | Venda a prazo: comissão na proporção do recebido (CLT, art. 466, § 1º), com a opção "inteira no mês da venda" por unidade |
| F-CM-2 (mesmo BRIEF) | "Anular só o engano (Recomendado)" | Venda lançada por engano, com motivo e no mesmo mês, anula a comissão. No resto ela fica (TST, Tema 65) |
| F-PM-1, F-CM-1, F-CA-1 | "Aceitar as 3 (Recomendado)" | Contas fixas no pagamento da venda; comissão em tabela própria com trava no banco e cópia na tela atual; contestação de cartão sempre pela conta do cartão, baixada pela agenda |
| 3ª rodada de revisão do #1746 | "Liberar a 3ª (Recomendado)" | Exceção só para aquele PR; o limite de 2 rodadas continua |

O F-EP-1 tem precedente: em 10/09 o dono recusou baixa automática no contas a receber (resposta 20). O F-CM-2 é leitura da
sessão, não texto de lei; a pergunta disse isso.

## O que a pesquisa mudou nas perguntas

- **"Recusar o cancelamento até receber" saiu das opções do F-E1D-11.** Prender a saída ao pagamento do pacote inteiro tende a ser
  desvantagem exagerada (CDC, arts. 39, V, e 51, IV; `inferido`, o Código não cita pacote de serviço). O prestador tem direito ao que já
  prestou (Código Civil, arts. 603 e 884). O dossiê vai no PR do BRIEF do pacote.
- **O pacote de hoje é saldo em reais**, não contagem de sessões: a venda credita o total e cada uso baixa o preço cobrado no dia
  (`SalePackageSoldBridge.ts:69-105`). O valor usado já está gravado.
- **O ERPNext recusa conta de resultado em entrada de abertura de estoque** (`frappe/erpnext@d227589`, `stock_entry.py:1152-1158`).

## Ainda com o contador ou o advogado

- Contador: natureza e código da conta provisória de abertura; conta da sobra de contagem; perda sem laudo.
- Advogado: cobrança pelo preço avulso ou multa quando o contrato disser; sessão usada em venda desfeita em 7 dias (CDC, art. 49); saldo
  pago de pacote vencido.
