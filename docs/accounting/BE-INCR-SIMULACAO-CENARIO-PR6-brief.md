# BRIEF — BE-INCR-SIMULACAO-CENARIO PR-6: importar arquivos para preencher o cenário

> Nó: `docs/plano/nos/SIMULACAO-CENARIO.md` · PRE-ADR §3 (item 17) e §6 (PR-6) · contrato: BRIEF do PR-0 (`origin = ACTUAL`,
> `source.type = DOCUMENT`). Sessão `sessao-planejamento`, 13/12/2026. **Sem `executa`.** Fork F-SIM-32 ratificado pelo dono em 13/12, na recomendação.

## TLDR (2 linhas)
O PR-6 lê arquivos que o salão já tem e devolve o pedaço do cenário que eles provam, marcado como `ACTUAL` com fonte
`DOCUMENT`. São um PR por formato. Risco principal: três dos quatro formatos não foram lidos (insumo ausente), então só o
6a (XML da NFS-e) está pronto para `executa`. Os outros três ficam planejados até o formato chegar.

## 0. Formulário

- **Item:** PR-6 do nó `SIMULACAO-CENARIO` (PRE-ADR §6: "importação, um PR por formato").
- **Autorização:** a do BRIEF do PR-1 (§0); sem `executa`.
- **Insumos:**
  - `server/src/lib/nfse.ts` (`parseNfseAutorizada`) e `server/src/lib/ofx.ts` (`parseOfx`);
  - `DataExchangeImportService.ts` (importação para o razão, com `postEntry`);
  - contrato do PR-0.
- **Nós vizinhos:** consome os parsers de `lib/`. É consumido pelo FE-INCR (botão "importar" do formulário).

## 1. Fatos medidos

| Fato | Onde |
|---|---|
| `parseNfseAutorizada(input: string \| Buffer): ParsedNfse` já lê o XML da NFS-e autorizada | `server/src/lib/nfse.ts:85` |
| `parseOfx(buffer): InTable` lê extrato OFX | `server/src/lib/ofx.ts:107` |
| `DataExchangeImportService` importa planilha **para o razão**, com job, validação e `postEntry` (2 commits) | `server/src/features/accounting/services/DataExchangeImportService.ts:1-6`, `:96-212` |
| Não há parser de PGDAS-D (declaração ou extrato), de extrato de maquininha nem de folha (holerite ou eSocial S-1200) em `server/src` | busca por `parse*` em `server/src` (13/12) |

## 2. Checklist numerado

6.1 **Rota sem estado (F-SIM-32 a)** `POST /accounting/simulacoes/cenario/br/importar/:formato` (multipart, um arquivo).
    - Devolve `{ patch: Partial<CenarioSimulacaoBr>, avisos: string[] }`.
    - Não grava nada: nem job, nem razão, nem arquivo.
    - O FE aplica o patch no formulário e mostra o que mudou.
6.2 Todo valor do patch tem `origin = ACTUAL` e `source = { type: 'DOCUMENT', reference: '<formato>:<nome do arquivo>:<sha256 curto>', referenceDate: null }`.
6.3 **6a — XML da NFS-e** (um ou vários, até 500 arquivos ou 20 MB).
    - Lê com `parseNfseAutorizada`.
    - Agrupa por `cTribNac` e por mês.
    - O patch traz `opening.priorMonths[].revenue` (meses anteriores a 2027) e, quando o ano é 2027, `revenueProfile = MONTH_BY_MONTH` com `serviceRevenue` dos meses presentes.
    - Nota cancelada ou substituída fica fora, com aviso.
6.4 **6b — PGDAS-D:** `opening.priorMonths[].revenue` e `payroll` dos 12 meses anteriores (RBT12 e fator r). **Insumo ausente:** o formato (PDF da declaração ou do extrato) não foi lido.
6.5 **6c — extrato da maquininha:** `typical.paymentMix`, `typical.settlementDays` e `typical.cardFeeBp` pela média dos 3 últimos meses. **Insumo ausente:** o formato do arquivo varia por adquirente e não foi lido. O OFX (`parseOfx`) dá o crédito no banco, mas não a forma de pagamento.
6.6 **6d — folha:** `registry.team[]` com `salary` e `role`. **Insumo ausente:** o formato (holerite em PDF, CSV do sistema de folha ou eSocial S-1200) não foi escolhido.

## 3. Contratos e bordas

```ts
// server/src/features/accounting/paises/br/models/cenario/importacao/nfseParaCenario.ts — puro
export function nfseParaCenario(notas: readonly ParsedNfse[], ano: 2027): { patch: DeepPartial<CenarioSimulacaoBr>; avisos: string[] };
// rota: multer em memória (como as rotas de upload existentes), limite de 20 MB; controller → CenarioSimulacaoService.importar(scope, formato, arquivos)
```

