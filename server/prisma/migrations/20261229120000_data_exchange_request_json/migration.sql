-- BE-INCR-CICLO-FISCAL item 21 (F-CF-4b a): o pedido da geracao SPED, base do rascunho seguinte. Dado pessoal.
-- Aditiva: 1 coluna anulavel.
-- AlterTable
ALTER TABLE "accounting_data_exchange_jobs" ADD COLUMN "requestJson" TEXT;
