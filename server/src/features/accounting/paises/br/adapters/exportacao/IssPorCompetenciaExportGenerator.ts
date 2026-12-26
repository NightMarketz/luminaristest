import type { FiscalDocument, LegalParameter } from 'generated/prisma';
import { ForbiddenError } from '../../../../../../lib/errors';
import type { OutTable } from '../../../../../../lib/spreadsheet';
import type { AccountingScope } from '../../../../../platform/public/accountingScope.types';
import { agregarIssPorCompetencia, ISS_COLUMNS, municipioDeIncidencia, type IssDocInput } from '../../../../models/issCompetencia';
import { listaLc116De, type ListaLc116 } from '../../../../models/lc116ListaNacional';
import type { IAccountingPolicy } from '../../../../policies/IAccountingPolicy';
import type { ExportGenerator, ExportWindowInput } from '../../../../ports/ExportGeneratorRegistry';
import { NOTA_VALIDA_STATUSES, statusDeAutorizacao, type FiscalDocumentStatus } from '../../../../repositories/IFiscalDocumentRepository';
import type { IssRetidoConferencia } from '../../../../services/IssRetidoContabilService';

/** Leituras que `EXPORT_ISS_BY_COMPETENCE` precisa: as notas (X7 Fase C PR-2, BRIEF C item 14, `IFiscalDocumentRepository`)
 *  e o que o razão tem do ISS retido delas (RETENCOES-FONTE item 30, `IssRetidoContabilService`). */
export interface IIssDocumentReader {
  findForIssReport(
    scope: AccountingScope,
    from: string,
    to: string,
    statuses: readonly FiscalDocumentStatus[],
  ): Promise<Array<FiscalDocument & { cLocPrestacao: string | null; cLocEmi: string | null }>>;
  conferirIssRetido(scope: AccountingScope, docs: readonly FiscalDocument[]): Promise<Map<string, IssRetidoConferencia>>;
}

/**
 * F-TC-3 (a): vale o status atual — `CANCELLED` sai. F-TC-4 (a): `AUTHORIZED_DIVERGENT` entra, contado à parte.
 * X11 PR-3 (dono 07/11, "Apuração"): a nota em análise fiscal (`CANCEL_ANALYSIS`) é válida no fisco e entra; divergente
 * se era divergente antes da análise (`statusDeAutorizacao`).
 */
const ISS_STATUSES: readonly FiscalDocumentStatus[] = NOTA_VALIDA_STATUSES;

/** X7 Fase C PR-2 (BRIEF C itens 13–20) — o ISS das NFS-e válidas por competência e município de incidência. */
export class IssPorCompetenciaExportGenerator implements ExportGenerator {
  readonly kind = 'EXPORT_ISS_BY_COMPETENCE';

  constructor(
    private readonly policy: Pick<IAccountingPolicy, 'canReadFiscalOperation'>,
    private readonly issDocuments: IIssDocumentReader,
    // Verificação legal 17/10/2026: lista LC116_SERVICO (li EP/LP) para o município do ISS (LC 116 art. 3º).
    private readonly legalParams: { fotografia(tabelas: readonly string[]): Promise<LegalParameter[]> },
  ) {}

  async generate(scope: AccountingScope, { periodStart, periodEnd }: ExportWindowInput): Promise<OutTable> {
    // Item 18: além do canRead do export(), a policy do documento fiscal.
    if (!this.policy.canReadFiscalOperation(scope)) {
      throw new ForbiddenError('Não autorizado a ler documentos fiscais.');
    }
    const docs = await this.issDocuments.findForIssReport(scope, periodStart, periodEnd, ISS_STATUSES);
    const conferencia = await this.issDocuments.conferirIssRetido(scope, docs);
    const legais = await this.legalParams.fotografia(['LC116_SERVICO']);
    const listas = new Map<string, ListaLc116>(); // lista vigente na competência de cada nota
    const inputs: IssDocInput[] = docs.map((d) => {
      const lista = listas.get(d.dCompet) ?? listaLc116De(legais, d.dCompet);
      listas.set(d.dCompet, lista);
      // LC 116 art. 3º: EP ⇒ cLocEmi, LP ⇒ cLocPrestacao, ambos do payload enviado. Se faltar, o invariante do
      // payload quebrou — erro com o id (500), nunca município inventado.
      const municipioIbge = municipioDeIncidencia(d, lista);
      if (municipioIbge === null) throw new Error(`Documento fiscal ${d.id} sem o município de incidência no payload da tentativa corrente.`);
      return {
        dCompet: d.dCompet, municipioIbge, tpRetISSQN: d.tpRetISSQN === 2 ? 2 : 1,
        vServCents: d.vServCents, baseIssCents: d.baseIssCents, vIssCents: d.vIssCents,
        divergente: statusDeAutorizacao(d) === 'AUTHORIZED_DIVERGENT',
        issRetidoLancadoCents: BigInt(conferencia.get(d.id)?.lancadoCents ?? 0),
        issRetidoComDiferenca: (conferencia.get(d.id)?.avisos.length ?? 0) > 0,
      };
    });
    const linhas = agregarIssPorCompetencia(inputs);
    const semIss = linhas.reduce((n, l) => n + l.documentosSemIss, 0);
    // Item 17: linha-meta no topo (mesmo precedente do EXPORT_ENTRY_SAMPLE); item 16 (F-TC-2 a): aviso quando há
    // nota autorizada sem vIss.
    const aviso = semIss > 0 ? `; aviso=${semIss} nota(s) autorizada(s) sem valor de ISS no retorno somam 0` : '';
    // RETENCOES-FONTE item 30: só avisa; o ISS da nota (`vIssCents`) fica como está.
    const comDiferenca = linhas.reduce((n, l) => n + l.issRetidoComDiferenca, 0);
    const avisoRetido = comDiferenca > 0
      ? `; avisoIssRetido=${comDiferenca} nota(s) com ISS retido diferente do lançado ou do descontado no recebimento (o aviso está em cada nota)`
      : '';
    const metaLine = `# kind=EXPORT_ISS_BY_COMPETENCE; periodStart=${periodStart}; periodEnd=${periodEnd}; documentos=${inputs.length}; documentosSemIss=${semIss}; geradoEm=${new Date().toISOString()}${aviso}${avisoRetido}`;
    const dataRows: OutTable['rows'] = linhas.map((l) => [
      l.competencia, l.municipioIbge, l.retido ? 'true' : 'false', l.documentos, l.documentosSemIss, l.divergentes,
      l.vServCents, l.baseIssCents, l.vIssCents, l.issRetidoLancadoCents, l.issRetidoComDiferenca,
    ]);
    const table: OutTable = { headers: [metaLine], rows: [[...ISS_COLUMNS], ...dataRows] };
    return table;
  }
}
