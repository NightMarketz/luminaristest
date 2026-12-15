# BRIEF — FE-INCR-RETENCOES-REINF-MIT: telas de retenções na fonte, EFD-Reinf e arquivo do MIT

> Nó: `docs/plano/nos/FE-INCR-RETENCOES-REINF-MIT.md` · servidor: [retenções](BE-INCR-RETENCOES-FONTE-brief.md),
> [Reinf](BE-INCR-EFD-REINF-brief.md) e [MIT](BE-INCR-MIT-EXPORT-brief.md) (nós `RETENCOES-FONTE`, `EFD-REINF` e `X9`).
> Sessão `sessao-planejamento`, 15/12/2026. **Sem `executa`.**

## TLDR (2 linhas)
As três frentes funcionam no servidor e não têm tela: hoje ninguém cadastra o perfil de retenção nem gera a Reinf ou o MIT
pelo produto. Risco principal: o usuário achar que o arquivo gerado já foi entregue à Receita. Nada aqui transmite.

## 0. Formulário

- **Item:** FE de `RETENCOES-FONTE`, `EFD-REINF` e `X9` (este previsto em `BE-INCR-MIT-EXPORT-brief.md:379-380`).
- **Autorização:** dono, chat, 2026-12-15: "Sim, as telas", em resposta a "Começo planejando as telas que faltam?". Cobre
  o BRIEF e o nó. Não ratifica fork e não é `executa`.
- **Insumos:** rotas e DTOs do §1; `my-app/features/accounting/AccountingView.tsx`; `my-app/CLAUDE.md`.
- **Nós vizinhos:** consome os três nós acima; divide o painel do pacote do contador com `FE-INCR-DELIVERY` (`done`).
- **Regra fiscal:** a tela não decide nenhuma. Alíquota, prazo, código e dispensa vêm prontos das rotas.

## 1. Fatos medidos (`0fb95c716`)

| Fato | Onde |
|---|---|
| Perfil de retenção por contraparte e natureza: CRUD em `/api/accounting/withholding-profiles` | `server/src/routes/accounting.ts:525-529` |
| Leitura das feitas: `/withholdings` (linhas) e `/withholdings/summary` (título de imposto por código) | `accounting.ts:531-532`, `WithholdingDto.ts` |
| O regime da contraparte se grava em `POST /counterparties/:id/regime`. Nenhuma tela o chama | `server/src/routes/counterparties.ts:22` |
| Sem regime, a contraparte é tratada como **não optante** e sofre retenção | `withholdingCalc.ts:29`, `:179` |
| Contraparte PJ sem perfil não gera retenção (aviso `SEM_PERFIL_RETENCAO`) | `withholdingCalc.ts:25` |
| O pagamento aceita ajuste de retenção só para menos do que o calculado | `WithholdingService.ts:214-216` |
| Reinf: `POST/GET /api/accounting/reinf/batches` e `GET /:id`. A criação devolve XML, relatório, CSV e 2 jobs de export | `ReinfDto.ts`, `routes/reinfBatches.ts` |
| O lote só chega a `GERADO`: a transmissão (PR-4 do servidor) está condicionada ao F-REINF-2 | `BE-INCR-EFD-REINF-brief.md:148` |
| O XML da Reinf sai **sem assinatura**, e o XSD exige assinatura | `accounting.reinf.paths.ts`, `BE-INCR-EFD-REINF-brief.md:134` |
| MIT: `POST/GET /api/accounting/mit-exports`. O arquivo **só sai na resposta da criação** | `accounting.mit-exports.paths.ts` |
| O pacote do contador aceita `EXPORT_REINF` e `EXPORT_REINF_RELATORIO` no servidor; a lista do FE tem só 6 tipos | `AccountingDelivery.model.ts:44-45` × `accountingDelivery.service.ts:26-28` |
| Retenções sofridas (contas a receber): servidor **não feito** (PR-3). O resumo já tem o campo `sofridas` | `BE-INCR-RETENCOES-FONTE-brief.md:328`, `WithholdingDto.ts` |
| A aba "Apuração" já mostra IRPJ, CSLL, PIS e COFINS e deixou o MIT de fora de propósito | `TaxAssessmentPanel.tsx` (comentário do componente) |

