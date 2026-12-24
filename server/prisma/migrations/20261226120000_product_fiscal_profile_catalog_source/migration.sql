-- CP-18 (BE-INCR-CADASTRO-PRODUTO, CP-PR-4): `uCom` e `cEan` do perfil fiscal do produto passam a aceitar nulo, que quer
-- dizer "vale o cadastro do produto". Nenhum valor muda aqui. SQLite não altera a coluna: a tabela é recriada com todas as
-- linhas. `foreign_keys=OFF` é o que impede o DROP de apagar em cascata `br_product_fiscal_profiles`.
-- Prólogo defensivo: SQLite não reverte a migração que aborta no meio.
DROP TABLE IF EXISTS "new_product_fiscal_profiles";
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_product_fiscal_profiles" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "productRef" TEXT NOT NULL,
    "ncm" TEXT NOT NULL,
    "cest" TEXT,
    "origem" INTEGER NOT NULL,
    "cfopPadrao" TEXT NOT NULL,
    "csosn" TEXT,
    "cstIcms" TEXT,
    "uCom" TEXT,
    "cEan" TEXT,
    "cstPis" TEXT NOT NULL,
    "cstCofins" TEXT NOT NULL,
    "ibsCbsCst" TEXT,
    "ibsCbsClassTrib" TEXT,
    "xProd" TEXT,
    "createdById" TEXT,
    "updatedById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME
);
INSERT INTO "new_product_fiscal_profiles" ("id", "userId", "productRef", "ncm", "cest", "origem", "cfopPadrao", "csosn", "cstIcms", "uCom", "cEan", "cstPis", "cstCofins", "ibsCbsCst", "ibsCbsClassTrib", "xProd", "createdById", "updatedById", "createdAt", "updatedAt", "deletedAt") SELECT "id", "userId", "productRef", "ncm", "cest", "origem", "cfopPadrao", "csosn", "cstIcms", "uCom", "cEan", "cstPis", "cstCofins", "ibsCbsCst", "ibsCbsClassTrib", "xProd", "createdById", "updatedById", "createdAt", "updatedAt", "deletedAt" FROM "product_fiscal_profiles";
DROP TABLE "product_fiscal_profiles";
ALTER TABLE "new_product_fiscal_profiles" RENAME TO "product_fiscal_profiles";
CREATE UNIQUE INDEX "product_fiscal_profiles_userId_productRef_key" ON "product_fiscal_profiles"("userId", "productRef");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
