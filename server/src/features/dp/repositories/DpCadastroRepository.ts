import prisma from '../../../lib/prisma';
import type { DpCargo, DpConvencaoColetiva, DpConvencaoParametro, DpJornada, DpLotacao, DpSindicato, Prisma } from 'generated/prisma';
import type { DpListQuery } from '../dtos/DpCadastrosDto';
import type {
  DpCargoData,
  DpConvencaoData,
  DpConvencaoParametroData,
  DpJornadaData,
  DpLinhas,
  DpLotacaoData,
  DpSindicatoData,
  DpParametroCctComSindicato,
  DpUsoDaConvencao,
  IDpCadastroRepository,
} from './IDpCadastroRepository';

type Tx = Prisma.TransactionClient;
const vivo = { deletedAt: null };
const morto = () => ({ deletedAt: new Date() });

/** Busca por texto (item 0.1). No SQLite o LIKE ignora caixa só em ASCII: "joao" não acha "João". */
const busca = <C extends string>(q: string | undefined, campos: C[]) =>
  q === undefined ? {} : { OR: campos.map((c) => ({ [c]: { contains: q } })) };
/** O recorte da página, igual em toda lista do DP. */
export const recorte = ({ page, limit }: DpListQuery) => ({ skip: (page - 1) * limit, take: limit });

/** Prisma-backed cadastros de estrutura do DP (BE-INCR-DP-F0-F1 PR-3, itens 28–33). Soft-delete. */
export class DpCadastroRepository implements IDpCadastroRepository {
  private db(tx?: Tx) {
    return tx ?? prisma;
  }

  // ── lotação ──
  public async listLotacoes(ownerUserId: string, query: DpListQuery): Promise<DpLinhas<DpLotacao>> {
    const where = { userId: ownerUserId, ...vivo, ...busca(query.q, ['codigo', 'descricao']) };
    const [items, total] = await prisma.$transaction([
      prisma.dpLotacao.findMany({ where, orderBy: [{ codigo: 'asc' }, { id: 'asc' }], ...recorte(query) }),
      prisma.dpLotacao.count({ where }),
    ]);
    return { items, total };
  }
  public async findLotacao(ownerUserId: string, id: string, tx?: Tx): Promise<DpLotacao | null> {
    return this.db(tx).dpLotacao.findFirst({ where: { id, userId: ownerUserId, ...vivo } });
  }
  public async findLotacaoPorCodigo(ownerUserId: string, codigo: string, tx: Tx): Promise<DpLotacao | null> {
    return tx.dpLotacao.findFirst({ where: { userId: ownerUserId, codigo, ...vivo } });
  }
  public async createLotacao(ownerUserId: string, data: DpLotacaoData, tx: Tx): Promise<DpLotacao> {
    return tx.dpLotacao.create({ data: { userId: ownerUserId, ...data } });
  }
  public async updateLotacao(id: string, data: Partial<DpLotacaoData>, tx: Tx): Promise<DpLotacao> {
    return tx.dpLotacao.update({ where: { id }, data });
  }
  public async deleteLotacao(id: string, tx: Tx): Promise<DpLotacao> {
    return tx.dpLotacao.update({ where: { id }, data: morto() });
  }

  // ── cargo ──
  public async listCargos(ownerUserId: string, query: DpListQuery): Promise<DpLinhas<DpCargo>> {
    const where = { userId: ownerUserId, ...vivo, ...busca(query.q, ['nome', 'cbo']) };
    const [items, total] = await prisma.$transaction([
      prisma.dpCargo.findMany({ where, orderBy: [{ nome: 'asc' }, { id: 'asc' }], ...recorte(query) }),
      prisma.dpCargo.count({ where }),
    ]);
    return { items, total };
  }
  public async findCargo(ownerUserId: string, id: string, tx?: Tx): Promise<DpCargo | null> {
    return this.db(tx).dpCargo.findFirst({ where: { id, userId: ownerUserId, ...vivo } });
  }
  public async createCargo(ownerUserId: string, data: DpCargoData, tx: Tx): Promise<DpCargo> {
    return tx.dpCargo.create({ data: { userId: ownerUserId, ...data } });
  }
  public async updateCargo(id: string, data: Partial<DpCargoData>, tx: Tx): Promise<DpCargo> {
    return tx.dpCargo.update({ where: { id }, data });
  }
  public async deleteCargo(id: string, tx: Tx): Promise<DpCargo> {
    return tx.dpCargo.update({ where: { id }, data: morto() });
  }

