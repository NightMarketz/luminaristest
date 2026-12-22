# BRIEF — contingência do emissor, o que falta (CONTINGENCIA-EMISSOR)

> **Verdade:** a NFC-e com a SEFAZ fora já sai em contingência, é transmitida por job e tem prazo conferido
> (`NfceContingenciaService.ts:142` e `:195`, verificado). Faltam quatro peças: o aviso de prazo a quem vende, a NF-e 55
> pelo ambiente de contingência da SEFAZ virtual (SVC), a fila e o recibo da NFS-e nacional e o relógio do RPS de São Paulo.
> **Risco:** a peça da NF-e 55 **não** é "o mesmo XML com o tipo trocado", como o PRE-ADR escreveu: o tipo de emissão faz
> parte da chave (`nfeMontagem.ts:337`, verificado). A nota da SVC é outra nota, e a primeira pode ter chegado à SEFAZ. Sem
> tratar a primeira, a mesma venda fica com duas notas autorizadas. A lei já responde (F-CE-1, cl. 11ª-A): número novo e a primeira é cancelada ou inutilizada. As regras técnicas da SVC não
> estão no nosso acervo; a peça começa por transcrevê-las da fonte oficial (CE-PR-4).

```
RESUMO PARA O DONO
O QUE MUDA:     quando a nota em contingência chega perto do prazo, o salão passa a saber: uma faixa na tela e um e-mail
                ao dono e a quem emite. A NF-e (modelo 55) passa a usar o servidor reserva da SEFAZ quando o principal cai.
POR QUÊ:        1) hoje o aviso vai só à equipe da Luminaris, e quem paga a multa é o salão; 2) a NF-e hoje fica parada
                até a SEFAZ voltar; 3) linha 29 da régua; 4) F-PC-1 a F-PC-4, que você decidiu em 22/12.
VALE PARA:      aviso de prazo (NFC-e já; NFS-e quando houver envio por API), NF-e 55 pela SVC, fila e recibo da NFS-e
                nacional. Fica fora: venda com o Luminaris fora do ar, EPEC, formulário de segurança, outros municípios.
COMO FICA:      antes: nota perto do prazo -> aviso só à equipe.
                depois: nota perto do prazo -> faixa na tela + 1 e-mail por unidade -> vencida -> outro e-mail.
                antes: NF-e sem resposta -> espera.   depois: NF-e sem resposta -> SVC autoriza na hora -> a primeira
                nota é conferida quando a SEFAZ volta e, se tiver sido autorizada, é cancelada.
CUSTO E RISCO:  9 PRs de código (4 do aviso, 3 da NF-e, 2 da NFS-e nacional) e 1 emenda de texto em outro BRIEF.
                Todos com revisão independente (lei e documento fiscal). 3 colunas novas, nenhuma tabela nova.
                O que pode dar errado: cancelar a primeira NF-e fora das 24 horas da lei; aí o sistema avisa e uma
                pessoa resolve na SEFAZ.
JÁ RESPONDIDO:  F-CE-1, pela lei: na SVC a NF-e sai com número novo; a primeira é cancelada ou inutilizada depois.
                F-CE-2, pela sessão, por delegação sua ("Decide os outros por mim"): o e-mail sai pela caixa da
                Luminaris, no máximo 10 por dia; acima disso só a faixa na tela, e a equipe é avisada.
VOCÊ DECIDE:    nenhuma decisão.
```

## Contexto

Nó [`CONTINGENCIA-EMISSOR`](../plano/nos/CONTINGENCIA-EMISSOR.md), linha 29 da régua. Este BRIEF detalha o §3 e o §6.2 do
[`PRE-ADR-PROVA-CONTINGENCIA`](../adr/PRE-ADR-PROVA-CONTINGENCIA.md) (Accepted em 22/12/2026). Cobre **só o que sobra** do
que a NFC-e já tem. Não reescreve o `BE-INCR-NFCE-OFFLINE-CAIXA` (queda do nosso servidor) nem o `FE-INCR-NFCE` (BAL-23
e BAL-24: ligar, sair e ver o prazo no documento).

### Contexto fixo (formulário da `sessao-planejamento`)

- **Item:** nó `CONTINGENCIA-EMISSOR`, `docs/plano/nos/CONTINGENCIA-EMISSOR.md`; PRE-ADR §3 e §6.2.
- **Autorização:** dono, chat, 22/12/2026, questionário: "Plano agora, código depois (Recomendado)" e "Passar o Odoo na
  régua inteira" (`D-2026-12-22-LIDER-DE-MERCADO`). Forks: "Aceitar as 7 (Recomendado)", itens 1 a 4 = F-PC-1 (a) a F-PC-4
  (a) (`D-2026-12-22-PROVA-CONTINGENCIA-FORKS`). Cobre este documento e a nota do nó. **Não há `executa`.**
- **Insumos:** PRE-ADR; dossiê `pesquisas-legais/contingencia-emissor-nfe-nfse/relatorio.md`; o código da tabela abaixo;
  `FE-INCR-NFCE-brief.md`; `BE-INCR-DFE-ADN-EMISSOR-brief.md`; `BE-INCR-NFSE-PAULISTANA-brief.md`; nos ramos vizinhos,
  `BE-INCR-RECUPERAR-SENHA-brief.md` (a porta de e-mail) e `BE-INCR-EMAIL-CONECTORES-brief.md`
  (`origin/dev/brief-email-conectores`).
- **Vizinhos:** consome [[X10a]] (transmissão), [[X10i]] (NFS-e por API), a porta de e-mail e [[NFSE-PAULISTANA]]. É
  consumido pelo BRIEF irmão `CONCILIACAO-QUATRO-VIAS` (pendência `CONTINGENCIA_VENCIDA`).

### O que existe hoje (lido nesta sessão)

`ACC` = `server/src/features/accounting`. Grau: V = verificado no arquivo, I = inferido, A = assumido.

| # | Fato | Onde | Grau |
|---|---|---|---|
| H1 | O job calcula três eventos por nota: `PERTO_DO_PRAZO`, `VENCIDA`, `ORFA_FALHOU` | `ACC/dtos/NfceContingenciaDto.ts:47`; `ACC/services/NfceContingenciaService.ts:305-328` | V |
| H2 | O prazo só é conferido para tentativa com `tpEmis = 9`; a janela olha 15 dias para trás; o job leva 50 notas por ciclo, de 2 em 2 minutos | `NfceContingenciaService.ts:313`, `:49`, `:43`; `server/src/jobs/DfePollScheduler.ts:20` | V |
| H3 | O aviso desses eventos vai a um endereço da instância, sem confirmar entrega. O "já avisei" é um mapa na memória do processo, por dia | `DfePollScheduler.ts:58`, `:184-197`, `:222-231` | V |
| H4 | Essa falha já está na caixa: `L-20261125-120209-0523`. O PRE-ADR §3.2 diz que a marca "fica gravada no documento, como o job já faz"; isso vale para outros alertas (`pollAlertedAt`), não para estes | `server/prisma/schema.prisma:2380` (modelo `FiscalDocument`) | V |
| H5 | A nota rejeitada reenviada ganha tentativa nova, com `dhEmi` novo. O prazo muda junto | `NfceContingenciaService.ts:128-135`; `ACC/repositories/FiscalDocumentRepository.ts:229-237` (revisão J) | V |
| H6 | Rotas de hoje: `PUT` e `GET /api/accounting/nfce-contingencia/:unitId`. As duas resolvem o escopo com `resolve`, não com `resolveGovernance`: o contador não as alcança | `server/src/routes/accounting.ts:312-313`; `server/src/controllers/nfceContingenciaController.ts:20` e `:33`; `ACC/services/AccountingScopeResolver.ts:39-41` | V |
| H7 | Funcionário não alcança nenhuma rota das famílias `accounting`, `nfe` e `sales` | `server/src/middleware/tenantMemberGate.ts:62-99` | V |
| H8 | Existe a capacidade `fiscal.issue` do funcionário, e o vínculo guarda as unidades dele | `server/src/features/tenantAccess/domain/capabilities.ts:18-19`; `schema.prisma:4322` (`unitIds`) | V |
| H9 | Emitir = `canEmitFiscalDocument` = qualquer ator com escopo; ler = `canReadFiscalDocument` | `ACC/policies/AccountingPolicy.ts:14-16`, `:215-226` | V |
| H10 | Não há envio de e-mail no servidor. A porta está planejada em outro BRIEF: `EmailDeliveryService.enqueue(scope, pedido, tx?)`, com chave que impede repetir e 4 tentativas (1, 5, 30 e 120 minutos) | busca por `sendMail\|nodemailer\|EmailSender\|MailService\|sendEmail` em `server/src`: 0 arquivos; busca por `smtp\|resend\|mailer\|gmail`: só `lib/outboundHttp.ts` e dois arquivos de `routes/docs`; `BE-INCR-RECUPERAR-SENHA-brief.md` itens 5 e 9 | V (as buscas); A (a porta, sem código) |
| H11 | NF-e 55 com falha de comunicação fica `SENT`; a entrada automática em contingência só vale para NFC-e | `ACC/services/dfeEnvio.ts:61`, `:84-93` | V |
| H12 | O tipo de emissão é o 35º dígito da chave. Trocar o tipo troca a chave e a assinatura | `ACC/models/nfeMontagem.ts:337-343` | V |
| H13 | O validador aceita `tpEmis` de 1 a 9, mas só tem regra para 1 e 9 | `ACC/dtos/NfePayloadDto.ts:68`, `:269-275` | V |
| H14 | A tabela de endereços não tem SVC. A coleta de 29/10 anotou divergência: o Portal Nacional põe o PI na SVC-AN em produção e na SVC-RS em homologação, e há dois domínios para a SVC-AN | `ACC/adapters/dfe/sefaz/sefazEndpoints.data.json:4904`; `sefazConfig.ts:51` | V |
| H15 | Nenhum código de SVC ou EPEC | busca por `\bSVC\b\|SVC-AN\|SVC-RS\|EPEC` em `server/src`: só as notas do H14 e um comentário sem relação (`CashForecastReportService.ts:138`) | V |
| H16 | A nota normal da NFC-e que ficou sem resposta vira "órfã" numa tabela, e o job a resolve: consulta, cancela por substituição ou inutiliza | `schema.prisma:3902`; `NfceContingenciaService.ts:158-162`, `:335-363` | V |
| H17 | NFS-e nacional: o adaptador não existe. O BRIEF dele deixa a nota `SENT` na falha de rede e o job consulta `GET /dps/{id}` (404 = não recebida) | `ACC/adapters/dfe/` (só `manual`, `null`, `sefaz`, `disabled`); `BE-INCR-DFE-ADN-EMISSOR-brief.md:97`, `:227`, `:264-265` | V |
| H18 | Tela: a seção de documentos fiscais existe e é montada no detalhe da venda. A visão de contabilidade conhece a unidade e o modo contador | `my-app/features/accounting/components/dfe/FiscalDocumentsSection.tsx:180`; `my-app/features/accounting/AccountingView.tsx:164` | V |
| H19 | O teste de rotas exige documentação para rota nova. O mínimo de rotas é 160 e fica congelado | `server/src/__tests__/route-spec-wiring.test.ts:44`, `:99` | V |

