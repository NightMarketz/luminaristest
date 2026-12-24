## O quê e por quê

<!-- Nó / BRIEF / lacuna (id) e a autorização citável do dono. Um commit por item, com o id no título. -->

## Ficha

<!-- Obrigatória e escrita ANTES do código, com o PR em draft (dono, 11/12/2026). Havendo BRIEF, sai dele.
     Mudou o plano, atualize. O robô de merge recusa PR com campo vazio. Comentário não conta como preenchido. -->

| Campo | Valor |
|---|---|
| Branch | <!-- nome da branch --> |
| Destino | <!-- develop, feature/<nome> ou release/<versão>; main só para release e hotfix --> |
| Sobreposição | <!-- PRs abertos nos mesmos arquivos (#n), ou "nenhuma" --> |
| Dependências | <!-- "espera #n", ou "nenhuma" --> |
| Tamanho | <!-- arquivos e linhas previstos; acima de 15 arquivos ou 800 linhas, por que não dividir --> |
| Aprovação | <!-- verde, revisor ou dono --> |
| Depois de pronto | <!-- o que muda para quem usa e o que fazer após o merge --> |
| Se der errado | <!-- como reverter --> |

## Risco

<!-- Cole a saída de `node scripts/classe-risco.mjs pr <n>` (ou `arquivos <caminhos>` antes de abrir o PR):
     verde | vermelho · revisor: obrigatório | não (só texto). Vermelho: diga o motivo listado. -->

## Provas

<!-- Comando que rodou aqui + exit code real (teste com escopo, tsc, check:arch, skill-audit).
     A suíte inteira é a do CI: não a declare como rodada localmente.
     Caso adversarial tentado e o que aconteceu. -->

## Como reverter

<!-- Em geral: `git revert <sha do squash>`.
     Com migration Prisma: a migration não volta com o revert. Diga se é aditiva (coluna/tabela nova, revert do código
     basta e a coluna fica órfã) ou destrutiva (precisa de migration nova de volta, e qual dado se perde).
     Com dado gravado em formato novo, efeito externo (NF-e, e-mail, arquivo RFB) ou job agendado: o que o revert não desfaz. -->

## Lacunas

<!-- `LACUNAS NA CAIXA: <n> (<ids>)` ou `LACUNAS NA CAIXA: 0` · G5: <m> -->
