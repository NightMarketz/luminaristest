---
id: "D-2026-12-13-F-ML-0-VARIANTES-POR-VIGENCIA"
tipo: "decisao"
dominio: "plataforma"
titulo: "F-ML-0 = (b): regra legal muda por variante de código escolhida pela vigência, não por motor de leis; F-ML-1..14 superados e a direção de 14/11 emendada (13/12)"
estado: "decided"
autorizacao: "dono, chat, 2026-12-13: \"(b) Versões por vigência\" (resposta à pergunta do F-ML-0, \"em 2027, quem escreve uma mudança de regra — um agente num PR, ou uma pessoa publicando pela API ou por uma tela, sem deploy?\") — decide o F-ML-0 e autoriza reescrever o BRIEF; não é 'executa'. Forks F-VIG-1..6 ratificados pelo dono no mesmo dia (questionário da sessão que coordena, 13/12/2026)"
atualizado: "2026-12-13"
---
# D-2026-12-13-F-ML-0-VARIANTES-POR-VIGENCIA — variantes por vigência no lugar do motor de leis (13/12/2026)

**Estado:** `decided`. **Autorização:** dono, chat, 13/12/2026 (frontmatter). Nó: [[LEGAL-REGRAS]]. Emenda:
[[D-2026-11-14-MOTOR-DE-LEIS]]. BRIEF reescrito: [`BE-INCR-LEGAL-REGRAS-brief.md`](../../accounting/BE-INCR-LEGAL-REGRAS-brief.md).

## O que foi perguntado e respondido

O BRIEF de 14–15/11 (§0.2) deixou uma pergunta só para o dono: *"em 2027, quem escreve uma mudança de regra — um agente
num PR, ou uma pessoa publicando pela API ou por uma tela, sem deploy?"*. A resposta foi **"(b) Versões por vigência"**.
Na prática: quem escreve é **um agente, num PR**. Com isso o motor (regra como dado interpretado) não compra nada que o
PR revisado com `tsc` e testes já não dê (revisão independente de 15/11, finding 1).

## Efeitos

| O que | Antes | Depois de 13/12 |
|---|---|---|
| F-ML-0 | RATIFICAÇÃO PENDENTE | **(b)**: um ajudante escolhe a função TypeScript tipada da regra pela data de efeito e grava qual variante rodou (nome + `fonte`) |
| F-ML-1..14 | RATIFICAÇÃO PENDENTE, condicionados a (a) | **Superados.** Registro mantido no Anexo A do BRIEF |
| Itens ML-1..27, PR-0..PR-5 do motor | Suspensos | **Retirados**; o BRIEF novo tem os itens VG-1..16 e os forks F-VIG-1..6 |
| Direção de 14/11, *"modificar apenas as leis"* | A forma da regra vira dado publicado | **"A lei muda num lugar só, com data e prova de qual versão rodou."** O lugar é o PR |
| F-DP-5 / F-PES-9 (a), *"Código + CCT como dado"* (dono, 02/11 e 12/10) | Reaberto em 14/11 | **Volta a valer por inteiro** |
| Limite do BRIEF do F2 do DP §0.1 (*"regra de forma nova ainda pede PR de código com teste"*) | Dado como "o fork à parte" em 14/11 | **Volta a ser a regra**, agora com data e prova |
| O DP como "primeiro domínio a adotar" o motor (vocabulário `folha`, `LEI_REGRA` no F3) | Previsto em [[PES-4]] | **Cai.** Não há vocabulário nem `LEI_REGRA`. O F3 usa o ajudante (VG-11 do BRIEF) |

## O que não muda

[[R-motor-regras]], [[R-motor-dominio]] e a fronteira DynamicTable × Prisma. Números de lei continuam em
`LegalParameter`; marcos de lei continuam em `MARCO_LEGAL` (dono, 24/11). Leiautes e serializers continuam código. O
conteúdo legal de cada variante continua passando por `VERIFICACAO-LEGAL.md`.

## Gatilho para reabrir a opção (a)

Só quando existirem as **duas** coisas: (1) quem publique regra **sem PR** (uma tela ou um papel no sistema) **e** (2) um
**conferente que não seja o autor** da regra. Uma só não reabre. O texto está no BRIEF §0.1.

## Forks do BRIEF novo — Ratificado (13/12/2026)

Dono, no questionário da sessão que coordena, 13/12/2026. Todas as respostas seguem a recomendação do BRIEF §6.

| Fork | Resposta |
|---|---|
| F-VIG-1 Onde mora a data de troca | **(b)** chave de `MARCO_LEGAL`, data lida da fotografia |
| F-VIG-2 Onde moram as variantes brasileiras | **(a)** junto de quem usa |
| F-VIG-3 Onde a proveniência é gravada | **(a)** no JSON do resultado, sem coluna |
| F-VIG-4 Linhas de forma do DP | **(a)** o DP passa pelo ajudante (`pickByName`, PR-2) |
| F-VIG-5 Marco substituído depois de apuração confirmada | **(a)** avisa para reconfirmar, sem recalcular (PR-3) |
| F-VIG-6 Outros consumidores de `MARCO_LEGAL` | **(b)** PR-4 agora |

## Próximo passo

O `executa` do dono; a execução é da `sessao-feature`, PR a PR (PR-0 primeiro; PR-1 depois do #1578).
