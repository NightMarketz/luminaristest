/**
 * Elegibilidade de cada regime no ano (PR-1, item 5) — função pura, sem I/O. Quem monta a entrada é o leitor único.
 *
 * Três saídas por motivo: BARRED (vedação provada), UNVERIFIED (falta a declaração ou o dado) e ELIGIBLE (aviso com data:
 * o regime vale neste ano e cai em `effectiveFrom`). O regime em que a empresa já está não fica UNVERIFIED por falta de
 * declaração; vedação provada continua valendo. Parâmetro legal ausente lança: nunca se presume limite.
 */
import { linhaLegalVigente, ParametroLegalAusenteError } from '../../../../legalParameters/public/legalParameter';
import type { CodigoAlertaSimples } from '../../../dtos/SimplesDto';
import type { RegimeSimulado } from '../../../dtos/TaxSimulationDto';
import { brl } from '../../../../platform/public/money';
import { aggregateEligibility, type EligibilityState } from '../../../models/regimeEligibility';
import { alertasDeInterdependencia, incisosDaParticipacao, incisosEmDuvida } from '../../../models/taxOptimizationAlertas';
import {
  CODIGOS_OBRIGACAO_REAL,
  CODIGOS_VEDACAO_SIMPLES,
  type CodigoMotivoBr,
  type CodigoVedacaoSimples,
  type ElegibilidadeRegimeAno,
  type EntradaElegibilidade,
  type ItemCatalogo,
  type MotivoElegibilidade,
} from '../models/regimeElegibilidade';

const BASE_TETO = 'Lei 9.718/1998 art. 13 caput e art. 14 I';
const BASE_EXCESSO = 'LC 123/2006 art. 3º §§ 9º e 9º-A';
const BASE_INICIO = 'LC 123/2006 art. 3º §§ 2º, 10 e 12';

const CODIGO_DO_INCISO = {
  III: 'VEDACAO_SIMPLES_SOCIO_EMPRESARIO_OUTRA_ME_EPP',
  IV: 'VEDACAO_SIMPLES_SOCIO_MAIS_DE_10PCT_OUTRA_EMPRESA',
  V: 'VEDACAO_SIMPLES_SOCIO_ADMINISTRADOR_OUTRA_PJ',
} as const satisfies Record<'III' | 'IV' | 'V', CodigoVedacaoSimples>;

const motivo = (
  code: CodigoMotivoBr,
  legalBasis: string,
  detail: string,
  state: EligibilityState,
  effectiveFrom: string | null = null,
): MotivoElegibilidade => ({ code, legalBasis, detail, effectiveFrom, state });

/** Ano em que a LC 214/2025 e a Res. CGSN 183/2025 mudaram o art. 15 em datas diferentes. */
const ANO_DA_MUDANCA = 2025;

const itemDe = (codigo: CodigoVedacaoSimples): ItemCatalogo<CodigoVedacaoSimples> => CODIGOS_VEDACAO_SIMPLES.find((i) => i.codigo === codigo)!;

/** O motivo na redação do ano. Sem certeza, o detalhe traz a exceção legal, para quem confere saber o que perguntar. */
const doCatalogo = (ano: number, codigo: CodigoVedacaoSimples, state: EligibilityState, complemento = ''): MotivoElegibilidade => {
  const item = itemDe(codigo);
  const descricao = (ano < ANO_DA_MUDANCA ? item.redacaoAte2024 : null) ?? item.descricao;
  const excecao = state === 'UNVERIFIED' && item.excecao ? `; ${item.excecao}` : '';
  return motivo(codigo, item.base, `${descricao}${complemento}${excecao}`, state);
};

const NAO_DECLARADO = ': falta declarar';

const divergencia = (ano: number, codigo: CodigoVedacaoSimples): string => {
  const texto = ano === ANO_DA_MUDANCA ? itemDe(codigo).divergencia2025 : undefined;
  return texto ? `: ${texto}` : '';
};

const mesDe = (ano: number, mes: number): string => `${ano}-${String(mes).padStart(2, '0')}`;

/** Limite da EPP no ano; proporcional aos meses de atividade quando a empresa abriu nele (LC 123 art. 3º § 2º). */
const eppDoAno = (e: EntradaElegibilidade, ano: number): bigint => {
  const data = `${ano}-01-01`;
  const valor = linhaLegalVigente(e.linhas, 'SIMPLES_LIMITE', 'EPP', data)?.valorInt;
  if (valor === null || valor === undefined) throw new ParametroLegalAusenteError('SIMPLES_LIMITE', data, 'EPP');
  const epp = BigInt(valor);
  if (!e.inicioAtividade?.startsWith(`${ano}-`)) return epp;
  return (epp * BigInt(13 - Number(e.inicioAtividade.slice(5, 7)))) / 12n;
};

