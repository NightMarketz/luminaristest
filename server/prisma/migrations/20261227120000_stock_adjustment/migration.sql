-- BE-INCR-ESTOQUE-COM-VALOR EV-4 (ADR-INCR-INVENTORY-AJUSTE D1/D2): documento de ajuste de estoque.
-- 2 tabelas NOVAS e vazias: stock_adjustments e stock_adjustment_lines. Aditiva: nenhuma tabela existente muda (a relação
-- no User vive só no Prisma Client). O código anterior a esta migração não lê nem grava aqui.
--
-- Prólogo defensivo (`prisma migrate deploy` não envolve o arquivo numa transação no SQLite): tabelas e índices com
-- `IF NOT EXISTS` (precedente 20261222120000_tenant_access_models), então um retry depois de abort no meio converge sem
-- apagar o que a 1ª tentativa já criou. Não há RedefineTables aqui.

-- CreateTable
CREATE TABLE IF NOT EXISTS "stock_adjustments" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "clientKey" TEXT NOT NULL,
    "bodyHash" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "occurredOn" TEXT NOT NULL,
    "reversalDate" TEXT,
    "note" TEXT,
    "valueCents" BIGINT NOT NULL,
    "coveredCents" BIGINT NOT NULL DEFAULT 0,
    "postCents" BIGINT NOT NULL,
    "entryId" TEXT,
    "reversalEntryId" TEXT,
    "blockedReason" TEXT,
    "leaseOwner" TEXT,
    "leaseUntil" DATETIME,
    "createdById" TEXT NOT NULL,
    "reversedById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    CONSTRAINT "stock_adjustments_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "stock_adjustment_lines" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "adjustmentId" TEXT NOT NULL,
    "productRef" TEXT NOT NULL,
    "qtyDelta" INTEGER NOT NULL,
    "valueCents" BIGINT NOT NULL,
    "unitCostCents" BIGINT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "stock_adjustment_lines_adjustmentId_fkey" FOREIGN KEY ("adjustmentId") REFERENCES "stock_adjustments" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "stock_adjustments_userId_unitId_status_idx" ON "stock_adjustments"("userId", "unitId", "status");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "stock_adjustments_userId_unitId_clientKey_key" ON "stock_adjustments"("userId", "unitId", "clientKey");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "stock_adjustment_lines_adjustmentId_productRef_key" ON "stock_adjustment_lines"("adjustmentId", "productRef");

