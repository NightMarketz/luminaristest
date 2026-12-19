import { isValidNfeChave } from '../../../lib/cnpj';

/**
 * MOC 7.0 Anexo I, 2B08-10 (p. 134): "Duplicidade de NF-e com diferença na Chave de Acesso [chNFe:…]". A SEFAZ já tem o número
 * com outra chave; ela vem só dentro do texto do `xMotivo`, sem campo próprio.
 */
export const DUPLICIDADE_OUTRA_CHAVE = '539';

export interface TentativaGravada {
  attemptNo: number;
  payloadJson: string;
  resultJson: string | null;
}

interface NotaDaTentativa {
  infNFe?: { Id?: unknown; ide?: { tpAmb?: unknown }; total?: { ICMSTot?: { vNF?: unknown } } };
}

function notaDe(payloadJson: string): { chave: string; tpAmb: unknown; vNF: unknown } | null {
  try {
    const inf = (JSON.parse(payloadJson) as NotaDaTentativa).infNFe;
    if (typeof inf?.Id !== 'string' || !inf.Id.startsWith('NFe')) return null;
    return { chave: inf.Id.slice(3), tpAmb: inf.ide?.tpAmb, vNF: inf.total?.ICMSTot?.vNF };
  } catch {
    return null;
  }
}

/** O texto da 539 guardado no resultado da tentativa; `null` = a tentativa não levou 539. */
export function motivoOutraChave(resultJson: string | null): string | null {
  try {
    const errors = resultJson ? (JSON.parse(resultJson) as { errors?: Array<{ code: string; message: string }> }).errors : undefined;
    return errors?.find((e) => e.code === DUPLICIDADE_OUTRA_CHAVE)?.message ?? null;
  } catch {
    return null;
  }
}

/** A chave do `[chNFe:…]`, se vier uma só e com dígito verificador certo. */
export function chaveDoMotivo(xMotivo: string): string | null {
  const achadas = [...xMotivo.matchAll(/\[chNFe:\s*([0-9A-Z]*)\s*\]/g)].map((m) => m[1]);
  return achadas.length === 1 && isValidNfeChave(achadas[0]) ? achadas[0] : null;
}

/** UF (1-2), CNPJ, modelo, série e número (7-34): o que a regra 2B08-10 usa na busca. */
const buscaDa = (chave: string): string => chave.slice(0, 2) + chave.slice(6, 34);

/**
 * A prova de que a outra chave é nossa: é a de uma tentativa ANTERIOR do mesmo documento, gravada antes do envio, com o mesmo
 * emitente, modelo, série, número, ambiente e valor da corrente. Qualquer diferença ⇒ `null` (não adotar).
 */
export function tentativaDaChave<T extends TentativaGravada>(chave: string, attempts: readonly T[], currentAttemptNo: number): T | null {
  const corrente = attempts.find((a) => a.attemptNo === currentAttemptNo);
  const atual = corrente ? notaDe(corrente.payloadJson) : null;
  if (!atual || buscaDa(atual.chave) !== buscaDa(chave)) return null;
  return (
    attempts.find((a) => {
      const nota = a.attemptNo < currentAttemptNo ? notaDe(a.payloadJson) : null;
      return nota !== null && nota.chave === chave && nota.tpAmb === atual.tpAmb && nota.vNF !== undefined && nota.vNF === atual.vNF;
    }) ?? null
  );
}

/** O `nfeProc` remontado é o da chave: a nota assinada e o protocolo falam dela. */
export function xmlConfereComChave(xml: Buffer | undefined, chave: string): boolean {
  const texto = xml?.toString('utf8') ?? '';
  const prot = /<protNFe\b[\s\S]*<\/protNFe>/.exec(texto)?.[0] ?? '';
  return texto.includes(`Id="NFe${chave}"`) && prot.includes(`<chNFe>${chave}</chNFe>`);
}

/**
 * O que a tela mostra quando a nota para na 539 sem prova. Código, chave e motivo vêm antes do texto da SEFAZ: o job guarda só os
 * primeiros 500 caracteres. A chave aparece como texto; nada é gravado como chave do documento.
 */
export function mensagemOutraChave(xMotivo: string, porque: string): string {
  const chave = chaveDoMotivo(xMotivo);
  return (
    `dfe_duplicidade_outra_chave:${DUPLICIDADE_OUTRA_CHAVE} — a SEFAZ já tem este número com outra chave de acesso${chave ? ` (${chave})` : ''}, e ${porque}. ` +
    `Esta nota não foi autorizada, o número segue reservado e o sistema não emite outra sozinho. ` +
    `Confira a chave no portal da SEFAZ e fale com o contador antes de emitir de novo. ` +
    `Resposta da SEFAZ: ${xMotivo || 'sem texto'}`
  );
}