## 2. Checklist binário

### PR-1 — cadastro que faz a retenção funcionar

1.1 [ ] Em "Contrapartes", o fornecedor ganha "Regime e retenções": regime tributário e documento da declaração de optante.
1.2 [ ] Regime vazio mostra: "Sem regime informado, a retenção é calculada como se o fornecedor não fosse do Simples".
1.3 [ ] No mesmo lugar, os perfis de retenção: natureza do serviço, o que reter (IRRF, CSRF, INSS, ISS), natureza do
     rendimento, vigência e fonte. Criar, editar e apagar.
1.4 [ ] Os campos condicionais seguem o contrato: ISS pede município e alíquota; INSS pede o tipo de serviço; IRRF ou CSRF
     pede a natureza do rendimento.
1.5 [ ] Os `avisos` do servidor aparecem depois de salvar, sem tratar o salvamento como erro.

### PR-2 — aba "Retenções"

2.1 [ ] A aba "Retenções" entra em `TABS` depois de "Apuração" (F-FE-RET-1 b), fora do `DELEGATED_TABS`.
2.2 [ ] No topo, a competência e os títulos de imposto: código, tributos, total, vencimento e situação. `DEFERRED` aparece como
     "Somado ao próximo mês", e `competenciasSomadas` diz quais meses entraram.
2.3 [ ] Abaixo, as linhas: fornecedor, documento, fato gerador, tributo, base, retido e motivo da dispensa.
2.4 [ ] Código de receita vazio aparece como "Código ainda não conferido", nunca como espaço em branco.
2.5 [ ] CPF e CNPJ aparecem mascarados.
2.6 [ ] "Sofridas" só aparece quando o resumo trouxer linha. Antes disso, nada de seção vazia prometendo a função.

### PR-3 — aba "Obrigações", com a EFD-Reinf

3.0 [ ] A aba "Obrigações" entra em `TABS` depois de "Retenções", fora do `DELEGATED_TABS`. Um seletor de mês no topo vale para
     todas as seções dela, e abre no mês que estava escolhido em "Retenções".
3.1 [ ] A seção "EFD-Reinf" lista os lotes da competência: data, situação, prazo e o selo "Defasado".
3.2 [ ] "Gerar lote" faz uma chamada por clique e mostra o relatório de conferência: linhas, totais por código, marcações e
     avisos.
3.3 [ ] A tela diz sempre: "O Luminaris gera e confere. A entrega à Receita é feita fora daqui". O status aparece como "Gerado",
     nunca "Enviado" ou "Entregue".
3.4 [ ] "Baixar XML" e "Baixar relatório" usam os jobs de export (`exportJobIds`). O botão do XML avisa que ele está sem
     assinatura.
3.5 [ ] Cada código de erro `REINF_*` tem texto em pt e en que diz o que cadastrar, com link para a tela do cadastro.
3.6 [ ] Lote defasado mostra a ação da marcação: "Retificar" ou "Reabrir antes".
3.7 [ ] `EXPORT_REINF` e `EXPORT_REINF_RELATORIO` entram na lista do pacote do contador, com rótulo em pt e en.

### PR-4 — arquivo do MIT, na aba "Obrigações"

4.1 [ ] A seção "MIT" mostra o mês escolhido e uma linha com os 12 meses do ano, cada um com a situação: "Não gerado", "Gerado em <data>" ou "Defasado".
4.2 [ ] "Gerar arquivo" baixa o JSON com o `nomeArquivo` do servidor. Antes de gerar, a tela avisa que o arquivo não fica
     guardado.
4.3 [ ] Os `avisos` ficam na tela depois do download, até o usuário fechar.
4.4 [ ] 409 `MIT_LC224_LIMINAR`, 422 sem débito e 400 de cadastro têm mensagem própria, com link para o perfil fiscal.
4.5 [ ] Empresa do Simples ou MEI não vê a seção, porque o servidor recusa esse caso. O regime vem do perfil fiscal do ano
     (`fiscalProfile.service.ts`).
