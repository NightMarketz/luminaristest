# FE-INCR-PAIS-NA-BORDA-F9 — a tela separa o que é do Brasil

- **Data:** 24/12/2026 · **Nó:** [[PAIS-NA-BORDA]], fatia **F9** (nova; o ADR deixou o front fora das fatias, §5 e §9) · **Prazo:** de 04/01 a
  22/01/2027 (F-PBF9-1 a).
- **Autorização:** dono, chat, 24/12/2026: *"Sim, planeja a tela"*. Autorizou o **BRIEF**. Forks ratificados no mesmo dia: *"Ratificar as três"* (§7).
  **Código:** sem `executa`.
- **Base medida:** `origin/main` `fb7a206f8`. Graus: **V** verificado · **I** inferido. O desenho foi **ensaiado no código** e desfeito (§1, itens 6 a 9).

```
RESUMO PARA O DONO
O QUE MUDA:     as telas de imposto, nota e escrituração do Brasil ganham pasta própria, e as telas gerais param de
                conhecê-las. Quem usa não vê diferença nenhuma.
POR QUÊ:        1. o servidor já está sendo separado; a tela ficou de fora e continua misturada;
                2. hoje, para abrir outro país, seria preciso mexer na tela principal da contabilidade;
                3. sem uma trava, cada tela nova do Brasil aumenta a mistura;
                4. de brinde, a contabilidade abre mais leve: 307 kB em vez de 375, medido no ensaio.
VALE PARA:      contabilidade, documento fiscal na venda, CEP, CPF e CNPJ em cadastro, pergunta fiscal da entrevista.
                Fica de fora: cobrança (boleto e Pix), moeda, fuso e tradução para outro idioma.
COMO FICA:      antes:  tela geral ──► peça do Brasil (32 ligações diretas)
                depois: tela geral ──► tomada vazia ◄── peças do Brasil
CUSTO E RISCO:  8 PRs, 8 revisões. O risco é uma aba, um botão ou um texto sumir: cada PR compara as 28 abas
                antes e depois.
VOCÊ DECIDIU:   1. quando fazer? → de 04/01 a 22/01/2027, depois que o servidor terminar.
                2. a regra "centro não conhece país" passa a valer também na tela? → sim, com trava no CI.
                3. campos do Brasil dentro de tela geral (CRC, NCM, CPF do sócio) entram agora? → sim.
```

## Contexto

Nó [`PAIS-NA-BORDA`](../plano/nos/PAIS-NA-BORDA.md), regras R1 a R7 do [ADR](../adr/ADR-PAIS-NA-BORDA.md) §1. Atende `L-20261224-102354-f63c` (front sem fatia) e
`L-20261223-211326-11cc` (máscara de CPF e CNPJ no formulário).

## 1. Fatos medidos

1. **70 arquivos são do Brasil** (13.891 linhas), mais os testes deles. Critério: a tela segue o contrato que usa; depois da F5 os contratos brasileiros
   moram em `types/contracts/accounting/paises/br`. O que o contrato não decide vai pela pergunta da R5 (V, por script).
2. **Retenção na fonte é conceito do centro** (ADR R1). `SufferedWithholdingFields` e `lib/sufferedWithholding` ficam; a lista de tributos vem do país (V).
3. Cerca de 32 arquivos buscam `Field` e `inputClass`, peças neutras, num arquivo do SPED; três formatadores de número (`formatCentsStr`, `formatBp`,
   `formatPctHundredths`) moram em arquivos fiscais (V). Sem tirar isso antes, a trava acusa 48 ligações em 28 arquivos, e não 32 em 11.
4. A regra `U9` do front já exige que uma feature só importe outra por `features/<x>/public/`. `SaleDetailPanel` (venda) importa hoje o botão e a
   seção de nota direto, como exceção registrada (V).
5. Três testes e scripts citam essas pastas **pelo caminho**: `scripts/classe-risco.mjs:211` (protege `components/dfe/**` como tela de emissão, com revisor
   obrigatório), o teste dele e `__tests__/styles/globalFieldRuleCascade.test.ts` (V). O primeiro perderia a proteção **em silêncio**.
