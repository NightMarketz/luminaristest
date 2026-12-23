# BRIEF — link de senha do funcionário (fatia do `RECUPERAR-SENHA`)

> **Verdade:** o funcionário que perde a senha e não recebe o e-mail não tem saída própria. Só a própria pessoa ou o
> papel `ADMIN` altera um usuário (`server/src/features/users/policies/UserPolicy.ts:54-58`, verificado); o dono do
> salão não alcança.
> **Risco:** este é o único caminho que emite link de senha **sem** vídeo nem espera de 24 horas. Tem de valer só para
> conta de funcionário com vínculo ativo, nunca para conta dona de dados, e deixar registro de quem emitiu.

Esta fatia saiu de `docs/accounting/BE-INCR-RECUPERAR-SENHA-brief.md` (o "principal"). Lá eram o item 44, o PR-8 (itens
47 a 49) e os critérios 33 e 37. Aqui os itens se chamam F1 a F7 e os critérios são renumerados; a tabela de
correspondência está no fim dos critérios.

## Contexto

- **Item a planejar:** nó [[RECUPERAR-SENHA]] (`docs/plano/nos/RECUPERAR-SENHA.md`), parte "funcionário sem e-mail".
- **Autorização:** a do nó (campo `autorizacao`: dono, chat, 22/12/2026, "Plano agora, código depois (Recomendado)";
  cobre a nota e o BRIEF). **Não é `executa`.** O corte em dois BRIEFs é do coordenador da rodada, a pedido do dono
  ("separa o que está pronto"), depois do FAIL da 2ª rodada do PR #1759.
- **Decisão já tomada, não é fork:** F-RS-1 (a). Dono, 22/12/2026, texto livre: "Equipe gera link, depois vamos
  adicionar auth por 2 fatores" ([[D-2026-12-22-RESPOSTAS-DOS-BRIEFS]], linha do F-RS-1). O que vale: até existir a
  tela de funcionários, a equipe gera o link de uso único a pedido do dono do salão, com registro.
- **Regra de produto:** no Odoo, quem gera o link é outro usuário com poder, nunca a própria pessoa
  (`odoo/odoo@6f8e8e4`, `addons/auth_signup/models/res_users.py:165-176`; consulta feita no `PRE-ADR-ENTREGA` §3.6).
- **Insumos:** o principal (escolhas 8 e 19, itens 17, 19, 20 e 38 a 40, contrato `PasswordResetToken`); o BRIEF do
  segundo fator, PR-7 (mesmo desenho para o dono liberar o funcionário).
- **Vizinhos:** [[USUARIOS-DO-TENANT]] entrega o router de funcionários (UT-2.2) e a tela da equipe (UT-5), ainda fora
  da `main`.

### O que existe hoje

| # | Fato | Onde | Grau |
|---|---|---|---|
| H1 | Só a própria pessoa ou o papel `ADMIN` altera um usuário | `UserPolicy.ts:54-58` | verificado |
| H2 | Evento fora da lista da trilha lança erro e desfaz a transação que o grava | `server/src/features/accounting/domain/audit/auditCanonical.ts:503-506` | verificado |
| H3 | Funcionário é `User` com `TenantMembership` (`memberUserId`, `tenantUserId`, `status` `ACTIVE` ou `REVOKED`) | `server/prisma/schema.prisma:4322-4336` | verificado |
| H4 | O comando `password:reset` e o arquivo `resetPasswordCli.ts` nascem no PR-7b do principal | principal, itens 38 a 40 | verificado no BRIEF; não há código |
| H5 | A rota de funcionários usa o prefixo `/api/tenant/members` | BRIEF do segundo fator, escolha 17 | assumido: a UT-2.2 não está na `main` |

H2 é o motivo do FAIL: o evento `password.reset_link_issued` era gravado num PR cujo write-set não trazia o arquivo da
lista. Aqui o evento e a lista entram no mesmo PR (F1 e F2).

## Escolhas tomadas (rotina)

1. **Um serviço só emite o link do funcionário** (`PasswordResetService.issueForMember`), chamado pelo comando e, depois,
   pela rota do dono. Muda só o `via` (`TEAM` ou `OWNER`) e quem é o autor.