4.6 [ ] Na aba "Apuração", o mês com apuração confirmada ganha o atalho "Gerar MIT", que abre "Obrigações" no mesmo mês.

## 3. Contratos e bordas

Nenhuma rota nova. Tipos só de `my-app/types/contracts/accounting/{WithholdingDto,WithholdingProfileDto,CounterpartyDto,ReinfDto,MitExportDto}.gen.ts`.

`MitExportCreatedView`, `MitExportView` e `WithholdingProfileView` são `type` no servidor, sem Zod, então não vão para o
contrato gerado. O PR que consome cada um troca o `type` por schema Zod no servidor (3 linhas por tipo, sem mudar a resposta).

| Borda | Resposta |
|---|---|
| Dado antigo | fornecedor antigo não tem regime nem perfil; a lista oferece o filtro "Sem regime" |
| Repetição | gerar de novo cria outro lote ou outro registro de MIT; a lista mostra todos, o mais novo em cima |
| Concorrência | 409 `TITULO_IMPOSTO_CONCORRENTE` recarrega a aba; perfil repetido na mesma vigência volta como 409 no formulário |
| Uso errado | competência futura dá 400 `REINF_COMPETENCIA_FUTURA`; o seletor não oferece mês futuro |
| Quem pode | leitura com `access: 'read'`; gerar e salvar com `access: 'write'`. 403 esconde as ações |
| Contagem e limite | sem limite no servidor para as linhas de retenção; a tabela pagina na tela, de 50 em 50 |
| Efeito ao lado | gerar a Reinf cria 2 jobs de export; gerar o MIT grava só o registro, sem o conteúdo |
| Formato gravado | nenhum; a tela não guarda XML, JSON nem CPF no navegador |

## 4. Forks — RATIFICADO em 15/12 ([`D-2026-12-15-TELAS-DP-ESCALA-OBRIGACOES`](../plano/decisoes/D-2026-12-15-TELAS-DP-ESCALA-OBRIGACOES.md))

### F-FE-RET-1 — Onde ficam as três telas — RATIFICADO (b)

| Caminho | Efeito |
|---|---|
| (a) aba "Retenções" com a Reinf dentro; MIT na "Apuração" | cada coisa junto do dado que a alimenta; uma aba nova |
| **(b) aba "Obrigações" com Reinf e MIT, e outra só de retenções** | reúne o que se entrega à Receita; duas abas novas |

A recomendação era (a); o dono escolheu **(b)**. O custo apontado, escolher o mês duas vezes, fica coberto pelo item 3.0.
Regime e perfil de retenção ficam na ficha da contraparte nos dois caminhos.

## 5. Escolhas de rotina

- Retenções sofridas entram depois, por emenda a este BRIEF, quando o servidor (PR-3) estiver na `main`.
- O ajuste de retenção no pagamento (`withholdings[]`) fica fora: o servidor calcula sozinho.
- O prazo da Reinf e o vencimento do DARF são os da resposta. A tela não calcula dia útil.

## Critérios de aceite (DoR)

- [ ] **Dado** um fornecedor sem regime, **quando** o usuário grava "Simples" com o documento, **então** há uma chamada a
      `/counterparties/:id/regime` com os dois campos e o aviso some. *Verificação:* vitest
- [ ] **Dado** um perfil com ISS marcado e sem município, **quando** o usuário salva, **então** a tela recusa no campo e nada é
      enviado. *Verificação:* vitest
- [ ] **Dado** um título com `codigoReceita: null`, **quando** a aba abre, **então** aparece "Código ainda não conferido".
      *Verificação:* vitest
- [ ] **Dado** um lote gerado, **quando** a lista aparece, **então** não existe na tela a palavra "Enviado" nem "Entregue", e o
      aviso de entrega está visível. *Verificação:* vitest
- [ ] **Dado** um 422 `REINF_SEM_FATO`, **quando** a geração volta, **então** a tela diz que o mês não tem fato a informar, e não
      mostra erro genérico. *Verificação:* vitest
