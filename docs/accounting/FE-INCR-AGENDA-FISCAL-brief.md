# BRIEF — FE-INCR-AGENDA-FISCAL: aba "Calendário fiscal" e configurações do ciclo

## RESUMO PARA O DONO

**O QUE MUDA:** a contabilidade ganha a aba "Calendário fiscal", com tudo o que a empresa entrega ou paga no ano, o prazo e o
que falta fazer.

**POR QUÊ:**
- o servidor já monta o calendário, mas nenhuma tela o mostra;
- as configurações dele (o que confirma sozinho, dia de corte, encerramento da empresa) só existem pela API;
- não há onde confirmar a apuração de IRPJ/CSLL e de PIS/COFINS;
- na virada do ano, ninguém consegue copiar o perfil fiscal pela tela.

**VALE PARA:** todos os regimes. **Fica de fora:** transmitir à Receita, avisar por e-mail, criar o perfil fiscal do zero e o modo
cliente do contador.

**COMO FICA:**

```
Antes:  rotina calcula -> fica guardado -> só a API enxerga

Depois: rotina calcula (ou "Atualizar agora")
          -> aba "Calendário fiscal": prazo, situação, pendência com atalho
               -> falta dado?     informa e recalcula
               -> prévia pronta?  confirma na aba "Apuração"
               -> entregou/pagou? marca, com recibo, e pode desfazer
          -> "Configurações do ano" na mesma aba
```

**CUSTO E RISCO:** 6 PRs (1 de servidor, 5 de tela) e, antes deles, 1 correção pequena. Revisão independente no PR-1, no PR-4, no
PR-5 e no PR-6, que mexem em imposto. O risco principal é a pessoa ler "arquivo gerado" como "entregue": a tela nunca usa essa
palavra para o que o sistema fez.

**VOCÊ DECIDE:** nenhuma decisão. As quatro perguntas foram respondidas em 24/12/2026 (seção Forks), e o `executa` veio em 25/12/2026.

---

> Nó: [`AGENDA-FISCAL`](../plano/nos/AGENDA-FISCAL.md) (não confundir com `FE-INCR-AGENDA`, a agenda de clientes). Servidor:
> [`BE-INCR-CICLO-FISCAL`](BE-INCR-CICLO-FISCAL-brief.md). Sessão `sessao-planejamento`, 24/12/2026. **Executa:** dono, chat, 25/12/2026.

## Contexto

- **Item:** tela única de obrigações por período, `AGENDA-FISCAL`, da régua F ratificada em
  [`D-2026-10-20-COMPLEMENTO-FIN-CTB-FIS`](../plano/decisoes/D-2026-10-20-COMPLEMENTO-FIN-CTB-FIS.md), mais a lacuna
  `L-20261224-111322-8764` (nenhuma tela edita as configurações do ciclo).
- **Autorização:** dono, chat, 24/12/2026: *"Sim, planejar"*, em resposta a "Escrevo o plano da tela do calendário fiscal?". Cobre
  este documento e a nota do nó. Não é `executa`.
- **Divergência registrada:** o [README do plano](../plano/README.md) só cria nota em `nos/` depois de PRE-ADR ratificado. Aqui a
  nota nasce com o BRIEF, como em `CICLO-FISCAL` e nas telas de 15/12. Não há fork de arquitetura que peça PRE-ADR.
- **Nós vizinhos:** consome `CICLO-FISCAL` e `X13`; executa o PR-2 e o PR-3 de
  [`FE-INCR-TAX-ASSESSMENT`](FE-INCR-TAX-ASSESSMENT-brief.md); aponta para a aba "Obrigações" de `FE-INCR-RETENCOES-REINF-MIT`.
- **Regra fiscal:** a tela não decide nenhuma. Prazo, norma, dia útil, valor e bloqueio vêm prontos do servidor.

## Fatos medidos

Lidos em 24/12/2026 na ponta da pilha do CICLO-FISCAL (`origin/dev/ciclo-fiscal-pr4h`, `10dcfaf7c`), salvo onde diz `main`
(`1aaf5d192`).

