#!/usr/bin/env node
// Classe de risco de um PR para o merge da sessão maestro (D-2026-10-28-FLUXO-AUTONOMO).
//   node scripts/classe-risco.mjs pr <n> [--json]        → lê o PR com `gh pr view`
//   node scripts/classe-risco.mjs arquivos <caminho...>  → classifica uma lista local (ex.: git diff --name-only)
// Verde  → a maestro mergeia sozinha com CI verde, sem conflito, fora de draft.
// Vermelho → a ação sai da tabela de merge do passo 2 de .claude/prompts/maestro.md, pela linha impressa (`revisor:` e
//            `lote:`); `lote: sim` vai ao lote diário do dono, que aprova por número.
// Em dúvida, vermelho: a lista abaixo só cresce por decisão do dono.
import { execFileSync } from 'node:child_process';
import { globToRegex } from './paralelo.mjs';

// Caminho que, tocado, faz o PR inteiro ser vermelho. Cada linha diz o porquê.
export const VERMELHO = [
  ['server/src/features/accounting/**', 'contábil/fiscal (razão, apuração, SPED, NF-e, Reinf)'],
  ['server/src/features/accountingBinding/**', 'ponte venda → razão'],
  ['server/src/features/legalParameters/**', 'parâmetro legal (alíquota, teto, tabela)'],
  // PAIS-NA-BORDA F2 (PR-F2-1): dinheiro, data e trilha de auditoria saem de accounting/** e continuam vermelhos.
  ['server/src/features/platform/**', 'primitiva de plataforma (dinheiro, data, escopo, trilha de auditoria)'],
  ['my-app/features/accounting/**', 'tela fiscal/contábil'],
  ['server/prisma/**', 'schema ou migração'],
  ['server/src/middleware/auth.ts', 'autenticação'],
  ['.github/**', 'CI e automação do repositório'],
  ['.claude/**', 'regra de agente, skill ou gate'],
  ['CLAUDE.md', 'regra de agente'],
  ['**/CLAUDE.md', 'regra de agente'],
  ['docs/plano/gates/**', 'gate humano (desfecho e assinatura são do dono)'],
  ['docs/plano/decisoes/**', 'cédula de decisão do dono'],
  ['docs/plano/trilhos/**', 'trilho travado'],
  ['docs/plano/rejeitadas/**', 'decisão rejeitada'],
  ['docs/adr/**', 'decisão de arquitetura'],
  // Proposta de 04/11 (lacuna do #1017/#908): contábil/fiscal fora de features/accounting. Aguarda OK nominal do dono;
  // `<dir>/**/x*` pega o arquivo e o teste dele em __tests__/. Cada bloco pode cair sozinho.
  // G1 — lib fiscal: serializer, parser, assinatura e prazo PUROS de obrigação acessória (carrega regra).
  ['server/src/lib/**/sped*', 'serializer da ECD (corpo do SPED)'],
  ['server/src/lib/**/ecf*', 'serializer da ECF (Presumido e Real)'],
  ['server/src/lib/**/nf*', 'NF-e/NFC-e/NFS-e: parser, XML, assinatura, custo por regime'],
  ['server/src/lib/**/dfeXmlSign*', 'assinatura XMLDSig do DF-e'],
  ['server/src/lib/danfe/**', 'DANFE (leitor do XML autorizado)'],
  ['server/src/lib/**/reinf*', 'serializer da EFD-Reinf'],
  ['server/src/lib/reinf/**', 'XSD oficial da EFD-Reinf'],
  ['server/src/lib/**/prazoReinf*', 'prazo legal de entrega da Reinf'],
  ['server/src/lib/**/vencimentoRetencao*', 'vencimento legal da retenção na fonte'],
  ['server/src/lib/**/ibsCbs*', 'apuração IBS/CBS'],
  ['server/src/lib/**/mit.*', 'arquivo do MIT (DCTFWeb)'],
  ['server/src/lib/**/referentialCatalog*', 'catálogo referencial da RFB'],
  ['server/src/lib/**/cnpj*', 'CNPJ alfanumérico e chave de acesso da NF-e'],
  ['server/src/lib/**/saleLine*', 'regra da linha de venda que alimenta a ponte contábil'],
  ['server/src/lib/__tests__/fixtures/**', 'XML fiscal de fixture (NF-e/NFS-e)'],
  // G2 — controller que monta corpo fiscal antes do DTO (carrega regra).
  ['server/src/controllers/**/sped*', 'monta signatário J930/0930 e perfil do SPED (expandSignerContacts)'],
  ['server/src/controllers/**/simples*', 'backfill de caixa antes da apuração do Simples'],
  // G3 — controller fiscal (fiação: escopo, policy, multipart, status HTTP da obrigação).
  ['server/src/controllers/**/accounting*', 'controller contábil'],
  ['server/src/controllers/**/accountant*', 'controller contábil (contador)'],
  ['server/src/controllers/**/*Fiscal*', 'controller fiscal'],
  ['server/src/controllers/**/fiscal*', 'controller fiscal'],
  ['server/src/controllers/**/lalur*', 'controller do LALUR/LACS'],
  ['server/src/controllers/**/nf*', 'controller de NF-e/NFC-e'],
  ['server/src/controllers/**/danfe*', 'controller do DANFE'],
  ['server/src/controllers/**/reinf*', 'controller da EFD-Reinf'],
  ['server/src/controllers/**/tax*', 'controller de apuração/simulação de tributo'],
  ['server/src/controllers/**/ibsCbs*', 'controller de IBS/CBS'],
  ['server/src/controllers/**/withholding*', 'controller de retenção na fonte'],
  ['server/src/controllers/**/issBeneficio*', 'controller de benefício de ISS'],
  ['server/src/controllers/**/mitExport*', 'controller do MIT'],
  ['server/src/controllers/**/psc*', 'controller de credencial PSC (assinatura)'],
  ['server/src/controllers/**/companySigner*', 'controller de signatário da empresa'],
  ['server/src/controllers/**/legalParameter*', 'controller de parâmetro legal'],
  ['server/src/controllers/**/unitGuard.*', 'guarda de unidade das rotas contábeis/fiscais'],
  // G4 — controller contábil (fiação do razão, períodos, subrazões).
  ['server/src/controllers/**/closing*', 'controller de fechamento'],
  ['server/src/controllers/**/fixedAsset*', 'controller do imobilizado'],
  ['server/src/controllers/**/depreciation*', 'controller de depreciação'],
  ['server/src/controllers/**/profitDistribution*', 'controller de distribuição de lucro'],
  ['server/src/controllers/**/interestOnEquity*', 'controller de JCP'],
  ['server/src/controllers/**/referential*', 'controller do plano referencial'],
  ['server/src/controllers/**/entryApproval*', 'controller de aprovação de lançamento'],
  ['server/src/controllers/**/reconcil*', 'controller de conciliação'],
  ['server/src/controllers/**/bankSettlement*', 'controller de liquidação bancária'],
  ['server/src/controllers/**/payable*', 'controller do contas a pagar'],
  ['server/src/controllers/**/receivable*', 'controller do contas a receber'],
  ['server/src/controllers/**/paymentAccount*', 'controller de conta de pagamento'],
  ['server/src/controllers/**/collectionCharge*', 'controller de cobrança'],
  ['server/src/controllers/**/counterparty*', 'controller de contraparte'],
  ['server/src/controllers/**/partner*', 'controller de sócios'],
  ['server/src/controllers/**/dimension*', 'controller de dimensão contábil'],
  ['server/src/controllers/**/sourceDocument*', 'controller de documento-fonte'],
  ['server/src/controllers/**/documentAttachment*', 'controller de anexo de lançamento'],
  ['server/src/controllers/**/dataExchange*', 'controller de troca de dados com o contador'],
  ['server/src/controllers/**/productDestination*', 'controller de destinação de produto'],
  // G5 — rotas contábeis/fiscais (fiação: authenticate, policy, ordem do middleware).
  ['server/src/routes/accounting*', 'rota contábil'],
  ['server/src/routes/lalur.ts', 'rota do LALUR/LACS'],
  ['server/src/routes/nfe.ts', 'rota de NF-e'],
  ['server/src/routes/dfe.ts', 'rota de DF-e'],
  ['server/src/routes/reinfBatches.ts', 'rota da EFD-Reinf'],
  ['server/src/routes/simples.ts', 'rota do Simples'],
  ['server/src/routes/taxAssessments.ts', 'rota de apuração'],
  ['server/src/routes/serviceFiscalSuggestions.ts', 'rota de sugestão fiscal de serviço'],
  ['server/src/routes/legalParameters.ts', 'rota de parâmetro legal'],
  ['server/src/routes/mitExports.ts', 'rota do MIT'],
  // G6 — regra fiscal morando em outra feature (carrega regra).
  ['server/src/features/**/*iscal*', 'regra fiscal fora de features/accounting (guarda da venda, sugestão, perfil)'],
  ['server/src/features/sectorKits/domain/kits/_shared/**', 'conteúdo fiscal e referencial canônico dos kits'],
  // G7 — job contábil/fiscal (carrega regra: sync com o razão, polling do DF-e, recálculo legal, migração do plano).
  ['server/src/jobs/**/*ccounting*', 'job de sync/reconcile/seed contábil'],
  ['server/src/jobs/**/*fePoll*', 'job de polling do DF-e'],
  ['server/src/jobs/**/*egalParams*', 'job de parâmetro legal'],
  ['server/src/jobs/**/migratePlano*', 'migração do plano de contas'],
  // G8 — teste de integração contábil/fiscal na raiz (oráculo do comportamento).
  ['server/src/__tests__/**/ibsCbs*', 'teste de IBS/CBS'],
  ['server/src/__tests__/**/taxAssessment*', 'teste de apuração'],
  ['server/src/__tests__/**/legalParam*', 'teste de parâmetro legal'],
  ['server/src/__tests__/**/pisCofins*', 'teste de PIS/Cofins'],
  ['server/src/__tests__/**/jcp*', 'teste de JCP'],
  ['server/src/__tests__/**/profitDistribution*', 'teste de distribuição de lucro'],
  // G9 — FE fiscal fora de my-app/features/accounting (fiação: página e cliente HTTP).
  ['my-app/pages/accounting/**', 'página contábil'],
  ['my-app/lib/services/**/accounting*', 'cliente HTTP contábil'],
  ['my-app/lib/services/**/*iscal*', 'cliente HTTP fiscal'],
  ['my-app/lib/services/**/sped*', 'cliente HTTP do SPED'],
  ['my-app/lib/services/**/nfe*', 'cliente HTTP de NF-e'],
  ['my-app/lib/services/**/dfe*', 'cliente HTTP de DF-e'],
  ['my-app/lib/services/**/lalur*', 'cliente HTTP do LALUR'],
  ['my-app/lib/services/**/simples*', 'cliente HTTP do Simples'],
  ['my-app/lib/services/**/taxAssessments*', 'cliente HTTP de apuração'],
  ['my-app/lib/services/**/legalParameters*', 'cliente HTTP de parâmetro legal'],
  ['my-app/lib/services/**/fixedAssets*', 'cliente HTTP do imobilizado'],
  // G10 — o próprio gate e a caixa que despacha as sessões: mexer na lista, no casamento de glob ou no despacho muda a classe
  // de todo PR (lacunas*: dono, 02/12/2026, L-20261125-193812-0764).
  ['scripts/classe-risco*', 'régua de merge por classe de risco'],
  ['scripts/paralelo.mjs', 'globToRegex que a régua usa'],
  ['scripts/lacunas*', 'script que decide despacho e posse da caixa de lacunas'],
  // G11 — linha determinística (F3 de D-2026-12-02-LINHA-DETERMINISTICA; F-HAR-2 = a: entra na main antes da fase C,
  // porque a maestro classifica com o script da checkout da main). `.md` dentro dela segue a regra de texto (SO_TEXTO).
  ['harness/**', 'motor da linha determinística (estados, gates e trilha)'],
  ['t3.json', 'ações do T3 que chamam o motor'],
  // G12 — configuração de gate, folha e policy (F3; L-20261203-005804-141e). Afrouxar o gate passa no próprio CI
  // afrouxado. Fica no fim da lista: vale o primeiro glob que casa, e o motivo dos caminhos já listados não muda.
  ['server/eslint.config.mjs', 'configuração de gate: lint do server'],
  ['server/jest.config.js', 'configuração de gate: jest do server (coverageThreshold)'],
  ['server/scripts/coverage-gate.js', 'gate de cobertura'],
  ['server/.dependency-cruiser-known-violations.json', 'baseline do check:arch do server'],
  ['scripts/baseline-so-encolhe.mjs', 'gate que só deixa a baseline encolher'],
  ['scripts/dor-gate*', 'gate do DoR em BRIEF novo'],
  ['scripts/ci-escopo*', 'detector que decide se o CI roda tudo (fail-closed)'],
  ['scripts/merge-listener*', 'listener que enfileira PR de classe verde no merge'],
  ['scripts/test-scope-guard.cjs', 'guarda de escopo dos testes'],
  ['my-app/vitest.config.ts', 'configuração de gate: vitest do my-app'],
  ['server/src/features/dp/**', 'folha (DP)'],
  ['server/src/features/*/policies/**', 'policy de autorização'],
  ['server/tsconfig.json', 'configuração de gate: typecheck do server'],
  ['server/tsconfig.test.json', 'configuração de gate: typecheck dos testes do server'],
  ['my-app/tsconfig.json', 'configuração de gate: typecheck do my-app'],
  ['my-app/tsconfig.vitest.json', 'configuração de gate: typecheck dos testes do my-app'],
  // G13 — saíram da LOTE_DURO e só entram com o PASS do revisor (D-2026-12-11-FILA-E-FICHA-DE-PR §4). Sem estas linhas o PR
  // que só toca um deles sairia verde e entraria sem revisão nenhuma.
  ['server/src/lib/factory.ts', 'raiz de composição do server'],
  ['server/src/features/dynamicTables/services/DynamicTableService.ts', 'motor DynamicTable'],
  // Plugins de regra do DynamicTable: o guarda de status da venda (SalesPlugin e sales/*) decide que lançamentos as pontes
  // contábeis postam (estorno, recebimento do caixa, base do Simples caixa). #1680 saiu verde (L-20261217-223428-6b29).
  ['server/src/features/dynamicTables/rules/plugins/**', 'plugin de regra do DynamicTable (venda: o que a ponte posta no razão)'],
  ['server/public/openapi.json', 'contrato público da API'],
  ['**/*dtoShapeSnapshot*', 'teste do snapshot de shape dos DTOs'],
  ['**/__dto-shapes__.json', 'snapshot de shape dos DTOs'],
  ['my-app/types/contracts/**', 'contrato gerado do FE'],
  ['scripts/git-hooks/**', 'hook do git (pre-push)'],
].map(([glob, motivo]) => ({ glob, motivo, re: globToRegex(glob) }));

