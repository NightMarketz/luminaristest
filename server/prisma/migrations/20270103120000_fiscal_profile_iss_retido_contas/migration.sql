-- RETENCOES-FONTE item 25 (F-RET-15 a): as duas contas do ISS que o tomador retém na NFS-e.
-- Aditiva: duas colunas opcionais, sem preencher nem alterar linha existente.
ALTER TABLE "fiscal_profiles" ADD COLUMN "issDeducaoAccountId" TEXT REFERENCES "accounts" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "fiscal_profiles" ADD COLUMN "issRetidoTomadorAccountId" TEXT REFERENCES "accounts" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