| Fato | Onde |
|---|---|
| Cinco rotas em `/api/accounting/tax-obligations`: `GET /`, `POST /:id/reprocess`, `PATCH /:id`, `POST /:id/unmark`, `PUT /:id/input`. Já estão na `main` | `server/src/routes/taxObligations.ts:10-14` |
| Três campos ainda não estão na `main`: `informedInput` na leitura (entra na fatia 4c), `complianceTrackingSince` (4b) e `baixaCnpjEm` (4g) | contratos `.gen.ts` de cada fatia |
| A lista é da empresa inteira; `unitId` só resolve escopo e permissão | `ComplianceCycleService.list` |
| A situação do prazo e os dias úteis vêm calculados (`dueStatus`, `businessDaysToDue`) | `ComplianceCycleDto.ts` |
| A rotina passa a cada 6 horas e só com `COMPLIANCE_CYCLE_ENABLED=true`. Não há rota que rode uma empresa inteira | `jobs/ComplianceCycleScheduler.ts:14,63` |
| Sem o perfil do ano novo, as obrigações nascem com o prazo do regime anterior e nada é calculado | BRIEF do CICLO-FISCAL, emenda de 23/12, item 14 |
| Copiar o perfil do ano anterior já existe: `POST /company-fiscal-profile/:ano/copiar-de/:anoAnterior`. Nenhuma tela chama | `routes/accounting.ts:515` |
| O `PUT` do perfil troca o registro inteiro. As telas do MEI e do Presumido **apagavam 7 campos** que não conhecem, e o MEI no regime de caixa nem salvava (`L-20261224-111244-6c11`, corrigida em `dev/perfil-empresa-put-completo`) | `companyFiscalProfileForm.ts`, `corpoDoPerfil` × `CompanyFiscalProfileDto.ts:149-170` |
| A leitura do perfil devolve todos os campos que o `PUT` pede, menos o `unitId` | `CompanyFiscalProfileView` × `UpsertCompanyFiscalProfileInput` |
| Pendências e avisos já têm texto em pt e en. Obrigações, situações e famílias não têm | `accounting.json`, chave `taxObligations` |
| Confirmar apuração de IRPJ/CSLL e PIS/COFINS só existe pela API | `taxAssessments.service.ts` tem só `list`, `get` e `reconcileProvisao` |

## Checklist

### PR-1 — servidor: atualizar o calendário de uma empresa

1.1 [ ] `POST /api/accounting/tax-obligations/run`, corpo `TaxObligationScopeSchema`, permissão `canManageTaxAssessment`.
1.2 [ ] O trecho de `process()` que trata uma empresa vira um método, e a rotina e a rota chamam o mesmo. Nenhuma regra muda.
1.3 [ ] Trava por empresa no serviço, dividida entre rotina e rota. A rota recusa com 409 `TAX_OBLIGATION_RUN_IN_PROGRESS`; a
     rotina pula a empresa travada, sem contar falha, e a pega na passada seguinte.
1.4 [ ] Freio de 10 chamadas por 15 minutos, por pessoa, no molde do `deliveryConfirmLimiter`. Passou, 429.
1.5 [ ] Resposta 200 com o resumo da passada (seção Contratos). `failures > 0` continua 200: o que falhou volta na passada seguinte.
1.6 [ ] Documentação da rota, `openapi.json`, snapshot de DTO e contrato gerado na mesma mudança.

### PR-2 — aba "Calendário fiscal": leitura, atualizar e virada do ano

2.1 [ ] A aba `calendario-fiscal` entra em `TABS` antes de "Apuração", fora do `DELEGATED_TABS`, e abre por `?tab=calendario-fiscal`.
2.2 [ ] No topo: ano, filtro ("A fazer", "Concluídas e dispensadas", "Todas"; abre em "A fazer") e a contagem de vencidas e das que
     vencem em breve.
2.3 [ ] Tabela por prazo, o mais próximo em cima: obrigação, período, vencimento com o selo do prazo, situação, valor a pagar e
     quantas pendências. Pagina de 50 em 50, na tela.
2.4 [ ] Detalhe em `Modal`: norma do prazo, pendências com texto e atalho, prévia por tributo (base, devido, a pagar), avisos, data do
     cálculo. O aviso que trava diz "Impede a confirmação automática".
