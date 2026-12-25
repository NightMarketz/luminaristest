import type { AccountantAssignment, FiscalDocument, TaxAssessment, TaxOptimizationSuggestion } from 'generated/prisma';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import { scopeDay } from '../../platform/public/dates';
import type { NaturezaServico } from './retencaoParams';
import type { TaxPractice } from './taxOptimization';

/**
 * FIX-TESTES item 5, lotes 6 e 7 — o nome pelo qual a mensagem de erro cita um registro (F-MSG-2 a1): nunca o id interno.
 * Registro lido fora da unidade do pedido sai sem nome nem número: quem pediu pode não ter acesso à outra unidade.
 */

/** Dia-calendário ('AAAA-MM-DD' ou Date à meia-noite UTC) em dd/mm/aaaa. Instante real passa antes por `scopeDay`. */
export const dataBr = (dia: string | Date): string => (typeof dia === 'string' ? dia : dia.toISOString()).slice(0, 10).split('-').reverse().join('/');

/** 'T01' → "do 1º trimestre/2026"; 'A00' → "do ajuste anual/2026"; 'A02', 'M02' → "de 02/2026". */
export function periodoDaApuracao(ano: number, periodo: string): string {
  if (periodo.startsWith('T')) return `do ${Number(periodo.slice(1))}º trimestre/${ano}`;
  return periodo === 'A00' ? `do ajuste anual/${ano}` : `de ${periodo.slice(1)}/${ano}`;
}

/** Apuração de IRPJ, CSLL, PIS ou COFINS (`periodo`) ou de IBS/CBS (`mes`): tributo + período. */
type ApuracaoCitada = Pick<TaxAssessment, 'unitId' | 'tributo' | 'anoCalendario'> & ({ periodo: string } | { mes: number });

export const mesmaUnidade = (scope: Pick<AccountingScope, 'unitId'>, row: { unitId: string }): boolean => row.unitId === scope.unitId;

export function describeApuracao(scope: Pick<AccountingScope, 'unitId'>, row: ApuracaoCitada): string {
  if (!mesmaUnidade(scope, row)) return 'outra apuração';
  const periodo = 'mes' in row ? `M${String(row.mes).padStart(2, '0')}` : row.periodo;
  return `apuração de ${row.tributo} ${periodoDaApuracao(row.anoCalendario, periodo)}`;
}

/** As apurações citadas, sem repetir rótulo: duas de outra unidade saem como um só "outra apuração". */
export const describeApuracoes = (scope: Pick<AccountingScope, 'unitId'>, rows: ApuracaoCitada[]): string =>
  [...new Set(rows.map((r) => describeApuracao(scope, r)))].join(', ');

/** Recusa de `supersedesIds` que não casa com as vivas do período: nomeia as vivas, sem repetir os ids do pedido. */
export function supersedesNaoCasa(scope: Pick<AccountingScope, 'unitId'>, periodo: string, vivas: ApuracaoCitada[]): string {
  return vivas.length === 0
    ? `supersedesIds: ${periodo} não tem apuração confirmada para substituir.`
    : `supersedesIds não é a apuração CONFIRMED viva de ${periodo} (${describeApuracoes(scope, vivas)}).`;
}

/**
 * "da apuração … (lançamento nº 3 de 31/03/2026 — Provisão de IRPJ — T01/2026)": a apuração e o lançamento que ela gerou.
 * A descrição gravada no Diário termina em "(apuração <id>)"; o sufixo sai só daqui, o lançamento não muda.
 */
export function daApuracaoComLancamento(
  scope: Pick<AccountingScope, 'unitId'>,
  row: ApuracaoCitada & { id: string },
  entry: { entryNumber: number | null; date: Date; description: string },
): string {
  if (!mesmaUnidade(scope, row)) return 'de outra apuração';
  const numero = entry.entryNumber === null ? 'lançamento sem número' : `lançamento nº ${entry.entryNumber}`;
  return `da ${describeApuracao(scope, row)} (${numero} de ${dataBr(entry.date)} — ${entry.description.replace(` (apuração ${row.id})`, '')})`;
}

/** "Maria Contadora, iniciada em 10/03/2026"; nunca aceita ⇒ "…, com convite de 02/04/2026"; contato sem nome ⇒ "contador". */
export function describeAtribuicao(scope: AccountingScope, a: Pick<AccountantAssignment, 'activeFrom' | 'createdAt'>, nome: string | undefined): string {
  const inicio = a.activeFrom ? `iniciada em ${dataBr(scopeDay(scope, a.activeFrom))}` : `com convite de ${dataBr(scopeDay(scope, a.createdAt))}`;
  return `${nome || 'contador'}, ${inicio}`;
}