2. **Mesmo link do principal:** uso único, 1 hora, marca da conta (escolha 8 de lá), anula os links abertos da conta.
   O link troca a senha e nunca mexe no segundo fator.
3. **O evento entra na trilha na mesma transação do link**, no escopo do dono do salão (`tenantUserId` do vínculo;
   escolha 19 do principal). Carga: `userId` (o funcionário) e `via`. Sem e-mail, sem o link, sem nome do operador na
   carga: o operador vai no campo de autor do evento.
4. **Teto:** 5 links por conta de funcionário em 24 horas, somando `TEAM` e `OWNER`. Conta em `AuthThrottle` (chave
   `pwd:issued:<userId>`, janela do dia), somada antes de emitir.
5. **O pedido do dono à equipe é conferido por fora do sistema.** O comando só exige a declaração `--dono-pediu`.
   É o custo que o dono aceitou no F-RS-1 (a).
6. **Sem aviso por e-mail ao funcionário:** o caso é justamente o de quem não recebe o e-mail. O aviso "sua senha foi
   trocada" do principal sai normalmente quando o link é usado.

## Checklist numerado (um commit por item, id no título)

### FS-PR-1 — a equipe gera o link do funcionário (comando)

- **F1. Trilha:** `password.reset_link_issued` entra em `PAYLOAD_ALLOWLIST` (`auditCanonical.ts`) com `['userId', 'via']`.
- **F2. `issueForMember(memberUserId, via, autor)`:** confere que a conta tem vínculo `ACTIVE` (H3); soma o contador da
  escolha 4; numa transação anula os links abertos, grava o link (`origin` igual ao `via`) com a marca da conta e grava
  o evento F1. Devolve o link uma vez. Conta sem vínculo: erro `NOT_A_MEMBER`. Vínculo `REVOKED`: `MEMBER_NOT_ACTIVE`.
  Teto: `LINK_LIMIT`.
- **F3. Comando:** `npm run password:reset -- funcionario --email <conta> --operador <quem> --dono-pediu`. Imprime o
  link uma vez e sai 0. Saídas: 1 conta inexistente; 2 falta `--operador` ou `--dono-pediu`; 6 teto; 7 a conta é dona
  de dados ("use `abrir`"); 8 vínculo não ativo. Em toda saída diferente de 0, nada é escrito.

### FS-PR-2 — o dono gera o link pela tela (depois da UT-2.2 e da tela da UT-5)

- **F4. Rota** no router de funcionários da UT-2.2: `POST /api/tenant/members/:membershipId/password-reset-link
  { currentPassword }`. Confere a senha do dono; o vínculo tem de ser do próprio dono (de outro: 404) e estar ativo
  (409 `MEMBER_NOT_ACTIVE`). Chama F2 com `via: 'OWNER'`. Responde o link uma vez. Senha errada: 400
  `CURRENT_PASSWORD_INVALID`, no mesmo limite de senha errada do principal (item 34). Teto: 429 `LINK_LIMIT`.
- **F5. Quem alcança:** só o dono. A rota não entra nas aberturas do `MEMBER_GATE_TABLE`: funcionário recebe 403
  `MEMBER_ROUTE_NOT_ENABLED`. O teste de inventário do gate ganha o caso.
- **F6. OpenAPI:** a rota no arquivo `routes/docs/*.paths.ts` do router da UT-2.2 e `openapi.json` gerado.
- **F7. Tela:** botão "gerar link de senha" em cada linha da lista da equipe. Pede a senha do dono, mostra o link em
  campo copiável com o aviso "vale 1 hora, uma vez". Estados: enviando, erro com "tentar de novo", senha errada no
  campo, sem permissão (funcionário não vê o botão). 375 px, só teclado, pt e en. Build de produção (`withAuth`).

## Critérios de aceite (DoR)

**Caminho feliz**

1. **Dado** um funcionário com vínculo ativo, **quando** a equipe roda `funcionario … --dono-pediu`, com a trilha real
   (sem dublê), **então** sai 1 link de 1 hora e 1 evento `password.reset_link_issued` no escopo do dono, com
   `via: 'TEAM'` — *Verificação:* `resetPasswordCli.integration.test.ts`.
2. **Dado** o link do critério 1, **quando** o funcionário faz `confirm` com senha nova, **então** 200, a senha nova
   entra, as sessões dele caem e o segundo fator dele não muda — *Verificação:* `passwordResetLinkMembro.integration.test.ts`.