2.5 [ ] Cada pendência tem destino definido, ou "sem atalho" declarado: `PENDING_SALES` leva a "Pendências", `YEAR_NOT_CLOSED` a
     "Períodos", `SPED_*` a "Compliance", e assim por diante. As que pedem campo do perfil da empresa sem tela (`L-20261224-210413-75ab`) ficam
     sem atalho e mostram o `detail`. Código que a tela não conhece também mostra o `detail` do servidor.
2.6 [ ] `FILE_GENERATED` aparece como "Arquivo gerado, falta entregar"; `CONFIRMED`, como "Apuração confirmada". "Entregue" e "Pago" só
     aparecem no que uma pessoa marcou ou no que tem registro próprio.
2.7 [ ] "Atualizar agora" chama o PR-1, mostra o andamento, recarrega a lista e resume o resultado. 409 e 429 têm texto próprio.
2.8 [ ] Lista vazia diz o motivo: sem perfil no ano, calendário ainda não montado (com "Atualizar agora") ou filtro sem resultado.
2.9 [ ] Sem perfil no ano escolhido e com perfil no ano anterior: a faixa diz que os prazos seguem o regime anterior e que nada é
     calculado, e oferece "Copiar o perfil de <ano anterior>".
2.10 [ ] Antes de copiar, a confirmação lista o que não vai junto: número do livro, recibo e trava da ECF, receita do ano anterior e mês
     de início do acompanhamento. Copiado, a tela chama "Atualizar agora".
2.11 [ ] Rótulos em pt e en para as 14 obrigações, as 8 situações, as 4 famílias e os 3 selos de prazo. O teste do servidor que já
     confere pendências e avisos passa a conferir também estes.

### PR-3 — marcar, desfazer e recalcular

3.1 [ ] "Marcar como paga" nos tributos e "Marcar como entregue", com recibo opcional, nas declarações.
3.2 [ ] "Não é devida" exige o motivo.
3.3 [ ] "Desfazer" só aparece em obrigação marcada por uma pessoa, com confirmação.
3.4 [ ] O DAS não mostra marcação: mostra "Registrar o DAS", que abre a apuração do Simples no mesmo ano.
3.5 [ ] "Recalcular esta" no detalhe, uma chamada por clique.
3.6 [ ] 409 `TAX_OBLIGATION_TRANSITION_CONFLICT` ou `TAX_OBLIGATION_INVALID_TRANSITION` recarrega a lista e diz que a obrigação mudou
     enquanto a tela estava aberta.
3.7 [ ] A aba "Apuração" aceita o ano de quem a abriu, como a seção do MEI já faz (`anoInicial`).

### PR-4 — configurações do ano

4.1 [ ] Seção "Configurações do ano" na mesma aba, para o ano escolhido no topo.
4.2 [ ] Campos: o que o sistema confirma sozinho (por família), dia útil de corte (1 a 23), unidade que faz a apuração, mês em que o
     acompanhamento começa (do próprio ano), encerramento da atividade e baixa do CNPJ.
4.3 [ ] Cada família ligada mostra desde quando vale. Ao ligar, a tela diz: "Vale só dos próximos períodos em diante".
4.4 [ ] As famílias oferecidas são as das obrigações que o ano da empresa tem no calendário, mais as já ligadas no perfil. A tela não
     deduz pelo regime: empresa do Simples pode ter CBS e IBS a pagar.
4.5 [ ] A baixa do CNPJ só aparece no Simples e no MEI, e pede o encerramento igual ou anterior a ela.
4.6 [ ] Informar o encerramento pede confirmação: as obrigações de depois dele saem do calendário.
4.7 [ ] O corpo do `PUT` sai do mesmo montador do MEI e do Presumido, com só estes 6 campos trocados. Salvo, a tela chama "Atualizar
     agora".
4.8 [ ] Sem perfil no ano, a seção fica fechada e aponta para a cópia (2.9).

### PR-5 — apuração de IRPJ/CSLL: informar, conferir e confirmar

5.1 [ ] Executa o PR-2 do [`FE-INCR-TAX-ASSESSMENT`](FE-INCR-TAX-ASSESSMENT-brief.md) (itens 5 e 6, forks F-4 e F-6 já ratificados):
     formulário completo, prévia, confirmação e substituição.
