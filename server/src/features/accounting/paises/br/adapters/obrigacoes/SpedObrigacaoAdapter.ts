import type { CompanyFiscalProfile } from 'generated/prisma';
import { DreIncompletaError, NotFoundError, ValidationError } from '../../../../../../lib/errors';
import { SpedEcdRequestSchema, type SpedEcdRequestDto } from '../../../../dtos/SpedEcdDto';
import { SpedEcfRequestSchema, type SpedEcfRequestDto } from '../../../../dtos/SpedEcfDto';
import { SpedEcfRealRequestSchema, type SpedEcfRealRequestDto } from '../../../../dtos/SpedEcfRealDto';
import { contactToEcf0930Signer, contactToJ930Signer } from '../../../../models/AccountingContact.model';
import type { AccountingScope } from '../../../../../platform/public/accountingScope.types';
import { CLOSING_SOURCE_TYPE, closingSourceId } from '../../../../models/closing';
import type { Prerequisite } from '../../../../models/complianceCycle';
import type { RegimeEmpresa } from '../../../../models/regimeEmpresa';
import { lerPedidoSped } from '../../../../models/spedPedido';
import { aplicarPerfilNoCorpo, recusaDeRegime, type PerfilParaPrefill, type SpedTarget } from '../../../../models/spedPerfilPrefill';
import { fimDasObrigacoes } from '../../models/periodosEsperados';
import type { FileOutcome, ObligationFilePort, OccurrenceRef } from '../../../../ports/ObligationHandlerPort';
import type { IAccountingContactRepository } from '../../../../repositories/IAccountingContactRepository';
import type { ICompanyFiscalProfileRepository } from '../../../../repositories/ICompanyFiscalProfileRepository';
import type { IDataExchangeRepository } from '../../../../repositories/IDataExchangeRepository';
import type { IAccountingPeriodRepository } from '../../../../repositories/IAccountingPeriodRepository';
import type { ExerciseClosingService } from '../../../../services/ExerciseClosingService';
import type { IJournalEntryRepository } from '../../../../repositories/IJournalEntryRepository';
import type { CompanyFiscalProfileService } from '../../../../services/CompanyFiscalProfileService';
import { SPED_ECF_REAL_JOB_KIND, type SpedEcfRealGenerationService } from '../../../../services/SpedEcfRealGenerationService';
import type { SpedEcfGenerationService } from '../../../../services/SpedEcfGenerationService';
import type { SpedGenerationService } from '../../../../services/SpedGenerationService';

export interface SpedObrigacaoDeps {
  ecd: Pick<SpedGenerationService, 'gerarPeloSistema'>;
  ecf: Pick<SpedEcfGenerationService, 'gerarPeloSistema'>;
  ecfReal: Pick<SpedEcfRealGenerationService, 'gerarPeloSistema'>;
  jobs: Pick<IDataExchangeRepository, 'listJobs' | 'countLedgerEntries' | 'countUnitsWithLedger' | 'findLastGenerationWithRequest' | 'hasSignedOrDeliveredFile'>;
  journal: Pick<IJournalEntryRepository, 'findBySource'>;
  closing: Pick<ExerciseClosingService, 'resultBalances'>;
  periods: Pick<IAccountingPeriodRepository, 'list'>;
  profiles: Pick<ICompanyFiscalProfileRepository, 'findByYear'>;
  prefill: Pick<CompanyFiscalProfileService, 'perfilParaGeracao'>;
  contacts: Pick<IAccountingContactRepository, 'findById'>;
}

type Obj = Record<string, unknown>;
type Pedido = Obj & { year: number; declarant: Obj; signers: Obj[] };

/** O que o rascunho não resolve: vira o pré-requisito da ocorrência. */
class FaltaNoPedido extends Error {
  constructor(
    detail: string,
    readonly code: string = 'SPED_ENTRADA_INVALIDA',
  ) {
    super(detail);
  }
}

const PASSO = { ECD: 'Assine e transmita a ECD pelo PVA.', ECF: 'Assine e transmita a ECF pelo PVA.' } as const;

const hoje = (): string => new Date().toISOString().slice(0, 10);

/** Valores do pedido que identificam uma pessoa; nenhuma mensagem sai com eles. */
function dadosPessoais(pedido: Obj): string[] {
  const achados: string[] = [];
  const varrer = (valor: unknown, chave: string): void => {
    if (Array.isArray(valor)) return valor.forEach((v) => varrer(v, chave));
    if (valor && typeof valor === 'object') return Object.entries(valor as Obj).forEach(([k, v]) => varrer(v, k));
    if (typeof valor === 'string' && valor.length >= 3 && /^(identNom|identCpfCnpj|nome|cpf|email|fone|numTel|indCrc|numSeqCrc)$/.test(chave)) achados.push(valor);
  };
  varrer(pedido, '');
  return achados.sort((a, b) => b.length - a.length);
}

