-- BE-INCR-ESTOQUE-COM-VALOR EV-10: motivo do estorno do ajuste de estoque. O histórico do lançamento de estorno pede o motivo (ITG 2000, item 32), e
-- quem termina o estorno pode ser a retomada, não a chamada que o recebeu. Aditiva: uma coluna nula numa tabela que existe; nenhuma linha muda.
--
-- Uma instrução só: se ela falhar, nada fica pela metade (o `migrate deploy` não envolve o arquivo numa transação no SQLite).

-- AlterTable
ALTER TABLE "stock_adjustments" ADD COLUMN "reversalReason" TEXT;