  // ── jornada ──
  public async listJornadas(ownerUserId: string, query: DpListQuery): Promise<DpLinhas<DpJornada>> {
    const where = { userId: ownerUserId, ...vivo, ...busca(query.q, ['nome']) };
    const [items, total] = await prisma.$transaction([
      prisma.dpJornada.findMany({ where, orderBy: [{ nome: 'asc' }, { id: 'asc' }], ...recorte(query) }),
      prisma.dpJornada.count({ where }),
    ]);
    return { items, total };
  }
  public async findJornada(ownerUserId: string, id: string, tx?: Tx): Promise<DpJornada | null> {
    return this.db(tx).dpJornada.findFirst({ where: { id, userId: ownerUserId, ...vivo } });
  }
  public async createJornada(ownerUserId: string, data: DpJornadaData, tx: Tx): Promise<DpJornada> {
    return tx.dpJornada.create({ data: { userId: ownerUserId, ...data } });
  }
  public async updateJornada(id: string, data: Partial<DpJornadaData>, tx: Tx): Promise<DpJornada> {
    return tx.dpJornada.update({ where: { id }, data });
  }
  public async deleteJornada(id: string, tx: Tx): Promise<DpJornada> {
    return tx.dpJornada.update({ where: { id }, data: morto() });
  }
  public async jornadaEmUso(jornadaId: string, tx: Tx): Promise<boolean> {
    return (await tx.dpVinculoVersao.count({ where: { jornadaId } })) > 0;
  }

  // ── sindicato ──
  public async listSindicatos(ownerUserId: string, query: DpListQuery): Promise<DpLinhas<DpSindicato>> {
    const where = { userId: ownerUserId, ...vivo, ...busca(query.q, ['nome', 'cnpj']) };
    const [items, total] = await prisma.$transaction([
      prisma.dpSindicato.findMany({ where, orderBy: [{ nome: 'asc' }, { id: 'asc' }], ...recorte(query) }),
      prisma.dpSindicato.count({ where }),
    ]);
    return { items, total };
  }
  public async findSindicato(ownerUserId: string, id: string, tx?: Tx): Promise<DpSindicato | null> {
    return this.db(tx).dpSindicato.findFirst({ where: { id, userId: ownerUserId, ...vivo } });
  }
  public async findSindicatoPorCnpj(ownerUserId: string, cnpj: string, tx: Tx): Promise<DpSindicato | null> {
    return tx.dpSindicato.findFirst({ where: { userId: ownerUserId, cnpj, ...vivo } });
  }
  public async createSindicato(ownerUserId: string, data: DpSindicatoData, tx: Tx): Promise<DpSindicato> {
    return tx.dpSindicato.create({ data: { userId: ownerUserId, ...data } });
  }
  public async updateSindicato(id: string, data: Partial<DpSindicatoData>, tx: Tx): Promise<DpSindicato> {
    return tx.dpSindicato.update({ where: { id }, data });
  }
  public async deleteSindicato(id: string, tx: Tx): Promise<DpSindicato> {
    return tx.dpSindicato.update({ where: { id }, data: morto() });
  }