/** Receita acumulada do ano, mês a mês, até a competência de corte (inclusive). */
const acumulados = (e: EntradaElegibilidade, ano: number): Array<{ mes: number; total: bigint }> => {
  let total = 0n;
  const saida: Array<{ mes: number; total: bigint }> = [];
  for (let mes = 1; mes <= 12 && mesDe(ano, mes) <= e.competenciaCorte; mes += 1) {
    total += e.receitaMensalPj.get(mesDe(ano, mes)) ?? 0n;
    saida.push({ mes, total });
  }
  return saida;
};

const somaAno = (e: EntradaElegibilidade, ano: number): bigint => acumulados(e, ano).at(-1)?.total ?? 0n;

const acimaDe20 = (receita: bigint, limite: bigint): boolean => receita * 10n > limite * 12n;

const motivosDeReceita = (e: EntradaElegibilidade): MotivoElegibilidade[] => {
  const { ano } = e;
  const saida: MotivoElegibilidade[] = [];
  const anterior = somaAno(e, ano - 1);
  if (anterior > 0n) {
    const limiteAnterior = eppDoAno(e, ano - 1);
    if (anterior > limiteAnterior) {
      saida.push(motivo('LIMITE_EPP_ANO_ANTERIOR', 'Res. CGSN 140/2018 art. 15 I; LC 123/2006 art. 3º II e § 2º', `receita de ${ano - 1} ${brl(anterior)} acima do limite ${brl(limiteAnterior)}`, 'BARRED', `${ano}-01-01`));
    }
  }

  const epp = eppDoAno(e, ano);
  const atual = somaAno(e, ano);
  if (atual <= epp) return saida;
  const detalhe = `receita acumulada de ${ano} ${brl(atual)} acima do limite ${brl(epp)}`;
  const anoSeguinte = `${ano + 1}-01-01`;

  if (e.inicioAtividade?.startsWith(`${ano}-`)) {
    const retroage = acimaDe20(atual, epp);
    saida.push(motivo('EXCESSO_INICIO_ATIVIDADE', BASE_INICIO, `${detalhe}, proporcional ao início de atividade`, retroage ? 'BARRED' : 'ELIGIBLE', retroage ? `${e.inicioAtividade}-01` : anoSeguinte));
    return saida;
  }

  const estouro = acumulados(e, ano).find((a) => acimaDe20(a.total, epp));
  if (!estouro) {
    saida.push(motivo('EXCESSO_EPP_ATE_20', BASE_EXCESSO, `${detalhe} em até 20%`, 'ELIGIBLE', anoSeguinte));
  } else if (estouro.mes === 12) {
    // O mês seguinte ao excesso já é do outro ano: neste, o regime ainda vale até o fim.
    saida.push(motivo('EXCESSO_EPP_ACIMA_20', BASE_EXCESSO, `${detalhe} em mais de 20%`, 'ELIGIBLE', anoSeguinte));
  } else {
    saida.push(motivo('EXCESSO_EPP_ACIMA_20', BASE_EXCESSO, `${detalhe} em mais de 20%`, 'BARRED', `${mesDe(ano, estouro.mes + 1)}-01`));
  }
  return saida;
};

/**
 * O sócio só com as participações que entram na receita global sem dúvida. Fica de fora a que aciona apenas inciso com
 * exceção do § 1º (mais de 10%): o cadastro não diz se a outra empresa é das exceções, então a receita dela não prova nada.
 * Sai também a que só aciona inciso conforme a resposta que falta (a outra empresa é ou não beneficiada pela LC 123).
 */
const soComReceitaCerta = (socio: EntradaElegibilidade['socios'][number]): EntradaElegibilidade['socios'][number] => ({
  ...socio,
  outrasParticipacoes: (socio.outrasParticipacoes ?? []).filter((p) => incisosDaParticipacao(socio, p).some((i) => !itemDe(CODIGO_DO_INCISO[i]).excecao)),
});

