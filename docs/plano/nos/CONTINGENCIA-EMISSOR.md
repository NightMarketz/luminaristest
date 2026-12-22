---
id: "CONTINGENCIA-EMISSOR"
tipo: "regua-f"
dominio: "fiscal"
titulo: "Contingência do emissor, o que falta: aviso de prazo a quem vende, NF-e 55 pelo ambiente de contingência da SEFAZ, fila e recibo da NFS-e nacional e relógio do RPS de São Paulo; a NFC-e já está coberta"
estado: "planned"
estado_detalhe: "22/12: BRIEF escrito (BE-INCR-CONTINGENCIA-EMISSOR-brief.md): 32 itens, 38 critérios, 9 PRs (4 do aviso, 3 da NF-e 55 pela SVC, 2 da NFS-e nacional) e a emenda de texto do RPS de São Paulo. F-CE-1 (a) respondido pela lei (Aj. SINIEF 07/05, cl. 11ª-A); F-CE-2 (b) decidido pela sessão por delegação do dono. Sem `executa`, sem código. CE-PR-7 e CE-PR-8 esperam o adaptador da NFS-e nacional; o prazo dela espera o contador"
depende_de: ["[[D-2026-12-22-PROVA-CONTINGENCIA-FORKS]]", "[[X10a]]", "[[X10i]]", "[[EMAIL-CONECTORES]]", "[[NFSE-PAULISTANA]]"]
autorizacao: "dono, chat, 2026-12-22, questionário: \"Plano agora, código depois (Recomendado)\" e \"Passar o Odoo na régua inteira\" (D-2026-12-22-LIDER-DE-MERCADO, #1731); forks decididos no mesmo dia: F-PC-1 (a) a F-PC-4 (a) (D-2026-12-22-PROVA-CONTINGENCIA-FORKS); \"Decide os outros por mim\" (delegação à sessão, usada no F-CE-2). Cobre só documento: esta nota e o BRIEF. Nenhum código autorizado"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
perfil_previsto: "opus-medio"
perfil_evidencia: "BRIEF pronto, sem fork pendente. Documento fiscal e prazo legal: implementação em Opus médio e revisor obrigatório em todos os PRs"
write_set: ["docs/accounting/BE-INCR-CONTINGENCIA-EMISSOR-brief.md","server/src/features/accounting/dtos/ContingenciaAvisoDto.ts","server/src/features/accounting/dtos/NfceContingenciaDto.ts","server/src/features/accounting/dtos/NfePayloadDto.ts","server/src/features/accounting/dtos/ReciboServicoDto.ts","server/src/features/accounting/models/contingenciaAviso.ts","server/src/features/accounting/models/nfeSvc.ts","server/src/features/accounting/models/nfseContingencia.ts","server/src/features/accounting/models/__tests__/**","server/src/features/accounting/ports/FiscalNoticePorts.ts","server/src/features/accounting/ports/DfeEmissorPort.ts","server/src/features/accounting/repositories/IFiscalDocumentRepository.ts","server/src/features/accounting/repositories/FiscalDocumentRepository.ts","server/src/features/accounting/repositories/INfceContingenciaRepository.ts","server/src/features/accounting/repositories/NfceContingenciaRepository.ts","server/src/features/accounting/services/NfceContingenciaService.ts","server/src/features/accounting/services/ContingenciaAvisoService.ts","server/src/features/accounting/services/NfeSvcContingenciaService.ts","server/src/features/accounting/services/dfeEnvio.ts","server/src/features/accounting/services/FiscalDocumentEmissionService.ts","server/src/features/accounting/services/FiscalDocumentLifecycleService.ts","server/src/features/accounting/services/__tests__/**","server/src/features/accounting/adapters/dfe/sefaz/SefazNfeEmissor.ts","server/src/features/accounting/adapters/dfe/sefaz/sefazConfig.ts","server/src/features/accounting/adapters/dfe/sefaz/sefazEndpoints.data.json","server/src/features/accounting/adapters/dfe/sefaz/__tests__/**","server/src/controllers/nfceContingenciaController.ts","server/src/controllers/fiscalDocumentController.ts","server/src/controllers/__tests__/nfceContingencia.integration.test.ts","server/src/routes/docs/accounting.nfce-contingencia.paths.ts","server/src/routes/docs/nfe.paths.ts","server/src/features/email/dtos/EmailDto.ts","server/src/features/email/templates/fiscalDeadlineNotice.ts","server/src/features/email/services/EmailDeliveryService.ts","server/src/features/legalParameters/models/formatRegistry.ts","server/prisma/data/legal_parameters_v2.sql","docs/accounting/fontes-oficiais/**","pesquisas-legais/contingencia-emissor-nfe-nfse/**","my-app/lib/services/dfe.service.ts","my-app/lib/services/__tests__/dfe.service.test.ts","my-app/features/accounting/hooks/useContingenciaAvisos.ts","my-app/features/accounting/components/dfe/**","my-app/features/accounting/AccountingView.tsx","my-app/types/contracts/accounting/**","my-app/public/locales/pt/accounting.json","my-app/public/locales/en/accounting.json"]
registros: ["server/prisma/schema.prisma","server/prisma/migrations/**","server/src/lib/factory.ts","server/src/routes/accounting.ts","server/src/routes/dfe.ts","server/public/openapi.json","server/src/features/accounting/domain/audit/auditCanonical.ts","server/src/features/accounting/dtos/__tests__/__dto-shapes__.json"]
---
# CONTINGENCIA-EMISSOR — o que falta quando o autorizador cai

