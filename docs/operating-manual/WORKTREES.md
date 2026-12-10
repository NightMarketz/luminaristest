# Worktrees do Luminaris: tronco e faixas

Pedido do dono (chat, 2026-12-09): separar as worktrees "como software house". Este arquivo vale para humano, sessão
Claude Code e agente OpenBot. O T3 Code segue a regra própria dele (abaixo).

## 1. Tronco

- `C:\Users\smurf\Downloads\Luminaris` fica em `main` e **só anda com `git pull --ff-only`**.
- Ninguém edita, commita, resolve conflito ou faz merge no tronco. Precisa trabalhar? Abra uma worktree de faixa.
- Se `pull --ff-only` falhar, o tronco está sujo ou divergiu. Não use `reset`, `stash` nem `checkout .`: salve o que
  houver numa branch de `dev\` (passo 3) e avise o dono.
- `.git/` do tronco continua sendo o `git-common-dir` de todas as worktrees: `lacunas/`, `turno/` e os hooks moram
  lá, de qualquer faixa.

## 2. Faixas

Raiz: `C:\Users\smurf\worktrees\luminaris\<faixa>\<nome>`.

| Faixa | Para quê | Alerta de TTL | Vira PR? |
|---|---|---|---|
| `dev` | feature, correção, doc do plano | 7 dias sem atividade | sim |
| `ci-fix` | conserto de PR vermelho, rebase, conflito | 48 h | sim (no PR existente) |
| `review` | ler/testar PR de outro, revisão independente (nasce em `--detach`) | 48 h | não |
| `scratch` | experimento, smoke, reprodução | 72 h | **nunca** direto; o que prestar vai para `dev` |

- `.t3\worktrees` é do T3 Code. Não crie, mova nem limpe worktree lá por fora do T3.
- `.claude\worktrees` e `Downloads\Luminaris-*` são **legado**: não abra nada novo lá. As existentes migram para a
  faixa certa ou saem, uma a uma, depois do inventário (passo 5).
- `dev`, `ci-fix` e `scratch` criam a branch `<faixa>/<nome>`; `review` fica destacada no commit da base.
- TTL é **alerta**, não remoção. Só `clean --aplicar` remove, e só em `dev`/`ci-fix`/`review` limpa, sem PR aberto e
  com o commit já no remoto (depois de 24 h, 24 h e 48 h). `scratch` nunca é coletada. Worktree suja ou com commit
  não enviado só sai com OK do dono.

## 3. Comandos (`C:\Users\smurf\OpenBot\Shared\frota`)

```powershell
just wt-new <faixa> <nome> [base]   # cria a worktree (base padrão origin/main) e já roda scripts/worktree-deps.mjs
just wt-ls                           # lista por faixa: main, dev, ci-fix, review, scratch, legado, t3
just wt-audit                        # tronco, TTL, teto de worktrees, legado
just wt-rm <faixa>/<nome>            # desfaz as junções do node_modules e roda git worktree remove
just wt-clean-dry                    # simula a coleta das faixas gerenciadas; não apaga nada
```

- Sem `just`, o mesmo existe em `python -I -X utf8 worktrees_luminaris.py new|ls|audit|rm|clean --dry-run`.
- `wt-new` recusa quando já há 15 ou mais worktrees fora do T3 (o legado conta). Rode `wt-audit` e limpe antes. O
  `just wt-new` não repassa flags: para `--force-cap`, `--no-deps` ou `--branch`, use
  `python -I -X utf8 worktrees_luminaris.py new <faixa> <nome> --force-cap`.
- `wt-new` não copia `server/.env` nem `my-app/.env.local` (o `.worktreeinclude` só vale para worktree criada pelo
  Claude Code). Para subir o app, copie do tronco.
- Criou a worktree com `git worktree add` na mão? Rode `node scripts/worktree-deps.mjs` na raiz dela (nunca `npm ci`).
- Remoção: `just wt-rm` ou `git worktree remove`. **Nunca** `rm -rf`/`Remove-Item -Recurse`: segue a junção e apaga o
  depósito `~/.luminaris-deps`.

## 4. Compatibilidade dos scripts (medido em 2026-12-09)

Worktree em `C:\Users\smurf\worktrees\luminaris\scratch\smoke-wt` a partir de `origin/main` (b7ab3d5ba):

- `node scripts/worktree-deps.mjs`: junções para `~/.luminaris-deps/ws-<sha>` e `prisma generate` em ~3 s.
- `server`: `npx tsc --noEmit` exit 0; `npm run check:arch` exit 0 em `server` e `my-app`.
- `scripts/lacunas.mjs`, `scripts/runbook-tela.mjs`, `scripts/session-cost.mjs`: acham o tronco por
  `git rev-parse --git-common-dir`, sem caminho fixo.
- `just wt-rm`: desfez 3 junções e removeu a worktree; depósito intacto.
- Único caminho fixo: `scripts/worktrees-paradas.mjs` conta pastas soltas só em `.claude\worktrees`. Não quebra; só
  não vê a raiz nova (as registradas no git ele lista de qualquer lugar).

## 5. Migração das worktrees antigas

- Uma por vez, com `git worktree move <antiga> C:\Users\smurf\worktrees\luminaris\<faixa>\<nome>` (mantém branch,
  arquivos sujos e junções). Rode `node scripts/worktree-deps.mjs` depois se as junções sumirem.
- Antes de remover qualquer uma: `git status --short` vazio **e** `git rev-list HEAD --not --remotes` vazio. Se não,
  é do dono.
