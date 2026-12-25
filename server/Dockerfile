# ---- builder ----
# Debian slim (glibc) no lugar do alpine (musl): o binário do sqlite-vec (`sqlite-vec-linux-x64`, RAG-PR-A) é ligado
# contra a glibc e não carrega no musl (dono, chat, 2026-11-06: "Base node:22-slim"; migrado para node:24-slim LTS em 2026-12-08 mantendo Debian Bookworm). O openssl é o que o engine do
# Prisma lê, e a slim não o traz.
FROM node:24-slim AS builder
# hadolint ignore=DL3008
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Contexto do build = raiz do repo (workspace npm, PR-3 do MONOREPO-WORKSPACES): o lockfile é um só, na raiz.
# prisma ANTES do npm ci: o postinstall do server roda "prisma generate", que falha sem prisma/schema.prisma no disco.
COPY package.json package-lock.json ./
COPY server/package.json ./server/
COPY my-app/package.json ./my-app/
COPY server/prisma ./server/prisma
RUN npm ci -w luminaris-server

COPY server/tsconfig.json ./server/
COPY server/src ./server/src

# "npm run build" == "npx prisma generate && tsc && tsc-alias" (server/package.json).
# Os dois artefatos (dist/ e generated/) viajam juntos para o runner abaixo.
RUN npm run build -w luminaris-server \
    && npm prune --omit=dev -w luminaris-server --ignore-scripts \
    && mkdir -p server/node_modules

# ---- runner ----
FROM node:24-slim AS runner
# hadolint ignore=DL3008
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /data /app/storage/attachments /app/storage/documents /app/logs/access /app/logs/errors \
    && chown -R node:node /data /app

WORKDIR /app

# O npm iça as dependências do server para o node_modules da raiz do workspace; no runner elas ficam em /app/node_modules,
# ao lado de dist/ e generated/, sem devDependencies (reduz imagem e superfície de ataque).
COPY --from=builder --chown=node:node /app/server/dist ./dist
COPY --from=builder --chown=node:node /app/server/generated ./generated
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
# Versões que não couberam na raiz do workspace (ex.: @xmldom/xmldom, zod, dotenv) ficam em server/node_modules. Vão
# para dist/node_modules: o código compilado acha primeiro as fixadas no server/package.json, como no CI, e os pacotes da
# raiz seguem com as deles. Sem isto a imagem assina NF-e/NFS-e com outra versão do xmldom.
COPY --from=builder --chown=node:node /app/server/node_modules ./dist/node_modules
COPY --from=builder --chown=node:node /app/server/package.json ./package.json

# Migração (etapa separada, ADR-M2 §2 decisão 4): `scripts/migrate-deploy.mjs` roda DENTRO desta imagem pelo deploy.mjs
# (`docker compose run … node /app/scripts/migrate-deploy.mjs`), faz o backup do banco e depois `prisma migrate deploy`.
# Precisa do schema, das migrações e do CLI do prisma (dependência de produção, mantida pelo npm prune).
COPY --from=builder --chown=node:node /app/server/prisma/schema.prisma ./prisma/schema.prisma
COPY --from=builder --chown=node:node /app/server/prisma/migrations ./prisma/migrations
COPY --chown=node:node scripts/migrate-deploy.mjs ./scripts/migrate-deploy.mjs
ENV LUMINARIS_SERVER_DIR=/app
# Leitor do registro de erros (`npm run logs:errors`), para consultar de dentro do contêiner.
COPY --chown=node:node server/scripts/read-error-log.mjs ./scripts/read-error-log.mjs
# Uso da sessão por transporte (registro de acesso): a evidência para retirar o caminho antigo (FIX-AUTH-CONTA #19).
COPY --chown=node:node server/scripts/legacy-transport-report.mjs ./scripts/legacy-transport-report.mjs

EXPOSE 3001

# BRD F-03.4: o servidor não sobe sem NODE_ENV; a imagem é a de deploy.
ENV NODE_ENV=production

# Menor privilégio (Trivy DS-0002 + Hadolint DL3066): UID/GID 1000:1000 (node:node).
# Volumes pré-existentes criados como root exigem chown único 1000:1000 antes do boot.
USER 1000:1000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:3001/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]

# Migração é etapa separada (`npm run deploy:migrate`), nunca no boot do container (ADR-M2 §2 decisão 4).
CMD ["node", "dist/server.js"]
