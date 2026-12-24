-- RETENCOES-FONTE item 26 (F-RET-13 a): imposto que o cliente reteve, por tributo, informado ao confirmar a baixa.
-- Aditiva: 1 tabela nova, vazia. Nenhuma tabela existente é tocada. Sem RedefineTables.
-- CreateTable
CREATE TABLE "bank_settlement_withholding_parts" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "itemId" TEXT NOT NULL,
    "tributo" TEXT NOT NULL,
    "cents" BIGINT NOT NULL,
    "documento" TEXT NOT NULL,
    CONSTRAINT "bank_settlement_withholding_parts_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "bank_settlement_items" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "bank_settlement_withholding_parts_itemId_tributo_key" ON "bank_settlement_withholding_parts"("itemId", "tributo");