// Lista dura (dono, 10/11, D-2026-11-10-METODO-FABLE-5-2; respostas dos forks F-MR-2, 3 e 8 em 02/12/2026): PR vermelho
// que toca um destes caminhos NÃO entra com o PASS do revisor; segue no lote do dono. Vale só para PR que já é
// vermelho: não torna vermelho um PR verde. Cada linha diz o porquê. A guarda de varredura (classe-risco.test.mjs,
// MR-10) obriga todo arquivo sensível a casar aqui ou em LOTE_CONFERIDO.
export const LOTE_DURO = [
  ['server/prisma/**', 'schema ou migração'],
  ['server/src/jobs/**/migrat*', 'migração de dado por job'],
  ['scripts/migrat*', 'migração no deploy (F-MR-3 b)'],
  ['server/src/features/scheduling/**/*orkScheduleMigration*', 'migração de dado da escala (workSchedule vira schedules)'],
  ['scripts/smoke-migration*','gate que prova a migração sobre cópia do banco real: enfraquecê-lo deixa migração perigosa passar'],
  ['server/src/middleware/auth.ts', 'autenticação'],
  ['server/src/routes/auth.ts', 'rota de autenticação'],
  ['server/src/lib/jwt*', 'emissão e verificação do token'],
  ['**/authController*', 'controller de autenticação'],
  ['**/authUtil*', 'utilitário de autenticação (authUtils, authUtilityController)'],
  ['my-app/lib/context/AuthContext*', 'sessão do usuário no FE'],
  ['my-app/lib/hoc/withAuth*', 'guarda de tela (withAuth)'],
  ['my-app/lib/services/auth.service*', 'cliente HTTP de login (F-MR-3 b)'],
  ['my-app/pages/users/login*', 'tela de login (F-MR-3 b)'],
  ['my-app/pages/users/signup*', 'tela de cadastro (F-MR-3 b)'],
  ['server/src/features/*/policies/**', 'policy de autorização (login e permissões, D-2026-12-11-FILA-E-FICHA-DE-PR §4)'],
  // Pagamento: cobrança, conta de pagamento, provedor, relatório de liberação, webhook e registro de pagamento da venda.
  ['**/*ollectionCharge*', 'cobrança (pagamento)'],
  ['**/*hargeReceivable*', 'cobrança do recebível'],
  ['**/*eceivableCharge*', 'cobrança do recebível'],
  ['**/*aymentAccount*', 'conta de pagamento'],
  ['**/*aymentProvider*', 'provedor de pagamento'],
  ['**/*egisterPayment*', 'registro de pagamento da venda (F-MR-3 b)'],
  ['**/*plitPayment*', 'split payment: contas de IBS/CBS na liquidação bancária'],
  ['server/src/features/accounting/adapters/collection/**', 'provedor de cobrança'],
  ['server/src/features/accounting/collection/**', 'provedor de cobrança'],
  ['server/src/features/accounting/ports/CollectionProviderPort.ts', 'provedor de cobrança'],
  ['**/*eleaseReport*', 'relatório de liberação do provedor'],
  ['**/*ebhook*', 'webhook'],
  // DF-e: emissão, transmissão, assinatura e credencial.
  ['server/src/features/accounting/adapters/dfe/**', 'emissão, transmissão e assinatura de DF-e'],
  ['server/src/features/accounting/dfe/**', 'emissão, transmissão e assinatura de DF-e'],
  ['server/src/features/accounting/domain/__tests__/splitCents.test.ts', 'rateio de centavos do DF-e (vinha da pasta dfe)'],
  ['server/src/features/accounting/ports/DfeEmissorPort.ts', 'porta de emissão de DF-e'],
  ['server/src/features/accounting/ports/AssinadorRemotoPort.ts', 'porta de assinatura remota do DF-e'],
  ['server/src/features/accounting/domain/splitCents.ts', 'rateio de centavos do DF-e (vinha da pasta dfe)'],
  ['**/*dfeXmlSign*', 'assinatura XMLDSig do DF-e'],
  ['**/*nfeSignature*', 'assinatura da NF-e'],
  ['server/src/lib/nfse*', 'NFS-e: DPS, evento, leitura e assinatura'],
  ['my-app/features/accounting/components/dfe/**', 'tela de emissão e assinatura de DF-e'],
  ['**/*feAssinador*', 'assinador local do DF-e'],
  ['**/assinador*', 'estado do assinador local'],
  ['**/*iscalCertificate*', 'custódia do certificado fiscal'],
  ['**/Certificado*DaUnidade*', 'certificado A1 da unidade: assina e transmite DF-e'],
  ['**/*iscalDocumentEmission*', 'emissão do documento fiscal'],
  // Quem chama a porta de DF-e e quem guarda segredo fiscal (F-MR-2 b, achado A2 do #1223).
  ['**/*iscalDocumentLifecycle*', 'cancela, reenvia e consulta DF-e na SEFAZ (F-MR-2 b)'],
  ['**/*fceContingencia*', 'transmite a contingência da NFC-e (F-MR-2 b)'],
  ['**/*iscalNumberVoid*', 'inutiliza numeração na SEFAZ (F-MR-2 b)'],
  ['**/*fceCsc*', 'custódia do CSC da NFC-e (F-MR-2 b)'],
  ['**/*feSigner*', 'assinador do DF-e'],
  ['**/*feAssinatura*', 'resolução da assinatura do DF-e'],
  ['**/*ompanySigner*', 'signatário da empresa'],
  ['**/*scCredential*', 'credencial PSC'],
  ['**/*scProvider*', 'provedor PSC'],
  ['**/dfeEnvio*', 'envio do DF-e'],
  ['**/*fePoll*', 'polling do DF-e'],
  ['server/src/routes/dfe*', 'rota de DF-e'],
  ['**/*einf*', 'EFD-Reinf'],
  ['server/src/lib/reinf/**', 'XSD oficial da EFD-Reinf'],
  // Pasta de decisão do dono: fica no lote com qualquer extensão (o .md já ficaria, por ser vermelho de texto).
  ['docs/plano/gates/**', 'gate humano'],
  ['docs/plano/decisoes/**', 'cédula de decisão do dono'],
  ['docs/plano/trilhos/**', 'trilho travado'],
  ['docs/plano/rejeitadas/**', 'decisão rejeitada'],
  // Baselines e o próprio aparato de gate.
  ['**/.dependency-cruiser*', 'baseline e regra do check:arch'],
  ['**/eslint*.config.*', 'regra de lint que é gate'],
  ['scripts/debt-ledger-check.mjs', 'ledger de dívida'],
  ['scripts/git-hooks/**', 'hook do git (pre-push)'],
  ['scripts/merge-listener*', 'executor único do merge (D-2026-12-11-FILA-E-FICHA-DE-PR §3)'],
  ['.github/**', 'CI e automação do repositório'],
  ['.claude/**', 'regra de agente, skill ou gate'],
  ['CLAUDE.md', 'regra de agente'],
  ['**/CLAUDE.md', 'regra de agente'],
  ['scripts/classe-risco*', 'régua de merge por classe de risco'],
  ['scripts/paralelo.mjs', 'globToRegex que a régua usa'],
  // Linha determinística (F3; caminho do MERGE_QUEUE fixado no ADR-HARNESS §5): o que decide o merge e o que o motor
  // pode tocar só o dono mergeia.
  ['harness/hooks/**', 'hooks do motor'],
  ['harness/paths.json', 'caminhos e allowlist de shell do motor'],
  ['harness/limits.json', 'limites do motor'],
  ['harness/engine/merge-queue*', 'código do motor que decide MERGE_QUEUE'],
].map(([glob, motivo]) => ({ glob, motivo, re: globToRegex(glob) }));

