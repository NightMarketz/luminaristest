/**
 * SimplesApuracaoService — apuração mensal do Simples Nacional ME/EPP (nó X14, PR-3, BRIEF itens 17–21, 23). FIRST-CLASS
 * PRISMA (`SimplesApuracao`, B-1 → c). O cálculo é o puro do PR-1 (`apurar`); este serviço monta a entrada a partir das
 * entradas do PR-2 (subrazão, histórico, segregação, parcerias) e grava só no registro do DAS oficial (B-2 → a).
 *
 * atomicUntil: postEntry
 *   commit 1 — razão: estorno da provisão da substituída (tx própria, idempotente) e postEntry(sourceType=
 *              'simples.das.provision', sourceId=<id da apuração>) no último dia da competência, D dedução da receita /
 *              C Simples a recolher pelo valor OFICIAL (F-SN-10 → a); gate de período dentro do postEntry
 *              teste: simplesApuracao.integration.test.ts › "item 21: provisão pelo valor oficial; substituição estorna a anterior — 1 provisão viva"
 *              teste: simplesApuracao.integration.test.ts › "item 21: sem contas no perfil ⇒ o DAS fica registrado, provisão pendente"
 *              CICLO-FISCAL item 17b: antes do DAS, a rotina lança a estimada ('simples.das.provision.estimate',
 *              sourceId=<ocorrência>:v<n>); a prévia mudou ⇒ estorna a v<n> e lança a v<n+1>
 *              teste: simplesProvisaoEstimada.integration.test.ts › "a prévia mudou antes do DAS: a v1 é estornada e a v2 fica viva"
 *              o DAS chegou: competência aberta ⇒ estorna a estimada e lança a oficial; fechada ⇒ a estimada fica e só a
 *              diferença vai ao 1º período aberto ('simples.das.provision.adjust', sourceId=<id da apuração>); fechada em
 *              definitivo e sem estimada ⇒ o que falta entra do mesmo jeito, mas só até o fim do ano da competência
 *              o DAS não vem mais (a empresa saiu do Simples) ⇒ a rotina estorna a estimada, achada pelo razão
 *              teste: simplesProvisaoEstimada.integration.test.ts › "saiu do Simples: a rotina estorna a estimada, mesmo desligada; de volta ao Simples, lança outra"
 *              teste: simplesProvisaoEstimada.integration.test.ts › "DAS com a competência aberta: a estimada é estornada e só a oficial fica viva"
 *              teste: simplesProvisaoEstimada.integration.test.ts › "DAS com a competência fechada: a estimada fica e a diferença, com sinal, vai ao 1º período aberto"
 *              teste: simplesProvisaoEstimada.integration.test.ts › "sem estimada, fechada em definitivo: a provisão entra no 1º mês aberto do ano, cita a competência e o DAS, e repetir não duplica"
 *   commit 2 — subrazão: CAS provisaoEntryId `where null` (a oficial, o ajuste ou, sem diferença, a que ficou na competência)
 *              teste: simplesApuracao.integration.test.ts › "item 21 (reconcile): repetir o PUT com o mesmo DAS completa a provisão sem linha nova"
 *   reconcile — repetir o PUT com o mesmo número e valor não cria linha: só completa a provisão (idempotente pela fonte); com
 *              a família SIMPLES ligada, a passada seguinte da rotina também a completa
 *              teste: simplesApuracao.integration.test.ts › "item 21 (reconcile): repetir o PUT com o mesmo DAS completa a provisão sem linha nova"
 *              teste: simplesProvisaoEstimada.integration.test.ts › "queda entre dois commits: a passada seguinte completa sem duplicar"
 *   fora da tx — o registro (supersede + linha nova + auditoria) commita ANTES, num runTransaction próprio, com o gate
 *              re-checado dentro dele (as receitas mensais relidas na tx têm de ser as do cálculo); falha da provisão não o
 *              desfaz
 *              teste: simplesApuracao.integration.test.ts › "item 20: gate dentro da tx — entrada mudou entre o cálculo e o registro ⇒ 409, nada gravado"
 */
