-- BE-INCR-RAG-DOCUMENTOS RAG-PR-C (itens 20 e 22): escolha do provedor de embedding no usuário e uso de IA do RAG.
-- Aditiva: uma coluna anulável e uma tabela nova. AWAITING_BUDGET (enum) é TEXT no SQLite, sem DDL.

-- AlterTable
ALTER TABLE "User" ADD COLUMN "embeddingProvider" TEXT;

-- CreateTable
CREATE TABLE "DocumentAiUsage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "documentId" TEXT,
    "kind" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "credentialId" TEXT,
    "model" TEXT NOT NULL,
    "promptTokens" INTEGER NOT NULL,
    "completionTokens" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DocumentAiUsage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "DocumentAiUsage_credentialId_createdAt_idx" ON "DocumentAiUsage"("credentialId", "createdAt");

-- CreateIndex
CREATE INDEX "DocumentAiUsage_userId_createdAt_idx" ON "DocumentAiUsage"("userId", "createdAt");
