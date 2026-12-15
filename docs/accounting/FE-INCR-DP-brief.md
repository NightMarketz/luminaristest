# BRIEF — FE-INCR-DP: telas do Departamento Pessoal (cadastros, vínculo e folha)

> Nó: `docs/plano/nos/FE-INCR-DP.md` · servidor: nó `PES-4`
> ([F0+F1](BE-INCR-DP-F0-F1-brief.md), [F2](BE-INCR-DP-F2-brief.md)). Sessão `sessao-planejamento`, 15/12/2026.
> **Sem `executa`.** Reúne o que os documentos chamavam de `FE-INCR-DP-CADASTROS` e "holerite e tela da folha".

## TLDR (2 linhas)
O DP tem cadastros, vínculos, férias e lançamentos prontos no servidor e nenhuma tela. A parte 1 (cadastros) pode começar já;
a parte 2 (folha e holerite) espera o PR-5 do F2, que ainda não existe. Risco principal: expor CPF e salário sem necessidade.

## 0. Formulário

- **Item:** FE do nó `PES-4`, citado em `BE-INCR-DP-F0-F1-brief.md:19` e `docs/plano/nos/PES-4.md:28` ("a abrir").
- **Autorização:** dono, chat, 2026-12-15: "Sim, as telas", em resposta a "Começo planejando as telas que faltam?". Cobre
  o BRIEF e o nó. Não ratifica fork e não é `executa`.
- **Insumos:** `server/src/routes/dp.ts`; `server/src/features/dp/{dtos,services,models}`; BRIEF do F2 §3.4 e itens 48–58;
  `my-app/CLAUDE.md`.
- **Nós vizinhos:** consome `PES-4`; divide a página com `FE-INCR-ESCALA`. A ponte para o razão (PR-P0..P5) não tem tela aqui.

## 1. Fatos medidos (`0fb95c716`)

| Fato | Onde |
|---|---|
| Rotas prontas em `/api/dp`: módulos, 5 cadastros, parâmetros de convenção, trabalhadores, dependentes, vínculos, versões, afastamentos, férias, lançamentos, outras remunerações e rubricas (só leitura) | `server/src/routes/dp.ts` |
| As listas de cadastro, trabalhador e vínculo aceitam só `limit` (padrão 50, máximo 200), sem página, busca nem total | `DpCadastrosDto.ts` (`DpListQuerySchema`), `DpVinculoRepository.ts:16-41` |
| A lista de vínculos não filtra por trabalhador e não traz o nome | `DpVinculoService.ts:57`, `:166` |
| A lista de trabalhadores devolve o CPF inteiro; a de dependentes devolve mascarado | `DpVinculoService.ts:391`, `DpDependenteService.ts:147` |
| Dinheiro trafega como texto em centavos (`salarioCents`) | `DpVinculoService.ts:59` |
| Categorias do núcleo: 101, 103, 901 e 723; outra dá 400 `DP_CATEGORIA_FORA_DO_NUCLEO` | `models/vinculo.ts:12` |
| Erros com `reason` estável, feitos para o FE traduzir | `models/erros.ts` |
| Os 9 submódulos opcionais estão com `disponivel: false` | `models/moduleRegistry.ts` |
| As rubricas trazem `conferidoPeloContador` | `DpRubricaService.ts` |
| Folha, execução, resultado e parâmetros da folha **não existem** na `main` (F2 PR-5) | `BE-INCR-DP-F2-brief.md:383` |
| Tipos de entrada gerados: 6 arquivos em `my-app/types/contracts/dp/`. Não há schema Zod das **respostas** | `DpVinculoService.ts:51-64` (só `type`) |
| Nenhum arquivo do FE chama `/api/dp` | busca em `my-app/` |

## 2. Checklist binário

### PR-0 (servidor) — leitura que a tela precisa (F-FE-DP-2)

0.1 [ ] As listas de cadastro, trabalhador e vínculo aceitam `page`, `limit` e `q` (nome, matrícula ou código) e respondem
     `{ items, total, page, limit }`. Não há consumidor no FE, então a mudança de formato não quebra tela.
