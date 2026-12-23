/**
 * IBS-CBS-2027 PR-1 (BRIEF `docs/accounting/BE-INCR-IBS-CBS-2027-brief.md` itens 1–2; ADR-INCR-IBS-CBS-2027 D2) — alíquotas
 * de IBS/CBS como DADO versionado, no molde de `pisCofinsParams.ts`. As linhas moram em `legal_parameters` (tabela
 * `IBS_CBS`; chave = tributo, discriminador = ALIQUOTA | ALIQUOTA_UF | ALIQUOTA_MUN, `valorInt` = bp): 2026 CBS 0,9%
 * (LC 214 art. 346) e IBS estadual 0,1% (art. 343); 2027–2028 IBS 0,05% + 0,05% (art. 344); CBS 2027 = 10,4%
 * (referência de 10,5% da Res. SF 61/2026 − 0,1 p.p. do art. 347); 2028 espera nova resolução do Senado (art. 349 I). Sem linha PUBLISHED vigente ⇒
 * `SemLinhaVigenteError` (400) com mensagem nomeada.
 */
import { ParametroLegalAusenteError, SemLinhaVigenteError, linhaLegalVigente, linhasEmVigor, type LinhaLegal } from '../../legalParameters/models/legalParameter';

export type TributoConsumo = 'IBS' | 'CBS';
export type ChaveIbsCbs = 'ALIQUOTA' | 'ALIQUOTA_UF' | 'ALIQUOTA_MUN';

export interface ParametroIbsCbs {
  tributo: TributoConsumo;
  chave: ChaveIbsCbs;
  aliquotaBp: number;
  fonte: string;
  vigenteDesde: string; // YYYY-MM-DD
  vigenteAte: string | null; // YYYY-MM-DD inclusive; null = sem fim publicado
}

/** Mensagem do 400 quando a data não tem linha publicada da CBS (a referência é resolução do Senado, ano a ano; 2028 em diante ainda sem). */
export const CBS_REFERENCIA_NAO_PUBLICADA = 'alíquota de referência da CBS ainda não publicada para esta data (LC 214 art. 349 I)';

/** Fotografia das linhas `IBS_CBS` em vigor (só PUBLISHED, sem as substituídas — L-7); a linha DRAFT da CBS 2027 fica fora. */
export function tabelaIbsCbsDe(linhas: readonly LinhaLegal[]): readonly ParametroIbsCbs[] {
  return linhasEmVigor(linhas)
    .filter((l) => l.tabela === 'IBS_CBS' && l.discriminador !== 'VENCIMENTO') // PR-5: o vencimento é outra leitura (abaixo)
    .map((l) => {
      if (l.valorInt === null || (l.chave !== 'IBS' && l.chave !== 'CBS')) throw new Error(`ibsCbsParams: linha ${l.id} (${l.chave}/${l.discriminador ?? '∅'}) fora do formato de IBS_CBS`);
      return { tributo: l.chave, chave: l.discriminador as ChaveIbsCbs, aliquotaBp: l.valorInt, fonte: l.fonte, vigenteDesde: l.vigenteDesde, vigenteAte: l.vigenteAte };
    });
}

/**
 * IBS-CBS-2027 PR-3 (dono 22/10): taxa de referência PROVISÓRIA da CBS (tabela `IBS_CBS_PROVISORIA`, só PUBLISHED) — sem fonte
 * oficial; só a prévia da apuração a usa quando a linha oficial falta (art. 349 I). Mesmo formato de `ParametroIbsCbs`.
 */
export function tabelaProvisoriaCbsDe(linhas: readonly LinhaLegal[]): readonly ParametroIbsCbs[] {
  return linhasEmVigor(linhas)
    .filter((l) => l.tabela === 'IBS_CBS_PROVISORIA' && l.chave === 'CBS' && l.discriminador === 'ALIQUOTA' && l.valorInt !== null)
    .map((l) => ({ tributo: 'CBS' as const, chave: 'ALIQUOTA' as const, aliquotaBp: l.valorInt!, fonte: l.fonte, vigenteDesde: l.vigenteDesde, vigenteAte: l.vigenteAte }));
}

/** Linha vigente em `data` (date-only), a de `vigenteDesde` mais recente; sem linha ⇒ `SemLinhaVigenteError` (400). */
export function parametroIbsCbsVigente(tabela: readonly ParametroIbsCbs[], tributo: TributoConsumo, chave: ChaveIbsCbs, data: string): ParametroIbsCbs {
  let melhor: ParametroIbsCbs | undefined;
  for (const p of tabela) {
    if (p.tributo !== tributo || p.chave !== chave || p.vigenteDesde > data || (p.vigenteAte !== null && data > p.vigenteAte)) continue;
    if (!melhor || p.vigenteDesde > melhor.vigenteDesde) melhor = p;
  }
  if (!melhor) {
    const erro = new SemLinhaVigenteError('IBS_CBS', data, `${tributo}/${chave}`);
    if (tributo === 'CBS' && data >= '2027-01-01') erro.message = `${erro.message} — ${CBS_REFERENCIA_NAO_PUBLICADA}.`;
    throw erro;
  }
  return melhor;
}

