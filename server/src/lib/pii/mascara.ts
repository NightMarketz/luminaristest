/**
 * Máscara de dado pessoal em texto livre (J3 do BRIEF HARNESS, F-HAR-9 a): CPF e CNPJ conferidos pelo dígito, e-mail e
 * telefone brasileiro. Função pura, sem import e sem I/O, porque o `harness/` também a usa, pela exceção do teste de
 * fronteira. Por isso o cálculo do dígito é repetido aqui; um teste o compara com `lib/cpf` e `lib/cnpj`.
 *
 * É melhor esforço. Escapam, entre outros: nome, endereço, CPF com dígito errado, telefone fixo sem DDD ou de outro país.
 * Engano conhecido: número solto de 10 ou 11 dígitos igual a telefone com DDD (`2147483647`, id de execução sem a URL).
 */

const SEP = '[ \\u00a0.\\-\\u2010-\\u2013]{0,3}';
/** Não começa no meio de palavra, hash ou decimal, nem depois de `R$`; rótulo colado (`cpf529...`) não protege o número. */
const INICIO = '(?<![\\p{L}\\p{N}]|\\d\\.|R\\$ ?)';
const COLADO = '(?<=cpf|cnpj|tel|fone|cel|celular|zap|whatsapp)';
/** Não termina no meio de palavra, hash ou valor com centavos. */
const FIM = '(?![\\p{L}\\p{N}]|[.,]\\d{1,2}(?!\\d))';
const DDD = '(?:1[1-9]|2[12478]|3[1-578]|4[1-9]|5[1345]|6[1-9]|7[134579]|8[1-9]|9[1-9])';

const numero = (corpo: string): RegExp => new RegExp(`(?:${INICIO}|${COLADO})${corpo}${FIM}`, 'giu');

// Cada tentativa começa numa fronteira e cada trecho do domínio para no ponto: o tempo não explode em texto longo.
const EMAIL = /(?<![\p{L}\p{N}._%+'-])[\p{L}\p{N}._%+'-]+@(?:[\p{L}\p{N}-]+\.)+\p{L}{2,}/gu;
const CPF = numero(`\\d{3}${SEP}\\d{3}${SEP}\\d{3}${SEP}\\d{2}`);
const CNPJ = numero(`\\d{2}${SEP}\\d{3}${SEP}\\d{3}[ /]{0,3}\\d{4}${SEP}\\d{2}`);
/** Com letras, só na pontuação completa ou em 14 maiúsculas seguidas: solto, casaria com palavras e hashes. */
const CNPJ_PONTUADO = numero('[A-Z0-9]{2}\\.[A-Z0-9]{3}\\.[A-Z0-9]{3}/[A-Z0-9]{4}-\\d{2}');
const CNPJ_CORRIDO = /(?<![\p{L}\p{N}])(?=[A-Z]*\d)[A-Z0-9]{12}\d{2}(?![\p{L}\p{N}])/gu;
/** Com DDD, ou celular sem DDD com hífen. Ficam fora o fim do id de lacuna (`L-AAAAMMDD-193622-4901`) e, pela URL, o id de
 * execução do GitHub, que tem 11 dígitos, como um celular. */
const TELEFONE = numero(
  `(?<!/(?:runs|jobs?)/|\\d{8}-)(?:(?:\\+?55${SEP})?\\(?0?${DDD}\\)?${SEP}(?:9${SEP}\\d{4}|[2-5]\\d{3})${SEP}\\d{4}|9\\d{4}-\\d{4})`,
);
/** `AAAAMMDDhhmmss`. Com `0001` no lugar da hora é CNPJ de matriz, e não data. */
const DATA_E_HORA = /^20\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])(?!0001)(?:[01]\d|2[0-3])[0-5]\d[0-5]\d$/;

/** Módulo 11 com pesos de 2 a `maior`, da direita para a esquerda; letra vale o código ASCII menos 48. */
function digito(base: string, maior: number): string {
  const soma = [...base].reverse().reduce((s, c, i) => s + (c.charCodeAt(0) - 48) * (2 + (i % (maior - 1))), 0);
  return String(soma % 11 < 2 ? 0 : 11 - (soma % 11));
}

function digitosConferem(achado: string, maior: number): boolean {
  const limpo = achado.replace(/[^a-z\d]/gi, '').toUpperCase();
  const base = limpo.slice(0, -2);
  const primeiro = digito(base, maior);
  return !/^(.)\1*$/.test(limpo) && limpo.endsWith(primeiro + digito(base + primeiro, maior));
}

const cnpj = (achado: string): string => (!DATA_E_HORA.test(achado) && digitosConferem(achado, 9) ? '[CNPJ]' : achado);

/** Troca cada dado pessoal achado pelo nome do tipo entre colchetes; o resto do texto fica igual. */
export function mascararDadosPessoais(texto: string): string {
  return texto
    .replace(EMAIL, '[e-mail]')
    .replace(CNPJ_PONTUADO, cnpj)
    .replace(CNPJ_CORRIDO, cnpj)
    .replace(CNPJ, cnpj)
    .replace(CPF, (achado) => (digitosConferem(achado, 11) ? '[CPF]' : achado))
    .replace(TELEFONE, '[telefone]');
}
