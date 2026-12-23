/**
 * BE-INCR-LEGAL-PARAMS PR-1 — as linhas que a migração semeia, lidas do MESMO arquivo (`prisma/data/
 * legal_parameters_v1.sql`) para os testes unitários dos cálculos (sem banco). Uma fonte só: o teste de igualdade
 * `legalParameterSeed.test.ts` garante que o `migration.sql` carrega este texto.
 */
import fs from 'fs';
import type { LegalParameter } from 'generated/prisma';
import path from 'path';
import { linhasEmVigor, type LinhaLegal } from '@/features/legalParameters/models/legalParameter';
import { tabelaApuracaoDe, type TabelaApuracao } from '@/features/accounting/models/taxAssessmentParams';
import { razaoCreditoPisCofins, tabelaPisCofinsDe, type ParametroPisCofins } from '@/features/accounting/models/pisCofinsParams';
import { tabelaPisCofinsItemDe } from '@/features/accounting/models/pisCofinsMonofasicoNcm';
import { cfopsImobilizadoDe } from '@/features/accounting/models/itemDestination';
import { matrizObrigacoesDe } from '@/features/accounting/models/obrigacoesPorRegime';
import { listaLc116De } from '@/features/accounting/models/lc116ListaNacional';
import { resolveEcdCodVerLc } from '@/lib/sped';

