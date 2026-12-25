import { DreIncompletaError, ForbiddenError, NotFoundError, ValidationError } from '../../../../../lib/errors';
import { Prisma } from 'generated/prisma';
import type { LalurEntry, LalurParteBAccount, LalurParteBMovement } from 'generated/prisma';
import {
  LALUR_ENTRY_ARCHIVED,
  LALUR_ENTRY_CREATED,
  LALUR_ENTRY_UPDATED,
  LALUR_MOVEMENT_ARCHIVED,
  LALUR_MOVEMENT_CREATED,
  LALUR_MOVEMENT_UPDATED,
  LALUR_PARTE_B_ARCHIVED,
  LALUR_PARTE_B_CLOSED,
  LALUR_PARTE_B_CREATED,
  LALUR_PARTE_B_REOPENED,
  LALUR_PARTE_B_UPDATED,
  LALUR_QUARTERS,
  LALUR_SYSTEM_PREJUIZO_HISTORICO,
  LALUR_TRIBUTOS,
  LIVRO_TRIBUTO,
  ECF_L12_CATALOG,
  TRIBUTO_LIVRO,
  TRIBUTO_PREJUIZO_COD_PB_RFB,
  TRIBUTO_PREJUIZO_INDICADOR,
  findLinha,
  findParteBPadrao,
  isLalurMes,
  isParteALivro,
  isPrejuizoIndicador,
  linhasDoLivro,
  periodoBounds,
  periodoDaForma,
  periodosParteB,
  vigenteNoAno,
  type LalurForma,
  type LalurLivro,
  type LalurPeriodo,
  type LalurQuarter,
  type LalurTributo,
} from '../models/Lalur.model';
import { refineLalurLine, refineLalurMovement } from '../dtos/LalurDto';
import type {
  ArchiveLalurInput,
  CreateLalurEntryInput,
  LalurCatalogQueryInput,
  CreateLalurParteBAccountInput,
  CreateLalurParteBMovementInput,
  LalurParteBBalancesQueryInput,
  LalurParteBPeriodInput,
  ListLalurEntriesQueryInput,
  ListLalurParteBMovementsQueryInput,
  ListLalurParteBQueryInput,
  UpdateLalurEntryInput,
  UpdateLalurParteBAccountInput,
  UpdateLalurParteBMovementInput,
} from '../dtos/LalurDto';
import type { ILalurRepository, LalurClosingWithBalances, LalurEntryWithRelations, LalurMovementWithRelations } from '../repositories/ILalurRepository';
import type { IAccountRepository } from '../../../repositories/IAccountRepository';
import type { ICompanyFiscalProfileRepository } from '../../../repositories/ICompanyFiscalProfileRepository';
import { formaEfetiva } from '../../../services/CompanyFiscalProfileService';
import type { IAccountingPolicy } from '../../../policies/IAccountingPolicy';
import type { AuditService } from '../../../../platform/public/audit';
import type { AccountingReportService } from '../../../services/AccountingReportService';
import type { AccountingScope } from '../../../../platform/public/accountingScope.types';
import { accountingScopeWhere } from '../../../../platform/public/accountingScope';
import { natureToCodNat } from '../../../services/SpedGenerationService';
import { quarterWindows } from '../../../services/SpedEcfGenerationService';
import {
  balancesSha256,
  chainYear,
  computeQuarter,
  signed,
  toMagnitude,
  type ParteAMove,
  type ParteBMove,
  type QuarterBalance,
} from './lalurParteBBalances';
import { z } from 'zod';
import { BLOCO_F_CODIGOS, BLOCO_F_CONTAS, blocoFMoves, type BlocoFCodigo, type BlocoFConta } from '../models/lalurBlocoF';
import type { FixedAssetParteBRow, IFixedAssetReader } from './IFixedAssetReader';

/** O que o serviço lê do razão para derivar o PF/BC (D-P3.3) — só `incomeStatement`. */
export type LalurReportReader = Pick<AccountingReportService, 'incomeStatement' | 'accountAggregates'>;

/** Diagnóstico materializado × recomputado (BRIEF 3C §2.4). Valores em string (BigInt seguro no JSON). */
export interface LalurParteBBalancesDiagnostic {
  year: number;
  periods: Array<{
    quarter: LalurPeriodo;
    closed: boolean;
    closedAt?: string;
    accounts: Array<{
      parteBId: string;
      codCtaB: string;
      codTributo: string;
      materialized?: BalanceView;
      recomputed: BalanceView;
      divergent: boolean;
    }>;
  }>;
  divergences: Array<{ quarter: LalurPeriodo; codCtaB: string; codTributo: string; field: string; materialized: string; recomputed: string }>;
  /**
   * X4-14 (BRIEF 3C item 14, EMENDA §2.4 2026-09-15): ajuste da Parte A com relação contábil (indRelacao
   * 2|3) cujo `valorCents` não iguala nenhum dos 4 agregados K155/K355 da conta no trimestre E que não cita
   * lançamento (M312/M362 ausente) — `REGRA_REGISTRO_M312_OBRIGATORIO` (p.253). AVISO, nunca 400: a igualdade
   * exata só o PVA fecha. Valores em string (BigInt seguro).
   */
  warnings: Array<{
    code: 'M312_MISSING_FOR_PARTIAL_ADJUSTMENT';
    quarter: LalurPeriodo;
    livro: string;
    codigo: string;
    entryId: string;
    accountCode: string;
    valorCents: string;
    aggregates: { sumDebitCents: string; sumCreditCents: string; saldoPeriodoCents: string; saldoFinalCents: string };
    message: string;
  }>;
}
export interface BalanceView { sdIni: string; vlA: string; vlB: string; sdFim: string }

const view = (b: QuarterBalance): BalanceView => ({ sdIni: String(b.sdIni), vlA: String(b.vlA), vlB: String(b.vlB), sdFim: String(b.sdFim) });
const BALANCE_FIELDS = ['sdIni', 'vlA', 'vlB', 'sdFim'] as const;
const qIndex = (q: string) => (LALUR_QUARTERS as readonly string[]).indexOf(q);

/** O que o e-Lalur lê do perfil da empresa no ano (X7 Fase B, BRIEF B item 12): forma efetiva e início de atividade. */
export type LalurProfileReader = Pick<ICompanyFiscalProfileRepository, 'findByYear'>;
interface FormaDoAno {
  forma: LalurForma;
  inicioAtividadeEm: string | null;
}

/** Rename-on-key at archive (D-M2): frees the @@unique so the same code can be re-registered. */
export const deletedLalurCodigo = (id: string, codigo: string) => `deleted:${id}:${codigo}`;
export const deletedLalurCodCtaB = (id: string, codCtaB: string) => `deleted:${id}:${codCtaB}`;

/**
 * FIX-MENSAGENS-ID-INTERNO lote 3 (F-MSG-2 a1; dono, chat, 05/11). Rótulos das mensagens: o ajuste é o que a tela mostra (livro + código +
 * período); o lançamento contábil é nº + data + descrição ("sem número" no rascunho). O cuid nunca entra.
 */
export const describeAjuste = (e: { livro: string; codigo: string; quarter: string; year: number }) =>
  `ajuste '${e.codigo}' (${e.livro}, ${e.quarter}/${e.year})`;
const describeLancamento = (j: { entryNumber: number | null; date: Date; description: string }) => {
  const dmy = `${String(j.date.getUTCDate()).padStart(2, '0')}/${String(j.date.getUTCMonth() + 1).padStart(2, '0')}/${j.date.getUTCFullYear()}`;
  return `${j.entryNumber === null ? 'lançamento sem número' : `lançamento nº ${j.entryNumber}`} de ${dmy} — ${j.description}`;
};

/** One row of GET /lalur/catalog (FE-INCR-LALUR §2.2): a linha E do livro, or a PARTEB_PADRAO code. */
export type LalurCatalogRow =
  | { codigo: string; descricao: string; tipo: 'E'; tipoLanc?: 'A' | 'E' | 'P' | 'L'; vigencia: { de: string | null; ate: string | null } }
  | { codigo: string; descricao: string; tributo: 'I' | 'C' | 'A' };

