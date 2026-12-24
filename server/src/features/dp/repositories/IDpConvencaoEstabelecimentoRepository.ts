import type { DpEstabelecimentoConvencao, DpRepisCertificado, Prisma } from 'generated/prisma';
import type { DpListQuery } from '../dtos/DpCadastrosDto';
import type { DpLinhas } from './IDpCadastroRepository';

type Tx = Prisma.TransactionClient;

export type DpEstabelecimentoConvencaoData = Pick<
  DpEstabelecimentoConvencao,
  'unitId' | 'convencaoId' | 'motivoNenhuma' | 'vigenteDesde' | 'vigenteAte' | 'fonte'
>;
export type DpRepisCertificadoData = Omit<DpRepisCertificado, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'deletedAt'>;

/**
 * BE-INCR-DP-CONVENCAO PR-1 — convenção do estabelecimento e certificado REPIS. Posse por `userId` (dono) e `unitId`;
 * linha viva = `deletedAt: null`; apagar é soft-delete.
 */
export interface IDpConvencaoEstabelecimentoRepository {
  listApontamentos(ownerUserId: string, unitId: string, query: DpListQuery): Promise<DpLinhas<DpEstabelecimentoConvencao>>;
  findApontamento(ownerUserId: string, unitId: string, id: string, tx?: Tx): Promise<DpEstabelecimentoConvencao | null>;
  /** Todos os vivos do dono, de todas as unidades: a trava de mesmo CNPJ olha as outras. */
  listApontamentosDoDono(ownerUserId: string, tx?: Tx): Promise<DpEstabelecimentoConvencao[]>;
  createApontamento(ownerUserId: string, data: DpEstabelecimentoConvencaoData, tx: Tx): Promise<DpEstabelecimentoConvencao>;
  updateApontamento(id: string, data: Partial<Pick<DpEstabelecimentoConvencaoData, 'vigenteDesde' | 'vigenteAte' | 'fonte'>>, tx: Tx): Promise<DpEstabelecimentoConvencao>;
  deleteApontamento(id: string, tx: Tx): Promise<DpEstabelecimentoConvencao>;

  listCertificados(ownerUserId: string, unitId: string, query: DpListQuery): Promise<DpLinhas<DpRepisCertificado>>;
  findCertificado(ownerUserId: string, unitId: string, id: string, tx?: Tx): Promise<DpRepisCertificado | null>;
  listCertificadosDaUnidade(ownerUserId: string, unitId: string, tx: Tx): Promise<DpRepisCertificado[]>;
  createCertificado(ownerUserId: string, data: DpRepisCertificadoData, tx: Tx): Promise<DpRepisCertificado>;
  updateCertificado(id: string, data: Partial<Omit<DpRepisCertificadoData, 'unitId' | 'convencaoId' | 'tipo'>>, tx: Tx): Promise<DpRepisCertificado>;
  deleteCertificado(id: string, tx: Tx): Promise<DpRepisCertificado>;
  runTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
}