// Arquivo sensível (guarda de varredura, classe-risco.test.mjs, MR-10) que um humano leu e decidiu deixar FORA da lista
// dura: o PR dele, se vermelho de código, entra com o PASS do revisor. Cada linha traz o motivo lido. A lista só encolhe: o
// teste reprova entrada que não casa nenhum arquivo versionado. `scripts/classe-risco*` está na lista dura: todo PR que
// mexe aqui ou na LOTE_DURO vai ao lote do dono.
export const LOTE_CONFERIDO = [
  ['my-app/components/layout/AuthSplitLayout.tsx', 'só o layout visual da tela de login; não autentica nem guarda sessão (nome casa "auth")'],
  ['server/src/jobs/DataExchangeStaleSweepScheduler.ts', 'varredura de troca de dados parada; nome casa "psc" (SweeP SCheduler), nada de PSC'],
  ['server/src/jobs/VecOrphanSweepScheduler.ts', 'varredura de vetor órfão; nome casa "psc" (SweeP SCheduler), nada de PSC'],
  ['my-app/features/accounting/governance/*Assignment*', 'atribuição de contador (assign ≠ sign): tela de governança; a regra de quem acessa está no server'],
  ['my-app/lib/services/accountantAssignments.service.ts', 'cliente HTTP da atribuição de contador (assign ≠ sign)'],
  ['server/src/controllers/accountantAssignmentController.ts', 'controller da atribuição de contador (assign ≠ sign); a rota e a policy já são vermelhas por accountant*'],
  ['server/src/features/accounting/*/*AccountantAssignment*', 'DTO, modelo, repositório e serviço da atribuição de contador (assign ≠ sign)'],
  ['server/src/lib/nfe.ts', 'lê a NF-e recebida e verifica a assinatura dela; não assina nem chama a porta de DF-e (F-MR-2 b)'],
  ['server/src/lib/factory.ts', 'raiz de composição: só instancia os serviços, inclusive o PscAssinador; saiu da lista dura por decisão do dono (11/12, D-2026-12-11-FILA-E-FICHA-DE-PR §4)'],
  ['my-app/types/contracts/accounting/AccountantAssignmentDto.gen.ts', 'contrato gerado da atribuição de contador (assign ≠ sign)'],
  ['server/src/routes/docs/*.paths.ts', 'documentação OpenAPI das rotas; o efeito aparece em server/public/openapi.json, que pede PASS do revisor'],
].map(([glob, motivo]) => ({ glob, motivo, re: globToRegex(glob) }));