const motivosDeSocios = (e: EntradaElegibilidade): MotivoElegibilidade[] => {
  const socios = e.socios.filter((s) => s.vigente);
  const saida: MotivoElegibilidade[] = [];
  const nomes = (lista: typeof socios): string => `: ${lista.map((s) => s.nome).join(', ')}`;
  const pjs = socios.filter((s) => s.tipoPessoa === 'PJ');
  if (pjs.length > 0) saida.push(doCatalogo(e.ano, 'VEDACAO_SIMPLES_PJ_NO_CAPITAL', 'BARRED', nomes(pjs)));
  const noExterior = socios.filter((s) => !s.residenteBrasil);
  if (noExterior.length > 0) saida.push(doCatalogo(e.ano, 'VEDACAO_SIMPLES_SOCIO_NO_EXTERIOR', 'BARRED', nomes(noExterior)));

  const anterior = somaAno(e, e.ano - 1);
  const atual = somaAno(e, e.ano);
  const receita = anterior > atual ? anterior : atual;
  const porCodigo = new Map<CodigoVedacaoSimples, MotivoElegibilidade>();
  // A lei não diz se as empresas de sócios diferentes se somam: se só juntas passam do limite, é dúvida, não vedação.
  const alerta = (lista: typeof socios, codigo: CodigoAlertaSimples) => alertasDeInterdependencia(lista, receita, eppDoAno(e, e.ano)).find((a) => a.codigo === codigo);
  const acimaDoLimite = (lista: typeof socios) => alerta(lista, 'INTERDEPENDENCIA_SOCIO');
  const juntos = acimaDoLimite(socios) ?? alerta(socios, 'INTERDEPENDENCIA_QUALIDADE_NAO_INFORMADA');
  for (const socio of socios) {
    const provado = acimaDoLimite([soComReceitaCerta(socio)]);
    // Com a receita em dúvida, sem receita informada ou sem saber se a outra empresa é beneficiada pela LC 123, passar do limite é só possível: não conferido, nunca liberado.
    const duvida = acimaDoLimite([socio]) ?? alerta([socio], 'INTERDEPENDENCIA_RECEITA_NAO_INFORMADA') ?? juntos;
    if (!duvida) continue;
    const participacoes = socio.outrasParticipacoes ?? [];
    const certos = new Set(participacoes.flatMap((p) => incisosDaParticipacao(socio, p)));
    for (const inciso of new Set([...certos, ...participacoes.flatMap((p) => incisosEmDuvida(socio, p))])) {
      const codigo = CODIGO_DO_INCISO[inciso];
      // Um motivo por código: a vedação provada de um sócio prevalece sobre a dúvida de outro.
      if (porCodigo.get(codigo)?.state === 'BARRED') continue;
      const barra = itemDe(codigo).excecao || !certos.has(inciso) ? undefined : provado;
      porCodigo.set(codigo, doCatalogo(e.ano, codigo, barra ? 'BARRED' : 'UNVERIFIED', `: ${(barra ?? duvida).detalhe}`));
    }
  }
  // O cadastro não diz se a outra empresa é das exceções do § 1º: o inciso V só fica provado pela declaração.
  const inciso5 = CODIGO_DO_INCISO.IV;
  if (e.declaracaoVedacoes?.[inciso5] === 'SIM') porCodigo.set(inciso5, doCatalogo(e.ano, inciso5, 'BARRED'));

  const semResposta = socios.filter((s) => s.outrasParticipacoes === null);
  if (e.regimeAtual !== 'SIMPLES' && (socios.length === 0 || semResposta.length > 0)) {
    const falta = socios.length === 0 ? 'nenhum titular ou sócio informado' : `falta informar se há participação ou administração em outras empresas${nomes(semResposta)}`;
    saida.push(motivo('QUADRO_SOCIETARIO_NAO_INFORMADO', 'LC 123/2006 art. 3º § 4º; Res. CGSN 140/2018 art. 15 II, IV a VI e XIII', falta, 'UNVERIFIED'));
  }
  return [...saida, ...porCodigo.values()];
};

