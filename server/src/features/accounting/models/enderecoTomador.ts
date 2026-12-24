import { codigoIbgeDoMunicipio } from './municipiosIbge';
import type { DpsPayload } from '../dtos/DpsPayloadDto';

export type EnderecoTomador = NonNullable<DpsPayload['infDPS']['toma']['end']>;

/** Tomador da NFS-e: `CNPJ` xor `CPF`, com `end` só na nota com ISS retido (F-DFE-14 a). */
export interface TomadorDaNota {
  cnpj?: string;
  cpf?: string;
  xNome: string;
  end?: EnderecoTomador;
}

/** BRIEF BE-INCR-DFE [311]: `2` (retido pelo tomador) só com o perfil ligado e tomador CNPJ; senão `1`. */
export function tpRetIssqn(issRetidoTomadorPj: boolean, tomador: TomadorDaNota | null): 1 | 2 {
  return issRetidoTomadorPj && tomador?.cnpj ? 2 : 1;
}

/**
 * F-DFE-14 (a) — `toma/end` da nota com ISS retido (E0237), do cadastro de clientes. Tudo o que falta sai em
 * `faltantes`, com o nome do campo; o valor do cadastro nunca vai na mensagem (é dado do cliente).
 */
export function enderecoDoTomador(cliente: Record<string, unknown>): { end: EnderecoTomador | null; faltantes: string[] } {
  const faltantes: string[] = [];
  const falta = (motivo: string) => faltantes.push(`cliente com ISS retido: ${motivo} (F-DFE-14)`);
  const texto = (campo: string, rotulo: string, max: number, obrigatorio = true): string => {
    const valor = String(cliente[campo] ?? '').trim();
    if (!valor && obrigatorio) falta(`falta ${rotulo} no cadastro`);
    if (valor.length > max) falta(`${rotulo} passa de ${max} caracteres`);
    return valor;
  };

  const xLgr = texto('street', 'a rua', 255);
  const nro = texto('addressNumber', 'o número do endereço', 60);
  const xCpl = texto('addressComplement', 'o complemento', 156, false);
  const xBairro = texto('neighborhood', 'o bairro', 60);

  const cepBruto = String(cliente.zipCode ?? '').trim();
  const CEP = cepBruto.replace(/[.\-\s]/g, '');
  if (!cepBruto) falta('falta o CEP no cadastro');
  else if (!/^\d{8}$/.test(CEP)) falta('o CEP não tem 8 dígitos');

  const cidade = String(cliente.city ?? '').trim();
  const uf = String(cliente.state ?? '').trim();
  if (!cidade) falta('falta a cidade no cadastro');
  if (!uf) falta('falta a UF no cadastro');
  const cMun = cidade && uf ? codigoIbgeDoMunicipio(uf, cidade) : null;
  if (cidade && uf && !cMun) falta('cidade e UF não encontradas na tabela de municípios do IBGE — use a sigla da UF e o nome completo da cidade');

  if (faltantes.length > 0 || !cMun) return { end: null, faltantes };
  return { end: { endNac: { cMun, CEP }, xLgr, nro, ...(xCpl ? { xCpl } : {}), xBairro }, faltantes };
}