0.2 [ ] `GET /dp/vinculos` aceita `trabalhadorId` e traz `trabalhadorNome`.
0.3 [ ] A lista de trabalhadores devolve `cpfMascarado`, com o `mascararCpf` que já existe. O CPF inteiro só sai em
     `GET /dp/trabalhadores/:id`.
0.4 [ ] As respostas do DP ganham schema Zod, e o snapshot gera os tipos em `my-app/types/contracts/dp/`.

### PR-1 — página "Pessoal" e cadastros de estrutura

1.1 [ ] A página `/pessoal`, atrás de `withAuth`, entra no menu ao lado de Contabilidade, com o seletor de unidade (F-FE-DP-1).
1.2 [ ] A aba "Cadastros" tem lotações, cargos, jornadas, sindicatos e convenções: lista, criar, editar e apagar.
1.3 [ ] A jornada mostra os `avisos` que o servidor devolve, sem impedir o salvamento.
1.4 [ ] Dentro da convenção fica o piso por cargo: valor em R$, cláusula e vigência.
1.5 [ ] Um quadro de primeiros passos mostra o que falta para cadastrar alguém: lotação, cargo e jornada.

### PR-2 — pessoas e vínculos

2.1 [ ] "Pessoas" lista nome, CPF mascarado, matrícula e situação, com busca e página.
2.2 [ ] O cadastro pode começar por uma pessoa já existente na operação (`employeeRef`) ou do zero. Se a pessoa da operação foi
     apagada (`pessoaOperacionalRemovida`), a ficha avisa.
2.3 [ ] O vínculo se cria num passo só, com a primeira versão: matrícula, categoria, datas, lotação, cargo, jornada, sindicato,
     salário e unidade do salário.
2.4 [ ] A categoria só oferece as 4 do núcleo, com nome por extenso. Pró-labore (723) pede o sócio.
2.5 [ ] A ficha mostra a linha do tempo das versões. "Nova versão a partir de" e "Corrigir esta versão" são ações separadas.
2.6 [ ] Todo `reason` de `DP_ERROR_REASONS` tem mensagem em pt e en, e o erro aparece no campo quando há campo.

### PR-3 — dependentes, afastamentos, férias e lançamentos

3.1 [ ] Dependentes: CPF sempre mascarado. Editar sem tocar no CPF não envia o campo.
3.2 [ ] Afastamentos: motivo pelo código de 2 dígitos da Tabela 18, início e fim. Sem fim, aparece "em aberto".
3.3 [ ] Férias: mostra os períodos e os saldos que a rota devolve. A implantação registra dias já gozados e a fonte.
3.4 [ ] Lançamentos por competência: rubrica do catálogo, e quantidade em horas **ou** valor em R$, nunca os dois.
3.5 [ ] Remuneração em outra empresa, com CNPJ e documento.
3.6 [ ] Com `conferidoPeloContador: false`, a lista de rubricas mostra "Rubricas ainda não conferidas pelo contador".

### PR-4 — folha e holerite (espera o F2 PR-5)

4.1 [ ] A aba "Folha" lista as folhas da competência: tipo, data de pagamento, estado e o selo "Desatualizada".
4.2 [ ] "Calcular" faz uma chamada por clique. O resultado mostra o número de vínculos e as pendências, cada uma com a pessoa e
     o que falta, e link para a ficha.
4.3 [ ] O holerite mostra linhas, bases, totais e a prova da conta, como vieram da rota. A tela não soma nem recalcula.
4.4 [ ] O histórico lista as execuções. "Conferir" chama a reprodução e mostra se o resultado bate.
4.5 [ ] 409 `DP_FOLHA_CONCORRENTE` recarrega a folha. 400 `DP_ADIANTAMENTO_SEM_PARAMETRO` leva aos parâmetros da folha.
4.6 [ ] Enquanto o contador não conferir as rubricas, o holerite e a tela levam "Prévia, não usar para pagamento".

## 3. Contratos e bordas

