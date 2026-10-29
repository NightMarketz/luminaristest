import { z } from 'zod';
import { linhasEmVigor, type LinhaLegal } from '../../legalParameters/models/legalParameter';
import type { IssLinha } from './issCompetencia';

/**
 * EFICIENCIA-FISCAL PR-5 (BRIEF itens 28 e 29; F-EF-12 a; D-2026-10-28-EFICIENCIA-FISCAL-PR5-EXECUCAO lacuna 3) — ISS fixo da
 * sociedade uniprofissional (SUP), PURO. A tabela `ISS_FIXO_SUP` mora em `legal_parameters`, chave = município (IBGE 7):
 *  - faixas de profissionais habilitados com a base MENSAL por profissional (Lei SP 13.701/2003 art. 15 § 12, redação da Lei
 *    17.719/2021; corrigida todo ano — § 5º). Faixa II vale "para o número de profissionais que superar 5", e assim por diante;
 *  - "somatório progressivo dos produtos entre as faixas [...] e a alíquota" (§ 13);
 *  - alíquota do art. 16: 2 % para os itens 4 e 5 da lista (I "a"), 5 % para os demais subitens elegíveis (IV);
 *  - subitens elegíveis do caput do art. 15: 4.01, 4.02, 4.06, 4.08, 4.11–4.14, 4.16, 5.01, 7.01, 17.13, 17.15, 17.18 (o salão,
 *    6.01/6.02, fica fora).
 * O ISS TRIMESTRAL por profissional segue a tabela oficial da SF/SP, que trunca no centavo (R$ 6.048,39 × 3 × 2 % = 362,9034 ⇒
 * R$ 362,90). Os códigos "uso restrito" 04112/03380 (R$ 2.656,48) não entram: origem não documentada (Emenda 28/10 item 2).
 */

export const IssFixoSupJsonSchema = z
  .object({
    faixas: z
      .array(z.object({ ate: z.number().int().positive().nullable(), baseMensalPorProfissionalCents: z.number().int().positive() }).strict())
      .min(1),
    subitens: z.array(z.string().regex(/^\d{2}\.\d{2}$/)).min(1),
    aliquotaBpPorItem: z.record(z.string().regex(/^(\d{2}|\*)$/), z.number().int().min(1).max(10_000)),
    vencimento: z.literal('TRIMESTRAL'),
  })
  .strict()
  .refine((v) => v.faixas.every((f, i) => (i === v.faixas.length - 1 ? f.ate === null : f.ate !== null && (i === 0 || f.ate > v.faixas[i - 1].ate!))), {
    message: 'faixas em ordem crescente de `ate`, a última aberta (ate = null)',
  })
  .refine((v) => '*' in v.aliquotaBpPorItem, { message: "aliquotaBpPorItem precisa da alíquota padrão '*'" });
export type IssFixoSupTabela = z.infer<typeof IssFixoSupJsonSchema>;

export const SUP_VEDADO_NO_SIMPLES = 'SUP_VEDADO_NO_SIMPLES';
export const SUP_SUBITEM_INELEGIVEL = 'SUP_SUBITEM_INELEGIVEL';

/** Linha vigente da `ISS_FIXO_SUP` do município na data (a de `vigenteDesde` mais recente), ou null. */
export function tabelaIssFixoSupDe(linhas: readonly LinhaLegal[], codMun: string, data: string): { tabela: IssFixoSupTabela; fonte: string; id: string } | null {
  let melhor: LinhaLegal | undefined;
  for (const l of linhasEmVigor(linhas)) {
    if (l.tabela !== 'ISS_FIXO_SUP' || l.chave !== codMun || l.vigenteDesde > data || (l.vigenteAte && data > l.vigenteAte)) continue;
    if (!melhor || l.vigenteDesde > melhor.vigenteDesde) melhor = l;
  }
  if (!melhor || melhor.valorJson === null) return null;
  const json = typeof melhor.valorJson === 'string' ? JSON.parse(melhor.valorJson) : melhor.valorJson;
  return { tabela: IssFixoSupJsonSchema.parse(json), fonte: melhor.fonte, id: melhor.id };
}

/** `cTribNac` (6 dígitos, ex. 040101) ou subitem (04.01) ⇒ "04.01". */
export const subitemDe = (codigo: string): string => (/^\d{2}\.\d{2}$/.test(codigo) ? codigo : `${codigo.slice(0, 2)}.${codigo.slice(2, 4)}`);

export function aliquotaSupBp(t: IssFixoSupTabela, subitem: string): number {
  return t.aliquotaBpPorItem[subitemDe(subitem).slice(0, 2)] ?? t.aliquotaBpPorItem['*'];
}

export interface IssFixoTrimestral {
  trimestralCents: bigint;
  aliquotaBp: number;
  memoria: string[];
}

/**
 * ISS fixo de UM trimestre (art. 15 §§ 12–13; art. 16): para cada faixa, os profissionais que caem nela × o ISS trimestral por
 * profissional da faixa (base mensal × 3 × alíquota, truncado no centavo como a tabela oficial). Subitem fora do caput ⇒ erro.
 */
