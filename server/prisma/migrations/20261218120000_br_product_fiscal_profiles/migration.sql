-- EMISSAO-NATIVA EN-21 (F-NE-3 a; ADR-PAIS-NA-BORDA R4): satélite brasileiro 1:1 do perfil fiscal do produto.
-- Tabela nova e vazia: produto sem linha aqui = código de atividade não informado.
CREATE TABLE "br_product_fiscal_profiles" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "productFiscalProfileId" TEXT NOT NULL,
    "cAtivSN" TEXT,
    "createdById" TEXT,
    "updatedById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "br_product_fiscal_profiles_productFiscalProfileId_fkey" FOREIGN KEY ("productFiscalProfileId") REFERENCES "product_fiscal_profiles" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "br_product_fiscal_profiles_productFiscalProfileId_key" ON "br_product_fiscal_profiles"("productFiscalProfileId");
