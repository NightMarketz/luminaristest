-- TEAMMATES PR-4 (D-2026-11-07-TM-PR3-LACUNAS): 3 colunas em agent_turns. Aditiva: todas anuláveis, sem default, sem
-- backfill e sem RedefineTables. `output` guarda o texto da resposta do modelo, sem prazo de limpeza (decisão em aberto).
--
-- Migração no SQLite não é transacional e `ADD COLUMN` não tem `IF NOT EXISTS`: se abortar no meio, apague as colunas
-- já criadas (ALTER TABLE "agent_turns" DROP COLUMN ...), marque com `prisma migrate resolve --rolled-back` e rode de novo.

-- AlterTable
ALTER TABLE "agent_turns" ADD COLUMN "startedAt" DATETIME;
ALTER TABLE "agent_turns" ADD COLUMN "output" TEXT;
ALTER TABLE "agent_turns" ADD COLUMN "warning" TEXT;