**Estado:** `planned` — 22/12: BRIEF escrito, 9 PRs, 38 critérios; F-CE-1 e F-CE-2 resolvidos. Sem `executa`, sem código  
**Autorização:** dono, chat, 22/12/2026 (campo `autorizacao`). Cobre esta nota e o BRIEF. **Não há `executa`.**  
**Depende de:** [[D-2026-12-22-PROVA-CONTINGENCIA-FORKS]], [[X10a]] (transmissão ligada), [[X10i]] (NFS-e por API), [[EMAIL-CONECTORES]] (envio de e-mail), [[NFSE-PAULISTANA]] (o adaptador do RPS)  
**Desbloqueia:** a linha 29 da régua  
**PRs:** —  
**Régua:** linha 29 da `docs/mercado/REGUA-32-2026-12.md`; só pontua com a transmissão ligada.

## Docs

- [[D-2026-12-22-PROVA-CONTINGENCIA-FORKS]] — a cédula, com as falas
- [`PRE-ADR-PROVA-CONTINGENCIA`](../../adr/PRE-ADR-PROVA-CONTINGENCIA.md) — §1.1 e §1.2 (o que já existe), §3 (desenho), §6.2 (etapas), §7 (contador)
- Dossiê legal: `pesquisas-legais/contingencia-emissor-nfe-nfse/relatorio.md`
- BRIEF: [`BE-INCR-CONTINGENCIA-EMISSOR-brief.md`](../../accounting/BE-INCR-CONTINGENCIA-EMISSOR-brief.md) — 32 itens, 9 PRs, 38 critérios de aceite, write-set por PR

## O que é

A NFC-e com a SEFAZ fora já sai em contingência, é transmitida por job e tem prazo conferido
(`NfceContingenciaService`). O que falta são quatro peças:

1. **Aviso a quem vende.** Hoje o aviso de prazo vai só a um endereço da instância. Passa a aparecer na tela e a ir por
   e-mail ao dono da conta e a quem emite.
2. **NF-e 55.** Na falha de comunicação, tenta o ambiente de contingência da SEFAZ virtual, que autoriza na hora. Se
   ele também cair, a nota espera.
3. **NFS-e nacional.** Fila, recibo ao cliente e aviso em um dia útil. Só depois do envio por API.
4. **RPS de São Paulo.** Relógio de 10 dias, como emenda do BRIEF da Nota Paulistana.

Fora: a venda com o servidor do Luminaris fora (`BE-INCR-NFCE-OFFLINE-CAIXA`), o EPEC e o formulário de segurança.

## Forks que valem aqui (decididos em 22/12)

| Fork | Decisão | O que o BRIEF herda |
|---|---|---|
| F-PC-1 (a) | o nó continua, só com o que falta | as quatro peças acima; nada muda na NFC-e |
| F-PC-2 (a) | NF-e 55 só pela SVC | sem nota impressa antes da autorização e sem prazo de 168 horas |
| F-PC-3 (a) | NFS-e nacional: aviso em um dia útil | o prazo fica em parâmetro legal; a resposta do contador troca o valor sem código |
| F-PC-4 (a) | aviso na tela e por e-mail ao dono e a quem emite | um aviso por documento e por evento; a marca dura até a autorização |

## O que segue aberto

- Contador: recibo e prazo da NFS-e nacional (pergunta na cédula). Se valer o prazo do município, a peça 3 muda.
- Endereços da SVC por UF: conferir no portal da NF-e antes de gravar.

## Ordem

A peça 1 vem primeiro: serve à NFC-e que já existe, assim que a transmissão estiver ligada. Depois a peça 2. A peça 3
espera o [[X10i]]. A peça 4 é só documento e pode sair a qualquer momento.
