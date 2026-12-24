-- SEGUNDO-FATOR PR-6: aparelho lembrado. Aditiva: só cria uma tabela.
-- CreateTable
CREATE TABLE IF NOT EXISTS "user_trusted_devices" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "keyHash" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "user_trusted_devices_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "user_trusted_devices_keyHash_key" ON "user_trusted_devices"("keyHash");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "user_trusted_devices_userId_idx" ON "user_trusted_devices"("userId");
