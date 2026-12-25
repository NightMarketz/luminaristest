/**
 * Formatos de documento do Brasil (ADR-PAIS-NA-BORDA §5, F4; F-PBF4-1 a). Os ids são os já gravados nas definições.
 * Valor vazio é aceito: quem decide obrigatoriedade é o `required` do campo.
 */
import type { DocumentFormat } from '../../../ports/DocumentFormatRegistry';
import { isValidCpf, stripCpfMask } from '../../../../../lib/cpf';
import { isValidCnpj, stripCnpjMask } from '../../../../../lib/cnpj';

/** CPF: 11 dígitos com os dois DV (BE-INCR-DFE F-DFE-17 → a). */
const cpf: DocumentFormat = {
  id: 'cpf',
  isValid: (value) => {
    const digits = stripCpfMask(value);
    return digits.length === 0 || isValidCpf(digits);
  },
  message: 'CPF/CNPJ inválido. CPF deve ter 11 dígitos ou CNPJ deve ter 14 dígitos.',
};

/** CNPJ: 12 posições alfanuméricas + 2 DV numéricos (IN RFB 2.229/2024, via `lib/cnpj`). */
const cnpj: DocumentFormat = {
  id: 'cnpj',
  isValid: (value) => {
    const stripped = stripCnpjMask(value);
    return stripped.length === 0 || isValidCnpj(stripped);
  },
  message: 'CNPJ inválido. Deve conter 14 posições: 12 letras ou números e 2 dígitos',
};

/** Telefone brasileiro: 10 ou 11 dígitos, com ou sem máscara. */
const phone: DocumentFormat = {
  id: 'phone',
  isValid: (value) => {
    const digits = value.replace(/\D/g, '');
    return digits.length === 0 || (digits.length >= 10 && digits.length <= 11);
  },
  message: 'Telefone inválido. Deve conter 10 ou 11 dígitos numéricos.',
};

export const BR_DOCUMENT_FORMATS: readonly DocumentFormat[] = [cpf, cnpj, phone];
