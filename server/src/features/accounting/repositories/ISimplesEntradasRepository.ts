import type { Prisma, SalaoParceriaContrato, SimplesHistoricoMensal, SimplesSegregacaoManual } from 'generated/prisma';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import type { ChecklistParceria } from '../dtos/SimplesDto';

/** BE-INCR-SIMPLES-NACIONAL PR-2 (nó X14, itens 10–11) — campos gravados no histórico pré-adoção. */
export interface HistoricoData {
  receitaBrutaCents: bigint;
  folhaCents: bigint | null;
  sourceDocumentId: string | null;
}

/** Item 13 — campos do contrato de parceria (o DTO já validou). */
export interface ParceriaData {
  profissionalContactId: string;
  cotaSalaoBp: number;
  naturezaCota: string;
  homologadoEm: string;
  sindicato: string;
  vigenteDesde: string;
  vigenteAte: string | null;
  /** EFICIENCIA-FISCAL PR-4 item 19: dado declarado; null = não declarado. */
  profissionalCnpj: string | null;
  checklistDeclarado: ChecklistParceria | null;
}

/**
 * Contrato do repositório das entradas do Simples (histórico, segregação manual, contratos de parceria). Único lugar
 * com `prisma.simplesHistoricoMensal/simplesSegregacaoManual/salaoParceriaContrato`. Chave = escopo (PJ + unidade).
 * Zero regra de negócio.
 */
export interface ISimplesEntradasRepository {
  upsertHistorico(scope: AccountingScope, competencia: string, data: HistoricoData, tx?: Prisma.TransactionClient): Promise<SimplesHistoricoMensal>;
  findHistorico(scope: AccountingScope, competencias: readonly string[], tx?: Prisma.TransactionClient): Promise<SimplesHistoricoMensal[]>;
  /** Montador único, item 8 — as unidades do dono com histórico declarado nas competências pedidas. */
  unitIdsComHistorico(ownerUserId: string, competencias: readonly string[], tx?: Prisma.TransactionClient): Promise<string[]>;
  upsertSegregacao(scope: AccountingScope, competencia: string, parcelas: Prisma.InputJsonValue, tx?: Prisma.TransactionClient): Promise<SimplesSegregacaoManual>;
  findSegregacao(scope: AccountingScope, competencia: string, tx?: Prisma.TransactionClient): Promise<SimplesSegregacaoManual | null>;
  /** O `SourceDocument` existe no mesmo escopo? (o extrato anexado ao histórico). */
  /**
   * SD ativo (deletedAt null) do escopo com o `sourceType` do consumidor (BE-INCR-SOURCE-DOCUMENT-UPLOAD item 6 e F-SD-3 a):
   * retirado, de outra unidade ou de outra proveniência = false.
   */
  sourceDocumentExists(scope: AccountingScope, id: string, sourceType: string, tx?: Prisma.TransactionClient): Promise<boolean>;

  createParceria(scope: AccountingScope, data: ParceriaData, tx?: Prisma.TransactionClient): Promise<SalaoParceriaContrato>;
  updateParceria(scope: AccountingScope, id: string, data: Partial<ParceriaData>, tx?: Prisma.TransactionClient): Promise<SalaoParceriaContrato>;
  softDeleteParceria(scope: AccountingScope, id: string, tx?: Prisma.TransactionClient): Promise<void>;
  /** Não removido, no escopo. */
  findParceria(scope: AccountingScope, id: string, tx?: Prisma.TransactionClient): Promise<SalaoParceriaContrato | null>;
  listParcerias(scope: AccountingScope, tx?: Prisma.TransactionClient): Promise<SalaoParceriaContrato[]>;
  /** X14 PR-3 — o contrato que a linha do subrazão referencia, mesmo removido depois (a venda já aconteceu). */
  findParceriaMesmoRemovida(scope: AccountingScope, ids: readonly string[], tx?: Prisma.TransactionClient): Promise<SalaoParceriaContrato[]>;
  /** X14 PR-3 — histórico e Σ dos `updatedAt` para o gate dentro da tx (o cálculo mudou desde que foi feito?). */
  findHistoricoTx(scope: AccountingScope, competencias: readonly string[], tx: Prisma.TransactionClient): Promise<SimplesHistoricoMensal[]>;
  /** Contratos não removidos do profissional na unidade (o serviço filtra vigência e homologação). */
  findParceriasDoProfissional(scope: AccountingScope, profissionalContactId: string, tx?: Prisma.TransactionClient): Promise<SalaoParceriaContrato[]>;
  runTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T>;
}