// "Bump x from 4.104.0 to 7.43.0" → major mudou. Grupo minor-patch do dependabot não traz versão.
// O título é só pista: PR de várias dependências ("Bump express and @types/express in /server", #952, express 4→5)
// não traz versão e passava verde. A prova é o conteúdo dos package.json da base e do PR (compararPackageJson, abaixo).
export function bumpMajor(titulo) {
  const m = /from v?(\d+)\.[\w.-]* to v?(\d+)\./.exec(titulo);
  return m ? m[1] !== m[2] : false;
}

// Teto de um spec do npm: a maior major (e, em 0.x, a minor) que ele admite, pela gramática de faixas do semver,
// não pelo maior número escrito (revisão do #1310: cada regex fechava uma forma e deixava a vizinha aberta).
// Cada trecho do "||" é um conjunto de comparadores; o teto do trecho é o menor teto deles (interseção) e o do spec
// é o maior entre os trechos (união). { major, minor }: minor null = qualquer minor daquela major.
// null = sem teto (">=4", "*", "x", trecho vazio, "4 - *", "<=x") ou ilegível (workspace:, git, URL, tag como
// "latest"): quem chama trata como dúvida. "npm:pacote@^5" lê o spec depois do último "@". Pré-release e build
// ("2.0.0-beta.1", "+sha") saem antes da leitura: não mudam a major.
const SEM_TETO = { semTeto: true };
const curinga = (p) => p === undefined || /^[xX*]$/.test(p);