3. **Dado** um dono com dois funcionários, **quando** gera o link de um deles com a própria senha, **então** recebe o
   link uma vez e a trilha registra o evento com `via: 'OWNER'` e o dono como autor — *Verificação:*
   `passwordResetLinkDono.integration.test.ts`.

**Negativos e bordas**

4. **Dado** o mesmo funcionário, **quando** a equipe roda o comando sem `--dono-pediu`, **então** sai 2, nenhum link e
   nenhum evento — *Verificação:* `resetPasswordCli.integration.test.ts`.
5. **Dado** uma conta dona de dados, **quando** a equipe roda `funcionario`, **então** sai 7 e nada é escrito; **dado**
   uma conta sem vínculo nenhum e papel `USER`, o mesmo — *Verificação:* `resetPasswordCli.integration.test.ts`.
6. **Dado** um funcionário com vínculo `REVOKED`, **quando** a equipe roda o comando, **então** sai 8 e nada é escrito;
   pela rota do dono, 409 `MEMBER_NOT_ACTIVE` — *Verificação:* `resetPasswordCli.integration.test.ts` e
   `passwordResetLinkDono.integration.test.ts`.
7. **Dado** a lista real da trilha (sem dublê), **quando** `issueForMember` grava o evento, **então** a carga gravada
   tem exatamente as chaves `userId` e `via`; **dado** a lista sem o evento (teste que o remove), **então** a
   transação desfaz e nenhum link existe — *Verificação:* `passwordResetLinkMembro.integration.test.ts`.
8. **Dado** um link aberto do funcionário, **quando** outro é emitido, **então** o primeiro responde 400
   `password_reset_invalid` no `confirm` — *Verificação:* `passwordResetLinkMembro.integration.test.ts`.
9. **Dado** 5 links emitidos para a mesma conta em 24 horas, **quando** chega o 6º (comando ou rota), **então** o
   comando sai 6 e a rota responde 429 `LINK_LIMIT`; nenhum link novo; 20 pedidos paralelos não passam de 5 —
   *Verificação:* `passwordResetLinkMembro.integration.test.ts`.
10. **Dado** o id de vínculo de outro dono, **quando** um dono chama a rota, **então** 404; **dado** um funcionário
    logado, **então** 403 `MEMBER_ROUTE_NOT_ENABLED`; **dado** o dono com senha errada, **então** 400
    `CURRENT_PASSWORD_INVALID`, nunca 401 — *Verificação:* `passwordResetLinkDono.integration.test.ts` e o
    inventário do `tenantMemberGate`.
11. **Dado** qualquer saída do comando ou resposta da rota, **quando** se lê o log e a trilha, **então** o link e o
    segredo não aparecem em nenhum dos dois — *Verificação:* `passwordResetLinkMembro.integration.test.ts`.

**Tela e não funcional**

- [ ] O botão e o campo do link cabem em 375 px sem rolagem horizontal e funcionam só com o teclado — *Verificação:*
  script Playwright com asserções (`scrollWidth <= 375`; fluxo por `Tab` e `Enter`).
- [ ] Toda chave de texto nova existe em `pt` e `en` — *Verificação:* teste de paridade de `common.json`.
- [ ] **Não funcional:** p95 da rota `POST …/password-reset-link` ≤ 500 ms, medido em 20 chamadas no servidor (alvo de
  lista do destino §14) — *Verificação:* `passwordResetLinkDono.integration.test.ts`.

Correspondência com o principal: o critério 1 e o 4 eram o 37; o 3 e o 10 eram o 33. Os outros são novos.

### Bordas, por contrato

| Borda | Comando `funcionario` | Rota do dono |
|---|---|---|
| Dado antigo | não há link de funcionário antigo | igual |
| Repetição | cada execução emite outro link e anula o anterior, até o teto | igual |
| Concorrência | dois ao mesmo tempo: os dois links nascem, o último anula o outro; o contador soma antes | igual |
| Uso errado | flag faltando: 2; conta inexistente: 1; dona de dados: 7; vínculo não ativo: 8 | corpo inválido: 400; vínculo de outro: 404; não ativo: 409 |
| Quem pode | quem tem terminal no servidor | só o dono do vínculo, com a própria senha |
| Contagem | 5 links por conta em 24 h, `TEAM` e `OWNER` juntos; recomeça com a janela do dia | o mesmo contador; senha errada: 5 por hora |
| Limite que recusa | recusa (sai 6) | recusa (429) |
| Efeito ao lado | `PasswordResetToken`, `AuthThrottle`, evento na trilha | os mesmos |
| Formato gravado | evento `password.reset_link_issued`, carga `{ userId, via }`; `origin` do link igual ao `via` | igual |