/** Accent/case-insensitive substring match for the `q` filter (the sheet spells "Provisões"; the user types "provisoes"). */
const norm = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * LalurService — e-Lalur / e-Lacs adjustment store (BE-INCR-SPED-ECF-FASE3B item 11, Fork 4→(b);
 * ADR EMENDA 2026-09-11 (2ª) D-M1..D-M5). FIRST-CLASS PRISMA: an adjustment is a LEGAL invariant of the
 * IRPJ/CSLL base, never DynamicTable. Pure catalog CRUD over two aggregates — it NEVER posts to the
 * ledger; the ECF generator (`SpedEcfRealGenerationService`) READS `findEntriesForYear` and serializes.
 *
 * What the service proves that the DTO cannot (depends on the catalog fixture, item 9 — every refusal
 * is a 400 carrying the code and the reason, never a silent drop; classe FAIL-1 do PR #66):
 *  - `codigo` exists in the sheet of `livro` (M300A/M350A/N500/N620/N630A/N660/N670);
 *  - the row is an ENTRY line (`tipo = E`) — CNA/CA/R are computed/labels by the PVA (Fork 3→a);
 *  - the row is in force for `year` (DT_INI ≤ year ≤ DT_FIM);
 *  - REGRA_IND_RELACAO (p.247, literal): TIPO_LANCAMENTO = P ⇒ IND_RELACAO = 1;
 *  - parteBId → live LalurParteBAccount in scope whose tributo matches the livro (M305 ⇒ 'I', M355 ⇒
 *    'C' — REGRA_PARTE_B_PARTE_A, p.237/p.250); accountId → live Account in scope (M310.COD_CTA ∈
 *    J050, p.252). Cross-scope ids are NotFoundError (tenancy, item 11).
 *  - M010.COD_PB_RFB exists in PARTEB_PADRAO for the tributo (REGRA_M010_COD_PB_RFB_TRIBUTO, p.237).
 * Every state change emits an AuditEvent in the SAME tx (T8) — payloads are ids/codes/cents only
 * (`histLancamento` is free text and never enters the hash-chained trail).
 */
export class LalurService {
  constructor(
    private readonly repo: ILalurRepository,
    private readonly accountRepo: IAccountRepository,
    private readonly auditService: AuditService,
    private readonly policy: IAccountingPolicy,
    /** DRE YTD closing-exclusive — resultado do trimestre para a base do PF/BC (Fork F-3C-2 a, D-P3.3). */
    private readonly reports: LalurReportReader,
    /** X7 Fase B (item 12): forma do ano (período × forma, períodos da Parte B, continuidade) e início de atividade. */
    private readonly profiles: LalurProfileReader,
    /** C8 emenda 3.2 (E15, execution-plan A6): só a leitura do imobilizado que o Bloco F precisa — nunca o serviço inteiro. */
    private readonly fixedAssets: IFixedAssetReader,
  ) {}

  // ── Período × forma (X7 Fase B, BRIEF B item 12) ─────────────────────────
  /**
   * Forma do e-Lalur no ano: `ANUAL` só com a forma EFETIVA do perfil do ano = `ANUAL`; senão `TRIMESTRAL` — inclusive
   * sem perfil cadastrado, que é o e-Lalur de antes da Fase B (decisão do dono, 05/10 — lacuna 1 do PR-2).
   */
  private async formaDoAno(scope: AccountingScope, year: number, tx?: Prisma.TransactionClient): Promise<FormaDoAno> {
    const p = await this.profiles.findByYear(scope, year, tx);
    return {
      forma: p && formaEfetiva(p.regime, p.formaApuracaoIrpjCsll) === 'ANUAL' ? 'ANUAL' : 'TRIMESTRAL',
      inicioAtividadeEm: p?.inicioAtividadeEm ?? null,
    };
  }

  /**
   * Item 12 — gate do período contra o perfil do ano, DENTRO da tx do write (a forma muda até a trava):
   *  - `T0x` só em `TRIMESTRAL`, `A00..A12` só em `ANUAL`;
   *  - `A0m` com m antes do mês de início de atividade no ano ⇒ 400 (decisão do dono, 05/10 — lacuna 3 do PR-2: a
   *    apuração recusa o mês fora de atividade, e a janela do período em curso ficaria invertida).
   */
  private async assertPeriodoDoAno(scope: AccountingScope, year: number, periodo: string, tx: Prisma.TransactionClient): Promise<FormaDoAno> {
    const f = await this.formaDoAno(scope, year, tx);
    if (!periodoDaForma(periodo, f.forma)) {
      throw new ValidationError(
        `Período ${periodo} não pertence à forma ${f.forma} de ${year}: T01..T04 só na forma trimestral, A00..A12 só na anual (perfil fiscal da empresa do ano; X7 BRIEF B item 12).`,
      );
    }
    if (isLalurMes(periodo) && f.inicioAtividadeEm?.startsWith(`${year}-`) && Number(periodo.slice(1)) < Number(f.inicioAtividadeEm.slice(5, 7))) {
      throw new ValidationError(
        `Período ${periodo}/${year} é anterior ao início de atividade (${f.inicioAtividadeEm}): o período em curso começa no mês de início (IN RFB 1.700/2017 art. 49 I; X7 BRIEF B item 12).`,
      );
    }
    return f;
  }

  /** Item 12 — livros do Bloco N por período (Manual da ECF pp.47–48): N620/N660 só em `A01..A12`; N630/N670 nunca neles. */
  public static assertLivroNoPeriodo(livro: LalurLivro, periodo: string): void {
    if ((livro === 'n620' || livro === 'n660') && !isLalurMes(periodo)) {
      throw new ValidationError(`Livro '${livro}' só existe nos meses A01..A12 da forma anual (Manual da ECF pp.47–48); em ${periodo}, use n630/n670.`);
    }
    if ((livro === 'n630' || livro === 'n670') && isLalurMes(periodo)) {
      throw new ValidationError(`Livro '${livro}' só existe em T01..T04 e A00 (Manual da ECF pp.47–48); em ${periodo}, use n620/n660.`);
    }
  }

  /** Item 12 (teste 26 a): no balancete não cabe registro na Parte B (IN RFB 1.700 art. 50 II; invariante 7 do ADR). */
  public static assertSemParteBNoBalancete(periodo: string): void {
    if (isLalurMes(periodo)) {
      throw new ValidationError(
        `Movimento da Parte B em ${periodo} não é permitido: no balancete de suspensão/redução os ajustes ficam só na Parte A, sem registro na Parte B (IN RFB 1.700/2017 art. 50 II) — a Parte B se move no A00.`,
      );
    }
  }

  // ── Catalog gate (item 9) ────────────────────────────────────────────────
  /** Resolves (livro, codigo, year) against the fixture; throws 400 with code + reason. */
  public static resolveLinha(livro: LalurLivro, codigo: string, year: number) {
    const row = findLinha(livro, codigo);
    if (!row) {
      throw new ValidationError(`Código '${codigo}' não existe na tabela dinâmica do livro '${livro}' (Leiaute 12).`);
    }
    if (row.tipo !== 'E') {
      throw new ValidationError(
        `Código '${codigo}' (${row.descricao}) é linha ${row.tipo} — calculada/rótulo do PVA, não é entrada (livro '${livro}').`,
      );
    }
    if (!vigenteNoAno(row, year)) {
      throw new ValidationError(
        `Código '${codigo}' (${row.descricao}) não vigora em ${year} (DT_INI ${row.dtIni ?? '—'}, DT_FIM ${row.dtFim ?? '—'}).`,
      );
    }
    return row;
  }

  /**
   * GET /lalur/catalog (FE-INCR-LALUR, Fork F-FE-1→a) — the fixture as the FE sees it, with EXACTLY the
   * write path's predicates, so the combobox never offers a code POST would refuse nor hides one it would
   * accept: a livro row is listed iff it is what `findLinha` resolves for its code (first occurrence of a
   * duplicated code — `ECF_L12_CODIGOS_DUPLICADOS`) AND `resolveLinha` would accept it (`tipo = E`,
   * `vigenteNoAno(year)`); a PARTEB_PADRAO row is listed iff `assertCodPbRfb` would accept it (tributo
   * `A` matches both; NO vigência — the write path applies none). Global catalog: no tenancy, policy only.
   */
  catalog(scope: AccountingScope, params: LalurCatalogQueryInput): { rows: LalurCatalogRow[] } {
    if (!this.policy.canReadLalur(scope)) throw new ForbiddenError('Você não tem permissão para ler o e-Lalur.');
    let rows: LalurCatalogRow[];
    if (params.aba === 'PARTEB_PADRAO') {
      rows = ECF_L12_CATALOG.abas.PARTEB_PADRAO.filter(
        (r) => !params.tributo || r.tributo === 'A' || r.tributo === params.tributo,
      ).map((r) => ({ codigo: r.codigo, descricao: r.descricao, tributo: r.tributo }));
    } else {
      const livro = params.livro as LalurLivro;
      const year = params.year as number; // the DTO refine makes it required with livro
      rows = [];
      for (const r of linhasDoLivro(livro)) {
        if (findLinha(livro, r.codigo) !== r || r.tipo !== 'E' || !vigenteNoAno(r, year)) continue;
        rows.push({
          codigo: r.codigo,
          descricao: r.descricao,
          tipo: 'E',
          ...(r.tipoLanc && r.tipoLanc !== 'R' ? { tipoLanc: r.tipoLanc } : {}),
          vigencia: { de: r.dtIni, ate: r.dtFim },
        });
      }
    }
    if (params.q) {
      const q = norm(params.q);
      rows = rows.filter((r) => norm(r.codigo).includes(q) || norm(r.descricao).includes(q));
    }
    return { rows };
  }

  /**
   * Refs da linha — chamado DENTRO da tx do create/update (BRIEF 3C item 16: a checagem pré-tx deixava a
   * janela archive×create aberta; re-ler a conta da Parte B e a Account na mesma `runTransaction` fecha —
   * memória `authoritative-gate-inside-tx`).
   */
  private async validateLineRefs(
    scope: AccountingScope,
    line: { livro: LalurLivro; codigo: string; year: number; indRelacao: string | null; parteBId: string | null; accountId: string | null },
    tx?: Prisma.TransactionClient,
    /** Rótulo do ajuste quando o id da conta NÃO veio do corpo (PATCH sem o campo: é o do ajuste já gravado, interno). */
    dono?: { parteB?: string; account?: string },
  ): Promise<void> {
    const row = LalurService.resolveLinha(line.livro, line.codigo, line.year);
    if (!isParteALivro(line.livro)) return;
    // REGRA_IND_RELACAO (p.247, VERIFICADO): compensação de prejuízo relaciona-se só com a Parte B.
    if (row.tipoLanc === 'P' && line.indRelacao !== '1') {
      throw new ValidationError(
        `Código '${line.codigo}' é compensação de prejuízo (TIPO_LANCAMENTO=P): indRelacao tem de ser 1 (Manual p.247, REGRA_IND_RELACAO).`,
      );
    }
    if (line.parteBId) {
      const parteB = await this.repo.findParteBById(scope, line.parteBId, tx);
      if (!parteB || parteB.deletedAt) throw new NotFoundError(dono?.parteB ? `Conta da Parte B do ${dono.parteB} não foi encontrada.` : `Conta da Parte B '${line.parteBId}' não foi encontrada.`);
      const expected = LIVRO_TRIBUTO[line.livro];
      if (parteB.codTributo !== expected) {
        throw new ValidationError(
          `Conta da Parte B '${parteB.codCtaB}' é do tributo ${parteB.codTributo}; o livro '${line.livro}' exige ${expected} (Manual p.237, REGRA_PARTE_B_PARTE_A).`,
        );
      }
    }
    if (line.accountId) {
      const account = await this.accountRepo.findById(scope, line.accountId, tx);
      if (!account) throw new NotFoundError(dono?.account ? `Conta contábil do ${dono.account} não foi encontrada.` : `Conta contábil '${line.accountId}' não foi encontrada.`);
      // BRIEF 3C item 18: a regra do sinal do M310 (p.246) só define COD_NAT 1,2,3 (patrimonial) e 4
      // (resultado); natureza fora do domínio vira '09' e seria tratada como patrimonial em silêncio.
      const codNat = natureToCodNat(account.nature);
      if (!['01', '02', '03', '04'].includes(codNat)) {
        throw new ValidationError(
          `Conta contábil '${account.code}' tem natureza '${account.nature}' (COD_NAT ${codNat}) fora do domínio 01..04 da regra de sinal do M310/M360 (Manual p.246).`,
        );
      }
    }
  }

  /**
   * M312/M362 (Fork F-3C-3 a, D-P3.4): cada `journalEntryId` existe no escopo, está POSTADO (`entryNumber`
   * não-nulo — NUM_LCTO é Obrig.=Sim, p.254; nulo em Draft/PendingApproval) e sua data cai na janela do
   * trimestre do ajuste. Reversed permanece elegível (lançamento e estorno estão ambos no I200). X7 Fase B (item 12):
   * a janela é `periodoBounds` — em `A0m`, o período em curso (01/01 ou início de atividade → fim de m).
   */
  private async validateJournalLinks(
    scope: AccountingScope,
    ids: string[],
    year: number,
    quarter: string,
    inicioAtividadeEm: string | null,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    if (ids.length === 0) return;
    const found = await this.repo.findJournalEntriesForLinks(scope, ids, tx);
    const byId = new Map(found.map((j) => [j.id, j]));
    const w = periodoBounds(year, quarter as LalurPeriodo, inicioAtividadeEm);
    for (const id of ids) {
      const j = byId.get(id);
      if (!j) throw new NotFoundError(`Lançamento contábil '${id}' não foi encontrado.`);
      if (j.entryNumber === null) {
        throw new ValidationError(`O ${describeLancamento(j)} ainda não foi postado (sem NUM_LCTO) — só lançamentos postados entram no M312/M362 (Manual p.254).`);
      }
      if (j.date < w.from || j.date > w.to) {
        throw new ValidationError(`O ${describeLancamento(j)} está fora do período ${quarter}/${year} do ajuste (M312: lançamentos do período do M030, p.254).`);
      }
    }
  }

  /**
   * BRIEF 3C item 13 (INFERIDO): a compensação (`P`) não pode exceder o saldo da conta da Parte B no período.
   * Roda DEPOIS do write, dentro da tx (o recompute enxerga a linha nova; lançar aqui desfaz o write).
   */
  private async assertCompensacaoCabe(scope: AccountingScope, year: number, quarter: string, parteBId: string, tx: Prisma.TransactionClient): Promise<void> {
    if (isLalurMes(quarter)) {
      // X7 Fase B (item 12, teste 26 g): a Parte B não se move até o A00 (IN RFB 1.700 art. 50 II), então o teto da
      // compensação no balancete é o saldo da conta no INÍCIO do ano. Cada balancete recalcula do zero (art. 50 I): só
      // as linhas P do próprio A0m contam, e os meses não somam (decisão do dono, 05/10 — lacuna 4 do PR-2). Sem este
      // ramo, `rec.get('A0m')` é undefined e a checagem passaria em silêncio.
      const accounts = await this.accountsOfYear(scope, year, tx);
      const opening = await this.openingBalances(scope, year, accounts, tx);
      const movesP: ParteAMove[] = (await this.repo.findEntriesForYear(scope, year, tx))
        .filter((e) => e.quarter === quarter && e.parteBId === parteBId && isParteALivro(e.livro) && findLinha(e.livro, e.codigo)?.tipoLanc === 'P')
        .map((e) => ({ parteBId, tipoLanc: 'P', valorCents: e.valorCents }));
      const b = computeQuarter([parteBId], opening, movesP, []).get(parteBId)!;
      if (b.sdFim < 0n) {
        const acc = await this.repo.findParteBById(scope, parteBId, tx);
        throw new ValidationError(
          `Compensação excede o saldo da conta da Parte B '${acc?.codCtaB ?? parteBId}' no início de ${year} (${quarter}/${year}): saldo ficaria ${toMagnitude(b.sdFim).cents} C — no balancete a Parte B não se move até o A00 (IN RFB 1.700 art. 50 II; X7 BRIEF B item 12).`,
        );
      }
      return;
    }
    const rec = await this.recomputeYear(scope, year, tx);
    const b = rec.get(quarter as LalurPeriodo)?.get(parteBId);
    if (b && b.sdFim < 0n) {
      const acc = await this.repo.findParteBById(scope, parteBId, tx);
      throw new ValidationError(
        `Compensação excede o saldo da conta da Parte B '${acc?.codCtaB ?? parteBId}' em ${quarter}/${year}: saldo final ficaria ${toMagnitude(b.sdFim).cents} C (BRIEF 3C item 13 — prejuízo acumulado insuficiente).`,
      );
    }
  }

  // ── Entries ──────────────────────────────────────────────────────────────
  async listEntries(scope: AccountingScope, params: ListLalurEntriesQueryInput): Promise<LalurEntry[]> {
    if (!this.policy.canReadLalur(scope)) throw new ForbiddenError('Você não tem permissão para ler o e-Lalur.');
    return this.repo.findManyEntries(scope, {
      year: params.year,
      quarter: params.quarter,
      livro: params.livro,
      includeArchived: params.includeArchived,
    });
  }

  async getEntry(scope: AccountingScope, id: string): Promise<LalurEntry> {
    if (!this.policy.canReadLalur(scope)) throw new ForbiddenError('Você não tem permissão para ler o e-Lalur.');
    const entry = await this.repo.findEntryById(scope, id);
    if (!entry) throw new NotFoundError(`Ajuste '${id}' não foi encontrado.`);
    return entry;
  }

  async createEntry(scope: AccountingScope, dto: CreateLalurEntryInput): Promise<LalurEntry> {
    if (!this.policy.canManageLalur(scope)) throw new ForbiddenError('Você não tem permissão para gerir o e-Lalur.');
    const line = {
      livro: dto.livro,
      codigo: dto.codigo,
      year: dto.year,
      indRelacao: dto.indRelacao ?? null,
      parteBId: dto.parteBId ?? null,
      accountId: dto.accountId ?? null,
    };
    LalurService.assertLivroNoPeriodo(dto.livro, dto.quarter);
    LalurService.resolveLinha(dto.livro, dto.codigo, dto.year); // catálogo: fora da tx (fixture, não estado)
    const { userId, unitId } = accountingScopeWhere(scope);
    try {
      return await this.repo.runTransaction(async (tx) => {
        const { inicioAtividadeEm } = await this.assertPeriodoDoAno(scope, dto.year, dto.quarter, tx); // X7 item 12, em-tx
        await this.validateLineRefs(scope, line, tx); // item 16: refs re-lidas DENTRO da tx
        await this.validateJournalLinks(scope, dto.journalEntryIds ?? [], dto.year, dto.quarter, inicioAtividadeEm, tx);
        const created = await this.repo.createEntry(
          {
            userId,
            unitId,
            year: dto.year,
            quarter: dto.quarter,
            livro: dto.livro,
            codigo: dto.codigo,
            valorCents: BigInt(dto.valorCents),
            indRelacao: line.indRelacao,
            histLancamento: dto.histLancamento ?? null,
            parteBId: line.parteBId,
            accountId: line.accountId,
            createdById: scope.actorUserId,
          },
          tx,
        );
        if (dto.processos) await this.repo.replaceEntryProcesses(created.id, dto.processos, tx);
        if (dto.journalEntryIds) await this.repo.replaceEntryJournalLinks(created.id, dto.journalEntryIds, tx);
        if (line.parteBId && findLinha(dto.livro, dto.codigo)?.tipoLanc === 'P') {
          await this.assertCompensacaoCabe(scope, dto.year, dto.quarter, line.parteBId, tx);
        }
        await this.auditService.append(tx, scope, {
          actorUserId: scope.actorUserId,
          eventType: LALUR_ENTRY_CREATED,
          targetType: 'lalur_entry',
          targetId: created.id,
          payload: this.entryPayload(created),
        });
        return created;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ValidationError(
          `Já existe um ajuste com o código '${dto.codigo}' em ${dto.livro}/${dto.quarter}/${dto.year} (uma linha por código por período — Manual p.244).`,
        );
      }
      throw error;
    }
  }

  async updateEntry(scope: AccountingScope, id: string, dto: UpdateLalurEntryInput): Promise<LalurEntry> {
    if (!this.policy.canManageLalur(scope)) throw new ForbiddenError('Você não tem permissão para gerir o e-Lalur.');
    const existing = await this.repo.findEntryById(scope, id);
    if (!existing || existing.deletedAt) throw new NotFoundError(`Ajuste '${id}' não foi encontrado.`);
    // Bloco F (C8 emenda 3.2; review D1/D2): a linha system tem o M305 nos links — mudar valor/relação/conta/M312 pela API
    // descasaria M300 × M305 × M500. Mesma regra do PF/BC system (Fork F-3C-2 a): só archive; o próximo fechamento recria.
    const camposDerivados = [dto.valorCents, dto.indRelacao, dto.parteBId, dto.accountId, dto.journalEntryIds];
    if (existing.origem === 'system' && (BLOCO_F_CODIGOS as readonly string[]).includes(existing.codigo) && camposDerivados.some((v) => v !== undefined)) {
      throw new ValidationError('Linha do Bloco F derivada pelo fechamento não aceita alteração de valor, relação, conta ou lançamentos — arquive-a; o próximo fechamento a recria (C8 emenda 3.2, E17).');
    }

    // Merge + full re-validation with the SAME conditionals as create (REGRA_RELACAO_INEXISTENTE / D-M3).
    const merged = {
      livro: existing.livro as LalurLivro,
      codigo: existing.codigo,
      year: existing.year,
      valorCents: dto.valorCents ?? Number(existing.valorCents),
      indRelacao: dto.indRelacao ?? existing.indRelacao ?? undefined,
      parteBId: dto.parteBId === undefined ? existing.parteBId ?? undefined : dto.parteBId ?? undefined,
      accountId: dto.accountId === undefined ? existing.accountId ?? undefined : dto.accountId ?? undefined,
      histLancamento:
        dto.histLancamento === undefined ? existing.histLancamento ?? undefined : dto.histLancamento ?? undefined,
    };
    const check = z
      .object({})
      .passthrough()
      .superRefine((_, ctx) => refineLalurLine({ ...merged, journalEntryIds: dto.journalEntryIds, processos: dto.processos }, ctx))
      .safeParse({});
    if (!check.success) throw new ValidationError(check.error.issues.map((i) => i.message).join(' '));
    LalurService.resolveLinha(merged.livro, merged.codigo, merged.year);
    const refs = {
      livro: merged.livro,
      codigo: merged.codigo,
      year: merged.year,
      indRelacao: merged.indRelacao ?? null,
      parteBId: merged.parteBId ?? null,
      accountId: merged.accountId ?? null,
    };

    return this.repo.runTransaction(async (tx) => {
      const { inicioAtividadeEm } = await this.assertPeriodoDoAno(scope, existing.year, existing.quarter, tx); // X7 item 12
      await this.validateLineRefs(scope, refs, tx, {
        parteB: dto.parteBId === undefined ? describeAjuste(existing) : undefined,
        account: dto.accountId === undefined ? describeAjuste(existing) : undefined,
      }); // item 16
      await this.validateJournalLinks(scope, dto.journalEntryIds ?? [], existing.year, existing.quarter, inicioAtividadeEm, tx);
      const updated = await this.repo.updateEntry(
        scope,
        id,
        {
          valorCents: BigInt(merged.valorCents),
          indRelacao: merged.indRelacao ?? null,
          histLancamento: merged.histLancamento ?? null,
          parteB: merged.parteBId ? { connect: { id: merged.parteBId } } : { disconnect: true },
          account: merged.accountId ? { connect: { id: merged.accountId } } : { disconnect: true },
        },
        tx,
      );
      if (dto.processos) await this.repo.replaceEntryProcesses(id, dto.processos, tx);
      if (dto.journalEntryIds) await this.repo.replaceEntryJournalLinks(id, dto.journalEntryIds, tx);
      if (merged.parteBId && findLinha(merged.livro, merged.codigo)?.tipoLanc === 'P') {
        await this.assertCompensacaoCabe(scope, existing.year, existing.quarter, merged.parteBId, tx);
      }
      await this.auditService.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: LALUR_ENTRY_UPDATED,
        targetType: 'lalur_entry',
        targetId: updated.id,
        payload: this.entryPayload(updated),
      });
      return updated;
    });
  }

  async archiveEntry(scope: AccountingScope, id: string, _dto: ArchiveLalurInput): Promise<LalurEntry> {
    if (!this.policy.canManageLalur(scope)) throw new ForbiddenError('Você não tem permissão para gerir o e-Lalur.');
    const entry = await this.repo.findEntryById(scope, id);
    if (!entry) throw new NotFoundError(`Ajuste '${id}' não foi encontrado.`);
    if (entry.deletedAt) return entry; // idempotent
    return this.repo.runTransaction(async (tx) => {
      const archived = await this.repo.updateEntry(
        scope,
        id,
        { deletedAt: new Date(), codigo: deletedLalurCodigo(id, entry.codigo) }, // D-M2 rename-on-key
        tx,
      );
      await this.auditService.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: LALUR_ENTRY_ARCHIVED,
        targetType: 'lalur_entry',
        targetId: id,
        payload: { entryId: id, livro: entry.livro, codigo: entry.codigo, quarter: entry.quarter, year: String(entry.year) },
      });
      return archived;
    });
  }

  private entryPayload(e: LalurEntry): Record<string, unknown> {
    return {
      entryId: e.id,
      livro: e.livro,
      codigo: e.codigo,
      quarter: e.quarter,
      year: String(e.year),
      valorCents: e.valorCents,
      indRelacao: e.indRelacao,
      parteBId: e.parteBId,
      accountId: e.accountId,
    };
  }

  // ── Parte B (M010) ───────────────────────────────────────────────────────
  private assertCodPbRfb(codPbRfb: string, codTributo: string): void {
    const padrao = findParteBPadrao(codPbRfb);
    if (!padrao || (padrao.tributo !== 'A' && padrao.tributo !== codTributo)) {
      throw new ValidationError(
        `COD_PB_RFB '${codPbRfb}' não existe na tabela padrão da Parte B para o tributo ${codTributo} (Manual p.237, REGRA_M010_COD_PB_RFB_TRIBUTO).`,
      );
    }
  }

  async listParteB(scope: AccountingScope, params: ListLalurParteBQueryInput): Promise<LalurParteBAccount[]> {
    if (!this.policy.canReadLalur(scope)) throw new ForbiddenError('Você não tem permissão para ler o e-Lalur.');
    return this.repo.findManyParteB(scope, { codTributo: params.codTributo, includeArchived: params.includeArchived });
  }

  async createParteB(scope: AccountingScope, dto: CreateLalurParteBAccountInput): Promise<LalurParteBAccount> {
    if (!this.policy.canManageLalur(scope)) throw new ForbiddenError('Você não tem permissão para gerir o e-Lalur.');
    this.assertCodPbRfb(dto.codPbRfb, dto.codTributo);
    const { userId, unitId } = accountingScopeWhere(scope);
    try {
      return await this.repo.runTransaction(async (tx) => {
        const created = await this.repo.createParteB(
          {
            userId,
            unitId,
            codCtaB: dto.codCtaB,
            descricao: dto.descricao,
            dtCriacao: new Date(`${dto.dtCriacao}T00:00:00.000Z`),
            codPbRfb: dto.codPbRfb,
            dtLimite: dto.dtLimite ? new Date(`${dto.dtLimite}T00:00:00.000Z`) : null,
            codTributo: dto.codTributo,
            saldoIniCents: BigInt(dto.saldoIniCents),
            indSaldoIni: dto.indSaldoIni,
            cnpjSitEsp: dto.cnpjSitEsp ?? null,
            createdById: scope.actorUserId,
          },
          tx,
        );
        await this.auditService.append(tx, scope, {
          actorUserId: scope.actorUserId,
          eventType: LALUR_PARTE_B_CREATED,
          targetType: 'lalur_parte_b_account',
          targetId: created.id,
          payload: this.parteBPayload(created),
        });
        return created;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ValidationError(
          `Já existe uma conta da Parte B com o código '${dto.codCtaB}' para o tributo ${dto.codTributo} (chave M010 = COD_CTA_B + COD_TRIBUTO, Manual p.237).`,
        );
      }
      throw error;
    }
  }

  async updateParteB(scope: AccountingScope, id: string, dto: UpdateLalurParteBAccountInput): Promise<LalurParteBAccount> {
    if (!this.policy.canManageLalur(scope)) throw new ForbiddenError('Você não tem permissão para gerir o e-Lalur.');
    const existing = await this.repo.findParteBById(scope, id);
    if (!existing || existing.deletedAt) throw new NotFoundError(`Conta da Parte B '${id}' não foi encontrada.`);
    if (dto.codPbRfb !== undefined) this.assertCodPbRfb(dto.codPbRfb, existing.codTributo);
    return this.repo.runTransaction(async (tx) => {
      const updated = await this.repo.updateParteB(
        scope,
        id,
        {
          ...(dto.descricao !== undefined ? { descricao: dto.descricao } : {}),
          ...(dto.dtCriacao !== undefined ? { dtCriacao: new Date(`${dto.dtCriacao}T00:00:00.000Z`) } : {}),
          ...(dto.codPbRfb !== undefined ? { codPbRfb: dto.codPbRfb } : {}),
          ...(dto.dtLimite !== undefined ? { dtLimite: dto.dtLimite ? new Date(`${dto.dtLimite}T00:00:00.000Z`) : null } : {}),
          ...(dto.saldoIniCents !== undefined ? { saldoIniCents: BigInt(dto.saldoIniCents) } : {}),
          ...(dto.indSaldoIni !== undefined ? { indSaldoIni: dto.indSaldoIni } : {}),
          ...(dto.cnpjSitEsp !== undefined ? { cnpjSitEsp: dto.cnpjSitEsp } : {}),
        },
        tx,
      );
      await this.auditService.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: LALUR_PARTE_B_UPDATED,
        targetType: 'lalur_parte_b_account',
        targetId: updated.id,
        payload: this.parteBPayload(updated),
      });
      return updated;
    });
  }

  async archiveParteB(scope: AccountingScope, id: string, _dto: ArchiveLalurInput): Promise<LalurParteBAccount> {
    if (!this.policy.canManageLalur(scope)) throw new ForbiddenError('Você não tem permissão para gerir o e-Lalur.');
    const account = await this.repo.findParteBById(scope, id);
    if (!account) throw new NotFoundError(`Conta da Parte B '${id}' não foi encontrada.`);
    if (account.deletedAt) return account; // idempotent
    return this.repo.runTransaction(async (tx) => {
      // Clean removal order, DENTRO da tx (BRIEF 3C item 16): uma linha da Parte A ou um M410 vivos
      // apontando para cá emitiriam M305/M410 para uma conta morta.
      const live = await this.repo.countLiveEntriesByParteB(scope, id, tx);
      if (live > 0) throw new ValidationError('Arquive os ajustes relacionados antes de arquivar a conta da Parte B.');
      const movs = await this.repo.countLiveMovementsByParteB(scope, id, tx);
      if (movs > 0) throw new ValidationError('Arquive os movimentos da Parte B (M410) relacionados antes de arquivar a conta.');
      const archived = await this.repo.updateParteB(
        scope,
        id,
        { deletedAt: new Date(), codCtaB: deletedLalurCodCtaB(id, account.codCtaB) }, // D-M2 rename-on-key
        tx,
      );
      await this.auditService.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: LALUR_PARTE_B_ARCHIVED,
        targetType: 'lalur_parte_b_account',
        targetId: id,
        payload: { parteBId: id, codCtaB: account.codCtaB, codTributo: account.codTributo },
      });
      return archived;
    });
  }

  private parteBPayload(a: LalurParteBAccount): Record<string, unknown> {
    return {
      parteBId: a.id,
      codCtaB: a.codCtaB,
      codTributo: a.codTributo,
      codPbRfb: a.codPbRfb,
      saldoIniCents: a.saldoIniCents,
      indSaldoIni: a.indSaldoIni,
    };
  }

  // ═══ ECF Fase 3C — Parte B: M410 (ADR EMENDA 2026-09-12, 3ª) ═══════════════════════════════

  /** Contrapartida viva, mesmo escopo e MESMO tributo (REGRA_MESMO_TRIBUTO, p.269). */
  private async validateContrapartida(scope: AccountingScope, conta: LalurParteBAccount, contrapartidaId: string, tx: Prisma.TransactionClient): Promise<void> {
    const ctp = await this.repo.findParteBById(scope, contrapartidaId, tx);
    if (!ctp || ctp.deletedAt) throw new NotFoundError(`Conta da Parte B (contrapartida) '${contrapartidaId}' não foi encontrada.`);
    if (ctp.codTributo !== conta.codTributo) {
      throw new ValidationError(
        `Contrapartida '${ctp.codCtaB}' é do tributo ${ctp.codTributo}; a conta '${conta.codCtaB}' é ${conta.codTributo} — as duas têm de ser do mesmo tributo (Manual p.269, REGRA_MESMO_TRIBUTO).`,
      );
    }
  }

  async listMovements(scope: AccountingScope, params: ListLalurParteBMovementsQueryInput): Promise<LalurParteBMovement[]> {
    if (!this.policy.canReadLalur(scope)) throw new ForbiddenError('Você não tem permissão para ler o e-Lalur.');
    return this.repo.findManyMovements(scope, { year: params.year, quarter: params.quarter, parteBId: params.parteBId, includeArchived: params.includeArchived });
  }

  async createMovement(scope: AccountingScope, dto: CreateLalurParteBMovementInput): Promise<LalurParteBMovement> {
    if (!this.policy.canManageLalur(scope)) throw new ForbiddenError('Você não tem permissão para gerir o e-Lalur.');
    const { userId, unitId } = accountingScopeWhere(scope);
    LalurService.assertSemParteBNoBalancete(dto.quarter);
    return this.repo.runTransaction(async (tx) => {
      await this.assertPeriodoDoAno(scope, dto.year, dto.quarter, tx); // X7 item 12, em-tx
      const conta = await this.repo.findParteBById(scope, dto.parteBId, tx);
      if (!conta || conta.deletedAt) throw new NotFoundError(`Conta da Parte B '${dto.parteBId}' não foi encontrada.`);
      if (dto.contrapartidaId) await this.validateContrapartida(scope, conta, dto.contrapartidaId, tx);
      const created = await this.repo.createMovement(
        {
          userId,
          unitId,
          parteBId: conta.id,
          year: dto.year,
          quarter: dto.quarter,
          codTributo: conta.codTributo, // DERIVADO — nunca input (D-P2)
          valorCents: BigInt(dto.valorCents),
          indicador: dto.indicador,
          contrapartidaId: dto.contrapartidaId ?? null,
          historico: dto.historico,
          indLanAnt: dto.indLanAnt,
          origem: 'user',
          createdById: scope.actorUserId,
        },
        tx,
      );
      if (dto.processos) await this.repo.replaceMovementProcesses(created.id, dto.processos, tx);
      await this.auditService.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: LALUR_MOVEMENT_CREATED,
        targetType: 'lalur_parte_b_movement',
        targetId: created.id,
        payload: this.movementPayload(created),
      });
      return created;
    });
  }

  async updateMovement(scope: AccountingScope, id: string, dto: UpdateLalurParteBMovementInput): Promise<LalurParteBMovement> {
    if (!this.policy.canManageLalur(scope)) throw new ForbiddenError('Você não tem permissão para gerir o e-Lalur.');
    const existing = await this.repo.findMovementById(scope, id);
    if (!existing || existing.deletedAt) throw new NotFoundError(`Movimento da Parte B '${id}' não foi encontrado.`);
    if (existing.origem === 'system' && (dto.valorCents !== undefined || dto.indicador !== undefined)) {
      throw new ValidationError('Movimento PF/BC derivado pelo fechamento não aceita alteração de valor/indicador — arquive-o; o próximo fechamento o recria (Fork F-3C-2 a).');
    }
    const merged = {
      indicador: dto.indicador ?? existing.indicador,
      contrapartidaId: dto.contrapartidaId === undefined ? existing.contrapartidaId : dto.contrapartidaId,
      valorCents: dto.valorCents ?? Number(existing.valorCents),
      historico: dto.historico ?? existing.historico,
      indLanAnt: dto.indLanAnt ?? existing.indLanAnt,
    };
    const check = z.object({}).passthrough().superRefine((_, ctx) => refineLalurMovement(merged, ctx)).safeParse({});
    if (!check.success) throw new ValidationError(check.error.issues.map((i) => i.message).join(' '));
    LalurService.assertSemParteBNoBalancete(existing.quarter);
    return this.repo.runTransaction(async (tx) => {
      await this.assertPeriodoDoAno(scope, existing.year, existing.quarter, tx); // X7 item 12
      const conta = await this.repo.findParteBById(scope, existing.parteBId, tx);
      if (!conta || conta.deletedAt) throw new NotFoundError(`A conta do movimento da Parte B '${existing.historico}' (${existing.quarter}/${existing.year}) não foi encontrada.`);
      if (merged.contrapartidaId) await this.validateContrapartida(scope, conta, merged.contrapartidaId, tx);
      const updated = await this.repo.updateMovement(
        scope,
        id,
        {
          indicador: merged.indicador,
          valorCents: BigInt(merged.valorCents),
          historico: merged.historico,
          indLanAnt: merged.indLanAnt,
          contrapartida: merged.contrapartidaId ? { connect: { id: merged.contrapartidaId } } : { disconnect: true },
        },
        tx,
      );
      if (dto.processos) await this.repo.replaceMovementProcesses(id, dto.processos, tx);
      await this.auditService.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: LALUR_MOVEMENT_UPDATED,
        targetType: 'lalur_parte_b_movement',
        targetId: id,
        payload: this.movementPayload(updated),
      });
      return updated;
    });
  }

  async archiveMovement(scope: AccountingScope, id: string, _dto: ArchiveLalurInput): Promise<LalurParteBMovement> {
    if (!this.policy.canManageLalur(scope)) throw new ForbiddenError('Você não tem permissão para gerir o e-Lalur.');
    const mv = await this.repo.findMovementById(scope, id);
    if (!mv) throw new NotFoundError(`Movimento da Parte B '${id}' não foi encontrado.`);
    if (mv.deletedAt) return mv; // idempotent
    return this.repo.runTransaction(async (tx) => {
      const archived = await this.repo.updateMovement(scope, id, { deletedAt: new Date() }, tx); // sem chave: sem rename-on-key
      await this.auditService.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: LALUR_MOVEMENT_ARCHIVED,
        targetType: 'lalur_parte_b_movement',
        targetId: id,
        payload: this.movementPayload(mv),
      });
      return archived;
    });
  }

  /** ids/período/indicador/valor — `historico` é texto livre e NUNCA entra na trilha (item 4 do BRIEF). */
  private movementPayload(m: LalurParteBMovement): Record<string, unknown> {
    return {
      movementId: m.id,
      parteBId: m.parteBId,
      contrapartidaId: m.contrapartidaId,
      year: String(m.year),
      quarter: m.quarter,
      indicador: m.indicador,
      valorCents: m.valorCents,
      origem: m.origem,
    };
  }

  // ═══ ECF Fase 3C — fechamento trimestral da Parte B (Fork N-1 a, C1/C3) + M500 ═══════════════

  /** Contas do M010 do exercício: vivas e nascidas até 31/12 (REGRA_MENOR_IGUAL_DT_FIN, mesma regra da geração). */
  private async accountsOfYear(scope: AccountingScope, year: number, tx?: Prisma.TransactionClient): Promise<LalurParteBAccount[]> {
    const yearEnd = `${year}-12-31`;
    return (await this.repo.findManyParteB(scope, { includeArchived: false }, tx)).filter((a) => a.dtCriacao.toISOString().slice(0, 10) <= yearEnd);
  }

  /** Saldo de abertura da conta pela COLUNA (âncora), com REGRA_DT_AP_ZERO (p.237). */
  public static anchorOpening(a: LalurParteBAccount, year: number): bigint {
    const dtApLal = a.dtCriacao.toISOString().slice(0, 10);
    if (dtApLal >= `${year}-01-01`) {
      if (a.saldoIniCents !== 0n) {
        throw new ValidationError(
          `Conta da Parte B '${a.codCtaB}' (${a.codTributo}) foi criada em ${dtApLal}, dentro de ${year}: VL_SALDO_INI tem de ser 0 (Manual p.237, REGRA_DT_AP_ZERO).`,
        );
      }
      return 0n;
    }
    return signed(a.saldoIniCents, a.indSaldoIni);
  }

  /**
   * C3 — sdIni(N, 1º período) por conta: `balance(N−1, último período).sdFim` se ele estiver fechado; senão a coluna
   * (âncora). Guarda de continuidade: existe fechamento em exercício < N e o último período de N−1 NÃO está fechado
   * ⇒ 400. X7 Fase B (item 12): o último período de N−1 segue a forma de N−1 (`T04` ou `A00`), e a de N pode ser outra.
   */
  public async openingBalances(scope: AccountingScope, year: number, accounts: LalurParteBAccount[], tx?: Prisma.TransactionClient): Promise<Map<string, bigint>> {
    const formaAnt = (await this.formaDoAno(scope, year - 1, tx)).forma;
    const ultimo = periodosParteB(formaAnt).at(-1)!;
    const prev = await this.repo.findClosing(scope, year - 1, ultimo, tx);
    if (!prev && (await this.repo.existsClosingBefore(scope, year, tx))) {
      throw new ValidationError(
        formaAnt === 'ANUAL'
          ? `Feche o A00 de ${year - 1} antes de operar a Parte B de ${year}: o saldo inicial de ${year} é o saldo final de ${year - 1}/A00 (Manual p.271, REGRA_SALDOS_M010_E020).`
          : `Feche os quatro trimestres de ${year - 1} antes de operar a Parte B de ${year}: o saldo inicial de ${year} é o saldo final de ${year - 1}/T04 (Manual p.271, REGRA_SALDOS_M010_E020).`,
      );
    }
    const fromPrev = new Map(prev?.balances.map((b) => [b.parteBId, signed(b.sdFimCents, b.indSdFim)]) ?? []);
    return new Map(accounts.map((a) => [a.id, fromPrev.get(a.id) ?? LalurService.anchorOpening(a, year)]));
  }

  /**
   * Movimentos do exercício agrupados pelos períodos da Parte B (`T01..T04` ou `[A00]`), já na forma da aritmética
   * pura. Na forma anual, as linhas dos `A0m` ficam de fora: a Parte B não se move no balancete (IN RFB 1.700 art. 50 II).
   */
  private movesByQuarter(entries: LalurEntryWithRelations[], movements: LalurMovementWithRelations[], periods: readonly LalurPeriodo[]) {
    const out = new Map<LalurPeriodo, { movesA: ParteAMove[]; movesB: ParteBMove[] }>(periods.map((q) => [q, { movesA: [], movesB: [] }]));
    for (const e of entries) {
      const links = e.parteBLinks ?? [];
      if ((!e.parteBId && links.length === 0) || !isParteALivro(e.livro) || !out.has(e.quarter as LalurPeriodo)) continue;
      const row = findLinha(e.livro, e.codigo);
      if (!row?.tipoLanc || row.tipoLanc === 'R') throw new ValidationError(`O ${describeAjuste(e)} não tem TIPO_LANCAMENTO no catálogo.`);
      const movesA = out.get(e.quarter as LalurPeriodo)!.movesA;
      // Bloco F (E21b): a linha `system` leva o M305 nos links (um por conta), não no `parteBId`.
      if (links.length > 0) for (const l of links) movesA.push({ parteBId: l.parteBId, tipoLanc: row.tipoLanc, valorCents: l.valorCents });
      else movesA.push({ parteBId: e.parteBId!, tipoLanc: row.tipoLanc, valorCents: e.valorCents });
    }
    for (const m of movements) {
      out.get(m.quarter as LalurPeriodo)?.movesB.push({ parteBId: m.parteBId, contrapartidaId: m.contrapartidaId, indicador: m.indicador, valorCents: m.valorCents });
    }
    return out;
  }

  /**
   * Recompute encadeado do exercício inteiro a partir da abertura (C3) sobre o store ATUAL — o lado "recomputed" do
   * diagnóstico. X7 Fase B (item 12): itera os períodos da Parte B da forma do ano.
   */
  public async recomputeYear(scope: AccountingScope, year: number, tx?: Prisma.TransactionClient): Promise<Map<LalurPeriodo, Map<string, QuarterBalance>>> {
    const periods = periodosParteB((await this.formaDoAno(scope, year, tx)).forma);
    const accounts = await this.accountsOfYear(scope, year, tx);
    const opening = await this.openingBalances(scope, year, accounts, tx);
    const byQ = this.movesByQuarter(await this.repo.findEntriesForYear(scope, year, tx), await this.repo.findMovementsForYear(scope, year, tx), periods);
    return chainYear(
      accounts.map((a) => a.id),
      opening,
      periods.map((q) => ({ quarter: q, ...byQ.get(q)! })),
      periods,
    );
  }

  /**
   * Resultado contábil do trimestre (D-P3.3): DRE YTD closing-exclusive, fim T − fim T−1. Lido FORA da tx do
   * fechamento — o razão não é escrito por ela (D-P4) e o report service usa o client fora da tx.
   * BE-INCR-DRE-MAPEAMENTO item 19: qualquer das duas leituras `INVALID` recusa — a conta sem seção está fora do resultado.
   */
  private async resultadoDoTrimestre(scope: AccountingScope, year: number, quarter: LalurPeriodo): Promise<bigint> {
    const windows = quarterWindows(year);
    // X7 Fase B (item 12): o `A00` é o ano — o YTD em 31/12, sem período anterior a descontar.
    const qi = quarter === 'A00' ? 3 : qIndex(quarter);
    const resultadoAte = async (to: Date): Promise<bigint> => {
      const dre = await this.reports.incomeStatement(scope, to);
      if (dre.reportStatus === 'INVALID') throw new DreIncompletaError(to, dre.diagnostics.unmappedAccounts);
      return BigInt(dre.netResult.amountCents);
    };
    const ytd = await resultadoAte(windows[qi].to);
    const prev = qi === 0 || quarter === 'A00' ? 0n : await resultadoAte(windows[qi - 1].to);
    return ytd - prev;
  }

  /**
   * Base do tributo no trimestre (D-P3.3, INFERIDO — oráculo PVA 2P-4): resultado + Σ adições − Σ exclusões das
   * linhas vivas do livro do tributo no período. `P` e `L` não entram. `entries` vêm da MESMA leitura em-tx que
   * alimenta os saldos (review M4: base e vlA de um só snapshot).
   */
  public static baseDoTributo(resultado: bigint, quarter: LalurPeriodo, tributo: LalurTributo, entries: LalurEntryWithRelations[]): bigint {
    let base = resultado;
    const livro = TRIBUTO_LIVRO[tributo];
    for (const e of entries) {
      if (e.livro !== livro || e.quarter !== quarter) continue;
      const tipo = findLinha(livro, e.codigo)?.tipoLanc;
      if (tipo === 'A') base += e.valorCents;
      else if (tipo === 'E') base -= e.valorCents;
    }
    return base;
  }

  /**
   * Bloco F (C8 emenda 3.2, E15–E22; BRIEF-mãe itens 23-25) — diferença contábil × fiscal da depreciação/amortização do
   * período, em dobro (E16b: `lalur`/IRPJ e `lacs`/CSLL — IN 1.700 art. 124 § 4º, "e-Lalur e do e-Lacs").
   *  - E17 (F-EM-9 → d): só `LalurEntry` da Parte A `origem='system'`, M305 pelos links (E21b, F-EM-14 → a); NENHUM
   *    `LalurParteBMovement` — o saldo anda pelo M305, gravar M410 também contaria em dobro.
   *  - E18/E19 (F-EM-10 → b): conta por `codPbRfb` (1071/2210) + `codTributo`, como o PF/BC; a 3130 nunca é procurada.
   *  - E22 (F-EM-12 → a, = F-ENC-6 "mesma regra para toda linha derivada da Parte A"): linha do usuário no código que o
   *    sistema precisa escrever ⇒ 400.
   *  - Refechar substitui: as linhas `system` 86/161/91.01 do período são arquivadas (rename-on-key, D-M2) e regravadas.
   *  - E20: sem ativo do E15 (ou diferença 0) nada é gravado.
   */
  private async derivarBlocoF(scope: AccountingScope, year: number, periodo: LalurPeriodo, accounts: LalurParteBAccount[], tx: Prisma.TransactionClient): Promise<void> {
    const rows = await this.fixedAssets.listForParteB(scope, year, periodo, tx);
    const moves = rows.flatMap((r) => blocoFMoves(r));
    const doPeriodo = (await this.repo.findEntriesForYear(scope, year, tx)).filter((e) => e.quarter === periodo && isParteALivro(e.livro as LalurLivro));
    const ehBlocoF = (codigo: string) => (BLOCO_F_CODIGOS as readonly string[]).includes(codigo);
    for (const e of doPeriodo) {
      if (e.origem === 'system' && ehBlocoF(e.codigo)) await this.repo.updateEntry(scope, e.id, { deletedAt: new Date(), codigo: deletedLalurCodigo(e.id, e.codigo) }, tx);
    }
    if (moves.length === 0) return;

    const { userId, unitId } = accountingScopeWhere(scope);
    const rowById = new Map(rows.map((r) => [r.assetId, r]));
    for (const tributo of LALUR_TRIBUTOS) {
      const livro = TRIBUTO_LIVRO[tributo];
      const contaPb = new Map<BlocoFConta, LalurParteBAccount>();
      for (const conta of BLOCO_F_CONTAS) {
        if (!moves.some((m) => m.conta === conta)) continue;
        const targets = accounts.filter((a) => a.codTributo === tributo && a.codPbRfb === conta);
        const nome = tributo === 'I' ? 'IRPJ' : 'CSLL';
        if (targets.length === 0) {
          throw new ValidationError(
            `Diferença entre a depreciação contábil e a fiscal em ${periodo}/${year} e não há conta da Parte B com COD_PB_RFB ${conta} (${tributo}, ${nome}): cadastre-a antes de fechar ${periodo} (C8 emenda 3.2, E18).`,
          );
        }
        if (targets.length > 1) {
          throw new ValidationError(
            `Mais de uma conta da Parte B viva com COD_PB_RFB ${conta} para o tributo ${tributo} (${targets.map((a) => a.codCtaB).join(', ')}): a escolha da conta do Bloco F é ambígua — arquive as sobras e refeche (C8 emenda 3.2, E18; como o PF/BC, BRIEF 3C item 6).`,
          );
        }
        contaPb.set(conta, targets[0]);
      }
      for (const codigo of BLOCO_F_CODIGOS) {
        const doCodigo = moves.filter((m) => m.codigo === codigo);
        if (doCodigo.length === 0) continue;
        const manual = doPeriodo.find((e) => e.origem !== 'system' && e.livro === livro && e.codigo === codigo);
        if (manual) {
          throw new ValidationError(
            `Já existe um ajuste do usuário na linha ${codigo} do ${livro} em ${periodo}/${year}, e o fechamento precisa gravar a diferença de depreciação nessa linha: arquive o ajuste manual e refeche (C8 emenda 3.2, E22; F-EM-12 → a).`,
          );
        }
        const porConta = new Map<BlocoFConta, bigint>();
        for (const m of doCodigo) porConta.set(m.conta, (porConta.get(m.conta) ?? 0n) + m.valorCents);
        const valorCents = [...porConta.values()].reduce((a, b) => a + b, 0n);
        const relacao = LalurService.relacaoBlocoF(codigo, doCodigo.map((m) => rowById.get(m.assetId)!));
        const entry = await this.repo.createEntry(
          { userId, unitId, year, quarter: periodo, livro, codigo, valorCents, indRelacao: relacao.indRelacao, histLancamento: null, parteBId: null, accountId: relacao.accountId, createdById: scope.actorUserId, origem: 'system' },
          tx,
        );
        await this.repo.createEntryParteBLinks(entry.id, [...porConta].map(([conta, v]) => ({ parteBId: contaPb.get(conta)!.id, valorCents: v })), tx);
        if (relacao.journalEntryIds.length > 0) await this.repo.replaceEntryJournalLinks(entry.id, relacao.journalEntryIds, tx);
      }
    }
  }

  /**
   * IND_RELACAO da linha do Bloco F (E17, IN 1.700 art. 310 § 2º, "quando presentes"; grau INFERIDO — o PVA é o oráculo).
   * Exclusão 161 = valor só fiscal ⇒ `'1'`. Adição 86 = despesa contábil que existe ⇒ `'3'` com M310 = a conta que as
   * quotas do período debitam e M312 = essas quotas — o M312 é filho do M310, então só quando TODAS as quotas dos bens da
   * linha debitam a MESMA conta; linha que mistura contas sai `'1'` (lacuna L-P3-1 → b — dono, chat, 2026-10-26: "(b)
   * Conta onde a despesa caiu"). 91.01 = realização do saldo 2210 na baixa, sem despesa própria no período ⇒ `'1'`
   * (lacuna L-P3-2 → b — dono, chat, 2026-10-26: "(b) Só Parte B, '1'").
   */
  public static relacaoBlocoF(codigo: BlocoFCodigo, bens: FixedAssetParteBRow[]): { indRelacao: '1' | '3'; accountId: string | null; journalEntryIds: string[] } {
    const soParteB = { indRelacao: '1' as const, accountId: null, journalEntryIds: [] };
    if (codigo !== '86') return soParteB;
    const quotas = [...new Map(bens.flatMap((b) => b.quotaEntries).map((q) => [q.id, q])).values()];
    const contas = new Set(quotas.flatMap((q) => q.debitAccountIds));
    if (quotas.length === 0 || contas.size !== 1) return soParteB;
    return { indRelacao: '3', accountId: [...contas][0], journalEntryIds: quotas.map((q) => q.id).sort() };
  }

  /**
   * POST /lalur/parte-b/close — materializa o M500 do período (BRIEF item 10) e deriva o PF/BC (Fork F-3C-2 a).
   * Idempotente: refechar recalcula se nenhum período posterior estiver fechado. Gate DENTRO da tx.
   */
  async closeParteB(scope: AccountingScope, dto: LalurParteBPeriodInput): Promise<LalurClosingWithBalances> {
    if (!this.policy.canManageLalur(scope)) throw new ForbiddenError('Você não tem permissão para gerir o e-Lalur.');
    const { year, quarter } = dto;
    LalurService.assertParteBFechaNoPeriodo(quarter);
    // Só o RESULTADO vem de fora da tx (razão); as linhas A/E entram em-tx junto com os saldos (M4).
    const resultado = await this.resultadoDoTrimestre(scope, year, quarter);

    const { userId, unitId } = accountingScopeWhere(scope);
    return this.repo.runTransaction(async (tx) => {
      const { forma } = await this.assertPeriodoDoAno(scope, year, quarter, tx); // X7 item 12, em-tx
      const periods = periodosParteB(forma);
      const qi = periods.indexOf(quarter);
      const closings = await this.repo.findClosingsForYear(scope, year, tx);
      const byQ = new Map(closings.map((c) => [c.quarter, c]));
      const later = periods.slice(qi + 1).find((q) => byQ.has(q));
      if (later) throw new ValidationError(`${later}/${year} já está fechado — reabra-o antes de (re)fechar ${quarter}/${year} (ordem limpa, p.271).`);
      // M3: "período posterior" cruza o exercício — o último período de N é o sdIni do 1º de N+1 (C3); X7 item 12:
      // cada ano na sua forma (T04 ou A00 → T01 ou A00).
      const primeiroSeguinte = qi === periods.length - 1 ? await this.primeiroPeriodoFechado(scope, year + 1, tx) : null;
      if (primeiroSeguinte) {
        throw new ValidationError(`${primeiroSeguinte}/${year + 1} já está fechado sobre o saldo final de ${quarter}/${year} — reabra-o antes de refechar ${quarter}/${year} (REGRA_SALDOS_M010_E020, p.237).`);
      }
      const prevQ = qi > 0 ? periods[qi - 1] : null;
      if (prevQ && !byQ.has(prevQ)) throw new ValidationError(`Feche ${prevQ}/${year} antes de ${quarter}/${year}: o saldo inicial do período é o saldo final do anterior (Manual p.271).`);

      const accounts = await this.accountsOfYear(scope, year, tx);
      // Bloco F (C8 emenda 3.2, E15–E22) ANTES da base: as linhas 86/161/91.01 entram no lucro real do período.
      await this.derivarBlocoF(scope, year, quarter, accounts, tx);
      const entriesTx = await this.repo.findEntriesForYear(scope, year, tx);
      const bases = new Map<LalurTributo, bigint>(LALUR_TRIBUTOS.map((t) => [t, LalurService.baseDoTributo(resultado, quarter, t, entriesTx)]));
      const sdIni = prevQ
        ? new Map(byQ.get(prevQ)!.balances.map((b) => [b.parteBId, signed(b.sdFimCents, b.indSdFim)]))
        : await this.openingBalances(scope, year, accounts, tx); // T01: C3 (guarda de continuidade dentro)

      // ── PF/BC derivado (Fork F-3C-2 a; C4) ──
      const liveMovs = (await this.repo.findManyMovements(scope, { year, quarter, includeArchived: false }, tx));
      for (const tributo of LALUR_TRIBUTOS) {
        const indicador = TRIBUTO_PREJUIZO_INDICADOR[tributo];
        const existing = liveMovs.filter((m) => m.origem === 'system' && m.indicador === indicador);
        const base = bases.get(tributo)!;
        if (base < 0n) {
          const codes = TRIBUTO_PREJUIZO_COD_PB_RFB[tributo];
          const targets = accounts.filter((a) => a.codTributo === tributo && codes.includes(a.codPbRfb));
          if (targets.length === 0) {
            throw new ValidationError(
              `Base do ${tributo === 'I' ? 'IRPJ' : 'CSLL'} negativa em ${quarter}/${year} (${-base} centavos) e não há conta da Parte B de prejuízo cadastrada: cadastre a conta com COD_PB_RFB ${codes[0]} (${tributo}) antes de fechar ${quarter} (EMENDA 3ª, C4).`,
            );
          }
          if (targets.length > 1) {
            // BRIEF item 6: ambíguo ⇒ o usuário lança o PF/BC manualmente — e o manual DESTRAVA o fechamento
            // (review M2): com um `user` PF/BC vivo no período/tributo, nada é derivado e nenhum `system` sobra.
            const manual = liveMovs.some((m) => m.origem === 'user' && m.indicador === indicador);
            if (!manual) {
              throw new ValidationError(
                `Mais de uma conta de prejuízo viva para o tributo ${tributo} (${targets.map((a) => a.codCtaB).join(', ')}): a derivação do ${indicador} é ambígua — lance o M410 ${indicador} manualmente na conta certa e refeche (BRIEF 3C item 6).`,
              );
            }
            for (const m of existing) await this.repo.updateMovement(scope, m.id, { deletedAt: new Date() }, tx);
            continue;
          }
          const target = targets[0];
          const keep = existing.find((m) => m.parteBId === target.id);
          for (const m of existing) if (m !== keep) await this.repo.updateMovement(scope, m.id, { deletedAt: new Date() }, tx);
          if (keep) {
            if (keep.valorCents !== -base) await this.repo.updateMovement(scope, keep.id, { valorCents: -base }, tx);
          } else {
            await this.repo.createMovement(
              { userId, unitId, parteBId: target.id, year, quarter, codTributo: tributo, valorCents: -base, indicador, contrapartidaId: null, historico: LALUR_SYSTEM_PREJUIZO_HISTORICO, indLanAnt: 'N', origem: 'system', createdById: scope.actorUserId },
              tx,
            );
          }
        } else {
          for (const m of existing) await this.repo.updateMovement(scope, m.id, { deletedAt: new Date() }, tx);
        }
      }

      // ── Saldos do período (item 7) ──
      const byQuarter = this.movesByQuarter(await this.repo.findEntriesForYear(scope, year, tx), await this.repo.findMovementsForYear(scope, year, tx), periods);
      const { movesA, movesB } = byQuarter.get(quarter)!;
      const balances = computeQuarter(accounts.map((a) => a.id), sdIni, movesA, movesB);
      // item 13: conta que recebeu compensação (P) não pode virar credora
      const compensadas = new Set(movesA.filter((m) => m.tipoLanc === 'P').map((m) => m.parteBId));
      for (const id of compensadas) {
        const b = balances.get(id)!;
        if (b.sdFim < 0n) {
          const acc = accounts.find((a) => a.id === id)!;
          throw new ValidationError(`Compensação excede o saldo da conta da Parte B '${acc.codCtaB}' em ${quarter}/${year} (saldo final ${-b.sdFim} C) — BRIEF 3C item 13.`);
        }
      }

      const accById = new Map(accounts.map((a) => [a.id, a]));
      const sha = balancesSha256([...balances.values()].map((b) => ({ codCtaB: accById.get(b.parteBId)!.codCtaB, codTributo: accById.get(b.parteBId)!.codTributo, b })));
      const previous = byQ.get(quarter);
      if (previous) await this.repo.deleteClosing(previous.id, tx); // refechar substitui
      const closing = await this.repo.createClosing(
        { userId, unitId, year, quarter, balancesSha256: sha, closedById: scope.actorUserId },
        [...balances.values()].map((b) => {
          const si = toMagnitude(b.sdIni), a = toMagnitude(b.vlA), pb = toMagnitude(b.vlB), sf = toMagnitude(b.sdFim);
          return { parteBId: b.parteBId, sdIniCents: si.cents, indSdIni: si.ind, vlParteACents: a.cents, indVlParteA: a.ind, vlParteBCents: pb.cents, indVlParteB: pb.ind, sdFimCents: sf.cents, indSdFim: sf.ind };
        }),
        tx,
      );
      await this.auditService.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: LALUR_PARTE_B_CLOSED,
        targetType: 'lalur_parte_b_closing',
        targetId: closing.id,
        payload: { closingId: closing.id, year: String(year), quarter, accounts: String(balances.size), balancesSha256: sha, reclosed: String(Boolean(previous)) },
      });
      return closing;
    });
  }

  /** POST /lalur/parte-b/reopen — apaga a materialização do período (400 se período posterior fechado). */
  async reopenParteB(scope: AccountingScope, dto: LalurParteBPeriodInput): Promise<{ year: number; quarter: string; reopened: true }> {
    if (!this.policy.canManageLalur(scope)) throw new ForbiddenError('Você não tem permissão para gerir o e-Lalur.');
    const { year, quarter } = dto;
    return this.repo.runTransaction(async (tx) => {
      const periods = periodosParteB((await this.assertPeriodoDoAno(scope, year, quarter, tx)).forma); // X7 item 12
      const qi = periods.indexOf(quarter);
      const closings = await this.repo.findClosingsForYear(scope, year, tx);
      const target = closings.find((c) => c.quarter === quarter);
      if (!target) throw new NotFoundError(`${quarter}/${year} não está fechado.`);
      const later = periods.slice(qi + 1).find((q) => closings.some((c) => c.quarter === q));
      if (later) throw new ValidationError(`${later}/${year} está fechado — reabra-o antes de reabrir ${quarter}/${year} (ordem limpa, p.271).`);
      const primeiroSeguinte = qi === periods.length - 1 ? await this.primeiroPeriodoFechado(scope, year + 1, tx) : null;
      if (primeiroSeguinte) {
        throw new ValidationError(`${primeiroSeguinte}/${year + 1} está fechado sobre o saldo final de ${quarter}/${year} — reabra-o antes (ordem limpa cruza o exercício, C3).`);
      }
      await this.repo.deleteClosing(target.id, tx);
      await this.auditService.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: LALUR_PARTE_B_REOPENED,
        targetType: 'lalur_parte_b_closing',
        targetId: target.id,
        payload: { closingId: target.id, year: String(year), quarter, accounts: String(target.balances.length), balancesSha256: target.balancesSha256 },
      });
      return { year, quarter, reopened: true as const };
    });
  }

  /**
   * GET /lalur/parte-b/balances — diagnóstico materializado × recomputado (BRIEF item 11, §2.4). A geração
   * chama o mesmo método e recusa com `divergences.length > 0`.
   */
  async parteBBalances(scope: AccountingScope, params: LalurParteBBalancesQueryInput): Promise<LalurParteBBalancesDiagnostic> {
    if (!this.policy.canReadLalur(scope)) throw new ForbiddenError('Você não tem permissão para ler o e-Lalur.');
    return this.diagnoseYear(scope, params.year);
  }

  /** X7 item 12 — o 1º período da Parte B de `year` (na forma DAQUELE ano), se estiver fechado; senão null. */
  private async primeiroPeriodoFechado(scope: AccountingScope, year: number, tx: Prisma.TransactionClient): Promise<LalurPeriodo | null> {
    const primeiro = periodosParteB((await this.formaDoAno(scope, year, tx)).forma)[0];
    return (await this.repo.findClosing(scope, year, primeiro, tx)) ? primeiro : null;
  }

  /** X7 item 12 — a Parte B não fecha em `A01..A12`: no balancete não há registro nela (IN RFB 1.700 art. 50 II). */
  public static assertParteBFechaNoPeriodo(periodo: string): void {
    if (isLalurMes(periodo)) {
      throw new ValidationError(`A Parte B não fecha em ${periodo}: na forma anual ela só se move e fecha no A00 (IN RFB 1.700/2017 art. 50 II; X7 BRIEF B item 12).`);
    }
  }

  public async diagnoseYear(scope: AccountingScope, year: number, tx?: Prisma.TransactionClient): Promise<LalurParteBBalancesDiagnostic> {
    const closings = await this.repo.findClosingsForYear(scope, year, tx);
    const byQ = new Map(closings.map((c) => [c.quarter, c]));
    const accounts = await this.accountsOfYear(scope, year, tx);
    const accById = new Map(accounts.map((a) => [a.id, a]));
    const recomputed = await this.recomputeYear(scope, year, tx);
    const { forma, inicioAtividadeEm } = await this.formaDoAno(scope, year, tx);
    const out: LalurParteBBalancesDiagnostic = { year, periods: [], divergences: [], warnings: [] };
    for (const quarter of periodosParteB(forma)) {
      const closing = byQ.get(quarter);
      const rec = recomputed.get(quarter) ?? new Map<string, QuarterBalance>();
      const mat = new Map(closing?.balances.map((b) => [b.parteBId, { parteBId: b.parteBId, sdIni: signed(b.sdIniCents, b.indSdIni), vlA: signed(b.vlParteACents, b.indVlParteA), vlB: signed(b.vlParteBCents, b.indVlParteB), sdFim: signed(b.sdFimCents, b.indSdFim) } as QuarterBalance]) ?? []);
      const ids = [...new Set([...rec.keys(), ...mat.keys()])].sort((x, y) => {
        const a = accById.get(x) ?? closing?.balances.find((b) => b.parteBId === x)?.parteB;
        const b = accById.get(y) ?? closing?.balances.find((z) => z.parteBId === y)?.parteB;
        return (a?.codTributo ?? '').localeCompare(b?.codTributo ?? '') || (a?.codCtaB ?? '').localeCompare(b?.codCtaB ?? '');
      });
      const rows = ids.map((id) => {
        const acc = accById.get(id) ?? closing!.balances.find((b) => b.parteBId === id)!.parteB;
        const r = rec.get(id) ?? { parteBId: id, sdIni: 0n, vlA: 0n, vlB: 0n, sdFim: 0n };
        const m = mat.get(id);
        let divergent = false;
        if (closing) {
          if (!m || !rec.has(id)) {
            divergent = true;
            out.divergences.push({ quarter, codCtaB: acc.codCtaB, codTributo: acc.codTributo, field: m ? 'conta' : 'conta', materialized: m ? 'presente' : 'ausente', recomputed: rec.has(id) ? 'presente' : 'ausente' });
          } else {
            for (const f of BALANCE_FIELDS) {
              if (m[f] !== r[f]) {
                divergent = true;
                out.divergences.push({ quarter, codCtaB: acc.codCtaB, codTributo: acc.codTributo, field: f, materialized: String(m[f]), recomputed: String(r[f]) });
              }
            }
          }
        }
        return { parteBId: id, codCtaB: acc.codCtaB, codTributo: acc.codTributo, materialized: m ? view(m) : undefined, recomputed: view(r), divergent };
      });
      out.periods.push({ quarter, closed: Boolean(closing), closedAt: closing?.closedAt.toISOString(), accounts: rows });
    }
    out.warnings = await this.partialAdjustmentWarnings(scope, year, inicioAtividadeEm, tx);
    return out;
  }

  /** X4-14: ver `LalurParteBBalancesDiagnostic.warnings`. Só Parte A (lalur/lacs) com conta e sem M312/M362. */
  private async partialAdjustmentWarnings(
    scope: AccountingScope,
    year: number,
    inicioAtividadeEm: string | null,
    tx?: Prisma.TransactionClient,
  ): Promise<LalurParteBBalancesDiagnostic['warnings']> {
    const entries = await this.repo.findEntriesForYear(scope, year, tx);
    const warnings: LalurParteBBalancesDiagnostic['warnings'] = [];
    const byQuarter = new Map<string, Awaited<ReturnType<LalurReportReader['accountAggregates']>>>(); // S2: 1 par de groupBy por trimestre
    const EMPTY = { sumDebitCents: 0, sumCreditCents: 0, saldoPeriodoCents: 0, saldoFinalCents: 0 };
    for (const e of entries) {
      if (!e.accountId || !e.account || !isParteALivro(e.livro as LalurLivro) || e.journalLinks.length > 0) continue;
      let quarterAgg = byQuarter.get(e.quarter);
      if (!quarterAgg) {
        const { from, to } = periodoBounds(year, e.quarter as LalurPeriodo, inicioAtividadeEm); // X7 item 12: A0m = período em curso
        quarterAgg = await this.reports.accountAggregates(scope, from, to);
        byQuarter.set(e.quarter, quarterAgg);
      }
      const agg = quarterAgg.get(e.accountId) ?? EMPTY;
      const valor = Number(e.valorCents);
      // REGRA_REGISTRO_M312_OBRIGATORIO (p.253) tem DOIS ramos por J050.COD_NAT: patrimonial (1/2/3) compara
      // com os 4 agregados do K155; conta de RESULTADO (4) compara SÓ com K355.VL_SLD_FIN — review #329 S1:
      // a régua uniforme silenciava o aviso que o PVA emite quando a conta de resultado tem D e C no trimestre.
      const isResultado = e.account.nature === 'Revenue' || e.account.nature === 'Expense';
      const candidates = isResultado
        ? [agg.saldoFinalCents]
        : [agg.sumDebitCents, agg.sumCreditCents, agg.saldoPeriodoCents, agg.saldoFinalCents];
      if (candidates.includes(valor)) continue;
      warnings.push({
        code: 'M312_MISSING_FOR_PARTIAL_ADJUSTMENT',
        quarter: e.quarter as LalurPeriodo,
        livro: e.livro,
        codigo: e.codigo,
        entryId: e.id,
        accountCode: e.account.code,
        valorCents: String(valor),
        aggregates: {
          sumDebitCents: String(agg.sumDebitCents),
          sumCreditCents: String(agg.sumCreditCents),
          saldoPeriodoCents: String(agg.saldoPeriodoCents),
          saldoFinalCents: String(agg.saldoFinalCents),
        },
        message: isResultado
          ? `Ajuste ${e.livro} ${e.codigo} (${e.quarter}) de ${valor} centavos na conta de resultado ${e.account.code} não iguala o saldo final do trimestre (K355.VL_SLD_FIN) — é ajuste PARCIAL e o M312/M362 é obrigatório (Manual ECF L12 p.253): informe journalEntryIds.`
          : `Ajuste ${e.livro} ${e.codigo} (${e.quarter}) de ${valor} centavos na conta ${e.account.code} não iguala Σ débitos, Σ créditos, saldo do período nem saldo final do trimestre (K155) — é ajuste PARCIAL e o M312/M362 é obrigatório (Manual ECF L12 p.253): informe journalEntryIds.`,
      });
    }
    return warnings;
  }
}
