/**
 * Porta pública da feature `accounting` para a regra "perfil fiscal ou cadastro do produto" do item da nota, que o repasse
 * do CP-20 (`integration/services/ProductCatalogFiscalBackfillService`) usa para nunca mudar o que a nota imprimiria.
 * Regra `M1` (ADR-MODULE-BOUNDARIES §10). Só reexporta por nome; a função mora em `models/nfeItemCatalogo`.
 */
export { itemDoCatalogo } from '../models/nfeItemCatalogo';
