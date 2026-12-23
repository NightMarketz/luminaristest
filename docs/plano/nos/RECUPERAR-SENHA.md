---
id: "RECUPERAR-SENHA"
tipo: "plataforma"
dominio: "plataforma"
titulo: "Recuperar senha: link por e-mail da caixa da Luminaris e liberação da senha do dono pela equipe"
estado: "inflight"
estado_detalhe: "23/12: executa do dono; PR-0 (contratos) em código · 22/12: dois BRIEFs. Principal (docs/accounting/BE-INCR-RECUPERAR-SENHA-brief.md): 11 PRs, 45 itens, 39 critérios; PR-0 a PR-2 são a porta de e-mail (nó EMAIL-CONECTORES). Fatia do funcionário (docs/accounting/BE-INCR-RECUPERAR-SENHA-FUNCIONARIO-brief.md): 2 PRs, com o F-RS-1 (a) ratificado em 22/12"
depende_de: ["[[D-2026-12-22-ENTREGA-FORKS]]", "[[EMAIL-CONECTORES]]"]
autorizacao: "dono, chat, 2026-12-22, questionário: \"Plano agora, código depois (Recomendado)\" (D-2026-12-22-LIDER-DE-MERCADO, #1731, linha \"Entrega | PRE-ADR novo\") e as respostas aos forks F-EN-1..5 nos 8º e 9º questionários (D-2026-12-22-ENTREGA-FORKS). Cobre só documento: esta nota e o BRIEF · **EXECUTA** (dono, chat, 2026-12-23): \"Pode começar\", em resposta a \"Começo também o código do cadastro de produto e da recuperação de senha?\" — BRIEF principal, na ordem das dependências, sem merge; o PR-4 só com a conta do Google"
ancora_sdd: "—"
atualizado: "2026-12-23"
prs: ["#1824"]
write_set: ["server/prisma/schema.prisma", "server/prisma/migrations/**", "server/src/features/users/**", "server/src/controllers/passwordResetController.ts", "server/src/controllers/recoveryController.ts", "server/src/controllers/authController.ts", "server/src/routes/auth.ts", "server/src/routes/docs/auth.paths.ts", "server/src/middleware/originGuard.ts", "server/src/middleware/tenantMemberGate.ts", "server/src/middleware/__tests__/tenantMemberGate.*", "server/src/features/accounting/domain/audit/auditCanonical.ts", "server/src/jobs/PurgeDeletedRecords.ts", "server/src/jobs/resetPasswordCli.ts", "server/src/jobs/__tests__/resetPasswordCli.integration.test.ts", "server/package.json", "server/public/openapi.json", "my-app/pages/users/forgot-password.tsx", "my-app/pages/users/reset-password.tsx", "my-app/pages/users/recovery-phone.tsx", "my-app/pages/users/login.tsx", "my-app/pages/users/signup.tsx", "my-app/pages/_app.tsx", "my-app/lib/hoc/withAuth.tsx", "my-app/lib/services/passwordReset.service.ts", "my-app/lib/services/recovery.service.ts", "my-app/features/users/security/**", "my-app/__tests__/users/**", "my-app/public/locales/*/common.json", "server/src/middleware/auth.ts", "server/src/lib/authDigest.ts", "server/src/lib/factory.ts", "server/src/controllers/__tests__/auth.endpoints.integration.test.ts", "my-app/lib/services/auth.service.ts"]
registros: ["server/prisma/schema.prisma", "server/src/lib/factory.ts", "server/src/features/accounting/domain/audit/auditCanonical.ts", "server/src/jobs/PurgeDeletedRecords.ts", "server/src/middleware/tenantMemberGate.ts", "server/public/openapi.json", "server/package.json"]
perfil_previsto: "sonnet-alto"
perfil_evidencia: "BRIEF com 12 PRs de até 15 arquivos; mexe em login (revisor independente obrigatório em todos); concorrência no uso do link e contagem atômica dos limites pedem esforço alto; sem cálculo fiscal"
---
# RECUPERAR-SENHA — esqueci a senha

