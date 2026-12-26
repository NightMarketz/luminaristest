import { REGIMES_EMPRESA } from '../../../models/regimeEmpresa';
import { REGIMES_CONTRAPARTE } from '../../../models/retencaoParams';
import { SPED_ECD_QUALIF_ASSINANTE_CODES, SPED_ECF_QUALIF_ASSINANTE_CODES } from '../../../models/spedQualifAssinante';
import type { RegistrationVocabularyPort } from '../../../ports/RegistrationVocabularyPort';

/** BE-INCR-PAIS-NA-BORDA-F5 P5: as listas do BR. Só aponta para a fonte de cada uma; não repete código aqui. */
export const registrationVocabularyBr: RegistrationVocabularyPort = {
  companyRegimes: REGIMES_EMPRESA,
  counterpartyRegimes: REGIMES_CONTRAPARTE,
  signerQualifEcd: SPED_ECD_QUALIF_ASSINANTE_CODES,
  signerQualifEcf: SPED_ECF_QUALIF_ASSINANTE_CODES,
};