6. **Ensaio, mudança de pasta:** 71 arquivos movidos, 170 com import trocado, `tsc` com 0 erros (V).
7. **Ensaio, porta:** as três abas, o bloco de obrigações, a nota na venda, a UF e a retenção passaram pela porta. As ligações do centro caíram de **32 para
   10**. As 10 que restam (cadastro, CEP, entrevista e rótulos de política) **não** foram ensaiadas: são o PR-F9-3 (V).
8. **Ensaio, testes:** 128 arquivos de teste da contabilidade e da venda, sem ligar país: 1.210 passam e 22 falham (uma é a intermitente já na caixa,
   `L-20261223-213035-fb92`). Repeti 8 dos 10 arquivos que quebraram com o
   Brasil ligado: de 99 testes, 95 passam; 3 dos 4 restantes passam com mais de 1 segundo de espera, porque a peça agora carrega sob demanda; o último lê a
   lista fixa `TABS` e tem de mudar. Os 2 arquivos não repetidos pedem trocar caminho (V).
9. **Ensaio, tamanho:** build de produção antes e depois. `/accounting` cai de **375 para 307 kB** no primeiro carregamento, porque as abas do Brasil passam a
   baixar sob demanda; `/_app`, que toda página carrega, sobe de 174 para 177 kB; `/dashboard`, de 195 para 196 kB (V).
10. **Textos:** `accounting.json` tem 2.981 chaves em cada idioma: 1.144 só do Brasil, 1.684 só do centro, 43 dos dois (42 em `fiscalProfile`) e 110 que o
    script não ligou a nenhuma tela (V por script; as 110 pedem conferência uma a uma). Outras 47 chaves de telas do centro trazem sigla brasileira no texto.
11. O `react-i18next` aceita lista de namespaces com `nsMode: 'fallback'`: procura no primeiro e cai no segundo (V, `useTranslation.js:50`).
12. O navegador guarda só uma coisa dessas telas: `luminaris.nfe.mapping.v1` (V).

## 2. Checklist

### PR-F9-1 — peças neutras saem dos arquivos fiscais
1. `spedFormParts.tsx` vira `components/formParts.tsx`; todos importam de lá e a reexportação do `SpedGenerationPanel` acaba.
2. Os três formatadores vão para `features/accounting/lib/formatCents.ts`, sem mudar resultado.

### PR-F9-2 — porta da contabilidade e trava
3. `features/accounting/public/countryUi.tsx`: contrato do §4, com padrão vazio.
4. `features/accounting/paises/br/ui.tsx` exporta `brAccountingUi`; `pages/_app.tsx` liga. Painel carrega sob demanda (`next/dynamic`).
5. `AccountingView`: a barra é a lista do centro mais a do país, na ordem de hoje; `?tab=` é conferido contra a lista final. `DELEGATED_TABS` fica no centro.
6. `ano` (Apuração → Perfil fiscal), `seção` (NF-e → Imobilizado) e o atalho do SPED para os sócios passam por um só `navigate`.
7. Retenção: a lista de tributos vem da porta; o resumo e o `useSufferedWithholdings` são do Brasil.
8. Regra `U12` no `my-app/.dependency-cruiser.cjs`: centro não importa `paises/<cc>/`, nem por tipo; e uma pasta de país não importa outra. `error`, sem exceção.
9. Auxiliar de teste que liga o Brasil, e um teste da contabilidade **sem país**.
10. Emendas: ADR-PAIS-NA-BORDA §3, §5 e §9, e ADR-ARCH-BOUNDARIES (texto do F-PBF9-2).

### PR-F9-3 — portas fora da contabilidade
11. Venda: `SaleDocuments` entrega o botão e a seção de nota; a prévia pedida numa venda não abre em outra.
12. `lib/country/countryUi.tsx`: documento (máscara e validação), endereço por CEP e lista de UF, para `InputField`, `DynamicForm`, `PeopleWizardModal`,
    `PartnersSection` e `DeliveryPanel`.
13. `features/interview/public/countryUi.tsx`: a pergunta fiscal das três telas da entrevista.
14. Rótulos fiscais de `lib/policyPayload.ts` vêm da porta. Ao fim deste PR, o centro tem **0** ligação com peça do Brasil.

