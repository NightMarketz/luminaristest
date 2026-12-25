-- BE-INCR-CICLO-FISCAL PR-2 (item 17; dono, 23/12/2026: "só dali em diante"): desde quando cada família confirma sozinha.
-- Aditiva: 1 coluna. Família sem data não confirma.
-- AlterTable
ALTER TABLE "company_fiscal_profiles" ADD COLUMN "complianceAutoConfirmSince" JSONB;