```ts
// PR-0 · lista paginada do DP
export const DpPageQuery = z.object({ unitId: z.string().min(1), q: z.string().trim().min(1).max(120).optional(),
  page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(200).default(50) }).strict();
export const DpVinculoQuery = DpPageQuery.extend({ trabalhadorId: z.string().cuid().optional() }).strict();
export const DpTrabalhadorItem = z.object({ id: z.string(), nome: z.string(), cpfMascarado: z.string(), nascimento: z.string(),
  pcd: z.boolean(), employeeRef: z.string().nullable(), partnerId: z.string().nullable(), pessoaOperacionalRemovida: z.boolean() }).strict();
// PR-4 · consome BE-INCR-DP-F2 §3.4 (folhas, calcular, execucoes, reproduzir, holerites, parametros-folha) sem mudar nada
```

| Borda | Resposta |
|---|---|
| Dado antigo | vínculo sem versão na competência aparece na folha como pendência, com a matrícula |
| Repetição | botão desabilitado durante a chamada; CPF, matrícula ou código repetido volta como `DP_*_DUPLICADO` no campo |
| Concorrência | a folha tem CAS no servidor (409). Nos cadastros vale a última gravação, como hoje |
| Uso errado | id de outro dono dá 404 e a tela volta à lista |
| Quem pode | `DpPolicy` (hoje, dono da conta). 403 mostra "Sem permissão"; nada de salário vai para log ou endereço da página |
| Contagem e limite | páginas de 50; o servidor recusa acima de 200 por página |
| Efeito ao lado | mudar lançamento, versão, afastamento ou dependente marca a folha calculada como desatualizada (F2 item 52) |
| Formato gravado | nenhum; a tela não guarda dado pessoal no navegador |

Dinheiro: texto em centavos vira R$ só na exibição, com `BigInt`, nunca `Number * 100`.

## 4. Forks — RATIFICADOS em 15/12 ([`D-2026-12-15-TELAS-DP-ESCALA-OBRIGACOES`](../plano/decisoes/D-2026-12-15-TELAS-DP-ESCALA-OBRIGACOES.md))

### F-FE-DP-1 — Onde ficam as telas (o mesmo do `FE-INCR-ESCALA`, F-FE-ESC-4) — RATIFICADO (a)

| Caminho | Efeito |
|---|---|
| **(a) página "Pessoal" nova, com Escala, Cadastros, Pessoas e Folha** | dado de salário fora do painel geral; um papel de RH separa fácil depois |
| (b) abas na Contabilidade | sem página nova; a barra já tem mais de 25 abas e mistura salário com razão |

**Recomendação: (a).** Grau **verificado**: a `DpPolicy` já nasceu separada para um papel "RH" divergir.

### F-FE-DP-2 — Corrigir as listas no servidor antes da tela — RATIFICADO (a)

| Caminho | Efeito |
|---|---|
| **(a) PR-0 no servidor** | busca, página, CPF mascarado e tipos gerados; um PR a mais |
| (b) tela sobre a lista atual | começa já; corta em 200 sem avisar, trafega o CPF inteiro e o FE escreve os tipos à mão |

**Recomendação: (a).** A opção (b) contraria a regra do repositório de só usar tipo gerado.

## 5. Escolhas de rotina

- A parte 2 fica no mesmo BRIEF, como PR-4 condicionado, porque a página e os tipos são os mesmos.
- Os nomes dos códigos do eSocial (Tabelas 01, 07 e 18, `undSalFixo`, `tpJornada`) vão para o i18n. O servidor é a fonte do
  código; um teste falha se um código do contrato não tiver nome.
- Os submódulos não aparecem enquanto todos estiverem com `disponivel: false`.

## Critérios de aceite (DoR)

- [ ] **Dado** 201 trabalhadores, **quando** a tela abre a página 5 de 50, **então** mostra 1 item e o total 201.
      *Verificação:* integration e vitest
- [ ] A resposta da lista de trabalhadores não contém nenhum CPF de 11 dígitos. *Verificação:* integration
- [ ] **Dado** um vínculo novo com salário de R$ 1.621,05, **quando** a tela salva, **então** o corpo leva
      `salarioCents: "162105"`. *Verificação:* vitest
- [ ] **Dado** um CPF já cadastrado, **quando** a tela salva, **então** o 409 `DP_CPF_DUPLICADO` aparece no campo CPF e o
      formulário não se perde. *Verificação:* vitest