**Se cair entre os passos:** link e evento estão na mesma transação: ou os dois, ou nenhum. O contador soma antes e
fora dela: queda depois da soma gasta 1 das 5 do dia sem emitir link; o operador roda de novo. Link impresso e
perdido: emite-se outro, que anula o primeiro.

### Contratos (esboço)

```ts
// auditCanonical.ts
'password.reset_link_issued': ['userId', 'via'],

export const MemberResetLinkSchema = z.object({ currentPassword: z.string().min(1) }).strict();
export const MemberResetLinkResponse = z.object({ link: z.string().url(), expiresAt: z.string() }).strict();
type IssueVia = 'TEAM' | 'OWNER';

// Erros da rota: 400 CURRENT_PASSWORD_INVALID · 403 MEMBER_ROUTE_NOT_ENABLED · 404 · 409 MEMBER_NOT_ACTIVE · 429 LINK_LIMIT
// CLI password:reset funcionario — 0 link impresso · 1 não existe · 2 uso errado · 6 teto · 7 dona de dados · 8 vínculo não ativo
```

Testes-guarda que falhariam hoje: nenhum existe. `server/src/jobs/__tests__/resetPasswordCli.integration.test.ts` ganha
os casos 1, 4, 5 e 6; nascem `server/src/features/users/__tests__/passwordResetLinkMembro.integration.test.ts` (2, 7, 8,
9, 11) e `passwordResetLinkDono.integration.test.ts` (3, 6, 10); `my-app/__tests__/users/linkSenhaFuncionario.test.tsx`.

## Fases

| PR | Itens | Testa-se junto porque | A revisão deve provar | Handoff |
|---|---|---|---|---|
| FS-PR-1 | F1–F3 | o evento, o serviço e o comando só valem juntos (H2) | critérios 1, 2, 4 a 9 (parte do comando) e 11; `npx jest src/jobs/__tests__/resetPasswordCli.integration.test.ts src/features/users/__tests__/passwordResetLinkMembro.integration.test.ts --runInBand`; invariantes: `auditCanonical.ts` está no diff; nenhum link para conta dona de dados; sem `--dono-pediu` nada é escrito; o link nunca vai ao log nem à trilha; nenhuma rota nova | fecha ao abrir o PR |
| FS-PR-2 | F4–F7 | a rota e a tela dependem do vínculo e da lista da equipe | critérios 3, 6 (rota), 9 (rota) e 10; `npx jest src/features/users/__tests__/passwordResetLinkDono.integration.test.ts --runInBand`, `npx vitest run __tests__/users/linkSenhaFuncionario.test.tsx` e build de produção; invariantes: o id de usuário nunca vem do cliente; vínculo de outro dono responde 404; o dono não gera link para si; a rota não abre ao funcionário | fecha ao abrir o PR |

Nenhuma peça quebra a `main` sozinha: não há `integration/<nome>`.

### Fichas prontas

Todas: **Destino** `main` · **Aprovação** revisor independente obrigatório (login e acesso).

| PR | Branch | Sobreposição | Dependências | Tamanho | Depois de pronto | Se der errado |
|---|---|---|---|---|---|---|
| FS-PR-1 | `dev/recuperar-senha-funcionario-equipe` | conferir `auditCanonical.ts`, `resetPasswordCli.ts`, `PasswordResetService` | PR-3 e PR-7b do principal na `main` | 6 arquivos, ~330 linhas | a equipe ganha `password:reset funcionario` | `git revert`; links abertos seguem valendo até vencer (1 hora); nenhuma migration |
| FS-PR-2 | `dev/recuperar-senha-funcionario-dono` | conferir o router e a tela de funcionários da UT-2.2 e da UT-5, `common.json` | FS-PR-1; UT-2.2 e a tela da UT-5 na `main` | ~10 arquivos, ~420 linhas (`assumido`: a UT-2.2 não está na `main`) | o dono gera o link do funcionário na lista da equipe | `git revert`; a reserva volta a ser a equipe |