| Borda | Resposta |
|---|---|
| Dado antigo | Não há: nada é gravado |
| Repetição | Mesmo arquivo ⇒ mesmo patch; o FE substitui, não soma |
| Concorrência | Sem estado |
| Uso errado | `formato` fora de `NFSE_XML` (e dos outros quando existirem) ⇒ 400 `FORMATO_SEM_IMPORTADOR`; XML que não é NFS-e autorizada ⇒ 400 com o nome do arquivo; acima de 500 arquivos ou de 20 MB ⇒ 413 |
| Quem pode | `assertRead(scope)`, como o PR-1b |
| Contagem | 500 arquivos e 20 MB por chamada |
| Limite que recusa × impresso | Recusa: os de cima. Impresso: nota cancelada fora, mês sem nota |
| Efeito ao lado | Nenhum: o arquivo não é guardado e o nome só vai no `reference` |
| Formato gravado | Nenhum |

## 4. Forks — RATIFICADOS em 13/12/2026

### F-SIM-32 — Importar com ou sem estado

| Caminho | O que é |
|---|---|
| **(a) rota sem estado que devolve um patch** | coerente com F-SIM-2 a ("não guarda por ora"); o arquivo não fica no servidor |
| (b) reusar o job do `DataExchangeImportService` | ganha validação em lote e reprocessamento, mas grava job e arquivo, e o serviço foi feito para lançar no razão |

**Recomendação: (a).** Grau **verificado** (o serviço de intercâmbio foi lido nas linhas 1–6 e 96–212; ele lança no razão).

**Ratificado (13/12):** (a), na recomendação.

## 5. Critérios de aceite (DoR)

Camada: unit para o conversor; integração para a rota.

- [ ] **Dado** 3 XMLs de NFS-e autorizadas de março de 2027 (cTribNac 060101) somando R$ 12.000,00, **quando** a rota
      `importar/NFSE_XML` recebe os arquivos, **então** o patch traz `revenueProfile.mode = MONTH_BY_MONTH` e
      `serviceRevenue[2].value = "1200000"`, com `origin = ACTUAL` e `source.type = DOCUMENT`.
- [ ] Uma NFS-e cancelada no lote fica fora da soma e gera 1 aviso com o número dela.
- [ ] `formato = PGDAS_D` antes do 6b ⇒ 400 `FORMATO_SEM_IMPORTADOR`.
- [ ] O número de linhas das tabelas do banco é o mesmo antes e depois da importação.

**Não funcional:** 500 XMLs (20 MB) são convertidos em menos de 3 s no p95 de 10 chamadas (integração). Cada parte fica abaixo de 15 arquivos e 800 linhas.

## Fora de escopo

- Gravar o arquivo ou o resultado da importação.
- Importar para o razão (isso é o `DataExchangeImportService`).
- 6b, 6c e 6d até o formato de cada um ser lido; cada um ganha um adendo a este BRIEF quando o arquivo de exemplo chegar.
- OCR de PDF.

## 6. Fases, pendências e dependências

| Parte | Itens | Arquivos | Estimativa |
|---|---|---|---|
| **6a** | 6.1–6.3 | `BR/models/cenario/importacao/nfseParaCenario.ts` + teste + fixtures XML, `CenarioSimulacaoService.ts` + teste, `controllers/cenarioSimulacaoController.ts`, `routes/accounting.ts`, `routes/docs/accounting.cenario-simulacao.paths.ts`, `__tests__/openapi-paths.test.ts`, teste de integração | 11 arquivos, ~620 linhas (fixtures XML são geradas e não contam) |
| **6b/6c/6d** | 6.4–6.6 | um conversor + teste + fixture por formato | ~3 arquivos e ~300 linhas cada, estimado sem o formato |

- **Insumos ausentes:** arquivo de exemplo do PGDAS-D, de 2 adquirentes de maquininha e da folha (com o dono; lacuna `L-20261213-044135-2d8a`).
- **Dependências de merge:**
  - `BE-INCR-SIMULACAO-CENARIO PR-1b` · antes · rota, serviço e controller.
  - `FE-INCR-SIMULACAO-CENARIO` · logo depois · botão "importar".
- **Write-set:** criar `server/src/features/accounting/paises/br/models/cenario/importacao/*.ts` e testes; editar
  `CenarioSimulacaoService.ts`, `cenarioSimulacaoController.ts`, `routes/accounting.ts`, `routes/docs/accounting.cenario-simulacao.paths.ts`;
  registros: `server/public/openapi.json`, `server/src/__tests__/openapi-paths.test.ts`.
