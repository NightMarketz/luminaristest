---
id: "D-2026-12-17-USUARIOS-DO-TENANT-EXECUTA"
tipo: "decisao"
dominio: "plataforma"
titulo: "Usuários de funcionário e papéis do tenant: executa de UT-1 a UT-5 e da PR-PERM-NFCE"
estado: "decided"
autorizacao: "dono, chat, 2026-12-17 (~17:46), relatado pelo Maestro: '1 a 3 e 5 como recomendado; 4: o pacote inteiro de usuários e permissões'. Executa de UT-1 a UT-5 e da PR-PERM-NFCE, sem merge nem deploy"
atualizado: "2026-12-17"
---
# D-2026-12-17-USUARIOS-DO-TENANT-EXECUTA

**Estado:** `decided`  
**Autorização:** dono, chat, 17/12/2026 (~17:46), relatado pelo Maestro.  
**Desbloqueia:** [[USUARIOS-DO-TENANT]]

Completa a [[D-2026-12-12-USUARIOS-DO-TENANT]], que ratificou os forks F-UT-1..12 sem `executa`. Nenhum fork muda. BRIEF:
[`BE-INCR-USUARIOS-DO-TENANT-brief.md`](../../accounting/BE-INCR-USUARIOS-DO-TENANT-brief.md).

## Resposta do dono (literal)

> "1 a 3 e 5 como recomendado; 4: o pacote inteiro de usuários e permissões"

O item 4 perguntava o alcance do `executa` deste nó. Os itens 1 a 3 e 5 são de outros assuntos e não entram nesta nota.

A emenda do `FE-INCR-NFCE-brief.md` (fora da `main`, §14) registra um ok de 16/12/2026 para UT-1 a UT-5 e a PR-PERM-NFCE:
"autorizo criar login de funcionario". Esta nota registra a frase de 17/12 e cita a de 16/12, sem escolher entre as duas.

## Alcance

| Coberto | Não coberto |
|---|---|
| UT-1, UT-2, UT-3, UT-4 e UT-5 (11 PRs do BRIEF §5) | merge |
| PR-PERM-NFCE, entre UT-3.1 e UT-3.2 | deploy |

## O que ainda segura o código

- **UT-1.1:** a vez da migração, que está com a paternidade PR-2 (#1677, migração `20261221120000`). Começa depois dela na
  `main` e com despacho do Maestro.
- **PR-PERM-NFCE:** a emenda do `FE-INCR-NFCE-brief.md` que a define (fork F-BAL-14, "Separar dono e caixa") ainda não está na
  `main`. O código espera a emenda entrar.
