# REVIEW.md — o que conta como achado

Lido pelo agente `revisor-independente` no passo 1 (D-2026-12-01-ADOCAO-REVISAO). Ordem, máquina, rodadas e formato
de saída ficam no agente; aqui fica o conteúdo da revisão.

## Contagem

1ª linha do relatório: `A: <n> · P: <n> · M: <n> · segurança: <ok|n achados|n.a.>`.

## O CI já pega — não reporte

`tsc`, lint (inclui `no-console` e `catch` silencioso no server), `check:arch` (L1–L6, B1/B7, C1, F1, X1–X3, D1, I6;
U1–U11 no my-app), zinc-guard, `skill-audit run` (inclui o wiring de REV-006: rota, KPI, preset, i18n en↔pt) e as
suítes (snapshot de DTO, path-count do openapi). Reporte só o resultado do check no SHA. Reporte o que eles não veem:
lógica, atomicidade, requisito da spec, segurança.

## Caminhos ignorados

Não leia linha a linha: `package-lock.json`, `server/public/openapi.json`, `*/.dependency-cruiser-known-violations.json`
(confira só que o baseline não cresceu). Snapshot (`**/__snapshots__/**`, `**/__dto-shapes__.json`): confira que a
mudança bate com o DTO/modelo do diff; snapshot mudado sem mudança de contrato no diff é achado.

## Zero nitpick

Estilo, "poderia ter", sugestão de arquitetura e gap sem consequência de runtime não são achado. Revisor mandado
achar gap acha gap: reporte só o que afeta **corretude** ou o **requisito declarado** na spec.

## Evidência, origem e classe (D-2026-11-06-REVISAO-CONVERGENCIA)

- **Evidência lida.** Achado e "atendido" citam `arquivo:linha` que você abriu; nome de função não vale (senão,
  "não verificado"). Caso: A3 do #1013 concluiu "tabela vazia" sem ler a migração que a semeia.
- **Origem.** Confira a main (`git show origin/main:<arquivo>` ou `git blame`). **Pré-existente não dá FAIL:** vai à
  caixa, um por um (`node scripts/lacunas.mjs add --classe defeito --dominio <d> --gravidade <G1..G4> --exposicao
  <E1..E4> --deteccao <silencioso|ruidoso> --certeza <verificado|inferido|assumido> [--gatilho …] --local
  <arquivo:linha> --o-que … --evidencia … --como-provar … --pr <n>`); nit pré-existente: `--classe debito --dominio <d>
  --gravidade G5`. O maestro abre o trilho (OPS-007). Dúvida na origem → introduzido.
- **Classe.** Nomeie a classe (memória ou GAP-MAP) e liste as outras ocorrências nos arquivos do diff. A memória é
  pista: confirme no código; regra escrita (contrato, CLAUDE.md, BRIEF) vence nota velha.

## Segurança — obrigatório se o diff toca `server/`, rota ou auth

1. **Tenant:** toda leitura/escrita filtra pelo dono (`userId`/`AccountingScope`); acesso cruzado dá `NotFoundError`.
2. **Autorização:** policy antes do dado; auth é deny-by-default (`middleware/auth.ts`); rota pública só em
   `publicApiRoutes`.
3. **Upload:** tamanho e tipo limitados, nome do arquivo nunca vira caminho.
4. **Segredos e PII:** nada de segredo no código, log ou resposta; log segue `ADR-OBSERVABILIDADE.md`.

Falha introduzida pelo PR é achado `A` (FAIL); pré-existente segue o trilho acima.

## Melhorias (dono, 25/11)

O que não é achado (débito, simplificação, teste que falta, nome que engana) vai à caixa como `M`, com os eixos da
matriz (`--classe <debito|spec|feature> --dominio <d> --gravidade|--impacto <G3..G5> --exposicao <E1..E4> --deteccao
<silencioso|ruidoso> --certeza <…> --local <arquivo:linha> --o-que … --evidencia … --pr <n>`), com `arquivo:linha` lido
e a consequência em uma frase (sem consequência = G5). **Melhoria nunca muda PASS para FAIL**; com consequência de
runtime é achado. A caixa decide o resto pela matriz: só a meta abre sessão; o resto é a caixa de expansão
(backlog do dono).