function maiorTeto(a, b) {
  if (a.semTeto || b.semTeto) return SEM_TETO;
  if (a.major !== b.major) return a.major > b.major ? a : b;
  if (a.minor === null || b.minor === null) return { major: a.major, minor: null };
  return a.minor >= b.minor ? a : b;
}
function menorTeto(a, b) {
  if (a.semTeto) return b;
  if (b.semTeto) return a;
  if (a.major !== b.major) return a.major < b.major ? a : b;
  if (a.minor === null) return b;
  if (b.minor === null) return a;
  return a.minor <= b.minor ? a : b;
}

// Teto de um comparador já separado: op ("", "=", "^", "~", ">", ">=", "<", "<=") e partes M.m.p (ou curinga).
function tetoDoComparador(op, M, m, p) {
  if (op === '>' || op === '>=') return SEM_TETO;
  if (curinga(M)) return op === '<' ? null : SEM_TETO; // "<x" não admite nada: ilegível
  const maj = Number(M);
  const min = curinga(m) ? null : Number(m);
  if (op === '^') {
    if (maj > 0) return { major: maj, minor: null };
    return { major: 0, minor: min }; // ^0.3.1 → 0.3; ^0.x → 0.qualquer
  }
  if (op === '<') {
    const pat = curinga(p) ? 0 : Number(p);
    if ((min ?? 0) === 0 && pat === 0) return maj === 0 ? null : { major: maj - 1, minor: null }; // <6 → 5.x
    if (pat === 0) return { major: maj, minor: min - 1 }; // <6.1.0 → 6.0
    return { major: maj, minor: min }; // <6.1.3 → 6.1
  }
  return { major: maj, minor: min }; // "", "=", "~", "<=": a própria versão (com curinga, a faixa dela)
}