5.2 [ ] O formulário (deduções, modo do mês, estimativas pagas) é um componente só, usado na "Apuração" e no calendário.
5.3 [ ] No calendário, IRPJ e CSLL ganham "Informar dados". O formulário abre com o que já foi informado (`informedInput`), grava por
     `PUT /:id/input` e chama "Recalcular esta".
5.4 [ ] No calendário, a obrigação com prévia calculada ganha "Conferir e confirmar", que abre a "Apuração" no mesmo ano e período.
5.5 [ ] Confirmada a apuração, voltar ao calendário e recalcular mostra "Apuração confirmada" no IRPJ e na CSLL.

### PR-6 — apuração de PIS/COFINS

6.1 [ ] Executa o PR-3 do `FE-INCR-TAX-ASSESSMENT`: ajustes de base, outros créditos, retenções e saldo credor do primeiro mês.
6.2 [ ] Vale para PIS e COFINS o mesmo que 5.2 a 5.5.
6.3 [ ] O aviso `SALDO_CREDOR_NAO_INFORMADO` abre o formulário já no campo do saldo credor.

## Critérios de aceite (DoR)

- [ ] **Dado** uma empresa com perfil e sem calendário, **quando** uma pessoa com permissão chama `POST /run`, **então** recebe 200 com
      `materialized > 0`, e a segunda chamada sem dado novo não grava nada. — *Verificação:* integration
- [ ] **Dado** uma passada em andamento para a empresa A, **quando** chega outro `POST /run` de A, **então** recebe 409
      `TAX_OBLIGATION_RUN_IN_PROGRESS`; o da empresa B segue normal. — *Verificação:* integration
- [ ] **Dado** quem só tem leitura, **quando** chama `POST /run`, **então** recebe 403 e nada muda. — *Verificação:* integration
- [ ] **Dado** as duas empresas A e B, **quando** A roda, **então** nenhuma linha de B é lida ou gravada. — *Verificação:* integration
- [ ] **Dado** uma obrigação `FILE_GENERATED`, **quando** a aba abre, **então** a linha diz "falta entregar" e não contém "Entregue" nem
      "Enviado". — *Verificação:* vitest
- [ ] Todo código de pendência do servidor tem destino declarado na tela, e toda obrigação, situação e família tem texto em pt e en. —
      *Verificação:* vitest e unit
- [ ] **Dado** o ano sem perfil e o anterior com perfil, **quando** a pessoa confirma a cópia, **então** há uma chamada a `copiar-de` e uma
      a `run`, e a faixa some. — *Verificação:* vitest
- [ ] **Dado** que outra pessoa já criou o perfil do ano, **quando** a cópia volta 409, **então** a tela recarrega o perfil e não mostra
      erro. — *Verificação:* vitest
- [ ] **Dado** "Não é devida" sem motivo, **quando** a pessoa salva, **então** a tela recusa no campo e nada é enviado. — *Verificação:*
      vitest
- [ ] **Dado** o período ainda aberto, **quando** a pessoa marca como paga, **então** o 400 `TAX_OBLIGATION_PERIOD_OPEN` aparece no modal,
      que continua aberto com o que ela digitou. — *Verificação:* vitest
- [ ] **Dado** um perfil com todos os campos preenchidos, **quando** a pessoa muda só o dia de corte, **então** o corpo enviado é igual ao
      perfil lido em todos os outros campos. — *Verificação:* vitest
- [ ] **Dado** a baixa do CNPJ sem o encerramento, **quando** a pessoa salva, **então** a tela recusa no campo. — *Verificação:* vitest
- [ ] **Dado** dados de IRPJ já informados, **quando** a pessoa abre "Informar dados", muda uma dedução e salva, **então** as outras deduções
      vão junto no corpo. — *Verificação:* vitest
- [ ] **Dado** a apuração confirmada pela rota de confirmação, **quando** a obrigação é recalculada, **então** IRPJ e CSLL do período
      ficam `CONFIRMED`, sem segundo lançamento. — *Verificação:* integration
- [ ] A aba, o detalhe e as configurações abrem em build de produção, atrás de `withAuth`. — *Verificação:* runbook-tela
- [ ] **Não funcional:** `POST /run` com p95 ≤ 10 s para uma empresa do Presumido com o ano cheio e 50 mil lançamentos; abrir a aba faz no
      máximo 3 chamadas; 120 obrigações renderizam a primeira página em até 300 ms no vitest; cada PR tem até 15 arquivos e 800 linhas. —
      *Verificação:* medição colada no PR-1 e vitest