export const LEGAL_PARAMS_SEED_FILE = path.resolve(__dirname, '../../prisma/data/legal_parameters_v1.sql');
/** BE-INCR-SIMPLES-NACIONAL PR-1 — gerado por `scripts/gen-simples-anexos.mjs`; a migração carrega o mesmo texto. */
export const SIMPLES_SEED_FILE = path.resolve(__dirname, '../../prisma/data/legal_parameters_simples_v1.sql');
/** X14 PR-3 — a linha à mão da cota de gestão da parceria. */
export const SIMPLES_SEED_FILE_V2 = path.resolve(__dirname, '../../prisma/data/legal_parameters_simples_v2.sql');
/** X14 PR-4 — SALARIO_MINIMO 2024–2026 (decretos do Planalto). */
export const SIMPLES_SEED_FILE_V3 = path.resolve(__dirname, '../../prisma/data/legal_parameters_simples_v3.sql');
/** X14 PR-4 (F-PR4-13) — SIMPLES_LIMITE/MEI_TAC do transportador autônomo de cargas. */
export const SIMPLES_SEED_FILE_V4 = path.resolve(__dirname, '../../prisma/data/legal_parameters_simples_v4.sql');
/** SIMEI-TAC-12 — SIMEI_VALOR/CPP_TAC_PCT (12% do transportador) e o Anexo VII da LC 123 (CBS/IBS 2027+, ICMS/ISS 2029–2033). */
export const SIMPLES_SEED_FILE_V5 = path.resolve(__dirname, '../../prisma/data/legal_parameters_simples_v5.sql');
/** Verificação legal de 17/10/2026: Res. CGSN 190/2026 (DEFIS e SIMEI 2027). Mesma regra de igualdade com o migration.sql. */
export const SIMPLES_SEED_FILE_V6 = path.resolve(__dirname, '../../prisma/data/legal_parameters_simples_v6.sql');
/** BE-INCR-SIMPLES-CGSN-196 itens 2 e 5: teto do ISS 2027–28 com IBS (o artigo derroga a nota) e DEFIS pelo art. 144-F. */
export const SIMPLES_SEED_FILE_V7 = path.resolve(__dirname, '../../prisma/data/legal_parameters_simples_v7.sql');
/** Lacuna L-20261127-184105-7694: OBRIGACAO_REGIME/RECEITAS_ANTERIORES_OPCAO (Res. CGSN 140 arts. 144-D/E). Mesma regra de igualdade. */
export const SIMPLES_SEED_FILE_RECEITAS_ANTERIORES = path.resolve(__dirname, '../../prisma/data/legal_parameters_simples_receitas_anteriores_v1.sql');
export const SIMPLES_SEED_FILES = [SIMPLES_SEED_FILE, SIMPLES_SEED_FILE_V2, SIMPLES_SEED_FILE_V3, SIMPLES_SEED_FILE_V4, SIMPLES_SEED_FILE_V5, SIMPLES_SEED_FILE_V6, SIMPLES_SEED_FILE_V7, SIMPLES_SEED_FILE_RECEITAS_ANTERIORES];
/** PR-2: as tabelas restantes (exceto DEPRECIACAO_ANEXO_III, PR-3). Mesma regra de igualdade com o migration.sql. */
export const LEGAL_PARAMS_SEED_FILE_V2 = path.resolve(__dirname, '../../prisma/data/legal_parameters_v2.sql');
/** PR-3: DEPRECIACAO_ANEXO_III (cópia do fixture do Anexo III). Mesma regra de igualdade com o migration.sql. */
export const LEGAL_PARAMS_SEED_FILE_V3 = path.resolve(__dirname, '../../prisma/data/legal_parameters_v3.sql');
/** CSLL-LC224: linhas v4 de CSLL_ALIQUOTA (LC 224/2025). Mesma regra de igualdade com o migration.sql. */
export const LEGAL_PARAMS_SEED_FILE_V4 = path.resolve(__dirname, '../../prisma/data/legal_parameters_v4.sql');
/** BE-INCR-CSLL-BANCOS-Q1: linha v5 de CSLL_ALIQUOTA (código 3 antes de 01/04/2026). Mesma regra de igualdade. */
export const LEGAL_PARAMS_SEED_FILE_V5 = path.resolve(__dirname, '../../prisma/data/legal_parameters_v5.sql');
/** SIMPLES-PISO-ANEXO-XI bloco 2: MEI_ANEXO_XI (cópia do fixture do Anexo XI). Mesma regra de igualdade com o migration.sql. */
export const LEGAL_PARAMS_SEED_FILE_V6 = path.resolve(__dirname, '../../prisma/data/legal_parameters_v6.sql');
/** Verificação legal 17/10: lp8-csll-3-a..e substituem a lp5-csll-3-a (25% em 07–12/2021, 21% em 08–12/2022). */
export const LEGAL_PARAMS_SEED_FILE_V8 = path.resolve(__dirname, '../../prisma/data/legal_parameters_v8.sql');
/** Verificação legal 17/10 (PIS/Cofins item 9): NCM farmacêutico na TIPI vigente (IN RFB 2.121/2022 art. 452), supersede das linhas de 2011. */
export const LEGAL_PARAMS_SEED_FILE_LP9_PC = path.resolve(__dirname, '../../prisma/data/legal_parameters_lp9_pis_cofins_ncm.sql');
/** F-E4-1 (a): FERIADO_LOCAL — feriados estaduais e municipais (SP e São Paulo capital). Mesma regra de igualdade. */
export const LEGAL_PARAMS_SEED_FILE_FERIADO_LOCAL = path.resolve(__dirname, '../../prisma/data/legal_parameters_feriado_local_v1.sql');
/** BE-INCR-IRRF-DISTRIBUICAO PR-1 (item 5): IRRF_DISTRIBUICAO e TJLP 2026. Mesma regra de igualdade. */
export const LEGAL_PARAMS_SEED_FILE_IRRF_DISTRIBUICAO = path.resolve(__dirname, '../../prisma/data/legal_parameters_irrf_distribuicao_v1.sql');
/** IBS-CBS-2027 PR-1 (BRIEF item 1): tabela IBS_CBS. Mesma regra de igualdade com o migration.sql. */
export const LEGAL_PARAMS_SEED_FILE_IBS_CBS = path.resolve(__dirname, '../../prisma/data/legal_parameters_ibs_cbs_v1.sql');
/** IBS-CBS-2027 PR-5 (BRIEF itens 21–22): matriz IBS_CBS_APURACAO e IBS_CBS/VENCIMENTO. Mesma regra de igualdade com o migration.sql. */
export const LEGAL_PARAMS_SEED_FILE_IBS_CBS_V2 = path.resolve(__dirname, '../../prisma/data/legal_parameters_ibs_cbs_v2.sql');
/** CBS de 2027 = 10,4% (Res. SF 61/2026 + LC 214 art. 347). */
export const LEGAL_PARAMS_SEED_FILE_IBS_CBS_V3 = path.resolve(__dirname, '../../prisma/data/legal_parameters_ibs_cbs_v3.sql');
/** PRESUMIDO-TETO-78MI item 1 (F-PT-7 a): teto do Presumido em reais na TAX_ASSESSMENT. Mesma regra de igualdade com o migration.sql. */
export const LEGAL_PARAMS_SEED_FILE_PRESUMIDO_TETO = path.resolve(__dirname, '../../prisma/data/legal_parameters_presumido_teto_v1.sql');
/** RETENCOES-FONTE PR-1 (itens 1, 2, 3 e 7): RETENCAO, RETENCAO_CODIGO, NATUREZA_RENDIMENTO e IRRF_PF_MENSAL. Mesma regra de igualdade. */
export const LEGAL_PARAMS_SEED_FILE_RETENCOES = path.resolve(__dirname, '../../prisma/data/legal_parameters_retencoes_v1.sql');
/** RETENCOES-FONTE lacuna 9 (NT EFD-Reinf 02/2026): 12001 com o tipo de isenção 12, supersede a linha de 2026. Mesma regra de igualdade. */
export const LEGAL_PARAMS_SEED_FILE_RETENCOES_V2 = path.resolve(__dirname, '../../prisma/data/legal_parameters_retencoes_v2.sql');
/** RETENCOES-FONTE PR de dado (29/10): INSS/CPRB 3,5% até 2027 e 11% desde 2028; código 116201 do INSS. Mesma regra de igualdade. */
export const LEGAL_PARAMS_SEED_FILE_RETENCOES_V3 = path.resolve(__dirname, '../../prisma/data/legal_parameters_retencoes_v3.sql');
/** ISS-TRANSICAO-IBS PR-1 (BRIEF itens 1, 2 e 5): fim do ISS_LIMITE, ISS_TRANSICAO e IBS DRAFT 2029–2032. Mesma regra de igualdade. */
export const LEGAL_PARAMS_SEED_FILE_ISS_TRANSICAO = path.resolve(__dirname, '../../prisma/data/legal_parameters_iss_transicao_v1.sql');
/** ISS-TRANSICAO-IBS PR-2 (BRIEF item 10): ISS_LIMITE/ALIQUOTA_MIN_BP por vigência (2025–2032). Mesma regra de igualdade. */
export const LEGAL_PARAMS_SEED_FILE_ISS_TRANSICAO_V2 = path.resolve(__dirname, '../../prisma/data/legal_parameters_iss_transicao_v2.sql');
/** BE-INCR-NFCE PR-3 (item 17): limites da NFC-e (Aj. SINIEF 19/16 cl. 4ª VII "a" e § 4º). Mesma regra de igualdade. */
export const LEGAL_PARAMS_SEED_FILE_NFCE_LIMITE = path.resolve(__dirname, '../../prisma/data/legal_parameters_nfce_limite_v1.sql');
/** BE-INCR-NFCE PR-4 (EMENDA-3 E3-2 a): UF sem pedido de inutilização desde 01/11/2026. Mesma regra de igualdade. */
export const LEGAL_PARAMS_SEED_FILE_INUT_NAO_SE_APLICA = path.resolve(__dirname, '../../prisma/data/legal_parameters_inut_nao_se_aplica_v1.sql');
/** EFICIENCIA-FISCAL PR-2 (item 11): NCM sob ICMS-ST em SP até 31/03/2026, DRAFT. Mesma regra de igualdade. */
export const LEGAL_PARAMS_SEED_FILE_ICMS_ST_NCM_UF = path.resolve(__dirname, '../../prisma/data/legal_parameters_icms_st_ncm_uf_v1.sql');
/** EFD-REINF PR-3 (BRIEF item 20): linha REINF da matriz OBRIGACAO_REGIME. Mesma regra de igualdade com o migration.sql. */
export const LEGAL_PARAMS_SEED_FILE_REINF = path.resolve(__dirname, '../../prisma/data/legal_parameters_reinf_v1.sql');
/** EFICIENCIA-FISCAL PR-3 (itens 15–17): ENCARGO_FOLHA (INSS, patronal, FGTS, teto RGPS 2026). Mesma regra de igualdade. */
export const LEGAL_PARAMS_SEED_FILE_ENCARGO_FOLHA = path.resolve(__dirname, '../../prisma/data/legal_parameters_encargo_folha_v1.sql');
// EFICIENCIA-FISCAL PR-5 (itens 26 e 32): presunção HOSPITALAR e redução NBS de 2027.
export const LEGAL_PARAMS_SEED_FILE_EFICIENCIA_SERVICOS = path.resolve(__dirname, '../../prisma/data/legal_parameters_eficiencia_servicos_v1.sql');
/** BE-INCR-DP-F0-F1 PR-2 (itens 20–23): INSS_EMPREGADO 2026, FGTS_APRENDIZ_BP e as tabelas do eSocial. Mesma regra de igualdade. */
export const LEGAL_PARAMS_SEED_FILE_DP = path.resolve(__dirname, '../../prisma/data/legal_parameters_dp_v1.sql');
/** BE-INCR-DP-F2 PR-0R (itens 65–66): FOLHA_REGRA e DP_CATEGORIA_ENCARGO. Mesma regra de igualdade. */
export const LEGAL_PARAMS_SEED_FILE_DP_REGRAS = path.resolve(__dirname, '../../prisma/data/legal_parameters_dp_regras_v1.sql');
/** D-2026-12-19-DP-DIVISOR-SEIS-DIAS: o divisor do salário-hora desde 16/12/2026 (substitui a linha da v1). Mesma regra de igualdade. */
export const LEGAL_PARAMS_SEED_FILE_DP_REGRAS_V2 = path.resolve(__dirname, '../../prisma/data/legal_parameters_dp_regras_v2.sql');
/** BE-INCR-DP-F2 PR-1 (item 13): ESOCIAL_TIPO_DEPENDENTE (Tabela 07 do eSocial). Mesma regra de igualdade. */
export const LEGAL_PARAMS_SEED_FILE_DP_DEPENDENTE = path.resolve(__dirname, '../../prisma/data/legal_parameters_dp_dependente_v1.sql');
/** Onda 3.2 fatia 4 (dono, 24/11/2026): MARCO_LEGAL/INICIO_LC214_RBT12 (LC 214 art. 517 + 544 III). Mesma regra de igualdade. */
export const LEGAL_PARAMS_SEED_FILE_MARCO_LEGAL = path.resolve(__dirname, '../../prisma/data/legal_parameters_marco_legal_v1.sql');
/** Onda 3.2 ressalva do #1363 (dono, 24/11/2026): INICIO_OPCAO_IBS_CBS_DAS, FIM_REGIME_CAIXA_SIMPLES, INICIO_IBS_MUNICIPAL. Mesma regra de igualdade. */
export const LEGAL_PARAMS_SEED_FILE_MARCO_LEGAL_V2 = path.resolve(__dirname, '../../prisma/data/legal_parameters_marco_legal_v2.sql');
/** PAIS-NA-BORDA-F3 PR-F3-3 (itens 19 a 22): INICIO_TRANSICAO_ISS e FIM_RESULTADO_TRANSICAO_LUCROS. Mesma regra de igualdade. */
export const LEGAL_PARAMS_SEED_FILE_MARCO_LEGAL_V3 = path.resolve(__dirname, '../../prisma/data/legal_parameters_marco_legal_v3.sql');
/** PAIS-NA-BORDA-F3 PR-F3-3 fatia 2: FIM_PIS_COFINS, ANO_TESTE_IBS_CBS, FIM_DEFIS, INICIO_NFSE_NACIONAL_SIMPLES, INICIO_CGSN190_MES_SEGUINTE. */
export const LEGAL_PARAMS_SEED_FILE_MARCO_LEGAL_V4 = path.resolve(__dirname, '../../prisma/data/legal_parameters_marco_legal_v4.sql');
/** Onda 3.2 fatia 5 (dono, 24/11/2026): CST_IBS_CBS, CCLASSTRIB_IBS_CBS e CCREDPRES_IBS_CBS (IT 2025.002 v1.70), gerado da TSV da transcrição. Mesma regra de igualdade. */
export const LEGAL_PARAMS_SEED_FILE_IBS_CBS_TABELAS = path.resolve(__dirname, '../../prisma/data/legal_parameters_ibs_cbs_tabelas_v1.sql');
/** Lacuna 84ad (dono, 24/11/2026): as 4 linhas PIS_COFINS republicadas (supersedes lp1-pc-*) com a fonte da LC 214 art. 542. Mesma regra de igualdade. */
export const LEGAL_PARAMS_SEED_FILE_PIS_COFINS_FONTE = path.resolve(__dirname, '../../prisma/data/legal_parameters_pis_cofins_fonte_v1.sql');
/** Vencimentos de IBS e CBS de 2027 (Ato Conjunto 15/2026 e regra geral). */
export const LEGAL_PARAMS_SEED_FILE_IBS_CBS_VENCIMENTOS = path.resolve(__dirname, '../../prisma/data/legal_parameters_ibs_cbs_vencimentos_v1.sql');
/** LC 239/2026: acréscimo da presunção de 10% para 20% (IRPJ 01/01/2027; CSLL 01/03/2027). Mesma regra de igualdade. */
export const LEGAL_PARAMS_SEED_FILE_LC239_ACRESCIMO = path.resolve(__dirname, '../../prisma/data/legal_parameters_lc239_acrescimo_v1.sql');
/** CICLO-FISCAL PR-0: prazo de cada obrigação do calendário. Mesma regra de igualdade. */
export const LEGAL_PARAMS_SEED_FILE_PRAZO_OBRIGACAO = path.resolve(__dirname, '../../prisma/data/legal_parameters_prazo_obrigacao_v1.sql');
/** CICLO-FISCAL: os prazos que faltavam (DCTFWeb do 13º, …). Mesma regra de igualdade. */
export const LEGAL_PARAMS_SEED_FILE_PRAZO_OBRIGACAO_V2 = path.resolve(__dirname, '../../prisma/data/legal_parameters_prazo_obrigacao_v2.sql');
/**
 * Lista dos testes unitários: tudo o que o banco de integração semeia (`LEGAL_PARAMS_SEEDS`, templateDb.ts), menos:
 * - os `legal_parameters_simples_*`, que têm lista própria (`SIMPLES_SEED_FILES`, acima; quem precisa concatena as duas).
 *   Motivo da separação não registrado.
 * - `legal_parameters_dp_paternidade_v1.sql`, que `licencaPaternidade.test.ts` lê direto. Motivo não registrado.
 * `templateDbSeeds.test.ts` falha se um arquivo novo não entrar aqui nem nas exceções.
 */
