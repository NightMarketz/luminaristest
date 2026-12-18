/**
 * Licença-paternidade no cadastro do afastamento — BE-INCR-DP-PATERNIDADE itens 8 a 15 (PR-2). Funções puras, sem I/O; os
 * números vêm de `regrasPaternidade` (vigência na data do FATO, F-PAT-1), nunca do código.
 *
 * A licença é a sequência de afastamentos do vínculo com a mesma `dataFato` (item 9): 46 ou 48 (principal), 50 (acréscimo),
 * 49 (internação), 47 (Empresa Cidadã), 51 e 52 (equiparados à maternidade). Só o 46, o 48 de adoção ou guarda e o 50
 * encostado neles têm a duração conferida; o resto entra com aviso (F-PAT-4, F-PAT-9, F-PAT-11).
 */
import { ValidationError } from '../../../../lib/errors';
import { dateOnlyFromDayNumber, dayNumberFromDateOnly } from '../../../../lib/dateOnly';
import { dpValidationError } from '../erros';
import { somaMeses } from '../ferias';
import type { RegrasPaternidade, ValorRegra } from '../regrasFolha';

const MOTIVOS_PATERNIDADE: readonly string[] = ['46', '47', '48', '49', '50', '51', '52'];
/** CLT 392-D (R21): duração e estabilidade seguem a licença-maternidade, que este cadastro não calcula. */
const EQUIPARADOS_MATERNIDADE: readonly string[] = ['51', '52'];

export interface AfastamentoPaternidade {
  motivo: string;
  inicio: string;
  fim: string | null;
  /** Nascimento, adoção ou guarda; para o responsável sobrevivente também, e não o óbito. */
  dataFato: string | null;
  /** Só no motivo 48: quem assume a licença do falecido (R22), separado de adoção e guarda. */
  responsavelSobrevivente: boolean | null;
}

export const PATERNIDADE_AVISO_CODIGOS = ['DURACAO_NAO_CONFERIDA', 'ESTABILIDADE_DA_MATERNIDADE', 'ESTABILIDADE_SEM_DATA', 'TERMINO_NA_ESTABILIDADE'] as const;
/** Aviso com código (o FE traduz) e o texto em português do servidor; nunca impede a gravação. */
export interface PaternidadeAviso {
  codigo: (typeof PATERNIDADE_AVISO_CODIGOS)[number];
  detalhe: string;
}

export const ehPaternidade = (motivo: string): boolean => MOTIVOS_PATERNIDADE.includes(motivo);
const somaDias = (data: string, dias: number) => dateOnlyFromDayNumber(dayNumberFromDateOnly(data) + dias);

/** `dias` corridos contados do próprio dia do fato (art. 2º § 1º, R5). */
export function periodoPaternidade(dataFato: string, dias: number): { inicio: string; fim: string } {
  return { inicio: dataFato, fim: somaDias(dataFato, dias - 1) };
}

/** Fim da estabilidade: `meses` depois do último dia da licença (art. 4º, R8); dia inexistente rola para o 1º do mês seguinte. */
export function estabilidadeAte(fimDaLicenca: string, meses: number): string {
  return somaMeses(fimDaLicenca, meses);
}

/** Item 8 e F-PAT-11 — os dois campos são exigidos onde valem e recusados nos demais motivos. */
export function assertCamposPaternidade(a: AfastamentoPaternidade): void {
  if (ehPaternidade(a.motivo) && a.dataFato === null) {
    throw dpValidationError('DP_PATERNIDADE_DATA_FATO_OBRIGATORIA', `O motivo ${a.motivo} exige dataFato (nascimento, adoção ou guarda).`);
  }
  if (!ehPaternidade(a.motivo) && a.dataFato !== null) throw new ValidationError(`dataFato só vale nos motivos 46 a 52, não no ${a.motivo}.`);
  if (a.motivo === '48' && a.responsavelSobrevivente === null) {
    throw dpValidationError(
      'DP_PATERNIDADE_SOBREVIVENTE_OBRIGATORIO',
      'O motivo 48 exige responsavelSobrevivente: true para quem assume a licença do falecido, false para adoção ou guarda.',
    );
  }
  if (a.motivo !== '48' && a.responsavelSobrevivente !== null) throw new ValidationError(`responsavelSobrevivente só vale no motivo 48, não no ${a.motivo}.`);
}

/** 46 e 48 de adoção ou guarda: os que seguem a contagem da data do fato (R5). */
const contaDoFato = (a: AfastamentoPaternidade) => a.motivo === '46' || (a.motivo === '48' && a.responsavelSobrevivente === false);
/** O principal da sequência, de quem o acréscimo (50) depende. */
function principalDe(a: AfastamentoPaternidade, outros: readonly AfastamentoPaternidade[]): AfastamentoPaternidade | null {
  return outros.find((x) => x.dataFato === a.dataFato && (['46', '48'].includes(x.motivo) || EQUIPARADOS_MATERNIDADE.includes(x.motivo))) ?? null;
}

