-- BE-INCR-EMISSAO-NATIVA-A1 EN-2 (F-NE-6 a): cadeia intermediária do .pfx, cifrada, em fiscal_certificates.
-- Aditiva: 1 coluna nullable. Linha existente fica NULL, que o leitor trata como cadeia vazia. Sem RedefineTables.
ALTER TABLE "fiscal_certificates" ADD COLUMN "chainCiphertext" BLOB;
