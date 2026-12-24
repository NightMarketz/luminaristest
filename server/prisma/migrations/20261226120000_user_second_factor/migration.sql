-- BE-INCR-SEGUNDO-FATOR-LOGIN PR-2 (item 4): o segundo fator no login.
-- 1 tabela NOVA e vazia: user_second_factors. Aditiva: nenhuma tabela existente muda; conta sem linha = fator desligado,
-- login igual a hoje.
--
-- Prólogo defensivo (SQLite: `prisma migrate deploy` não envolve o arquivo numa transação): tabela e índice com
-- `IF NOT EXISTS`, então um retry depois de abort no meio converge. Não há RedefineTables.

-- CreateTable
CREATE TABLE IF NOT EXISTS "user_second_factors" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "slot" TEXT NOT NULL DEFAULT 'active',
    "secret" BLOB NOT NULL,
    "keyVersion" INTEGER NOT NULL,
    "enabledAt" DATETIME,
    "lastCounter" INTEGER,
    "failedCount" INTEGER NOT NULL DEFAULT 0,
    "failedSince" DATETIME,
    "recoveryHash" TEXT,
    "recoveryCreatedAt" DATETIME,
    "pendingRecovery" BLOB,
    "pendingRecoveryKeyVersion" INTEGER,
    "pendingRecoveryHash" TEXT,
    "pendingPositions" TEXT,
    "pendingRecoveryAt" DATETIME,
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "user_second_factors_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "user_second_factors_userId_slot_key" ON "user_second_factors"("userId", "slot");
