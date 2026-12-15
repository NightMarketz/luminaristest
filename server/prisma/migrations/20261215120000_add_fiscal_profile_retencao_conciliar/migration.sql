-- RETENCOES-FONTE PR-3 (F-RET-14 a): papel "retenções a conciliar" (IRRF/CSLL/INSS sofridos no recebimento).
-- Coluna anulável, sem backfill: a conta é configurada à mão até o P-RET-4 conferir a folha do referencial (F-RET-19 a).
ALTER TABLE "fiscal_profiles" ADD COLUMN "retencaoConciliarAccountId" TEXT REFERENCES "accounts" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