**Estado:** `inflight` — 23/12: executa do dono; PR-0 (contratos) em código · 22/12: dois BRIEFs. Principal (docs/accounting/BE-INCR-RECUPERAR-SENHA-brief.md): 11 PRs, 45 itens, 39 critérios; PR-0 a PR-2 são a porta de e-mail (nó EMAIL-CONECTORES). Fatia do funcionário (docs/accounting/BE-INCR-RECUPERAR-SENHA-FUNCIONARIO-brief.md): 2 PRs, com o F-RS-1 (a) ratificado em 22/12  
**Autorização:** dono, chat, 22/12/2026 (campo `autorizacao`). Cobre esta nota e o BRIEF. **`executa`:** dono, chat, 23/12/2026, "Pode começar", em resposta a "Começo também o código do cadastro de produto e da recuperação de senha?" (sem merge; o PR-4 só com a conta do Google).  
**Depende de:** [[D-2026-12-22-ENTREGA-FORKS]]; a porta de e-mail e o remetente `PLATFORM` de [[EMAIL-CONECTORES]]  
**Desbloqueia:** a lacuna do botão "Esqueceu a senha?" da tela de login  
**PRs:** #1824  

## Docs

- [[D-2026-12-22-ENTREGA-FORKS]] — as falas do dono
- [`PRE-ADR-ENTREGA`](../../adr/PRE-ADR-ENTREGA.md) — §3.6 (fluxo e bordas), §3.6.1 (liberação pela equipe e destino do aviso), §3.8 (teto de envio)
- BRIEF do segundo fator (PR #1746): a liberação pela equipe reusa as conferências e os estados de lá
- BRIEF: [`BE-INCR-RECUPERAR-SENHA`](../../accounting/BE-INCR-RECUPERAR-SENHA-brief.md) — 11 PRs; o PR-0, o PR-1 e o PR-2 são a porta de e-mail
- BRIEF da fatia do funcionário: `docs/accounting/BE-INCR-RECUPERAR-SENHA-FUNCIONARIO-brief.md` — 2 PRs: a equipe gera o link a pedido do dono; depois, o dono gera pela tela

## O que é

Hoje o botão "Esqueceu a senha?" só mostra um aviso (`my-app/pages/users/login.tsx:132-135`). O nó entrega:

1. Pedido e confirmação de troca por link de uso único, válido por 1 hora, enviado pela caixa da Luminaris.
2. Resposta igual para conta que existe e que não existe; limites por conta e por endereço de rede.
3. Aviso "sua senha foi trocada"; todas as sessões caem; o segundo fator não muda.
4. Telefone de recuperação de todo dono de conta: campo no cadastro e pedido no próximo login (10º questionário).
5. Liberação da senha do dono pela equipe: vídeo, documento, CNPJ, 24 horas, link entregue pelo operador (F-EN-2 a).

## Por que é nó próprio

Mexe em login (revisor obrigatório), tem arquivos próprios (`auth`, `users`, tela de login) e depende só da porta
de e-mail, não da caixa do cliente. É o primeiro incremento do PRE-ADR (§11).

## Em aberto, depois do BRIEF

- F-RS-1 respondido, (a): até existir a tela de funcionários, a equipe gera o link de senha de um funcionário quando o dono pede ([[D-2026-12-22-RESPOSTAS-DOS-BRIEFS]]). Está no BRIEF da fatia do funcionário.
- A tabela do telefone nasce no primeiro dos dois BRIEFs que for implementado (item 31 do BRIEF: caso A e caso B).
- A reserva do funcionário escrita no PRE-ADR não alcança (`UserPolicy.ts:54-58`): quem gera o link é o dono, no FS-PR-2 do BRIEF da fatia,
  depois da UT-2.2 de [[USUARIOS-DO-TENANT]]. Lacuna `L-20261222-164637-2e82`.
- O dono providencia a conta do Google antes do `executa` do PR-4 (PRE-ADR §3.9).
