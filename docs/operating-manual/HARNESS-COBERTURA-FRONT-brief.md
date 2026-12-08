# BRIEF — Regras próprias de cobertura do front (`my-app`)

**Nó:** `docs/plano/nos/HARNESS-COBERTURA-FRONT.md` · **Branch longa:** `integration/harness` · **Data:** 2026-12-05
**Estado:** 2026-12-05 — forks F-CF-1 a F-CF-3 **RATIFICADOS** pelo dono com a opção (a) e fase CF-1 com "executa"
(§0 e §6; cédula `docs/plano/decisoes/D-2026-12-05-COBERTURA-FRONT-EXECUTA-CF1-E-FORKS.md`). A CF-1 começa depois que o
#1523 entrar na `integration/harness`. A fase CF-2 segue bloqueada e sem autorização.

## 0. Contexto fixo

- **Item a planejar:** as regras de cobertura do `my-app`, que substituem a frase do item 7 da fase E-2 do programa
  (`HARNESS-LINHA-DETERMINISTICA-brief.md`, linhas 314–315: "60% no `my-app` fora de componente só visual. Esse 'só
  visual' é definido por glob e declarado no PR").
- **Autorização (planejar, só documentos):**
  - dono, 04/12/2026 ~20:15, sobre a lacuna `L-20261204-214358-4cf7`: "Devemos criar regras próprias para o front";
  - dono, 05/12/2026 00:40, em `<git-common-dir>/turno/dono-2026-12-04.md` (linha 179): "a maestro despacha o planejador
    no próximo turno; sai um nó em docs/plano com as regras próprias de cobertura do front. A E-2 segue com o aviso
    PENDENTE; `@vitest/coverage-v8` continua não aprovado."
  - A autorização cobre o nó e este BRIEF. Não cobre código, dependência nem ratificação de fork.
- **Autorização (construir a fase CF-1) e ratificação dos forks:**
  - dono, 05/12/2026 11:40, chat do Configurador T3, em `<git-common-dir>/turno/dono-2026-12-05.md` (seção
    "respondido 2026-12-05 11:40"), sobre as quatro perguntas da Maestro harness das 09:00 (executa da CF-1 e forks
    F-CF-1, F-CF-2 e F-CF-3): "Aprovar as 4 (Recomendado)". Cédula:
    `docs/plano/decisoes/D-2026-12-05-COBERTURA-FRONT-EXECUTA-CF1-E-FORKS.md`.
  - Cobre construir a CF-1 (itens CF-1.1 a CF-1.7) depois que o #1523 entrar na `integration/harness`, sem
    dependência nova.
  - Não cobre merge de PR (inclusive #1525 e #1523), instalação nem a CF-2 antes de o F-CF-1 se cumprir.
    `@vitest/coverage-v8` segue não aprovada.
- **Insumos lidos** (base `origin/integration/harness` em `7ea05b076`; E-2 em `origin/t3/harness-fase-e2` `cdf317887`,
  PR #1523):
  - `harness/gates/diff-coverage.mjs` da E-2 (181 linhas): `PISOS`, `SO_VISUAL`, `FRONT`, `medir`, `julgar` e a linha
    `PENDENTE` (135);
  - `harness/gates/ratchet.mjs`, `regras.mjs` e `propriedade.mjs` da E-2: ratchet por regra, com regras próprias do
    harness (`PROPRIAS`) que cruzam arquivos por análise de import;
  - `.github/workflows/ci.yml` da E-2: jobs `frontend`, `harness-ratchet` e `harness-diff-coverage`;
  - `my-app/vitest.config.ts`, `my-app/package.json`, `package-lock.json`, `my-app/CLAUDE.md`.
- **Nós vizinhos:** `HARNESS` (fase E-2, dona dos arquivos que este BRIEF emenda); a lacuna `L-20261204-214952-2c3d`
  (property-based no `my-app`), já respondida pelo dono ("Estender", com a `fast-check` travada no lockfile, depois da
  E-2). Ela é trabalho separado e não é replanejada aqui; só aparece nas dependências de merge (§9).

## 1. O que foi medido

Tudo abaixo foi medido em 05/12/2026 sobre `7ea05b076`, por script de sondagem com expressão regular (mesmo método do
`propriedade.mjs` da E-2). Grau: **verificado** para as contagens de arquivo; os números de alcance dependem da regex e
de 14 imports internos que a sondagem não resolveu. O número que o implementador medir prevalece; diferença acima de 5
arquivos por papel é explicada no PR.

### 1.1 Tamanho

| O que | Quantos |
|---|---|
| Arquivos de código versionados em `my-app/` | 1003 |
| Fonte (fora de teste) | 696 (336 `.tsx`, 352 `.ts`, 8 de configuração) |
| Testes vitest (`*.test.*`) | 303 (196 `.tsx`, 107 `.ts`); 186 renderizam, 34 usam `renderHook`, 136 disparam evento, 0 usam `fast-check` |
| Onde estão os testes | `features` 213, `lib` 51, `components` 20, `__tests__` da raiz 19 |
| Escopo deste BRIEF: `my-app/{pages,features,components,lib,types}/**/*.{ts,tsx}` fora de teste | 684 |

### 1.2 Por papel, com o que os testes alcançam hoje

"Teste direto": algum teste importa o arquivo como valor e não o substitui por `vi.mock`. "Alcance": algum teste chega
ao arquivo seguindo imports de valor, sem atravessar módulo que aquele teste substitui.

| Papel | Arquivos | Linhas | Com teste direto | Com alcance |
|---|---|---|---|---|
| lógica (`.ts` que não é hook) | 123 | 13 269 | 73 | 108 |
| hook (`hooks/` ou `use*.ts(x)`) | 71 | 8 301 | 26 | 64 |
| componente (`.tsx` fora de `pages/`) | 301 | 61 142 | 149 | 280 |
| página (`pages/**`) | 26 | 4 647 | 11 | 11 |
| **Medidos** | **521** | | | |
| fora: gerado (`types/**/*.gen.ts`) | 123 | 9 065 | | |
| fora: barril (`index.ts` só com reexport) | 28 | 314 | | |
| fora: só tipos (sem instrução executável) | 12 | 779 | | |

Três arquivos de `types/` têm valor de runtime e entram como lógica: `Role.ts`, `Task.types.ts`, `UserContext.ts`. O
recorte `FRONT` da E-2 deixa `types/` inteiro de fora.

Dezoito hooks, dezesseis arquivos de lógica e 25 componentes só aparecem em teste como alvo de `vi.mock`: a contagem
ingênua de imports os daria como testados. Numa medição anterior, com um recorte de 557 arquivos, contar `vi.mock` e
`import type` como teste dava 328 arquivos com teste direto; sem eles, 260.

**Críticos no front.** O `harness/criticos.json` da E-2 tem 17 globs do `my-app` (`features/accounting/**`,
`pages/accounting/**`, serviços fiscais, autenticação e dois arquivos de financeiro). Eles casam **134** dos 521
arquivos medidos: 99 componentes, 27 de lógica, 7 hooks e 1 página. Desses, 8 (7 de lógica e 1 hook) não têm teste
direto; nenhum componente ou página crítico está sem alcance. No `classificar` da E-2, arquivo do front que casa glob
crítico cai na faixa `critico` (90%), somado às linhas do server.

### 1.3 O "só visual" da E-2 não se sustenta

- Três dos cinco globs de `SO_VISUAL` casam **0** arquivos (`**/icons/**`, `**/*Icon.tsx`, `**/*Skeleton.tsx`).
- `my-app/components/ui/**` tem 15 arquivos; 6 usam hook do React e vários decidem: `Modal.tsx` (15 ramos),
  `feedback/ConfirmModal.tsx` (15), `feedback/Toast.tsx` (13), `wizard/WizardModal.tsx` (12),
  `useDialogFocus.ts` (23). Pasta não prova que o arquivo só desenha.
- Um predicado conservador (sem hook, sem `if`, ternário, `&&`, `||`, `??`, `switch`, laço, `.map` nem função com
  corpo) acha 12 candidatos no front inteiro, entre eles `components/ui/Button.tsx`, `GalaxyBackground.tsx` e
  `GalaxyCard.tsx`.

### 1.4 Ferramenta de medição por linha

- `@vitest/coverage-v8` está ausente do `my-app/package.json` e do lockfile (vitest `5.1.1`). Na versão `5.1.1` ele
  depende de 8 pacotes; 5 não estão no lockfile (`magicast`, `tinyrainbow`, `ast-v8-to-istanbul`,
  `@vitest/istanbul-lib-report`, `@vitest/istanbul-lib-coverage`) e 1 entraria em segunda versão (`@bcoe/v8-coverage`
  `^1.0.2`; o lockfile tem `0.2.3`). Fonte: `npm view @vitest/coverage-v8@5.1.1` em 05/12. Grau: verificado.
- Caminho sem dependência, sondado com `NODE_V8_COVERAGE` num teste (`lib/__tests__/cnpj.test.ts`):
  - pool padrão (`forks`): o relatório bruto não traz **nenhum** arquivo do `my-app`;
  - pool `threads` ou `vmThreads`: traz `lib/cnpj.ts`, mas com posições do código já transformado pelo vite e sem mapa
    de fonte (`source-map-cache` vazio). Converter isso em linha de fonte pede o mapa do transform e um conversor
    (`v8-to-istanbul`, hoje só transitivo do jest do server, não declarado no `my-app`).
  - Conclusão: medição por linha sem dependência declarada **não existe por este caminho**. Grau: verificado na sonda;
    não foi tentado escrever um provedor próprio.
- **Insumo ausente:** a cobertura de linha real do front nunca foi medida. Nenhum piso em porcentagem deste BRIEF vem de
  medição.

## 2. As regras

A fase CF-1 não usa dependência nova. A fase CF-2 (porcentagem nas linhas alteradas) espera o F-CF-1 se cumprir: o
`dependency-auditor` da fase F existir e a ferramenta ser proposta por ele (F-CF-1 ratificado com (a), §6).

### 2.1 O que fica de fora, o motivo e a prova

A lista é dado em `harness/gates/front-cobertura.json`. Cada exclusão tem um predicado que o gate calcula sobre o texto
do arquivo; glob sozinho não exclui nada. O predicado só nega: na dúvida, o arquivo é medido.

| Fora | Motivo | Prova |
|---|---|---|
| Teste e apoio de teste (`__tests__/`, `__mocks__/`, `*.test.*`, `*.spec.*`) | Não é produto | Nome do arquivo (o mesmo `FORA` da E-2) |
| Gerado (`my-app/types/**/*.gen.ts`) | Sai do DTO do server e nunca é editado à mão (`my-app/CLAUDE.md` item 8) | Sufixo `.gen.ts` **e** o snapshot `dtoShapeSnapshot`, que já reprova arquivo fora de sincronia |
| Só tipos | Não tem instrução que um teste possa executar | Predicado `soTipos`: sem `const`, `let`, `function`, `class`, `enum` nem import de valor. Arquivo de `types/` com valor entra como lógica |
| Barril | Só reexporta | Predicado `barril`: `index.ts(x)` cujo conteúdo são só `export … from` |
| Só visual | Desenha e não decide | Arquivo listado em `soVisual` **e** predicado `soVisual` verdadeiro. Arquivo listado que passa a decidir reprova o gate. A lista inicial vai declarada no corpo do PR |

`pages/_document.tsx` e `pages/_app.tsx` não ganham exceção por nome: entram como página.

### 2.2 Os papéis e a regra de cada um (fase CF-1)

O primeiro papel que casa vale.

| Papel | Como se reconhece | Regra | Por quê |
|---|---|---|---|
| hook | `**/hooks/**` ou `use[A-Z]*.ts(x)` | teste direto | Hook guarda estado e efeito; teste que o substitui por `vi.mock` não o exercita |
| lógica | qualquer outro `.ts` | teste direto | Função, serviço e conversor testam sem renderizar |
| página | `my-app/pages/**/*.tsx` | alcance | Página monta componentes; a tela com `withAuth` já é provada pelo build de produção |
| componente | qualquer outro `.tsx` | alcance | Componente pequeno é exercitado pelo teste do pai |

- **Teste direto:** existe teste que importa o arquivo como valor, por caminho relativo ou `@/`, sem passar por barril,
  e que não chama `vi.mock` nem `vi.doMock` sobre ele.
- **Alcance:** existe teste que chega ao arquivo seguindo imports de valor (barril conta como passagem), sem atravessar
  módulo que aquele mesmo teste substitui.

### 2.3 Como o gate reprova e avisa

As duas regras entram no ratchet da E-2 como regras próprias do harness, cada uma com baseline que só encolhe:

| Regra | Baseline inicial esperado | Bloqueia |
|---|---|---|
| `my-app:harness/sem-teste-direto` | 95 arquivos (45 hooks, 50 de lógica) | Arquivo novo de hook ou lógica sem teste direto; arquivo que perde o teste direto; baseline maior que o da base |
| `my-app:harness/sem-alcance-de-teste` | 36 arquivos (21 componentes, 15 páginas) | Arquivo novo de componente ou página sem alcance; arquivo que perde o alcance; baseline maior que o da base |

| Situação | Resultado |
|---|---|
| Arquivo no baseline, não tocado | passa |
| Arquivo no baseline, tocado no PR | hook e lógica: linha executável alterada reprova, até o arquivo sair do baseline no mesmo PR; componente e página: passa (F-CF-2 ratificado com (a), item CF-1.6) |
| Teste apagado ou trocado por `vi.mock`, deixando o arquivo sem teste | reprova (entrada nova fora do baseline) |
| Arquivo renomeado | leva a própria dívida (`renomes` do `comparar`) |
| Import interno que o gate não resolve | não conta como alcance; a saída lista o total (aviso) |
| Arquivo listado em `soVisual` com predicado falso | reprova |
| Erro de uso ou de ambiente | sai 2 |

Limites que o gate declara na própria saída: ele prova que existe teste ligado ao arquivo, não que o teste executa a
linha alterada nem que assere o comportamento. A primeira parte é a fase CF-2; a segunda é da revisão.

### 2.4 Linhas alteradas, em porcentagem (fase CF-2, depende do F-CF-1)

- O job `frontend` do CI roda o vitest com cobertura e publica um `coverage-final.json`; o `harness-diff-coverage`
  baixa o artefato e passa `--my-app`, caminho que o script da E-2 já lê.
- A conta é por faixa (soma dos arquivos do diff), como no server.
- Faixas e pisos (F-CF-3 ratificado com (a)): o front tem duas faixas próprias, `my-app-critico` (os 134 arquivos que
  casam glob crítico), a 90%, e `my-app` (o resto), a 60%; as linhas do front deixam de somar na faixa `critico` do
  server. As duas ficam em aviso até o dono ver a primeira tabela medida.
- Arquivo medido do front, alterado e ausente do relatório, reprova, como no server (`semDado`). Para isso o vitest
  lista todo arquivo do escopo, mesmo o que nenhum teste carrega (`coverage.include`).
- A cobertura só liga com `--coverage`, no CI. O `vitest run` local não muda.

## 3. Checklist numerado

Cada item é um commit, com o id no título.

### Fase CF-1 — regras por papel, sem dependência nova

1. **CF-1.1 — `harness/gates/front-cobertura.json` e o seu schema.** Guarda o escopo, as exclusões (com motivo e
   predicado), os papéis e a lista `soVisual`. O schema é `harness/schemas/front-cobertura.ts`, ao lado dos da fase C, e entra no `schemas:check`.
   - Prova: `npm run -w harness schemas:check` sai 0; teste que valida o JSON contra o schema e falha com chave
     desconhecida.
2. **CF-1.2 — `harness/gates/front-papeis.mjs`.** Exporta `classificarFront(caminho, texto)` e os predicados
   `soTipos`, `barril` e `soVisual`.
   - Prova: teste com arquivos em memória. Casos obrigatórios: `types/Role.ts` (tem `const`) é lógica; `index.ts` com
     uma função não é barril; componente com ternário listado em `soVisual` é recusado; `.gen.ts` fica fora.
3. **CF-1.3 — `harness/gates/alcance-front.mjs`.** Monta o grafo de imports de valor e a lista de módulos que cada
   teste substitui; exporta `entradasSemTesteDireto` e `entradasSemAlcance`; tem `--listar` para uso local, só com
   `git` e `node`.
   - Prova: teste com arquivos em memória. Casos obrigatórios:
     - arquivo que só aparece em `vi.mock` não tem teste direto;
     - `import type` não conta;
     - import por barril não vale como teste direto, e vale como passagem no alcance;
     - teste que substitui A não alcança B quando B só é importado por A;
     - `import()` dinâmico conta como import de valor;
     - `vi.mock` com `importActual` conta como substituído (escolha conservadora, §7).
4. **CF-1.4 — As duas regras no ratchet.** Entram em `REGISTRO` (`regras.mjs`) e em `PROPRIAS` (`ratchet.mjs`), com os
   baselines `harness/gates/baselines/my-app.sem-teste-direto.json` e `my-app.sem-alcance-de-teste.json` medidos no
   mesmo PR.
   - Cada função de `PROPRIAS` tem a assinatura que o `ratchet.mjs` já chama: `(nome, raiz) => Entrada[]`.
   - Prova: `node harness/gates/ratchet.mjs --lado my-app` sai 0 na branch; com um hook novo sem teste, sai 1 e nomeia
     o arquivo; apagando um teste que é o único direto de um arquivo, sai 1. Esse comando também roda o ESLint do
     `my-app` (as regras de lint do mesmo lado), então pede as dependências instaladas
     (`node scripts/worktree-deps.mjs`). Sem instalar: `node harness/gates/alcance-front.mjs --listar`.
5. **CF-1.5 — `diff-coverage.mjs` usa a mesma classificação.** Saem `SO_VISUAL` e `FRONT`; a função `classificar` chama
   `classificarFront`. A linha `PENDENTE` passa a dizer que a presença de teste é cobrada pelo ratchet e que a
   porcentagem espera a fase CF-2 (F-CF-1). O código de saída não muda.
   - `classificar` hoje recebe só o caminho, e os predicados precisam do texto. O `main` lê do checkout o texto de cada
     arquivo do front que aparece no diff e o entrega ao `medir` num `Map` (caminho → texto); arquivo apagado não
     aparece no lado novo do diff. Nos testes, o `Map` vem em memória.
   - Prova: `cd harness && node --import tsx --test gates/diff-coverage.test.mjs` (o comando do job `harness` do CI), com
     caso novo: `components/ui/Modal.tsx` alterado
     aparece como medido; `types/x.gen.ts` não aparece.
6. **CF-1.6 — Arquivo antigo tocado (F-CF-2 ratificado com (a)).** `alcance-front.mjs --base <ref>` cruza o diff com
   o baseline `my-app.sem-teste-direto.json` e reprova hook ou arquivo de lógica do baseline que teve linha executável
   alterada e continua no baseline. Componente e página do baseline `my-app.sem-alcance-de-teste.json` não são
   cobrados ao serem tocados: neles, só arquivo novo.
   - "Linha executável", sem mapa de cobertura, é definida pelo texto: linha do lado novo do diff que, tirados os
     comentários, não fica vazia. Linha só de tipo conta (a regra erra para o lado de cobrar).
   - Prova: teste com diff em memória: linha de comentário alterada não cobra; linha de código alterada em hook ou
     lógica cobra; arquivo que saiu do baseline no mesmo PR passa; componente e página do baseline com linha de código
     alterada passam.
7. **CF-1.7 — Handoff.** PR na `integration/harness` com a tabela de cada regra (bloqueia ou avisa, baseline inicial,
   comando que prova), a lista `soVisual` declarada e a diferença entre os baselines medidos e os da §2.3.

### Fase CF-2 — porcentagem nas linhas alteradas (bloqueada: espera o F-CF-1 se cumprir)

Sem "executa". A resposta do dono de 05/12 não autoriza a CF-2 antes de o F-CF-1 se cumprir, nem instalação. Os itens
abaixo já estão escritos com as opções ratificadas (F-CF-1 (a) e F-CF-3 (a)).

8. **CF-2.1 — Ferramenta.** `@vitest/coverage-v8` é proposta pelo `dependency-auditor` da fase F (F-CF-1 ratificado
   com (a)); até lá segue não aprovada. Se entrar: `devDependency` do `my-app` na versão exata do vitest (`5.1.1`), com
   o lockfile.
   - Prova: `npm ls @vitest/coverage-v8` mostra uma versão só, igual à do vitest.
9. **CF-2.2 — Configuração de cobertura no `my-app/vitest.config.ts`.** Provedor, relatório `json`, `include` igual ao
   escopo do `front-cobertura.json`, desligada por padrão.
   - Prova: `npx vitest run lib/__tests__/cnpj.test.ts --coverage` gera `coverage-final.json` com `lib/cnpj.ts`; sem a
     flag, não gera nada.
10. **CF-2.3 — CI.** O job `frontend` roda com `--coverage` e publica o artefato `coverage-my-app`; o
    `harness-diff-coverage` passa a depender dele e chama o script com `--my-app`.
    - Prova: a execução do PR mostra a linha da faixa `my-app` com numerador e denominador.
11. **CF-2.4 — Faixas, pisos e ausência de dado (F-CF-3 ratificado com (a)).** `PISOS` ganha `my-app-critico` (90%)
    e mantém `my-app` (60%); arquivo do front que casa glob crítico vai para `my-app-critico`, e não mais para
    `critico`. Arquivo medido do front ausente do relatório reprova. Uma constante `FRONT_BLOQUEIA` decide se as duas
    faixas do front reprovam ou só avisam; nasce falsa (aviso) e só muda por PR vermelho, depois de o dono ver a
    primeira tabela medida.
    - Prova: `diff-coverage.test.mjs` com quatro casos: faixa do front abaixo do piso com `FRONT_BLOQUEIA` falso sai 0
      e imprime `AVISO`; com verdadeiro sai 1; arquivo ausente do relatório sai 1; linha descoberta em
      `my-app/features/accounting/**` não altera o numerador nem o denominador da faixa `critico`.
12. **CF-2.5 — Fim do PENDENTE.** A linha some do `julgar` quando `--my-app` é obrigatório no CI.
    - Prova: `rg PENDENTE harness/gates/diff-coverage.mjs` não acha nada.
13. **CF-2.6 — Handoff.** PR na `integration/harness` com a primeira medição de cobertura de linha do front.

## 4. Contratos e bordas

### 4.1 `harness/gates/front-cobertura.json`

```ts
{
  versao: 1,
  escopo: string[],                 // globs; hoje: my-app/{pages,features,components,lib,types}/**/*.{ts,tsx}
  fora: Array<{
    nome: 'teste' | 'gerado' | 'so-tipos' | 'barril' | 'so-visual',
    motivo: string,
    globs?: string[],               // obrigatório em 'gerado'
    predicado?: 'soTipos' | 'barril' | 'soVisual',
  }>,
  soVisual: string[],               // caminhos ou globs; cada arquivo casado precisa passar no predicado
  papeis: Array<{
    papel: 'hook' | 'logica' | 'pagina' | 'componente',
    globs: string[],
    regra: 'teste-direto' | 'alcance',
  }>,
}
```

### 4.2 Funções

```ts
classificarFront(caminho: string, texto: string):
  | { medido: true, papel: 'hook' | 'logica' | 'pagina' | 'componente', regra: 'teste-direto' | 'alcance' }
  | { medido: false, fora: string, motivo: string }
  | null                                             // fora do escopo

// puras, para o teste: arquivos = Map(caminho → texto)
semTesteDireto(arquivos: Map<string, string>): string[]
semAlcance(arquivos: Map<string, string>): string[]

// as que o ratchet chama (PROPRIAS): leem a árvore de `raiz` e devolvem no formato do ratchet
entradasSemTesteDireto(nome: string, raiz: string): Entrada[]
entradasSemAlcance(nome: string, raiz: string): Entrada[]
// Entrada = { rule: { name: nome }, from: string, to: '#1', linha: 1, mensagem: string }
```

Baseline no formato da E-2, uma entrada por arquivo:
`{"rule":{"name":"my-app:harness/sem-teste-direto"},"from":"my-app/lib/x.ts","to":"#1"}`.

### 4.3 Bordas

| Borda | Resposta |
|---|---|
| Dado antigo | Na base, a regra não existe em `REGISTRO`; o `decidir` do `baseline-so-encolhe.mjs` dispensa a comparação no PR que cria a regra. Baseline ausente com regra registrada: "baseline ilegível", sai 1. Baseline com entradas e zero achado: reprova (canário do ratchet), e pede regravar |
| Repetição | O gate só lê. `--atualizar` duas vezes grava o mesmo arquivo (entradas ordenadas por `from`) |
| Concorrência | Dois PRs que tiram entradas do mesmo baseline conflitam no JSON; pagar dívida não obriga a regravar (folga do ratchet), então o conflito só aparece em quem regrava. Resolve-se regravando sobre a base nova |
| Uso errado | `alcance-front.mjs`: flag desconhecida, `--base` sem ref ou `front-cobertura.json` inválido saem 2 com a linha de uso. `ratchet.mjs` fica como está na E-2: `--base` sem valor ou `--lado` inválido saem 2; ref inexistente lança |
| Quem pode | Qualquer sessão roda o gate. Baseline maior que o da base só entra por PR vermelho (regra E2 do programa) |
| Contagem | Uma entrada por arquivo. Arquivo que não está mais no escopo sai do baseline na próxima regravação |
| Recusa × só imprime | Recusa: as linhas "Bloqueia" da §2.3. Só imprime: imports não resolvidos, folga do baseline e, na CF-2, as faixas do front enquanto `FRONT_BLOQUEIA` for falso (F-CF-3, opção (a)) |
| Efeito ao lado | Só `ratchet.mjs --atualizar` escreve baseline; a sessão comita. Na CF-2, o job `frontend` escreve o artefato `coverage-my-app` |
| Formato gravado | Baselines como em §4.2; artefato `coverage-my-app/coverage-final.json` no formato istanbul que o `linhasCobertas` da E-2 já lê |
| PR aberto quando o gate liga | Recebe o check ao sincronizar com a base. Arquivo novo dele sem teste reprova, e a sessão dona do PR corrige |
| Diff pequeno (CF-2) | Sem mínimo de linhas, como no server: a conta é por faixa. O período em aviso mostra se isso incomoda |
| `vi.mock` com `importActual` | Conta como substituído. O arquivo fica sem teste direto até um teste importá-lo sem mock |

## 5. Fases

| Fase | Itens | PR | O que a revisão prova | Comando | Invariantes |
|---|---|---|---|---|---|
| CF-1 | CF-1.1 a CF-1.7 | 1 PR na `integration/harness`, depois do #1523 | As exclusões têm predicado; as duas regras reprovam arquivo novo sem teste e teste apagado; hook ou lógica do baseline com linha executável tocada reprova, e componente ou página do baseline tocados passam; `Modal.tsx` deixou de ser "só visual" | `cd harness && node --import tsx --test gates/front-papeis.test.mjs gates/alcance-front.test.mjs gates/diff-coverage.test.mjs` e `node harness/gates/ratchet.mjs --lado my-app` | Nenhum arquivo de `harness/` importa `my-app/`; os baselines das outras regras da E-2 não mudam; o código de saída do `diff-coverage` no server não muda |
| CF-2 | CF-2.1 a CF-2.6 | 1 PR na `integration/harness`, depois da CF-1 e de o F-CF-1 se cumprir; ainda sem "executa" | O relatório do front existe no CI; a faixa `my-app` aparece com numerador e denominador; arquivo ausente reprova | `cd harness && node --import tsx --test gates/diff-coverage.test.mjs` e a execução do CI do próprio PR | O `vitest run` local não liga cobertura; a faixa do server não muda de resultado |

- O gate inteiro roda no CI. A suíte completa do vitest é bloqueada localmente (`FULL_SUITE`), por isso todo comando de
  prova acima é de escopo: teste de unidade do harness ou um arquivo de teste do `my-app`.
- Cada fase fecha com handoff no item de handoff (CF-1.7 e CF-2.6): PR aberto, tabela no corpo e próximo passo com
  responsável.
- A CF-1 tem "executa" do dono (05/12 11:40) e não começa antes de o #1523 entrar na `integration/harness`.
- A CF-2 não tem "executa": não começa antes de o F-CF-1 se cumprir.

## 6. Forks — RATIFICADOS em 05/12/2026

Dono, 05/12/2026 11:40, chat do Configurador T3: "Aprovar as 4 (Recomendado)" (o executa da CF-1 e os três forks
abaixo). Cédula: `docs/plano/decisoes/D-2026-12-05-COBERTURA-FRONT-EXECUTA-CF1-E-FORKS.md`. As opções ficam escritas
como foram propostas.

### F-CF-1 — Ferramenta para medir linha alterada no front

- **Evidência:** §1.4. O dono manteve `@vitest/coverage-v8` não aprovado em 05/12 e não escolheu nenhuma das três
  opções da cédula de 04/12 (aprovar, esperar o `dependency-auditor`, front sem piso).
- **Opções:**
  - **(a) Recomendada — esperar o `dependency-auditor` da fase F e então propor `@vitest/coverage-v8@5.1.1` por ele.**
    A CF-1 entra já e o front deixa de estar sem regra enquanto isso. Custo: a porcentagem por linha só chega depois da
    fase F. Diferença para a opção B antiga: lá o front ficava sem piso nenhum até a fase F.
  - (b) Aprovar agora `@vitest/coverage-v8@5.1.1` como `devDependency` do `my-app`. Custo: ao menos 7 entradas novas no
    lockfile sem auditor (o pacote, 5 dependências diretas ausentes e uma segunda versão de `@bcoe/v8-coverage`; as
    dependências delas não foram conferidas); a leitura de
    changelog e advisory é manual. O peer `@vitest/browser` é opcional e não entra.
  - (c) O front não mede porcentagem por linha: a CF-1 é o regime definitivo e a CF-2 é cancelada. Custo: o gate nunca
    prova que a linha alterada foi executada; a linha 315 do BRIEF do programa é emendada para tirar os 60%.
  - (d) Provedor próprio sobre a cobertura bruta do V8. Custo: a sonda da §1.4 mostra que exige trocar o pool do
    vitest, obter o mapa de fonte do transform e declarar `v8-to-istanbul`; continua sendo dependência e ainda soma
    código próprio de conversão.
- **Efeito:** (a) e (b) destravam a CF-2, em momentos diferentes; (c) e (d) mudam o checklist.

**RATIFICADO: (a)** — dono: "Aprovar as 4 (Recomendado)". Registro no turno: "esperar o dependency-auditor da fase F e
então propor @vitest/coverage-v8 por ele. A dependência segue não aprovada."

### F-CF-2 — Arquivo antigo sem teste, quando o PR mexe nele

- **Evidência:** §2.3: o baseline nasce com 95 arquivos sem teste direto e 36 sem alcance. O ratchet da E-2 só cobra
  arquivo novo; arquivo do baseline pode ser alterado para sempre sem ganhar teste. Oito dos 95 são críticos (§1.2).
- **Opções:**
  - **(a) Recomendada — hook e lógica: tocou linha executável, sai do baseline no mesmo PR; componente e página: só
    arquivo novo é cobrado.** Custo: correção pequena num dos 95 arquivos passa a exigir o primeiro teste dele.
  - (b) Todos os papéis: tocou, sai. Custo: soma os 36 de componente e página, entre eles 10 páginas do CRM, cujo teste
    pede montar a tela.
  - (c) Só arquivo novo é cobrado, em todos os papéis. Custo: os 131 arquivos do baseline só ganham teste por
    iniciativa de alguém.
- **Efeito:** (a) e (b) ligam o item CF-1.6; (c) o retira.

**RATIFICADO: (a)** — dono: "Aprovar as 4 (Recomendado)". Registro no turno: "hook e lógica: tocou linha executável,
sai do baseline no mesmo PR; componente e página: só arquivo novo."

### F-CF-3 — Pisos da porcentagem (só vale se a CF-2 existir)

- **Evidência:**
  - o BRIEF do programa fixa 90% nos críticos e 60% no front (linhas 314–315), ratificados pelo "executa" de 03/12;
  - 134 dos 521 arquivos medidos do front são críticos (§1.2). No código da E-2, ao ligar o relatório do front, eles
    entram na faixa `critico`, julgados a 90% na mesma soma do server e bloqueando;
  - não há medição de linha do front (§1.4), e o mesmo BRIEF manda medir limite em vez de estimar (fase E-2, item 3).
- **Opções:**
  - **(a) Recomendada — os números já ratificados, em duas faixas próprias do front: 90% em `my-app-critico` e 60% em
    `my-app`, as duas em aviso até o dono ver a primeira tabela medida; depois bloqueiam.** A troca de aviso para
    bloqueio é um PR vermelho que muda `FRONT_BLOQUEIA`. Pisos por papel só depois dessa medição.
  - (b) Pisos por papel desde o início: 80% em hook e lógica, 60% em componente e página, e 90% na faixa
    `my-app-critico`, separada do server como na (a). Custo: números por papel sem medição.
  - (c) Como o código da E-2 faria sozinho: crítico do front somado à faixa `critico` do server a 90% e o resto a 60%,
    bloqueando desde o primeiro dia. Custo: o primeiro PR que tocar tela contábil mal coberta reprova sem ninguém ter
    visto a medição, e a faixa do server passa a depender de linhas do front.
- **Efeito:** (a) e (b) criam a faixa `my-app-critico` e a constante `FRONT_BLOQUEIA` no item CF-2.4; a (b) soma pisos
  por papel; a (c) deixa `PISOS` e `classificar` como na E-2. (a) e (b) mudam como o "90% nos críticos" já ratificado é
  somado, e por isso pedem a emenda da §8.

**RATIFICADO: (a)** — dono: "Aprovar as 4 (Recomendado)". Registro no turno: "90% my-app-critico e 60% my-app, em
faixas próprias do front, em aviso até o dono ver a primeira tabela medida." A frase "depois bloqueiam" da opção não
é automática: a troca é o PR vermelho que muda `FRONT_BLOQUEIA`, e a resposta do dono não a aprova.

## 7. Escolhas tomadas (rotina, declaradas)

- As duas regras entram no ratchet da E-2 e bloqueiam desde o primeiro dia, como as outras regras do ratchet: o legado
  fica no baseline.
- Análise de import por expressão regular dentro do harness, como o `propriedade.mjs` da E-2, em vez do
  `dependency-cruiser`: o cálculo das duas regras roda só com `git` e `node`. O `ratchet.mjs --lado my-app`, que as
  julga junto das regras de lint do mesmo lado, continua pedindo a instalação do `my-app`, como na E-2.
- `vi.mock` com `importActual` conta como substituído (o predicado só nega).
- O "só visual" é lista explícita mais predicado, e não pasta.

## 8. Pendências

- **Emenda ao BRIEF do programa** (`HARNESS-LINHA-DETERMINISTICA-brief.md`), a fazer por quem for dono dele depois do
  #1523 (na caixa: `L-20261205-121518-4219`):
  - linhas 314–315: trocar "60% no `my-app` fora de componente só visual. Esse 'só visual' é definido por glob e
    declarado no PR" por uma remissão a este BRIEF;
  - linha 314 (F-CF-3 ratificado com (a)): dizer que o "90% nos críticos" do front é somado numa faixa própria, e não
    junto do server;
  - tabela de write-set por fase (linha 792): a linha da E-2 não cobre `harness/gates/front-*` nem
    `my-app/vitest.config.ts`.
- **`docs/plano/nos/HARNESS.md`:** falta o link para o nó irmão `HARNESS-COBERTURA-FRONT`. Não foi editado aqui porque
  o #1523 mexe no arquivo.
- **Pendente de validação externa:** nada. Não há regra contábil, fiscal ou legal neste item.
- **Insumos ausentes:**
  - cobertura de linha real do front (§1.4);
  - nenhum outro. A classe de risco dos PRs foi conferida com `node scripts/classe-risco.mjs arquivos` sobre os
    caminhos de `harness/gates/**` do write-set: `vermelho · revisor: obrigatório · lote: não`. Grau: verificado.

## 9. Dependências de merge

- PR #1523 (fase E-2) · antes · a CF-1 edita `diff-coverage.mjs`, `ratchet.mjs` e `regras.mjs`, que nascem nele.
- `harness/gates/regras.mjs` e `ratchet.mjs` · junto de qualquer outra regra nova do ratchet · duas sessões somando
  entrada em `REGISTRO` conflitam na mesma lista.
- Trabalho da lacuna `L-20261204-214952-2c3d` (`fast-check` no `my-app`) · antes da CF-2 ou depois dela, nunca em
  paralelo · os dois editam `my-app/package.json` e o `package-lock.json`.
- `.github/workflows/ci.yml` · registro (PAR-001) · a CF-2 edita os jobs `frontend` e `harness-diff-coverage`.
- CF-1 · antes da CF-2 · a CF-2 usa a classificação da CF-1 para decidir o que entra na conta.

## 10. Write-set

| Fase | Arquivos | Registros |
|---|---|---|
| CF-1 | `harness/gates/front-cobertura.json`, `harness/gates/front-papeis.mjs`, `harness/gates/front-papeis.test.mjs`, `harness/gates/alcance-front.mjs`, `harness/gates/alcance-front.test.mjs`, `harness/gates/baselines/my-app.sem-teste-direto.json`, `harness/gates/baselines/my-app.sem-alcance-de-teste.json`, `harness/gates/diff-coverage.mjs`, `harness/gates/diff-coverage.test.mjs`, `harness/gates/ratchet.mjs`, `harness/gates/regras.mjs`, `harness/schemas/**` | — |
| CF-2 | `my-app/vitest.config.ts`, `harness/gates/diff-coverage.mjs`, `harness/gates/diff-coverage.test.mjs` | `my-app/package.json`, `package-lock.json`, `.github/workflows/ci.yml` |

## 11. Achados fora de escopo

- `L-20261205-121518-4219` (spec, engenharia, G4): a emenda ao BRIEF do programa e o link em `HARNESS.md`, descritos na
  §8. Filha da `L-20261204-214358-4cf7`; caiu na caixa de expansão.

## Critérios de aceite (DoR)

Valem para a fase CF-1.

1. **Dado** um hook ou arquivo de lógica novo sem teste direto, ou um componente ou página novo sem alcance, **quando**
   roda `node harness/gates/ratchet.mjs --lado my-app`, **então** sai 1 e nomeia o arquivo; na branch com os baselines
   medidos, sai 0 (§2.3; CF-1.4) — *Verificação:* `node --test`
2. **Dado** um arquivo cujo único teste direto é apagado ou trocado por `vi.mock`, **quando** o ratchet roda, **então**
   reprova com entrada fora do baseline (§2.3; CF-1.4) — *Verificação:* `node --test`
- [ ] `vi.mock` (inclusive com `importActual`), `import type` e import por barril não contam como teste direto; o barril
  vale como passagem no alcance, e `import()` dinâmico conta como import de valor (CF-1.3) — *Verificação:* `node --test`
- [ ] `.gen.ts` fica fora, `types/Role.ts` é medido como lógica e componente com ternário listado em `soVisual` é
  recusado (§2.1; CF-1.2) — *Verificação:* `node --test`
3. **Dado** um arquivo do baseline, **quando** o PR altera linha executável de hook ou lógica e ele continua no baseline,
   **então** `alcance-front.mjs --base <ref>` reprova; linha só de comentário, componente, página ou arquivo que saiu do
   baseline no mesmo PR passam (CF-1.6; F-CF-2 (a)) — *Verificação:* `node --test`
- [ ] Flag desconhecida, `--base` sem ref ou `front-cobertura.json` inválido fazem `alcance-front.mjs` sair 2 com a linha
  de uso (§4.3) — *Verificação:* `node --test`
- [ ] `--atualizar` rodado duas vezes grava o mesmo arquivo, com as entradas ordenadas por `from` (§4.3) —
  *Verificação:* `node --test`
- [ ] No `diff-coverage.mjs`, `components/ui/Modal.tsx` alterado aparece como medido, `types/x.gen.ts` não aparece e o
  código de saída não muda (CF-1.5) — *Verificação:* `node --test`

- [ ] **Não funcional:** dependências novas na fase CF-1 = 0; o diff não toca `package.json` nem `package-lock.json` (§0;
  §2; §10) — *Verificação:* `node --test` dos gates sem instalar pacote novo, e a lista de arquivos do PR

## Fora de escopo

- Fase CF-2 (porcentagem nas linhas alteradas, faixas, pisos e CI do front): bloqueada e sem "executa" (§0; §3; §5).
- Instalar `@vitest/coverage-v8`: segue não aprovada (§0; F-CF-1).
- Provar que o teste executa a linha alterada ou que assere o comportamento (§2.3).
- Emenda ao BRIEF do programa e link em `docs/plano/nos/HARNESS.md` (§8; `L-20261205-121518-4219`).
- Property-based no `my-app` (`L-20261204-214952-2c3d`, §0).