const COMPARADOR = /^(\^|~>?|[<>]=?|=)?v?(\d+|[xX*])(?:\.(\d+|[xX*]))?(?:\.(\d+|[xX*]))?$/;

function tetoDoTrecho(trecho) {
  const hifen = /^(\S+)\s+-\s+(\S+)$/.exec(trecho);
  if (hifen) {
    const de = COMPARADOR.exec(hifen[1]);
    const ate = COMPARADOR.exec(hifen[2]);
    if (!de || !ate || de[1] || ate[1]) return null;
    return tetoDoComparador('<=', ate[2], ate[3], ate[4]);
  }
  let teto = SEM_TETO; // trecho vazio admite tudo
  for (const tok of trecho.split(/\s+/).filter(Boolean)) {
    const c = COMPARADOR.exec(tok);
    if (!c) return null;
    const t = tetoDoComparador((c[1] ?? '').replace('~>', '~'), c[2], c[3], c[4]);
    if (!t) return null;
    teto = menorTeto(teto, t);
  }
  return teto;
}

export function versaoDoSpec(spec) {
  const s = spec.trim().replace(/^npm:.+@(?=[^@]*$)/, '')
    .replace(/(\d)[-+][0-9A-Za-z.-]*[A-Za-z][0-9A-Za-z.-]*/g, '$1') // pré-release / build
    .replace(/([<>]=?|=|~>?|\^)\s+/g, '$1'); // ">= 1.2.3" → ">=1.2.3"
  let teto = null;
  for (const trecho of s.split('||')) {
    const t = tetoDoTrecho(trecho.trim());
    if (!t) return null;
    teto = teto ? maiorTeto(teto, t) : t;
  }
  return !teto || teto.semTeto ? null : teto;
}

function mudouMajor(de, para) {
  if (de.major !== para.major) return true;
  // Em 0.x o semver trata a minor como major (^0.3 não aceita 0.4). minor null = "qualquer 0.x" (versaoDoSpec):
  // é um valor, não ausência — "^0.3.1" → "<1" sobe o teto de 0.3 para qualquer 0.x (revisão extra do #1310, A1).
  return de.major === 0 && de.minor !== para.minor;
}

// Seções em que um package.json declara dependência. "overrides" força versão de transitiva: major ali também conta.
const SECOES = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies', 'overrides'];

// nome → [{ secao, spec }]. Valor que não é string (override aninhado) vira o JSON dele: mudou → dúvida.
function dependencias(pkg) {
  const out = new Map();
  for (const secao of SECOES) {
    const bloco = pkg?.[secao];
    if (!bloco || typeof bloco !== 'object') continue;
    for (const [nome, valor] of Object.entries(bloco)) {
      const spec = typeof valor === 'string' ? valor : JSON.stringify(valor);
      out.set(nome, [...(out.get(nome) ?? []), { secao, spec }]);
    }
  }
  return out;
}

// Compara um package.json da base (antes) com o da cabeça do PR (depois), já como JSON, seção por seção.
// antes/depois: texto do arquivo, ou null quando ele não existe daquele lado (arquivo novo ou apagado).
// Devolve majors ("express ^4.18.2 → ^5.3.0 (server/package.json)") e dúvidas (spec trocado que a régua não lê,
// JSON ilegível): em dúvida, vermelho. Dependência só de um lado é nova ou retirada, não bump. Dependência movida
// de seção (devDependencies → dependencies) é comparada do mesmo jeito. Scripts, "version" e o lockfile não entram:
// quem declara a dependência é o package.json, e o lockfile só repete as versões e as transitivas.
export function compararPackageJson(antes, depois, arquivo) {
  const majors = [];
  const duvidas = [];
  const ler = (texto) => {
    if (texto === null || texto === undefined) return {};
    try {
      return JSON.parse(texto);
    } catch {
      duvidas.push(`${arquivo}: JSON ilegível`);
      return null;
    }
  };
  const a = ler(antes);
  const b = ler(depois);
  if (!a || !b) return { majors, duvidas };
  const da = dependencias(a);
  const db = dependencias(b);
  for (const [nome, lista] of db) {
    const anteriores = da.get(nome);
    if (!anteriores) continue;
    const pares = [];
    const restoA = [...anteriores];
    const restoB = [];
    for (const item of lista) {
      const i = restoA.findIndex((x) => x.secao === item.secao);
      if (i >= 0) pares.push([restoA.splice(i, 1)[0], item]);
      else restoB.push(item);
    }
    for (let i = 0; i < Math.min(restoA.length, restoB.length); i++) pares.push([restoA[i], restoB[i]]);
    for (const [x, y] of pares) {
      if (x.spec === y.spec) continue;
      const desc = `${nome} ${x.spec} → ${y.spec} (${arquivo})`;
      const va = versaoDoSpec(x.spec);
      const vb = versaoDoSpec(y.spec);
      if (!va || !vb) duvidas.push(desc);
      else if (mudouMajor(va, vb)) majors.push(desc);
    }
  }
  return { majors, duvidas };
}