export const LEGAL_PARAMS_SEED_FILES = [LEGAL_PARAMS_SEED_FILE, LEGAL_PARAMS_SEED_FILE_V2, LEGAL_PARAMS_SEED_FILE_V3, LEGAL_PARAMS_SEED_FILE_V4, LEGAL_PARAMS_SEED_FILE_V5, LEGAL_PARAMS_SEED_FILE_V6, LEGAL_PARAMS_SEED_FILE_V8, LEGAL_PARAMS_SEED_FILE_LP9_PC, LEGAL_PARAMS_SEED_FILE_FERIADO_LOCAL, LEGAL_PARAMS_SEED_FILE_IBS_CBS, LEGAL_PARAMS_SEED_FILE_IBS_CBS_V2, LEGAL_PARAMS_SEED_FILE_IBS_CBS_V3, LEGAL_PARAMS_SEED_FILE_IBS_CBS_VENCIMENTOS, LEGAL_PARAMS_SEED_FILE_IRRF_DISTRIBUICAO, LEGAL_PARAMS_SEED_FILE_PRESUMIDO_TETO, LEGAL_PARAMS_SEED_FILE_RETENCOES, LEGAL_PARAMS_SEED_FILE_RETENCOES_V2, LEGAL_PARAMS_SEED_FILE_RETENCOES_V3, LEGAL_PARAMS_SEED_FILE_ISS_TRANSICAO, LEGAL_PARAMS_SEED_FILE_ISS_TRANSICAO_V2, LEGAL_PARAMS_SEED_FILE_NFCE_LIMITE, LEGAL_PARAMS_SEED_FILE_INUT_NAO_SE_APLICA, LEGAL_PARAMS_SEED_FILE_ICMS_ST_NCM_UF, LEGAL_PARAMS_SEED_FILE_REINF, LEGAL_PARAMS_SEED_FILE_ENCARGO_FOLHA, LEGAL_PARAMS_SEED_FILE_EFICIENCIA_SERVICOS, LEGAL_PARAMS_SEED_FILE_DP, LEGAL_PARAMS_SEED_FILE_DP_REGRAS, LEGAL_PARAMS_SEED_FILE_DP_REGRAS_V2, LEGAL_PARAMS_SEED_FILE_DP_DEPENDENTE, LEGAL_PARAMS_SEED_FILE_MARCO_LEGAL, LEGAL_PARAMS_SEED_FILE_MARCO_LEGAL_V2, LEGAL_PARAMS_SEED_FILE_MARCO_LEGAL_V3, LEGAL_PARAMS_SEED_FILE_MARCO_LEGAL_V4, LEGAL_PARAMS_SEED_FILE_IBS_CBS_TABELAS, LEGAL_PARAMS_SEED_FILE_PIS_COFINS_FONTE, LEGAL_PARAMS_SEED_FILE_LC239_ACRESCIMO, LEGAL_PARAMS_SEED_FILE_PRAZO_OBRIGACAO, LEGAL_PARAMS_SEED_FILE_PRAZO_OBRIGACAO_V2];