### O que a lei manda (resumo do dossiê; nada novo de lei neste BRIEF, salvo a linha da NF-e pendente)

| Tipo | Regra | Fonte |
|---|---|---|
| NFC-e | contingência obrigatória; transmitir até o primeiro dia útil seguinte | Aj. SINIEF 19/16 cl. 11ª, I e § 1º II |
| NF-e 55 | contingência facultativa; a SVC autoriza na hora e repassa a nota à SEFAZ de origem | Aj. SINIEF 07/05 cl. 11ª, I e §§ 1º e 2º |
| NF-e 55, nota que ficou sem resposta | "o emitente deverá, após a cessação das falhas": I, cancelar, pela cl. 12ª, as "que retornaram com Autorização de Uso e não se efetivaram, cujas operações foram acobertadas por NF-e emitidas em contingência, observado o inciso III" (redação com efeitos desde 03/08/2026); II, inutilizar a numeração das "que não foram autorizadas". O inciso III (cancelamento pela cl. 12ª-A) só vale para a contingência do inciso IV, não para a SVC | Aj. SINIEF 07/05 cl. 11ª-A, I a III |
| NF-e 55, cancelamento | "prazo não superior a vinte e quatro horas", contado da autorização, sem circulação da mercadoria | Aj. SINIEF 07/05 cl. 12ª |
| NFS-e São Paulo | RPS; converter até o 10º dia seguinte; não prorroga | Decreto municipal 53.151/2012, arts. 88, 90 e 92 |
| NFS-e nacional | recibo "nos termos da documentação técnica"; transmitir depois; **prazo não achado** | Decreto 12.955/2026, arts. 136 a 138 |

As cl. 11ª, 11ª-A, 12ª e 12ª-A foram lidas na cópia oficial de 22/12/2026 do dossiê (D01, `D01_AJ007_05.txt:720`, `:832`,
`:870`, `:950-983`, `:998`; a cópia fica fora do versionamento). Grau: verificado. O CE-17 guarda o trecho literal no dossiê.

**Geração prévia da NF-e 55 (cl. 11ª, IV; fora deste BRIEF).** Desde 03/08/2026 a NF-e emitida "nas operações previstas
para emissão de uma NFC-e", com total abaixo de R$ 200.000 (cl. 9ª, § 5º-D, redação do Aj. 41/26), pode ser gerada antes
e autorizada depois, até o primeiro dia útil seguinte (cl. 11ª, § 7º-A). A original autorizada se cancela em até 168
horas (cl. 12ª-A; a redação nova vale a partir de 05/05/2027). É alternativa à SVC para a venda no balcão com NF-e 55 e não
depende de a SEFAZ ativar a SVC. Não muda o F-PC-2 (a): fica fora de escopo, na caixa como `L-20261222-194935-292e`.
Não li a regra técnica dessa forma (tipo de emissão, aceitação por UF).

### Três quedas diferentes

| Quem caiu | O que o servidor vê | Quem trata |
|---|---|---|
| A SEFAZ (ou a prefeitura, ou o ambiente nacional) | falha de comunicação no envio (`isFalhaDeComunicacao`) | **este BRIEF** e o código da NFC-e que já existe |
| O servidor do Luminaris | nada: o caixa não alcança o sistema | `BE-INCR-NFCE-OFFLINE-CAIXA` (fora daqui) |
| A internet do salão | o mesmo que acima. Com assinador local, o servidor vê "transporte indisponível", que **não** liga contingência (`ACC/ports/DfeEmissorPort.ts:150-160`) | `BE-INCR-NFCE-OFFLINE-CAIXA`; o alerta de transporte já existe, só para a equipe |

## Escolhas tomadas (rotina; a sessão decidiu e declara)

- **E-1. Um e-mail por unidade, por evento e por ciclo do job**, listando as notas. O PRE-ADR diz "um aviso por documento e
  por evento": cada nota continua avisada uma vez por evento, mas notas do mesmo ciclo vão na mesma mensagem. Motivo:
  notas emitidas no mesmo dia vencem no mesmo instante; 50 notas dariam 50 e-mails iguais.
- **E-2. A marca é o prazo avisado, gravado no documento** (duas colunas, uma por evento). Avisa de novo só se o prazo
  mudar, o que acontece quando a nota rejeitada é reenviada (H5). Nenhum outro código precisa limpar a marca.
- **E-3. A marca e a mensagem nascem na mesma transação**; o envio é da porta de e-mail, que tenta de novo. Segue o
  PRE-ADR §3.3. As 4 tentativas somam 156 minutos e cabem nas 4 horas do aviso de "perto do prazo".
- **E-4. A tela não depende do e-mail.** A lista de avisos é calculada na leitura. Sai antes (CE-PR-1 e CE-PR-3).
- **E-5. Rota nova só para o dono.** Usa `resolve`, como as de hoje (H6). **O contador não alcança** (responde 404
  `UNIT_NOT_FOUND`) e a faixa não é montada no modo contador. Não é rota pública: nada muda em
  `server/src/middleware/auth.ts`, e não há entrada `exact` nem `prefix` nova.
- **E-6. Funcionário não alcança a rota.** `tenantMemberGate.ts` não muda; ele recebe 403 `MEMBER_ROUTE_NOT_ENABLED`.
  Quem tem `fiscal.issue` na unidade recebe o e-mail, não a faixa. Lacuna `L-20261222-194008-d60c`.
- **E-7. "Quem emite"** = o dono da conta mais os funcionários ativos com `fiscal.issue` cujo vínculo cobre a unidade. O
  contador não recebe (F-PC-4 fala em dono e quem emite). Até 20 endereços por mensagem (limite da porta); o dono vai
  primeiro e o que passar de 20 fica registrado na trilha.
- **E-8. A rota e o contrato do aviso não levam "NFC-e" no nome**, porque a NFS-e usa o mesmo aviso (peças 3 e 4).
- **E-9. O aviso à equipe por webhook não muda.** A falha dele é a lacuna `0523`, fora deste nó.
- **E-10. NF-e 55: confere a SVC antes de gastar número.** O passo que pode recusar (consulta de status da SVC, sem
  efeito) vem antes dos que não têm volta (número novo, nota órfã).
- **E-11. NF-e 55: a nota original autorizada com a nota da SVC rejeitada não é adotada sozinha.** Vira aviso
  `ORFA_FALHOU` e uma pessoa decide. É raro e errar aqui cancela a nota boa.
- **E-12. NFS-e nacional: a nota só entra na fila (`CONTINGENCY`) depois que a consulta disser que não foi recebida.** O
  PRE-ADR fala em fila com `CONTINGENCY`; o BRIEF do adaptador deixa `SENT` até consultar (H17). As duas coisas valem, em
  sequência. O número da DPS é o mesmo no reenvio (Decreto 12.955/2026, art. 124 § 3º).
