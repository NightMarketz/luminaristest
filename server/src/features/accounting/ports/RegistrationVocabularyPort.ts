/**
 * Porta do CENTRO para os códigos que o país define e o cadastro só guarda (BE-INCR-PAIS-NA-BORDA-F5 P5; molde do F-F3-1 a):
 * o DTO confere o formato do texto e o serviço confere aqui se o código existe (`models/registrationVocabulary`). O BR
 * implementa em `paises/br/adapters/registrationVocabularyBr`.
 */
export interface RegistrationVocabularyPort {
  /** Regimes tributários da empresa. */
  readonly companyRegimes: readonly string[];
  /** Regimes tributários da contraparte (cliente ou fornecedor). */
  readonly counterpartyRegimes: readonly string[];
  /** Qualificação de quem assina, uma lista por escrituração: as tabelas têm dono e atualização diferentes. */
  readonly signerQualifEcd: readonly string[];
  readonly signerQualifEcf: readonly string[];
}
