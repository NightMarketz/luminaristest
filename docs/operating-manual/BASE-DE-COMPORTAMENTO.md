# Base de comportamento e baseline de segurança

> **Ratificada linha a linha** pelo dono em 2026-11-28 (chat, questionário): as 20 linhas abaixo, como escritas.
> Linha nova entra só com a data e a origem na coluna `Ratificada`; até lá é rascunho e não vale na P1 (RF-03).

Referência escrita para o que todo o produto faz, mesmo onde nenhuma spec, BRIEF ou ADR fala do assunto. Vale como
trecho da P1 da matriz de achados ([D-2026-11-27-MATRIZ-DE-ACHADOS](../plano/decisoes/D-2026-11-27-MATRIZ-DE-ACHADOS.md)
§1b, RF-01 e RF-15). Comportamento que viola uma linha ratificada é **DEFEITO**, com a linha como trecho: a R1 confere a
frase literal neste arquivo. Segurança sem outro trecho é DEFEITO contra a parte BS (RF-15).

**Nível (RF-04): ADR** (dono, chat, 2026-11-28). Um BRIEF, dossiê, nota ou comentário que contradiga uma linha
ratificada perde, em qualquer data, e o trecho dele vira DEFEITO de documentação. Exceção à base só por ADR ou
cédula do dono.

## Comportamento (BC)

| Id | Comportamento | Ratificada |
|---|---|---|
| BC-1 | Nenhuma ação comum do usuário leva a erro 500 ou a tela em branco. | dono, chat, 2026-11-28 (questionário) |
| BC-2 | Toda tela funciona a 375 px de largura e pode ser usada só pelo teclado. | dono, chat, 2026-11-28 (questionário) |
| BC-3 | Todo texto visível segue o idioma da interface. | dono, chat, 2026-11-28 (questionário) |
| BC-4 | Todo estado de uma máquina de estados tem saída. | dono, chat, 2026-11-28 (questionário) |
| BC-5 | Escrita concorrente não perde a escrita mais nova: a resposta velha não grava por cima da nova. | dono, chat, 2026-11-28 (questionário) |
| BC-6 | Caminhos irmãos que mostram o mesmo número dão o mesmo número (razão, apuração, exportação). | dono, chat, 2026-11-28 (questionário) |
| BC-7 | Teste de CI é determinístico: passa ou falha igual em toda execução sobre o mesmo commit. | dono, chat, 2026-11-28 (questionário) |
| BC-8 | Nenhum dado do usuário vai a terceiro sem decisão escrita que o autorize. | dono, chat, 2026-11-28 (questionário) |
| BC-9 | Todo controle tem nome acessível e todo campo tem rótulo ligado a ele, para quem usa leitor de tela. | dono, chat, 2026-11-28 (questionário) |
| BC-10 | Erro que o usuário recebe diz o que fazer, e a tela oferece caminho para corrigir: nenhum erro, 400 incluído, deixa o usuário sem saída. | dono, chat, 2026-11-28 (questionário) |
| BC-11 | Filtro, página e rascunho de formulário não se perdem ao navegar e voltar. | dono, chat, 2026-11-28 (questionário) |
| BC-12 | Job periódico tem teto de itens por rodada e de tempo, e o que fica para depois é retomado na rodada seguinte, sem deixar item para trás. | dono, chat, 2026-11-28 (questionário) |

## Baseline de segurança (BS)

| Id | Regra | Ratificada |
|---|---|---|
| BS-1 | Toda rota que lê ou grava dado do usuário exige sessão autenticada e passa pela policy do recurso antes de qualquer efeito. | dono, chat, 2026-11-28 (questionário) |
| BS-2 | Dado de um escopo (AccountingScope ou usuário) não é lido nem alterado a partir de outro escopo. | dono, chat, 2026-11-28 (questionário) |
| BS-3 | Toda entrada externa (corpo, query, parâmetro, cabeçalho, arquivo) é validada por schema antes de chegar ao serviço. | dono, chat, 2026-11-28 (questionário) |
| BS-4 | Segredo, token e senha não aparecem em log, resposta, URL nem mensagem de erro. | dono, chat, 2026-11-28 (questionário) |
| BS-5 | Webhook e callback de terceiro só produzem efeito depois de conferir a assinatura ou o segredo do remetente. | dono, chat, 2026-11-28 (questionário) |
| BS-6 | Nenhum SQL, comando de shell ou caminho de arquivo é montado com texto do usuário sem parâmetro ou lista permitida. | dono, chat, 2026-11-28 (questionário) |
| BS-7 | Upload tem limite de tamanho e de tipo e nunca é servido como código executável. | dono, chat, 2026-11-28 (questionário) |
| BS-8 | Falha ao checar permissão, assinatura ou escopo recusa a operação: nunca segue em frente. | dono, chat, 2026-11-28 (questionário) |

Referências mais específicas que já existem: segredo e dado pessoal em log → `docs/adr/ADR-OBSERVABILIDADE.md` (OBS-R6);
camadas e fronteiras → `docs/adr/ADR-ARCH-BOUNDARIES.md`.

Linha nova entra só por decisão do dono, com a data e a origem na coluna `Ratificada`.