  // ── convenção ──
  public async listConvencoes(ownerUserId: string, query: DpListQuery): Promise<DpLinhas<DpConvencaoColetiva>> {
    const where = { userId: ownerUserId, ...vivo, ...busca(query.q, ['identificacao']) };
    const [items, total] = await prisma.$transaction([
      prisma.dpConvencaoColetiva.findMany({ where, orderBy: [{ vigenteDesde: 'desc' }, { id: 'asc' }], ...recorte(query) }),
      prisma.dpConvencaoColetiva.count({ where }),
    ]);
    return { items, total };
  }
  public async findConvencao(ownerUserId: string, id: string, tx?: Tx): Promise<DpConvencaoColetiva | null> {
    return this.db(tx).dpConvencaoColetiva.findFirst({ where: { id, userId: ownerUserId, ...vivo } });
  }
  public async createConvencao(ownerUserId: string, data: DpConvencaoData, tx: Tx): Promise<DpConvencaoColetiva> {
    return tx.dpConvencaoColetiva.create({ data: { userId: ownerUserId, ...data } });
  }
  public async updateConvencao(id: string, data: Partial<Omit<DpConvencaoData, 'sindicatoId'>>, tx: Tx): Promise<DpConvencaoColetiva> {
    return tx.dpConvencaoColetiva.update({ where: { id }, data });
  }
  public async deleteConvencao(id: string, tx: Tx): Promise<DpConvencaoColetiva> {
    return tx.dpConvencaoColetiva.update({ where: { id }, data: morto() });
  }
  public async listUsosDaConvencao(ownerUserId: string, convencaoId: string, tx: Tx): Promise<DpUsoDaConvencao[]> {
    const args = { where: { userId: ownerUserId, convencaoId, ...vivo }, select: { id: true, vigenteDesde: true, vigenteAte: true } };
    return [...(await tx.dpEstabelecimentoConvencao.findMany(args)), ...(await tx.dpRepisCertificado.findMany(args))];
  }

  // ── parâmetro da convenção ──
  public async listParametros(convencaoId: string, tx?: Tx): Promise<DpConvencaoParametro[]> {
    return this.db(tx).dpConvencaoParametro.findMany({
      where: { convencaoId, ...vivo },
      orderBy: [{ chave: 'asc' }, { discriminador: 'asc' }, { vigenteDesde: 'asc' }],
    });
  }
  public async findParametro(convencaoId: string, id: string, tx?: Tx): Promise<DpConvencaoParametro | null> {
    return this.db(tx).dpConvencaoParametro.findFirst({ where: { id, convencaoId, ...vivo } });
  }
  public async createParametro(convencaoId: string, data: DpConvencaoParametroData, tx: Tx): Promise<DpConvencaoParametro> {
    return tx.dpConvencaoParametro.create({ data: { convencaoId, ...data } });
  }
  public async updateParametro(
    id: string,
    data: Partial<Omit<DpConvencaoParametroData, 'chave' | 'discriminador' | 'regime'>>,
    tx: Tx,
  ): Promise<DpConvencaoParametro> {
    return tx.dpConvencaoParametro.update({ where: { id }, data });
  }
  public async deleteParametro(id: string, tx: Tx): Promise<DpConvencaoParametro> {
    return tx.dpConvencaoParametro.update({ where: { id }, data: morto() });
  }

  public async listParametrosCctNoPeriodo(ownerUserId: string, sindicatoIds: readonly string[], de: string, ate: string, tx?: Tx): Promise<DpParametroCctComSindicato[]> {
    if (sindicatoIds.length === 0) return [];
    const toca = { vigenteDesde: { lte: ate }, OR: [{ vigenteAte: null }, { vigenteAte: { gte: de } }] };
    return this.db(tx).dpConvencaoParametro.findMany({
      where: { ...vivo, ...toca, regime: 'GERAL', convencao: { userId: ownerUserId, sindicatoId: { in: [...sindicatoIds] }, ...vivo, ...toca } },
      include: { convencao: { select: { sindicatoId: true } } },
      orderBy: { id: 'asc' },
    });
  }

  public async runTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return prisma.$transaction(fn);
  }
}