- [ ] **Dado** um lançamento com quantidade e valor preenchidos, **quando** o usuário salva, **então** a tela recusa e nada é
      enviado. *Verificação:* vitest
- [ ] Todo `reason` de `DP_ERROR_REASONS` e todo código do contrato têm texto em pt e en. *Verificação:* vitest
- [ ] **Dado** uma folha calculada e um lançamento novo, **quando** a aba recarrega, **então** aparece "Desatualizada" e o
      holerite antigo continua igual. *Verificação:* acceptance
- [ ] A página abre em build de produção e, sem sessão, leva ao login. *Verificação:* runbook-tela
- [ ] **Não funcional:** cada lista faz 1 chamada por página e nenhuma por linha; a lista de 50 renderiza em até 300 ms no
      vitest; cada PR tem até 15 arquivos e 800 linhas. *Verificação:* vitest

## Fora de escopo

- Ponte folha → razão, guias, fechamento, eSocial e SST: fases do `PES-4` sem BRIEF de tela.
- Pagamento da folha, CNAB e Pix (`DP-PAG`), ponto (`DP-PONTO`) e os outros submódulos.
- Holerite em PDF, portal ou aplicativo do funcionário (`DP-APP`).
- Papel "RH" e permissão por pessoa: a policy continua a de hoje.
- 13º, férias calculadas e rescisão: fase F3.

## 6. Fases

| PR | Itens | A revisão deve provar | Depende | Handoff |
|---|---|---|---|---|
| **PR-0** servidor | 0.1–0.4 | nenhum CPF inteiro em lista; total certo | — | depois dos tipos gerados |
| **PR-1** página e cadastros | 1.1–1.5 | só tipo gerado; erro no campo | PR-0 | ao fechar o PR |
| **PR-2** pessoas e vínculos | 2.1–2.6 | centavos exatos; nova versão separada de correção | PR-1 | ao fechar o PR |
| **PR-3** eventos do vínculo | 3.1–3.6 | CPF do dependente nunca reenviado | PR-2 | ao fechar o PR |
| **PR-4** folha e holerite | 4.1–4.6 | nenhum número calculado na tela | F2 PR-5 e PR-3 | fecha o nó |

O PR-3 pode passar de 800 linhas. Se passar, 3.1–3.3 e 3.4–3.6 viram dois PRs.

## 7. Dependências de merge

- `FE-INCR-DP PR-0` · antes do PR-1 · sem ele, a lista corta em 200 e não há tipo de resposta.
- `página "Pessoal"` (F-FE-DP-1 a) · nasce no primeiro dos dois: PR-1 daqui ou PR-1 do `FE-INCR-ESCALA` · em paralelo, os dois
  criam o mesmo arquivo.
- `BE-INCR-DP-F2 PR-5` · antes do PR-4 · as rotas da folha não existem. O PR-3 e o PR-4 do F2 estão só em
  `integration/dp-f2-motor`, 181 commits atrás da `main` em 15/12.
- `BE-INCR-DP-F2 PR-5` × `PR-0` · em sequência · os dois mexem em `server/src/routes/dp.ts`.

## 8. Pendências de validação externa
- Conferência das 19 rubricas e dos exemplos de folha pelo contador (F2 item 64). Até lá vale o aviso do item 4.6.

## 9. Insumos ausentes
- O formato do resultado do holerite (`ResultadoVinculo`) está no F2 §3.1 e pode mudar no PR-5. O PR-4 relê o contrato gerado
  antes de começar.

## 10. Achados fora de escopo
- Já na caixa: `L-20261121-233142-43bc` (rotas do F2 PR-1 no openapi) e `L-20261122-025805-3ea8` (duas faltas no mesmo dia).

## Write-set
- **PR-0:** `server/src/features/dp/{dtos,services,repositories}/**`, `server/src/controllers/dp*.ts`,
  `server/src/routes/docs/dp*.ts`, `my-app/types/contracts/dp/**`.
- **PR-1 a PR-4:** `my-app/pages/pessoal/**`, `my-app/features/pessoal/**`, `my-app/lib/services/dp.service.ts`,
  `my-app/components/layout/Navbar.tsx`, `my-app/public/locales/{pt,en}/pessoal.json`, `my-app/next-i18next.config.js`.