/**
 * IBS-CBS-2027 PR-5 (BRIEF item 22; dono 23/10) — regra de vencimento do saldo a recolher (linha `IBS_CBS/<tributo>/VENCIMENTO`,
 * `valorTexto`). 2027: transição do Ato Conjunto RFB/CGIBS 15/2026 (jan a out); de nov/2027 em diante a regra geral (Decreto
 * 12.955/2026 art. 45 e Res. CGIBS 6/2026 art. 45: último dia útil do mês seguinte).
 */
export const REGRAS_VENCIMENTO_IBS_CBS = [
  'ULTIMO_DIA_UTIL_MES_SEGUINTE',
  'ULTIMO_DIA_UTIL_ABRIL_2027', // Ato 15 art. 2º: IBS de jan a mar/2027
  'ULTIMO_DIA_UTIL_SEGUNDO_MES_SEGUINTE', // Ato 15 art. 3º I
  'DIA_15_SEGUNDO_MES_SEGUINTE', // Ato 15 art. 3º II
] as const;
export type RegraVencimentoIbsCbs = (typeof REGRAS_VENCIMENTO_IBS_CBS)[number];

/** `regra: null` = linha publicada com regra que o código não sabe ler (achado 2 do #861; dono 23/10: `null` + aviso, não 500). */
export type VencimentoIbsCbs = { regra: RegraVencimentoIbsCbs; linhaId: string; fonte: string } | { regra: null; linhaId: string; valor: string };

/** A linha PUBLISHED vigente no 1º dia da competência (a de `vigenteDesde` mais recente); sem linha ⇒ `null` (aviso, não 400). */
export function vencimentoIbsCbsDe(linhas: readonly LinhaLegal[], tributo: TributoConsumo, competencia: string): VencimentoIbsCbs | null {
  const vigente = linhaLegalVigente(linhas, 'IBS_CBS', tributo, `${competencia}-01`, 'VENCIMENTO');
  if (!vigente) return null;
  if (!(REGRAS_VENCIMENTO_IBS_CBS as readonly string[]).includes(vigente.valorTexto ?? '')) {
    return { regra: null, linhaId: vigente.id, valor: vigente.valorTexto ?? '∅' };
  }
  return { regra: vigente.valorTexto as RegraVencimentoIbsCbs, linhaId: vigente.id, fonte: vigente.fonte };
}

/**
 * Onda 3.2 (fatia 3; dono 24/11) — o marco "a apuração de IBS/CBS começa" como LINHA, no lugar do literal `2027-01-01` em
 * código. A linha é a obrigação `OBRIGACAO_REGIME/IBS_CBS_APURACAO` dos regimes de apuração regular (a do Simples/MEI diz
 * `NAO_SE_APLICA` — optante recolhe no DAS, LC 214 art. 41 § 1º — e não define o início da apuração): LC 214 arts. 41 § 1º,
 * 43 e 45 § 6º e Decreto 12.955/2026 art. 44 § 6º; antes dela nada se apura (F-IBS-7 b, dispensa do art. 348 § 1º). O
 * `IBS_CBS/<tributo>/VENCIMENTO` NÃO serve: é a regra do prazo de recolhimento (Decreto 12.955 art. 45), não o início.
 * O marco é o menor `vigenteDesde` das linhas em vigor (PUBLISHED, não substituídas); mudar a data = trocar a linha.
 * Sem nenhuma linha ⇒ `null` (fail-closed: quem consome recusa ou não credita — nunca um default em código).
 */
export const OBRIGACAO_IBS_CBS_APURACAO = 'IBS_CBS_APURACAO';
const REGIMES_FORA_DA_APURACAO_REGULAR: ReadonlySet<string> = new Set(['SIMPLES', 'MEI']);

export function inicioApuracaoIbsCbs(linhas: readonly LinhaLegal[]): string | null {
  let menor: string | null = null;
  for (const l of linhasEmVigor(linhas)) {
    if (l.tabela !== 'OBRIGACAO_REGIME' || l.chave !== OBRIGACAO_IBS_CBS_APURACAO) continue;
    if (l.discriminador !== null && REGIMES_FORA_DA_APURACAO_REGULAR.has(l.discriminador)) continue;
    if (menor === null || l.vigenteDesde < menor) menor = l.vigenteDesde;
  }
  return menor;
}

/** `competencia` (AAAA-MM) cai antes do mês em que a apuração começa? Sem linha do marco ⇒ 400 (`exigirInicioApuracaoIbsCbs`). */
export function antesDoInicioDaApuracaoIbsCbs(linhas: readonly LinhaLegal[], competencia: string): boolean {
  return competencia < exigirInicioApuracaoIbsCbs(linhas, `${competencia}-01`).slice(0, 7);
}

/** Como `inicioApuracaoIbsCbs`, mas sem linha ⇒ `ParametroLegalAusenteError` (400 nomeado) — para quem recusa o pedido. */
export function exigirInicioApuracaoIbsCbs(linhas: readonly LinhaLegal[], dataConsultada: string): string {
  const inicio = inicioApuracaoIbsCbs(linhas);
  if (inicio === null) throw new ParametroLegalAusenteError('OBRIGACAO_REGIME', dataConsultada, OBRIGACAO_IBS_CBS_APURACAO);
  return inicio;
}
