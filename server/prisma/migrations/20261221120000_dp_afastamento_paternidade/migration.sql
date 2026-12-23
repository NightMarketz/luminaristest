-- BE-INCR-DP-PATERNIDADE PR-2 (itens 8 e 11; F-PAT-11 a): data do fato (nascimento, adoção ou guarda) e a marca do responsável
-- sobrevivente (motivo 48). Colunas anuláveis, sem backfill: registro antigo fica NULL; a regra por motivo é gate do serviço.
--
-- Prólogo defensivo (memória `migracao-sqlite-nao-e-transacional`): se a migração morrer entre os dois ADD COLUMN, o replay para
-- em "duplicate column"; conferir `PRAGMA table_info(dp_afastamentos)`, criar a que faltar e `prisma migrate resolve --applied`.
ALTER TABLE "dp_afastamentos" ADD COLUMN "dataFato" TEXT;
ALTER TABLE "dp_afastamentos" ADD COLUMN "responsavelSobrevivente" BOOLEAN;
