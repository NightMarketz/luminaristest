/**
 * IssRetidoContabilService — RETENCOES-FONTE item 25: o ISS retido pelo tomador no razão da unidade prestadora.
 *
 * Nota válida: D 'ISS sobre serviços — dedução' × C 'ISS retido a receber do tomador', pelo `vIssCents` do retorno, na data de
 * `dCompet`. O recebimento da venda debita o a receber do tomador e entra pelo líquido (`paraLiquidacao`). Nota cancelada ou
 * substituída estorna na data do cancelamento. Venda e nota são fatos separados: o ISS segue a nota.
 *
 * atomicUntil: postEntry
 *   commit 1 — razão: postEntry(sourceType='dfe.iss_retido', sourceId=<id do documento>) ou reverseEntry do mesmo lançamento;
 *              gate de período dentro da tx
 *              teste: issRetidoLancamento.integration.test.ts › "mês fechado: fica pendente e não troca a data"
 *   commit 2 — nenhum (a nota já está commitada; a pendência é da reconciliação)
 *   reconcile — reconcileIssRetido() (jobs/accountingSyncReconcile.job.ts): nota válida sem lançamento e nota cancelada com
 *              lançamento vivo, idempotente
 *              teste: issRetidoLancamento.integration.test.ts › "queda entre autorizar e lançar: a reconciliação lança uma vez só"
 *   fora da tx — nada (o ciclo da nota chama depois do próprio commit)
 */
import type { FiscalDocument } from 'generated/prisma';
import { NotFoundError, ValidationError } from '../../../lib/errors';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import { scopeDay } from '../../platform/public/dates';
import { centsFromDb } from '../../platform/public/money';
import type { PostEntryInput } from '../dtos/PostingDto';
import type { AccountingEvent } from '../ports/AccountingSyncPort';
import type { IAccountRepository } from '../repositories/IAccountRepository';
import type { IFiscalProfileRepository } from '../repositories/IFiscalProfileRepository';
import {
  NOTA_VALIDA_STATUSES,
  type FiscalDocumentStatus,
  type IFiscalDocumentRepository,
} from '../repositories/IFiscalDocumentRepository';
import type { EntryStanding, PostingService } from './PostingService';

export const ISS_RETIDO_SOURCE_TYPE = 'dfe.iss_retido';

/** Meio de pagamento que não traz dinheiro na hora: a venda baixa o saldo do pacote, sempre pelo bruto. */
const SALDO_DE_PACOTE = 'Package Balance';

export type IssRetidoResultado = 'lancado' | 'estornado' | 'nada';
/** Item 30: o que o razão tem da nota (débito da dedução em vigor, 0 se não há) e os avisos. */
export interface IssRetidoConferencia {
  lancadoCents: number;
  avisos: string[];
}
export interface IssRetidoNaLiquidacao {
  cents: number;
  accountCode: string;
}
type Nota = Pick<
  FiscalDocument,
  'id' | 'kind' | 'ambiente' | 'tpRetISSQN' | 'status' | 'saleId' | 'vIssCents' | 'dCompet' | 'authorizedAt' | 'cancelledAt' | 'nNFSe' | 'numero'
>;

const retida = (d: Nota) => d.kind === 'NFSE' && d.ambiente === 'producao' && d.tpRetISSQN === 2;
const valida = (d: Nota) => NOTA_VALIDA_STATUSES.includes(d.status as FiscalDocumentStatus);
const vivo = (s: EntryStanding | null): s is EntryStanding => s !== null && s.standing !== 'REVERSED';

/**
 * Divide o débito da liquidação: a parte do ISS retido vai para o a receber do tomador e o crédito de A Receber segue pelo
 * bruto. Fica fora dos mapeadores porque a mesma chave `sale.settled` tem dois (o fixo e o do binding).
 */
export function dividirLiquidacao(input: PostEntryInput, iss: IssRetidoNaLiquidacao): PostEntryInput {
  const i = input.lines.findIndex((l) => l.debitCents > iss.cents);
  if (i < 0) {
    throw new ValidationError('iss_retido_maior_que_recebimento: o ISS retido das notas da venda é igual ou maior que o valor recebido.');
  }
  const linha = input.lines[i];
  return {
    ...input,
    lines: [
      ...input.lines.slice(0, i),
      { ...linha, debitCents: linha.debitCents - iss.cents },
      { ...linha, accountCode: iss.accountCode, debitCents: iss.cents },
      ...input.lines.slice(i + 1),
    ],
  };
}