/**
 * Itens 10 e 11 — confere o período e devolve o `fim` a gravar (preenchido quando veio vazio). `outros` são os demais
 * afastamentos vivos do vínculo; `regras` só é chamada quando há duração a conferir, e sem parâmetro vigente ela lança.
 */
export function conferirPaternidade(a: AfastamentoPaternidade, outros: readonly AfastamentoPaternidade[], regras: (dataFato: string) => RegrasPaternidade): string | null {
  assertCamposPaternidade(a);
  if (a.dataFato === null) return a.fim;
  if (contaDoFato(a)) return exigirPeriodo(a, a.dataFato, regras(a.dataFato).dias);
  if (a.motivo !== '50') return a.fim;
  const principal = principalDe(a, outros);
  if (!principal) {
    throw dpValidationError('DP_PATERNIDADE_DURACAO_INVALIDA', 'O motivo 50 acompanha a licença principal (46 ou 48) de mesma dataFato; cadastre-a antes.');
  }
  if (!contaDoFato(principal) || principal.fim === null) return a.fim;
  return exigirPeriodo(a, somaDias(principal.fim, 1), regras(a.dataFato).acrescimoDeficienciaDias);
}

function exigirPeriodo(a: AfastamentoPaternidade, inicio: string, dias: ValorRegra<number>): string {
  const esperado = periodoPaternidade(inicio, dias.valor);
  if (a.inicio !== esperado.inicio || (a.fim !== null && a.fim !== esperado.fim)) {
    throw dpValidationError(
      'DP_PATERNIDADE_DURACAO_INVALIDA',
      `O motivo ${a.motivo} com esta dataFato dura ${dias.valor} dias: de ${esperado.inicio} a ${esperado.fim} (${dias.fonte}).`,
      { diasEsperados: dias.valor, inicioEsperado: esperado.inicio, fimEsperado: esperado.fim, fonte: dias.fonte },
    );
  }
  return esperado.fim;
}

/** A duração deste registro foi conferida? O 50 deixa de estar se o principal mudou ou foi apagado depois dele. */
function duracaoConferida(a: AfastamentoPaternidade, sequencia: readonly AfastamentoPaternidade[]): boolean {
  if (a.motivo !== '50') return contaDoFato(a);
  const principal = principalDe(a, sequencia);
  return principal !== null && contaDoFato(principal) && principal.fim !== null && somaDias(principal.fim, 1) === a.inicio;
}

/**
 * Item 14 — o que a leitura do afastamento mostra: `estabilidadeAte` contada do último dia da sequência inteira (F-PAT-6) e os
 * avisos. Nunca lança: sem data que se possa afirmar, vem `null` com o motivo no aviso. `meses` nulo = sem parâmetro vigente.
 */
export function leituraPaternidade(
  a: AfastamentoPaternidade,
  doVinculo: readonly AfastamentoPaternidade[],
  meses: number | null,
  dataTermino: string | null,
): { estabilidadeAte: string | null; avisos: PaternidadeAviso[] } {
  if (!ehPaternidade(a.motivo)) return { estabilidadeAte: null, avisos: [] };
  const sequencia = a.dataFato === null ? [a] : doVinculo.filter((x) => x.dataFato === a.dataFato);
  const avisos: PaternidadeAviso[] = [];
  if (!duracaoConferida(a, sequencia)) avisos.push({ codigo: 'DURACAO_NAO_CONFERIDA', detalhe: 'duração não conferida' });
  // F-PAT-12 (a): mostrar 1 mês aqui seria um prazo menor que o da lei.
  if (sequencia.some((x) => EQUIPARADOS_MATERNIDADE.includes(x.motivo))) {
    avisos.push({ codigo: 'ESTABILIDADE_DA_MATERNIDADE', detalhe: 'estabilidade segue a da maternidade' });
    return { estabilidadeAte: null, avisos };
  }
  const fins = sequencia.flatMap((x) => (x.fim === null ? [] : [x.fim])).sort();
  if (a.dataFato === null || meses === null || fins.length < sequencia.length) {
    const porque = a.dataFato === null ? 'falta a dataFato' : meses === null ? 'sem parâmetro legal vigente na dataFato' : 'há afastamento da licença sem fim';
    avisos.push({ codigo: 'ESTABILIDADE_SEM_DATA', detalhe: `fim da estabilidade não calculado: ${porque}` });
    return { estabilidadeAte: null, avisos };
  }
  const ate = estabilidadeAte(fins[fins.length - 1], meses);
  const inicio = sequencia.map((x) => x.inicio).sort()[0];
  // F-PAT-7 (a): avisa, sem impedir.
  if (dataTermino !== null && dataTermino >= inicio && dataTermino <= ate) {
    avisos.push({ codigo: 'TERMINO_NA_ESTABILIDADE', detalhe: `o término do vínculo (${dataTermino}) cai dentro da estabilidade, que vai até ${ate}` });
  }
  return { estabilidadeAte: ate, avisos };
}
