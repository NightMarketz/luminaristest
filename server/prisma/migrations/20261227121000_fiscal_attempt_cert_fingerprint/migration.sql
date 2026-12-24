-- BE-INCR-EMISSAO-NATIVA-A1 EN-3 (F-NE-7 a): impressão digital do certificado que assina a tentativa do documento fiscal.
-- Aditiva: 1 coluna nullable, sem backfill (tentativa antiga fica NULL). Sem RedefineTables.
ALTER TABLE "fiscal_document_attempts" ADD COLUMN "certFingerprintSha256" TEXT;
