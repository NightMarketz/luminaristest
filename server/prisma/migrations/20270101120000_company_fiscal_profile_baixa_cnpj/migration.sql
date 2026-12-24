-- BE-INCR-CICLO-FISCAL (L-20261224-095527-4552; dono, 24/12/2026: "Guardar a data da baixa"): no Simples e no MEI as obrigações
-- só acabam na baixa do CNPJ, não quando a atividade para. Aditiva: 1 coluna. Nula = sem baixa informada.
-- AlterTable
ALTER TABLE "company_fiscal_profiles" ADD COLUMN "baixaCnpjEm" TEXT;
