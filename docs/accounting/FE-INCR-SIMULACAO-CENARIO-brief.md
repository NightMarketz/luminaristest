# BRIEF — FE-INCR-SIMULACAO-CENARIO: tela do cenário (ficha, meses do ano e resultado)

> Nó: `docs/plano/nos/SIMULACAO-CENARIO.md` · PRE-ADR §6 (FE) · contrato: BRIEF do PR-0 (`CenarioBrDto.gen.ts`) · rota:
> BRIEF do PR-1 (`POST /accounting/simulacoes/cenario/br/calcular`). Sessão `sessao-planejamento`, 13/12/2026.
> **Sem `executa`.** Forks ratificados pelo dono em 13/12 (todos na recomendação): F-SIM-33 e F-SIM-34.

## TLDR (2 linhas)
A tela troca a página HTML do parecer por uma aba do produto. Tem a ficha da empresa, o bloco "Meses do ano" com os 3
modos ratificados (F-SIM-15) e o resultado por regime. Risco principal: a tela recalcular por conta própria. Ela não
calcula nada: todo número da saída vem da rota, e o FE só deriva totais de exibição.

## 0. Formulário

- **Item:** FE do nó `SIMULACAO-CENARIO` (PRE-ADR §6).
- **Autorização:** a do BRIEF do PR-1 (§0); sem `executa`.
- **Insumos:** `my-app/features/accounting/AccountingView.tsx` (`TABS`); `my-app/CLAUDE.md` (FE canônico, `neutral-*`,
  vitest); a página `pesquisas-legais/parecer-salao-sp-4-pessoas/artefatos/simulador-tributario-salao.html` (bloco "Meses do
  ano", `:412`, `:2532-2558`); `my-app/public/locales/pt/accounting.json`.
- **Nós vizinhos:** consome o PR-0 (tipos), o PR-1b (rota), o PR-5b (padrões do kit) e o PR-6a (importar).

## 1. Fatos medidos

| Fato | Onde |
|---|---|
| A contabilidade é uma página com abas (`TABS`, mais de 20 abas); aba nova segue o padrão "aba própria" ratificado em F-AGING-1 (b) e F-CF7 (a) | `my-app/features/accounting/AccountingView.tsx:60-110` |
| Não há aba nem componente de simulação de regime no FE hoje | `TABS` lido; nenhum arquivo do FE chama `simulacoes/regime` |
| O namespace de i18n da contabilidade é `accounting.json` (pt e en) | `my-app/public/locales/pt/accounting.json` |
| A página mostra o seletor `m_modo` (`IG`/`SZ`/`MM`) e, abaixo da grade, a soma e a média, com a nota de que "a conta não reparte a diferença" | `simulador-tributario-salao.html:412`, `:2545-2546`, `:2556-2558` |

## 2. Checklist binário

F.1 [ ] A aba `simulacao-cenario` (rótulo "Simulação de cenário") entra em `TABS` pelo F-SIM-33, com `labelKey` em pt e en.
F.2 [ ] A ficha tem as seções do contrato do PR-0: empresa (jurisdição, regimes, apuração), abertura, cadastro (equipe,
     serviços e produtos), mês típico, meses do ano e eventos. Todo campo `ValueWithSource` mostra a origem (padrão,
     estimado, real) e, quando houver, a fonte e a faixa.
F.3 [ ] **Meses do ano:** o seletor tem 3 modos.
     - "Iguais" (`EQUAL`) não mostra grade.
     - "Sazonal" (`SEASONAL`) mostra 12 fatores em %. Vazio = 100%, 0 = mês fechado, teto de 500%. Cada fator tem origem, fonte e faixa.
     - "Mês a mês" (`MONTH_BY_MONTH`) mostra 12 linhas de serviço e de revenda em R$. Vazio = típico; revenda vazia acompanha os serviços.
F.4 [ ] Abaixo da grade, a tela mostra o total do ano e a média por mês, vindos da derivação da rota (PR-1), com o texto
     "a soma não é ajustada para fechar com 12 × o típico".
F.5 [ ] **Resultado:** uma coluna por regime com carga do ano, faixa (PR-5), componentes e o regime de menor carga
     marcado. Por mês: receita, tributos com vencimento, folha, resultado e caixa. As premissas (`Assumption`) e os
     avisos ficam em lista própria, sem esconder nada.
F.6 [ ] Erro 400 `CAMPO_SEM_MOTOR` vira mensagem no campo do `path`, com o nome do PR que dará o motor.
     `SERVICO_TIPICO_ZERO` aparece no mês.
F.7 [ ] O botão "Calcular" chama a rota uma vez por clique, sem cálculo automático a cada tecla (F-SIM-34).
F.8 [ ] "Preencher com padrões do kit" (PR-5b) preenche só os campos vazios e marca cada um como `DEFAULT` com a fonte.
F.9 [ ] "Importar" (PR-6a) aplica o patch e destaca os campos que mudaram.
F.10 [ ] Visual: só `neutral-*`, cantos `rounded-2xl`/`3xl`, sem `zinc-*`; textos por i18n (pt e en com as mesmas chaves).

## 3. Contratos e bordas

- **Tipos:** só `my-app/types/contracts/accounting/paises/br/CenarioBrDto.gen.ts`; nenhum tipo do cenário escrito à mão.
- **Estado:** o rascunho do cenário fica no estado da tela e em `localStorage` por unidade (chave
  `cenario:<unitId>:v1`). O servidor não guarda nada (F-SIM-2 a). Ao trocar de versão do contrato, um rascunho com
  `version` diferente é descartado com aviso.
- **Bordas:**
  - Repetição: o clique em "Calcular" fica desabilitado enquanto a chamada está aberta.
  - Uso errado: o Zod do `.gen.ts` valida no cliente antes de enviar, e o erro aparece no campo.
  - Quem pode: a aba aparece para quem tem leitura de contabilidade, o mesmo `assertRead` da rota.
  - Efeito ao lado: nenhum no servidor.

## 4. Forks — RATIFICADOS em 13/12/2026

### F-SIM-33 — Onde fica a tela

| Caminho | O que é |
|---|---|
| **(a) aba própria na contabilidade** | segue F-AGING-1 (b) e F-CF7 (a): relatório com semântica própria ganha aba |
| (b) dentro da aba "Apuração" | mistura apuração real (razão) com hipótese (cenário) |
| (c) página fora da contabilidade (ex.: `/planejamento`) | o cenário não lê o razão; poderia viver fora, mas perde o contexto da unidade e da policy |

**Recomendação: (a).** Grau **verificado** quanto ao padrão (comentários de `TABS` lidos).

**Ratificado (13/12):** (a), na recomendação.

### F-SIM-34 — Quando recalcular

| Caminho | O que é |
|---|---|
| **(a) botão "Calcular"** | uma chamada por intenção; a sensibilidade do PR-5 custa até 2,5 s |
| (b) automático com espera de 800 ms após a última tecla | sente como a página HTML, mas dispara dezenas de chamadas de 2,5 s |

**Recomendação: (a).** Grau **inferido** (o custo vem do NFR do PR-5).

**Ratificado (13/12):** (a), na recomendação.

## 5. Critérios de aceite (DoR)

Camada: vitest (`npx vitest run <caminho>`); a tela está atrás de `withAuth`, então o gate final é o build de produção.

- [ ] **Dado** o modo "Sazonal" com dezembro em 140% e julho em 0%, **quando** o usuário clica "Calcular", **então** o corpo
      enviado tem `revenueProfile = { mode: 'SEASONAL', factors }` com `factors[11].value = 14000`, `factors[6].value = 0`
      e os outros 10 `null`.
- [ ] **Dado** uma resposta 400 `CAMPO_SEM_MOTOR` com `path = events[0]`, **quando** ela chega, **então** a mensagem
      aparece no primeiro evento e cita o PR do campo.
- [ ] **Dado** um fator digitado como 600%, **quando** o usuário sai do campo, **então** a tela mostra o erro de teto (500%)
      e não envia a chamada.
- [ ] A aba aparece em `TABS` e as chaves novas existem em `pt/accounting.json` e `en/accounting.json` (teste de paridade de i18n verde).
- [ ] `cd my-app && npx tsc --noEmit` e o build de produção passam.

**Não funcional:** a primeira renderização da aba com o cenário de exemplo leva menos de 300 ms no vitest (jsdom), e o
bundle da aba fica abaixo de 60 kB gzip (carregamento sob demanda, como as outras abas pesadas). Cada PR fica abaixo de
15 arquivos e 800 linhas.

## Fora de escopo

- Gravar cenário no servidor, compartilhar ou comparar cenários salvos (F-SIM-2 a).
- Gráficos além da tabela por regime e mês (um BRIEF de visual, se o dono pedir).
- Tela de importação de 6b, 6c e 6d.
- Mobile dedicado: a aba segue o layout responsivo das outras.

## 6. Fases, tamanho e dependências

| Parte | Itens | Arquivos | Estimativa |
|---|---|---|---|
| **FE-a** | F.1–F.4, F.7, F.10 | `features/accounting/components/simulacaoCenario/{CenarioTab,FichaCenario,MesesDoAno}.tsx` + 2 testes, `hooks/useCenarioSimulacao.ts`, `AccountingView.tsx`, `locales/{pt,en}/accounting.json` | 10 arquivos, ~760 linhas |
| **FE-b** | F.5, F.6, F.8, F.9 | `simulacaoCenario/{ResultadoCenario,PremissasCenario}.tsx` + 2 testes, `useCenarioSimulacao.ts`, `locales/{pt,en}/accounting.json` | 7 arquivos, ~620 linhas |

- **Dependências de merge:**
  - `BE-INCR-SIMULACAO-CENARIO PR-0` · antes · `CenarioBrDto.gen.ts`.
  - `BE-INCR-SIMULACAO-CENARIO PR-1b` · antes do FE-a · a rota.
  - `PR-5b` e `PR-6a` · antes dos botões do F.8 e do F.9 · até lá, os botões ficam fora da tela, sem botão desabilitado.
- **Write-set:** criar `my-app/features/accounting/components/simulacaoCenario/**` e `my-app/features/accounting/hooks/useCenarioSimulacao.ts`;
  editar `my-app/features/accounting/AccountingView.tsx`, `my-app/public/locales/{pt,en}/accounting.json`.
