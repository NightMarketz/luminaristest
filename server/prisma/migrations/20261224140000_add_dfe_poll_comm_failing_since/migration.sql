-- D-2026-12-23-NFCE-DEMORA-CONSULTA: a NFC-e normal que ficou sem resposta da SEFAZ é consultada antes de a venda sair em contingência.
-- `pollCommFailingSince` guarda desde quando essa consulta falha por comunicação (5 min ⇒ contingência). Uma coluna nullable, sem FK e
-- sem backfill: NULL = "a consulta não está falhando", o caso de toda nota existente; nota em curso começa a contar na próxima falha.
--
-- Memória `migracao-sqlite-nao-e-transacional`: um único ADD COLUMN, atômico. Se o replay morrer em "duplicate column", a coluna já
-- existe com valor neutro; conferir com `PRAGMA table_info(fiscal_documents)` e usar `prisma migrate resolve`.

-- AlterTable — FiscalDocument
ALTER TABLE "fiscal_documents" ADD COLUMN "pollCommFailingSince" DATETIME;
