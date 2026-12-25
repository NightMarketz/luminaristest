# Deploy por Digest Imutável com Rollback Automático (Fase H4)

## Contrato
- **Build Once, Deploy Many:** o workflow `.github/workflows/release.yml` constrói as imagens uma única vez e publica `release-lock.json` com os digests SHA-256 no GHCR.
- **Migração separada:** `deploy.mjs` roda a migração antes do swap e nunca no boot do container (ADR-M2 §2 decisão 4).
- **Observação e rollback:** confere `/health/ready` por 5 minutos (`--wait-seconds 300`, conferindo `status == "ok"` e `release == tag`). Em qualquer falha, reverte `instance.json` e o container para a release anterior preservando os volumes. **O banco não volta:** se o deploy aplicou migração, a mensagem diz que ele ficou no schema novo e onde está o backup; restaurar é manual e decisão do dono. Exit 1: o app anterior voltou. Exit 3: o `up` da versão anterior também falhou e o app NÃO voltou.

## Uso
```bash
# Dry-run
node scripts/deploy/deploy.mjs \
  --instance deploy/instances/<slug>/instance.json \
  --release-lock release-lock.json \
  --dry-run

# Deploy real na VPS (Engenheiro DevOps, nas condições do CLAUDE.md: backup recente, restauração testada, migrations antes do código e ensaio do build)
node scripts/deploy/deploy.mjs \
  --instance deploy/instances/<slug>/instance.json \
  --release-lock release-lock.json \
  --env-file /srv/luminaris/<slug>/.env
```