export class IssRetidoContabilService {
  constructor(
    private readonly documentRepo: Pick<IFiscalDocumentRepository, 'findById' | 'listBySale'>,
    private readonly fiscalProfileRepo: Pick<IFiscalProfileRepository, 'findByScope'>,
    private readonly accountRepo: Pick<IAccountRepository, 'findById'>,
    private readonly postingService: Pick<PostingService, 'postEntry' | 'reverseEntry' | 'findEntryStanding'>,
  ) {}

  /** Põe o razão de acordo com a nota. Idempotente: repetir não lança nem estorna de novo. */
  async sync(scope: AccountingScope, documentId: string): Promise<IssRetidoResultado> {
    const resultado = await this.passo(scope, documentId);
    // A nota pode ter sido cancelada entre a leitura e o lançamento, e esse cancelamento não achou o que estornar.
    return resultado === 'lancado' && (await this.passo(scope, documentId)) === 'estornado' ? 'estornado' : resultado;
  }

  private async passo(scope: AccountingScope, documentId: string): Promise<IssRetidoResultado> {
    const doc = await this.documentRepo.findById(scope, documentId);
    if (!doc) throw new NotFoundError(`Documento fiscal '${documentId}' não encontrado.`);
    if (!retida(doc)) return 'nada';
    const st = await this.postingService.findEntryStanding(scope, ISS_RETIDO_SOURCE_TYPE, doc.id);

    if (doc.status === 'CANCELLED') {
      if (!vivo(st)) return 'nada';
      const dia = scopeDay(scope, doc.cancelledAt ?? new Date());
      await this.postingService.reverseEntry(scope, {
        unitId: scope.unitId,
        lancamentoId: st.last.id,
        reversalPostingDate: dia < doc.dCompet ? doc.dCompet : dia,
        reason: doc.substitutedByDocumentId ? 'NFS-e substituída: estorno do ISS retido' : 'NFS-e cancelada: estorno do ISS retido',
        automaticWriter: true,
      });
      return 'estornado';
    }

    // Lançamento estornado à mão com a nota válida é decisão da pessoa: não refaz (a leitura da nota acusa).
    if (!valida(doc) || st) return 'nada';
    const cents = centsFromDb(doc.vIssCents ?? 0n);
    if (cents <= 0) {
      throw new ValidationError('iss_retido_sem_valor: a nota autorizada com ISS retido não trouxe o valor do imposto; o lançamento não é calculado pelo sistema.');
    }
    const contas = await this.contas(scope);
    await this.postingService.postEntry(scope, {
      unitId: scope.unitId,
      date: doc.dCompet,
      description: `ISS retido pelo tomador, NFS-e ${doc.nNFSe ?? doc.numero ?? doc.id}`,
      sourceType: ISS_RETIDO_SOURCE_TYPE,
      sourceId: doc.id,
      lines: [
        { accountCode: contas.deducao, debitCents: cents, creditCents: 0 },
        { accountCode: contas.tomador, debitCents: 0, creditCents: cents },
      ],
      automaticWriter: true,
    });
    return 'lancado';
  }

  /**
   * Parte do recebimento da venda que o tomador reteve. Conta a nota que valia na hora do pagamento (`paidAt`): refazer o
   * lançamento depois dá o mesmo resultado, mesmo com a nota já cancelada. Sem `paidAt`, ou pago com saldo de pacote: bruto.
   */
  async paraLiquidacao(scope: AccountingScope, event: AccountingEvent): Promise<IssRetidoNaLiquidacao | null> {
    if (event.sourceType !== 'sale.settled' || !event.paidAt || event.paymentMethod === SALDO_DE_PACOTE) return null;
    const pago = new Date(event.paidAt).getTime();
    if (Number.isNaN(pago)) return null;
    const cents = (await this.documentRepo.listBySale(scope, event.sourceId))
      .filter((d) => retida(d) && (valida(d) || d.status === 'CANCELLED'))
      .filter((d) => d.authorizedAt && d.authorizedAt.getTime() <= pago && !(d.cancelledAt && d.cancelledAt.getTime() <= pago))
      .reduce((t, d) => t + centsFromDb(d.vIssCents ?? 0n), 0);
    return cents > 0 ? { cents, accountCode: (await this.contas(scope)).tomador } : null;
  }