## Fora de escopo

- Transmitir qualquer coisa à Receita, e avisar por e-mail ou no sino (o e-mail espera a porta da plataforma).
- Criar o perfil fiscal da empresa do zero, ou editar pela tela o resto dele: regime, declarante, ECD, Reinf (`L-20261224-210413-75ab`).
- As telas de Reinf, MIT e retenções (`FE-INCR-RETENCOES-REINF-MIT`) e a de IBS/CBS.
- O modo cliente do contador: a aba nasce fora do `DELEGATED_TABS`, como as de 15/12.
- Mudar a frequência da rotina ou ligá-la em produção.

## Contratos e bordas

```ts
// NOVO, PR-1 — corpo: TaxObligationScopeSchema (já existe: { unitId }, .strict())
export const ComplianceCycleRunResultSchema = z.object({
  materialized: z.number().int(), previews: z.number().int(), awaiting: z.number().int(),
  confirmed: z.number().int(),    completed: z.number().int(), files: z.number().int(),
  unchanged: z.number().int(),    failures: z.number().int(),
}).strict(); // o ComplianceCycleSummary sem `companies`

// TELA, PR-4 — a falta de um campo passa a quebrar o tsc
type CorpoCompleto = { [K in keyof Required<UpsertCompanyFiscalProfileInput>]: UpsertCompanyFiscalProfileInput[K] };
interface CicloForm {
  familias: string[]; diaDeCorte: number; unidadeApuracaoId: string | null;
  acompanharDesde: string | null;   // AAAA-MM do ano do perfil
  encerramentoEm: string | null; baixaCnpjEm: string | null; // AAAA-MM-DD
}

// TELA, PR-2 — catálogo da instância Brasil, fechado e conferido por teste
interface ObrigacaoUi { tipo: 'PAGAMENTO' | 'DECLARACAO'; destino: Tab | null; registroProprio: boolean }
```

As demais entradas e saídas são as que já existem, só pelos `.gen.ts`: `TaxObligationViewInput`, `TaxObligationMarkInput`,
`TaxObligationInputInput`, `UpsertCompanyFiscalProfileInput`, `TaxAssessmentConfirmInput`, `PisCofinsConfirmInput`.

Período chega em cinco formatos: `AAAA-MM`, `AAAA-T0n`, `AAAA-A00` a `A12`, `AAAA-13` (13º) e `AAAA`. Formato desconhecido aparece como veio.

| Borda | Resposta |
|---|---|
| Dado antigo | ano sem calendário devolve lista vazia, e a tela diz por quê (2.8). Perfil antigo sem os campos do ciclo chega com o padrão do servidor |
| Repetição | `run` e `reprocess` sem dado novo não gravam. Marcar duas vezes: a segunda dá 409 `TAX_OBLIGATION_INVALID_TRANSITION` e recarrega |
| Concorrência | rotina × pessoa: trava por empresa (1.3) e, entre réplicas, a versão de cada obrigação. Duas pessoas no perfil: vale a última gravação, como hoje no MEI e no Presumido |
| Uso errado | sem `unitId`, 400; id de outra empresa, 404; família desconhecida, mês de outro ano ou unidade apagada, 400 do servidor mostrado no campo |
| Quem pode | ver: `canReadTaxAssessment`. Atualizar, marcar, informar e configurar: `canManageTaxAssessment`. No 403 as ações somem e a leitura fica |
| Contagem | "vencidas" e "vencem em breve" contam só o que está em aberto no ano, pelo `dueStatus` da resposta, sem depender do filtro |
| Limite que recusa | 10 execuções por 15 min por pessoa (429); recibo até 120 e motivo até 500 caracteres; 50 deduções. A paginação de 50 é só da tela |
| Efeito ao lado | `run` pode lançar no razão, se a empresa ligou a confirmação automática, e gerar arquivo. É o que a rotina já faz, com o ator da plataforma na trilha |
| Formato gravado | nenhum novo. A tela não guarda valor, recibo nem CNPJ no navegador |

`run` funciona com a rotina desligada (`COMPLIANCE_CYCLE_ENABLED` ausente), como o `reprocess` de hoje: a variável é do agendador.