- **E-13. Peça 4 não é código deste nó** (PRE-ADR, escolha 7). O texto da emenda está em "O que cada vizinho precisa mudar".
- **E-14. Certificado vencido durante a contingência:** a transmissão falha a cada ciclo e o aviso de prazo sai igual.
  O texto do aviso manda conferir o certificado. O alerta de validade do certificado é de outro nó.
- **E-15. Sem lançamento no razão.** Nenhum item lê nem grava `JournalEntry`. Não há leitura por `findBySource`.

Consulta ao Odoo: as respostas do PRE-ADR §4 seguem valendo (faixa de aviso na tela; job sem teto; erro de conteúdo não
reenvia sozinho). Nenhuma dúvida nova de produto apareceu; os dois forks novos são fiscal e de contrato entre BRIEFs.

## Checklist numerado (um commit por item, id no título)

### CE-PR-1 — ler os avisos (servidor, sem e-mail)

- **CE-1. Contrato** `ACC/dtos/ContingenciaAvisoDto.ts`: `ContingenciaAvisoSchema` e `ContingenciaAvisosViewSchema`
  (esboço abaixo), `.strict()`. O item `alertas` do `ContingenciaTickSummarySchema` ganha `prazo` (opcional). Snapshot de
  shape e o arquivo gerado de `my-app/types/contracts/accounting/`.
- **CE-2. Regra pura** `ACC/models/contingenciaAviso.ts`: `eventoDoPrazo(agora, prazo)`, `acaoDoAviso(status, evento)` e
  `agruparPorUnidade(alertas)`. O `conferirPrazo` do serviço passa a chamar `eventoDoPrazo`, **sem mudar**
  `prazoTransmissao` nem `alertaDePrazo` (`ACC/models/nfceContingencia.ts:24` e `:46`). Teste unitário.
- **CE-3. Repositório:** `listContingenciaNaoAutorizadaDaUnidade(scope, limite)` e `countContingenciaNaoAutorizada(scope)`
  no repositório de documentos; `listOrfasFalhasDaUnidade(scope, limite)` no da contingência. Sem a janela de 15 dias:
  a tela mostra a vencida até ela ser autorizada. Limite 200.
- **CE-4. Serviço:** `NfceContingenciaService.avisos(scope)`. Exige `canReadFiscalDocument`. Lê só o ambiente da emissão
  configurada (`selectDfeEmissor`); sem emissão ligada, devolve lista vazia.
- **CE-5. Rota** `GET /api/accounting/contingencia-avisos/:unitId` (controlador de hoje, `resolve` com `access: 'read'`),
  documentação em `routes/docs/accounting.nfce-contingencia.paths.ts` e `server/public/openapi.json` regenerado. Teste de
  integração: dono 200; contador 404; funcionário 403; outra unidade 404. O mínimo de rotas (160) não muda.

### CE-PR-2a — finalidade e reserva na porta de e-mail — **depois da porta de e-mail na `main`**

- **CE-7. Finalidade** `FISCAL_DEADLINE_NOTICE: 'PLATFORM'` em `EMAIL_PURPOSE_SENDER`
  (`server/src/features/email/dtos/EmailDto.ts`, arquivo do vizinho; F-CE-2 (b)) e o modelo `fiscalDeadlineNotice` em pt e
  en. Sem dado de cliente: traz a unidade, o evento, a quantidade, o prazo em horário de Brasília, até 10 numerações e o
  endereço da tela.
- **CE-32. Reserva por finalidade:** tabela `EMAIL_PURPOSE_DAILY_CAP` no mesmo arquivo, com `FISCAL_DEADLINE_NOTICE: 10`.
  A conta entra na **mesma instrução** que assume o envio e já confere o teto de 40 (item 7 do vizinho): mensagens da
  finalidade enviadas ou em envio nas últimas 24 horas móveis. Passou de 10: a mensagem vira `FAILED` com
  `platform_quota_purpose` e o alerta da equipe dispara, como no teto geral. Nenhuma outra finalidade muda.

### CE-PR-2b — marcar e enfileirar o e-mail — **depois do CE-PR-2a**

- **CE-6. Colunas** em `FiscalDocument`: `contingenciaAvisoPertoPrazo` e `contingenciaAvisoVencidaPrazo` (`DateTime?`);
  em `NfceContingenciaOrfa`: `avisoFalhaAt` (`DateTime?`). Migration só com `ADD COLUMN`.
- **CE-8. Marcar com compare-e-grava:** `UPDATE … SET <coluna> = :prazo WHERE id = :id AND (<coluna> IS NULL OR <coluna>
  <> :prazo)`. Só quem alterou a linha "ganhou" o aviso. O mesmo para a órfã (`avisoFalhaAt IS NULL`).
- **CE-9. `ContingenciaAvisoService.registrar(alertas)`**, chamado no fim do `tick`: por unidade e evento, numa
  transação: marca (CE-8); se alguma nota foi ganha, lista os destinatários (E-7) pela porta
  `FiscalNoticeRecipientsPort`, chama `enqueue(scope, pedido, tx)` com a chave
  `cont:<evento>:<unitId>:<ambiente>:<16 hex do resumo dos ids e prazos>` e grava a trilha
  `dfe.contingency_notice_queued`. Falha numa unidade não impede as outras; o erro vai ao log e o próximo ciclo refaz.
- **CE-10. Ligações:** `factory.ts` (serviço e porta de destinatários sobre o repositório de vínculos e o de usuários);
  `auditCanonical.ts` (evento novo: `unitId`, `ambiente`, `evento`, `documentCount`, `recipientCount`, `messageId`).
  `PurgeDeletedRecords.ts` não muda: não há tabela nova.

### CE-PR-3 — a faixa e a lista (tela)

- **CE-11. Cliente e gancho:** `dfeService.getContingenciaAvisos(unitId)` e `useContingenciaAvisos(unitId)`, que relê a
  cada 120 segundos e ao voltar para a aba.
- **CE-12. Faixa `ContingenciaAvisoBanner`:** uma linha por evento presente, com a quantidade e o prazo mais próximo, e
  o botão "Ver notas". Sem aviso, não ocupa espaço. `role="status"`; vencida usa `role="alert"`.
- **CE-13. Lista `ContingenciaAvisosPanel`:** número e série, tipo, situação, prazo, o que fazer (`acao`) e o atalho para
  o documento. Quatro estados: carregando, vazio ("Nenhuma nota perto do prazo"), erro com "Tentar de novo", sem
  permissão. Quando `truncado`, diz "mostrando 200 de N".
- **CE-14. Montagem:** no topo da `FiscalDocumentsSection` e no topo da `AccountingView`, **só fora do modo contador**.
  Textos em pt e en no namespace `accounting` (`dfe.contingenciaAviso.*`); rótulos de evento em `dfeLabels.ts`.

### CE-PR-4 — NF-e 55 pela SVC: fonte, endereços e validação (sem comportamento)

- **CE-15. Transcrição da fonte oficial** em `docs/accounting/fontes-oficiais/` (com a linha no `MANIFEST.md`): do MOC da
  NF-e e do Portal Nacional, (a) os valores de `tpEmis` da SVC-AN e da SVC-RS; (b) se `dhCont` e `xJust` são exigidos;
  (c) qual UF usa qual SVC, por ambiente; (d) o que a SVC responde quando a SEFAZ de origem não a ativou; (e) o código de
  "serviço em operação" do status; (f) a regra de duplicidade por número e série; (g) a regra da data de emissão.
  **Sem (a) a (e), o CE-PR-5 não começa.**
- **CE-16. Endereços:** bloco novo de SVC em `sefazEndpoints.data.json`, por UF, ambiente e serviço (autorização,
  consulta, status), cada linha com a fonte e a data. `sefazConfig.ts` ganha `svcDaUf(uf, ambiente)` e
  `endpointSvc(uf, ambiente, servico)`. A divergência do PI (H14) se resolve pela fonte; UF sem linha confirmada fica
  sem SVC e a nota espera, como hoje.
- **CE-17. Trecho literal das cl. 11ª, I, 11ª-A e 12ª** do Aj. SINIEF 07/05 gravado no relatório do dossiê, da cópia de
  22/12/2026. Se um `legal.py baixar` novo acusar mudança nessas cláusulas, para e volta ao planejamento.
- **CE-18. Validador:** em `NfePayloadDto.ts`, tipo de SVC só no modelo 55 (na NFC-e a SVC não autoriza:
  `BE-INCR-NFCE-brief.md:158`) e as regras de `dhCont` e `xJust` que o CE-15 achar. Snapshot de shape se o shape mudar.

### CE-PR-5 — NF-e 55 pela SVC: o envio (F-CE-1 (a)); nasce desligado

- **CE-19. Regra pura** `ACC/models/nfeSvc.ts`: `paraSvc(semNumero, { tpEmis, dhCont, xJust })`. Recusa modelo 65.
- **CE-20. Porta e adaptador:** capacidade `contingenciaSvc` (nasce `false`) e `statusSvc(uf, ambiente)` em
  `DfeEmissorPort.ts`; no `SefazNfeEmissor`, o endereço do envio e da consulta sai do tipo de emissão da chave.