type Valor = string | number | null;

/** Tokens de uma lista SQL `(a, 'b', NULL, 1)` — strings com `''`, NULL, inteiros e palavras (CURRENT_TIMESTAMP). */
function tokens(lista: string): Valor[] {
  const out: Valor[] = [];
  let i = 0;
  while (i < lista.length) {
    const c = lista[i];
    if (c === ' ' || c === ',') {
      i++;
    } else if (c === "'") {
      let s = '';
      i++;
      for (;;) {
        if (lista[i] === "'" && lista[i + 1] === "'") {
          s += "'";
          i += 2;
        } else if (lista[i] === "'") {
          i++;
          break;
        } else s += lista[i++];
      }
      out.push(s);
    } else if (c === '"') {
      const fim = lista.indexOf('"', i + 1);
      out.push(lista.slice(i + 1, fim));
      i = fim + 1;
    } else {
      let w = '';
      while (i < lista.length && lista[i] !== ',' && lista[i] !== ' ') w += lista[i++];
      out.push(w === 'NULL' ? null : /^-?\d+$/.test(w) ? Number(w) : w);
    }
  }
  return out;
}

export function legalParamsSeedRows(arquivos: string | readonly string[] = LEGAL_PARAMS_SEED_FILES): (LinhaLegal & { fonteUrl: string | null; fonteSha256: string | null; createdAt: Date })[] {
  return (typeof arquivos === 'string' ? [arquivos] : arquivos).flatMap((f) => fs.readFileSync(f, 'utf8').split(/\r?\n/)
    .filter((l) => l.startsWith('INSERT'))
    .map((l) => {
      const m = /^INSERT OR IGNORE INTO "legal_parameters" \((.*)\) VALUES \((.*)\);$/.exec(l);
      if (!m) throw new Error(`${path.basename(f)}: linha fora do formato: ${l.slice(0, 80)}`);
      const cols = tokens(m[1]) as string[];
      const vals = tokens(m[2]);
      const r = Object.fromEntries(cols.map((c, k) => [c, vals[k]])) as Record<string, Valor>;
      return {
        id: r.id as string,
        tabela: r.tabela as string,
        chave: r.chave as string,
        discriminador: r.discriminador as string | null,
        valorInt: r.valorInt as number | null,
        valorTexto: r.valorTexto as string | null,
        valorJson: r.valorJson as string | null,
        fonte: r.fonte as string,
        // PR-3: a lista de taxas (Anexo III de plataforma) mostra a fonte e a data da linha.
        fonteUrl: r.fonteUrl as string | null,
        fonteSha256: r.fonteSha256 as string | null,
        createdAt: new Date('2026-10-07T00:00:00.000Z'),
        vigenteDesde: r.vigenteDesde as string,
        vigenteAte: r.vigenteAte as string | null,
        status: r.status as string,
        supersedesId: r.supersedesId as string | null,
      };
    }));
}