export function issFixoTrimestral(t: IssFixoSupTabela, profissionais: number, subitem: string): IssFixoTrimestral {
  if (!Number.isInteger(profissionais) || profissionais < 1) throw new RangeError('profissionais habilitados deve ser inteiro ≥ 1');
  const sub = subitemDe(subitem);
  if (!t.subitens.includes(sub)) throw new RangeError(`${SUP_SUBITEM_INELEGIVEL}: subitem ${sub} fora do regime especial (Lei SP 13.701 art. 15 caput)`);
  const aliquotaBp = aliquotaSupBp(t, sub);
  const memoria: string[] = [];
  let total = 0n;
  let anterior = 0;
  for (const f of t.faixas) {
    if (profissionais <= anterior) break;
    const ate = f.ate ?? Number.MAX_SAFE_INTEGER;
    const n = Math.min(profissionais, ate) - anterior;
    const porProfissional = (BigInt(f.baseMensalPorProfissionalCents) * 3n * BigInt(aliquotaBp)) / 10000n; // trunca no centavo
    total += porProfissional * BigInt(n);
    memoria.push(`${n} profissional(is) na faixa até ${f.ate ?? '∞'}: ${f.baseMensalPorProfissionalCents} × 3 × ${aliquotaBp / 100}% = ${porProfissional} centavos cada`);
    anterior = ate;
  }
  return { trimestralCents: total, aliquotaBp, memoria };
}

export const REQUISITOS_SUP = ['PRESTACAO_PESSOAL', 'RESPONSABILIDADE_TECNICA_INDIVIDUAL', 'SEM_ESTRUTURA_EMPRESARIAL', 'SOCIOS_HABILITADOS', 'EXIGENCIA_MUNICIPAL'] as const;
export type RequisitoSup = (typeof REQUISITOS_SUP)[number];

/**
 * Checklist do Tema 1.323 do STJ e da exigência municipal (ADR §6 item 28). Nada é inferido: só `SEM_ESTRUTURA_EMPRESARIAL`
 * sai do perfil (sociedade empresária ⇒ não atende — Lei SP 13.701 art. 15 § 2º VII); o resto fica `null` (não declarado).
 * Em SP, a exigência municipal traz a linha da P-EF-8: "limitada: exige amparo judicial" (§ 14: responsabilidade ilimitada).
 */
export function checklistSup(codMun: string, empresa: { sociedadeEmpresaria: boolean }): Array<{ requisito: RequisitoSup; atendido: boolean | null; fonte: string }> {
  const tema = 'STJ Tema 1.323; DL 406/1968 art. 9º § 3º';
  return [
    { requisito: 'PRESTACAO_PESSOAL', atendido: null, fonte: tema },
    { requisito: 'RESPONSABILIDADE_TECNICA_INDIVIDUAL', atendido: null, fonte: tema },
    { requisito: 'SEM_ESTRUTURA_EMPRESARIAL', atendido: empresa.sociedadeEmpresaria ? false : null, fonte: `${tema}; Lei SP 13.701 art. 15 § 2º VII` },
    { requisito: 'SOCIOS_HABILITADOS', atendido: null, fonte: tema },
    {
      requisito: 'EXIGENCIA_MUNICIPAL',
      atendido: null,
      fonte: codMun === '3550308' ? 'Lei SP 13.701 art. 15 § 14 (responsabilidade ilimitada do sócio) — limitada: exige amparo judicial (P-EF-8)' : 'legislação do município não lida',
    },
  ];
}

/** Trimestre-calendário (1..4) da competência YYYY-MM e se ela fecha o trimestre (mês 3, 6, 9 ou 12). */
export function trimestreDe(competencia: string): { trimestre: number; fecha: boolean } {
  const m = Number(competencia.slice(5, 7));
  return { trimestre: Math.ceil(m / 3), fecha: m % 3 === 0 };
}

/**
 * Item 29 — relatório de ISS por competência (X7 Fase C) com o enquadramento na SUP vigente: a linha PRÓPRIA (não retida) do
 * município passa a mostrar o ISS fixo no lugar da soma das notas; competência sem nota ganha a linha (documentos = 0). As
 * notas seguem contadas, e o retido fica como está. A ordem final é a do `agregarIssPorCompetencia`.
 */
export function aplicarIssFixoSup(linhas: readonly IssLinha[], fixos: ReadonlyArray<{ codMun: string; competencia: string; vIssCents: bigint }>): IssLinha[] {
  const out = linhas.map((l) => ({ ...l }));
  for (const f of fixos) {
    const l = out.find((x) => x.competencia === f.competencia && x.municipioIbge === f.codMun && !x.retido);
    if (l) l.vIssCents = f.vIssCents.toString();
    else out.push({ competencia: f.competencia, municipioIbge: f.codMun, retido: false, documentos: 0, documentosSemIss: 0, divergentes: 0, vServCents: '0', baseIssCents: '0', vIssCents: f.vIssCents.toString() });
  }
  return out.sort((a, b) => a.competencia.localeCompare(b.competencia) || a.municipioIbge.localeCompare(b.municipioIbge) || Number(a.retido) - Number(b.retido));
}
