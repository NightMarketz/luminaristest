import type { IssUniprofissionalEnquadramento, Prisma } from 'generated/prisma';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../lib/errors';
import type { AccountingScope } from '../scope/AccountingScope';
import type { IAccountingPolicy } from '../policies/IAccountingPolicy';
import type { IIssUniprofissionalRepository, IssUniprofissionalEnquadramentoData } from '../repositories/IIssUniprofissionalRepository';
import type { ICompanyFiscalProfileRepository } from '../repositories/ICompanyFiscalProfileRepository';
import type { IFiscalProfileRepository } from '../repositories/IFiscalProfileRepository';
import type { LegalParameterService } from '../../legalParameters/services/LegalParameterService';
import type { AuditService } from './AuditService';
import type { IIssDocumentReader } from './DataExchangeExportService';
import type { IssUniprofissionalEnquadramentoInput, IssUniprofissionalSimulacaoQuery, IssUniprofissionalSimulacaoView } from '../dtos/IssUniprofissionalDto';
import { checklistSup, issFixoTrimestral, SUP_SUBITEM_INELEGIVEL, SUP_VEDADO_NO_SIMPLES, tabelaIssFixoSupDe, trimestreDe } from '../models/issFixoSup';
import { listaLc116De, type ListaLc116 } from '../models/lc116ListaNacional';
import { municipioDeIncidencia } from '../models/issCompetencia';
import { canonicalSha256 } from '../models/taxOptimization';

export const ISS_SUP_ENQUADRAMENTO_CRIADO = 'iss_uniprofissional_enquadramento.created';
export const ISS_SUP_ENQUADRAMENTO_REMOVIDO = 'iss_uniprofissional_enquadramento.deleted';

export interface IssUniprofissionalEnquadramentoView {
  id: string;
  codMun: string;
  subitem: string;
  profissionaisHabilitados: number;
  documentoTipo: string;
  sourceDocumentId: string;
  vigenteDesde: string;
  vigenteAte: string | null;
  updatedAt: string;
}

/** ISS fixo de uma competência no relatório da Fase C (item 29): o trimestral no mês que fecha o trimestre, 0 nos outros. */
export interface IssFixoCompetencia {
  codMun: string;
  competencia: string; // YYYY-MM
  vIssCents: bigint;
}

const AVISO_VENCIMENTO = 'SUP: vencimento trimestral — 10/04, 10/07, 10/10 e 10/01 (SF/SP); a NFS-e continua emitida, com o ISS do regime fixo.';
const ISS_STATUSES = ['AUTHORIZED', 'AUTHORIZED_DIVERGENT'] as const;
const sobrepoe = (a: { vigenteDesde: string; vigenteAte: string | null }, b: { vigenteDesde: string; vigenteAte: string | null }) =>
  a.vigenteDesde <= (b.vigenteAte ?? '9999-12-31') && b.vigenteDesde <= (a.vigenteAte ?? '9999-12-31');
const fimDoMes = (competencia: string): string => new Date(Date.UTC(Number(competencia.slice(0, 4)), Number(competencia.slice(5, 7)), 0)).toISOString().slice(0, 10);

/**
 * EFICIENCIA-FISCAL PR-5 (BRIEF itens 28 e 29; F-EF-12 a; D-2026-10-28-EFICIENCIA-FISCAL-PR5-EXECUCAO lacuna 3) — ISS fixo da
 * sociedade uniprofissional (SUP). Cadastro do enquadramento por unidade (documento obrigatório, vigência sem sobreposição no
 * mesmo município — re-checada dentro da tx), simulação do ano (ISS das notas × ISS fixo) e o ISS fixo por competência que o
 * relatório da Fase C usa no lugar da soma das notas. Regime SIMPLES ⇒ 400 `SUP_VEDADO_NO_SIMPLES` (LC 123 art. 18 § 22-A;
 * Res. CGSN 140 art. 25; I-16). Auditoria: códigos, números e datas; nada de texto livre.
 */
export class IssUniprofissionalService {
  constructor(
    private readonly repo: IIssUniprofissionalRepository,
    private readonly policy: IAccountingPolicy,
    private readonly auditService: AuditService,
    private readonly companyProfileRepo: Pick<ICompanyFiscalProfileRepository, 'findByYear'>,
    private readonly fiscalProfileRepo: Pick<IFiscalProfileRepository, 'findByScope'>,
    private readonly legalParams: Pick<LegalParameterService, 'fotografia'>,
    private readonly issDocuments: IIssDocumentReader,
  ) {}

  async list(scope: AccountingScope): Promise<IssUniprofissionalEnquadramentoView[]> {
    if (!this.policy.canReadFiscalProfile(scope)) throw new ForbiddenError('Você não tem permissão para ler o enquadramento na SUP.');
    return (await this.repo.listByScope(scope)).map(toView);
  }