### PR-F9-4, 5 e 6 — mudança de pasta (`git mv`, sem lógica)
15. **F9-4, documentos (21 arquivos):** `dfe/*`, `NfePanel`, certificado, assinador e serviços. Junto: `classe-risco.mjs` e o teste dele.
16. **F9-5, tributos (29):** `Simples*`, `MeiEnquadramentoSection`, `PresumidoServicosSection`, perfis fiscais, apuração e serviços.
17. **F9-6, escrituração e cadastro (20):** `Sped*`, `Ecf*`, `Lalur*`, `CompliancePanel`, referencial, `cnpj`, CEP e pergunta fiscal.
18. Em cada um: o teste vai junto; os caminhos do `known-violations` são reescritos e nenhuma regra ganha entrada.

### PR-F9-7 — textos
19. Namespace `accountingBr` (pt e en) com as chaves só do Brasil. Entra **no mesmo PR** em `next-i18next.config.js`, `pages/accounting` e `pages/dashboard`.
20. As 43 divididas ficam no centro. As 110 sem dono são conferidas à mão; chave morta vai para a caixa, não é apagada aqui.

### PR-F9-8 — campos do Brasil em tela geral (F-PBF9-3)
21. CRC e UF (`DeliveryPanel`, `GovernanceScope`, `ReviewDetailModal`), NCM (`FixedAssetFormModal`, `DepreciationRatesSection`), CPF e CNPJ (`PartnersSection`) e
    IBS/CBS (`AccountsReceivablePanel`) viram grupo de campos da porta.
22. `useAccountingT` passa a procurar primeiro nos textos do país. As siglas dos textos do centro (39 chaves; as outras 8 são de cobrança) vão para
    `accountingBr` com o texto de hoje, e o centro fica com o texto genérico.

## Critérios de aceite (DoR)

1. **Dado** o Brasil ligado, **quando** a contabilidade abre, **então** são as mesmas 28 abas, na mesma ordem e com os mesmos textos — *Verificação:* unit (lista gravada antes do PR-F9-2)
2. **Dado** nenhum país ligado, **quando** abre com `?tab=apuracao`, **então** mostra 25 abas, cai no Balancete e não quebra — *Verificação:* unit
3. **Dado** um contador em modo cliente, **quando** abre a contabilidade, **então** vê só `periodos`, `compliance` e `politica`, mesmo com aba nova do país — *Verificação:* unit
4. **Dado** a prévia de NFS-e pedida na venda A, **quando** o painel passa para a venda B antes da resposta, **então** a confirmação não abre em B — *Verificação:* unit (teste existente, sem afrouxar)
5. **Dado** um arquivo do centro que importa `paises/br`, **quando** roda `npm run check:arch`, **então** falha pela `U12`; retirado, passa — *Verificação:* plantio, com a saída no PR
6. **Dado** o mapeamento de NF-e já salvo no navegador, **quando** a tela nova abre, **então** ele aparece preenchido — *Verificação:* unit (chave `luminaris.nfe.mapping.v1` intacta)
7. **Dado** a pasta `paises/br/components/dfe/`, **quando** um PR a toca, **então** `classe-risco.mjs` responde `revisor: obrigatório` — *Verificação:* unit (`classe-risco.test.mjs`)
8. **Dado** as 28 abas e a venda com nota, **quando** o script compara o texto visível de antes e depois de cada PR, **então** a diferença é vazia, em pt e en — *Verificação:* Playwright local, com saída em JSON

- [ ] `tsc`, `lint:gate` e build de produção em 0; `U12` com 0 exceções; nenhuma regra do `known-violations` cresce (hoje 244 entradas ao todo).
- [ ] PR-F9-7: nenhuma chave nos dois arquivos, a soma por idioma é a mesma de antes do PR (hoje 2.981), e pt e en têm as mesmas chaves. O PR-F9-8 só repete
  as siglas que o país sobrepõe.

**Não funcional:** primeiro carregamento no build de produção: na fatia inteira, `/_app` sobe no máximo 5 kB (hoje 174) e `/accounting` não passa de 375 kB
(hoje 375; no ensaio, 307).

## Fora de escopo

- Cobrança, boleto e Pix: o servidor ainda não tem fatia (`L-20261224-102358-aabc`); a tela espera por ela.
- Moeda, fuso e `pt-BR` nos formatos (T9). Traduzir ou abrir outro país (P-i18n). Escolher o país por empresa: a ligação é fixa.
- Renomear campo da API: os nomes ficam como a F6 deixar (F-PBF6-4 a).
- Mudar texto, ordem de aba ou visual.

## 4. Contratos (esboço)