- [ ] Todo código `REINF_*` documentado na rota e todo item de `REINF_AVISO_CODIGOS` tem texto em pt e en.
      *Verificação:* vitest
- [ ] **Dado** um lote da Reinf gerado, **quando** o usuário monta o pacote do contador, **então** pode incluir o XML e o
      relatório. *Verificação:* acceptance
- [ ] **Dado** um MIT gerado e uma apuração confirmada depois, **quando** a seção recarrega, **então** o mês mostra "Defasado".
      *Verificação:* vitest
- [ ] As abas abrem em build de produção, atrás de `withAuth`. *Verificação:* runbook-tela
- [ ] **Não funcional:** abrir "Retenções" ou "Obrigações" faz no máximo 3 chamadas cada; 500 linhas de retenção renderizam a primeira página
      em até 300 ms no vitest; cada PR tem até 15 arquivos e 800 linhas. *Verificação:* vitest

## Fora de escopo

- Assinar e transmitir a Reinf (PR-4 do servidor, F-REINF-2) e enviar o MIT à Receita.
- Retenções sofridas, sugestão de retido na apuração e ISS da Fase C (RETENCOES-FONTE PR-3 e PR-4).
- Modo cliente do contador (`DELEGATED_TABS`): a aba nasce escondida nele.
- Alerta de prazo e geração automática mensal (`L-20261121-184212-4fdb`, já na caixa).
- Distribuição de lucros: a Reinf a lê, mas a tela dela é outro item.

## 6. Fases

| PR | Itens | A revisão deve provar | Handoff |
|---|---|---|---|
| **PR-1** cadastro | 1.1–1.5 | regime e perfil gravados; aviso de "sem regime" | ao fechar o PR |
| **PR-2** retenções | 2.1–2.6 | nenhum valor calculado na tela; documento mascarado | ao fechar o PR |
| **PR-3** obrigações e Reinf | 3.0–3.7 | nada sugere entrega; os 2 arquivos chegam ao pacote | ao fechar o PR |
| **PR-4** MIT | 4.1–4.6 | arquivo igual ao `conteudo` da resposta (mesmo `sha256`) | fecha o nó |

PR-1, PR-2 e PR-3 são independentes. O PR-4 usa a aba do PR-3.

## 7. Dependências de merge

- `FE-INCR-RETENCOES-REINF-MIT PR-3` · antes do PR-4 · a seção do MIT mora na aba "Obrigações".
- `FE-INCR-RETENCOES-REINF-MIT PR-2` × `PR-3` · em sequência · os dois editam `TABS` e `accounting.json`.
- `RETENCOES-FONTE PR-3` · logo depois · nada quebra; a seção "Sofridas" passa a ter dado.
- `EFD-REINF PR-4` · logo depois · muda os textos do item 3.3, que hoje afirmam que não há transmissão.
- `FE-INCR-SIMULACAO-CENARIO FE-a` · em sequência · os dois editam `TABS` e `accounting.json`.

## 8. Pendências de validação externa
- Os códigos de receita em `DRAFT` dependem da conferência já pedida no RETENCOES-FONTE §7. A tela mostra a situação, não a
  resolve.

## 9. Insumos ausentes
Nenhum.

## 10. Achados fora de escopo
Nenhum além dos que já estão na caixa.

## Write-set
- **Telas:** `my-app/features/accounting/components/{retencoes,obrigacoes}/**`, `my-app/features/accounting/components/CounterpartiesPanel.tsx`,
  `my-app/features/accounting/components/TaxAssessmentPanel.tsx`, `my-app/features/accounting/components/DeliveryPanel.tsx`,
  `my-app/features/accounting/AccountingView.tsx`, `my-app/public/locales/{pt,en}/accounting.json`.
- **Serviços:** `my-app/lib/services/{withholdings,reinf,mitExports}.service.ts`,
  `my-app/lib/services/{counterparties,accountingDelivery}.service.ts`.
- **Servidor (só schema de resposta):** `server/src/features/accounting/dtos/{MitExportDto,WithholdingProfileDto}.ts` e o
  snapshot de DTO.
