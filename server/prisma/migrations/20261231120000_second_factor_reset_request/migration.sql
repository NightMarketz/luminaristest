-- BE-INCR-SEGUNDO-FATOR-LOGIN PR-8: pedido de liberação do segundo fator (a equipe libera o dono com espera de 24 h).
-- Aditiva: só cria uma tabela. Nenhuma conta nasce com pedido.
-- CreateTable
CREATE TABLE IF NOT EXISTS "second_factor_reset_requests" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "slot" TEXT NOT NULL DEFAULT 'open',
    "status" TEXT NOT NULL,
    "requestedBy" TEXT NOT NULL,
    "verifiedBy" TEXT NOT NULL,
    "documentType" TEXT NOT NULL,
    "checks" TEXT NOT NULL,
    "availableAt" DATETIME NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "closedAt" DATETIME,
    "closedBy" TEXT,
    "closeReason" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "second_factor_reset_requests_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "second_factor_reset_requests_userId_slot_key" ON "second_factor_reset_requests"("userId", "slot");
