/**
 * Porta pública da feature `platform` para o resolvedor síncrono do escopo, que NÃO valida o `unitId`
 * (BE-INCR-SCOPE-UNIT-GUARD, nó I6, F-I6-1 d): é só de chamador interno cujo `unitId` vem de linha já gravada.
 * ADR-PAIS-NA-BORDA §5, fatia F2, item 7. Só reexporta por nome; a função mora em `models/resolveAccountingScopeInternal`.
 *
 * Arquivo próprio de propósito: a regra `I6-controller-not-internal-scope` cita este caminho, para que controller HTTP não
 * alcance a função pela porta. Não junte este reexport a outra porta.
 */
export { resolveAccountingScopeInternal } from '../models/resolveAccountingScopeInternal';