## Forks — RATIFICADOS em 24/12/2026

Decisão: [`D-2026-12-24-AGENDA-FISCAL`](../plano/decisoes/D-2026-12-24-AGENDA-FISCAL.md).

| Fork | Caminhos | Resposta do dono (literal) | Contra a recomendação? |
|---|---|---|---|
| **F-AF-1** Lugar | (a) topo da aba "Obrigações" · (b) aba própria | "Aba própria" | sim |
| **F-AF-2** Confirmar a apuração | (a) na sequência deste plano · (b) fora | "Sim, na sequência (Recomendado)" | não |
| **F-AF-3** Virada do ano | (a) botão de copiar · (b) só avisar | "Sim, botão de copiar (Recomendado)" | não |
| **F-AF-4** Tela até a próxima passada | (a) "Atualizar agora", com rota nova · (b) só avisar o prazo | "Botão "Atualizar agora" (Recomendado)" | não |

Nenhum passou pela `consulta-odoo`: são de lugar, sequência e tamanho desta entrega, não regra de negócio de ERP.

## Escolhas de rotina

- As configurações ficam na aba do calendário, não em "Perfil fiscal": é onde se vê o efeito delas.
- Elas usam o `PUT` do perfil lido com os campos trocados, o padrão de `D-2026-10-15-FE-SIMPLES-PR-A-LACUNAS`. Rota estreita nova foi
  descartada: o defeito está no montador, e o tipo completo o fecha para todas as seções.
- Tabela em `<table>` + `Modal` + `StandardPagination`: o `GenericTable` é do DynamicTable (precedente: `LegalParametersPanel`).
- O catálogo das obrigações do Brasil fica em `lib/paises/br/`, no molde dos contratos gerados. A tela não testa código de obrigação solto.
- O texto diz que o calendário "se atualiza sozinho ao longo do dia": o intervalo é configuração do servidor.

## Fases

| PR | Itens | A revisão deve provar | Handoff |
|---|---|---|---|
| **PR-1** servidor | 1.1–1.6 | rotina e rota pelo mesmo método; trava por empresa; 403 e isolamento entre empresas | ao fechar o PR |
| **PR-2** leitura | 2.1–2.11 | nada sugere entrega; nenhum prazo calculado na tela | ao fechar o PR |
| **PR-3** ações | 3.1–3.7 | conflito e período aberto não perdem o que a pessoa digitou | ao fechar o PR |
| **PR-4** configurações | 4.1–4.8 | o `PUT` não muda campo fora dos 6 | ao fechar o PR |
| **PR-5** IRPJ/CSLL | 5.1–5.5 | confirmação com o valor da prévia; um lançamento só | ao fechar o PR |
| **PR-6** PIS/COFINS | 6.1–6.3 | o mesmo, com o saldo credor | fecha o nó |

O PR-5 e o PR-6 não dependem do PR-1 ao PR-4 no formulário, só no botão do calendário. A ordem acima é a do dono (F-AF-2).

## Dependências de merge

- `dev/perfil-empresa-put-completo` (`L-20261224-111244-6c11`, o `PUT` que apagava campos) · antes do PR-4 · a configuração do ciclo passaria
  pelo mesmo montador e apagaria os mesmos campos. Correção pronta em 24/12, fora deste plano; espera PR e merge.
- `CICLO-FISCAL` 3a a 4h · antes do PR-1 e do PR-2 · os dois mexem no `ComplianceCycleService`, e cada fatia acrescenta código de pendência ao
  catálogo que a tela fecha por teste.
- `CICLO-FISCAL` 4b (`complianceTrackingSince`) e 4g (`baixaCnpjEm`) · antes do PR-4; 4c (`informedInput`) · antes do PR-5 · os campos não
  existem na `main`. A linha acima já cobre as três.
- PR-1 · antes do PR-2 · "Atualizar agora" não teria rota.
- PR-2 · antes do PR-3, do PR-4, do PR-5 e do PR-6 · a aba nasce nele.
- `FE-INCR-RETENCOES-REINF-MIT` PR-2 e PR-3 · em sequência, qualquer ordem · os dois editam `TABS` e `accounting.json`. Com a aba "Obrigações"
  na `main`, Reinf e DCTFWeb ganham destino no catálogo.