const motivosSimples = (e: EntradaElegibilidade): MotivoElegibilidade[] => {
  const jaOptante = e.regimeAtual === 'SIMPLES';
  const saida = [...motivosDeReceita(e), ...motivosDeSocios(e)];
  const locacao = 'VEDACAO_SIMPLES_LOCACAO_IMOVEL_PROPRIO';
  if (e.locacaoImovelProprio === true) {
    // Até a mudança, a locação tributada pelo ISS ficava fora da vedação, e o cadastro não separa as duas.
    saida.push(e.ano > ANO_DA_MUDANCA ? doCatalogo(e.ano, locacao, 'BARRED') : doCatalogo(e.ano, locacao, 'UNVERIFIED', divergencia(e.ano, locacao)));
  } else if (e.locacaoImovelProprio === null && !jaOptante) saida.push(doCatalogo(e.ano, locacao, 'UNVERIFIED', NAO_DECLARADO));
  for (const { codigo, conferencia } of CODIGOS_VEDACAO_SIMPLES) {
    if (conferencia !== 'DECLARACAO') continue;
    if (e.ano < ANO_DA_MUDANCA && itemDe(codigo).redacaoAte2024 === null) continue;
    const resposta = e.declaracaoVedacoes?.[codigo];
    const duvida = divergencia(e.ano, codigo);
    if (resposta === 'SIM') saida.push(doCatalogo(e.ano, codigo, duvida ? 'UNVERIFIED' : 'BARRED', duvida));
    else if (resposta === undefined && !jaOptante) saida.push(doCatalogo(e.ano, codigo, 'UNVERIFIED', NAO_DECLARADO));
  }
  return saida;
};

const valorOuAusente = (cents: bigint | null): string => (cents === null ? 'não informado' : brl(cents));

/**
 * A parte da elegibilidade que depende só do teto do Presumido. O perfil fiscal a lê sem montar a entrada inteira.
 * O Lucro Real nunca é vedado; o teto excedido só explica por que ele é obrigatório.
 */
export const motivosDoTeto = (regime: 'PRESUMIDO' | 'REAL', { ano, tetoPresumido: t }: Pick<EntradaElegibilidade, 'ano' | 'tetoPresumido'>): MotivoElegibilidade[] => {
  if (t.situacao === 'EXCEDIDO') {
    const detalhe = `receita ${valorOuAusente(t.receitaUsadaCents)} acima do teto ${valorOuAusente(t.limiteCents)}`;
    return regime === 'REAL'
      ? [motivo('OBRIGACAO_REAL_RECEITA_ACIMA_DO_TETO', BASE_TETO, detalhe, 'ELIGIBLE', `${ano}-01-01`)]
      : [motivo('TETO_PRESUMIDO_EXCEDIDO', BASE_TETO, detalhe, 'BARRED', `${ano}-01-01`)];
  }
  if (t.situacao === 'NAO_CONFERIDO' && regime === 'PRESUMIDO') {
    return [motivo('TETO_PRESUMIDO_NAO_CONFERIDO', BASE_TETO, 'receita do ano anterior não conferida contra o teto', 'UNVERIFIED')];
  }
  return [];
};

const motivosPresumido = (e: EntradaElegibilidade): MotivoElegibilidade[] => {
  const saida = motivosDoTeto('PRESUMIDO', e);
  if (e.lucroRealObrigatorioDeclarado === true) saida.push(motivo('OBRIGACAO_REAL_DECLARADA', 'Lei 9.718/1998 art. 14', 'a empresa declarou obrigação ao Lucro Real', 'BARRED'));

  const faltando: string[] = [];
  for (const item of CODIGOS_OBRIGACAO_REAL) {
    if (item.conferencia !== 'DECLARACAO') continue;
    const resposta = e.declaracaoObrigacaoReal?.[item.codigo];
    if (resposta === 'SIM') saida.push(motivo(item.codigo, item.base, item.descricao, 'BARRED'));
    else if (resposta === undefined) faltando.push(item.inciso);
  }
  // `lucroRealObrigatorioDeclarado` só escolhe o código do DARF: `false` não responde os incisos (F-MU-8 a).
  if (faltando.length > 0 && e.regimeAtual !== 'PRESUMIDO' && e.lucroRealObrigatorioDeclarado !== true) {
    saida.push(motivo('OBRIGACAO_REAL_NAO_DECLARADA', 'Lei 9.718/1998 art. 14', `falta declarar os incisos ${faltando.join(', ')}`, 'UNVERIFIED'));
  }
  return saida;
};

export const elegibilidadeRegimeAno: ElegibilidadeRegimeAno = (e) => {
  const linha = (regime: RegimeSimulado, reasons: MotivoElegibilidade[]) => ({ regime, state: aggregateEligibility(reasons), reasons });
  return {
    year: e.ano,
    regimes: [linha('SIMPLES', motivosSimples(e)), linha('PRESUMIDO', motivosPresumido(e)), linha('REAL', motivosDoTeto('REAL', e))],
    alerts: [],
  };
};
