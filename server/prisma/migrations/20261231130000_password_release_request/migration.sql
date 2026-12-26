-- BE-INCR-RECUPERAR-SENHA PR-6: pedido de liberação da senha. Aditiva: só cria uma tabela.
-- CreateTable
CREATE TABLE IF NOT EXISTS "password_release_requests" (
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
    "linksIssued" INTEGER NOT NULL DEFAULT 0,
    "accountMark" TEXT NOT NULL,
    "closedAt" DATETIME,
    "closedBy" TEXT,
    "closeReason" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "password_release_requests_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "password_release_requests_userId_slot_key" ON "password_release_requests"("userId", "slot");