- `#1871` (Gitflow, em rascunho) · se entrar, os PRs miram `develop`.

## Pendências de validação externa

- Nenhuma da tela. O prazo do IBS e a dúvida do DAS em feriado municipal são do `CICLO-FISCAL` e chegam prontos na resposta.

## Insumos ausentes

- O tempo de `process()` para uma empresa nunca foi medido. O PR-1 mede antes de fixar a resposta síncrona. Passou de 10 s, para e leva o
  número ao dono: responder na hora e concluir em segundo plano é outro contrato.

## Achados fora de escopo

- `L-20261224-210413-75ab`: nenhuma tela cria o perfil fiscal da empresa nem edita a maior parte dele. Quem respondeu "não sei" ao regime no
  início fica sem perfil, e pendências como "complete o perfil da empresa" não têm para onde levar.
- `L-20261224-111244-6c11`: corrigida em `dev/perfil-empresa-put-completo`; é dependência do PR-4.

## Fichas

Comuns a todos (Gitflow, dono, 24/12/2026, PR #1871): os seis saem de `feature/agenda-fiscal` e voltam para ela. A `feature/agenda-fiscal`
nasce da `develop` com o `executa`, depois de conferir que a `develop` está em dia com a `main`, e volta completa para a `develop` por PR.
Sobreposição, conferir na abertura; Se der errado, reverter o PR (sem migration).

| PR | Branch | Dependências | Tamanho previsto | Aprovação | Depois de pronto |
|---|---|---|---|---|---|
| 1 | `dev/agenda-fiscal-run` | CICLO-FISCAL 4h | 9 arquivos, 350 linhas | revisor | a rota existe; nenhuma tela a usa |
| 2 | `dev/agenda-fiscal-aba` | PR-1 | 13 arquivos, 750 linhas | verde | a aba aparece para todos |
| 3 | `dev/agenda-fiscal-acoes` | PR-2 | 9 arquivos, 450 linhas | verde | dá para marcar e desfazer pela tela |
| 4 | `dev/agenda-fiscal-config` | PR-2 e `6c11` | 9 arquivos, 500 linhas | revisor | configurações pela tela; fecha a `8764` |
| 5 | `dev/agenda-fiscal-irpj` | PR-3 | 12 arquivos, 800 linhas | revisor | confirma IRPJ/CSLL pela tela |
| 6 | `dev/agenda-fiscal-pis` | PR-5 | 10 arquivos, 650 linhas | revisor | confirma PIS/COFINS pela tela; fecha o nó |

O classificador (`node scripts/classe-risco.mjs`) decide a coluna Aprovação na abertura; aqui vai a previsão.

## Write-set

- **PR-1:** `server/src/features/accounting/services/ComplianceCycleService.ts`, `server/src/jobs/ComplianceCycleScheduler.ts`,
  `server/src/features/accounting/dtos/ComplianceCycleDto.ts`, `server/src/controllers/complianceCycleController.ts`,
  `server/src/routes/taxObligations.ts`, `server/src/routes/docs/accounting.tax-obligations.paths.ts`.
- **PR-2 a PR-4:** `my-app/features/accounting/components/calendarioFiscal/**`, `my-app/features/accounting/hooks/useCalendarioFiscal.ts`,
  `my-app/features/accounting/hooks/useCicloConfig.ts`, `my-app/features/accounting/lib/paises/br/obrigacoes.ts`,
  `my-app/features/accounting/lib/companyFiscalProfileForm.ts`, `my-app/lib/services/taxObligations.service.ts`,
  `my-app/lib/services/companyFiscalProfile.service.ts`, `my-app/features/accounting/AccountingView.tsx`,
  `my-app/public/locales/{pt,en}/accounting.json`, `server/src/features/accounting/dtos/__tests__/taxObligationsI18n.test.ts`.
- **PR-5 e PR-6:** `my-app/features/accounting/components/apuracao/**`, `my-app/features/accounting/components/TaxAssessmentPanel.tsx`,
  `my-app/lib/services/taxAssessments.service.ts`.
- **Choke points:** `server/public/openapi.json`, `server/src/features/accounting/dtos/__tests__/dtoShapeSnapshot.test.ts` (e os `.gen.ts` que
  ele grava).
