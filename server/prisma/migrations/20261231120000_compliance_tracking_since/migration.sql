-- BE-INCR-CICLO-FISCAL (L-20261223-135005-90bb; dono, 23/12/2026: "Escolher desde quando"): o mês em que a empresa passou a
-- usar o sistema. Aditiva: 1 coluna. Nula = o ano inteiro entra no calendário, como antes.
-- AlterTable
ALTER TABLE "company_fiscal_profiles" ADD COLUMN "complianceTrackingSince" TEXT;
