# Base de comportamento e baseline de segurança

> **RASCUNHO.** Nenhuma linha está ratificada. O dono ratifica **linha a linha** (dono, chat, 2026-11-28); a coluna
> `Ratificada` recebe a data e a origem. Pelo RF-03, linha não ratificada **não** vale como referência na P1: não
> transforma achado em DEFEITO até ser ratificada.

Referência escrita para o que todo o produto faz, mesmo onde nenhuma spec, BRIEF ou ADR fala do assunto. Vale como
trecho da P1 da matriz de achados ([D-2026-11-27-MATRIZ-DE-ACHADOS](../plano/decisoes/D-2026-11-27-MATRIZ-DE-ACHADOS.md)
§1b, RF-01 e RF-15). Comportamento que viola uma linha ratificada é **DEFEITO**, com a linha como trecho: a R1 confere a
frase literal neste arquivo. Segurança sem outro trecho é DEFEITO contra a parte BS (RF-15).

**Nível (RF-04):** decisão do dono, no nível de ADR. Um BRIEF, dossiê, nota ou comentário que contradiga uma linha
ratificada não vence: vira REFERÊNCIA ABERTA. Leitura do agente, a confirmar pelo dono.

## Comportamento (BC)

| Id | Comportamento | Ratificada |
|---|---|---|
| BC-1 | Nenhuma ação comum do usuário leva a erro 500 ou a tela em branco. | — |
| BC-2 | Toda tela funciona a 375 px de largura e pode ser usada só pelo teclado. | — |
| BC-3 | Todo texto visível segue o idioma da interface. | — |
| BC-4 | Todo estado de uma máquina de estados tem saída. | — |
| BC-5 | Escrita concorrente não perde a escrita mais nova: a resposta velha não grava por cima da nova. | — |
| BC-6 | Caminhos irmãos que mostram o mesmo número dão o mesmo número (razão, apuração, exportação). | — |
| BC-7 | Teste de CI é determinístico: passa ou falha igual em toda execução sobre o mesmo commit. | — |
| BC-8 | Nenhum dado do usuário vai a terceiro sem decisão escrita que o autorize. | — |

## Baseline de segurança (BS)

| Id | Regra | Ratificada |
|---|---|---|
| BS-1 | Toda rota que lê ou grava dado do usuário exige sessão autenticada e passa pela policy do recurso antes de qualquer efeito. | — |
| BS-2 | Dado de um escopo (AccountingScope ou usuário) não é lido nem alterado a partir de outro escopo. | — |
| BS-3 | Toda entrada externa (corpo, query, parâmetro, cabeçalho, arquivo) é validada por schema antes de chegar ao serviço. | — |
| BS-4 | Segredo, token e senha não aparecem em log, resposta, URL nem mensagem de erro. | — |
| BS-5 | Webhook e callback de terceiro só produzem efeito depois de conferir a assinatura ou o segredo do remetente. | — |
| BS-6 | Nenhum SQL, comando de shell ou caminho de arquivo é montado com texto do usuário sem parâmetro ou lista permitida. | — |
| BS-7 | Upload tem limite de tamanho e de tipo e nunca é servido como código executável. | — |
| BS-8 | Falha ao checar permissão, assinatura ou escopo recusa a operação: nunca segue em frente. | — |

Referências mais específicas que já existem: segredo e dado pessoal em log → `docs/adr/ADR-OBSERVABILIDADE.md` (OBS-R6);
camadas e fronteiras → `docs/adr/ADR-ARCH-BOUNDARIES.md`.

Linha nova entra só por decisão do dono, com a data e a origem na coluna `Ratificada`.
