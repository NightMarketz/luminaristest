import prisma from '../../../lib/prisma';
import type { DpEstabelecimentoConvencao, DpRepisCertificado, Prisma } from 'generated/prisma';
import type { DpListQuery } from '../dtos/DpCadastrosDto';
import { recorte } from './DpCadastroRepository';
import type { DpLinhas } from './IDpCadastroRepository';
import type {
  DpEstabelecimentoConvencaoData,
  DpRepisCertificadoData,
  IDpConvencaoEstabelecimentoRepository,
} from './IDpConvencaoEstabelecimentoRepository';

type Tx = Prisma.TransactionClient;
const vivo = { deletedAt: null };
const morto = () => ({ deletedAt: new Date() });

/** Prisma-backed (BE-INCR-DP-CONVENCAO PR-1). Soft-delete. */
export class DpConvencaoEstabelecimentoRepository implements IDpConvencaoEstabelecimentoRepository {
  private db(tx?: Tx) {
    return tx ?? prisma;
  }

  // ── convenção do estabelecimento ──
  public async listApontamentos(ownerUserId: string, unitId: string, query: DpListQuery): Promise<DpLinhas<DpEstabelecimentoConvencao>> {
    const where = { userId: ownerUserId, unitId, ...vivo, ...(query.q === undefined ? {} : { convencao: { identificacao: { contains: query.q } } }) };
    const [items, total] = await prisma.$transaction([
      prisma.dpEstabelecimentoConvencao.findMany({ where, orderBy: [{ vigenteDesde: 'desc' }, { id: 'asc' }], ...recorte(query) }),
      prisma.dpEstabelecimentoConvencao.count({ where }),
    ]);
    return { items, total };
  }
  public async findApontamento(ownerUserId: string, unitId: string, id: string, tx?: Tx): Promise<DpEstabelecimentoConvencao | null> {
    return this.db(tx).dpEstabelecimentoConvencao.findFirst({ where: { id, userId: ownerUserId, unitId, ...vivo } });
  }
  public async listApontamentosDoDono(ownerUserId: string, tx?: Tx): Promise<DpEstabelecimentoConvencao[]> {
    return this.db(tx).dpEstabelecimentoConvencao.findMany({ where: { userId: ownerUserId, ...vivo }, orderBy: { id: 'asc' } });
  }
  public async createApontamento(ownerUserId: string, data: DpEstabelecimentoConvencaoData, tx: Tx): Promise<DpEstabelecimentoConvencao> {
    return tx.dpEstabelecimentoConvencao.create({ data: { userId: ownerUserId, ...data } });
  }
  public async updateApontamento(
    id: string,
    data: Partial<Pick<DpEstabelecimentoConvencaoData, 'vigenteDesde' | 'vigenteAte' | 'fonte'>>,
    tx: Tx,
  ): Promise<DpEstabelecimentoConvencao> {
    return tx.dpEstabelecimentoConvencao.update({ where: { id }, data });
  }
  public async deleteApontamento(id: string, tx: Tx): Promise<DpEstabelecimentoConvencao> {
    return tx.dpEstabelecimentoConvencao.update({ where: { id }, data: morto() });
  }

  // ── certificado REPIS ──
  public async listCertificados(ownerUserId: string, unitId: string, query: DpListQuery): Promise<DpLinhas<DpRepisCertificado>> {
    const where = { userId: ownerUserId, unitId, ...vivo, ...(query.q === undefined ? {} : { identificacao: { contains: query.q } }) };
    const [items, total] = await prisma.$transaction([
      prisma.dpRepisCertificado.findMany({ where, orderBy: [{ vigenteDesde: 'desc' }, { id: 'asc' }], ...recorte(query) }),
      prisma.dpRepisCertificado.count({ where }),
    ]);
    return { items, total };
  }
  public async findCertificado(ownerUserId: string, unitId: string, id: string, tx?: Tx): Promise<DpRepisCertificado | null> {
    return this.db(tx).dpRepisCertificado.findFirst({ where: { id, userId: ownerUserId, unitId, ...vivo } });
  }
  public async listCertificadosDaUnidade(ownerUserId: string, unitId: string, tx: Tx): Promise<DpRepisCertificado[]> {
    return tx.dpRepisCertificado.findMany({ where: { userId: ownerUserId, unitId, ...vivo }, orderBy: { id: 'asc' } });
  }
  public async createCertificado(ownerUserId: string, data: DpRepisCertificadoData, tx: Tx): Promise<DpRepisCertificado> {
    return tx.dpRepisCertificado.create({ data: { userId: ownerUserId, ...data } });
  }
  public async updateCertificado(
    id: string,
    data: Partial<Omit<DpRepisCertificadoData, 'unitId' | 'convencaoId' | 'tipo'>>,
    tx: Tx,
  ): Promise<DpRepisCertificado> {
    return tx.dpRepisCertificado.update({ where: { id }, data });
  }
  public async deleteCertificado(id: string, tx: Tx): Promise<DpRepisCertificado> {
    return tx.dpRepisCertificado.update({ where: { id }, data: morto() });
  }

  public async runTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return prisma.$transaction(fn);
  }
}
