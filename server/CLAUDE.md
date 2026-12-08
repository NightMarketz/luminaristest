# server/ — regras de camada (path-scoped)

Este arquivo carrega **só quando o agente mexe em `server/`**. É o equivalente
Claude Code ao `paths:` do Cursor: escopo por diretório, via CLAUDE.md aninhado.

Docs de referência (leia sob demanda — não carregam sozinhos):

- Contrato de arquitetura backend: [_ARCHITECTURE-CONTRACT.md](../.claude/skills/_ARCHITECTURE-CONTRACT.md)
- Critério reuse-vs-bespoke: [_REUSE-CRITERION.md](../.claude/skills/_REUSE-CRITERION.md)

## Gates rápidos ao editar server/

1. Cadeia obrigatória: `Route → Controller → Service → Repository → Prisma` (+ Policy). Nunca pule uma camada nem inline uma policy.
2. Injeção via **Factory**; entrada validada por **DTO Zod**; **soft-delete**, não hard-delete.
3. Módulo novo: o usuário desenha o esquema → **DynamicTable**; só o núcleo que a lei desenha **e** exige atomicidade multi-tabela/agregação/imutabilidade → **Prisma first-class** (Model+Service+Repo+Policy). "Precisa de consistência" sozinho não decide (`docs/adr/ADR-PERSISTENCE-BOUNDARY-user-designed-vs-law-designed.md`). Nunca injete serviço Prisma no `DynamicTableService`/`RuleContext`/`RulePlugin`.
4. `tsc` limpo é gate: `cd server && npx tsc --noEmit` — não avance vermelho.
5. Gate autoritativo (período/saldo/status) re-checado **dentro** do `runTransaction`, com `tx` propagado ao repo; `@@unique` não fecha TOCTOU sozinho.
6. Service que chama `postEntry` (com ou sem subrazão; sem, `commit 2 — nenhum`): **2 commits + reconcile** (o `postEntry` abre a própria tx raiz — "mesma tx" não existe), cabeçalho `atomicUntil` no primeiro JSDoc e 1 teste por linha (Contrato §2.3). Não invente engine/fila/plugin para isso: motor de domínio é decisão rejeitada (`docs/adr/ADR-DOMAIN-MOTOR-rejected.md`).
7. **Definition of Ready (DoR):** antes de gerar código de feature nova com BRIEF novo (alcance no template), verifique se o BRIEF/spec possui pelo menos 3 critérios, em `Dado / Quando / Então` ou checklist binário ([DOR-TEMPLATE.md](../docs/operating-manual/DOR-TEMPLATE.md)); se não existir, pare e peça o DoR primeiro (exceção: `sessao-correcao` com teste-guarda vermelho).

## Armadilha de ambiente — cliente Prisma stale entre worktrees

Sintoma: erro de tipo/model inexistente no client Prisma (ex.: coluna que não está no `schema.prisma`
de `main`), ou comportamento defasado depois de uma mudança de schema, sem relação óbvia com o que foi
tocado. Causa: worktree novo **não herda** `node_modules` nem `.env`, e o client Prisma gerado é o de
outro worktree/branch (schema divergente). Remédio: `node scripts/worktree-deps.mjs` na raiz (dependências do depósito compartilhado por lockfile + `prisma generate` local) em **todo** worktree
novo, antes de rodar teste ou servidor (ver `worktree-deps-stale-prisma-client` na memória do projeto).
