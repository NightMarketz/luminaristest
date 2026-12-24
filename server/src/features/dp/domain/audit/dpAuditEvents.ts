import type { AuditEventCatalog } from '../../../platform/public/audit.types';

/** Eventos da trilha emitidos pelo departamento pessoal. O que só existe no Brasil está em `paises/br/domain/audit/`. */
export const DP_AUDIT_EVENTS: AuditEventCatalog = {
  // BE-INCR-DP-F0-F1 PR-1 (nó PES-4, item 19) — ativação de submódulo opcional do DP. Ids, chave e competência; sem PII.
  // O `motivo` (texto livre) fica FORA: é digitado e pode conter qualquer coisa, e o AuditEvent não se apaga (F17).
  'dp.module_activation.created': { keys: ['activationId', 'moduleKey', 'competenciaInicio'] },
  'dp.module_activation.ended': { keys: ['activationId', 'moduleKey', 'competenciaFim'] },
  // BE-INCR-DP-F0-F1 PR-3 (item 36) — cadastros de estrutura: ids, códigos e datas; o piso da convenção em string (dado
  // da convenção, não de pessoa). Nome de cargo/sindicato, descrição e cláusula ficam fora.
  'dp.lotacao.created': { keys: ['lotacaoId', 'unitId', 'codigo'] },
  'dp.lotacao.updated': { keys: ['lotacaoId', 'unitId', 'codigo'] },
  'dp.lotacao.deleted': { keys: ['lotacaoId', 'unitId', 'codigo'] },
  'dp.cargo.created': { keys: ['cargoId', 'cbo', 'pisoEstadualResposta'] },
  'dp.cargo.updated': { keys: ['cargoId', 'cbo', 'pisoEstadualResposta'] },
  'dp.cargo.deleted': { keys: ['cargoId', 'cbo', 'pisoEstadualResposta'] },
  'dp.jornada.created': { keys: ['jornadaId', 'tipoJornada', 'minutosSemanais'] },
  'dp.jornada.updated': { keys: ['jornadaId', 'tipoJornada', 'minutosSemanais'] },
  'dp.jornada.deleted': { keys: ['jornadaId', 'tipoJornada', 'minutosSemanais'] },
  'dp.sindicato.created': { keys: ['sindicatoId', 'cnpj'] },
  'dp.sindicato.updated': { keys: ['sindicatoId', 'cnpj'] },
  'dp.sindicato.deleted': { keys: ['sindicatoId', 'cnpj'] },
  'dp.convencao.created': { keys: ['convencaoId', 'sindicatoId', 'sindicatoPatronalId', 'temTabelaDeJornada', 'exigeTermoRt', 'vigenteDesde', 'vigenteAte'] },
  'dp.convencao.updated': { keys: ['convencaoId', 'sindicatoId', 'sindicatoPatronalId', 'temTabelaDeJornada', 'exigeTermoRt', 'vigenteDesde', 'vigenteAte'] },
  'dp.convencao.deleted': { keys: ['convencaoId', 'sindicatoId', 'sindicatoPatronalId', 'temTabelaDeJornada', 'exigeTermoRt', 'vigenteDesde', 'vigenteAte'] },
  'dp.convencao_parametro.created': { keys: ['parametroId', 'convencaoId', 'chave', 'discriminador', 'valorInt', 'regime', 'admitidoDesde', 'admitidoAte', 'vigenteDesde', 'vigenteAte'] },
  'dp.convencao_parametro.updated': { keys: ['parametroId', 'convencaoId', 'chave', 'discriminador', 'valorInt', 'regime', 'admitidoDesde', 'admitidoAte', 'vigenteDesde', 'vigenteAte'] },
  'dp.convencao_parametro.deleted': { keys: ['parametroId', 'convencaoId', 'chave', 'discriminador', 'valorInt', 'regime', 'admitidoDesde', 'admitidoAte', 'vigenteDesde', 'vigenteAte'] },
  // BE-INCR-DP-CONVENCAO PR-1: ids, códigos e datas. Motivo, benefício, certidão, função e fonte são texto livre e ficam fora.
  'dp.estabelecimento_convencao.created': { keys: ['estabelecimentoConvencaoId', 'unitId', 'convencaoId', 'vigenteDesde', 'vigenteAte'] },
  'dp.estabelecimento_convencao.updated': { keys: ['estabelecimentoConvencaoId', 'unitId', 'convencaoId', 'vigenteDesde', 'vigenteAte'] },
  'dp.estabelecimento_convencao.deleted': { keys: ['estabelecimentoConvencaoId', 'unitId', 'convencaoId', 'vigenteDesde', 'vigenteAte'] },
  // BE-INCR-DP-F0-F1 PR-4 (itens 45 e 49) — trabalhador, vínculo e versões: ids, códigos, datas, flags e hashes. CPF,
  // nome, nascimento e salário NUNCA entram (F-DPB-3; F17); a correção leva só os campos, o HMAC-SHA256 antes/depois
  // (chaveiro DP_AUDIT, dono 2026-11-04) e a versão da chave.
  'dp.trabalhador.created': { keys: ['trabalhadorId', 'origem', 'temEmployeeRef', 'temPartner'] },
  'dp.trabalhador.updated': { keys: ['trabalhadorId', 'origem', 'temEmployeeRef', 'temPartner'] },
  'dp.trabalhador.deleted': { keys: ['trabalhadorId', 'origem', 'temEmployeeRef', 'temPartner'] },
  'dp.trabalhador.corrected': { keys: ['trabalhadorId', 'campos', 'antesSha256', 'depoisSha256', 'chaveVersao'] },
  'dp.vinculo.created': { keys: ['vinculoId', 'trabalhadorId', 'unitId', 'categoria', 'dataInicio'] },
  'dp.vinculo.deleted': { keys: ['vinculoId', 'trabalhadorId', 'unitId', 'categoria', 'dataInicio'] },
  'dp.vinculo_versao.created': { keys: ['vinculoId', 'versaoId', 'vigenteDesde'] },
  'dp.vinculo_versao.corrected': { keys: ['vinculoId', 'versaoId', 'campos', 'antesSha256', 'depoisSha256', 'chaveVersao'] },
  // BE-INCR-DP-F0-F1 PR-6 (item 61) — afastamento: ids e datas; o `motivo` NUNCA entra (pode ser dado de saúde, e o
  // AuditEvent não se apaga — F17); a observação também fica fora. Implantação de férias: ids, aquisitivo e dias gozados.
  'dp.afastamento.created': { keys: ['afastamentoId', 'vinculoId', 'inicio', 'fim'] },
  'dp.afastamento.updated': { keys: ['afastamentoId', 'vinculoId', 'inicio', 'fim'] },
  'dp.afastamento.deleted': { keys: ['afastamentoId', 'vinculoId', 'inicio', 'fim'] },
  'dp.ferias_implantacao.created': { keys: ['implantacaoId', 'vinculoId', 'aquisitivoInicio', 'diasGozados'] },
  'dp.ferias_implantacao.updated': { keys: ['implantacaoId', 'vinculoId', 'aquisitivoInicio', 'diasGozados'] },
  'dp.ferias_implantacao.deleted': { keys: ['implantacaoId', 'vinculoId', 'aquisitivoInicio', 'diasGozados'] },
  // BE-INCR-DP-F2 PR-1 (itens 21 e 77; F-DPF-9 → b): sem nome, CPF nem nascimento do dependente; valores do lançamento e
  // da outra remuneração só como HMAC (`valoresSha256`) com a versão da chave. A alteração do dependente leva os campos e
  // o HMAC antes/depois, como a correção do trabalhador.
  'dp.dependente.created': { keys: ['dependenteId', 'trabalhadorId', 'tipo'] },
  'dp.dependente.updated': { keys: ['dependenteId', 'trabalhadorId', 'tipo', 'campos', 'antesSha256', 'depoisSha256', 'chaveVersao'] },
  'dp.dependente.deleted': { keys: ['dependenteId', 'trabalhadorId', 'tipo'] },
  'dp.lancamento.created': { keys: ['lancamentoId', 'vinculoId', 'competencia', 'rubrica', 'origem', 'valoresSha256', 'chaveVersao'] },
  'dp.lancamento.updated': { keys: ['lancamentoId', 'vinculoId', 'competencia', 'rubrica', 'origem', 'valoresSha256', 'chaveVersao'] },
  'dp.lancamento.deleted': { keys: ['lancamentoId', 'vinculoId', 'competencia', 'rubrica', 'origem', 'valoresSha256', 'chaveVersao'] },
  'dp.outra_remuneracao.created': { keys: ['outraRemuneracaoId', 'vinculoId', 'competencia', 'valoresSha256', 'chaveVersao'] },
  'dp.outra_remuneracao.updated': { keys: ['outraRemuneracaoId', 'vinculoId', 'competencia', 'valoresSha256', 'chaveVersao'] },
  'dp.outra_remuneracao.deleted': { keys: ['outraRemuneracaoId', 'vinculoId', 'competencia', 'valoresSha256', 'chaveVersao'] },
};