- **CE-21. `NfeSvcContingenciaService.aoFalharComunicacao`:** (1) `statusSvc`; fora do ar ou UF sem linha: nada muda, a
  nota fica `SENT`. (2) Em operação, numa transação, com `whenStatusIn: ['SENT']` e a tentativa corrente conferida:
  número novo, tentativa n+1 com o tipo da SVC, nota original gravada como órfã, trilha `dfe.svc_used`. (3) Depois do
  commit, envia à SVC e aplica o resultado.
- **CE-22. Ligação no envio:** `dfeEnvio.ts` chama o item 21 quando `kind = 'NFE'`, `tpEmis = 1`, falha de comunicação e
  a capacidade ligada. Rejeição nunca aciona a SVC.
- **CE-23. Reenvio da tentativa de SVC não recebida:** o `reenviar` de hoje (`FiscalDocumentLifecycleService.ts:1057`)
  mantém o número; com a SEFAZ de origem de volta, a tentativa nova sai normal (`tpEmis = 1`). O implementador lê o
  `reenviar` antes; se ele não remontar o tipo de emissão, isso entra neste item.

### CE-PR-6 — NF-e 55 pela SVC: a nota original e a chave de ligar — **depois do CE-PR-5**

- **CE-24. Resolver a órfã da NF-e 55** (cl. 11ª-A): consulta a chave original na SEFAZ de origem. Autorizada e a nota
  da SVC autorizada: pede o cancelamento (evento 110111), com justificativa fixa. Não achada: pede a inutilização do
  número, pelo serviço que já existe. Cancelamento recusado, ou original autorizada com a nota da SVC não autorizada
  (E-11): órfã `FAILED`, que vira aviso `ORFA_FALHOU`.
- **CE-25. Estado novo da órfã** `CANCELLED` (a da NFC-e usa `CANCELLED_SUBST`). A coluna é texto; sem migration.
- **CE-26. Ligar:** `contingenciaSvc: true` no `SefazNfeEmissor`. `auditCanonical.ts` ganha `dfe.svc_used` (se não
  entrou no CE-21) e `dfe.svc_orphan_resolved`.

### CE-PR-7 e CE-PR-8 — NFS-e nacional — **bloqueados: o adaptador não existe (H17)**

- **CE-27. Parâmetro legal** `PRAZO_CONTINGENCIA_NFSE_NACIONAL`: 1 dia útil, tipo `INTERNO`, fonte "limite interno,
  dono, 22/12/2026, F-PC-3 (a); Decreto 12.955/2026, arts. 136 a 138, não fixa prazo". O implementador confere antes se
  a tabela aceita linha sem endereço e sem resumo da fonte; se não aceitar, para e reporta.
- **CE-28. Prazo e evento:** `prazoNfseNacional(momentoDaFalha, dias, feriados)` (mesmo `ehDiaUtil` da NFC-e); o `tick`
  passa a conferir documentos `NFSE` do adaptador nacional em `SENT` com falha de rede ou em `CONTINGENCY`. O aviso sai
  pelo CE-9, com `prazoTipo: 'INTERNO'` e o texto "prazo interno".
- **CE-29. Fila (E-12):** consulta 404 → `CONTINGENCY`; o job reenvia a mesma DPS, com o mesmo Id, enquanto o serviço
  responder; resultado pelo `applyResult`. Emenda ao item 20 do `BE-INCR-DFE-ADN-EMISSOR`.
- **CE-30. Recibo:** `GET /api/nfe/dfe/documents/:id/recibo-servico` (rota em `server/src/routes/dfe.ts:45`, ao lado do `reenviar`; família `nfe`, só dono;
  documentação em `routes/docs/nfe.paths.ts`). Só para `NFSE` em `SENT` com falha ou `CONTINGENCY`; fora disso, 400
  `recibo_nao_disponivel`. Dados: prestador, tomador, serviço, valor, data, Id da DPS e a frase "Não é documento fiscal".
- **CE-31. Tela (CE-PR-8):** botão "Recibo" no documento, impressão pelo navegador, quatro estados, pt e en.

## Critérios de aceite (DoR)

Aviso (CE-PR-1 a CE-PR-3):

1. **Dado** uma NFC-e emitida em contingência na sexta 18/12/2026 às 21:10 e não autorizada, **quando** o dono chama a
   rota na segunda 21/12 às 20:00, **então** a resposta traz um aviso `PERTO_DO_PRAZO`, com `prazo`
   `2026-12-21T23:59:59-03:00`, `prazoTipo: 'LEGAL'` e `acao: 'AGUARDAR'` — *Verificação:* `nfceContingencia.integration.test.ts`
2. **Dado** a mesma nota na terça 22/12 às 00:00:01, **quando** a rota é chamada, **então** o evento é `VENCIDA` —
   *Verificação:* `contingenciaAviso.test.ts` (unit)
3. **Dado** a mesma nota às 19:00 de segunda (faltam mais de 4 horas), **quando** a rota é chamada, **então** `avisos`
   vem vazio e `pendentes` vale 1 — *Verificação:* integração
4. **Dado** uma nota de contingência rejeitada e dentro do aviso, **quando** a rota é chamada, **então** `acao` é
   `REENVIAR`; e **dado** uma órfã `FAILED`, **então** o evento é `ORFA_FALHOU`, `prazo` é nulo e `acao` é
   `RESOLVER_NA_SEFAZ` — *Verificação:* integração
5. **Dado** uma nota vencida há 20 dias e ainda não autorizada, **quando** a rota é chamada, **então** ela aparece (a
   janela de 15 dias é só do job) — *Verificação:* integração
6. **Dado** o contador ativo da unidade, **quando** chama a rota, **então** recebe 404 `UNIT_NOT_FOUND`; **dado** um
   funcionário com `fiscal.issue`, **então** recebe 403 `MEMBER_ROUTE_NOT_ENABLED`; **dado** ninguém logado, **então**
   401 — *Verificação:* integração e `tenantMemberGate.integration.test.ts`
7. **Dado** 3 notas da mesma unidade que entram em "perto do prazo" no mesmo ciclo, **quando** o job roda, **então**
   existe 1 mensagem `QUEUED` com as 3, 1 linha de trilha `dfe.contingency_notice_queued` com `documentCount: 3` e as 3
   notas com `contingenciaAvisoPertoPrazo` igual ao prazo — *Verificação:* `contingenciaAviso.integration.test.ts`
8. **Dado** o critério 7 cumprido, **quando** o job roda de novo, **então** nenhuma mensagem nova e nenhuma linha de
   trilha nova — *Verificação:* integração
9. **Dado** dois ciclos disparados ao mesmo tempo sobre as mesmas notas (`Promise.all`), **quando** terminam, **então**
   existe 1 mensagem e 1 linha de trilha — *Verificação:* integração, `--runInBand`
10. **Dado** uma nota já avisada, rejeitada e reenviada em contingência no dia seguinte, **quando** o prazo novo entra
    na janela, **então** sai uma mensagem nova, com o prazo novo — *Verificação:* integração
11. **Dado** a porta de e-mail sem configuração, **quando** o job roda, **então** a marca fica gravada, a mensagem fica
    `FAILED` com `platform_mail_not_configured` (comportamento da porta), o job não falha e a rota continua mostrando
    o aviso — *Verificação:* integração
12. **Dado** a transação do CE-9 interrompida antes do commit, **quando** o ciclo seguinte roda, **então** não há marca
    nem mensagem da primeira tentativa e o aviso sai uma vez — *Verificação:* integração (erro injetado no `enqueue`)
13. **Dado** uma unidade com o dono, um funcionário ativo com `fiscal.issue` naquela unidade, um com `fiscal.issue` em
    outra unidade e um revogado, **quando** o aviso é enfileirado, **então** `to` tem o dono e o primeiro funcionário,
    nessa ordem — *Verificação:* integração
14. **Dado** duas unidades do mesmo dono, com notas perto do prazo só na unidade A, **quando** o job roda, **então** a
    mensagem cita só a unidade A e a rota da unidade B devolve lista vazia — *Verificação:* integração
29. **Dado** 10 mensagens `FISCAL_DEADLINE_NOTICE` enviadas nas últimas 24 horas e 12 de outras finalidades, **quando**
    a 11ª do aviso é assumida, **então** ela fica `FAILED` com `platform_quota_purpose`, o alerta da equipe dispara, a
    marca no documento fica, a rota continua mostrando o aviso, e uma `PASSWORD_CHANGED_NOTICE` enfileirada em seguida
    é enviada — *Verificação:* integração (porta de e-mail)
15. **Dado** nenhuma nota em contingência, **quando** o job roda e a rota é chamada, **então** nenhuma mensagem, e a
    resposta é `{ avisos: [], total: 0, pendentes: 0, truncado: false }` — *Verificação:* integração

Tela (CE-PR-3), checklist binário:

- [ ] Sem aviso, a faixa não renderiza nenhum elemento; com aviso, mostra a quantidade e o prazo em dd/mm hh:mm de
  Brasília — *Verificação:* `vitest`