  async create(scope: AccountingScope, input: IssUniprofissionalEnquadramentoInput): Promise<IssUniprofissionalEnquadramentoView> {
    if (!this.policy.canManageFiscalProfile(scope)) throw new ForbiddenError('Você não tem permissão para alterar o enquadramento na SUP.');
    const { unitId: _unitId, ...data } = input;
    await this.assertForaDoSimples(scope, Number(data.vigenteDesde.slice(0, 4)));
    const tabela = tabelaIssFixoSupDe(await this.legalParams.fotografia(['ISS_FIXO_SUP']), data.codMun, data.vigenteDesde);
    if (tabela && !tabela.tabela.subitens.includes(data.subitem)) {
      throw new ValidationError(`${SUP_SUBITEM_INELEGIVEL}: o subitem ${data.subitem} não está no regime especial do município ${data.codMun} (Lei SP 13.701 art. 15 caput).`);
    }
    return this.repo.runTransaction(async (tx) => {
      if (!(await this.repo.sourceDocumentDoEscopo(scope, data.sourceDocumentId, tx))) {
        throw new NotFoundError(`Documento '${data.sourceDocumentId}' do enquadramento não encontrado nesta unidade (a SUP só se habilita com o documento).`);
      }
      await this.assertSemSobreposicao(scope, data, tx);
      const row = await this.repo.create(scope, data, tx);
      await this.audit(tx, scope, ISS_SUP_ENQUADRAMENTO_CRIADO, row);
      return toView(row);
    });
  }

  async delete(scope: AccountingScope, id: string): Promise<void> {
    if (!this.policy.canManageFiscalProfile(scope)) throw new ForbiddenError('Você não tem permissão para alterar o enquadramento na SUP.');
    await this.repo.runTransaction(async (tx) => {
      const row = await this.repo.findById(scope, id, tx);
      if (!row) throw new NotFoundError(`Enquadramento na SUP '${id}' não encontrado.`);
      await this.repo.softDelete(scope, id, tx);
      await this.audit(tx, scope, ISS_SUP_ENQUADRAMENTO_REMOVIDO, row);
    });
  }

  /** Item 28 — ISS do ano pelas notas (Σ X7 Fase C, próprio, no município do perfil) × ISS fixo (4 trimestres). */
  async simular(scope: AccountingScope, q: IssUniprofissionalSimulacaoQuery): Promise<IssUniprofissionalSimulacaoView> {
    if (!this.policy.canManageTaxAssessment(scope)) throw new ForbiddenError('Você não tem permissão para simular o ISS da SUP.');
    const empresa = await this.assertForaDoSimples(scope, q.ano);
    const codMun = (await this.fiscalProfileRepo.findByScope(scope))?.codMun ?? null;
    if (!codMun) throw new ValidationError('perfil fiscal da unidade sem codMun — informe o município antes de simular a SUP.');
    const avisos: string[] = [AVISO_VENCIMENTO];
    const ano = String(q.ano);
    const enq = (await this.repo.listByScope(scope)).find((e) => e.codMun === codMun && sobrepoe(e, { vigenteDesde: `${ano}-01-01`, vigenteAte: `${ano}-12-31` })) ?? null;
    const profissionais = q.profissionais ?? enq?.profissionaisHabilitados ?? null;
    const subitem = q.subitem ?? enq?.subitem ?? null;
    const linhas = await this.legalParams.fotografia(['ISS_FIXO_SUP', 'LC116_SERVICO']);
    const tabela = tabelaIssFixoSupDe(linhas, codMun, `${ano}-01-01`);
    let issFixoCents: bigint | null = null;
    if (!tabela) avisos.push(`sem tabela ISS_FIXO_SUP publicada para o município ${codMun} em ${ano}: ISS fixo não calculado.`);
    else if (profissionais === null || subitem === null) avisos.push('informe profissionais e subitem (ou cadastre o enquadramento) para calcular o ISS fixo.');
    else if (!tabela.tabela.subitens.includes(subitem)) avisos.push(`${SUP_SUBITEM_INELEGIVEL}: o subitem ${subitem} não está no regime especial (Lei SP 13.701 art. 15 caput).`);
    else issFixoCents = issFixoTrimestral(tabela.tabela, profissionais, subitem).trimestralCents * 4n;

    const docs = await this.issDocuments.findForIssReport(scope, `${ano}-01-01`, `${ano}-12-31`, ISS_STATUSES);
    const listas = new Map<string, ListaLc116>();
    let issFaturamento = 0n;
    for (const d of docs) {
      const lista = listas.get(d.dCompet) ?? listaLc116De(linhas, d.dCompet);
      listas.set(d.dCompet, lista);
      if (d.tpRetISSQN === 2 || municipioDeIncidencia(d, lista) !== codMun) continue;
      issFaturamento += d.vIssCents ?? 0n;
    }
    const economia = issFixoCents === null ? null : issFaturamento - issFixoCents;
    return {
      ano: q.ano,
      codMun,
      regime: empresa.regime,
      issFaturamentoCents: issFaturamento.toString(),
      issFixoCents: issFixoCents === null ? null : issFixoCents.toString(),
      profissionais,
      economiaCents: economia === null ? null : economia.toString(),
      checklist: checklistSup(codMun, empresa),
      avisos,
      parametrosSha256: canonicalSha256({ ano: q.ano, codMun, profissionais, subitem, tabela: tabela?.id ?? null, issFaturamento: issFaturamento.toString() }),
    };
  }

