-- USUARIOS-DO-TENANT UT-1.1 (item 1 do BRIEF docs/accounting/BE-INCR-USUARIOS-DO-TENANT-brief.md §3 e §4.UT-1).
-- 4 tabelas NOVAS e vazias: tenant_memberships, tenant_roles, tenant_member_roles, tenant_invites. Aditiva: nenhuma tabela
-- existente muda (as relações no User vivem só no Prisma Client; as FKs ficam nas tabelas novas). Nenhuma linha de nenhum
-- usuário muda: quem não tem membership é o dono do próprio tenant.
--
-- Prólogo defensivo (memória migracao-sqlite-nao-e-transacional: `prisma migrate deploy` não envolve o arquivo numa
-- transação no SQLite): tabelas e índices novos com `IF NOT EXISTS` (precedente 20261106120000_teammates_pr0), então um
-- retry depois de abort no meio converge sem apagar o que a 1ª tentativa já criou. Não há RedefineTables aqui, logo não
-- existe a janela insegura entre DROP e RENAME.
--
-- `dismissedGrants`: o Prisma gera `DEFAULT []`, que o SQLite lê como identificador e grava texto vazio (não é JSON).
-- Aqui o default é o literal '[]', para o insert cru também gravar JSON válido.

-- CreateTable
CREATE TABLE IF NOT EXISTS "tenant_memberships" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tenantUserId" TEXT NOT NULL,
    "memberUserId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "unitIds" JSONB,
    "invitedById" TEXT NOT NULL,
    "inviteId" TEXT,
    "revokedById" TEXT,
    "revokedAt" DATETIME,
    "revokeReason" TEXT,
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "tenant_memberships_tenantUserId_fkey" FOREIGN KEY ("tenantUserId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "tenant_memberships_memberUserId_fkey" FOREIGN KEY ("memberUserId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "tenant_roles" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tenantUserId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "capabilities" JSONB NOT NULL,
    "tableGrants" JSONB NOT NULL,
    "dismissedGrants" JSONB NOT NULL DEFAULT '[]',
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "tenant_member_roles" (
    "membershipId" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    "assignedById" TEXT NOT NULL,
    "assignedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY ("membershipId", "roleId"),
    CONSTRAINT "tenant_member_roles_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "tenant_memberships" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "tenant_member_roles_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "tenant_roles" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "tenant_invites" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tenantUserId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "roleIds" JSONB NOT NULL,
    "unitIds" JSONB,
    "label" TEXT,
    "status" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "createdById" TEXT NOT NULL,
    "acceptedMemberUserId" TEXT,
    "acceptedAt" DATETIME,
    "canceledById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "tenant_memberships_memberUserId_key" ON "tenant_memberships"("memberUserId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "tenant_memberships_inviteId_key" ON "tenant_memberships"("inviteId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "tenant_memberships_tenantUserId_status_idx" ON "tenant_memberships"("tenantUserId", "status");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "tenant_roles_tenantUserId_key_key" ON "tenant_roles"("tenantUserId", "key");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "tenant_invites_tokenHash_key" ON "tenant_invites"("tokenHash");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "tenant_invites_tenantUserId_status_idx" ON "tenant_invites"("tenantUserId", "status");