- [ ] Carregando mostra `aria-busy`; erro mostra a mensagem e o botão "Tentar de novo", que refaz a chamada; 403 mostra
  "Você não tem permissão para ver os avisos" — *Verificação:* `vitest`
- [ ] No modo contador a faixa não é montada e nenhuma chamada à rota é feita — *Verificação:* `vitest`
- [ ] A 375 px de largura a lista não tem rolagem horizontal e todo controle tem ao menos 24 px de altura (WCAG 2.2, 2.5.8) —
  *Verificação:* `runbook-tela` (Playwright, `--device="iPhone 13"`)
- [ ] Só com Tab, Shift+Tab, Enter e Esc: abrir a lista, ir ao documento e fechar, com o foco voltando ao botão —
  *Verificação:* `vitest`
- [ ] Toda chave `dfe.contingenciaAviso.*` existe em pt e em en — *Verificação:* teste de paridade i18n

NF-e 55 pela SVC (CE-PR-4 a CE-PR-6):

16. **Dado** uma NF-e 55 normal com falha de comunicação e a SVC da UF em operação, **quando** o envio termina,
    **então** o documento tem tentativa n+1 com o tipo de emissão da SVC, número novo, a nota original gravada como
    órfã `PENDING` e, com a resposta da SVC, status `AUTHORIZED` — *Verificação:* `nfeSvc.integration.test.ts`
17. **Dado** a mesma falha com a SVC fora do ar, sem ativação ou sem linha para a UF, **quando** o envio termina,
    **então** o documento segue `SENT`, com o mesmo número, sem tentativa nova e sem órfã — *Verificação:* integração
18. **Dado** uma NF-e 55 **rejeitada** pela SEFAZ, **quando** o envio termina, **então** a SVC não é chamada —
    *Verificação:* unit (`dfeEnvio`)
19. **Dado** duas chamadas simultâneas do item CE-21 para o mesmo documento, **quando** terminam, **então** existe uma
    tentativa nova, um número consumido e uma órfã — *Verificação:* integração, `--runInBand`
20. **Dado** o processo interrompido depois do commit do CE-21 e antes do envio, **quando** o job roda, **então** a
    consulta vai ao endereço da SVC e o ciclo de "não recebida" de hoje libera o `reenviar`; nenhum número a mais é
    consumido — *Verificação:* integração
21. **Dado** a órfã cuja consulta na SEFAZ de origem responde "autorizada" e a nota da SVC autorizada, **quando** o job
    roda, **então** sai o pedido de cancelamento e a órfã fica `CANCELLED`; **dado** a resposta "não consta",
    **então** sai o pedido de inutilização e a órfã fica `VOID_REQUESTED` — *Verificação:* integração
22. **Dado** o cancelamento recusado (por exemplo, fora das 24 horas), **quando** o job roda, **então** a órfã fica
    `FAILED` e a rota de avisos mostra `ORFA_FALHOU` com `acao: 'RESOLVER_NA_SEFAZ'` — *Verificação:* integração
23. **Dado** uma NFC-e (modelo 65), **quando** se monta o payload com tipo de emissão de SVC, **então** o validador
    recusa — *Verificação:* unit (`NfePayloadDto`)
24. **Dado** a SEFAZ que volta enquanto 10 NF-e esperam em `SENT`, **quando** o job roda, **então** cada uma segue o seu
    caminho (consulta pela chave) e nenhuma vai à SVC depois da volta — *Verificação:* integração

NFS-e nacional (CE-PR-7 e CE-PR-8), a recontar quando o adaptador existir:

25. **Dado** uma DPS com falha de rede na quinta 24/12/2026 às 15:00 e o parâmetro em 1 dia útil, **quando** o prazo é
    calculado, **então** vale `2026-12-28T23:59:59-03:00` (25/12 é feriado nacional; 26 e 27 são fim de semana) e o
    aviso traz `prazoTipo: 'INTERNO'` — *Verificação:* unit
26. **Dado** a consulta que responde 404, **quando** o job roda, **então** o documento vai a `CONTINGENCY` e o reenvio
    seguinte usa o mesmo Id de DPS — *Verificação:* integração
27. **Dado** um documento `AUTHORIZED`, **quando** se pede o recibo, **então** 400 `recibo_nao_disponivel`; **dado** um
    em `CONTINGENCY`, **então** 200 com a frase "Não é documento fiscal" — *Verificação:* integração
28. **Dado** o parâmetro trocado para 3 dias úteis com vigência nova, **quando** o prazo é calculado, **então** usa 3,
    sem mudança de código — *Verificação:* unit

- [ ] **Não funcional:** a rota de avisos responde com p95 ≤ 500 ms no servidor, com 200 notas em contingência na unidade
  e 50 mil lançamentos no tenant (destino §14, "Desempenho, lista"), medido no 19º de 20 pedidos — *Verificação:* integração
- [ ] **Não funcional:** um ciclo do job com 50 notas no aviso faz no máximo 1 transação e 1 mensagem por unidade e por
  evento — *Verificação:* integração (conta as mensagens)
- [ ] **Não funcional:** tela usável a 375 px e só pelo teclado, WCAG 2.2 nível AA (destino §14, linha 20) —
  *Verificação:* `runbook-tela`

## Bordas, por contrato

| Borda | `GET contingencia-avisos` | `ContingenciaAvisoService.registrar` | SVC (`aoFalharComunicacao`) | Órfã da NF-e 55 |
|---|---|---|---|---|
| Dado antigo | nota em contingência anterior ao deploy aparece na primeira leitura | colunas nulas: o primeiro ciclo avisa uma vez, numa mensagem por unidade e evento | documento `SENT` antigo não vai à SVC: só o envio que falha agora | não há órfã de NF-e 55 anterior |
| Repetição | leitura; sem efeito | a marca recusa; chave igual na porta devolve `DUPLICATE` | `whenStatusIn` e tentativa corrente conferida: a segunda não altera nada | órfã fora de `PENDING` não é reprocessada |
| Concorrência | — | compare-e-grava (CE-8): um processo ganha cada nota | a transação que chega depois não acha `SENT` com a tentativa esperada | o rodízio do job é de um processo; dois processos: o `UPDATE` de status com condição decide |
| Uso errado | unidade de outro dono: 404; `unitId` apagado: 200 com `unitDeleted` (leitura) | alerta de documento que sumiu: ignora e loga | modelo 65: recusa por regra pura | chave que não é do documento: não acontece (vem da tabela) |
| Quem pode | dono (`resolve` + `canReadFiscalDocument`). Contador 404. Funcionário 403. Público 401 | job (escopo interno da linha) | o envio de quem emite | job |
| Contagem | 200 linhas; `total` diz quantas existem | 20 destinatários por mensagem; 10 mensagens da finalidade em 24 horas móveis, contadas na instrução que assume o envio | sem teto de tentativas: uma por envio que falha | `tentativas` da órfã, como hoje |
| Limite que recusa × só impresso | 200 corta a lista e marca `truncado` | passou de 20: os demais ficam de fora, com `recipientsOmitted` na trilha | UF sem linha: não tenta | cancelamento fora do prazo: quem recusa é a SEFAZ |
| Efeito ao lado | nenhum | `EmailMessage`, trilha, 2 colunas | número consumido, tentativa, órfã, trilha | evento de cancelamento ou pedido de inutilização |
| Formato gravado | — | prazo em UTC na coluna; chave `cont:…` | `tpEmis` no payload da tentativa | `status` da órfã: `PENDING`, `CANCELLED`, `VOID_REQUESTED`, `FAILED` |

### O que acontece se cair entre os passos

| Fluxo | Queda | Estado que fica | Quem retoma |
|---|---|---|---|
| Aviso (CE-9) | antes do commit | nada gravado | o próximo ciclo, em 2 minutos |
| Aviso | depois do commit, antes do envio | marca e mensagem `QUEUED` | o agendador da porta de e-mail |
| Aviso | envio falha 4 vezes, ou a reserva de 10 estourou | mensagem `FAILED`; a faixa continua | a equipe vê o alerta da porta; não há reenvio por este nó |
| SVC (CE-21) | depois do status, antes da transação | nada mudou; nota `SENT` | o job consulta a chave original, como hoje |
| SVC | depois do commit, antes do envio | `SENT` com tentativa de SVC não enviada; órfã `PENDING` | o job consulta na SVC; "não recebida" libera o `reenviar` (critério 20) |
| SVC | SVC autorizou e a resposta se perdeu | `SENT` | o job consulta na SVC e aplica |
| Órfã (CE-24) | depois do pedido de cancelamento, antes de gravar | órfã `PENDING` | o próximo ciclo consulta: já cancelada conta como resolvida |
| NFS-e (CE-29) | entre a consulta 404 e a transição | `SENT` | o próximo ciclo consulta de novo |

## Contratos (esboço)