// Workspace novo (ou retirado) no package.json da raiz traz árvore de código e dependências que nenhuma linha da lista
// conhece, e compararPackageJson não lê o campo (B1 de D-2026-12-02-LINHA-DETERMINISTICA). Qualquer diferença no valor
// conta, inclusive a ordem. JSON ilegível já vira dúvida lá, então aqui não conta de novo.
export function mudouWorkspaces(antes, depois) {
  const campo = (texto) => JSON.stringify((texto === null || texto === undefined ? null : JSON.parse(texto))?.workspaces ?? null);
  try {
    return campo(antes) !== campo(depois);
  } catch {
    return false;
  }
}

// Script de gate trocado ou retirado afrouxa o gate no próprio CI do PR. JSON ilegível já vira dúvida em
// compararPackageJson, então aqui não conta de novo.
const PACOTE_COM_GATE = /^(server|my-app)\/package\.json$/;
const SCRIPTS_DE_GATE = ['lint', 'check:arch', 'lint:gate'];

function gatesMudados(antes, depois) {
  const scripts = (texto) => (texto === null || texto === undefined ? null : JSON.parse(texto))?.scripts ?? {};
  try {
    const a = scripts(antes);
    const b = scripts(depois);
    return SCRIPTS_DE_GATE.filter((nome) => a[nome] !== undefined && a[nome] !== b[nome]);
  } catch {
    return [];
  }
}

// revisor: o revisor-independente é obrigatório só no vermelho de CÓDIGO (D-2026-11-06-REVISAO-CONVERGENCIA).
// Arquivo vermelho em .md da lista dura (cédula, gate, CLAUDE.md, agente, skill) vai ao lote do dono sem revisor. O .md
// vermelho fora dela (ADR, texto de pasta fiscal) entra com o PASS do revisor, como código (D-2026-12-11-FILA-E-FICHA-DE-PR §4).
const SO_TEXTO = /\.md$/i;

// Norma e manual baixados como evidência: casam com a lista dura pelo nome (reinf), mas não são código nem regra.
export const EVIDENCIA = /^pesquisas-legais\//;

const PACKAGE_JSON = /(^|\/)package\.json$/;

// pacotes: [{ arquivo, antes, depois }] lidos do PR (modo pr). undefined = não lido (modo arquivos); null = a
// leitura falhou — com package.json no PR, vermelho: sem o conteúdo não dá para provar que nenhuma major mudou.
//
// lote (MR-9, D-2026-11-10-METODO-FABLE-5-2): PR vermelho entra com o PASS do revisor, sem o dono, só quando TODO motivo
// dele é "arquivo vermelho de código fora da lista dura". Qualquer outro motivo vai ao lote por padrão: `motivar()` põe o
// motivo nos dois vetores, e só a exceção declarada (`foraDaLista`) o poupa. Motivo novo que alguém acrescente aqui cai no
// lote sem editar mais nada. Contrato da saída: `.claude/prompts/maestro.md` (tabela de merge) e METODO-REGUA-DE-MERGE-brief §4.1.
export function classificar({ arquivos, titulo = '', draft = false, pacotes }) {
  const motivos = [];
  const motivosLote = [];
  let revisor = false;
  const motivar = (texto, { foraDaLista = false, textoLote = texto } = {}) => {
    motivos.push(texto);
    if (!foraDaLista) motivosLote.push(textoLote);
  };
  for (const f of arquivos) {
    const hit = VERMELHO.find((v) => v.re.test(f));
    const duro = EVIDENCIA.test(f) ? undefined : LOTE_DURO.find((d) => d.re.test(f));
    if (hit) {
      const texto = SO_TEXTO.test(f) && Boolean(duro);
      if (!texto) revisor = true;
      motivar(`${f} — ${hit.motivo}`, texto
        ? { textoLote: `${f} — vermelho de texto (decisão do dono, sem revisor)` }
        : { foraDaLista: true }); // o único motivo que não é lote: vermelho fora da lista dura, que confere abaixo
    }
    if (duro && !hit) {
      // A área do dono é vermelha por si: login, pagamento e lint não entram como verde (D-2026-12-11-FILA-E-FICHA-DE-PR §4).
      motivos.push(`${f} — área do dono: ${duro.motivo}`);
      if (!SO_TEXTO.test(f)) revisor = true;
    }
    if (duro) motivosLote.push(`${f} — lista dura: ${duro.motivo}`);
  }
  const majors = [];
  const duvidas = [];
  for (const p of pacotes ?? []) {
    const r = compararPackageJson(p.antes, p.depois, p.arquivo);
    majors.push(...r.majors);
    duvidas.push(...r.duvidas);
  }
  for (const d of majors) motivar(`dependência major: ${d}`);
  for (const d of duvidas) motivar(`dependência ilegível (em dúvida, vermelho): ${d}`);
  if ((pacotes ?? []).some((p) => p.arquivo === 'package.json' && mudouWorkspaces(p.antes, p.depois))) {
    motivar('workspaces: o package.json da raiz mudou o campo "workspaces"');
    revisor = true;
  }
  for (const p of (pacotes ?? []).filter((x) => PACOTE_COM_GATE.test(x.arquivo))) {
    for (const nome of gatesMudados(p.antes, p.depois)) {
      motivar(`script de gate: "${nome}" mudou (${p.arquivo})`);
      revisor = true;
    }
  }
  if (!majors.length && bumpMajor(titulo)) motivar(`dependência major: ${titulo}`);
  if (majors.length || duvidas.length || bumpMajor(titulo)) revisor = true;
  if (pacotes === null && arquivos.some((f) => PACKAGE_JSON.test(f))) {
    motivar('package.json do PR não pôde ser lido (em dúvida, vermelho)');
    revisor = true;
  }
  if (/n[ãa]o mergear/i.test(titulo)) motivar('título pede para não mergear');
  if (draft) motivar('PR em draft');
  if (arquivos.length === 0) { motivar('sem lista de arquivos (em dúvida, vermelho)'); revisor = true; }
  const vermelho = motivos.length > 0;
  // lote só existe no vermelho; arquivo da lista dura já deixou o PR vermelho acima.
  const lote = vermelho && motivosLote.length > 0;
  return { classe: vermelho ? 'vermelho' : 'verde', motivos, revisor, lote, motivosLote: lote ? motivosLote : [] };
}

