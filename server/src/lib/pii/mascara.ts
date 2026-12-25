/**
 * Máscara de dado pessoal em texto livre (J3 do BRIEF HARNESS, F-HAR-9 a): CPF e CNPJ conferidos pelo dígito, e-mail e
 * telefone brasileiro. Função pura, sem import e sem I/O, porque o `harness/` também a usa, pela exceção do teste de
 * fronteira. Por isso o cálculo do dígito é repetido aqui; um teste o compara com `lib/cpf` e `lib/cnpj`.
 *
 * É melhor esforço. Escapam, entre outros: nome, endereço, CPF com dígito errado, telefone fixo sem DDD ou de outro país.
 * Enganos conhecidos: número solto de 10 ou 11 dígitos igual a telefone com DDD (`2147483647`, id de execução sem a URL) e
 * números vizinhos que formam um (`itens 11 2026-2027`).
 */

/** Ponto, qualquer espaço que não quebre a linha, qualquer traço (hífen, meia-risca, travessão) e caractere invisível. */
const ENTRE = '\\p{Zs}\\t\\p{Cf}.\\p{Pd}\\u2212';
const SEP = `[${ENTRE}]{0,3}`;
/** Nos documentos, que têm dígito para conferir, a barra também separa. */
const SEP_OU_BARRA = `[${ENTRE}/]{0,3}`;
/** `º` e `ª` são letras no Unicode, mas em `nº529...` separam o rótulo do número. */
const LETRA = '(?![ºª])[\\p{L}\\p{N}]';
/** Não começa no meio de palavra, hash ou decimal, nem depois de `R$`; rótulo colado (`cpf529...`) não protege o número. */
const INICIO = `(?<!${LETRA}|\\d\\.|R\\$ ?)`;
const COLADO = `(?<=cpf|cnpj|tel|fone|cel|celular|zap|whats|whatsapp|wpp|contato|doc|documento|(?<!${LETRA})n(?:o|r|ro|[uú]m|[uú]mero)?)`;
/** Não termina no meio de palavra, hash ou valor com centavos. */
const FIM = `(?!${LETRA}|[.,]\\d{1,2}(?!\\d))`;
const DDD = '(?:1[1-9]|2[12478]|3[1-578]|4[1-9]|5[1345]|6[1-9]|7[134579]|8[1-9]|9[1-9])';

const numero = (corpo: string): RegExp => new RegExp(`(?:${INICIO}|${COLADO})${corpo}${FIM}`, 'giu');

// Cada tentativa começa numa fronteira e cada trecho do domínio para no ponto: o tempo não explode em texto longo.
const EMAIL = /(?<![\p{L}\p{N}._%+'-])[\p{L}\p{N}._%+'-]+@(?:[\p{L}\p{N}-]+\.)+\p{L}{2,}/gu;
const CPF = numero(`\\d{3}${SEP}\\d{3}${SEP}\\d{3}${SEP_OU_BARRA}\\d{2}`);
const CNPJ = numero(`\\d{2}${SEP}\\d{3}${SEP}\\d{3}${SEP_OU_BARRA}\\d{4}${SEP_OU_BARRA}\\d{2}`);
/** Com a pontuação completa não há hash com que confundir: vale mesmo colado em letras, dos dois lados. */
const CPF_PONTUADO = /(?<!\d|\d\.)\d{3}\.\d{3}\.\d{3}[\p{Pd}\u2212/]\d{2}(?!\d)/gu;
const CNPJ_PONTUADO = /(?<!\d)[A-Z0-9]{2}\.[A-Z0-9]{3}\.[A-Z0-9]{3}\/[A-Z0-9]{4}[\p{Pd}\u2212/]\d{2}(?!\d)/giu;
/** Com letras e sem pontuação, só 14 maiúsculas seguidas: solto, casaria com palavras e hashes. */
const CNPJ_CORRIDO = new RegExp(`(?<!${LETRA})(?=[A-Z]*\\d)[A-Z0-9]{12}\\d{2}(?!${LETRA})`, 'gu');
/** Com DDD, ou celular sem DDD com hífen. Ficam fora o fim do id de lacuna (`L-AAAAMMDD-193622-4901`) e, pela URL, o id de
 * execução do GitHub, que tem 11 dígitos, como um celular. */
const TELEFONE = numero(
  `(?<!/(?:runs|jobs?)/|\\d{8}-)(?:(?:(?:\\+|00)?55${SEP})?\\(?(?:0(?:(?:\\d{2}|xx)[${ENTRE}]{1,3}|xx)?)?${DDD}\\)?${SEP}(?:9${SEP}\\d{4}|[2-5]\\d{3})${SEP}\\d{4}|9\\d{4}\\p{Pd}\\d{4})`,
);
/** `AAAAMMDDhhmmss`, também com separador antes da hora (`L-20261121-220641-5322`). Com `0001` no lugar da hora é CNPJ de matriz, e não data. */
const DATA_E_HORA = /^20\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])(?!0001)[ .-]?(?:[01]\d|2[0-3])[0-5]\d[0-5]\d$/;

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

const cpf = (achado: string): string => (digitosConferem(achado, 11) ? '[CPF]' : achado);

/**
 * Só o CPF, para texto que não se corrige depois (a trilha de auditoria): o dígito confere, então o engano é raro. Telefone
 * ficou de fora porque confunde número solto de 10 ou 11 dígitos, e CNPJ porque identifica empresa.
 */
export const mascararCpf = (texto: string): string => texto.replace(CPF_PONTUADO, cpf).replace(CPF, cpf);

const umaPassada = (texto: string): string => texto
  .replace(EMAIL, '[e-mail]')
  .replace(CNPJ_PONTUADO, cnpj)
  .replace(CNPJ_CORRIDO, cnpj)
  .replace(CNPJ, cnpj)
  .replace(CPF_PONTUADO, cpf)
  .replace(CPF, cpf)
  .replace(TELEFONE, '[telefone]');

/**
 * Troca cada dado pessoal achado pelo nome do tipo entre colchetes; o resto do texto fica igual. Repete até nada mudar:
 * em `11987654321.11912345678` o segundo só deixa de parecer decimal depois que o primeiro sai.
 */
export function mascararDadosPessoais(texto: string): string {
  for (let antes = texto; ; ) {
    const depois = umaPassada(antes);
    if (depois === antes) return depois;
    antes = depois;
  }
}