const PRATICA_PT: Record<TaxPractice, string> = {
  CRITERIO_CARGA: 'rateio do combo pela carga tributária',
  COMBO_DESCONTO_ALOCADO: 'desconto alocado no combo',
  PRINCIPAL_ACESSORIO: 'venda principal e acessória',
  SEGREGACAO_NCM: 'segregação da receita por NCM',
  FATOR_R_FOLHA: 'fator R pela folha',
  TROCA_DE_REGIME: 'troca de regime tributário',
  REMUNERACAO_SOCIO: 'remuneração do sócio',
  SALAO_PARCEIRO_CONTRATO: 'contrato de salão-parceiro',
  SUBLIMITE: 'sublimite do Simples',
  INTERDEPENDENCIA: 'interdependência entre empresas',
  RETENCAO_SOFRIDA: 'retenção sofrida',
  CREDITO_NAO_TOMADO: 'crédito não tomado',
  PRESUNCAO_HOSPITALAR: 'presunção de serviço hospitalar',
  ISS_UNIPROFISSIONAL: 'ISS de sociedade uniprofissional',
  NFSE_PACOTE_POR_CONSUMO: 'NFS-e do pacote por consumo',
  NBS_SAUDE_2027: 'NBS de saúde em 2027',
  ENQUADRAMENTO_SERVICO: 'enquadramento do serviço',
};

/** Sugestão de economia: tipo + período (competência ou ano de que ela trata; nas demais, o dia em que foi feita). */
export function describeSugestao(
  scope: AccountingScope,
  s: Pick<TaxOptimizationSuggestion, 'practice' | 'subjectType' | 'subjectId' | 'createdAt'>,
): string {
  const tipo = `sugestão "${(PRATICA_PT as Record<string, string | undefined>)[s.practice] ?? s.practice}"`;
  if (s.subjectType === 'COMPETENCIA') return `${tipo} da competência ${s.subjectId.split('-').reverse().join('/')}`;
  return s.subjectType === 'ANO' ? `${tipo} do ano de ${s.subjectId}` : `${tipo} de ${dataBr(scopeDay(scope, s.createdAt))}`;
}

const DOCUMENTO_PT: Record<string, string> = { NFSE: 'NFS-e', NFE: 'NF-e', NFCE: 'NFC-e' };

/** "NFS-e nº 42, série 3"; sem número, "NFS-e de 14/09/2026"; de outra unidade, "outro documento". */
export function describeDocumentoFiscal(
  scope: Pick<AccountingScope, 'unitId'>,
  d: Pick<FiscalDocument, 'unitId' | 'kind' | 'nNFSe' | 'numero' | 'serie' | 'dCompet'>,
): string {
  if (!mesmaUnidade(scope, d)) return 'outro documento';
  const numero = d.kind === 'NFSE' ? d.nNFSe : d.numero;
  return `${DOCUMENTO_PT[d.kind] ?? d.kind} ${numero ? `nº ${numero}, série ${d.serie}` : `de ${dataBr(d.dCompet)}`}`;
}

/** Serviços do benefício municipal de ISS. Lista vazia = o benefício vale para todos. */
export const describeServicos = (prefixos: readonly string[]): string =>
  prefixos.length === 0 ? 'todos os serviços' : `${prefixos.length === 1 ? 'serviço' : 'serviços'} ${prefixos.join(', ')}`;

export const NATUREZA_SERVICO_PT: Record<NaturezaServico, string> = {
  SERVICO_PROFISSIONAL: 'serviço profissional',
  LIMPEZA_CONSERVACAO_SEGURANCA_LOCACAO: 'limpeza, conservação, segurança, vigilância ou locação de mão de obra',
  COMISSAO_PROPAGANDA: 'comissão ou propaganda',
  CESSAO_MAO_DE_OBRA: 'cessão de mão de obra',
  TRABALHO_NAO_ASSALARIADO_PF: 'trabalho não assalariado de pessoa física',
  OUTRO: 'outro serviço',
};

/** Vigência de/até no texto: "vigente desde 01/01/2026, em aberto" ou "vigente de 01/01/2026 a 31/12/2026". */
export const describeVigencia = (desde: string, ate: string | null): string =>
  ate ? `vigente de ${dataBr(desde)} a ${dataBr(ate)}` : `vigente desde ${dataBr(desde)}, em aberto`;