/** Fotografia da semente (o que `LegalParameterService.fotografia` devolve do banco recém-migrado), só das tabelas pedidas. */
export function fotografiaSemente(tabelas?: readonly string[]): LinhaLegal[] {
  // Como `LegalParameterService.fotografia`: só as linhas em vigor (sem as substituídas, L-7) — a lp-pc-lc214-* vale no lugar da lp1-pc-*.
  const rows = linhasEmVigor(legalParamsSeedRows());
  return tabelas ? rows.filter((r) => tabelas.includes(r.tabela)) : rows;
}

/** Fotografia TAX_ASSESSMENT + CSLL_ALIQUOTA da semente — o que o serviço passa às funções puras do X7. */
export function tabelaApuracaoSemente(): TabelaApuracao {
  return tabelaApuracaoDe(linhasEmVigor(legalParamsSeedRows())); // como o serviço: sem as substituídas (L-7)
}

/** Fotografia PIS_COFINS da semente — o que o serviço passa à função pura do X8. */
export function tabelaPisCofinsSemente(): readonly ParametroPisCofins[] {
  return tabelaPisCofinsDe(linhasEmVigor(legalParamsSeedRows()));
}

/** Dublê do `LegalParameterService` para testes unitários de serviço: a fotografia é a semente da migração. */
export const legalParamsSemente = {
  // A semente tem só os campos de `LinhaLegal`; os serviços só leem esses (o resto do model é auditoria/publicação).
  fotografia: async (tabelas: readonly string[]): Promise<LegalParameter[]> => fotografiaSemente(tabelas) as unknown as LegalParameter[],
};

