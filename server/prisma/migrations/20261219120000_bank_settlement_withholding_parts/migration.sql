-- BE-INCR-RETENCOES-FONTE PR-3, item 26: partes da retenção SOFRIDA informadas no confirm da baixa bancária. Só tabela
-- nova, sem backfill. Prólogo DROP TABLE IF EXISTS (memória migracao-sqlite-nao-e-transacional): retry após abort é seguro.
DROP TABLE IF EXISTS "bank_settlement_withholding_parts";

-- CreateTable (value-object do item, sem deletedAt; molde de bank_settlement_charge_parts)
CREATE TABLE "bank_settlement_withholding_parts" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "itemId" TEXT NOT NULL,
    "tributo" TEXT NOT NULL,
    "cents" BIGINT NOT NULL,
    "documento" TEXT NOT NULL,
    CONSTRAINT "bank_settlement_withholding_parts_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "bank_settlement_items" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "bank_settlement_withholding_parts_itemId_tributo_key" ON "bank_settlement_withholding_parts"("itemId", "tributo");
