# Auditoria de estruturas implícitas

> **Retrato de 10/11/2026.** O estado atual de cada achado é o do [CORRECOES.md](CORRECOES.md); executar qualquer correção exige autorização própria do dono.

Inventários de estruturas que o código aplica sem declarar: máquinas de estado, invariantes, bordas, efeitos externos, fontes da
verdade duplicadas, autorização e regras de domínio regulado. Método de @Katz (09/11/2026). Quem descobre não implementa: a descoberta
é só leitura, a escolha do que entra é do dono, e a implementação recebe uma lista fechada de IDs.

- Skill `estruturas-implicitas` (modos `descoberta` e `implementacao`): rascunho, fora da `main` até o dono aprovar.
- Contexto do repositório, colado nos dois prompts: [CONTEXTO.md](CONTEXTO.md).
- Este arquivo guarda o que fica fora da skill: o estado de cada tema e a triagem, que é o passo humano.

## Estado dos temas

| Execução | Tema | Prefixo | Inventário | Estado |
|---|---|---|---|---|
| A | Máquinas de estado | SM | [INVENTARIO-SM.md](INVENTARIO-SM.md) | descoberta em 2026-11-09 (68 fichas, 45 achados, todos abertos); triagem pendente |
| B | Invariantes | INV | [INVENTARIO-INV.md](INVENTARIO-INV.md) | descoberta em 2026-11-10, com complemento no mesmo dia (42 fichas, 49 achados, 14 de Correção; a lista que vale é a do item 4.1). **Cobertura ainda parcial**: parte do front e os módulos do servidor fora da contabilidade; triagem pendente |
| C | Validação + tratamento de erro | BRD | [INVENTARIO-BRD.md](INVENTARIO-BRD.md) | descoberta em 2026-11-10 (75 fichas, 65 achados), **cobertura parcial**: os 77 arquivos de DTO não foram lidos (o inventário diz se há schema, não se ele cobre o formato); controllers e `catch` contados por script; triagem pendente |
| D | Efeitos externos + grafo de eventos | EFX | [INVENTARIO-EFX.md](INVENTARIO-EFX.md) | descoberta em 2026-11-10 (20 fichas de efeito, 7 de evento, 30 achados), **cobertura parcial**: front, os 13 CLIs e o job de reconcile não foram lidos; a maior parte da evidência é de coleta não reaberta; triagem pendente |
| E | Fontes da verdade duplicadas | SOT | [INVENTARIO-SOT.md](INVENTARIO-SOT.md) | descoberta em 2026-11-10 (26 fichas, 43 achados), varredura por padrão de busca, sem leitura integral do schema; triagem pendente |
| F | Autorização e isolamento | AUT | INVENTARIO-AUT.md (fora da `main` até a correção) | descoberta em 2026-11-10; triagem pendente |
| G | Regras de domínio regulado e linhagem | REG | [INVENTARIO-REG.md](INVENTARIO-REG.md) | descoberta em 2026-11-10 (25 fichas de regra, 6 de linhagem, 30 achados), **cobertura parcial**: só parâmetros legais, IRPJ/CSLL, Simples, PIS/COFINS, IBS/CBS, retenções, ISS e documento fiscal. O resto está nas partes da tabela abaixo; triagem pendente |

O tema G foi dividido por diretório, um arquivo por parte, com faixa de ID reservada. O top 10 de cada arquivo vale só dentro da parte.

