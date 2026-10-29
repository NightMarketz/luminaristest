-- EFICIENCIA-FISCAL PR-5 (BRIEF item 29): tabela nova, aditiva.
CREATE TABLE "iss_uniprofissional_enquadramentos" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "codMun" TEXT NOT NULL,
    "subitem" TEXT NOT NULL,
    "profissionaisHabilitados" INTEGER NOT NULL,
    "documentoTipo" TEXT NOT NULL,
    "sourceDocumentId" TEXT NOT NULL,
    "vigenteDesde" TEXT NOT NULL,
    "vigenteAte" TEXT,
    "createdById" TEXT,
    "updatedById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME
);

CREATE INDEX "iss_uniprofissional_enquadramentos_userId_unitId_deletedAt_idx" ON "iss_uniprofissional_enquadramentos"("userId", "unitId", "deletedAt");