## Destino do dado que já existe e como reverter

Nenhum dado antigo muda. Nenhuma migration: as tabelas são as do principal (PR-2b). Reverter é `git revert` de cada PR;
os eventos já gravados ficam na trilha, que é só de acréscimo.

## Pendente de validação externa

Nenhuma. A fatia não cria dado pessoal novo: o evento guarda o id do usuário e a via.

## Insumos ausentes

- Nome do router, do repositório e da tela de funcionários da UT-2.2 e da UT-5: ainda fora da `main` (H5). O FS-PR-2
  confere antes de codar; se o prefixo for outro, muda só F4 e F6.

## Achados fora de escopo

Nenhum novo. Seguem na caixa, do principal: `L-20261222-164637-2e82` (o PRE-ADR diz que o dono redefine a senha pela
tela de edição; esta fatia é a correção).

## Fora de escopo

- Tudo o que está no principal: pedido por e-mail, liberação do dono pela equipe, telefone de recuperação.
- Liberar o **segundo fator** do funcionário: é o PR-7 do BRIEF do segundo fator.
- Provar no sistema que o dono pediu (confirmação pelo dono logado antes de o comando emitir): fica a declaração.
- Avisar o funcionário por e-mail, SMS ou WhatsApp de que um link foi emitido.
- Link de senha para conta dona de dados por este caminho: o caminho dela é o pedido com 24 horas do principal.

## Dependências de merge

- PR-2b e PR-3 do principal · antes · do FS-PR-1: o link, a marca da conta e o `confirm` nascem lá.
- PR-7b do principal · antes · do FS-PR-1: o arquivo do comando e o script `password:reset` nascem lá; se inverter, o
  FS-PR-1 criaria o comando e o PR-7b bateria no mesmo arquivo.
- FS-PR-1 · antes · do FS-PR-2: a rota usa `issueForMember` e o evento já listado.
- UT-2.2 e a tela da UT-5 · antes · do FS-PR-2.
- PR-4 do BRIEF do segundo fator · antes ou depois · dos dois: o link nunca desliga o fator; nada a ordenar.

## Write-set

- **FS-PR-1 (6):** `server/src/features/accounting/domain/audit/auditCanonical.ts`,
  `server/src/features/users/services/PasswordResetService.ts`, `server/src/jobs/resetPasswordCli.ts`,
  `server/src/jobs/__tests__/resetPasswordCli.integration.test.ts`,
  `server/src/features/users/__tests__/passwordResetLinkMembro.integration.test.ts`, e o teste de inventário da lista
  da trilha, se existir um por evento (`assumido`).
- **FS-PR-2:** o router e a tela de funcionários da UT-2.2 e da UT-5 (`assumido`), o arquivo `routes/docs/*.paths.ts`
  do router, `server/public/openapi.json`, `server/src/features/users/**`,
  `server/src/middleware/__tests__/tenantMemberGate.*`, `my-app/public/locales/*/common.json`,
  `my-app/__tests__/users/linkSenhaFuncionario.test.tsx`.
- **Registros (PAR-001):** `server/src/features/accounting/domain/audit/auditCanonical.ts`,
  `server/public/openapi.json`.

## Caso adversarial e checagem (OPS-001)

- **Adversarial tentado:** alguém convence a equipe a rodar `funcionario` com o e-mail do dono do salão, para pular o
  vídeo e as 24 horas. O serviço recusa conta sem vínculo ativo de funcionário (sai 7), e o critério 5 prova.
- **Checagem que teria falhado:** gravar o evento sem a lista no mesmo PR. `auditCanonical.ts:503-506` lança erro para
  evento desconhecido; o critério 7 roda com a lista real.

## Frase de `executa`

> executa o BRIEF `docs/accounting/BE-INCR-RECUPERAR-SENHA-FUNCIONARIO-brief.md`: o FS-PR-1 depois do PR-3 e do PR-7b
> do BRIEF de recuperar senha; o FS-PR-2 só depois da UT-2.2 e da tela de funcionários; revisão independente nos dois.