| Parte do tema G | Arquivo | IDs | Estado |
|---|---|---|---|
| Tributos e documento fiscal | [INVENTARIO-REG.md](INVENTARIO-REG.md) | REG-01 a 25, LIN-01 a 06 | 30 achados, 1 de Correção |
| Folha e DP | [INVENTARIO-REG-DP.md](INVENTARIO-REG-DP.md) | REG-101 a 132, LIN-101 a 104 | 17 achados, nenhum de Correção. O cálculo da folha está desligado (calculadoras sem consumidor fora de teste, sem tabela de folha); só o cadastro roda |
| Imobilizado, JCP, lucros e e-Lalur | [INVENTARIO-REG-IMOBILIZADO.md](INVENTARIO-REG-IMOBILIZADO.md) | REG-201 a 226, LIN-201 a 208 | 22 achados, 2 de Correção; `InterestOnEquityService` e `ProfitDistributionService` só passaram por leitores, sem linha reaberta |
| Fechamento, SPED e demonstrativos | [INVENTARIO-REG-FECHAMENTO.md](INVENTARIO-REG-FECHAMENTO.md) | REG-301 a 320, LIN-301 a 307 | 21 achados, 5 de Correção; `lib/mit.ts`, o Y600 e a origem das linhas N da ECF Real não foram lidos |
| Classificação contábil | [INVENTARIO-REG-CLASSIFICACAO.md](INVENTARIO-REG-CLASSIFICACAO.md) | REG-401 a 418, LIN-401 a 404 | 15 achados, 3 de Correção |

Em 2026-11-10 a descoberta dos sete temas está feita, toda com cobertura parcial declarada no item 1 de cada arquivo, e nenhum
achado foi triado. O próximo passo é a triagem, tema por tema.

Todos os inventários são do commit `d3cf331e7`. O ID de achado (`F-nn.n`) se repete entre temas: cite sempre com o prefixo do tema
("AUT F-01.1").

Um tema fecha quando nenhum achado está "aberto": todos viraram implementado, adiado ou bloqueado, com motivo. O método manda fechar
um tema antes de descobrir o próximo, porque a implementação muda o código e desatualiza o inventário feito antes dela. Em 2026-11-10
o dono mandou rodar a descoberta de todos os temas antes da triagem. Consequência: depois da primeira implementação, confira as
linhas citadas de um achado de outro tema antes de aprová-lo.

## Triagem

As colunas Classe e D da tabela de achados dizem o que pode ser delegado.

| Classe | D | Decisão |
|---|---|---|
| Representação | D1 ou D2 | Aprovar em lote; são as candidatas do item 3 do fechamento |
| Representação | D3 ou acima | Responder a pergunta registrada; em geral adiar |
| Correção | Qualquer | Aprovar uma a uma, depois de confirmar que o defeito é defeito |
| Produto | Qualquer | Decisão do dono; vira tarefa de produto e não entra na implementação |

Antes de aprovar, conferir:

- **Cobertura:** o que não foi varrido e por quê. Diretório importante fora da varredura pede nova execução, só nele.
- **Proporção de [INF]:** inventário com muita inferência é fraco. Rodar de novo com escopo menor antes de aprovar.
- **Questões abertas:** responder todas. Hipótese de invariante só vira ficha depois da confirmação do dono.
- **Classe suspeita:** achado de Representação cuja descrição fala em "corrigir" ou "passar a" provavelmente é Correção.

## O que não é delegado

- Achados do tema F e qualquer achado D4 ou D5: aprovar um por vez, liberar a zona proibida só naquela execução e exigir revisão
  técnica humana do diff antes do merge.
- Tema G: um achado só entra na implementação com fonte normativa preenchida, validador nomeado e cenário de referência de origem
  externa. Quem valida é profissional contábil ou fiscal. Regra sem validador fica como "assumida" e não é alterada.

## Limites conhecidos

- O agente só vê o que está no código. O inventário não prova ausência de problema.
- Quem classifica é quem recomenda. Mudança de comportamento rotulada como Representação só é pega pelo teste de caracterização.
- Corrida é candidata, não prova: a descoberta lê código parado.
- O score ordena achados dentro de um tema. Não compare scores entre temas.
- Em repositório grande, se a cobertura declarada ficar incompleta, divida o tema por diretório.
- Antes de confiar na skill: rodar a descoberta A duas vezes no mesmo commit e comparar. Se fichas ou achados divergirem muito, o
  conserto é no bloco de tema, não no repositório.
