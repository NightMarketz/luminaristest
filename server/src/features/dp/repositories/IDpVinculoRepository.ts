import type { DpCargo, DpJornada, DpLotacao, DpSindicato, DpTrabalhador, DpVinculo, DpVinculoVersao, Prisma } from 'generated/prisma';
import type { DpListQuery, DpVinculoListQuery } from '../dtos/DpCadastrosDto';
import type { DpLinhas } from './IDpCadastroRepository';

type Tx = Prisma.TransactionClient;

export interface DpTrabalhadorData {
  cpf: string;
  nome: string;
  nascimento: string;
  pcd: boolean;
  employeeRef: string | null;
  partnerId: string | null;
}
export interface DpVinculoData {
  trabalhadorId: string;
  unitId: string;
  matricula: string;
  categoria: string;
  dataInicio: string;
  dataTermino: string | null;
}
export interface DpVersaoData {
  vigenteDesde: string;
  vigenteAte: string | null;
  lotacaoId: string;
  cargoId: string | null;
  jornadaId: string | null;
  sindicatoId: string | null;
  salarioCents: bigint;
  unidadeSalario: string;
}

export type DpVersaoResolvida = DpVinculoVersao & {
  lotacao: DpLotacao;
  cargo: DpCargo | null;
  jornada: DpJornada | null;
  sindicato: DpSindicato | null;
};
/** FE-INCR-DP PR-0 item 0.2 — a linha da lista, com o nome do trabalhador. */
export type DpVinculoComNome = DpVinculo & { trabalhador: { nome: string } };
/** Item 47 — vínculo com todas as versões e os cadastros que cada uma referencia. */
export type DpVinculoCompleto = DpVinculo & { versoes: DpVersaoResolvida[] };
/** Item 27 — o vínculo completo e o trabalhador dele (o snapshot lê só a idade e o `pcd`, nunca nome nem CPF). */
export type DpVinculoSnapshotFonte = DpVinculoCompleto & { trabalhador: DpTrabalhador };

/**
 * Trabalhador, vínculo e versões do DP (itens 37–48). Tudo por instância (`userId` = dono); linha viva = `deletedAt: null`;
 * apagar trabalhador e vínculo é soft-delete. A versão não tem `userId` nem `deletedAt`: a posse vem do vínculo, que o
 * serviço resolve antes, e a correção é no lugar (F-DP-8 → b).
 */
export interface IDpVinculoRepository {
  /** Busca por nome ou por matrícula de vínculo vivo; nunca por CPF. */
  listTrabalhadores(ownerUserId: string, query: DpListQuery): Promise<DpLinhas<DpTrabalhador>>;
  /** Item 38 (D-6) em lote: quais dos `employeeRef` ainda são linha viva de `employees` do dono. */
  employeeRefsVivos(ownerUserId: string, refs: string[]): Promise<Set<string>>;
  findTrabalhador(ownerUserId: string, id: string, tx?: Tx): Promise<DpTrabalhador | null>;
  findTrabalhadorPorCpf(ownerUserId: string, cpf: string, tx: Tx): Promise<DpTrabalhador | null>;
  createTrabalhador(ownerUserId: string, createdById: string, data: DpTrabalhadorData, tx: Tx): Promise<DpTrabalhador>;
  updateTrabalhador(id: string, data: Partial<DpTrabalhadorData>, tx: Tx): Promise<DpTrabalhador>;
  deleteTrabalhador(id: string, tx: Tx): Promise<DpTrabalhador>;
  /** Item 48 — vínculos vivos do trabalhador. */
  countVinculosVivos(trabalhadorId: string, tx: Tx): Promise<number>;

  listVinculos(ownerUserId: string, query: DpVinculoListQuery): Promise<DpLinhas<DpVinculoComNome>>;
  findVinculo(ownerUserId: string, id: string, tx?: Tx): Promise<DpVinculo | null>;
  findVinculoCompleto(ownerUserId: string, id: string, tx?: Tx): Promise<DpVinculoCompleto | null>;
  findVinculoPorMatricula(ownerUserId: string, matricula: string, tx: Tx): Promise<DpVinculo | null>;
  createVinculo(ownerUserId: string, data: DpVinculoData, tx: Tx): Promise<DpVinculo>;
  deleteVinculo(id: string, tx: Tx): Promise<DpVinculo>;

  listVersoes(vinculoId: string, tx?: Tx): Promise<DpVinculoVersao[]>;
  findVersao(vinculoId: string, id: string, tx: Tx): Promise<DpVinculoVersao | null>;
  createVersao(vinculoId: string, data: DpVersaoData, tx: Tx): Promise<DpVinculoVersao>;
  updateVersao(id: string, data: Partial<DpVersaoData>, tx: Tx): Promise<DpVinculoVersao>;

  /** BE-INCR-DP-F2 item 27 (PR-3) — leitura em lote do snapshot: o que toca o período `de`..`ate` (date-only, inclusivo). */
  listVinculosCompletosNoPeriodo(ownerUserId: string, de: string, ate: string, tx?: Tx): Promise<DpVinculoSnapshotFonte[]>;
  runTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
}