function semDadoPessoal(mensagem: string, pedido: Obj): string {
  const limpa = dadosPessoais(pedido).reduce((m, dado) => m.split(dado).join('[omitido]'), mensagem);
  return limpa.replace(/[^\s()<>'"]+@[^\s()<>'"]+/g, '[omitido]').replace(/\b\d{11}\b/g, '[omitido]');
}

/** Certidão de regularidade do contador vencida não passa para o arquivo (J930 campos 10 e 11 são opcionais). */
function semCertidaoVencida(signer: Obj): Obj {
  if (typeof signer.dtCrc !== 'string' || signer.dtCrc >= hoje()) return signer;
  const { dtCrc: _dtCrc, numSeqCrc: _numSeqCrc, ...resto } = signer;
  return resto;
}

/**
 * CICLO-FISCAL PR-3 (item 21; F-CF-4 b, F-CF-4a a, F-CF-4b a) — o rascunho de ECD e ECF. Gera uma vez por exercício,
 * encerrado, e de novo só se o razão que entra no arquivo mudou. A entrada é a da última geração do mesmo tipo com o
 * perfil fiscal do ano por cima; a primeira é sempre da pessoa. Assinar e transmitir também.
 */
export class SpedObrigacaoAdapter implements ObligationFilePort {
  readonly family = 'SPED';
  readonly obligations = ['ECD', 'ECF'];

  constructor(private readonly deps: SpedObrigacaoDeps) {}

  async generateFile(scope: AccountingScope, { obligation, period, fiscalYear }: OccurrenceRef): Promise<FileOutcome> {
    // Empresa encerrada no ano: não se gera nada, e a pergunta do calendário, que diz o porquê, fica de pé.
    if (period !== String(fiscalYear)) return { kind: 'AWAITING_PREREQUISITE', prerequisites: [] };
    try {
      return await this.gerar(scope, obligation === 'ECF' ? 'ECF' : 'ECD', fiscalYear);
    } catch (error) {
      if (!(error instanceof FaltaNoPedido)) throw error;
      return { kind: 'AWAITING_PREREQUISITE', prerequisites: [{ code: error.code, detail: error.message }] };
    }
  }

  private async gerar(scope: AccountingScope, obligation: 'ECD' | 'ECF', year: number): Promise<FileOutcome> {
    const perfil = await this.deps.profiles.findByYear(scope, year);
    if (!perfil) throw new FaltaNoPedido(`Cadastre o perfil fiscal da empresa de ${year}.`, 'NO_PROFILE_FOR_YEAR');
    // O rascunho que já existia quando a pessoa informou o encerramento: vai de janeiro a dezembro e pode não ser o devido.
    if (fimDasObrigacoes(perfil)?.startsWith(`${year}-`)) {
      throw new FaltaNoPedido(`A empresa encerrou em ${year}, e o rascunho da ${obligation} vai de janeiro a dezembro: veja o prazo e o que fazer na ocorrência de encerramento.`);
    }
    // Dono, 23/12/2026: o gerador monta uma unidade só, e com contabilidade em mais de uma o arquivo do CNPJ sairia
    // incompleto. Vem antes de adotar um arquivo: o de uma unidade também não serve. A pessoa gera pela tela.
    const priorYears = obligation === 'ECD';
    if ((await this.deps.jobs.countUnitsWithLedger(scope.ownerUserId, { year, priorYears })) > 1) {
      throw new FaltaNoPedido(
        `Há contabilidade de ${year} em mais de uma unidade, e o rascunho sairia incompleto: gere a ${obligation} pela tela do SPED.`,
        'SPED_MAIS_DE_UMA_UNIDADE',
      );
    }
    if (!(await this.deps.journal.findBySource(scope, CLOSING_SOURCE_TYPE, closingSourceId(year))) && !(await this.encerradoSemResultado(scope, year))) {
      throw new FaltaNoPedido(`Encerre o exercício de ${year} antes de gerar a ${obligation}.`, 'YEAR_NOT_CLOSED');
    }
    const { target, kind } = this.layout(obligation, perfil.regime as RegimeEmpresa, year);

    const { items } = await this.deps.jobs.listJobs(scope, { kind, status: 'EXPORTED', year, page: 1, limit: 1 });
    const atual = items[0] ?? null;
    const guardado = atual ? lerPedidoSped(atual.requestJson) : null;
    if (atual) {
      const mudou = guardado
        ? (await this.deps.jobs.countLedgerEntries(scope, { year, priorYears })) !== guardado.razao
        : (await this.deps.jobs.countLedgerEntries(scope, { year, priorYears, createdAfter: atual.createdAt })) > 0;
      if (!mudou) return this.gerado(obligation, atual.id, false);
    }

    // Nunca um rascunho por cima do que já saiu: depois disso o caminho é a substituta ou retificadora, que é da pessoa.
    if (perfil.ecfRecibo || atual?.supersedesJobId || (await this.deps.jobs.hasSignedOrDeliveredFile(scope, kind, year))) {
      throw new FaltaNoPedido(
        `A escrituração de ${year} já foi assinada, entregue ao contador ou transmitida e não recebe rascunho automático: se for preciso substituir a ${obligation}, gere pela tela do SPED.`,
      );
    }

    const base = guardado ?? (await this.ultimo(scope, kind, year));
    if (!base) throw new FaltaNoPedido(`A primeira ${obligation} é gerada pela tela do SPED; o sistema repete os dados dela depois.`, 'SPED_SEM_GERACAO_ANTERIOR');
    const pedido = await this.montar(scope, target, year, perfil, base.pedido as Pedido);
    return this.gerado(obligation, await this.chamar(scope, target, pedido), true);
  }

  /** Sem saldo de resultado não há lançamento de encerramento a fazer: vale o ano com todos os períodos fechados. */
  private async encerradoSemResultado(scope: AccountingScope, year: number): Promise<boolean> {
    const periodos = await this.deps.periods.list(scope, year);
    if (periodos.length === 0 || periodos.some((p) => p.status !== 'SOFT_CLOSED' && p.status !== 'HARD_CLOSED')) return false;
    const { resultAccounts, balByAccount } = await this.deps.closing.resultBalances(scope, year);
    return resultAccounts.every((conta) => (balByAccount.get(conta.id) ?? 0) === 0);
  }

  private gerado(obligation: 'ECD' | 'ECF', jobId: string, created: boolean): FileOutcome {
    return { kind: 'GENERATED', record: { sourceType: 'data_exchange_job', sourceId: jobId }, created, humanStep: PASSO[obligation] };
  }

  /** A ECD não depende do regime; a ECF segue a forma de tributação do ano (IN RFB 2.004/2021 art. 1º). */
  private layout(obligation: 'ECD' | 'ECF', regime: RegimeEmpresa, year: number): { target: SpedTarget; kind: string } {
    if (obligation === 'ECD') return { target: 'ecd', kind: 'EXPORT_SPED_ECD' };
    const target = regime === 'REAL' ? 'ecfReal' : 'ecf';
    const recusa = recusaDeRegime(target, regime, year);
    if (recusa) throw new FaltaNoPedido(recusa.message);
    return { target, kind: target === 'ecfReal' ? SPED_ECF_REAL_JOB_KIND : 'EXPORT_SPED_ECF' };
  }

  private async ultimo(scope: AccountingScope, kind: string, year: number) {
    const job = await this.deps.jobs.findLastGenerationWithRequest(scope, kind, year);
    return job ? lerPedidoSped(job.requestJson) : null;
  }

  /** O pedido anterior trazido para `year`: o que é daquele ano sai, e o perfil do ano vence o resto. */
  private async montar(scope: AccountingScope, target: SpedTarget, year: number, perfil: CompanyFiscalProfile, anterior: Pedido): Promise<Pedido> {
    const outroAno = anterior.year !== year;
    // Substituta/retificadora é escolha da pessoa sobre um arquivo transmitido: o rascunho é sempre original.
    const { supersedesJobId: _s, verificationTerm: _v, retificadora: _r, numRec: _n, deadlineJustification: _d, ...resto } = anterior;
    const pedido: Pedido = { ...(resto as Pedido), unitId: scope.unitId, year, declarant: { ...anterior.declarant } };

    if (outroAno) {
      if (target !== 'ecd') {
        throw new FaltaNoPedido(
          `Os valores pagos a sócios e dirigentes (Y600) são de cada ano e não se copiam: gere a primeira ECF de ${year} pela tela do SPED.`,
          'SPED_SEM_GERACAO_ANTERIOR',
        );
      }
      if (perfil.inicioAtividadeEm?.startsWith(`${year}-`)) {
        throw new FaltaNoPedido(`A atividade começou em ${year}: gere a ECD pela tela do SPED, com a situação do período.`);
      }
      if (!perfil.ecdNumOrd) throw new FaltaNoPedido(`Informe no perfil fiscal de ${year} o número de ordem do livro da ECD.`);
    }
    if (target === 'ecd') {
      // `codHashSub` é o da substituta. Situação especial e mudança de plano são fatos do ano em que aconteceram.
      const { codHashSub: _h, indSitEsp, indSitIniPer, indMudancPc, ...declarant } = pedido.declarant;
      pedido.declarant = outroAno
        ? { ...declarant, indFinEsc: '0', indSitIniPer: '0', indMudancPc: '0' }
        : { ...declarant, indFinEsc: '0', indSitIniPer, indMudancPc, ...(indSitEsp ? { indSitEsp } : {}) };
      if (outroAno) pedido.book = { ...(pedido.book as Obj), dtExSocial: `${year}-12-31` };
    }

    await this.aplicarPerfil(scope, target, year, pedido);
    return pedido;
  }

  /** O mesmo mapeamento perfil → pedido da tela (`aplicarPerfilNoCorpo`), aqui com o perfil por cima. */
  private async aplicarPerfil(scope: AccountingScope, target: SpedTarget, year: number, pedido: Pedido): Promise<void> {
    const prefill: PerfilParaPrefill | null = await this.deps.prefill.perfilParaGeracao(scope, year);
    if (!prefill) return;
    const { body } = aplicarPerfilNoCorpo({ declarant: {}, book: {}, fiscal: {} }, prefill, target);
    pedido.declarant = { ...pedido.declarant, ...(body.declarant as Obj) };
    if (target === 'ecd') pedido.book = { ...(pedido.book as Obj), ...(body.book as Obj) };
    else pedido.fiscal = { ...(pedido.fiscal as Obj), ...(body.fiscal as Obj) };

    const contador = (s: Obj) => (target === 'ecd' ? s.codAssin === '900' : s.identQualif === '900');
    let signers = pedido.signers;
    const representante = (body.signers as Obj[] | undefined)?.[0];
    if (representante) {
      // ECD: um só responsável legal (J930). ECF: um contador e um não contador (0930).
      const sai = (s: Obj) =>
        target === 'ecd' ? s.indRespLegal === 'S' || (s.identCpfCnpj === representante.identCpfCnpj && s.codAssin === representante.codAssin) : !contador(s);
      signers = [...signers.filter((s) => !sai(s)), representante];
    }
    if (prefill.contadorContactId) {
      const contato = await this.deps.contacts.findById(scope, prefill.contadorContactId);
      if (!contato) throw new FaltaNoPedido('O contador do perfil fiscal não está no cadastro de contadores desta unidade.');
      let assinatura: Obj;
      if (target === 'ecd') {
        const { identQualif: _derivado, ...j930 } = contactToJ930Signer(contato);
        assinatura = j930;
      } else {
        const s0930 = contactToEcf0930Signer(contato);
        if (!s0930) throw new FaltaNoPedido('O contador do perfil fiscal está sem telefone, que a ECF exige.');
        assinatura = { ...s0930 };
      }
      signers = [...signers.filter((s) => !contador(s)), assinatura];
    }
    pedido.signers = signers.map(semCertidaoVencida);
  }

  /** Confere pelo mesmo schema da tela e gera; o que o gerador recusa vira pré-requisito, sem dado pessoal. */
  private async chamar(scope: AccountingScope, target: SpedTarget, pedido: Pedido): Promise<string> {
    const schema = target === 'ecd' ? SpedEcdRequestSchema : target === 'ecf' ? SpedEcfRequestSchema : SpedEcfRealRequestSchema;
    const lido = schema.safeParse(pedido);
    if (!lido.success) {
      throw new FaltaNoPedido(semDadoPessoal(lido.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '), pedido));
    }
    try {
      if (target === 'ecd') return (await this.deps.ecd.gerarPeloSistema(scope, lido.data as SpedEcdRequestDto)).job.id;
      if (target === 'ecf') return (await this.deps.ecf.gerarPeloSistema(scope, lido.data as SpedEcfRequestDto)).id;
      return (await this.deps.ecfReal.gerarPeloSistema(scope, lido.data as SpedEcfRealRequestDto)).id;
    } catch (error) {
      const recusa = this.recusaDoGerador(error);
      if (!recusa) throw error;
      throw new FaltaNoPedido(semDadoPessoal(recusa.detail, pedido), recusa.code);
    }
  }

  private recusaDoGerador(error: unknown): Prerequisite | null {
    if (!(error instanceof ValidationError || error instanceof NotFoundError || error instanceof DreIncompletaError)) return null;
    const code = error.errorCode === 'PARAMETRO_LEGAL_AUSENTE' ? 'LEGAL_PARAMETER_MISSING' : 'SPED_ENTRADA_INVALIDA';
    return { code, detail: error.message };
  }
}
