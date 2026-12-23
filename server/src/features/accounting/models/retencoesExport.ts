import type { WithholdingLineView, WithholdingSummary } from '../dtos/WithholdingDto';

/**
 * RETENCOES-FONTE PR-4 (BRIEF `docs/accounting/BE-INCR-RETENCOES-FONTE-brief.md` item 32; ADR §6 item 13) — retenções na fonte
 * no pacote do contador (`EXPORT_RETENCOES`): FEITAS e SOFRIDAS, uma linha por retenção, por competência. As feitas saem da
 * leitura por linha, e não dos títulos de imposto: um título pode somar meses (Lei 9.430 art. 68 § 1º) e contaria em dobro.
 * Puro: só transporta o que já foi gravado. CNPJ/CPF da contraparte não entra (PII só na rota de linhas).
 */
export interface RetencoesDaCompetencia {
  competencia: string;
  feitas: readonly WithholdingLineView[];
  sofridas: WithholdingSummary['sofridas'];
}

/** Colunas da planilha, na ordem. `comprovante` = o que o cliente entregou (só nas sofridas). Estorno = linha negativa, com a data dele. */
export const RETENCOES_COLUMNS = [
  'competencia', 'direcao', 'tributo', 'codigoReceita', 'natRend', 'contraparte', 'comprovante', 'titulo', 'data', 'brutoCents', 'baseCents',
  'valorCents', 'dispensa',
] as const;

export function linhasExportRetencoes(r: RetencoesDaCompetencia): string[][] {
  const feitas = r.feitas.map((l) => [
    r.competencia, 'FEITA', l.tributo, l.codigoReceita ?? '', l.natRend ?? '', l.beneficiario.nome, '', l.titulo.documentNumber ?? '', l.dataFatoGerador,
    l.brutoCents, l.baseCents, l.amountCents, l.dispensa ?? '',
  ]);
  const sofridas = r.sofridas.flatMap((s) =>
    s.documentos.map((d) => [r.competencia, 'SOFRIDA', s.tributo, '', '', d.cliente, d.documento ?? '', d.titulo ?? '', d.estorno ?? d.recebimento, '', '', d.amountCents, '']),
  );
  return [...feitas, ...sofridas];
}

export function linhaMetaRetencoes(w: { periodStart: string; periodEnd: string }, meses: readonly RetencoesDaCompetencia[], geradoEm: Date): string {
  const soma = (valores: readonly string[]) => valores.reduce((t, v) => t + BigInt(v), 0n).toString();
  const feitas = soma(meses.flatMap((m) => m.feitas.map((l) => l.amountCents)));
  const sofridas = soma(meses.flatMap((m) => m.sofridas.map((s) => s.totalCents)));
  return `# kind=EXPORT_RETENCOES; periodStart=${w.periodStart}; periodEnd=${w.periodEnd}; feitasCents=${feitas}; sofridasCents=${sofridas}; geradoEm=${geradoEm.toISOString()}`;
}