```ts
// features/accounting/public/countryUi.tsx — ensaiado, menos os itens com *
interface CountryPanelProps {
  unitId: string; year?: number; onLedgerChange(): void;
  navigate(tab: string, params?: { section?: 'bens' | 'classes' | 'taxas' | 'contas'; year?: number }): void;
}
interface AccountingCountryUi {
  tabs: readonly { id: string; after: string; labelKey: string; label: string; Panel: ComponentType<CountryPanelProps> }[];
  ComplianceSections: ComponentType<CountryPanelProps>;
  WithheldSummary: ComponentType<{ unitId: string }>;
  SaleDocuments: ComponentType<{ unitId; saleId; canEmit; emitLabel; children(parts: { action; section }): ReactNode }>;
  withholdingTaxes: readonly SufferedTributo[];
  policyLabels*; textNamespaces*; AccountantRegistrationFields*; AssetClassificationFields*;
}
// lib/country/countryUi.tsx* : taxId { mask, validate, label } · AddressField · regionCodes
// features/interview/public/countryUi.tsx* : FiscalQuestion
```

**Bordas:**
- **Dado antigo:** link guardado com `?tab=nfe`, `perfil-fiscal` ou `apuracao` abre a mesma aba; os ids não mudam. A chave do navegador também não.
- **Uso errado:** id de aba desconhecido cai no Balancete, como hoje. Aba do país cujo `after` não existe no centro: o teste do item 9 falha.
- **Repetição e concorrência:** não há gravação nova. Trocar de venda durante a prévia: critério 4.
- **Quem pode:** a permissão continua no servidor e em `DELEGATED_TABS`; aba de país nasce escondida no modo cliente.
- **Falha ao baixar a peça:** o `ErrorBoundary` do `_app` mostra o erro. É o caminho de hoje para as telas que já carregam sob demanda (I).
- **Efeito ao lado e formato gravado:** nenhum.

## 5. Fases

| Fase | PR | O que a revisão prova | Handoff |
|---|---|---|---|
| 1 | F9-1 | nenhum número muda de formato; diff só de import e de lugar | depois do merge |
| 2 | F9-2 | 28 abas com o Brasil, 25 sem; plantio da `U12` | depois do merge |
| 3 | F9-3 | 0 ligação do centro; CPF, CNPJ e CEP mascaram e validam como hoje | depois do merge |
| 4 | F9-4, F9-5, F9-6 | `git diff -M` só com renome, import e caminho citado em texto; proteção do `classe-risco` de pé | um por sessão |
| 5 | F9-7 | soma das chaves e telas sem chave crua | depois do merge |
| 6 | F9-8 | telas gerais iguais com o Brasil; sem sigla sem ele | fecha a fatia |

## 6. Escolhas tomadas (rotina)

- **Porta primeiro, pasta depois.** Assim o PR de pasta não tem lógica, e o de lógica não tem 40 renomes no meio.
- **Porta em `public/`, não em `ports/`:** `public/` é o que a `U9` do front já aceita entre features. No ensaio, `ports/` criou uma violação nova.
- **Provedor com padrão vazio.** Esquecer de ligar o país aparece como aba faltando, e o critério 1 pega.
- **Retenção com a lista no país**, e não a tela inteira (ADR R1).
- Nomes da borda ficam em português onde já estão (F-PBA-2 a).

## 7. Forks — RATIFICADOS em 24/12/2026 (todos em (a))

Dono, chat, 24/12/2026: *"Ratificar as três"*, em resposta à pergunta "Ratifica as três recomendações do plano da tela?". Vale o caminho **(a)** em todos; os
outros ficam como registro. Ratificar não é `executa`.

- **F-PBF9-1 — prazo.** (a) **ratificado:** de 04/01 a 22/01/2027. A pasta dos contratos só fica pronta no fim da F5 (M6, 28/12), e a fila até 31/12 não tem
  folga. (b) Até 31/12, junto com o resto: 8 PRs a mais nos mesmos dias, disputando as 10 vagas com a F5 e a F6. (c) Só quando houver cliente fora do Brasil:
  a mistura cresce até lá.
- **F-PBF9-2 — a regra do ADR passa a valer na tela, e o país liga no `_app`.** (a) **ratificado:** R1 a R3 valem no `my-app`, com a `U12` no CI e a ligação em
  `pages/_app.tsx`, um lugar só. (b) Ligar em cada página (`accounting`, `dashboard`, entrevista): menos código no início, mas página nova pode esquecer.
  (c) Só mudar de pasta, sem trava: mais barato, e a mistura volta.