function gh(args) {
  return execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
}

// Conteúdo do arquivo num commit; null só se o arquivo não existe nele ("gh: Not Found (HTTP 404)"). Outro erro
// sobe, inclusive "No commit found for the ref … (HTTP 404)": ref que não resolve não é arquivo ausente.
function conteudo(repo, caminho, sha) {
  try {
    return gh(['api', `repos/${repo}/contents/${caminho.split('/').map(encodeURIComponent).join('/')}?ref=${sha}`,
      '-H', 'Accept: application/vnd.github.raw']);
  } catch (e) {
    if (arquivoAusente(e.stderr)) return null;
    throw e;
  }
}

export function arquivoAusente(stderr) {
  return /gh: Not Found \(HTTP 404\)/.test(String(stderr ?? ''));
}

const SHA = /^[0-9a-f]{40}$/;

// Lê cada package.json do PR no merge-base (não na ponta da main: mudança que a main fez depois apareceria como
// bump ao contrário) e na cabeça do PR.
function lerPacotes(pr, arquivos) {
  const alvo = arquivos.filter((f) => PACKAGE_JSON.test(f));
  if (!alvo.length) return undefined;
  try {
    const base = gh(['api', `repos/${pr.repo}/compare/${pr.baseRefOid}...${pr.headRefOid}`, '--jq', '.merge_base_commit.sha']).trim();
    if (!SHA.test(base) || !SHA.test(pr.headRefOid)) throw new Error(`merge-base ou cabeça inválidos: ${base} ${pr.headRefOid}`);
    return alvo.map((arquivo) => ({ arquivo, antes: conteudo(pr.repo, arquivo, base), depois: conteudo(pr.repo, arquivo, pr.headRefOid) }));
  } catch {
    return null; // classificar() marca vermelho: sem os dois lados não dá para provar que nenhuma major mudou
  }
}

// A lista de arquivos vem paginada da API: `gh pr view --json files` para nos 100 primeiros (o #1099 tem 441 e os
// package.json ficavam de fora). Renomeado conta pelos dois caminhos: tirar um arquivo do caminho vermelho é tocar nele.
function lerPr(n) {
  const pr = JSON.parse(gh(['pr', 'view', String(n), '--json', 'title,isDraft,baseRefOid,headRefOid,url']));
  pr.repo = new URL(pr.url).pathname.split('/').slice(1, 3).join('/');
  const arquivos = gh(['api', `repos/${pr.repo}/pulls/${n}/files`, '--paginate', '--jq', '.[] | .filename, (.previous_filename // empty)'])
    .split(/\r?\n/).filter(Boolean);
  return { arquivos, titulo: pr.title, draft: pr.isDraft, pacotes: lerPacotes(pr, arquivos) };
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop());
if (isMain) {
  const [cmd, ...resto] = process.argv.slice(2);
  const json = resto.includes('--json');
  const args = resto.filter((a) => a !== '--json');
  let entrada;
  if (cmd === 'pr' && args[0]) entrada = lerPr(args[0]);
  else if (cmd === 'arquivos') entrada = { arquivos: args };
  else {
    console.error('uso: classe-risco.mjs pr <n> [--json] | arquivos <caminho...>');
    process.exit(2);
  }
  const r = classificar(entrada);
  if (json) console.log(JSON.stringify(r));
  else {
    const rev = r.classe === 'vermelho' ? ` · revisor: ${r.revisor ? 'obrigatório' : 'não (só texto)'}` : '';
    const lote = r.classe === 'vermelho' ? ` · lote: ${r.lote ? 'sim' : 'não (entra com revisor PASS)'}` : '';
    console.log([r.classe + rev + lote, ...r.motivos.map((m) => `  - ${m}`),
      ...r.motivosLote.map((m) => `  - lote: ${m}`)].join('\n'));
  }
}
