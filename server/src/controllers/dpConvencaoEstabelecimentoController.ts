import { getFactory } from '../lib/factory';
import { DpIdParamSchema } from '../features/dp/dtos/DpModuleDto';
import {
  CreateEstabelecimentoConvencaoSchema,
  CreateRepisCertificadoSchema,
  DesenquadrarRepisSchema,
  UpdateEstabelecimentoConvencaoSchema,
  UpdateRepisCertificadoSchema,
} from '../features/dp/dtos/DpConvencaoEstabelecimentoDto';
import { crudDe, handlerDe, parse } from './dpCadastrosController';

/**
 * BE-INCR-DP-CONVENCAO PR-1 — `/api/dp/estabelecimento-convencoes` e `/api/dp/repis-certificados`. O `unitId` é o
 * estabelecimento do registro: as listas trazem só o que é dele, e registro de outra unidade ou de outro dono dá 404.
 */
const servico = () => getFactory().getDpConvencaoEstabelecimentoService();
const crud = crudDe(servico);
const handler = handlerDe(servico);

export const dpEstabelecimentoConvencoes = crud({
  list: (s, sc, q) => s.listApontamentos(sc, q),
  get: (s, sc, id) => s.getApontamento(sc, id),
  create: (s, sc, i) => s.createApontamento(sc, i),
  update: (s, sc, id, i) => s.updateApontamento(sc, id, i),
  remove: (s, sc, id) => s.deleteApontamento(sc, id),
  createSchema: CreateEstabelecimentoConvencaoSchema,
  updateSchema: UpdateEstabelecimentoConvencaoSchema,
});

export const dpRepisCertificados = crud({
  list: (s, sc, q) => s.listCertificados(sc, q),
  get: (s, sc, id) => s.getCertificado(sc, id),
  create: (s, sc, i) => s.createCertificado(sc, i),
  update: (s, sc, id, i) => s.updateCertificado(sc, id, i),
  remove: (s, sc, id) => s.deleteCertificado(sc, id),
  createSchema: CreateRepisCertificadoSchema,
  updateSchema: UpdateRepisCertificadoSchema,
});

export const desenquadrarRepisCertificado = handler(async (req, res, resolve) => {
  const p = parse(DpIdParamSchema, req.params, res);
  if (!p.ok) return;
  const b = parse(DesenquadrarRepisSchema, req.body, res);
  if (!b.ok) return;
  const { scope, svc } = await resolve(b.data.unitId, 'write');
  return res.json({ success: true, data: await svc.desenquadrar(scope, p.data.id, b.data) });
});
