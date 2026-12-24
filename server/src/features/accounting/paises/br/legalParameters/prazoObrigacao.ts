import type { LegalParameterFormatRegistration } from '../../../../legalParameters/public/formatRegistry.types';
import { so } from '../../../../legalParameters/public/formatRegistry.types';
import { isValidDateOnly } from '../../../../platform/public/dates';
import { MODALIDADES_DA_OBRIGACAO, REGRAS_PRAZO } from '../models/cicloFiscal';

const PARES = new Set(Object.entries(MODALIDADES_DA_OBRIGACAO).flatMap(([obrigacao, ms]) => ms.map((m) => `${obrigacao}/${m}`)));

/**
 * BE-INCR-CICLO-FISCAL PR-0 (BRIEF item 1; F-PBA-7 a) — formato da tabela `PRAZO_OBRIGACAO`: chave = obrigação,
 * discriminador = modalidade (`@<IBGE>` = só naquele município), valorTexto = regra; a prorrogação traz `valorJson.data`
 * no lugar da regra, porque a publicação aceita um valor só por linha. O par que o calendário não lê é recusado aqui, para
 * nenhuma linha publicada ficar sem efeito em silêncio.
 */
export const PRAZO_OBRIGACAO_FORMATS: readonly LegalParameterFormatRegistration[] = [
  {
    table: 'PRAZO_OBRIGACAO',
    domain: 'accounting',
    country: 'br',
    // A lei já marcou o fim destas: uma linha aberta as traria de volta ao calendário para sempre.
    endRequired: (l) => ['PIS', 'COFINS', 'DEFIS'].includes(l.chave),
    value: (l) => (l.valorJson != null ? 'json' : 'text'),
    check: (l) => {
      const m = /^([A-Z_]+)(@\d{7})?$/.exec(l.discriminador ?? '');
      const data = (l.valorJson as { data?: unknown } | null | undefined)?.data;
      const valorOk = l.valorJson != null
        ? typeof data === 'string' && isValidDateOnly(data) && Object.keys(l.valorJson as object).length === 1
        : l.valorTexto !== 'DATA_DA_LINHA' && (REGRAS_PRAZO as readonly string[]).includes(l.valorTexto ?? '');
      return so(
        m !== null && PARES.has(`${l.chave}/${m[1]}`) && valorOk,
        `chave/discriminador = obrigação/modalidade (${[...PARES].join(', ')}), com @<IBGE de 7 dígitos> na exceção do município; valorTexto = regra de prazo (${REGRAS_PRAZO.filter((r) => r !== 'DATA_DA_LINHA').join('|')}) ou valorJson {"data":"AAAA-MM-DD"} na prorrogação`,
      );
    },
  },
];