```ts
// ACC/dtos/ContingenciaAvisoDto.ts (CE-1)
const AMBIENTE = z.enum(['producao', 'homologacao']);
export const CONTINGENCIA_EVENTOS = ['PERTO_DO_PRAZO', 'VENCIDA', 'ORFA_FALHOU'] as const;
export const ContingenciaAvisoSchema = z.object({
  evento: z.enum(CONTINGENCIA_EVENTOS),
  kind: z.enum(['NFCE', 'NFE', 'NFSE']),
  documentId: z.string(),
  saleId: z.string(),
  ambiente: AMBIENTE,
  serie: z.number().int().nullable(),
  numero: z.string().nullable(),                         // BigInt como texto
  status: z.string(),                                    // o status do documento, como gravado
  prazo: z.string().datetime({ offset: true }).nullable(), // nulo em ORFA_FALHOU
  prazoTipo: z.enum(['LEGAL', 'INTERNO']).nullable(),
  acao: z.enum(['AGUARDAR', 'REENVIAR', 'RESOLVER_NA_SEFAZ']),
}).strict();
export const ContingenciaAvisosViewSchema = z.object({
  unitId: z.string(),
  geradoEm: z.string().datetime({ offset: true }),
  pendentes: z.number().int(),                           // notas em contingência sem autorização, com ou sem aviso
  total: z.number().int(),
  truncado: z.boolean(),
  avisos: z.array(ContingenciaAvisoSchema).max(200),     // ordem: prazo crescente; ORFA_FALHOU por último
}).strict();

// ACC/models/contingenciaAviso.ts (CE-2)
// acaoDoAviso: REJECTED | DENIED -> REENVIAR; ORFA_FALHOU -> RESOLVER_NA_SEFAZ; o resto -> AGUARDAR

// ACC/ports/FiscalNoticePorts.ts (CE-9)
export interface FiscalNoticeRecipientsPort {
  /** Dono primeiro; depois funcionários ACTIVE com `fiscal.issue` cujo `unitIds` é nulo ou contém a unidade. */
  listar(scope: AccountingScope): Promise<{ emails: string[]; omitidos: number }>;
}

// pedido à porta de e-mail (contrato do vizinho, `SendEmailRequest`)
// { sender: 'PLATFORM', purpose: 'FISCAL_DEADLINE_NOTICE', idempotencyKey: 'cont:<evento>:<unitId>:<ambiente>:<hex16>',
//   to, templateKey: 'fiscalDeadlineNotice', locale: 'pt', vars: { evento, quantidade, prazoBrasilia, numeros, link } }

// ACC/ports/DfeEmissorPort.ts (CE-20)
// capabilities.contingenciaSvc?: boolean
// statusSvc?(uf: string, ambiente: DfeAmbiente): Promise<'EM_OPERACAO' | 'FORA'>   // nunca lança por rede: devolve 'FORA'
```

```prisma
// CE-6 — só ADD COLUMN
model FiscalDocument {
  contingenciaAvisoPertoPrazo   DateTime? // o prazo já avisado como "perto"; difere do prazo atual => avisa de novo
  contingenciaAvisoVencidaPrazo DateTime?
}
model NfceContingenciaOrfa {
  avisoFalhaAt DateTime?
}
```

`locale`: `pt` fixo até haver preferência de idioma lida no servidor (assumido; o modelo já nasce em pt e en).

## Testes-guarda que falhariam hoje

- `GET /api/accounting/contingencia-avisos/:unitId` responde 404 de rota (critérios 1 a 6).
- Reiniciar o processo e rodar o job avisa de novo a mesma nota (H3); o critério 8, com processo novo, pega isso.
- NF-e 55 com falha de comunicação e SVC simulada em operação fica `SENT` (critério 16).
- Payload modelo 65 com tipo de emissão 6 passa no validador (critério 23; H13).

## Fases

| Fase | PRs | Testam-se juntos | O que a revisão da noite deve conseguir provar | Comando | Invariantes | Handoff |
|---|---|---|---|---|---|---|
| A — aviso | CE-PR-1, CE-PR-2a, CE-PR-2b, CE-PR-3 | 1 sozinho; 2a com a porta de e-mail; 2b com o 2a; 3 com o 1 | nota a 3 h do prazo gera 1 aviso e o segundo ciclo não gera outro; falha do e-mail não apaga a marca; a 11ª mensagem do dia não sai e a de senha sai; contador 404 e funcionário 403 | `npx jest src/controllers/__tests__/nfceContingencia.integration.test.ts --selectProjects integration --runInBand` e o teste do CE-9 | `prazoTransmissao` e `alertaDePrazo` sem diff; o webhook da equipe sem diff; `auth.ts` e `tenantMemberGate.ts` sem diff | fim de cada PR |
| B — NF-e 55 | CE-PR-4, CE-PR-5, CE-PR-6 | 4 sozinho; 5 com a capacidade desligada; 6 liga | rejeição nunca vai à SVC; número novo só com SVC em operação; a original autorizada é cancelada, a não recebida é inutilizada; duas chamadas dão uma tentativa | `npx jest src/features/accounting/services/__tests__/nfeSvc.integration.test.ts --selectProjects integration --runInBand` | nenhuma mudança no caminho da NFC-e (`tpEmis = 9`); nenhum reenvio às cegas da nota original (`dfeEnvio.ts:24-28`) | fim de cada PR |
| C — NFS-e nacional | CE-PR-7, CE-PR-8 | os dois | o prazo de 24/12 dá 28/12; o reenvio usa o mesmo Id; o recibo diz "Não é documento fiscal" e não sai para nota autorizada | testes do critério 25 a 28 | o número da DPS não é reusado por outro documento | fim de cada PR |

Sem `integration/<nome>`: nenhuma peça quebra a `main` sozinha. O CE-PR-5 entra desligado e o CE-PR-6 liga.

### Fichas prontas

Contagem refeita arquivo a arquivo (lista no Write-set). Gerados não contam: `server/public/openapi.json` e
`my-app/types/contracts/accounting/*.gen.ts`. O snapshot `__dto-shapes__.json` conta.

| PR | Branch | Destino | Sobreposição | Dependências | Tamanho | Aprovação | Depois de pronto | Se der errado |
|---|---|---|---|---|---|---|---|---|
| CE-PR-1 | `dev/contingencia-avisos-leitura` | `main` | conferir PRs abertos em `routes/accounting.ts`, `NfceContingenciaService.ts` e `__dto-shapes__.json` | nenhuma | 14 arquivos, ~520 linhas | revisor (lei e documento fiscal) | a rota existe; nada muda na tela | `git revert`; sem dado gravado |
| CE-PR-2a | `dev/contingencia-avisos-porta` | `main` | `EmailDto.ts` e o serviço de envio, que são do vizinho | porta de e-mail (PR-0 a PR-2 do `BE-INCR-RECUPERAR-SENHA`) na `main` | 6 arquivos, ~250 linhas (assumido: os arquivos da porta ainda não existem) | revisor | nada muda para quem usa | `git revert` |
| CE-PR-2b | `dev/contingencia-avisos-email` | `main` | `schema.prisma`, `factory.ts`, `auditCanonical.ts` | CE-PR-1 e CE-PR-2a | 12 arquivos, ~620 linhas | revisor | o salão passa a receber e-mail; configurar a caixa da instância | `git revert`; as 3 colunas ficam órfãs; e-mail já enviado não volta |
| CE-PR-3 | `dev/contingencia-avisos-tela` | `main` | `FiscalDocumentsSection.tsx`, `AccountingView.tsx`, locales | CE-PR-1 | 11 arquivos, ~600 linhas | revisor | a faixa aparece para o dono | `git revert` |
| CE-PR-4 | `dev/nfe-svc-fonte` | `main` | `sefazEndpoints.data.json`, `NfePayloadDto.ts` | nenhuma | 9 arquivos, ~450 linhas fora o JSON de dados | revisor | nada muda para quem usa | `git revert` |
| CE-PR-5 | `dev/nfe-svc-envio` | `main` | `dfeEnvio.ts`, `SefazNfeEmissor.ts`, `factory.ts` | CE-PR-4; NF-e 55 transmitindo ([[X10a]]) | 12 arquivos, ~750 linhas | revisor | nada: nasce desligado | `git revert` |
| CE-PR-6 | `dev/nfe-svc-orfa` | `main` | `NfceContingenciaService.ts`, `auditCanonical.ts` | CE-PR-5 | 9 arquivos, ~600 linhas | revisor | NF-e sem resposta passa a sair pela SVC | desligar a capacidade (1 linha) ou `git revert`; nota já autorizada na SVC e cancelamento já pedido não voltam |
| CE-PR-7 | `dev/nfse-nacional-fila` | `main` | arquivos do adaptador nacional | adaptador nacional na `main` ([[X10i]]); CE-PR-2b | 13 arquivos, ~700 linhas (assumido) | revisor | fila e aviso da NFS-e nacional | `git revert`; a linha do parâmetro fica |
| CE-PR-8 | `dev/nfse-nacional-recibo-tela` | `main` | `FiscalDocumentsSection.tsx`, locales | CE-PR-7 | 6 arquivos, ~350 linhas (assumido) | revisor | botão "Recibo" | `git revert` |

O aviso por e-mail foi cortado em dois PRs porque a reserva (CE-32) mexe no serviço de envio do vizinho; junto, passaria de 15.

