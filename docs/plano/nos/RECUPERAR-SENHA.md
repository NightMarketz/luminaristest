---
id: "RECUPERAR-SENHA"
tipo: "plataforma"
dominio: "plataforma"
titulo: "Recuperar senha: link por e-mail da caixa da Luminaris e liberação da senha do dono pela equipe"
estado: "planned"
estado_detalhe: "22/12: nó aberto com o PRE-ADR-ENTREGA Accepted e F-EN-1 e F-EN-2 respondidos. Sem BRIEF, sem `executa`, sem código"
depende_de: ["[[D-2026-12-22-ENTREGA-FORKS]]", "[[EMAIL-CONECTORES]]"]
autorizacao: "dono, chat, 2026-12-22, questionário: \"Plano agora, código depois (Recomendado)\" (D-2026-12-22-LIDER-DE-MERCADO, #1731, linha \"Entrega | PRE-ADR novo\") e as respostas aos forks F-EN-1..5 nos 8º e 9º questionários (D-2026-12-22-ENTREGA-FORKS). Cobre só documento: esta nota e o BRIEF. Não há executa: nenhum código"
ancora_sdd: "—"
atualizado: "2026-12-22"
prs: []
write_set: ["server/prisma/schema.prisma", "server/prisma/migrations/**", "server/src/routes/auth.ts", "server/src/controllers/authController.ts", "server/src/features/users/**", "server/src/jobs/resetPasswordCli.ts", "server/src/routes/docs/**", "server/src/features/accounting/domain/audit/auditCanonical.ts", "server/package.json", "my-app/pages/users/login.tsx", "my-app/pages/users/reset-password.tsx", "my-app/public/locales/*/common.json"]
registros: ["server/prisma/schema.prisma", "server/src/lib/factory.ts", "server/src/routes/docs.paths.ts"]
perfil_previsto: "precisa-de-planejamento"
perfil_evidencia: "sem BRIEF. Depois dele, previsão sonnet com revisor obrigatório: mexe em login"
---
# RECUPERAR-SENHA — esqueci a senha

**Estado:** `planned` — 22/12: nó aberto com o PRE-ADR-ENTREGA Accepted e F-EN-1 e F-EN-2 respondidos. Sem BRIEF, sem `executa`, sem código  
**Autorização:** dono, chat, 22/12/2026 (campo `autorizacao`). Cobre esta nota e o BRIEF. **Não há `executa`.**  
**Depende de:** [[D-2026-12-22-ENTREGA-FORKS]]; a porta de e-mail e o remetente `PLATFORM` de [[EMAIL-CONECTORES]]  
**Desbloqueia:** a lacuna do botão "Esqueceu a senha?" da tela de login  
**PRs:** —

## Docs

- [[D-2026-12-22-ENTREGA-FORKS]] — as falas do dono
- [`PRE-ADR-ENTREGA`](../../adr/PRE-ADR-ENTREGA.md) — §3.6 (fluxo e bordas), §3.6.1 (liberação pela equipe e destino do aviso), §3.8 (teto de envio)
- BRIEF do segundo fator (PR #1746): a liberação pela equipe reusa as conferências e os estados de lá
- BRIEF: ainda não existe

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

## Em aberto, para o BRIEF

- A tabela do telefone nasce no BRIEF do segundo fator (PR #1746). Se este nó for implementado antes, ela nasce aqui.
- A liberação pela equipe depende do PR-8 do BRIEF do segundo fator estar implementado.
- O dono providencia a conta do Google antes do `executa` (§3.9).
