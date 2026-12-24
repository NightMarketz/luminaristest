-- BE-INCR-DP-CONVENCAO PR-1: convenção por estabelecimento, certificado REPIS, regime do parâmetro e piso estadual no cargo.
-- Aditiva: colunas anuláveis ou com padrão e duas tabelas novas. Linha antiga de parâmetro vira 'GERAL'; convenção
-- antiga fica sem as duas respostas (NULL) e não aceita certificado até alguém responder.
-- Sem RedefineTables: a chave do sindicato patronal entra por ADD COLUMN ... REFERENCES (anulável, padrão NULL).

-- AlterTable
ALTER TABLE "dp_cargos" ADD COLUMN "pisoEstadualFonte" TEXT;
ALTER TABLE "dp_cargos" ADD COLUMN "pisoEstadualResposta" TEXT;

-- AlterTable
ALTER TABLE "dp_convencoes_coletivas" ADD COLUMN "sindicatoPatronalId" TEXT REFERENCES "dp_sindicatos" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "dp_convencoes_coletivas" ADD COLUMN "dataBaseMes" INTEGER;
ALTER TABLE "dp_convencoes_coletivas" ADD COLUMN "temTabelaDeJornada" BOOLEAN;
ALTER TABLE "dp_convencoes_coletivas" ADD COLUMN "exigeTermoRt" BOOLEAN;

-- AlterTable
ALTER TABLE "dp_convencao_parametros" ADD COLUMN "regime" TEXT NOT NULL DEFAULT 'GERAL';
ALTER TABLE "dp_convencao_parametros" ADD COLUMN "admitidoDesde" TEXT;
ALTER TABLE "dp_convencao_parametros" ADD COLUMN "admitidoAte" TEXT;
ALTER TABLE "dp_convencao_parametros" ADD COLUMN "funcao" TEXT;
ALTER TABLE "dp_convencao_parametros" ADD COLUMN "instrumento" TEXT;

-- CreateTable
CREATE TABLE "dp_estabelecimento_convencoes" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "convencaoId" TEXT,
    "motivoNenhuma" TEXT,
    "vigenteDesde" TEXT NOT NULL,
    "vigenteAte" TEXT,
    "fonte" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    CONSTRAINT "dp_estabelecimento_convencoes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "dp_estabelecimento_convencoes_convencaoId_fkey" FOREIGN KEY ("convencaoId") REFERENCES "dp_convencoes_coletivas" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "dp_repis_certificados" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "convencaoId" TEXT NOT NULL,
    "identificacao" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "adotaHoraExtraReduzida" BOOLEAN,
    "adotaAdicionalTempoReduzido" BOOLEAN,
    "motivoSoPiso" TEXT,
    "beneficioConcedido" TEXT,
    "certidaoBeneficio" TEXT,
    "termoRtDesde" TEXT,
    "termoRtAte" TEXT,
    "desenquadradoDesde" TEXT,
    "desenquadramentoMotivo" TEXT,
    "vigenteDesde" TEXT NOT NULL,
    "vigenteAte" TEXT NOT NULL,
    "fonte" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    CONSTRAINT "dp_repis_certificados_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "dp_repis_certificados_convencaoId_fkey" FOREIGN KEY ("convencaoId") REFERENCES "dp_convencoes_coletivas" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "dp_estabelecimento_convencoes_userId_unitId_idx" ON "dp_estabelecimento_convencoes"("userId", "unitId");

-- CreateIndex
CREATE INDEX "dp_estabelecimento_convencoes_convencaoId_idx" ON "dp_estabelecimento_convencoes"("convencaoId");

-- CreateIndex
CREATE INDEX "dp_repis_certificados_userId_unitId_idx" ON "dp_repis_certificados"("userId", "unitId");

-- CreateIndex
CREATE INDEX "dp_repis_certificados_convencaoId_idx" ON "dp_repis_certificados"("convencaoId");
