-- BE-INCR-IMPORTACAO-PLANILHA IP-6: aditiva; linhas contábeis antigas ficam com os campos nulos.
-- AlterTable
ALTER TABLE "accounting_data_exchange_rows" ADD COLUMN "action" TEXT;
ALTER TABLE "accounting_data_exchange_rows" ADD COLUMN "externalCode" TEXT;
ALTER TABLE "accounting_data_exchange_rows" ADD COLUMN "previousVersion" INTEGER;
ALTER TABLE "accounting_data_exchange_rows" ADD COLUMN "relatedWrites" TEXT;
ALTER TABLE "accounting_data_exchange_rows" ADD COLUMN "writtenVersion" INTEGER;

-- CreateIndex
CREATE INDEX "accounting_data_exchange_rows_userId_externalCode_idx" ON "accounting_data_exchange_rows"("userId", "externalCode");
