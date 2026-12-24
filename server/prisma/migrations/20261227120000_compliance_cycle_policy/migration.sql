-- BE-INCR-CICLO-FISCAL PR-2 (item 16): política do ciclo de obrigações no perfil fiscal da empresa. Aditiva: 3 colunas;
-- o perfil existente fica com a confirmação automática desligada e o dia de corte padrão.
-- AlterTable
ALTER TABLE "company_fiscal_profiles" ADD COLUMN "complianceAutoConfirmFamilies" JSONB;
ALTER TABLE "company_fiscal_profiles" ADD COLUMN "complianceCutoffBusinessDay" INTEGER NOT NULL DEFAULT 5;
ALTER TABLE "company_fiscal_profiles" ADD COLUMN "assessmentUnitId" TEXT;