- **F-PBF9-3 — campos do Brasil em tela geral.** (a) **ratificado:** entram, no PR-F9-8. Sem eles a contabilidade "sem país" ainda pede CRC e NCM. (b) Ficam
  na caixa: a fatia fecha com 7 PRs, e a trava não vê o que falta, porque campo solto não é import.

## 8. Pendente de validação externa e insumos ausentes

- Regra contábil, fiscal ou legal: nenhuma muda.
- **Insumo ausente:** o desenho do PR-F9-8 depende dos nomes que a F6 deixar nos models mistos. O item 21 é conferido contra a `main` antes de começar.

## 9. Achados fora de escopo

Nenhum novo. Já na caixa: `aabc` (cobrança), `4d4c` (kits), `b14f` (trechos pequenos do servidor).

## 10. Dependências de merge

- F5, até a M6 · **antes** do PR-F9-4 · os contratos brasileiros mudam de pasta, e o import das telas mudaria duas vezes.
- F6, ondas 1 a 6 · **antes** do PR-F9-8 · o grupo de campos nasceria com nome que muda.
- PR-F9-1 · **antes** do PR-F9-2 · a trava acusaria 48 ligações, e não 32.
- PR-F9-2 e PR-F9-3 · **antes** dos PRs F9-4 a F9-6 · mover primeiro cria ligação proibida.
- [#1825](https://github.com/NightMarketz/luminaristest/pull/1825) e [#1832](https://github.com/NightMarketz/luminaristest/pull/1832) · **antes** do PR-F9-3 · mexem nas telas da entrevista, onde entra a
  pergunta fiscal.
- [[CICLO-FISCAL]], branches 4a a 4e · **antes** do PR-F9-5, ou esperam por ele · mexem nas telas e no serviço do Simples e em `accounting.json`.

## 11. Ficha por PR

| Campo | F9-1 | F9-2 | F9-3 | F9-4 a F9-6 | F9-7 | F9-8 |
|---|---|---|---|---|---|---|
| Branch | `dev/pnb-f9-1-neutral` | `dev/pnb-f9-2-port` | `dev/pnb-f9-3-ports` | `dev/pnb-f9-4-docs`, `-5-taxes`, `-6-books` | `dev/pnb-f9-7-texts` | `dev/pnb-f9-8-fields` |
| Destino | main | main | main | main | main | main |
| Sobreposição | conferir na abertura | idem | idem | nenhum PR aberto nas telas do grupo | nenhum PR que mexa em `accounting.json` | conferir na abertura |
| Dependências | nenhuma | F9-1 | F9-2 | F9-3; F5 (M6) | F9-6 | F9-7; F6 |
| Tamanho | ~35 arq., ~100 lin.: troca de import por script | ~20 arq., ~600 lin. | ~18 arq., ~500 lin. | ~40 arq. cada, ~250 lin. fora de renome: mecânico | ~55 arq., chaves movidas por script | ~15 arq., ~600 lin. |
| Aprovação | revisor | revisor | revisor | revisor | revisor | revisor |
| Depois de pronto | nada muda para quem usa | idem | idem | idem | idem | idem |
| Se der errado | `git revert` | `git revert` | `git revert` | `git revert`, do último para o primeiro | `git revert` | `git revert` |

## 12. Write-set

`my-app/features/accounting/**` · `my-app/features/interview/**` · `my-app/features/dashboard/category-views/{finance/components/sales,people/components}/**` ·
`my-app/features/dashboard/components/forms/**` · `my-app/lib/services/**` · `my-app/lib/paises/**` · `my-app/lib/country/**` · `my-app/lib/cnpj.ts` ·
`my-app/pages/{_app.tsx,accounting/index.tsx,dashboard/index.tsx}` · `my-app/__tests__/styles/globalFieldRuleCascade.test.ts` · `scripts/classe-risco.mjs` ·
`scripts/classe-risco.test.mjs`. **Choke points (PAR-001):** `my-app/.dependency-cruiser.cjs`, `my-app/.dependency-cruiser-known-violations.json`,
`my-app/next-i18next.config.js`, `my-app/public/locales/{pt,en}/accounting.json`.