// ─── BE-INCR-LEGAL-PARAMS PR-2 — as fotografias que os serviços passam às funções puras, montadas da semente ──────
// (datas ≥ 2025-01-01: emenda §9 L-10 — as tabelas sem vigência em código começam no 1º ano apurável).
export const LEGAIS_SEMENTE: readonly LinhaLegal[] = fotografiaSemente();
export const FERIADOS_SEMENTE: readonly LinhaLegal[] = fotografiaSemente(['FERIADO_NACIONAL', 'FERIADO_LOCAL']);
export const TABELA_ITEM_SEMENTE = tabelaPisCofinsItemDe(LEGAIS_SEMENTE, '2026-01-01');
export const CFOPS_IMOBILIZADO_SEMENTE = cfopsImobilizadoDe(LEGAIS_SEMENTE, '2026-01-01');
export const RAZAO_CREDITO_SEMENTE = razaoCreditoPisCofins(LEGAIS_SEMENTE, '2026-01-31');
export const MATRIZ_OBRIGACOES_SEMENTE = matrizObrigacoesDe(LEGAIS_SEMENTE, '2026-12-31');
export const LISTA_LC116_SEMENTE = listaLc116De(LEGAIS_SEMENTE, '2026-01-01');
export const COD_VER_ECD_SEMENTE = resolveEcdCodVerLc(LEGAIS_SEMENTE, '2025-12-31');
