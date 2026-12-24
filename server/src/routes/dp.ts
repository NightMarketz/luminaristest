import { Router } from 'express';
import { activateDpModule, endDpModuleActivation, listDpModuleActivations, listDpModules } from '../controllers/dpModuleController';
import { dpCargos, dpConvencaoParametros, dpConvencoes, dpJornadas, dpLotacoes, dpSindicatos } from '../controllers/dpCadastrosController';
import { desenquadrarRepisCertificado, dpEstabelecimentoConvencoes, dpRepisCertificados } from '../controllers/dpConvencaoEstabelecimentoController';
import { dpTrabalhadores, dpVinculos } from '../controllers/dpVinculoController';
import { listDpRubricas } from '../controllers/dpRubricaController';
import { dpAfastamentos, dpFerias } from '../controllers/dpAfastamentoFeriasController';
import { dpDependentes } from '../controllers/dpDependenteController';
import { dpLancamentos, dpOutrasRemuneracoes } from '../controllers/dpLancamentoController';

/**
 * Departamento Pessoal, núcleo (nó PES-4, BE-INCR-DP-F0-F1). Montada em `/api/dp` (routes/index.ts); registro em 2
 * toques: a montagem e o bloco OpenAPI em `routes/docs/dp.paths.ts`. Estáticas antes de `/:id`.
 */
const router = Router();

// PR-1 (item 15) — submódulos opcionais e ativação por competência.
router.get('/modules', listDpModules);
router.get('/modules/activations', listDpModuleActivations);
router.post('/modules/activations', activateDpModule);
router.post('/modules/activations/:id/end', endDpModuleActivation);

// PR-3 (item 35) — cadastros de estrutura: CRUD de lotação, cargo, jornada, sindicato e convenção (+ parâmetros).
// BE-INCR-DP-CONVENCAO PR-1 — convenção do estabelecimento e certificado REPIS, no mesmo molde.
const cadastros = {
  lotacoes: dpLotacoes,
  cargos: dpCargos,
  jornadas: dpJornadas,
  sindicatos: dpSindicatos,
  convencoes: dpConvencoes,
  'estabelecimento-convencoes': dpEstabelecimentoConvencoes,
  'repis-certificados': dpRepisCertificados,
};
for (const [path, c] of Object.entries(cadastros)) {
  router.get(`/${path}`, c.list);
  router.post(`/${path}`, c.create);
  router.get(`/${path}/:id`, c.get);
  router.patch(`/${path}/:id`, c.update);
  router.delete(`/${path}/:id`, c.remove);
}
router.post('/repis-certificados/:id/desenquadramento', desenquadrarRepisCertificado);
router.get('/convencoes/:id/parametros', dpConvencaoParametros.list);
router.post('/convencoes/:id/parametros', dpConvencaoParametros.create);
router.patch('/convencoes/:id/parametros/:parametroId', dpConvencaoParametros.update);
router.delete('/convencoes/:id/parametros/:parametroId', dpConvencaoParametros.remove);

// PR-4 (item 46) — trabalhador, vínculo (+ 1ª versão numa tx) e versões do vínculo.
router.get('/trabalhadores', dpTrabalhadores.list);
router.post('/trabalhadores', dpTrabalhadores.create);
router.get('/trabalhadores/:id', dpTrabalhadores.get);
router.patch('/trabalhadores/:id', dpTrabalhadores.update);
router.delete('/trabalhadores/:id', dpTrabalhadores.remove);
router.get('/vinculos', dpVinculos.list);
router.post('/vinculos', dpVinculos.create);
router.get('/vinculos/:id', dpVinculos.get);
router.delete('/vinculos/:id', dpVinculos.remove);
router.post('/vinculos/:id/versoes', dpVinculos.createVersao);
router.patch('/vinculos/:id/versoes/:versaoId', dpVinculos.corrigirVersao);

// PR-5 (item 54) — catálogo de rubricas do núcleo, só leitura.
router.get('/rubricas', listDpRubricas);

// PR-6 (itens 59–60) — afastamento e férias do vínculo.
router.get('/vinculos/:id/afastamentos', dpAfastamentos.list);
router.post('/vinculos/:id/afastamentos', dpAfastamentos.create);
router.patch('/vinculos/:id/afastamentos/:afastamentoId', dpAfastamentos.update);
router.delete('/vinculos/:id/afastamentos/:afastamentoId', dpAfastamentos.remove);
router.get('/vinculos/:id/ferias', dpFerias.get);
router.get('/vinculos/:id/ferias/implantacao', dpFerias.listImplantacoes);
router.post('/vinculos/:id/ferias/implantacao', dpFerias.createImplantacao);
router.patch('/vinculos/:id/ferias/implantacao/:implantacaoId', dpFerias.updateImplantacao);
router.delete('/vinculos/:id/ferias/implantacao/:implantacaoId', dpFerias.removeImplantacao);

// BE-INCR-DP-F2 PR-1 (itens 20 e 77) — dependentes do trabalhador, lançamentos informados e remuneração em outra empresa.
router.get('/trabalhadores/:id/dependentes', dpDependentes.list);
router.post('/trabalhadores/:id/dependentes', dpDependentes.create);
router.patch('/trabalhadores/:id/dependentes/:dependenteId', dpDependentes.update);
router.delete('/trabalhadores/:id/dependentes/:dependenteId', dpDependentes.remove);
router.get('/vinculos/:id/lancamentos', dpLancamentos.list);
router.post('/vinculos/:id/lancamentos', dpLancamentos.create);
router.patch('/vinculos/:id/lancamentos/:lancamentoId', dpLancamentos.update);
router.delete('/vinculos/:id/lancamentos/:lancamentoId', dpLancamentos.remove);
router.get('/vinculos/:id/outras-remuneracoes', dpOutrasRemuneracoes.list);
router.post('/vinculos/:id/outras-remuneracoes', dpOutrasRemuneracoes.create);
router.patch('/vinculos/:id/outras-remuneracoes/:outraRemuneracaoId', dpOutrasRemuneracoes.update);
router.delete('/vinculos/:id/outras-remuneracoes/:outraRemuneracaoId', dpOutrasRemuneracoes.remove);

export default router;
