# ---- builder ----
FROM node:22-alpine AS builder

WORKDIR /app

# Contexto do build = raiz do repo (workspace npm, PR-3 do MONOREPO-WORKSPACES): o lockfile é um só, na raiz.
COPY package.json package-lock.json ./
COPY server/package.json ./server/
COPY my-app/package.json ./my-app/
RUN npm ci -w luminaris

COPY my-app ./my-app

# NEXT_PUBLIC_* é inlinado no bundle AQUI, não no runtime: next.config.js lê process.env
# durante `next build`. Com Caddy roteando `/api/*` no mesmo domínio em produção, passar
# `--build-arg NEXT_PUBLIC_API_BASE_URL=/api` produz 1 imagem imutável reutilizável por cliente.
ARG NEXT_PUBLIC_API_BASE_URL
ENV NEXT_PUBLIC_API_BASE_URL=$NEXT_PUBLIC_API_BASE_URL

RUN npm run build -w luminaris \
    && npm prune --omit=dev -w luminaris --ignore-scripts

# ---- runner ----
FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1

# As dependências do my-app ficam em dois lugares: o que ele compartilha com o server no node_modules da raiz e o que
# resolve em versão própria em my-app/node_modules. As duas pastas vão, na mesma posição relativa.
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/my-app/node_modules ./my-app/node_modules
COPY --from=builder --chown=node:node /app/my-app/.next ./my-app/.next
COPY --from=builder --chown=node:node /app/my-app/public ./my-app/public
COPY --from=builder --chown=node:node /app/my-app/next.config.js ./my-app/next.config.js
COPY --from=builder --chown=node:node /app/my-app/next-i18next.config.js ./my-app/next-i18next.config.js
COPY --from=builder --chown=node:node /app/my-app/package.json ./my-app/package.json

WORKDIR /app/my-app

EXPOSE 3000

# Menor privilégio (Trivy DS-0002 + Hadolint DL3066): UID/GID 1000:1000 (node:node).
USER 1000:1000

HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=3 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:3000/').then((r)=>process.exit(r.status<500?0:1)).catch(()=>process.exit(1))"]

# Invoca Next diretamente com Node como PID 1 (propagação limpa de SIGTERM em restarts/rollbacks).
CMD ["node", "./node_modules/next/dist/bin/next", "start"]
