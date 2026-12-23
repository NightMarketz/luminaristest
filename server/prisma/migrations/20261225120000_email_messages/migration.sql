-- BE-INCR-RECUPERAR-SENHA item 4: porta de e-mail. Só cria tabela e índices (aditiva); nada é alterado.
-- Reverter: git revert; a tabela pode ficar, vazia.
-- CreateTable
CREATE TABLE "email_messages" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "sender" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "recipients" TEXT NOT NULL,
    "templateKey" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "transient" BOOLEAN NOT NULL DEFAULT false,
    "body" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" DATETIME,
    "claimedAt" DATETIME,
    "providerMessageId" TEXT,
    "failureType" TEXT,
    "contactRefKind" TEXT,
    "contactRefId" TEXT,
    "requestedBy" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE INDEX "email_messages_status_nextAttemptAt_idx" ON "email_messages"("status", "nextAttemptAt");

-- CreateIndex
CREATE INDEX "email_messages_sender_claimedAt_idx" ON "email_messages"("sender", "claimedAt");

-- CreateIndex
CREATE UNIQUE INDEX "email_messages_userId_idempotencyKey_key" ON "email_messages"("userId", "idempotencyKey");

