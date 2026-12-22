---
id: "D-2026-12-22-ESCOLHAS-DELEGADAS"
tipo: "decisao"
dominio: "produto"
titulo: "Escolhas de produto que o dono delegou à sessão na rodada do líder de mercado"
estado: "decided"
autorizacao: "dono, chat, 2026-12-22: 'Decide os outros por mim'. Só escolhas de produto e de desenho dos BRIEFs desta rodada; não autoriza código"
atualizado: "2026-12-22"
---
# D-2026-12-22-ESCOLHAS-DELEGADAS

**Estado:** `decided`  
**Autorização:** dono, chat, 22/12/2026.  
**Origem:** [[D-2026-12-22-LIDER-DE-MERCADO]]

## Fala do dono (literal)

> "Decide os outros por mim"

Veio logo depois de "Só serviço", a resposta ao F-VM-1 (saldo de pacote só paga serviço).

**Leitura da sessão:** as escolhas ainda abertas nos BRIEFs desta rodada são decididas pela sessão, com pesquisa de lei,
de ERP e de código. Nenhuma linha da tabela é fala do dono sobre o ponto, e ele pode mudar qualquer uma no `executa`.

**Não cobre:** `executa`, código, merge, deploy, apagar dado, contratar ou pagar serviço, e pergunta que é do contador ou do
advogado. Essas seguem com o comportamento seguro que o BRIEF descreve até a resposta.

## O que ficou decidido

| BRIEF | Escolha adotada |
|---|---|
| Devolução de pacote (E1) | Pacote pago e devolvido: a liquidação não é estornada, porque o dinheiro não saiu do caixa; o valor fica em `1.1.2.01` até o reembolso |
| Segundo fator | As 24 h contam da abertura, depois dos avisos; a equipe efetiva à mão; o pedido vence em 168 h e cai se alguém entrar com o código ou a frase; número trocado recebe aviso por 30 dias |
| Recuperar senha | "Pedir a todo dono" inclui as contas da equipe da Luminaris; o e-mail de trocar senha tem uma tentativa só; 40 mensagens em 24 h por instância |
| E-mail | "Enviar de novo" recomeça as 72 h de fila; "Chegou" continua disponível depois dos 7 dias; a pessoa pode bloquear um endereço à mão |
| Alertas | "Contador cadastrado" é o contato contábil da unidade; a primeira leitura já fora do limite dispara; mês até ontem não envia no dia 1º |
| Régua de cobrança | O nó só fecha com e-mail e WhatsApp; "pediu para parar" tira o envio automático e mantém a tarefa para uma pessoa; 08:00 às 18:00, sem domingo, 3 dias entre passos, 8 passos, 1 mensagem por dia; teto de 2% de multa para todo cliente |
| Multa, juros e perda | Pagamento parcial abate juros, depois multa, depois principal; o que não cobre os encargos é recusado ou a diferença é dispensada; vale a política do dia do vencimento; baixa antes do prazo no Lucro Real é recusada |
| Estoque com valor | Criar produto com estoque diferente de zero pela API também é recusado, como na tela |
| Contratos recorrentes | O salão combina cinco peças, sem criar tipo de peça; troca de plano vale no ciclo seguinte e não conta como reajuste; aumento avisa com 30 dias, e baixar o preço não tem prazo |
| Indicadores | "100% custom" é escolher fonte, campo, filtro, período e unidade, não escrever fórmula; conjunto pronto para os setores que o kit já tem; teto de 100 indicadores por conta e 24 por painel exportado |
| Rateio e fechamento | O check "rateios lançados" reprova quando há rascunho de rateio parado ou regra mensal sem execução |
| Provisões agendadas | Rascunho de agenda que não serve é marcado como "Descartado" com motivo, sem apagar; o rateio do mês usa o mesmo descarte |
| Devolução por item | Cada devolução tem lançamento próprio, com o id dela; serviço de parceiro com cota já lançada só volta com a venda inteira até existir a cota por devolução |
| Fechamento assistido | O contador ativo também fecha mês sem pendência, não só com; antes ele só reabria |
| Recuperar senha | O link e o pedido de liberação guardam a marca da conta (HMAC da senha gravada e do e-mail) e morrem quando ela muda, por qualquer caminho. "Todo dono" inclui contas de papel ADMIN que não são funcionário. A página do telefone depois do login não tem "agora não". O comando da equipe só entra depois da faixa que deixa o titular ver e cancelar. |
| Orçamento | F-OR-1 (a): a revisão no meio do ano pode mudar meses passados; a tela lista os meses alterados antes de aprovar e o evento guarda a lista |
| Fechamento: conciliação de contas | F-FA-15 (a): com contador responsável, só ele marca a conta como conferida; sem contador, o dono |
| Gorjeta | F-GJ-1 (a): venda devolvida inteira retém a gorjeta e o operador decide, com "devolver" já marcado. F-GJ-2 (a): crédito do cliente não paga gorjeta. F-GJ-3 (a): gorjeta do parceiro não abate cota negativa. F-GJ-4 (a): qualquer profissional do cadastro pode receber |
| Quatro vias | F-QV-1 → (b): chave por unidade e tipo de nota diz se a conferência espera a nota; sem escolha, vale a evidência (a unidade já emitiu daquele tipo em produção). Reversível. Molde: Odoo 20.0, `account_edi/models/account_journal.py:13-18` |
| Contingência do emissor | F-CE-2 → (b): o aviso de prazo sai pela caixa da Luminaris, com no máximo 10 das 40 mensagens por dia. (F-CE-1 não é escolha: a lei responde, Aj. SINIEF 07/05, cl. 11ª-A: número novo, e a original cancelada ou inutilizada) |
| Rateio por dimensões | F-RD-1 → (a): o rateio do mês é só de despesa, como o ADR escreve; receita se rateia na partida. F-RD-2 → (a): só mês terminado |
| Relatórios contábeis | F-RBC-1 → (a): a mesma conta pode estar em duas linhas do demonstrativo gerencial, e a tela lista as repetidas |
| Rateio no título | F-RT-1 → (a): eixo obrigatório recusa só onde uma pessoa informa o centro (lançamento manual, aprovação, título pela tela), e a marca antiga segue valendo para todos; F-RT-2 → (a): título já reconhecido não troca de centro, cancela e recria ou reclassifica por lançamento manual |
| Venda parcelada | Venda a prazo é recusada em ano de perfil `CAIXA` (só 2026, e o go-live é em 2027) |

As escolhas que nascerem nos BRIEFs ainda em escrita entram nesta tabela, no mesmo PR.
