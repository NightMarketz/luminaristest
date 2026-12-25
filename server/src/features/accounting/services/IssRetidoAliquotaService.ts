import { ValidationError } from '../../../lib/errors';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import type { DpsPayload } from '../dtos/DpsPayloadDto';
import type { AliquotasSimples } from './SimplesApuracaoService';

export const ISS_RATE_OVERRIDE_EVENT = 'dfe.iss_rate_override';
export const ISS_RETIDO_ALIQUOTA_DIVERGENTE = 'ISS_RETIDO_ALIQUOTA_DIVERGENTE';

/** Motivo escrito de quem libera a nota com alíquota diferente da calculada (dono, 24/12/2026). */
export interface LiberacaoAliquotaIss {
  motivo: string;
}

export interface DivergenciaAliquotaIss {
  cTribNac: string;
  /** Mês da prestação, `AAAA-MM`. */
  competencia: string;
  /** Percentual que sai na nota (`pAliq`), ex.: `5.00`. */
  aliquotaNota: string;
  /** Percentual efetivo do ISS no Simples; `null` quando o sistema não consegue calcular (`detalhe` diz por quê). */
  aliquotaEfetiva: string | null;
  /** Mês cuja faixa vale para a retenção. Vem da regra com vigência de `aliquotas()`, nunca fixo aqui. */
  mesReferencia: string | null;
  detalhe: string | null;
}

export interface AliquotaIssLiberada extends DivergenciaAliquotaIss {
  motivo: string;
}

/** A nota leva 2 casas e o cálculo, 4: arredondar ou cortar a mesma alíquota difere menos de 0,01 ponto. */
function diverge(nota: string, efetiva: string): boolean {
  return Math.abs(Math.round(Number(nota) * 10_000) - Math.round(Number(efetiva) * 10_000)) >= 100;
}

const pct = (v: string) => `${v.replace('.', ',')}%`;

function descrever(d: DivergenciaAliquotaIss): string {
  return d.aliquotaEfetiva === null
    ? `serviço ${d.cTribNac}: a nota sai com ISS retido de ${pct(d.aliquotaNota)} e o sistema não conseguiu calcular a alíquota do Simples (${d.detalhe})`
    : `serviço ${d.cTribNac}: a nota sai com ISS retido de ${pct(d.aliquotaNota)} e a alíquota calculada do Simples é ${pct(d.aliquotaEfetiva)} (mês de referência ${d.mesReferencia})`;
}

/**
 * RETENCOES-FONTE item 25 (P2) — a alíquota do ISS retido de quem paga o ISS dentro do Simples tem de ser a efetiva da
 * faixa (LC 123 art. 21 § 4º I; a diferença é de quem presta o serviço, § 4º-A). Divergiu, a emissão para e mostra os dois
 * números; só segue com motivo escrito, que vai para a trilha na mesma transação da nota. O mês de referência e os 2% do
 * início da atividade vêm de `SimplesApuracaoService.aliquotas`, por vigência.
 */
export class IssRetidoAliquotaService {
  constructor(private readonly aliquotas: (scope: AccountingScope, competencia: string) => Promise<AliquotasSimples>) {}

  async divergencias(scope: AccountingScope, grupos: ReadonlyArray<{ cTribNac: string; payload: DpsPayload }>): Promise<DivergenciaAliquotaIss[]> {
    const calculadas = new Map<string, AliquotasSimples | string>();
    const out: DivergenciaAliquotaIss[] = [];
    for (const { cTribNac, payload } of grupos) {
      const { prest, dCompet, valores } = payload.infDPS;
      const { tpRetISSQN, pAliq } = valores.trib.tribMun;
      if (tpRetISSQN !== 2 || prest.regTrib.opSimpNac !== 3 || prest.regTrib.regApTribSN !== 1) continue;
      const competencia = dCompet.slice(0, 7);
      if (!calculadas.has(competencia)) calculadas.set(competencia, await this.calcular(scope, competencia));
      const r = calculadas.get(competencia)!;
      const base = { cTribNac, competencia, aliquotaNota: pAliq ?? '0.00' };
      if (typeof r === 'string') {
        out.push({ ...base, aliquotaEfetiva: null, mesReferencia: null, detalhe: r });
        continue;
      }
      const efetiva =
        r.atividades.find((a) => a.natureza === 'SERVICO' && a.cTribNac === cTribNac)?.issRetencao ?? (r.regra === 'INICIO_ATIVIDADE' ? '2.0000' : null);
      if (efetiva === null) {
        out.push({ ...base, aliquotaEfetiva: null, mesReferencia: r.mesReferencia, detalhe: 'sem parcela de ISS calculada para este serviço' });
      } else if (diverge(base.aliquotaNota, efetiva)) {
        out.push({ ...base, aliquotaEfetiva: efetiva, mesReferencia: r.mesReferencia, detalhe: null });
      }
    }
    return out;
  }

  /** Barra a emissão com divergência não liberada; com o motivo, devolve o que a trilha registra por serviço. */
  async exigirLiberacao(
    scope: AccountingScope,
    grupos: ReadonlyArray<{ cTribNac: string; payload: DpsPayload }>,
    liberacao?: LiberacaoAliquotaIss,
  ): Promise<AliquotaIssLiberada[]> {
    const divergencias = await this.divergencias(scope, grupos);
    if (!divergencias.length) return [];
    const motivo = liberacao?.motivo.trim();
    if (!motivo) {
      const faltantes = divergencias.map(descrever);
      throw new ValidationError(
        `Alíquota do ISS retido diferente da calculada: ${faltantes.join('; ')}. Corrija a alíquota no perfil fiscal ou libere com o motivo escrito.`,
        { faltantes, divergenciasAliquotaIss: divergencias },
        ISS_RETIDO_ALIQUOTA_DIVERGENTE,
      );
    }
    return divergencias.map((d) => ({ ...d, motivo }));
  }

  /** Falta de cadastro (receita, folha, regime) não é "igual": vira texto e também pede liberação. */
  private async calcular(scope: AccountingScope, competencia: string): Promise<AliquotasSimples | string> {
    try {
      return await this.aliquotas(scope, competencia);
    } catch (error) {
      if (error instanceof ValidationError) return error.message;
      throw error;
    }
  }
}

/** Evento da trilha para a liberação, gravado na transação que cria a nota ou a nova tentativa. */
export function eventoAliquotaLiberada(scope: AccountingScope, documentId: string, attemptNo: number, l: AliquotaIssLiberada) {
  return {
    actorUserId: scope.actorUserId,
    eventType: ISS_RATE_OVERRIDE_EVENT,
    targetType: 'fiscal_document',
    targetId: documentId,
    payload: {
      documentId,
      attemptNo,
      cTribNac: l.cTribNac,
      competencia: l.competencia,
      aliquotaNota: l.aliquotaNota,
      aliquotaEfetiva: l.aliquotaEfetiva,
      mesReferencia: l.mesReferencia,
      reason: l.motivo,
    },
  };
}