import type { Prisma, ReceitaFiscalLinha, SalaoParceriaContrato, SimplesApuracao } from 'generated/prisma';
import { AccountingPeriodNotOpenError, AppError, ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../lib/errors';
import logger from '../../../lib/logger';
import { dataDoMarco, inicioLc214Competencia, rotuloDoMarco, vesperaDoMarco } from '../models/marcoLegal';
import { ParametroLegalAusenteError, linhaLegalVigente, parametrosUsados, type LinhaLegal } from '../../legalParameters/models/legalParameter';
import type { AccountingLegalTable } from '../models/legalTables';
import type { LegalParameterService } from '../../legalParameters/services/LegalParameterService';
import { apurar, apurarSimei, janelaRbt12, type ApuracaoInput, type ApuracaoSimei, type ApuracaoCalculada, type AtividadeInput, type MesReceita, type NaturezaSimples, type TributoSimples } from '../models/simplesCalc';
import { normalizeNcm } from '../models/pisCofinsMonofasicoNcm';
import type { IProductFiscalProfileRepository } from '../repositories/IProductFiscalProfileRepository';
import { espelhoPgdas, type EspelhoAtividade } from '../models/simplesEspelho';
import { monthBounds, scopeToday } from '../../platform/public/dates';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import type { IAccountingPolicy } from '../policies/IAccountingPolicy';
import type { IAccountRepository } from '../repositories/IAccountRepository';
import type { ICompanyFiscalProfileRepository } from '../repositories/ICompanyFiscalProfileRepository';
import type { IFiscalProfileRepository } from '../repositories/IFiscalProfileRepository';
import type { IFiscalDocumentRepository } from '../repositories/IFiscalDocumentRepository';
import type { IReceitaFiscalRepository } from '../repositories/IReceitaFiscalRepository';
import type { IReceitaFiscalRecebimentoRepository } from '../repositories/IReceitaFiscalRecebimentoRepository';
import { baseCaixaDoPa, naoRecebidasAte, type BucketCaixa, type ItemBaseCaixa, type PerfilCaixaAno, type RecebimentoCaixa, type VendaCaixa } from '../models/simplesCaixa';
import type { IServiceFiscalProfileRepository } from '../repositories/IServiceFiscalProfileRepository';
import type { ISimplesApuracaoRepository } from '../repositories/ISimplesApuracaoRepository';
import type { ISimplesEntradasRepository } from '../repositories/ISimplesEntradasRepository';
import type { IPartnerRepository } from '../repositories/IPartnerRepository';
import type { IPostingRepository } from '../repositories/IPostingRepository';
import type { IAccountingPeriodRepository } from '../repositories/IAccountingPeriodRepository';
import type { IJournalEntryRepository, JournalEntryWithPostings } from '../repositories/IJournalEntryRepository';
import type { PostEntryInput } from '../dtos/PostingDto';
import { LEDGER_STATUSES } from '../models/ledgerStatus';
import type { OutraParticipacao } from '../dtos/PartnerDto';
import { alertasDeParceria, type ContratoParceria, type SocioComParticipacoes } from '../models/taxOptimizationAlertas';
import { limitesDoSimples } from '../paises/br/domain/limitesDoSimples';
import type { IIssBeneficioMunicipalRepository } from '../repositories/IIssBeneficioMunicipalRepository';
import { beneficioDaAtividade, excecaoPisoIss, type BeneficioCadastrado } from '../models/issBeneficio';
import { issAliquotaMinBp } from '../models/issLimite';
import { issExtinto } from '../models/issTransicao';
import { toBeneficio } from './IssBeneficioMunicipalService';
import { TABELA_ANEXO_XI, anexoXiVigente, cnaesForaDoAnexo, enquadramentoDasOcupacoes, transportadorNaTabelaB, ocupacoesExcluidas, type OcupacaoAnexoXi } from '../models/meiAnexoXi';
import type { IssBeneficioTipo } from '../dtos/IssBeneficioMunicipalDto';
import type { AuditService } from '../../platform/public/audit';
import type { PostingService } from './PostingService';
import type { ReceitaFiscalService } from './ReceitaFiscalService';
import type { SimplesEntradasService } from './SimplesEntradasService';
import { excluirDoMotivo, type AlertaSimples, type ChecklistParceria, type BaseCaixa, type CodigoAlertaSimples, type ImpedimentoCaixa, type SimplesDasRegistro, type SimplesSegregacaoParcela } from '../dtos/SimplesDto';
import { SOURCE_TYPE_SIMPLES_DAS, type DocumentoRef } from '../dtos/SourceDocumentUploadDto';
import type { SourceDocumentUploadService } from './SourceDocumentUploadService';

export const SIMPLES_DAS_PROVISION_SOURCE_TYPE = 'simples.das.provision';
/** CICLO-FISCAL item 17b: a estimada da rotina e, com a competência já fechada no registro do DAS, o que falta até ele. */
export const SIMPLES_DAS_ESTIMATE_SOURCE_TYPE = 'simples.das.provision.estimate';
export const SIMPLES_DAS_ADJUST_SOURCE_TYPE = 'simples.das.provision.adjust';
/** BRIEF item 24: SIMPLES_DAS_REGISTRADO / SIMPLES_DAS_SUBSTITUIDO, no padrão de nome da allowlist. */
export const SIMPLES_DAS_REGISTRADO = 'tax.simples_das.registrado';
export const SIMPLES_DAS_SUBSTITUIDO = 'tax.simples_das.substituido';
/** BE-INCR-SOURCE-DOCUMENT-UPLOAD F-SD-8 (a): documento anexado a um DAS já registrado (ramo idempotente). */
export const SIMPLES_DAS_DOCUMENTO_ANEXADO = 'tax.simples_das.documento_anexado';

// Onda 3.2 fatia 4: + MARCO_LEGAL (o 1º PA da redação da LC 214 sobre o RBT12 é linha, não literal).
const TABELAS: readonly AccountingLegalTable[] = ['SIMPLES_ANEXO_FAIXA', 'SIMPLES_ANEXO_REPARTICAO', 'SIMPLES_TETO_ISS', 'SIMPLES_ENQUADRAMENTO', 'SIMPLES_LIMITE', 'ISS_LIMITE', 'MARCO_LEGAL'];

export type { AlertaSimples, CodigoAlertaSimples } from '../dtos/SimplesDto';
/** Item 20: alertas que impedem o registro do DAS. */
export const BLOQUEANTES: readonly CodigoAlertaSimples[] = ['TIEOUT_DIVERGENTE', 'RBT12_INCOMPLETO', 'ATIVIDADE_SEM_ANEXO'];

/** BRIEF §3 `ApuracaoSimples` — ME/EPP (o MEI é `ApuracaoMei`, PR-4). */
export interface ApuracaoSimples extends Omit<ApuracaoCalculada, 'mesesFaltantes'> {
  /** X14-CAIXA item 15: o regime da receita do PA (perfil do ano). */
  regimeApuracao: 'COMPETENCIA' | 'CAIXA';
  /** Só no CAIXA: a base do DAS pela receita recebida (+ art. 20). */
  baseCaixa: BaseCaixa | null;
  /** Só no CAIXA, no PA anterior aos efeitos do impedimento (art. 20 IV): fora do DAS. */
  impedimentoCaixa: ImpedimentoCaixa | null;
  espelho: EspelhoAtividade[];
  /**
   * `documento`: BE-INCR-SOURCE-DOCUMENT-UPLOAD F-SD-9 (a) — o PDF do DAS para o FE baixar pelo GET /attachments/:id.
   * `provisaoPendenteMotivo`: texto para a pessoa, do estado de agora; `null` sem pendência.
   */
  dasOficial: { id: string; numeroDocumento: string; valorCents: number; vencimento: string; provisaoPendente: boolean; provisaoPendenteMotivo: string | null; documento: DocumentoRef } | null;
  divergenciaCents: number | null;
  tieOut: { subrazaoCents: number; razaoCents: number; ok: boolean };
  alertas: AlertaSimples[];
}

/** CICLO-FISCAL PR-1 — o DAS calculado que a rotina do calendário guarda na ocorrência. */
export interface DasDoSistema {
  /** O DAS do MEI é valor fixo: a receita não é a base dele. */
  mei: boolean;
  receitaCents: string;
  totalCents: string;
  alertas: AlertaSimples[];
  parametrosSha256: string;
}

/** X14 PR-4 (itens 25, 26, 31) — a apuração do SIMEI: valor fixo, receita do ano para o limite e a conferência NFS-e. */
export interface ApuracaoMei extends ApuracaoSimei {
  enquadramento: { contribuinteIcms: boolean; contribuinteIss: boolean };
  receitaPaCents: number;
  receitaAcumuladaAnoCents: number;
  limiteAnoCents: number;
  dasOficial: ApuracaoSimples['dasOficial'];
  divergenciaCents: number | null;
  alertas: AlertaSimples[];
}

/**
 * X14 PR-4 (item 29; correções do dono 09/10, F-PR4-1..6) — SUGESTÃO da alíquota para o documento fiscal da prestação no
 * mês, com a memória de cálculo. Quem informa e responde pela alíquota é o prestador (LC 123 art. 21 § 4º VI).
 */
export interface AliquotasSimples {
  competencia: string;
  /** O PA cuja faixa vale (= `periodoApuracao`); no mês de início, a própria competência. */
  mesReferencia: string;
  sugestao: true;
  /** INICIO_ATIVIDADE (§ 4º II, 2%) · FAIXA_MES_ANTERIOR (§ 4º I red. LC 155, até 2026) · FAIXA_MES_PRESTACAO (red. LC 227, 2027+). */
  regra: 'INICIO_ATIVIDADE' | 'FAIXA_MES_ANTERIOR' | 'FAIXA_MES_PRESTACAO';
  periodoApuracao: string | null;
  rbt12Cents: number | null;
  janelaRbt12: ApuracaoCalculada['janelaRbt12'] | null;
  atividades: Array<{
    anexo: string | null;
    natureza: NaturezaSimples;
    cTribNac: string | null;
    faixa: number | null;
    fatorR: string | null;
    aliquotaEfetiva: string | null;
    issRetencao: string | null;
    /** SIMPLES-PISO-ANEXO-XI bloco 1 (item 4): o benefício municipal vigente — a legislação vai no documento (art. 27 § 1º). */
    beneficioMunicipal: { legislacao: string; tipo: IssBeneficioTipo; pisoAplicado: boolean; excecaoPiso: boolean } | null;
    pTotTribSNSugerido: string | null;
    creditoAdquirente: { ICMS: string | null; IBS: string | null; CBS: string | null } | null;
  }>;
  avisos: string[];
  alertas: AlertaSimples[];
}

/** F-PR4-6: a rota sugere; o prestador responde pela alíquota informada. */
const AVISOS_ALIQUOTA = [
  'Sugestão: a alíquota informada no documento fiscal é responsabilidade do prestador; informada a menor, a diferença é recolhida em guia do Município (LC 123 art. 21 § 4º VI; Res. CGSN 140 art. 27 VI).',
  'O Município pode fixar critério próprio de informação da alíquota (Res. CGSN 140 art. 27 § 2º).',
  'Isenção ou redução municipal do ISS cadastrada reduz o percentual efetivo do ISS da faixa (Res. CGSN 140 art. 32 § 1º), sem resultar em menos de 2%, exceto nos subitens 7.02, 7.05 e 16.01 (art. 31 p.ú.; LC 116 art. 8º-A § 1º); informe no documento a alíquota e a legislação concessiva (art. 27 § 1º). Valor fixo municipal não entra na sugestão.',
];
const AVISO_INICIO =
  'Mês de início de atividade (abertura do CNPJ, Res. CGSN 140 art. 2º V): 2% (LC 123 art. 21 § 4º II); a diferença para a alíquota apurada é recolhida no mês seguinte em guia do Município (§ 4º III).';

const proximo = (m: string, d: number): string => {
  const [a, mm] = m.split('-').map(Number);
  const t = a * 12 + (mm - 1) + d;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
};
const meses = (de: string, ate: string): string[] => {
  const out: string[] = [];
  for (let m = de; m <= ate; m = proximo(m, 1)) out.push(m);
  return out;
};
const fimDoMes = (comp: string): string => monthBounds(Number(comp.slice(0, 4)), Number(comp.slice(5, 7))).to.toISOString().slice(0, 10);

const viva = (e: JournalEntryWithPostings): boolean => e.reversedById === null;
const valorDe = (e: JournalEntryWithPostings): bigint => e.postings.reduce((soma, p) => soma + p.debitCents, 0n);
const mesAno = (comp: string): string => `${comp.slice(5, 7)}/${comp.slice(0, 4)}`;
const citacaoDo = (das: SimplesApuracao): string => `(DAS ${das.numeroDocumento}, apuração ${das.id})`;

/** O que falta fazer no razão para a provisão valer o DAS: `pronto` já está lá; senão, `nova` entra depois dos `estornos`. */
interface PlanoDaProvisao {
  pronto?: JournalEntryWithPostings;
  nova?: PostEntryInput;
  estornos: Estorno[];
  motivo: string;
}
interface Estorno {
  id: string;
  dia: string;
}

interface ContasDaProvisao {
  deducao: string;
  recolher: string;
}

/** Receita mensal (centavos) que o cálculo usou, por competência — a impressão digital do gate dentro da tx. */
type Receitas = Map<string, bigint>;

interface Montagem {
  calculada: ApuracaoCalculada;
  entrada: AtividadeInput[];
  receitas: Receitas;
  /** Item 20 — as entradas lidas (histórico, subrazão, linhas do PA, contratos, segregação, início de atividade). */
  impressao: string;
  alertas: AlertaSimples[];
  tieOut: { subrazaoCents: number; razaoCents: number; ok: boolean };
  /** SIMPLES-PISO-ANEXO-XI bloco 1: benefício municipal por atividade (`natureza|cTribNac`). */
  beneficios: Map<string, BeneficioCadastrado>;
  regimeApuracao: 'COMPETENCIA' | 'CAIXA';
  baseCaixa: BaseCaixa | null;
  impedimentoCaixa: ImpedimentoCaixa | null;
  /** EFICIENCIA-FISCAL PR-3 (item 15): a entrada exata que foi ao `apurar` (null quando a atividade ficou sem anexo). */
  apuracaoInput: ApuracaoInput | null;
  linhasLegais: LinhaLegal[];
  /**
   * EFICIENCIA-FISCAL PR-4 item 23 (D-2026-10-28-EFICIENCIA-FISCAL-PR4-EXECUCAO #6): o DAS da mesma entrada sem as marcas de
   * segregação (`excluir = []`); null quando nenhuma parcela é segregada ou o cálculo não fechou.
   */
  dasSemSegregacaoCents: number | null;
  /** A base do DAS no PA (competência: receita do mês; caixa: recebido) — a alíquota efetiva do relatório. */
  receitaPaCents: number;
}

/** A linha que vira atividade: a do subrazão (competência) ou a composta da base caixa (X14-CAIXA item 8). */
type LinhaBase = Pick<ReceitaFiscalLinha, 'natureza' | 'cTribNac' | 'receitaCents' | 'cotaProfissionalCents' | 'parceriaContratoId' | 'excluir' | 'productRef'>;
/** EFICIENCIA-FISCAL PR-2 (item 13): as marcas gravadas pela subrazão (`segregacaoPorNcm`), em ordem estável. */
const marcas = (excluir: unknown): TributoSimples[] => (Array.isArray(excluir) ? [...(excluir as TributoSimples[])].sort() : []);
const chaveMarcas = (m: readonly TributoSimples[]) => m.join('+');
const MEIOS_CARTAO = new Set(['Debit Card', 'Credit Card']);
const ART20_CHAVE: Partial<Record<BucketCaixa, keyof BaseCaixa['art20Cents']>> = {
  PARCELA_VENCIDA: 'parcelaVencida',
  ENCERRAMENTO: 'encerramento',
  RETORNO_COMPETENCIA: 'retornoCompetencia',
  EXCLUSAO: 'exclusao',
};

/**
 * X14-CAIXA item 8 — compõe o valor de cada item da base caixa pelas linhas VENDA da venda, na proporção valor ÷ receita
 * da venda (pagamento integral ⇒ a composição da venda vale inteira); a cota do parceiro sai na mesma proporção. O resíduo
 * de centavo fica na última linha. Recebimento sem linha de receita (venda anterior ao subrazão) vira serviço sem cTribNac,
 * como a venda sem itens classificáveis (`ratearReceita`).
 */
function comporItens(itens: readonly ItemBaseCaixa[], vendasPorId: ReadonlyMap<string, ReceitaFiscalLinha[]>): Array<{ item: ItemBaseCaixa; linhas: LinhaBase[] }> {
  return itens.map((item) => {
    const ls = vendasPorId.get(item.saleId) ?? [];
    const total = ls.reduce((s, l) => s + l.receitaCents, 0n);
    if (!item.venda || ls.length === 0 || total === 0n) {
      return { item, linhas: [{ natureza: 'SERVICO', cTribNac: null, receitaCents: item.valorCents, cotaProfissionalCents: 0n, parceriaContratoId: null, excluir: [], productRef: null }] };
    }
    let restoR = item.valorCents;
    let restoC = (ls.reduce((s, l) => s + l.cotaProfissionalCents, 0n) * item.valorCents) / total;
    const linhas = ls.map((l, i) => {
      const ultimo = i === ls.length - 1;
      const r = ultimo ? restoR : (l.receitaCents * item.valorCents) / total;
      const c = ultimo ? restoC : (l.cotaProfissionalCents * item.valorCents) / total;
      restoR -= r;
      restoC -= c;
      return { natureza: l.natureza, cTribNac: l.cTribNac, receitaCents: r, cotaProfissionalCents: c, parceriaContratoId: l.parceriaContratoId, excluir: l.excluir, productRef: l.productRef };
    });
    return { item, linhas };
  });
}
const liquido = (ls: readonly LinhaBase[]) => ls.reduce((s, l) => s + l.receitaCents - l.cotaProfissionalCents, 0n);

/** O que a base caixa do PA devolve à montagem (X14-CAIXA itens 8–14 e 18; A3). */
interface MontagemCaixa {
  linhas: LinhaBase[];
  baseCents: bigint;
  baseCaixa: Omit<BaseCaixa, 'receitaAuferidaPaCents'>;
  cartao: boolean;
  excluidoCompetenciaCents: bigint;
  vendas: Map<string, VendaCaixa>;
  linhasDasVendas: Map<string, ReceitaFiscalLinha[]>;
  recebimentosDaVenda: Map<string, RecebimentoCaixa[]>;
  perfil: (ano: number) => PerfilCaixaAno | null;
  impressao: unknown;
}

/** X14 PR-4 — o que a montagem do SIMEI devolve (a `impressao` é o gate do item 20, como na do ME/EPP). */
interface MontagemMei {
  calculada: ApuracaoSimei;
  linhasLegais: LinhaLegal[];
  impressao: string;
  alertas: AlertaSimples[];
  enquadramento: { contribuinteIcms: boolean; contribuinteIss: boolean };
  receitaPaCents: bigint;
  acumulado: bigint;
  limite: bigint;
}

/** EFICIENCIA-FISCAL PR-2 — o que os avisos de segregação leem do `ProductFiscalProfile`. */
export interface PerfilProdutoSegregacao {
  ncm: string;
  csosn: string | null;
}

const reais = (c: bigint) => `R$ ${(Number(c) / 100).toFixed(2)}`;

/**
 * EFICIENCIA-FISCAL PR-2 (itens 13–14; ADR D7, I-8, §12 "segregação errada por NCM") — avisos da segregação, puros sobre as
 * linhas da base do PA (receita líquida da cota), a declaração manual e o perfil dos produtos:
 * - `SEM_NCM` (WARNING): revenda sem produto ou sem NCM válida no perfil — nada derivado, a receita vai cheia ao DAS;
 * - `ICMS_ST_NAO_CONFERIDA` (INFO): produto com CSOSN 500 sem linha PUBLISHED de ST na UF — o ICMS fica no DAS
 *   (D-2026-10-27-EFICIENCIA-FISCAL-PR2-EXECUCAO, decisão 2);
 * - `SEGREGACAO_DIVERGE` (WARNING): há declaração manual e ela difere da derivada, por conjunto de tributos — a manual prevalece;
 * - `SEGREGACAO_INDEVIDA` (WARNING): a manual declara como monofásica mais receita do que a NCM sustenta (derivada + revenda
 *   sem NCM) — LC 123 art. 29 V (exclusão de ofício).
 */
export function alertasDeSegregacao(
  manual: readonly SimplesSegregacaoParcela[],
  linhas: readonly LinhaBase[],
  perfis: ReadonlyMap<string, PerfilProdutoSegregacao>,
): AlertaSimples[] {
  const out: AlertaSimples[] = [];
  const revenda = linhas.filter((l) => l.natureza === 'REVENDA' && !l.parceriaContratoId);
  const liq = (l: LinhaBase) => l.receitaCents - l.cotaProfissionalCents;
  const semNcm = revenda.filter((l) => !l.productRef || !normalizeNcm(perfis.get(l.productRef)?.ncm));
  const semNcmCents = semNcm.reduce((x, l) => x + liq(l), 0n);
  if (semNcm.length > 0 && semNcmCents > 0n) {
    out.push({ severity: 'WARNING', codigo: 'SEM_NCM', detalhe: `${reais(semNcmCents)} de revenda sem NCM no perfil fiscal do produto: sem segregação derivada (monofásico/ICMS-ST) — cadastre o perfil ou declare na segregação manual` });
  }
  const stNaoConferida = revenda.filter((l) => l.productRef && perfis.get(l.productRef)?.csosn === '500' && !marcas(l.excluir).includes('ICMS'));
  const stCents = stNaoConferida.reduce((x, l) => x + liq(l), 0n);
  if (stCents > 0n) {
    out.push({ severity: 'INFO', codigo: 'ICMS_ST_NAO_CONFERIDA', detalhe: `${reais(stCents)} de revenda com CSOSN 500 sem ICMS-ST conferido para a NCM na UF da unidade: o ICMS fica no DAS — declare na segregação manual se a ST foi retida (LC 123 art. 18 § 4º-A I)` });
  }
  if (manual.length === 0) return out;

  const derivada = new Map<string, bigint>();
  for (const l of linhas) {
    const m = marcas(l.excluir);
    if (m.length > 0) derivada.set(chaveMarcas(m), (derivada.get(chaveMarcas(m)) ?? 0n) + liq(l));
  }
  const declarada = new Map<string, bigint>();
  for (const p of manual) {
    const k = chaveMarcas([...excluirDoMotivo(p.motivo)].sort());
    declarada.set(k, (declarada.get(k) ?? 0n) + BigInt(p.receitaCents));
  }
  const chaves = [...new Set([...derivada.keys(), ...declarada.keys()])].sort();
  const diverge = chaves.filter((k) => (derivada.get(k) ?? 0n) !== (declarada.get(k) ?? 0n));
  if (diverge.length > 0) {
    out.push({
      severity: 'WARNING',
      codigo: 'SEGREGACAO_DIVERGE',
      detalhe: `a segregação manual prevalece sobre a derivada da NCM: ${diverge.map((k) => `${k} manual ${reais(declarada.get(k) ?? 0n)} × derivada ${reais(derivada.get(k) ?? 0n)}`).join('; ')}`,
    });
  }
  const mono = (m: ReadonlyMap<string, bigint>) => [...m.entries()].filter(([k]) => k.split('+').includes('PIS')).reduce((x, [, v]) => x + v, 0n);
  const sustentada = mono(derivada) + semNcmCents;
  if (mono(declarada) > sustentada) {
    out.push({
      severity: 'WARNING',
      codigo: 'SEGREGACAO_INDEVIDA',
      detalhe: `${reais(mono(declarada))} declarados como monofásicos, mas a NCM dos produtos sustenta ${reais(sustentada)}: segregação indevida pode levar à exclusão do Simples (LC 123 art. 29 V)`,
    });
  }
  return out;
}

export class SimplesApuracaoService {
  constructor(
    private readonly repo: ISimplesApuracaoRepository,
    private readonly entradasRepo: Pick<ISimplesEntradasRepository, 'findHistorico' | 'findHistoricoTx' | 'findSegregacao' | 'findParceriaMesmoRemovida' | 'listParcerias' | 'sourceDocumentExists'>,
    private readonly receitaRepo: Pick<IReceitaFiscalRepository, 'findByCompetencia' | 'somaPorCompetencia' | 'findVendasEntre' | 'findLinhasDasVendas'>,
    private readonly receitaFiscal: Pick<ReceitaFiscalService, 'tieOut'>,
    private readonly entradas: Pick<SimplesEntradasService, 'segregacaoDaCompetencia'>,
    private readonly companyProfileRepo: Pick<ICompanyFiscalProfileRepository, 'findByYear'>,
    private readonly fiscalProfileRepo: Pick<IFiscalProfileRepository, 'findByScope' | 'findManyByOwner'>,
    private readonly accountRepo: Pick<IAccountRepository, 'findById'>,
    private readonly legalParams: Pick<LegalParameterService, 'fotografia'>,
    private readonly postingService: Pick<PostingService, 'postEntry' | 'reverseEntry' | 'validateEntry'>,
    private readonly auditService: AuditService,
    private readonly policy: IAccountingPolicy,
    private readonly fiscalDocumentRepo: Pick<IFiscalDocumentRepository, 'somaNfseAutorizadaNaCompetencia'>,
    private readonly serviceFiscalRepo: Pick<IServiceFiscalProfileRepository, 'listByScope'>,
    /** SIMPLES-PISO-ANEXO-XI bloco 1 (F-PI-3 b): benefício municipal de ISS na retenção e na parcela ISS do DAS. */
    private readonly beneficioRepo: Pick<IIssBeneficioMunicipalRepository, 'listByScope'>,
    /** BE-INCR-SOURCE-DOCUMENT-UPLOAD F-SD-9 (a): o documento do DAS na visão. */
    private readonly documentos: Pick<SourceDocumentUploadService, 'documentosPorId'>,
    /** BE-INCR-SIMPLES-CAIXA PR-2 (item 8): os recebimentos de venda, base do DAS no regime de caixa. */
    private readonly recebimentoRepo: Pick<IReceitaFiscalRecebimentoRepository, 'findByCompetenciaCaixa' | 'findEstornadosNoMes' | 'findBySales'>,
    /** EFICIENCIA-FISCAL PR-2 (item 13): perfil do produto para os avisos `SEM_NCM` e `ICMS_ST_NAO_CONFERIDA`. */
    private readonly productFiscalRepo: Pick<IProductFiscalProfileRepository, 'findManyByProductRefs'>,
    /** EFICIENCIA-FISCAL PR-4 (item 20): sócios e as participações informadas, para o aviso de interdependência. */
    private readonly partnerRepo: Pick<IPartnerRepository, 'list'>,
    /** L-20261121-200757-976c: outra unidade da PJ com movimento na janela ⇒ 400, como o IRPJ (`TaxAssessmentService`). */
    private readonly postingRepo: Pick<IPostingRepository, 'unitIdsWithMovement'>,
    /** CICLO-FISCAL item 17b: as provisões que o razão já tem na competência, e o período que recebe a próxima. */
    private readonly journalRepo: Pick<IJournalEntryRepository, 'findManyBySource' | 'findLiveBySourceOfYear' | 'findById'>,
    private readonly periodRepo: Pick<IAccountingPeriodRepository, 'findByYearMonth' | 'findFirstOpenFrom'>,
  ) {}

  /** EFICIENCIA-FISCAL PR-2 (item 13): NCM e CSOSN dos produtos das linhas de revenda do PA. */
  private async perfisDosProdutos(scope: AccountingScope, linhas: readonly LinhaBase[], tx?: Prisma.TransactionClient): Promise<Map<string, PerfilProdutoSegregacao>> {
    const refs = [...new Set(linhas.filter((l) => l.natureza === 'REVENDA' && l.productRef).map((l) => l.productRef as string))];
    if (refs.length === 0) return new Map();
    return new Map((await this.productFiscalRepo.findManyByProductRefs(scope, refs, tx)).map((p) => [p.productRef, { ncm: p.ncm, csosn: p.csosn }]));
  }

  /** X14-CAIXA item 4: o controller roda o backfill dos recebimentos sob demanda antes da apuração CAIXA. */
  async regimeApuracaoDoPa(scope: AccountingScope, competencia: string): Promise<'COMPETENCIA' | 'CAIXA' | null> {
    this.assertRead(scope);
    const perfil = await this.companyProfileRepo.findByYear(scope, Number(competencia.slice(0, 4)));
    return perfil?.regime === 'SIMPLES' ? (perfil.simplesRegimeApuracao as 'COMPETENCIA' | 'CAIXA') : null;
  }

  /** Item 17 — POST …/apuracoes/:competencia/calcular: calcula sob demanda, nada é gravado (B-2 → a). */
  async calcular(scope: AccountingScope, competencia: string): Promise<ApuracaoSimples | ApuracaoMei> {
    this.assertRead(scope);
    if (await this.ehMei(scope, competencia)) return this.visaoMei(scope, competencia, await this.montarMei(scope, competencia));
    return this.visao(scope, competencia, await this.montar(scope, competencia));
  }

  /**
   * CICLO-FISCAL PR-1 (item 8) — o DAS do PA, SEM a policy de usuário (autor PLATFORM). Só o adaptador do ciclo chama.
   */
  async calcularPeloSistema(scope: AccountingScope, competencia: string): Promise<DasDoSistema> {
    const mei = await this.ehMei(scope, competencia);
    const m = mei ? await this.montarMei(scope, competencia) : await this.montar(scope, competencia);
    return {
      mei,
      receitaCents: m.receitaPaCents.toString(),
      totalCents: m.calculada.totalCalculadoCents.toString(),
      alertas: m.alertas,
      parametrosSha256: parametrosUsados(m.linhasLegais, `${competencia}-01`, fimDoMes(competencia)).sha256,
    };
  }

  /**
   * EFICIENCIA-FISCAL PR-3 (item 15) — a entrada da apuração do PA como o `apurar` a recebeu, para o simulador do fator r
   * (`TaxSimulationService`). Nada é gravado. MEI não tem fator r; atividade sem anexo ⇒ 400 nomeado.
   */
  async entradaParaSimulacao(scope: AccountingScope, competencia: string): Promise<{ input: ApuracaoInput; linhas: LinhaLegal[]; calculada: ApuracaoCalculada; alertas: AlertaSimples[] }> {
    this.assertRead(scope);
    if (await this.ehMei(scope, competencia)) throw new ValidationError(`${competencia}: o MEI recolhe valor fixo pelo SIMEI — sem fator r (LC 123 art. 18-A).`);
    const m = await this.montar(scope, competencia);
    if (!m.apuracaoInput) throw new ValidationError(`${competencia}: atividade sem anexo no Simples — corrija o cadastro antes de simular o fator r.`, undefined, 'ATIVIDADE_SEM_ANEXO');
    return { input: m.apuracaoInput, linhas: m.linhasLegais, calculada: m.calculada, alertas: m.alertas };
  }

  /** Item 18 — GET …/apuracoes/:competencia: o cálculo + espelho do PGDAS-D + DAS oficial registrado + divergência. */
  async obter(scope: AccountingScope, competencia: string): Promise<ApuracaoSimples | ApuracaoMei> {
    return this.calcular(scope, competencia);
  }

  /**
   * Item 19 — PUT …/apuracoes/:competencia/das: registra o DAS oficial e persiste a apuração (supersede da anterior).
   * O mesmo número e valor de novo = reconcile da provisão, sem linha nova.
   *
   * `confirmarIssRetido` (RETENCOES-FONTE item 25) roda depois da montagem e devolve a reconferência para a tx: assim a receita
   * (`impressao`) e as notas retidas que a pessoa conferiu são as mesmas que o registro grava.
   */
  async registrarDas(
    scope: AccountingScope,
    competencia: string,
    input: SimplesDasRegistro,
    confirmarIssRetido: () => Promise<(tx: Prisma.TransactionClient) => Promise<void>>,
  ): Promise<ApuracaoSimples | ApuracaoMei> {
    this.assertManage(scope);
    // BE-INCR-SOURCE-DOCUMENT-UPLOAD F-SD-4 (a) + F-SD-3 (a): o documento tem de ser um SD ativo desta unidade com
    // proveniência de DAS — antes da tx (mesma checagem do histórico; retirado/outra unidade/outro tipo = 404).
    const sourceDocumentId = input.sourceDocumentId ?? null;
    if (sourceDocumentId && !(await this.entradasRepo.sourceDocumentExists(scope, sourceDocumentId, SOURCE_TYPE_SIMPLES_DAS))) {
      throw new NotFoundError(`Documento de origem '${sourceDocumentId}' não encontrado nesta unidade.`);
    }
    const vigente = await this.repo.findConfirmada(scope, competencia);
    // Item 25: o DAS do MEI registra pela mesma rota (regime 'MEI'); o gate dentro da tx relê as entradas do SIMEI.
    const mei = await this.ehMei(scope, competencia);
    // A montagem recusa com 400 (perfil, PJ multiunidade): roda ANTES de qualquer gravação, inclusive no ramo idempotente.
    // A resposta é a visão desta mesma montagem — remontar depois de gravar devolveria 400 com o efeito já feito.
    const { m, responder }: {
      m: { calculada: ApuracaoCalculada | ApuracaoSimei; impressao: string; alertas: AlertaSimples[]; regimeApuracao?: 'COMPETENCIA' | 'CAIXA'; baseCaixa?: BaseCaixa | null; impedimentoCaixa?: ImpedimentoCaixa | null };
      responder: () => Promise<ApuracaoSimples | ApuracaoMei>;
    } = mei
      ? await this.montarMei(scope, competencia).then((x) => ({ m: x, responder: () => this.visaoMei(scope, competencia, x) }))
      : await this.montar(scope, competencia).then((x) => ({ m: x, responder: () => this.visao(scope, competencia, x) }));
    const reconferirIssRetido = await confirmarIssRetido();
    if (vigente && vigente.numeroDocumento === input.numeroDocumento && vigente.valorOficialCents === BigInt(input.valorCents)) {
      // F-SD-8 (a): o ramo idempotente aceita o documento e grava se mudou (ausente/null = mantém o atual).
      if (sourceDocumentId && sourceDocumentId !== vigente.sourceDocumentId) await this.anexarDocumento(scope, vigente, sourceDocumentId);
      await this.provisionar(scope, competencia);
      return responder();
    }
    const bloqueio = m.alertas.filter((a) => BLOQUEANTES.includes(a.codigo));
    if (bloqueio.length > 0) {
      throw new ValidationError(`A apuração de ${competencia} não pode ser registrada: ${bloqueio.map((b) => `${b.codigo} (${b.detalhe})`).join('; ')}.`, { alertas: bloqueio });
    }
    const valorOficial = BigInt(input.valorCents);
    const total = BigInt(m.calculada.totalCalculadoCents);
    await this.repo.runTransaction(async (tx) => {
      // Item 20 — gate autoritativo DENTRO da tx: TODAS as entradas relidas aqui têm de ser as que o cálculo usou
      // (review do PR-3, achados 3–4: só os totais mensais deixavam passar segregação, contrato, folha e o PA vazio).
      const releitura = mei ? await this.montarMei(scope, competencia, tx) : await this.montar(scope, competencia, tx);
      if (releitura.impressao !== m.impressao) throw new ConflictError(`As entradas de ${competencia} mudaram depois do cálculo — calcule de novo antes de registrar o DAS.`);
      await reconferirIssRetido(tx);
      const atual = await this.repo.findConfirmada(scope, competencia, tx);
      if (atual && (await this.repo.supersede(scope, atual.id, tx)) === 0) throw new ConflictError('Outra apuração foi registrada para esta competência ao mesmo tempo — tente de novo.');
      const row = await this.repo.create(
        scope,
        {
          competencia,
          regime: mei ? 'MEI' : 'SIMPLES',
          valorOficialCents: valorOficial,
          numeroDocumento: input.numeroDocumento,
          vencimento: input.vencimento,
          sourceDocumentId,
          totalCalculadoCents: total,
          divergenciaCents: valorOficial - total,
          // X14-CAIXA item 16: o regime e a base caixa entram na memória — o DAS registrado sem eles é anterior ao PR-2.
          memoria: JSON.parse(
            JSON.stringify(
              { ...m.calculada, alertas: m.alertas, ...(m.regimeApuracao ? { regimeApuracao: m.regimeApuracao, baseCaixa: m.baseCaixa, impedimentoCaixa: m.impedimentoCaixa } : {}) },
            ),
          ) as Prisma.InputJsonValue,
          tabelaVersao: m.calculada.tabela.map((t) => t.legalParameterId),
          supersedesId: atual?.id ?? null,
        },
        tx,
      );
      await this.auditService.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: atual ? SIMPLES_DAS_SUBSTITUIDO : SIMPLES_DAS_REGISTRADO,
        targetType: 'simples_apuracao',
        targetId: row.id,
        payload: {
          apuracaoId: row.id,
          competencia,
          valorOficialCents: valorOficial.toString(),
          totalCalculadoCents: total.toString(),
          divergenciaCents: (valorOficial - total).toString(),
          ...(atual ? { supersedesId: atual.id } : {}),
        },
      });
    });
    await this.provisionar(scope, competencia);
    return responder();
  }

  /** F-SD-8 (a): troca o documento do DAS vigente + `tax.simples_das.documento_anexado`, na mesma tx. */
  private async anexarDocumento(scope: AccountingScope, vigente: SimplesApuracao, sourceDocumentId: string): Promise<void> {
    await this.repo.runTransaction(async (tx) => {
      if ((await this.repo.setSourceDocumentId(scope, vigente.id, sourceDocumentId, tx)) === 0) {
        throw new ConflictError('Outra apuração foi registrada para esta competência ao mesmo tempo — tente de novo.');
      }
      await this.auditService.append(tx, scope, {
        actorUserId: scope.actorUserId,
        eventType: SIMPLES_DAS_DOCUMENTO_ANEXADO,
        targetType: 'simples_apuracao',
        targetId: vigente.id,
        payload: {
          apuracaoId: vigente.id,
          competencia: vigente.competencia,
          sourceDocumentId,
          ...(vigente.sourceDocumentId ? { anteriorSourceDocumentId: vigente.sourceDocumentId } : {}),
        },
      });
    });
  }

  /** F-SD-9 (a): o `dasOficial` da visão, com o documento resolvido. */
  private async dasOficial(scope: AccountingScope, das: SimplesApuracao | null): Promise<ApuracaoSimples['dasOficial']> {
    if (!das) return null;
    const documento = das.sourceDocumentId ? ((await this.documentos.documentosPorId(scope, [das.sourceDocumentId])).get(das.sourceDocumentId) ?? null) : null;
    return { id: das.id, numeroDocumento: das.numeroDocumento, valorCents: Number(das.valorOficialCents), vencimento: das.vencimento, provisaoPendente: das.provisaoEntryId === null, provisaoPendenteMotivo: das.provisaoEntryId ? null : await this.motivoDaPendencia(scope, das), documento };
  }

  // ---- montagem da entrada (itens 17, 23) ----

  /** `catalogo` (só a rota de alíquotas, F-PR4-4): atividades do cadastro que entram mesmo sem receita no PA. */
  private async montar(
    scope: AccountingScope,
    competencia: string,
    tx?: Prisma.TransactionClient,
    catalogo: ReadonlyArray<Pick<AtividadeInput, 'natureza' | 'cTribNac'>> = [],
  ): Promise<Montagem> {
    const ano = Number(competencia.slice(0, 4));
    const perfil = await this.companyProfileRepo.findByYear(scope, ano, tx);
    if (!perfil || perfil.regime !== 'SIMPLES') {
      throw new ValidationError(`Cadastre o perfil fiscal de ${ano} com regime SIMPLES antes de apurar o Simples Nacional (o MEI é apurado pelo SIMEI).`, null, perfil ? 'REGIME_WITHOUT_ASSESSMENT' : 'COMPANY_PROFILE_MISSING');
    }
    const linhas = await this.legalParams.fotografia(TABELAS);
    const alertas: AlertaSimples[] = [];
    const inicio = perfil.inicioAtividadeEm ? perfil.inicioAtividadeEm.slice(0, 7) : null;

    // Receita mensal: o subrazão (receita − cota do parceiro) prevalece; o histórico pré-adoção vale para os meses sem
    // subrazão (decisão do dono 07/10 pelo BRIEF item 10: o histórico é da PRÉ-adoção). Os dois no mesmo mês ⇒ alerta.
    const janela = janelaRbt12(competencia, inicioLc214Competencia(linhas, `${competencia}-01`));
    const todos = meses(`${ano - 1}-01` < janela.de ? `${ano - 1}-01` : janela.de, competencia);
    // L-20261121-200757-976c (contenção): a receita soma só esta unidade, e a Res. CGSN 140 art. 16 § 2º manda somar
    // todos os estabelecimentos. Outra unidade da PJ com movimento nos meses lidos ⇒ 400 nomeado, como o IRPJ/CSLL.
    // A soma dos estabelecimentos é a estrutural (montador único EFICIENCIA-FISCAL, grupo CGSN 196 #1436).
    const de = monthBounds(Number(todos[0].slice(0, 4)), Number(todos[0].slice(5, 7))).from;
    const ate = monthBounds(ano, Number(competencia.slice(5, 7))).to;
    const outras = (await this.postingRepo.unitIdsWithMovement(scope.ownerUserId, LEDGER_STATUSES, de, ate)).filter((u) => u !== scope.unitId);
    if (outras.length > 0) {
      throw new ValidationError(`outra unidade da PJ com movimento entre ${todos[0]} e ${competencia}: o Simples soma todos os estabelecimentos (Res. CGSN 140 art. 16 § 2º) e a apuração consolidada ainda não existe.`, {
        unidadesComMovimento: outras,
      }, 'OTHER_UNIT_HAS_MOVEMENT');
    }
    const [historico, subrazao] = await Promise.all([this.entradasRepo.findHistorico(scope, todos, tx), this.receitaRepo.somaPorCompetencia(scope, todos, tx)]);
    const hist = new Map(historico.map((h) => [h.competencia, h]));
    const receitas: Receitas = new Map();
    const historicoMes: MesReceita[] = [];
    const ignorados: string[] = [];
    for (const m of todos) {
      const s = subrazao.get(m);
      const h = hist.get(m);
      if (s) {
        receitas.set(m, s.receitaCents - s.cotaCents);
        if (h) ignorados.push(m);
      } else if (h) receitas.set(m, h.receitaBrutaCents);
      if (m < competencia && receitas.has(m)) {
        historicoMes.push({ competencia: m, receitaBrutaCents: Number(receitas.get(m)), folhaCents: h?.folhaCents === null || h?.folhaCents === undefined ? null : Number(h.folhaCents) });
      }
    }
    if (ignorados.length > 0) alertas.push({ severity: 'WARNING', codigo: 'HISTORICO_IGNORADO', detalhe: `histórico ignorado em ${ignorados.join(', ')} — o subrazão do mês prevalece` });

    // Atividades do PA a partir do subrazão (VENDA e linhas negativas de cancelamento/devolução).
    const linhasPa = await this.receitaRepo.findByCompetencia(scope, competencia, tx);
    // X14-CAIXA item 8: no CAIXA a base mensal é a receita RECEBIDA (Res. CGSN 140 art. 16 § 1º) — as atividades vêm dos
    // recebimentos do PA (+ art. 20); RBT12, limites, sublimites e faixa seguem pelo mapa `receitas`, por competência
    // (art. 19 p.ú.).
    const caixa = perfil.simplesRegimeApuracao === 'CAIXA' ? await this.montarCaixa(scope, competencia, tx) : null;
    const linhasBase: LinhaBase[] = caixa ? caixa.linhas : linhasPa;
    const contratos = new Map(
      (
        await this.entradasRepo.findParceriaMesmoRemovida(
          scope,
          [...new Set([...linhasPa, ...(caixa ? [...caixa.linhasDasVendas.values()].flat() : [])].map((l) => l.parceriaContratoId).filter((x): x is string => !!x))],
          tx,
        )
      ).map((c) => [c.id, c]),
    );
    // EFICIENCIA-FISCAL PR-2 (item 13): o grupo também separa as marcas de segregação da linha (`excluir` derivado da NCM).
    const grupos = new Map<string, { natureza: NaturezaSimples; cTribNac: string | null; excluir: TributoSimples[]; receita: bigint }>();
    const somar = (natureza: NaturezaSimples, cTribNac: string | null, v: bigint, excluir: TributoSimples[] = []) => {
      const k = `${natureza}|${cTribNac ?? ''}|${chaveMarcas(excluir)}`;
      const g = grupos.get(k) ?? { natureza, cTribNac, excluir, receita: 0n };
      g.receita += v;
      grupos.set(k, g);
    };
    for (const l of linhasBase) {
      const contrato = l.parceriaContratoId ? contratos.get(l.parceriaContratoId) : undefined;
      if (contrato) {
        // Lei 12.592 art. 1º-A §§ 4º–5º: a receita do salão é a cota dele, a título de aluguel de bem móvel ou de gestão.
        somar(contrato.naturezaCota === 'ALUGUEL_BEM_MOVEL' ? 'LOCACAO_MOVEL' : 'PARCERIA_GESTAO', null, l.receitaCents - l.cotaProfissionalCents);
      } else {
        // Sem contrato achado, a cota já gravada continua fora da receita bruta (mesma regra do total do mês).
        somar(l.natureza === 'REVENDA' ? 'REVENDA' : 'SERVICO', l.natureza === 'REVENDA' ? null : l.cTribNac, l.receitaCents - l.cotaProfissionalCents, marcas(l.excluir));
      }
    }

    // Item 12: a segregação manual tira parcelas da receita da natureza (motivo → tributos excluídos).
    // SIMPLES-PISO-ANEXO-XI bloco 1: benefícios do Município da unidade (FiscalProfile.codMun), lidos com o resto da entrada.
    const codMun = (await this.fiscalProfileRepo.findByScope(scope, tx))?.codMun ?? null;
    const cadastrados = (await this.beneficioRepo.listByScope(scope, tx)).map(toBeneficio);
    const segRow = await this.entradasRepo.findSegregacao(scope, competencia, tx);
    const seg = { parcelas: ((segRow?.parcelas ?? []) as SimplesSegregacaoParcela[]) };
    if (seg.parcelas.length > 0) alertas.push({ severity: 'WARNING', codigo: 'SEGREGACAO_MANUAL', detalhe: `${seg.parcelas.length} parcela(s) segregada(s) por declaração manual` });
    const impressao = JSON.stringify({
      inicio: perfil.inicioAtividadeEm,
      historico: historico.map((h) => [h.competencia, String(h.receitaBrutaCents), h.folhaCents === null ? null : String(h.folhaCents)]),
      subrazao: [...subrazao.entries()].map(([k, v]) => [k, String(v.receitaCents), String(v.cotaCents)]).sort(),
      linhasPa: linhasPa.map((l) => [l.id, l.natureza, l.cTribNac, String(l.receitaCents), String(l.cotaProfissionalCents), l.parceriaContratoId, marcas(l.excluir)]),
      contratos: [...contratos.values()].map((c) => [c.id, c.naturezaCota]).sort(),
      segregacao: seg.parcelas,
      beneficiosIss: { codMun, linhas: cadastrados },
      caixa: caixa?.impressao ?? null,
    });
    // Review do PR-3 (achado 5): um grupo negativo (devolução/cancelamento de venda de outro mês) é compensado nos grupos
    // positivos — primeiro os da mesma natureza, depois o maior — para que Σ das atividades = receita do PA.
    const lista = [...grupos.values()];
    for (const neg of lista.filter((g) => g.receita < 0n)) {
      const alvos = lista.filter((g) => g.receita > 0n).sort((x, y) => (x.natureza === neg.natureza ? -1 : 0) - (y.natureza === neg.natureza ? -1 : 0) || (y.receita > x.receita ? 1 : -1));
      for (const alvo of alvos) {
        if (neg.receita >= 0n) break;
        const v = alvo.receita < -neg.receita ? alvo.receita : -neg.receita;
        alvo.receita -= v;
        neg.receita += v;
      }
    }
    // EFICIENCIA-FISCAL PR-2 (item 13; I-8): as parcelas derivadas da NCM de cada atividade (natureza × cTribNac).
    const atividades = new Map<string, { natureza: NaturezaSimples; cTribNac: string | null; receita: bigint; derivadas: Map<string, { excluir: TributoSimples[]; receita: bigint }> }>();
    for (const g of lista) {
      if (g.receita <= 0n) continue;
      const k = `${g.natureza}|${g.cTribNac ?? ''}`;
      const a = atividades.get(k) ?? { natureza: g.natureza, cTribNac: g.cTribNac, receita: 0n, derivadas: new Map() };
      a.receita += g.receita;
      const d = a.derivadas.get(chaveMarcas(g.excluir)) ?? { excluir: g.excluir, receita: 0n };
      d.receita += g.receita;
      a.derivadas.set(chaveMarcas(g.excluir), d);
      atividades.set(k, a);
    }
    const entrada: AtividadeInput[] = [];
    if (seg.parcelas.length > 0) {
      // A declaração manual da competência PREVALECE sobre a derivada (ADR D7, I-8; precedente F-RET-8 a).
      // Review do PR-3 (achado 1): cada parcela segregada é consumida UMA vez, pelos grupos da natureza dela, em ordem.
      const sobra = seg.parcelas.map((p) => BigInt(p.receitaCents));
      for (const a of atividades.values()) {
        let disponivel = a.receita;
        const parcelas: AtividadeInput['parcelas'] = [];
        seg.parcelas.forEach((p, i) => {
          if (p.natureza !== a.natureza || disponivel <= 0n || sobra[i] <= 0n) return;
          const v = sobra[i] > disponivel ? disponivel : sobra[i];
          parcelas.push({ receitaCents: Number(v), excluir: excluirDoMotivo((p as SimplesSegregacaoParcela).motivo) });
          sobra[i] -= v;
          disponivel -= v;
        });
        if (disponivel > 0n) parcelas.push({ receitaCents: Number(disponivel), excluir: [] });
        entrada.push({ natureza: a.natureza, cTribNac: a.cTribNac, parcelas });
      }
      const naoAplicada = sobra.reduce((x, v) => x + v, 0n);
      if (naoAplicada > 0n) {
        alertas.push({ severity: 'WARNING', codigo: 'SEGREGACAO_MANUAL', detalhe: `R$ ${(Number(naoAplicada) / 100).toFixed(2)} declarados na segregação não têm receita da mesma natureza no mês e foram ignorados` });
      }
    } else {
      for (const a of atividades.values()) {
        entrada.push({ natureza: a.natureza, cTribNac: a.cTribNac, parcelas: [...a.derivadas.values()].map((d) => ({ receitaCents: Number(d.receita), excluir: d.excluir })) });
      }
    }
    const perfisProduto = await this.perfisDosProdutos(scope, linhasBase, tx);
    alertas.push(...alertasDeSegregacao(seg.parcelas, linhasBase, perfisProduto));
    // EFICIENCIA-FISCAL PR-4 item 19: salão-parceiro sobre as linhas do PA (competência) e os contratos vivos + os removidos
    // que as linhas citam.
    const contratosParceria = new Map<string, ContratoParceria>();
    for (const c of [...contratos.values(), ...(await this.entradasRepo.listParcerias(scope, tx))]) contratosParceria.set(c.id, toContratoParceria(c));
    alertas.push(...alertasDeParceria(competencia, linhasPa, [...contratosParceria.values()]));
    for (const a of catalogo) {
      if (!entrada.some((e) => e.natureza === a.natureza && e.cTribNac === a.cTribNac)) entrada.push({ ...a, parcelas: [{ receitaCents: 0, excluir: [] }] });
    }
    // SIMPLES-PISO-ANEXO-XI bloco 1 (itens 4-6): benefício vigente no 1º dia do PA que alcança o serviço. Valor fixo
    // (art. 31 II / art. 33) fica fora do cálculo — só alerta (F-PI-5 a).
    // ISS-TRANSICAO-IBS PR-2 item 10 (F-ISS-4 a): o piso é a linha ISS_LIMITE/ALIQUOTA_MIN_BP na data do PA, lida só quando
    // há benefício a aplicar (sem linha PUBLISHED ⇒ 400 nomeado). Item 13: de 2033 em diante não há ISS nos Anexos — o
    // benefício cadastrado não entra no cálculo nem pede piso (LC 214 art. 543 IV).
    const dataPa = `${competencia}-01`;
    let pisoIssBp: number | null = null;
    const beneficios = new Map<string, BeneficioCadastrado>();
    for (const e of entrada) {
      if (e.natureza !== 'SERVICO') continue;
      const b = beneficioDaAtividade(cadastrados, { codMun, cTribNac: e.cTribNac, data: dataPa });
      if (!b) continue;
      beneficios.set(`${e.natureza}|${e.cTribNac ?? ''}`, b);
      if (b.tipo === 'VALOR_FIXO') {
        alertas.push({ severity: 'INFO', codigo: 'ISS_VALOR_FIXO_MUNICIPAL', detalhe: `serviço ${e.cTribNac}: valor fixo municipal de ISS (${b.legislacao}) — fora do cálculo do DAS (Res. CGSN 140 arts. 31 II e 33)` });
      } else if (!issExtinto(linhas, dataPa)) {
        pisoIssBp ??= issAliquotaMinBp(linhas, dataPa);
        e.beneficioIss = { tipo: b.tipo, reducaoBpPorFaixa: b.reducaoBpPorFaixa, pisoIssBp };
      }
    }
    // Item 12: benefício que começou antes do marco INICIO_TRANSICAO_ISS e segue vigente nele — aviso (não bloqueio) no PA do marco com a
    // regra aplicada (P-ISS-2 → ramo § 3º do ADCT art. 128: o percentual do benefício fica mantido até 31/12/2032).
    // O marco só é lido (e exigido) quando há benefício.
    const inicioIss = beneficios.size > 0 ? dataDoMarco(linhas, 'INICIO_TRANSICAO_ISS', dataPa) : null;
    if (inicioIss !== null && competencia === inicioIss.slice(0, 7)) {
      for (const b of new Set(beneficios.values())) {
        if (b.vigenteDesde >= inicioIss || (b.vigenteAte !== null && b.vigenteAte < inicioIss)) continue;
        alertas.push({
          severity: 'WARNING',
          codigo: 'BENEFICIO_ISS_TRANSICAO_8B',
          detalhe: `benefício municipal de ISS (${b.legislacao}) vigente desde ${b.vigenteDesde} cruza ${inicioIss.split('-').reverse().join('/')}: o percentual do benefício fica mantido até 31/12/2032 (ADCT art. 128 § 3º) e não cai de novo pelo fator da LC 116 art. 8º-B; a redução de 2029–2032 vem das alíquotas da tabela`,
        });
      }
    }

    // Item 23 — limites (LC 123 art. 3º I/II, §§ 9º, 9º-A; art. 13-A; Res. CGSN 140 art. 12 §§ 1º–2º).
    const limites = limitesDoSimples({ linhas, receitaMensalPj: receitas, inicioAtividade: inicio, socios: await this.sociosNoMes(scope, competencia, tx) }, competencia);
    alertas.push(...limites.alertas);
    const { sublimiteExcedido } = limites;

    let calculada: ApuracaoCalculada;
    const receitaPa = caixa ? caixa.baseCents : (receitas.get(competencia) ?? 0n);
    const folhaPa = hist.get(competencia)?.folhaCents ?? null;
    let apuracaoInput: ApuracaoInput | null = {
      competencia,
      historico: historicoMes,
      inicioAtividade: inicio && inicio <= competencia ? inicio : null,
      receitaPaCents: Number(receitaPa > 0n ? receitaPa : 0n),
      folhaPaCents: folhaPa === null ? 0 : Number(folhaPa),
      sublimiteExcedido,
      // Sem linha no subrazão nem catálogo: nenhuma atividade. A de fachada {SERVICO, cTribNac:null} caía em ATIVIDADE_SEM_ANEXO e
      // zerava o RBT12, que é a receita dos 12 meses anteriores ao PA (Res. CGSN 140 art. 22 § 1º; L-20261127-075358-b535).
      // PA com receita e sem atividade é barrado abaixo.
      atividades: entrada,
    };
    let dasSemSegregacaoCents: number | null = null;
    try {
      calculada = apurar(apuracaoInput, linhas);
      // EFICIENCIA-FISCAL PR-4 item 23 (#6): a mesma entrada sem as marcas — a diferença é a economia medida da segregação.
      if (entrada.some((e) => e.parcelas.some((pc) => pc.excluir.length > 0))) {
        const semMarcas = apuracaoInput.atividades.map((e) => ({ ...e, parcelas: e.parcelas.map((pc) => ({ ...pc, excluir: [] as TributoSimples[] })) }));
        dasSemSegregacaoCents = apurar({ ...apuracaoInput, atividades: semMarcas }, linhas).totalCalculadoCents;
      }
    } catch (e) {
      if ((e as { errorCode?: string }).errorCode !== 'ATIVIDADE_SEM_ANEXO') throw e;
      apuracaoInput = null;
      alertas.push({ severity: 'WARNING', codigo: 'ATIVIDADE_SEM_ANEXO', detalhe: (e as Error).message });
      calculada = { competencia, regime: 'SIMPLES', rbt12Cents: 0, janelaRbt12: janela, mesesFaltantes: [], atividades: [], totalCalculadoCents: 0, tabela: [] };
    }
    if (entrada.length === 0) calculada = { ...calculada, atividades: [], totalCalculadoCents: 0 };
    // A1 (#1455): lista vazia não prova PA sem receita. Receita sem linha no subrazão (histórico; no caixa a base recebida dela
    // não se conhece) não tem atividade a tributar (art. 22 caput) ⇒ bloqueia o registro; o RBT12 calculado fica.
    if (entrada.length === 0 && (receitaPa > 0n || (!subrazao.has(competencia) && (receitas.get(competencia) ?? 0n) > 0n))) {
      apuracaoInput = null;
      alertas.push({ severity: 'WARNING', codigo: 'ATIVIDADE_SEM_ANEXO', detalhe: `${competencia} tem receita declarada no histórico e nenhuma linha no subrazão: não há atividade com anexo a tributar` });
    }
    // F-PI-2 (dono, 10/10): o piso elevou o ISS acima do % puro da tabela — orientar a desmarcar o benefício na faixa.
    // ISS-TRANSICAO-IBS PR-2 item 10: o texto interpola o piso lido da linha vigente no PA, não mais o "2%" fixo.
    for (const a of calculada.atividades) {
      if (!a.beneficioIss?.desvantajoso || pisoIssBp === null) continue;
      alertas.push({
        severity: 'WARNING',
        codigo: 'BENEFICIO_MUNICIPAL_INAPLICAVEL_DESVANTAJOSO',
        detalhe: `serviço ${a.cTribNac} na ${a.faixa}ª faixa: com o benefício municipal o ISS fica em ${a.percentuais.ISS}% (piso de ${(pisoIssBp / 100).toFixed(2)}%, Res. CGSN 140 art. 31 p.ú.), acima dos ${a.beneficioIss.issTabela}% da tabela — desmarque o benefício nesta faixa`,
      });
    }
    if (calculada.mesesFaltantes.length > 0) alertas.push({ severity: 'WARNING', codigo: 'RBT12_INCOMPLETO', detalhe: `sem receita declarada em ${calculada.mesesFaltantes.join(', ')}` });
    // Item 16 → item 20: o tie-out do PA também bloqueia o registro.
    const tie = await this.receitaFiscal.tieOut(scope, competencia);
    if (tie.alerta) alertas.push({ ...tie.alerta, severity: 'WARNING' });
    // Review do PR-4 (achado 1): a cota do salão a título de aluguel de bem móvel não é serviço (sem ISS, sem NFS-e).
    const servicosPa = linhasPa.filter((l) => !(l.parceriaContratoId && contratos.get(l.parceriaContratoId)?.naturezaCota === 'ALUGUEL_BEM_MOVEL'));
    // X14-CAIXA item 17 (F-CX-6 a): também no caixa a NFS-e é conferida com a receita AUFERIDA do PA (as linhas da
    // competência), como na competência.
    await this.conferirNfse(scope, competencia, servicosPa, alertas, { me: true, linhas }, tx);

    let baseCaixa: BaseCaixa | null = null;
    let impedimentoCaixa: ImpedimentoCaixa | null = null;
    if (caixa) {
      baseCaixa = { ...caixa.baseCaixa, receitaAuferidaPaCents: Number(receitas.get(competencia) ?? 0n) };
      // Item 18 (F-CX-2 c; A2 pendente): o dia do recebimento no cartão é estimado pelo D+N do perfil.
      if (caixa.cartao) {
        alertas.push({
          severity: 'INFO',
          codigo: 'CARTAO_RECEBIMENTO_ESTIMADO',
          motivoInformativo: 'CARTAO_RECEBIMENTO_ESTIMADO',
          detalhe: 'prazo D+N informado no perfil; confira com os extratos da administradora — art. 77 § 3º',
        });
      }
      // A3 (L2 a, dono 16/10): recebimento de venda auferida em ano por competência fica fora da base — o contador vê o valor.
      if (caixa.excluidoCompetenciaCents > 0n) {
        alertas.push({
          severity: 'INFO',
          codigo: 'RECEBIMENTO_DE_VENDA_TRIBUTADA_POR_COMPETENCIA',
          detalhe: `R$ ${(Number(caixa.excluidoCompetenciaCents) / 100).toFixed(2)} recebidos em ${competencia} de vendas auferidas em ano apurado por competência ficaram fora da base caixa (já tributados na competência) — leitura sem texto expresso na Res. CGSN 140; confirme com o contador (A3)`,
        });
      }
      impedimentoCaixa = this.impedimentoCaixa(linhas, competencia, receitas, inicio, sublimiteExcedido, caixa, contratos, historicoMes, folhaPa === null ? 0 : Number(folhaPa), alertas);
    }
    return {
      calculada,
      entrada,
      receitas,
      impressao,
      alertas,
      tieOut: { subrazaoCents: tie.subrazaoCents, razaoCents: tie.razaoCents, ok: tie.ok },
      beneficios,
      regimeApuracao: caixa ? 'CAIXA' : 'COMPETENCIA',
      baseCaixa,
      impedimentoCaixa,
      apuracaoInput,
      linhasLegais: [...linhas],
      dasSemSegregacaoCents: entrada.length === 0 ? null : dasSemSegregacaoCents,
      receitaPaCents: Number(receitaPa > 0n ? receitaPa : 0n),
    };
  }

  /**
   * EFICIENCIA-FISCAL PR-4 item 23 (D-2026-10-28-EFICIENCIA-FISCAL-PR4-EXECUCAO #6) — o que o relatório de economia mede na
   * apuração do PA: DAS calculado, DAS sem as marcas de segregação e a receita do PA. `null` fora do ME/EPP do Simples (MEI,
   * Presumido, Real ou sem perfil): a medida não existe lá. Sem gate próprio: o relatório já checou o dele.
   */
  async medidaDaApuracao(scope: AccountingScope, competencia: string): Promise<{ dasCents: number; dasSemSegregacaoCents: number | null; receitaPaCents: number } | null> {
    const perfil = await this.companyProfileRepo.findByYear(scope, Number(competencia.slice(0, 4)));
    if (!perfil || perfil.regime !== 'SIMPLES') return null;
    const m = await this.montar(scope, competencia);
    return { dasCents: m.calculada.totalCalculadoCents, dasSemSegregacaoCents: m.dasSemSegregacaoCents, receitaPaCents: m.receitaPaCents };
  }

  /** Item 20 — sócios com vigência em algum dia do mês e as participações informadas. */
  private async sociosNoMes(scope: AccountingScope, competencia: string, tx?: Prisma.TransactionClient): Promise<SocioComParticipacoes[]> {
    const inicio = `${competencia}-01`;
    const fim = `${competencia}-31`;
    return (await this.partnerRepo.list(scope, tx))
      .filter((p) => p.entradaEm <= fim && (p.saidaEm === null || p.saidaEm >= inicio))
      .map((p) => ({ id: p.id, nome: p.nome, tipoPessoa: p.tipoPessoa, outrasParticipacoes: (p.outrasParticipacoes as OutraParticipacao[] | null) ?? null }));
  }

  /**
   * X14-CAIXA itens 8–12 e 14 — os recebimentos do PA, os estornos/devoluções do PA e os gatilhos do art. 20, compostos
   * pelas linhas das vendas. Lê as vendas do ano anterior até o PA (alcance do art. 20 I) e as dos recebimentos do PA.
   */
  private async montarCaixa(scope: AccountingScope, competencia: string, tx?: Prisma.TransactionClient): Promise<MontagemCaixa> {
    const ano = Number(competencia.slice(0, 4));
    const perfis = new Map<number, PerfilCaixaAno | null>();
    for (const a of [ano - 1, ano, ano + 1]) {
      const p = await this.companyProfileRepo.findByYear(scope, a, tx);
      perfis.set(a, p && p.regime === 'SIMPLES' ? { regimeApuracao: p.simplesRegimeApuracao, encerramentoAtividadeEm: p.encerramentoAtividadeEm, simplesExclusaoEfeitosEm: p.simplesExclusaoEfeitosEm } : null);
    }
    const perfil = (a: number) => perfis.get(a) ?? null;
    const toRec = (r: Awaited<ReturnType<IReceitaFiscalRecebimentoRepository['findBySales']>>[number]): RecebimentoCaixa => ({
      saleId: r.saleId,
      dia: r.dia,
      competenciaCaixa: r.competenciaCaixa,
      valorCents: r.valorCents,
      meio: r.meio,
      status: r.status,
      diaEstorno: r.diaEstorno,
    });
    const [recebidos, estornados, vendasDoPeriodo] = await Promise.all([
      this.recebimentoRepo.findByCompetenciaCaixa(scope, competencia, tx),
      this.recebimentoRepo.findEstornadosNoMes(scope, competencia, tx),
      this.receitaRepo.findVendasEntre(scope, `${ano - 1}-01`, competencia, tx),
    ]);
    const ids = [...new Set([...vendasDoPeriodo, ...recebidos, ...estornados].map((x) => x.saleId))];
    const [todasLinhas, todosRecs] = await Promise.all([this.receitaRepo.findLinhasDasVendas(scope, ids, tx), this.recebimentoRepo.findBySales(scope, ids, tx)]);
    const linhasDasVendas = new Map<string, ReceitaFiscalLinha[]>();
    const vendas = new Map<string, VendaCaixa>();
    for (const l of todasLinhas) {
      const v = vendas.get(l.saleId) ?? { saleId: l.saleId, dia: l.dia, receitaCents: 0n, cancelamentoDia: null, devolucao: null };
      if (l.tipo === 'VENDA') {
        v.receitaCents += l.receitaCents;
        if (l.dia < v.dia) v.dia = l.dia;
        linhasDasVendas.set(l.saleId, [...(linhasDasVendas.get(l.saleId) ?? []), l]);
      } else if (l.tipo === 'CANCELAMENTO') v.cancelamentoDia = l.dia;
      else if (l.tipo === 'DEVOLUCAO') v.devolucao = { dia: l.dia, cents: (v.devolucao?.cents ?? 0n) - l.receitaCents };
      vendas.set(l.saleId, v);
    }
    // Venda só com linhas negativas não tem receita auferida a compor.
    for (const [id, v] of vendas) if (!linhasDasVendas.has(id)) vendas.delete(id);
    const recebimentosDaVenda = new Map<string, RecebimentoCaixa[]>();
    for (const r of todosRecs) recebimentosDaVenda.set(r.saleId, [...(recebimentosDaVenda.get(r.saleId) ?? []), toRec(r)]);

    const pura = baseCaixaDoPa({ competencia, vendas, recebimentosDaVenda, recebidosNoPa: recebidos.map(toRec), estornadosNoPa: estornados.map(toRec), perfil });
    const compostos = comporItens(pura.itens, linhasDasVendas);
    const art20: BaseCaixa['art20Cents'] = { parcelaVencida: 0, encerramento: 0, retornoCompetencia: 0, exclusao: 0 };
    let recebido = 0n;
    for (const { item, linhas } of compostos) {
      const k = ART20_CHAVE[item.bucket];
      if (k) art20[k] += Number(liquido(linhas));
      else recebido += liquido(linhas);
    }
    const linhas = compostos.flatMap((c) => c.linhas);
    return {
      linhas,
      baseCents: liquido(linhas),
      baseCaixa: { recebidoPaCents: Number(recebido), art20Cents: art20 },
      cartao: pura.itens.some((i) => i.bucket === 'RECEBIDO' && i.meio !== null && MEIOS_CARTAO.has(i.meio)),
      excluidoCompetenciaCents: pura.excluidoCompetenciaCents,
      vendas,
      linhasDasVendas,
      recebimentosDaVenda,
      perfil,
      impressao: {
        recebidos: recebidos.map((r) => [r.id, r.status, r.diaEstorno, String(r.valorCents)]),
        estornados: estornados.map((r) => [r.id, r.diaEstorno]),
        itens: pura.itens.map((i) => [i.saleId, i.bucket, String(i.valorCents)]),
        perfis: [...perfis.entries()],
      },
    };
  }

  /**
   * X14-CAIXA item 13 (F-CX-7 a; Res. CGSN 140 art. 20 IV) — o impedimento do art. 12 produz efeitos no mês seguinte ao PA
   * (§ 1º: excesso > 20% ⇒ mês seguinte; ≤ 20% ⇒ janeiro do ano seguinte) e o PA ainda não estava impedido: a receita
   * auferida e não recebida até o PA vai ao ICMS/ISS do ente, fora do DAS. ICMS e ISS = receita × percentual efetivo do
   * tributo na faixa do PA (art. 21 III; teto do ISS de 5% no art. 21 III a; arts. 22–24), pela mesma `apurar` com
   * `sublimiteExcedido = false`. O valor é referência: o recolhimento segue "a forma estabelecida" por cada ente.
   */
  private impedimentoCaixa(
    linhas: Awaited<ReturnType<LegalParameterService['fotografia']>>,
    competencia: string,
    receitas: Receitas,
    inicio: string | null,
    sublimiteExcedido: boolean,
    caixa: MontagemCaixa,
    contratos: Map<string, { naturezaCota: string }>,
    historicoMes: MesReceita[],
    folhaPaCents: number,
    alertas: AlertaSimples[],
  ): ImpedimentoCaixa | null {
    if (sublimiteExcedido || !limitesDoSimples({ linhas, receitaMensalPj: receitas, inicioAtividade: inicio, socios: [] }, proximo(competencia, 1)).sublimiteExcedido) return null;
    const vendas = naoRecebidasAte(competencia, caixa.vendas, caixa.recebimentosDaVenda, caixa.perfil);
    const itens: ItemBaseCaixa[] = vendas.map((v) => ({ saleId: v.saleId, bucket: 'PARCELA_VENCIDA', valorCents: v.receitaCents, venda: v, meio: null }));
    const ls = comporItens(itens, caixa.linhasDasVendas).flatMap((c) => c.linhas);
    const total = liquido(ls);
    if (total <= 0n) return null;
    const grupos = new Map<string, AtividadeInput>();
    for (const l of ls) {
      const contrato = l.parceriaContratoId ? contratos.get(l.parceriaContratoId) : undefined;
      const natureza: NaturezaSimples = contrato ? (contrato.naturezaCota === 'ALUGUEL_BEM_MOVEL' ? 'LOCACAO_MOVEL' : 'PARCERIA_GESTAO') : l.natureza === 'REVENDA' ? 'REVENDA' : 'SERVICO';
      const cTribNac = contrato || natureza === 'REVENDA' ? null : l.cTribNac;
      const k = `${natureza}|${cTribNac ?? ''}`;
      const g = grupos.get(k) ?? { natureza, cTribNac, parcelas: [{ receitaCents: 0, excluir: [] }] };
      g.parcelas[0].receitaCents += Number(l.receitaCents - l.cotaProfissionalCents);
      grupos.set(k, g);
    }
    const ref = apurar(
      {
        competencia,
        historico: historicoMes,
        inicioAtividade: inicio && inicio <= competencia ? inicio : null,
        receitaPaCents: Number(total),
        folhaPaCents,
        sublimiteExcedido: false,
        atividades: [...grupos.values()].filter((g) => g.parcelas[0].receitaCents > 0),
      },
      linhas,
    );
    const soma = (t: 'ICMS' | 'ISS') => ref.atividades.reduce((s, a) => s + (a.tributos[t] ?? 0), 0);
    const bloco = { mesBase: competencia, receitaNaoRecebidaCents: Number(total), icmsCents: soma('ICMS'), issCents: soma('ISS') };
    alertas.push({
      severity: 'WARNING',
      codigo: 'IMPEDIMENTO_CAIXA_ICMS_ISS',
      detalhe: `impedimento do art. 12 com efeitos a partir de ${proximo(competencia, 1)}: receita auferida e não recebida até ${competencia} R$ ${(bloco.receitaNaoRecebidaCents / 100).toFixed(2)} — ICMS R$ ${(bloco.icmsCents / 100).toFixed(2)} e ISS R$ ${(bloco.issCents / 100).toFixed(2)} fora do DAS: recolher direto ao ente, na forma por ele estabelecida (art. 20 IV)`,
    });
    return bloco;
  }

  // ---- PR-4: SIMEI (itens 25–26) ----

  private async ehMei(scope: AccountingScope, competencia: string): Promise<boolean> {
    const perfil = await this.companyProfileRepo.findByYear(scope, Number(competencia.slice(0, 4)));
    return perfil?.regime === 'MEI';
  }

  private async montarMei(scope: AccountingScope, competencia: string, tx?: Prisma.TransactionClient): Promise<MontagemMei> {
    const ano = Number(competencia.slice(0, 4));
    const perfil = await this.companyProfileRepo.findByYear(scope, ano, tx);
    if (!perfil || perfil.regime !== 'MEI') throw new ValidationError(`O perfil fiscal de ${ano} não é MEI.`);
    if (perfil.meiContribuinteIcms === null || perfil.meiContribuinteIss === null) {
      throw new ValidationError(
        `Declare no perfil fiscal de ${ano} se o MEI é contribuinte de ICMS e de ISS (enquadramento do Anexo XI, Res. CGSN 140 art. 101 § 1º) antes de apurar o SIMEI.`,
        null,
        'MEI_ENQUADRAMENTO_NAO_DECLARADO',
      );
    }
    const enquadramento = { contribuinteIcms: perfil.meiContribuinteIcms, contribuinteIss: perfil.meiContribuinteIss };
    const anexo = await this.anexoXiDaCompetencia(scope, competencia, perfil, tx);
    const linhas = await this.legalParams.fotografia(['SALARIO_MINIMO', 'SIMEI_VALOR', 'SIMPLES_LIMITE']);
    const alertas: AlertaSimples[] = [];
    // SIMEI-TAC-12 item 4: o transportador efetivo é decidido ANTES do cálculo e o mesmo booleano alimenta a CPP (12%,
    // Res. CGSN 140 art. 101 I "c") e o limite (art. 100 § 1º-A) — F-TAC-2/F-TAC-3 (a), dono 10/10.
    let transportador = perfil.meiTransportadorCargas === true;
    if (anexo) {
      // Item 16: exclusão publicada e ainda sem efeito ⇒ alerta para comunicar no Portal do Simples.
      for (const e of anexo.aExcluir) {
        alertas.push({
          severity: 'WARNING',
          codigo: 'MEI_OCUPACAO_EXCLUIDA',
          detalhe: `a ocupação ${e.chave} deixa de constar do Anexo XI: desenquadramento do SIMEI a partir de ${e.efeitoDesde} (Res. CGSN 140 art. 101 § 3º II c/c art. 115 § 2º II "c"); comunique no Portal do Simples Nacional até o último dia útil do mês em que verificado o impedimento`,
        });
      }
      // Item 13 (M5, F-AX-3 b): o declarado manda; a divergência com o Anexo XI só alerta.
      const implicado = enquadramentoDasOcupacoes(anexo.ocupacoes);
      if (anexo.ocupacoes.length > 0 && (implicado.contribuinteIcms !== enquadramento.contribuinteIcms || implicado.contribuinteIss !== enquadramento.contribuinteIss)) {
        const sn = (b: boolean) => (b ? 'S' : 'N');
        alertas.push({
          severity: 'WARNING',
          codigo: 'MEI_ENQUADRAMENTO_DIVERGE',
          detalhe: `as ocupações declaradas indicam ICMS ${sn(implicado.contribuinteIcms)} / ISS ${sn(implicado.contribuinteIss)} no Anexo XI, e o perfil declara ICMS ${sn(enquadramento.contribuinteIcms)} / ISS ${sn(enquadramento.contribuinteIss)} — a parcela do DAS segue o enquadramento do CNPJ (Res. CGSN 140 art. 101 § 1º); o declarado foi mantido`,
        });
      }
      // Item 14 (M3/M4; decisão 5 do dono): o limite do transportador só com TODAS as ocupações na Tabela B.
      if (transportador && !transportadorNaTabelaB(anexo.ocupacoes).soTabelaB) {
        transportador = false;
        const semB = !transportadorNaTabelaB(anexo.ocupacoes).algumaB;
        alertas.push({
          severity: 'WARNING',
          codigo: 'MEI_TAC_COM_OCUPACAO_A',
          detalhe: `${semB ? 'transportador autônomo de cargas declarado sem ocupação da Tabela B do Anexo XI' : 'ocupação da Tabela A junto com a da Tabela B'}: apurado como MEI comum, no limite geral e CPP de 5% (Res. CGSN 140 art. 100 caput e §§ 1º-A e 1º-B; art. 101 I "b"-"c") — risco de desenquadramento do limite do transportador; revise as ocupações do perfil`,
        });
      }
    }
    let calculada: ApuracaoSimei;
    try {
      calculada = apurarSimei(competencia, enquadramento, linhas, { transportadorCargas: transportador });
    } catch (e) {
      throw new ValidationError(`Não há parâmetro legal publicado para o SIMEI de ${competencia}: ${(e as Error).message}.`, null, 'PARAMETRO_LEGAL_AUSENTE');
    }

    // Item 26 — receita do ano até o PA: o subrazão (receita − cota) prevalece; o histórico cobre os meses sem subrazão.
    const doAno = meses(`${ano}-01`, competencia);
    const [historico, subrazao] = await Promise.all([this.entradasRepo.findHistorico(scope, doAno, tx), this.receitaRepo.somaPorCompetencia(scope, doAno, tx)]);
    const hist = new Map(historico.map((h) => [h.competencia, h.receitaBrutaCents]));
    const receita = (m: string): bigint => {
      const s = subrazao.get(m);
      return s ? s.receitaCents - s.cotaCents : (hist.get(m) ?? 0n);
    };
    const acumulado = doAno.reduce((t, m) => t + receita(m), 0n);
    const inicio = perfil.inicioAtividadeEm ? perfil.inicioAtividadeEm.slice(0, 7) : null;
    const limite = this.limiteMei(linhas, competencia, inicio, acumulado, alertas, transportador);

    const linhasPa = await this.receitaRepo.findByCompetencia(scope, competencia, tx);
    // F-PR4-11 (dono 09/10): o mesmo filtro do ME — a cota do salão a título de aluguel de bem móvel não tem NFS-e.
    const ids = [...new Set(linhasPa.map((l) => l.parceriaContratoId).filter((x): x is string => !!x))];
    const aluguel = new Set((await this.entradasRepo.findParceriaMesmoRemovida(scope, ids, tx)).filter((c) => c.naturezaCota === 'ALUGUEL_BEM_MOVEL').map((c) => c.id));
    // F-PR4-9 (dono 09/10): o MEI só deve NFS-e ao tomador CNPJ (LC 123 art. 26 § 6º II; Res. CGSN 140 art. 106 II).
    const devidas = linhasPa.filter((l) => l.tomadorTipo === 'CNPJ' && !(l.parceriaContratoId && aluguel.has(l.parceriaContratoId)));
    await this.conferirNfse(scope, competencia, devidas, alertas, { me: false }, tx);
    const impressao = JSON.stringify({
      enquadramento,
      // SIMEI-TAC-12 item 6: o transportador efetivo (CPP e limite) entra no gate da tx.
      transportador,
      inicio: perfil.inicioAtividadeEm,
      tabela: calculada.tabela.map((t) => t.legalParameterId),
      historico: historico.map((h) => [h.competencia, String(h.receitaBrutaCents)]),
      subrazao: [...subrazao.entries()].map(([k, v]) => [k, String(v.receitaCents), String(v.cotaCents)]).sort(),
    });
    return { calculada, linhasLegais: linhas, impressao, alertas, enquadramento, receitaPaCents: receita(competencia), acumulado, limite };
  }

  /**
   * SIMPLES-PISO-ANEXO-XI itens 12 e 15 (decisões 2, 4 e 6 do dono, chat, 10/10) — o Anexo XI vigente na competência
   * apurada. Sem versão transcrita vigente (competência anterior à da tabela, F-AX-5 a) ⇒ `null`: nenhuma checagem.
   * - perfil MEI sem ocupações ⇒ 400 `MEI_OCUPACOES_NAO_DECLARADAS` (o campo é opcional no perfil; a apuração exige);
   * - CNAE do CNPJ (principal do declarante + o de cada unidade) fora do Anexo XI ⇒ 400 `SIMEI_CNAE_FORA_ANEXO_XI` com
   *   `cnaesImpeditivos` e `efeitoDesenquadramento` (F-AX-4; Res. CGSN 140 art. 115 § 2º II "b" c/c § 3º II e § 4º II).
   *   O regime não muda sozinho: a confirmação MEI → ME é do usuário/contador (fluxo de FE, fora deste PR).
   */
  private async anexoXiDaCompetencia(
    scope: AccountingScope,
    competencia: string,
    perfil: { meiOcupacoes: unknown; declarante: unknown },
    tx?: Prisma.TransactionClient,
  ): Promise<{ ocupacoes: OcupacaoAnexoXi[]; aExcluir: Array<{ chave: string; efeitoDesde: string }> } | null> {
    const linhasAnexo = await this.legalParams.fotografia([TABELA_ANEXO_XI]);
    const anexo = anexoXiVigente(linhasAnexo, `${competencia}-01`);
    if (!anexo) return null;
    const chaves = Array.isArray(perfil.meiOcupacoes) ? (perfil.meiOcupacoes as string[]) : [];
    if (chaves.length === 0) {
      throw new ValidationError(
        `Declare no perfil fiscal as ocupações do MEI (Anexo XI da Res. CGSN 140, art. 100 caput) antes de apurar o SIMEI de ${competencia}.`,
        { campo: 'meiOcupacoes', competencia },
        'MEI_OCUPACOES_NAO_DECLARADAS',
      );
    }
    const principal = (perfil.declarante as { cnaeFiscal?: unknown } | null)?.cnaeFiscal;
    const unidades = await this.fiscalProfileRepo.findManyByOwner(scope.ownerUserId, tx);
    const cnaes = [typeof principal === 'string' ? principal : null, ...unidades.map((u) => u.cnae ?? null)].filter((c): c is string => !!c && c.trim() !== '');
    const cnaesImpeditivos = cnaesForaDoAnexo(anexo, cnaes);
    if (cnaesImpeditivos.length > 0) {
      throw new ValidationError(
        `CNAE do CNPJ fora do Anexo XI da Res. CGSN 140 (${cnaesImpeditivos.join(', ')}): o SIMEI de ${competencia} não é gerado. Comunique o desenquadramento no Portal do Simples Nacional e confirme a transição do perfil para ME.`,
        {
          cnaesImpeditivos,
          efeitoDesenquadramento: {
            atividadeIncluidaDepoisDoIngresso: 'a partir do mês subsequente ao da alteração do CNPJ (Res. CGSN 140 art. 115 § 2º II "b" c/c § 3º II)',
            atividadeDesdeOIngresso: 'indeferido desde o início: os efeitos retroagem à data de ingresso no SIMEI (Res. CGSN 140 art. 115 § 4º II)',
          },
        },
        'SIMEI_CNAE_FORA_ANEXO_XI',
      );
    }
    // Item 16 (dono, 10/10: texto vigente da Res. 140): ocupação declarada sem linha vigente na competência ⇒ bloqueio.
    const { excluidas, aExcluir } = ocupacoesExcluidas(linhasAnexo, anexo, chaves, `${competencia}-01`);
    if (excluidas.length > 0) {
      throw new ValidationError(
        `Ocupação declarada que não consta do Anexo XI vigente em ${competencia} (${excluidas.map((e) => e.chave).join(', ')}): o SIMEI não é gerado. Comunique o desenquadramento no Portal do Simples Nacional (Res. CGSN 140 art. 101 § 3º II c/c art. 115 § 2º II "c").`,
        { ocupacoesExcluidas: excluidas },
        'MEI_OCUPACAO_EXCLUIDA',
      );
    }
    return { ocupacoes: chaves.map((c) => anexo.get(c)).filter((o): o is OcupacaoAnexoXi => o !== undefined), aExcluir };
  }

  /**
   * Item 26 — limite do MEI: R$ 81.000 no ano (Res. CGSN 140 art. 100 caput, em `SIMPLES_LIMITE`/MEI); no ano de início,
   * R$ 6.750 × meses do início ao fim do ano (§ 1º). Transportador autônomo de cargas (§ 1º-A; F-PR4-13): R$ 251.600 em
   * `SIMPLES_LIMITE`/MEI_TAC e, no início, R$ 20.966,67 × meses — o mensal é o anual ÷ 12 arredondado ao centavo. Excesso ⇒ desenquadramento obrigatório com
   * comunicação até o último dia útil do mês seguinte; efeitos pelo art. 115 § 2º II "a": ≤ 20% ⇒ 1º de janeiro do ano
   * seguinte (item 1); > 20% ⇒ retroativo a 1º de janeiro do ano (item 2) ou ao início de atividade (item 3).
   */
  private limiteMei(
    linhas: Awaited<ReturnType<LegalParameterService['fotografia']>>,
    competencia: string,
    inicio: string | null,
    acumulado: bigint,
    alertas: AlertaSimples[],
    transportadorCargas: boolean,
  ): bigint {
    const ano = Number(competencia.slice(0, 4));
    const chave = transportadorCargas ? 'MEI_TAC' : 'MEI';
    const valor = linhaLegalVigente(linhas, 'SIMPLES_LIMITE', chave, `${competencia}-01`)?.valorInt;
    if (valor === null || valor === undefined) throw new ParametroLegalAusenteError('SIMPLES_LIMITE', `${competencia}-01`, chave); // F-PR4-7
    const anual = BigInt(valor);
    const inicioNoAno = inicio !== null && inicio.startsWith(`${ano}-`);
    const limite = inicioNoAno ? ((anual + 6n) / 12n) * BigInt(13 - Number(inicio!.slice(5, 7))) : anual;
    if (limite > 0n && acumulado > limite) {
      const fmt = (v: bigint) => `R$ ${(Number(v) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;
      const efeito =
        acumulado * 10n <= limite * 12n
          ? `desenquadramento do SIMEI a partir de 1º/01/${ano + 1} (Res. CGSN 140 art. 115 § 2º II "a" 1)`
          : inicioNoAno
            ? 'desenquadramento retroativo ao início de atividade (Res. CGSN 140 art. 115 § 2º II "a" 3)'
            : `desenquadramento retroativo a 1º/01/${ano} (Res. CGSN 140 art. 115 § 2º II "a" 2)`;
      alertas.push({
        severity: 'WARNING',
        codigo: 'LIMITE_MEI_EXCEDIDO',
        detalhe: `receita acumulada em ${ano} ${fmt(acumulado)} acima do limite do MEI ${fmt(limite)}: ${efeito}; comunique até o último dia útil do mês seguinte ao do excesso`,
      });
    }
    return limite;
  }

  private async visaoMei(scope: AccountingScope, competencia: string, m: MontagemMei): Promise<ApuracaoMei> {
    const das = await this.repo.findConfirmada(scope, competencia);
    return {
      ...m.calculada,
      enquadramento: m.enquadramento,
      receitaPaCents: Number(m.receitaPaCents),
      receitaAcumuladaAnoCents: Number(m.acumulado),
      limiteAnoCents: Number(m.limite),
      dasOficial: await this.dasOficial(scope, das),
      divergenciaCents: das ? Number(das.valorOficialCents) - m.calculada.totalCalculadoCents : null,
      alertas: m.alertas,
    };
  }

  /**
   * Item 31 — conferência das NFS-e autorizadas em produção × receita de serviços da competência (subrazão, líquida da
   * cota do profissional-parceiro). Só alerta, nunca bloqueia (LC 123 art. 26 § 10 e art. 25 §§ 6º–8º, red. 2027).
   * Severidade (D-2026-10-10-X14-ALERTA-INFORMATIVO, dono, chat, 2026-10-10), só quando há divergência — o ramo
   * INFO / REGIME_CAIXA saiu no X14-CAIXA PR-2 (F-CX-6 a): no caixa a conferência é com a receita auferida, como aqui:
   * - ME/EPP com competência antes do marco `INICIO_NFSE_NACIONAL_SIMPLES`: INFO / DOCUMENTO_MUNICIPAL_TRANSIÇÃO (documento municipal ainda aceito,
   *   Res. CGSN 140 art. 59 § 1º; item 3). Base do corte: Res. CGSN 191/2026 arts. 1º e 3º I, conferida no
   *   Normas RFB em 16/12/2026 (a fonte está na linha do marco);
   * - demais casos (inclusive o MEI): WARNING.
   */
  private async conferirNfse(
    scope: AccountingScope,
    competencia: string,
    linhasPa: Awaited<ReturnType<IReceitaFiscalRepository['findByCompetencia']>>,
    alertas: AlertaSimples[],
    contexto: { me: true; linhas: readonly LinhaLegal[] } | { me: false },
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    // F-PR4-10 (a), dono 10/10: a locação de bem móvel já chega fora daqui — a linha de receita só é SERVICO | REVENDA, e
    // a locação é a cota ALUGUEL_BEM_MOVEL do salão-parceiro, tirada em `servicosPa` (ME) e no MEI (F-PR4-11).
    const servicos = linhasPa.filter((l) => l.natureza !== 'REVENDA').reduce((t, l) => t + l.receitaCents - l.cotaProfissionalCents, 0n);
    const nfse = await this.fiscalDocumentRepo.somaNfseAutorizadaNaCompetencia(scope, competencia, tx);
    if (nfse === servicos) return;
    const fmt = (v: bigint) => `R$ ${(Number(v) / 100).toFixed(2)}`;
    const detalhe = `NFS-e autorizadas em ${competencia} somam ${fmt(nfse)}; a receita de serviços do subrazão é ${fmt(servicos)}`;
    const nacional = contexto.me ? dataDoMarco(contexto.linhas, 'INICIO_NFSE_NACIONAL_SIMPLES', `${competencia}-01`) : null;
    if (nacional !== null && competencia < nacional.slice(0, 7)) {
      alertas.push({ codigo: 'NFSE_DIVERGE_RECEITA', severity: 'INFO', motivoInformativo: 'DOCUMENTO_MUNICIPAL_TRANSIÇÃO', detalhe: `${detalhe} (documento municipal ainda aceito até ${rotuloDoMarco(vesperaDoMarco(nacional))})` });
    } else {
      alertas.push({ codigo: 'NFSE_DIVERGE_RECEITA', severity: 'WARNING', detalhe });
    }
  }

  // ---- PR-4: saída para documentos (item 29) ----

  /**
   * GET …/aliquotas/:competencia — sugestão do % efetivo de ISS a reter pelo tomador na prestação da competência M
   * (LC 123 art. 21 § 4º; Res. CGSN 140 art. 27), por atividade do cadastro de serviços e das que tiveram receita no PA
   * (F-PR4-4: a faixa é a do RBT12 GLOBAL; a atividade não precisa de receita para aparecer):
   * - M = mês de abertura do CNPJ (F-PR4-1/3): 2% (§ 4º II); a partir de 2027, também o mês seguinte (Res. CGSN 140
 *   art. 27 II, red. Res. CGSN 190/2026);
   * - até 2026: faixa do mês anterior, PA = M−1 (§ 4º I red. LC 155) — o 2º mês usa a receita do 1º × 12 (F-PR4-2 a);
   * - a partir de 2027: faixa do mês da prestação, PA = M (red. LC 227 art. 169; efeitos art. 182 I "b"), janela
   *   M−13…M−2 (LC 214 art. 517) e tabelas vigentes em M.
   * Sem piso no percentual puro da tabela (F-PR4-5); benefício municipal cadastrado reduz o ISS com piso de 2% (SIMPLES-PISO-ANEXO-XI, F-PI-2). O `pTotTribSN` só é sugerido (B-4 → b). A partir de 2027, os % de
   * ICMS/IBS/CBS da faixa para o crédito do adquirente (art. 23 § 2º, red. LC 214).
   */
  async aliquotas(scope: AccountingScope, competencia: string): Promise<AliquotasSimples> {
    this.assertRead(scope);
    if (await this.ehMei(scope, competencia)) {
      throw new ValidationError('O MEI recolhe valores fixos pelo SIMEI: não há alíquota efetiva para retenção nem para crédito (Res. CGSN 140 art. 101).');
    }
    const catalogo = [...new Set((await this.serviceFiscalRepo.listByScope(scope)).map((p) => p.cTribNac))].map((cTribNac) => ({ natureza: 'SERVICO' as const, cTribNac }));
    const perfil = await this.companyProfileRepo.findByYear(scope, Number(competencia.slice(0, 4)));
    const inicio = perfil?.regime === 'SIMPLES' ? perfil.inicioAtividadeEm?.slice(0, 7) : undefined;
    // Res. CGSN 140 art. 27 II: 2% no mês de início; a partir de 2027, também no mês seguinte (red. Res. CGSN 190/2026).
    const mesSeguinte = !!inicio && proximo(inicio, 1) === competencia;
    const doisPorCentoNoMesSeguinte =
      mesSeguinte && competencia >= dataDoMarco(await this.legalParams.fotografia(['MARCO_LEGAL']), 'INICIO_CGSN190_MES_SEGUINTE', `${competencia}-01`).slice(0, 7);
    if (inicio === competencia || doisPorCentoNoMesSeguinte) {
      return {
        competencia,
        mesReferencia: competencia,
        sugestao: true,
        regra: 'INICIO_ATIVIDADE',
        periodoApuracao: null,
        rbt12Cents: null,
        janelaRbt12: null,
        atividades: catalogo.map((a) => ({ anexo: null, ...a, faixa: null, fatorR: null, aliquotaEfetiva: null, issRetencao: '2.0000', beneficioMunicipal: null, pTotTribSNSugerido: null, creditoAdquirente: null })),
        avisos: [AVISO_INICIO, ...AVISOS_ALIQUOTA],
        alertas: [],
      };
    }
    const mesPrestacao = competencia >= inicioLc214Competencia(await this.legalParams.fotografia(['MARCO_LEGAL']), `${competencia}-01`);
    const pa = mesPrestacao ? competencia : proximo(competencia, -1);
    const m = await this.montar(scope, pa, undefined, catalogo);
    return {
      competencia,
      mesReferencia: pa,
      sugestao: true,
      regra: mesPrestacao ? 'FAIXA_MES_PRESTACAO' : 'FAIXA_MES_ANTERIOR',
      periodoApuracao: pa,
      rbt12Cents: m.calculada.rbt12Cents,
      janelaRbt12: m.calculada.janelaRbt12,
      atividades: m.calculada.atividades.map((a) => ({
        anexo: a.anexo,
        natureza: a.natureza,
        cTribNac: a.cTribNac,
        faixa: a.faixa,
        fatorR: a.fatorR,
        aliquotaEfetiva: a.aliquotaEfetiva,
        issRetencao: a.percentuais.ISS ?? null,
        beneficioMunicipal: ((b) =>
          b ? { legislacao: b.legislacao, tipo: b.tipo, pisoAplicado: a.beneficioIss?.pisoAplicado ?? false, excecaoPiso: a.beneficioIss?.excecaoPiso ?? excecaoPisoIss(a.cTribNac) } : null)(
          m.beneficios.get(`${a.natureza}|${a.cTribNac ?? ''}`),
        ),
        pTotTribSNSugerido: a.aliquotaEfetiva,
        creditoAdquirente: mesPrestacao ? { ICMS: a.percentuais.ICMS ?? null, IBS: a.percentuais.IBS ?? null, CBS: a.percentuais.CBS ?? null } : null,
      })),
      avisos: AVISOS_ALIQUOTA,
      alertas: m.alertas,
    };
  }

  // ---- item 21 e CICLO-FISCAL item 17b: provisão ----

  /** Completa a provisão do DAS registrado; o que a impede não desfaz o registro (`provisaoPendente`). */
  private async provisionar(scope: AccountingScope, competencia: string): Promise<void> {
    try {
      await this.acertarProvisao(scope, competencia);
    } catch (error) {
      logger.warn('Simples: provisão pendente (o DAS fica registrado; repita o PUT com o mesmo DAS para completar)', {
        competencia,
        motivo: error instanceof Error ? error.message : String(error),
      });
    }
  }

  /** CICLO-FISCAL item 17b — a rotina completa a provisão do DAS já registrado; aqui o que a impede sobe como erro. */
  async reconcileProvisaoPeloSistema(scope: AccountingScope, competencia: string): Promise<void> {
    await this.acertarProvisao(scope, competencia);
  }

  /**
   * CICLO-FISCAL item 17b (F-CF-5 b, F-CF-5a a) — a provisão estimada da competência, pelo valor calculado da prévia, uma viva por
   * vez. Só a rotina chama. Estornada à mão, não volta: quem decide aí é a pessoa. O MEI não tem estimada: a provisão dele é a
   * do DAS registrado.
   */
  async provisionarEstimativaPeloSistema(scope: AccountingScope, ocorrenciaId: string, competencia: string, valorCents: bigint): Promise<void> {
    if (await this.repo.findConfirmada(scope, competencia)) return this.acertarProvisao(scope, competencia);
    if (await this.ehMei(scope, competencia)) return;
    const fim = fimDoMes(competencia);
    const estimadas = await this.journalRepo.findManyBySource(scope, SIMPLES_DAS_ESTIMATE_SOURCE_TYPE, { date: new Date(fim) });
    const atual = estimadas.find(viva);
    if (atual ? valorDe(atual) === valorCents || (await this.statusDoPeriodo(scope, competencia)) !== 'OPEN' : valorCents === 0n) return;
    if (!atual && estimadas.length > 0) {
      const estorno = await this.journalRepo.findById(scope, estimadas[estimadas.length - 1].reversedById!);
      if (estorno?.createdById !== scope.actorUserId) throw new ValidationError(`A provisão estimada de ${mesAno(competencia)} foi estornada à mão: a rotina não lança outra.`);
    }
    const versao = 1 + Math.max(0, ...estimadas.map((e) => e.sourceId!.split(':v')).filter(([id]) => id === ocorrenciaId).map(([, n]) => Number(n)));
    const nova =
      valorCents === 0n
        ? null
        : this.lancamento(scope, await this.contasDaProvisao(scope), valorCents, {
            date: fim,
            description: `Provisão estimada do DAS do Simples Nacional — ${competencia} (valor calculado, à espera do DAS)`,
            sourceType: SIMPLES_DAS_ESTIMATE_SOURCE_TYPE,
            sourceId: `${ocorrenciaId}:v${versao}`,
          });
    if (nova) await this.postingService.validateEntry(scope, nova);
    if (atual) await this.estornar(scope, [atual], `o valor calculado de ${competencia} mudou`);
    if (nova) await this.postingService.postEntry(scope, nova);
    // Quem lança depois confere: um DAS registrado no meio não viu esta estimada.
    await this.acertarProvisao(scope, competencia);
  }

  /**
   * CICLO-FISCAL item 17b (dono, 23/12/2026) — o DAS que a estimada esperava não vem mais, porque a empresa saiu do Simples ou
   * virou MEI, que não tem estimada: a rotina estorna o que ela lançou. `esperadas` = as competências que ainda têm DAS a registrar. Com DAS registrado, a estimada
   * é da provisão dele e fica. Acha pelo razão: a obrigação, a troca de regime já apagou.
   */
  async estornarEstimadasPeloSistema(ownerUserId: string, ano: number, esperadas: readonly string[], scopeOf: (unitId: string) => AccountingScope): Promise<void> {
    const mei = (await this.companyProfileRepo.findByYear({ ownerUserId }, ano))?.regime === 'MEI';
    for (const estimada of await this.journalRepo.findLiveBySourceOfYear(ownerUserId, SIMPLES_DAS_ESTIMATE_SOURCE_TYPE, ano)) {
      const competencia = estimada.date.toISOString().slice(0, 7);
      if ((!mei && esperadas.includes(competencia)) || (await this.repo.findUltimaConfirmadaDaPj(ownerUserId, competencia))) continue;
      await this.estornar(scopeOf(estimada.unitId), [estimada], `${mesAno(competencia)} não tem mais DAS do Simples a registrar`);
    }
  }

  /** Leva a provisão ao valor do DAS vigente; outro DAS registrado no meio ⇒ de novo, pelo dele. Repetir não duplica. */
  private async acertarProvisao(scope: AccountingScope, competencia: string): Promise<void> {
    let acertado: string | null = null;
    for (;;) {
      const das = await this.repo.findConfirmada(scope, competencia);
      if (!das || das.id === acertado) return;
      await this.acertarPeloDas(scope, das);
      acertado = das.id;
    }
  }

  private async acertarPeloDas(scope: AccountingScope, das: SimplesApuracao): Promise<void> {
    const { pronto, nova, estornos, motivo } = await this.planejarProvisao(scope, das);
    await this.executarEstornos(scope, estornos, motivo);
    const entry = pronto ?? (nova && (await this.postingService.postEntry(scope, nova)));
    if (entry && !das.provisaoEntryId) await this.repo.setProvisaoEntryId(scope, das.id, entry.id);
  }

  /**
   * Pelo que o razão já tem, sem escrever. Competência aberta ⇒ só a oficial fica viva. Fechada com a estimada viva ⇒ ela fica, e
   * a diferença vai ao 1º período aberto (F-CF-5b a; mudança de estimativa, NBC TG 23 itens 34, 36 e 38). Sem estimada: fechada ⇒
   * pendente até reabrir; em definitivo, que não reabre ⇒ o que falta vai ao 1º período aberto do mesmo ano (dono, 23/12/2026) —
   * no ano seguinte seria retificar erro (NBC TG 23), e quem decide é o contador. O que impede sobe como erro, antes de qualquer
   * estorno.
   */
  private async planejarProvisao(scope: AccountingScope, das: SimplesApuracao): Promise<PlanoDaProvisao> {
    const fim = fimDoMes(das.competencia);
    // Antes dos lançamentos: fechada em definitivo, a competência não ganha mais nenhum, e a soma lida depois não muda.
    const status = await this.statusDoPeriodo(scope, das.competencia);
    const sourceIds = [das.id, ...(await this.repo.findSubstituidas(scope, das.competencia)).map((s) => s.id)];
    const estimadas = await this.journalRepo.findManyBySource(scope, SIMPLES_DAS_ESTIMATE_SOURCE_TYPE, { date: new Date(fim) });
    const oficiais = await this.journalRepo.findManyBySource(scope, SIMPLES_DAS_PROVISION_SOURCE_TYPE, { sourceIds });
    const ajustes = await this.journalRepo.findManyBySource(scope, SIMPLES_DAS_ADJUST_SOURCE_TYPE, { sourceIds });
    const oficial = oficiais.find((e) => e.sourceId === das.id);
    const ajuste = ajustes.find((e) => e.sourceId === das.id);
    const outrosAjustes = ajustes.filter((e) => viva(e) && e !== ajuste);
    const motivo = `a apuração do Simples ${das.id} a substitui`;
    // O vínculo aponta para o que ficou na competência ou para o ajuste: já acertado com ela fechada, e reabri-la não muda o total.
    // Só pode sobrar o ajuste de outro DAS, registrado ao mesmo tempo.
    if (das.provisaoEntryId && !oficial) return { estornos: await this.diasDeEstorno(scope, outrosAjustes), motivo };

    const estimada = estimadas.find(viva);
    const daCompetencia = [...estimadas, ...oficiais].filter(viva);
    const definitiva = !estimada && status === 'HARD_CLOSED';
    if (oficial || status === 'OPEN' || !(estimada || definitiva)) {
      const nova = oficial
        ? undefined
        : this.lancamento(scope, await this.contasDaProvisao(scope), das.valorOficialCents, {
            date: fim,
            description: `Provisão do DAS do Simples Nacional — ${das.competencia} ${citacaoDo(das)}`,
            sourceType: SIMPLES_DAS_PROVISION_SOURCE_TYPE,
            sourceId: das.id,
          });
      if (nova) await this.postingService.validateEntry(scope, nova);
      return { pronto: oficial, nova, estornos: await this.diasDeEstorno(scope, [...daCompetencia, ...ajustes.filter(viva)].filter((e) => e !== oficial)), motivo };
    }

    const [base] = daCompetencia;
    const diferenca = das.valorOficialCents - daCompetencia.reduce((soma, e) => soma + valorDe(e), 0n);
    const pronto = ajuste ?? (diferenca === 0n ? base : undefined);
    const nova = pronto
      ? undefined
      : this.lancamento(scope, base ? await this.contasDe(scope, base) : await this.contasDaProvisao(scope), diferenca, {
          date: await this.diaAberto(scope, fim, definitiva),
          description: `${base ? 'Ajuste da provisão' : 'Provisão'}${estimada ? ' estimada' : ''} do DAS do Simples Nacional da competência ${das.competencia}${base ? ' ao valor oficial' : ''} ${citacaoDo(das)}`,
          sourceType: SIMPLES_DAS_ADJUST_SOURCE_TYPE,
          sourceId: das.id,
        });
    if (nova) await this.postingService.validateEntry(scope, nova);
    return { pronto, nova, estornos: await this.diasDeEstorno(scope, outrosAjustes, definitiva), motivo };
  }

  /**
   * Por que a provisão do DAS registrado não entrou: o mesmo plano que a lança, sem lançar. O motivo é do estado dos livros, não de
   * quem lê; por isso o plano, que só lê, roda sem a capacidade de quem pediu.
   */
  private async motivoDaPendencia(scope: AccountingScope, das: SimplesApuracao): Promise<string> {
    try {
      await this.planejarProvisao({ ...scope, access: null }, das);
      return this.policy.canPost(scope)
        ? 'A provisão já pode ser lançada: registre o DAS de novo, com o mesmo número e valor.'
        : 'A provisão já pode ser lançada, mas o seu acesso não lança na contabilidade: peça a quem lança para registrar o DAS de novo, com o mesmo número e valor.';
    } catch (error) {
      if (error instanceof AccountingPeriodNotOpenError) return `O período ${mesAno(das.competencia)} não está aberto na contabilidade: reabra-o para lançar a provisão.`;
      if (error instanceof AppError && error.statusCode < 500) return error.message;
      throw error;
    }
  }

  /** Os DAS registrados da PJ no ano, de qualquer unidade, cuja provisão não entrou, com o motivo de cada um. */
  async provisoesPendentes(scope: AccountingScope, ano: number): Promise<Array<{ id: string; competencia: string; numeroDocumento: string; motivo: string }>> {
    const pendentes = await this.repo.findSemProvisaoDaPj(scope.ownerUserId, ano);
    return Promise.all(
      pendentes.map(async (das) => ({ id: das.id, competencia: das.competencia, numeroDocumento: das.numeroDocumento, motivo: await this.motivoDaPendencia({ ...scope, unitId: das.unitId }, das) })),
    );
  }

  /** Cada um no próprio dia ou, se o período dele fechou, no 1º aberto; sem onde estornar um deles, não estorna nenhum. */
  private async estornar(scope: AccountingScope, entries: readonly Pick<JournalEntryWithPostings, 'id' | 'date'>[], reason: string): Promise<void> {
    await this.executarEstornos(scope, await this.diasDeEstorno(scope, entries), reason);
  }

  private async diasDeEstorno(scope: AccountingScope, entries: readonly Pick<JournalEntryWithPostings, 'id' | 'date'>[], noAno = false): Promise<Estorno[]> {
    const estornos: Estorno[] = [];
    for (const e of entries) estornos.push({ id: e.id, dia: await this.diaAberto(scope, e.date.toISOString().slice(0, 10), noAno) });
    return estornos;
  }

  private async executarEstornos(scope: AccountingScope, estornos: readonly Estorno[], reason: string): Promise<void> {
    for (const { id, dia } of estornos) {
      await this.postingService.reverseEntry(scope, { unitId: scope.unitId, lancamentoId: id, reversalPostingDate: dia, reason, automaticWriter: true });
    }
  }

  private async statusDoPeriodo(scope: AccountingScope, competencia: string): Promise<string | undefined> {
    return (await this.periodRepo.findByYearMonth(scope, Number(competencia.slice(0, 4)), Number(competencia.slice(5, 7))))?.status;
  }

  /** `dia`, se o período dele está aberto; senão hoje, dentro do 1º período aberto depois dele. `noAno`: só serve no mesmo ano. */
  private async diaAberto(scope: AccountingScope, dia: string, noAno = false): Promise<string> {
    const ano = dia.slice(0, 4);
    const periodo = await this.periodRepo.findFirstOpenFrom(scope, Number(ano), Number(dia.slice(5, 7)));
    if (noAno && periodo?.year !== Number(ano)) {
      throw new ValidationError(
        `A contabilidade de ${mesAno(dia)} já fechou e nenhum mês seguinte de ${ano} está aberto. No ano seguinte, a provisão seria despesa de exercício anterior: quem decide como lançá-la é o contador.`,
      );
    }
    if (!periodo) throw new ValidationError(`Nenhum período contábil aberto a partir de ${mesAno(dia)} para acertar a provisão do DAS: abra um.`);
    const mes = `${periodo.year}-${String(periodo.month).padStart(2, '0')}`;
    if (dia.startsWith(mes)) return dia;
    const hoje = scopeToday(scope);
    return hoje.startsWith(mes) ? hoje : hoje < mes ? `${mes}-01` : fimDoMes(mes);
  }

  private async contasDaProvisao(scope: AccountingScope): Promise<ContasDaProvisao> {
    const fp = await this.fiscalProfileRepo.findByScope(scope);
    return {
      deducao: await this.conta(scope, fp?.simplesDasDeducaoAccountId, 'Simples Nacional (DAS) — dedução da receita'),
      recolher: await this.conta(scope, fp?.simplesRecolherAccountId, 'Simples Nacional a recolher'),
    };
  }

  /** As contas em que a provisão da competência está: o ajuste fecha nelas, mesmo que o perfil tenha mudado. */
  private async contasDe(scope: AccountingScope, provisao: JournalEntryWithPostings): Promise<ContasDaProvisao> {
    return {
      deducao: await this.conta(scope, provisao.postings.find((p) => p.debitCents > 0n)?.accountId, 'dedução da provisão já lançada'),
      recolher: await this.conta(scope, provisao.postings.find((p) => p.creditCents > 0n)?.accountId, 'Simples a recolher da provisão já lançada'),
    };
  }

  /** D dedução da receita / C Simples a recolher; valor negativo inverte os lados. */
  private lancamento(scope: AccountingScope, { deducao, recolher }: ContasDaProvisao, valorCents: bigint, dados: Pick<PostEntryInput, 'date' | 'description' | 'sourceType' | 'sourceId'>): PostEntryInput {
    const [debito, credito] = valorCents > 0n ? [deducao, recolher] : [recolher, deducao];
    const valor = Math.abs(Number(valorCents));
    return {
      unitId: scope.unitId,
      ...dados,
      automaticWriter: true,
      lines: [
        { accountCode: debito, debitCents: valor, creditCents: 0 },
        { accountCode: credito, debitCents: 0, creditCents: valor },
      ],
    };
  }

  private async conta(scope: AccountingScope, id: string | null | undefined, rotulo: string): Promise<string> {
    if (!id) throw new ValidationError(`Conta de ${rotulo} não configurada no perfil fiscal da unidade.`, null, 'PROVISION_ACCOUNT_INVALID');
    const account = await this.accountRepo.findById(scope, id);
    if (!account || account.deletedAt) throw new ValidationError(`Conta de ${rotulo} não encontrada nesta unidade.`, null, 'PROVISION_ACCOUNT_INVALID');
    return account.code;
  }

  // ---- visão (item 18) ----

  private async visao(scope: AccountingScope, competencia: string, m: Montagem): Promise<ApuracaoSimples> {
    const das = await this.repo.findConfirmada(scope, competencia);
    const { mesesFaltantes: _f, ...calc } = m.calculada;
    const alertas = [...m.alertas];
    // X14-CAIXA item 16: DAS oficial de PA no caixa registrado antes do PR-2 (memória sem o regime) foi calculado por
    // competência — o `divergenciaCents` abaixo já compara com a base caixa.
    if (das && m.regimeApuracao === 'CAIXA' && (das.memoria as { regimeApuracao?: unknown } | null)?.regimeApuracao !== 'CAIXA') {
      alertas.push({
        severity: 'WARNING',
        codigo: 'REGIME_CAIXA_RECALCULO',
        detalhe: `o DAS oficial de ${competencia} foi registrado com a apuração por competência; a base caixa dá ${(m.calculada.totalCalculadoCents / 100).toFixed(2)} — confira e retifique o PGDAS-D se for o caso`,
      });
    }
    return {
      ...calc,
      regimeApuracao: m.regimeApuracao,
      baseCaixa: m.baseCaixa,
      impedimentoCaixa: m.impedimentoCaixa,
      espelho: espelhoPgdas(m.entrada, m.calculada.atividades),
      dasOficial: await this.dasOficial(scope, das),
      divergenciaCents: das ? Number(das.valorOficialCents) - m.calculada.totalCalculadoCents : null,
      tieOut: m.tieOut,
      alertas,
    };
  }

  private assertManage(scope: AccountingScope): void {
    if (!this.policy.canManageTaxAssessment(scope)) throw new ForbiddenError('Você não tem permissão para registrar a apuração do Simples Nacional.');
  }

  private assertRead(scope: AccountingScope): void {
    if (!this.policy.canReadTaxAssessment(scope)) throw new ForbiddenError('Você não tem permissão para ler a apuração do Simples Nacional.');
  }
}

/** EFICIENCIA-FISCAL PR-4 item 19 — a linha do contrato no formato que o alerta puro lê. */
function toContratoParceria(c: SalaoParceriaContrato): ContratoParceria {
  return {
    id: c.id,
    profissionalContactId: c.profissionalContactId,
    homologadoEm: c.homologadoEm,
    vigenteDesde: c.vigenteDesde,
    vigenteAte: c.vigenteAte,
    deletedAt: c.deletedAt,
    profissionalCnpj: c.profissionalCnpj,
    checklistDeclarado: (c.checklistDeclarado as ChecklistParceria | null) ?? null,
  };
}