## Forks

| Fork | Pergunta | Opções, com o custo de cada | Recomendação | Fonte | Status |
|---|---|---|---|---|---|
| **F-CE-1** | Na SVC, a NF-e 55 sai com que número, e o que se faz com a nota que ficou sem resposta? | (a) número novo; a original é cancelada, se autorizada, ou tem o número inutilizado · (b) mesmo número, só o tipo de emissão muda · (c) não usar a SVC quando não se sabe se a original chegou | **(a) — respondido pela lei.** A SVC é o inciso I da cl. 11ª. A cl. 11ª-A manda cancelar as notas pendentes que voltaram autorizadas e inutilizar a numeração das não autorizadas; inutilizar o número só faz sentido se a nota de contingência usou outro | Aj. SINIEF 07/05, cl. 11ª, I, e cl. 11ª-A, I e II (cópia de 22/12/2026, `D01_AJ007_05.txt:950-983`); `nfeMontagem.ts:337` | **RESPONDIDO** |
| **F-CE-2** | De que caixa sai o e-mail do aviso de prazo? | (a) da caixa do salão (`TENANT`): salão sem caixa ligada não recebe · (b) da caixa da Luminaris (`PLATFORM`): gasta do teto de 40 por dia da instância · (c) a do salão quando ligada, senão a da Luminaris: duas regras | **(b), com reserva de 10 das 40 mensagens por dia** para `FISCAL_DEADLINE_NOTICE`. Acima da reserva o e-mail não sai, a faixa continua e a equipe é avisada. **Decidido pela sessão, por delegação do dono (22/12/2026: "Decide os outros por mim")**; não é fala do dono sobre este ponto | precedente: `MAILBOX_BROKEN_NOTICE` sai por `PLATFORM` no `BE-INCR-EMAIL-CONECTORES` (EC-21); `BE-INCR-RECUPERAR-SENHA` escolha 6 | **DECIDIDO** |

Não há fork pendente.

## Destino do dado que já existe e como reverter

- **Notas já em contingência no dia do deploy:** aparecem na rota na primeira leitura. No primeiro ciclo depois do
  CE-PR-2b, cada unidade recebe no máximo uma mensagem por evento, com tudo o que estiver pendente.
- **Estado de contingência por unidade (`NfceContingencia`) e órfãs da NFC-e:** não mudam.
- **Documentos NF-e 55 em `SENT` antigos:** não vão à SVC; seguem o caminho de hoje.
- **Reverter:** cada PR volta com `git revert`. As migrations são aditivas: as 3 colunas ficam, sem leitor. O que o revert
  não desfaz: e-mail enviado, NF-e autorizada na SVC, cancelamento e inutilização já pedidos, e a linha do parâmetro.

## Pendente de validação externa

1. **Prazo e recibo da NFS-e nacional** (PRE-ADR §7, item 1; pergunta ao contador já escrita lá). Comportamento seguro
   até a resposta: transmitir assim que o serviço voltar e avisar em um dia útil, com o texto "prazo interno".
2. **RPS de São Paulo com tomador responsável pelo imposto.** O dossiê traz dois limites: o 10º dia e o dia 5 do mês
   seguinte. Leitura da sessão, a confirmar: vale o que vencer primeiro. Pergunta ao contador: "No RPS da Nota Paulistana
   com tomador responsável tributário, o prazo de conversão é o dia 5 do mês seguinte mesmo quando o 10º dia cai depois?"
   Comportamento seguro: o relógio usa o menor dos dois.
3. **Cancelamento da NF-e original fora das 24 horas.** A regra de cancelamento fora do prazo é de cada UF e não foi
   pesquisada. Comportamento seguro: o sistema não tenta de novo; avisa (`ORFA_FALHOU`) e uma pessoa resolve na SEFAZ.

## Insumos ausentes

- **Regras técnicas da SVC** (CE-15, itens a a g): não estão em `docs/accounting/fontes-oficiais/` (busca por
  `SVC\|tpEmis ?= ?[67]` nas quatro transcrições do MOC: só menções no DANFE). O PRE-ADR §8 dizia que o F-PC-2 (a)
  dispensava o manual de contingência; **não dispensa**.
- **Endereços da SVC por UF** (CE-16): não coletados; a coleta de 29/10 achou divergência (H14).
- **Código do adaptador da NFS-e nacional e da porta de e-mail:** não existem; os itens CE-7, CE-9 e CE-27 a CE-31 citam
  contratos de BRIEF, não de código.
- **`reenviar`** (`FiscalDocumentLifecycleService.ts:1057`): não li o corpo; o CE-23 depende dele.
- **Fronteira de camadas da porta de destinatários:** não rodei `npm run check:arch` para a leitura de vínculos a partir
  da contabilidade; o CE-10 liga pela factory para não importar direto.

## O que cada vizinho precisa mudar

| Vizinho | Mudança |
|---|---|
| `PRE-ADR-PROVA-CONTINGENCIA` | §3.2, peça 2: trocar "com o mesmo XML e o tipo de emissão trocado" por "com nota nova (o tipo de emissão está na chave)", e citar a cl. 11ª-A. §3.2, peça 1: a marca dos alertas de contingência hoje é em memória (H3), não no documento. §8: o manual de contingência da NF-e é necessário para a SVC |
| `BE-INCR-RECUPERAR-SENHA` (porta de e-mail) | incluir `FISCAL_DEADLINE_NOTICE` em `EMAIL_PURPOSE_SENDER`, com `PLATFORM`, e a reserva `EMAIL_PURPOSE_DAILY_CAP` de 10 por dia na instrução que assume o envio (CE-7 e CE-32). Se o PR-1 de lá ainda não estiver codado, pode nascer com as duas |
| `BE-INCR-NFSE-PAULISTANA` | emenda (peça 4): o RPS ganha prazo = 10º dia seguinte ao da emissão, sem prorrogar (RPS de 01/03/2027 vence em 11/03); evento `PERTO_DO_PRAZO` a partir do 8º dia (09/03) e `VENCIDA` a partir do 11º (12/03); `prazoTipo: 'LEGAL'`; os eventos entram no `ContingenciaAviso` deste BRIEF (`kind: 'NFSE'`) e saem pelo CE-9. Tomador responsável: item 2 da validação externa. O código 324 do envio (`BE-INCR-NFSE-PAULISTANA-brief.md:161`) vira `acao: 'RESOLVER_NA_SEFAZ'` com texto próprio da prefeitura |
| `BE-INCR-DFE-ADN-EMISSOR` | item 20: depois da consulta 404, o documento vai a `CONTINGENCY` (CE-29) em vez de ser reenviado no lugar |
| `FE-INCR-NFCE` | a tela de balcão monta a `ContingenciaAvisoBanner`; o BAL-24 continua mostrando o prazo no documento |
| `CONCILIACAO-QUATRO-VIAS` (BRIEF irmão) | a pendência `CONTINGENCIA_VENCIDA` deve chamar `eventoDoPrazo` de `ACC/models/contingenciaAviso.ts` (CE-2), não recalcular o prazo; considerar a órfã `FAILED` da NF-e 55 como pendência do mês |

## Achados fora de escopo

- `L-20261222-194008-d60c` (feature, produto): funcionário com `fiscal.issue` não vê a faixa (E-6).
- `L-20261222-194935-292e` (feature, fiscal): geração prévia da NF-e 55 no balcão (cl. 11ª, IV).
- Já na caixa, não registrada de novo: `L-20261125-120209-0523` (o alerta de contingência à equipe se perde quando o
  webhook falha).

## Fora de escopo

- Venda com o servidor do Luminaris ou a internet do salão fora (`BE-INCR-NFCE-OFFLINE-CAIXA`).
- EPEC, formulário de segurança e a geração prévia da NF-e 55 (cl. 11ª, II a IV): F-PC-2 (a).
- Ligar, sair e ver o prazo no documento da NFC-e (BAL-23 e BAL-24 do `FE-INCR-NFCE`).
- Qualquer mudança no cálculo do prazo da NFC-e, no webhook da equipe e no caminho `tpEmis = 9`.
- Abrir rota fiscal ao funcionário ou ao contador.
- Aviso por WhatsApp (F-PC-4 (a) é tela e e-mail).
- Geração prévia da NF-e 55 no balcão (cl. 11ª, IV): `L-20261222-194935-292e`.
- Contingência de municípios fora de São Paulo que não usam o ambiente nacional.
- Adoção automática da nota original quando a da SVC é rejeitada (E-11).
- Alerta de validade do certificado.

## Dependências de merge

- [[X10a]] com a transmissão ligada · antes de valer em produção (CE-PR-1 a 3) e antes do CE-PR-5 · sem ela não há
  contingência real; o código do aviso entra antes e fica sem efeito.
- Porta de e-mail (`BE-INCR-RECUPERAR-SENHA`, PR-0 a PR-2) · antes do CE-PR-2a · sem ela o `enqueue` não existe e o PR
  não compila.