  /**
   * Item 29 — ISS fixo por competência na janela, dos enquadramentos vigentes da unidade: o trimestral no mês que fecha o
   * trimestre, 0 nos outros dois. Ano em SIMPLES com enquadramento vigente ⇒ 400 (I-16). Sem tabela publicada para o município
   * no ano ⇒ 400 (o relatório não inventa valor).
   */
  async issFixoPorCompetencia(scope: AccountingScope, competencias: readonly string[]): Promise<IssFixoCompetencia[]> {
    const enqs = await this.repo.listByScope(scope);
    if (enqs.length === 0) return [];
    const linhas = await this.legalParams.fotografia(['ISS_FIXO_SUP']);
    const out: IssFixoCompetencia[] = [];
    for (const competencia of competencias) {
      const ini = `${competencia}-01`;
      const fim = fimDoMes(competencia);
      for (const e of enqs.filter((x) => sobrepoe(x, { vigenteDesde: ini, vigenteAte: fim }))) {
        await this.assertForaDoSimples(scope, Number(competencia.slice(0, 4)));
        const tabela = tabelaIssFixoSupDe(linhas, e.codMun, fim);
        if (!tabela) throw new ValidationError(`enquadramento na SUP vigente em ${competencia} sem tabela ISS_FIXO_SUP publicada para o município ${e.codMun}.`);
        const { fecha } = trimestreDe(competencia);
        out.push({ codMun: e.codMun, competencia, vIssCents: fecha ? issFixoTrimestral(tabela.tabela, e.profissionaisHabilitados, e.subitem).trimestralCents : 0n });
      }
    }
    return out;
  }

  private async assertForaDoSimples(scope: AccountingScope, ano: number) {
    const empresa = await this.companyProfileRepo.findByYear(scope, ano);
    if (!empresa) throw new ValidationError(`perfil fiscal da empresa de ${ano} ausente — cadastre-o antes de tratar da SUP.`);
    if (empresa.regime === 'SIMPLES') {
      throw new ValidationError(`${SUP_VEDADO_NO_SIMPLES}: o ISS fixo da sociedade uniprofissional não se aplica ao optante pelo Simples Nacional (LC 123 art. 18 § 22-A; Res. CGSN 140 art. 25).`);
    }
    return empresa;
  }

  private async assertSemSobreposicao(scope: AccountingScope, data: IssUniprofissionalEnquadramentoData, tx: Prisma.TransactionClient): Promise<void> {
    const conflito = (await this.repo.listByScope(scope, tx)).find((r) => r.codMun === data.codMun && sobrepoe(r, data));
    if (conflito) throw new ConflictError(`Já existe enquadramento na SUP do Município ${data.codMun} com vigência em comum ('${conflito.id}', desde ${conflito.vigenteDesde}): apague-o antes.`);
  }

  private async audit(tx: Prisma.TransactionClient, scope: AccountingScope, eventType: string, row: IssUniprofissionalEnquadramento): Promise<void> {
    await this.auditService.append(tx, scope, {
      actorUserId: scope.actorUserId,
      eventType,
      targetType: 'iss_uniprofissional_enquadramento',
      targetId: row.id,
      payload: {
        codMun: row.codMun,
        subitem: row.subitem,
        profissionaisHabilitados: String(row.profissionaisHabilitados),
        documentoTipo: row.documentoTipo,
        sourceDocumentId: row.sourceDocumentId,
        vigenteDesde: row.vigenteDesde,
        vigenteAte: row.vigenteAte ?? '',
      },
    });
  }
}

const toView = (r: IssUniprofissionalEnquadramento): IssUniprofissionalEnquadramentoView => ({
  id: r.id,
  codMun: r.codMun,
  subitem: r.subitem,
  profissionaisHabilitados: r.profissionaisHabilitados,
  documentoTipo: r.documentoTipo,
  sourceDocumentId: r.sourceDocumentId,
  vigenteDesde: r.vigenteDesde,
  vigenteAte: r.vigenteAte,
  updatedAt: r.updatedAt.toISOString(),
});
