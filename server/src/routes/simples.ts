import { Router } from 'express';
import {
  createParceria,
  deleteParceria,
  listParcerias,
  getSimplesHistorico,
  getSimplesSegregacao,
  getSimplesIssRetido,
  putSimplesHistorico,
  putSimplesSegregacao,
  updateParceria,
  calcularApuracaoSimples,
  getApuracaoSimples,
  putDasSimples,
  getAliquotasSimples,
  getDasnSimei,
  putDasnSimei,
  getDefis,
  putDefis,
  getRegistroValoresAReceber,
  createCreditoIncobravel,
  deleteCreditoIncobravel,
} from '../controllers/simplesController';

/**
 * Entradas da apuração do Simples Nacional (BE-INCR-SIMPLES-NACIONAL PR-2, nó X14, itens 10–13). Montada em
 * `/api/accounting/simples` (routes/index.ts, ANTES de `/accounting`); registro em 2 toques: a montagem e o bloco
 * OpenAPI em routes/docs/accounting.simples.paths.ts.
 */
const router = Router();

router.put('/historico/:competencia', putSimplesHistorico);
router.put('/segregacao/:competencia', putSimplesSegregacao);
// BE-INCR-SIMPLES-GET-ENTRADAS (itens 1–2) — leitura por competência; 404 sem registro (F-GE-1).
router.get('/historico/:competencia', getSimplesHistorico);
router.get('/segregacao/:competencia', getSimplesSegregacao);
router.get('/segregacao/:competencia/iss-retido', getSimplesIssRetido);
router.post('/parcerias', createParceria);
router.get('/parcerias', listParcerias);
router.patch('/parcerias/:id', updateParceria);
router.delete('/parcerias/:id', deleteParceria);
// PR-3 (itens 17–19)
router.post('/apuracoes/:competencia/calcular', calcularApuracaoSimples);
router.get('/apuracoes/:competencia', getApuracaoSimples);
router.put('/apuracoes/:competencia/das', putDasSimples);
// PR-4 (itens 27–29)
router.get('/aliquotas/:competencia', getAliquotasSimples);
router.get('/dasn-simei/:ano', getDasnSimei);
router.put('/dasn-simei/:ano', putDasnSimei);
router.get('/defis/:ano', getDefis);
router.put('/defis/:ano', putDefis);
// BE-INCR-SIMPLES-CAIXA PR-3 (nó X14-CAIXA, itens 19–20): registro do Anexo IX e créditos incobráveis
router.get('/registro-valores-a-receber', getRegistroValoresAReceber);
router.post('/creditos-incobraveis', createCreditoIncobravel);
router.delete('/creditos-incobraveis/:id', deleteCreditoIncobravel);

export default router;