  /** Avisos na leitura da nota (desenho §4): só as notas que têm algum. */
  async pendenciasDe(scope: AccountingScope, docs: readonly Nota[]): Promise<Map<string, string[]>> {
    const out = new Map<string, string[]>();
    for (const [id, c] of await this.conferir(scope, docs)) if (c.avisos.length > 0) out.set(id, c.avisos);
    return out;
  }

  /**
   * Item 30: o ISS de cada nota retida × a dedução lançada para ela × o que o recebimento da venda descontou. Derivado do
   * razão: nada é gravado nem corrigido, e o valor da nota não muda.
   */
  async conferir(scope: AccountingScope, docs: readonly Nota[]): Promise<Map<string, IssRetidoConferencia>> {
    const out = new Map<string, IssRetidoConferencia>();
    const vendas = new Map<string, string | null>();
    for (const doc of docs) {
      if (!retida(doc) || !(valida(doc) || doc.status === 'CANCELLED')) continue;
      const avisos: string[] = [];
      const st = await this.postingService.findEntryStanding(scope, ISS_RETIDO_SOURCE_TYPE, doc.id);
      const lancado = vivo(st);
      const lancadoCents = lancado ? st.entry.postings.reduce((t, p) => t + centsFromDb(p.debitCents), 0) : 0;
      if (valida(doc) && !lancado) avisos.push('iss_retido_sem_lancamento');
      if (valida(doc) && lancado && lancadoCents !== centsFromDb(doc.vIssCents ?? 0n)) avisos.push('iss_retido_lancamento_diverge');
      if (!valida(doc) && lancado) avisos.push('iss_retido_sem_estorno');
      if (!vendas.has(doc.saleId)) vendas.set(doc.saleId, await this.diferencaDaVenda(scope, doc.saleId));
      const diferenca = vendas.get(doc.saleId);
      if (diferenca) avisos.push(diferenca);
      out.set(doc.id, { lancadoCents, avisos });
    }
    return out;
  }

  /** ISS das notas válidas × ISS que o recebimento da venda descontou. Venda sem recebimento lançado não tem diferença. */
  private async diferencaDaVenda(scope: AccountingScope, saleId: string): Promise<string | null> {
    const liquidacao = await this.postingService.findEntryStanding(scope, 'sale.settled', saleId);
    if (!vivo(liquidacao)) return null;
    const notas = (await this.documentRepo.listBySale(scope, saleId)).filter(retida);
    // A conta do papel pode ter mudado no perfil depois: valem também as contas que as notas da venda creditaram.
    const contas = new Set<string>();
    const atual = (await this.fiscalProfileRepo.findByScope(scope))?.issRetidoTomadorAccountId;
    if (atual) contas.add(atual);
    for (const n of notas) {
      const st = await this.postingService.findEntryStanding(scope, ISS_RETIDO_SOURCE_TYPE, n.id);
      for (const p of st?.entry.postings ?? []) if (p.creditCents > 0n) contas.add(p.accountId);
    }
    const descontado = liquidacao.entry.postings.filter((p) => contas.has(p.accountId)).reduce((t, p) => t + centsFromDb(p.debitCents), 0);
    const nasNotas = notas.filter(valida).reduce((t, n) => t + centsFromDb(n.vIssCents ?? 0n), 0);
    if (nasNotas === descontado) return null;
    return nasNotas > descontado ? 'iss_retido_recebido_a_mais' : 'iss_retido_falta_receber';
  }

  private async contas(scope: AccountingScope): Promise<{ deducao: string; tomador: string }> {
    const fp = await this.fiscalProfileRepo.findByScope(scope);
    const codigo = async (id: string | null | undefined) => (id ? (await this.accountRepo.findById(scope, id))?.code : undefined);
    const [deducao, tomador] = [await codigo(fp?.issDeducaoAccountId), await codigo(fp?.issRetidoTomadorAccountId)];
    if (!deducao || !tomador) {
      throw new ValidationError("iss_retido_sem_conta: informe no perfil fiscal da unidade as contas 'ISS sobre serviços — dedução' e 'ISS retido a receber do tomador'.");
    }
    return { deducao, tomador };
  }
}
