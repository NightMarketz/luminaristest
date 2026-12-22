# Pedido ao contador — ISS quando o salão devolve o dinheiro de um serviço já prestado

> 22/12/2026. Só levantamento: nenhum código mudou. Nasce do fork **F-E1D-7 (a)**, ratificado pelo dono em 22/12/2026
> ("Serviço já prestado: segue como hoje, com pergunta ao contador sobre o ISS."), no
> questionário [`BE-INCR-E1-DEVOLUCAO-PACOTE-brief.md`](BE-INCR-E1-DEVOLUCAO-PACOTE-brief.md) (Q7).
> Enquanto não houver resposta, o sistema segue como hoje.

## O que o sistema faz hoje

Quando o operador devolve uma venda de serviço já prestado, o sistema lança a devolução de venda (D 3.2 / C `1.1.2.01`)
e grava uma linha negativa `DEVOLUCAO` no controle de receita fiscal do mês da devolução
(`server/src/features/accounting/services/bridges/SaleReversalBridge.ts:168-170`). A NFS-e emitida não é cancelada:
fica um aviso de "venda devolvida com nota viva"
(`server/src/features/accounting/services/FiscalDocumentEmissionService.ts:670-671`).

## O que foi lido

| Ponto | Norma | O que diz |
|---|---|---|
| Fato gerador do ISS | LC 116/2003 art. 1º ([D01] do dossiê) | é a prestação do serviço |
| Base do ISS | LC 116/2003 art. 7º ([D01]); Dec. municipal de São Paulo 53.151/2012 art. 17 ([D06]) | o preço do serviço, "sem nenhuma dedução", salvo desconto ou abatimento dado sem condição |
| Cancelar NFS-e em São Paulo | Dec. 53.151/2012 art. 94, §§ 1º e 2º ([D06]) | o emitente cancela pelo sistema antes de pagar o imposto; depois, por processo administrativo ou pelo sistema, "na forma e condições" da Secretaria (§ 1º). O prestador **não pode** cancelar nem substituir NFS-e "recebidas e aceitas pelo responsável tributário" (§ 2º) |
| IBS/CBS | Dec. 12.955/2026 art. 57 § 1º ([D05]) | desfazer depois do fornecimento é "devolução" |

Dossiê: [`pesquisas-legais/e1-devolucao-pacote/relatorio.md`](../../pesquisas-legais/e1-devolucao-pacote/relatorio.md).
**Não achei** norma que diga se devolver o dinheiro de um serviço que foi prestado permite cancelar a nota ou tirar o
valor da base do ISS. As instruções da Secretaria da Fazenda de São Paulo que regulam o art. 94 não foram lidas.

## Perguntas ao contador

> **1. Serviço prestado, nota emitida, dinheiro devolvido ao cliente (São Paulo).** O cliente fez o serviço, a NFS-e
> saiu, e dias depois o salão devolve o valor inteiro (por reclamação, por exemplo). O serviço não é "desfeito".
>
> a) A NFS-e pode ser cancelada nesse caso? Por qual dispositivo, e até quando (antes e depois de pagar o ISS)?
> b) Se não pode: o valor devolvido reduz a base do ISS do mês da devolução, ou o ISS daquele serviço fica devido?
> c) No Simples Nacional, a devolução reduz a receita do mês em que a devolução foi **registrada** (é o que o sistema
>    faz hoje: usa o dia da devolução, mesmo que o dinheiro ainda não tenha voltado ao cliente), só quando o dinheiro
>    volta, ou só com a nota cancelada?
>
> **2. Pacote com nota emitida na venda, usado em parte.** O salão emitiu a NFS-e de R$ 100,00 na venda do pacote.
> O cliente usou R$ 40,00 e pediu de volta os R$ 60,00 que não usou. É preciso cancelar a nota e emitir outra de
> R$ 40,00, ou há outro procedimento?

**O que muda com a resposta:**

- 1 (a) "pode cancelar": o sistema passa a pedir o cancelamento da nota na devolução de serviço (hoje só avisa).
- 1 (b) "o ISS fica devido": a linha negativa `DEVOLUCAO` deixa de reduzir a base do ISS; ela continuaria valendo só
  para o resultado contábil.
- 1 (c): diz se a redução no Simples usa o dia do registro (como hoje), espera o reembolso ou espera o cancelamento
  da nota. O reembolso em si é de outro nó (`ESTORNO-PAGAMENTO`), então hoje o sistema não sabe o dia em que o
  dinheiro voltou.
- 2: diz o que o sistema faz com a nota do pacote devolvido em parte. Hoje, nesse caso, ele não grava linha fiscal e
  deixaria o aviso de nota viva (desenho do BRIEF do pacote, ainda fora do repositório).

**Leitura mais segura enquanto não há resposta:** o ISS do serviço prestado fica devido (a prestação aconteceu e a
base não admite dedução). Isso é mais conservador do que o sistema faz hoje no controle fiscal.

## Resposta do contador

Ainda não há.
