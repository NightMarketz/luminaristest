import type { AuditEventCatalog } from '../../../../../platform/public/audit.types';

/** Eventos do departamento pessoal que só existem no Brasil: o certificado REPIS. */
export const DP_BR_AUDIT_EVENTS: AuditEventCatalog = {
  // BE-INCR-DP-CONVENCAO PR-1: ids, códigos e datas. Motivo, benefício, certidão, função e fonte são texto livre e ficam fora.
  'dp.repis_certificado.created': { keys: ['certificadoId', 'unitId', 'convencaoId', 'tipo', 'motivoSoPiso', 'vigenteDesde', 'vigenteAte', 'termoRtDesde', 'termoRtAte', 'desenquadradoDesde'] },
  'dp.repis_certificado.updated': { keys: ['certificadoId', 'unitId', 'convencaoId', 'tipo', 'motivoSoPiso', 'vigenteDesde', 'vigenteAte', 'termoRtDesde', 'termoRtAte', 'desenquadradoDesde'] },
  'dp.repis_certificado.deleted': { keys: ['certificadoId', 'unitId', 'convencaoId', 'tipo', 'motivoSoPiso', 'vigenteDesde', 'vigenteAte', 'termoRtDesde', 'termoRtAte', 'desenquadradoDesde'] },
  'dp.repis_certificado.desenquadrado': { keys: ['certificadoId', 'unitId', 'convencaoId', 'tipo', 'motivoSoPiso', 'vigenteDesde', 'vigenteAte', 'termoRtDesde', 'termoRtAte', 'desenquadradoDesde'] },
};
