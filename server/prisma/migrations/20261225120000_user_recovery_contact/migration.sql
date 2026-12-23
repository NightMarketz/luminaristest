-- BE-INCR-SEGUNDO-FATOR-LOGIN PR-1b (item 3a): telefone de recuperação da conta.
-- 2 tabelas NOVAS e vazias: user_recovery_contacts e user_recovery_phone_history. Aditiva: nenhuma tabela existente muda
-- e nenhuma linha de nenhum usuário muda.
--
-- Prólogo defensivo (memória migracao-sqlite-nao-e-transacional: `prisma migrate deploy` não envolve o arquivo numa
-- transação no SQLite): tabelas e índice com `IF NOT EXISTS` (precedente 20261222120000_tenant_access_models), então um
-- retry depois de abort no meio converge. Não há RedefineTables.

-- CreateTable
CREATE TABLE IF NOT EXISTS "user_recovery_contacts" (
    "userId" TEXT NOT NULL PRIMARY KEY,
    "phone" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "user_recovery_contacts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "user_recovery_phone_history" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "replacedAt" DATETIME NOT NULL,
    CONSTRAINT "user_recovery_phone_history_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user_recovery_contacts" ("userId") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "user_recovery_phone_history_userId_replacedAt_idx" ON "user_recovery_phone_history"("userId", "replacedAt");