- CE-PR-2a · antes do CE-PR-2b · sem a finalidade e a reserva, o pedido é recusado pelo contrato.
- CE-PR-1 · antes do CE-PR-2b e do CE-PR-3 · os dois usam o contrato e a regra pura.
- CE-PR-4 · antes do CE-PR-5 · sem endereço e sem regra transcrita não há para onde enviar.
- CE-PR-5 · antes do CE-PR-6 · ligar a capacidade sem o tratamento da órfã deixa duas notas autorizadas.
- Adaptador da NFS-e nacional ([[X10i]]) · antes do CE-PR-7 · sem envio por API não há fila.
- `BE-INCR-NFSE-PAULISTANA` PR-4 · junto com a emenda da peça 4 · o relógio precisa do RPS enviado pelo adaptador.

## Write-set

**CE-PR-1 (14):** `ACC/dtos/ContingenciaAvisoDto.ts` · `ACC/dtos/NfceContingenciaDto.ts` ·
`ACC/dtos/__tests__/__dto-shapes__.json` · `ACC/models/contingenciaAviso.ts` ·
`ACC/models/__tests__/contingenciaAviso.test.ts` · `ACC/repositories/IFiscalDocumentRepository.ts` ·
`ACC/repositories/FiscalDocumentRepository.ts` · `ACC/repositories/INfceContingenciaRepository.ts` ·
`ACC/repositories/NfceContingenciaRepository.ts` · `ACC/services/NfceContingenciaService.ts` ·
`server/src/controllers/nfceContingenciaController.ts` · `server/src/routes/docs/accounting.nfce-contingencia.paths.ts` ·
`server/src/controllers/__tests__/nfceContingencia.integration.test.ts` · `server/src/routes/accounting.ts`.
Gerados: `server/public/openapi.json`,
`my-app/types/contracts/accounting/ContingenciaAvisoDto.gen.ts`, `…/NfceContingenciaDto.gen.ts`.

**CE-PR-2a (6, assumido: a porta ainda não tem código):** `server/src/features/email/dtos/EmailDto.ts` · o snapshot de
shape do contrato de e-mail · `server/src/features/email/templates/fiscalDeadlineNotice.ts` ·
`server/src/features/email/services/EmailDeliveryService.ts` · o repositório de `EmailMessage` (a instrução que assume
o envio) · um teste de integração da reserva.

**CE-PR-2b (12):** `server/prisma/schema.prisma` · `server/prisma/migrations/<data>_contingencia_aviso_marcas/migration.sql`
· `ACC/ports/FiscalNoticePorts.ts` ·
`ACC/services/ContingenciaAvisoService.ts` · `ACC/services/NfceContingenciaService.ts` ·
`ACC/repositories/IFiscalDocumentRepository.ts` · `ACC/repositories/FiscalDocumentRepository.ts` ·
`ACC/repositories/INfceContingenciaRepository.ts` · `ACC/repositories/NfceContingenciaRepository.ts` ·
`server/src/lib/factory.ts` · `ACC/domain/audit/auditCanonical.ts` ·
`ACC/services/__tests__/contingenciaAviso.integration.test.ts`. Não toca: `PurgeDeletedRecords.ts`, `auth.ts`,
`tenantMemberGate.ts`, OpenAPI.

**CE-PR-3 (11):** `my-app/lib/services/dfe.service.ts` · `my-app/lib/services/__tests__/dfe.service.test.ts` ·
`my-app/features/accounting/hooks/useContingenciaAvisos.ts` ·
`my-app/features/accounting/components/dfe/ContingenciaAvisoBanner.tsx` · `…/dfe/ContingenciaAvisosPanel.tsx` ·
`…/dfe/__tests__/ContingenciaAviso.test.tsx` · `…/dfe/FiscalDocumentsSection.tsx` · `…/dfe/dfeLabels.ts` ·
`my-app/features/accounting/AccountingView.tsx` · `my-app/public/locales/pt/accounting.json` ·
`my-app/public/locales/en/accounting.json`.

**CE-PR-4 (9):** `docs/accounting/fontes-oficiais/TRANSCRICAO-NFe-SVC-contingencia-<data>.md` ·
`docs/accounting/fontes-oficiais/MANIFEST.md` · `pesquisas-legais/contingencia-emissor-nfe-nfse/relatorio.md` ·
`pesquisas-legais/contingencia-emissor-nfe-nfse/manifest.json` · `ACC/adapters/dfe/sefaz/sefazEndpoints.data.json` ·
`ACC/adapters/dfe/sefaz/sefazConfig.ts` · `ACC/adapters/dfe/sefaz/__tests__/sefazConfig.test.ts` ·
`ACC/dtos/NfePayloadDto.ts` · o teste unitário do `NfePayloadDto` (mais `__dto-shapes__.json` se o shape mudar: 10).

**CE-PR-5 (12):** `ACC/models/nfeSvc.ts` · `ACC/models/__tests__/nfeSvc.test.ts` · `ACC/ports/DfeEmissorPort.ts` ·
`ACC/adapters/dfe/sefaz/SefazNfeEmissor.ts` · `ACC/adapters/dfe/sefaz/__tests__/SefazNfeEmissor.test.ts` ·
`ACC/services/NfeSvcContingenciaService.ts` · `ACC/services/dfeEnvio.ts` ·
`ACC/services/FiscalDocumentEmissionService.ts` · `ACC/services/FiscalDocumentLifecycleService.ts` ·
`server/src/lib/factory.ts` · `ACC/domain/audit/auditCanonical.ts` ·
`ACC/services/__tests__/nfeSvc.integration.test.ts`.

**CE-PR-6 (9):** `ACC/services/NfeSvcContingenciaService.ts` · `ACC/services/NfceContingenciaService.ts` ·
`ACC/repositories/INfceContingenciaRepository.ts` · `ACC/repositories/NfceContingenciaRepository.ts` ·
`ACC/models/nfeSvc.ts` · `ACC/adapters/dfe/sefaz/SefazNfeEmissor.ts` · `ACC/domain/audit/auditCanonical.ts` ·
`server/src/lib/factory.ts` · `ACC/services/__tests__/nfeSvcOrfa.integration.test.ts`.

**CE-PR-7 (13, assumido):** `server/prisma/data/legal_parameters_v2.sql` · migration da linha do parâmetro ·
`server/src/features/legalParameters/models/formatRegistry.ts` · `ACC/models/nfseContingencia.ts` · o teste dele ·
`ACC/dtos/ReciboServicoDto.ts` · `ACC/dtos/__tests__/__dto-shapes__.json` · `ACC/services/NfceContingenciaService.ts` ·
`ACC/services/FiscalDocumentLifecycleService.ts` · `server/src/controllers/fiscalDocumentController.ts` ·
`server/src/routes/dfe.ts` · `server/src/routes/docs/nfe.paths.ts` · um teste de integração. Gerados:
`server/public/openapi.json` e o `.gen.ts`.

**CE-PR-8 (6, assumido):** `my-app/lib/services/dfe.service.ts` · `…/dfe/ReciboServicoButton.tsx` · o teste dele ·
`…/dfe/FiscalDocumentsSection.tsx` · os dois `accounting.json`.

**Choke points (PAR-001):** `server/prisma/schema.prisma`, `server/prisma/migrations/**`, `server/src/lib/factory.ts`,
`server/src/routes/accounting.ts`, `server/src/routes/dfe.ts`, `server/public/openapi.json`,
`ACC/domain/audit/auditCanonical.ts`, `ACC/dtos/__tests__/__dto-shapes__.json`, os dois `accounting.json` e
`server/src/features/email/dtos/EmailDto.ts`.

## Caso adversarial e checagem (OPS-001)

1. **Responde ao objetivo?** Sim: só o que sobra da NFC-e, com servidor e tela, e a peça 4 como emenda do vizinho.
2. **Grau em cada afirmação?** Sim, na tabela H e nos insumos ausentes. As contagens de arquivos dos CE-PR-7 e 8 são
   `assumido`, e está escrito.
3. **Caso adversarial tentado:** segui o PRE-ADR ("mesmo XML na SVC") até a montagem da chave e ele não se sustenta
   (H12). Segui "a marca fica no documento, como o job já faz" até o agendador e ela é em memória (H3).
4. **Checagem que teria falhado:** uma marca de "já avisei" com data, sem o prazo, calaria o aviso da nota reenviada
   (H5); o critério 10 pega isso. Buscar "e-mail" com um termo só teria achado `outboundHttp.ts` e parecido que há envio.
5. **Verdade e risco nas duas primeiras linhas:** sim.

## Frase de `executa`

> executa o BRIEF `docs/accounting/BE-INCR-CONTINGENCIA-EMISSOR-brief.md`: CE-PR-1, CE-PR-3 e CE-PR-4 já; CE-PR-2a e
> CE-PR-2b depois da porta de e-mail na `main`, com o e-mail pela caixa da Luminaris e a reserva de 10 por dia; CE-PR-5
> e CE-PR-6 quando a NF-e 55 estiver transmitindo, com número novo na SVC; CE-PR-7 e CE-PR-8 ficam de fora até o
> adaptador da NFS-e nacional existir.
