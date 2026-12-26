import { Request, Response } from 'express';
import { getUserContextFromRequest } from '../lib/authUtils';
import { handleApiError } from '../lib/apiUtils';
import { UnauthorizedError } from '../lib/errors';
import { getFactory } from '../lib/factory';
import {
  CopyVariantFiscalProfilesSchema,
  CreateProductVariantsSchema,
  ProductLookupQuerySchema,
  ProductVariantParamsSchema,
} from '../features/integration/dtos/ProductCatalogDto';

/** Cadastro de produto (BE-INCR-CADASTRO-PRODUTO). OpenAPI em routes/docs/product-catalog.paths.ts. */
export const lookupProduct = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) throw new UnauthorizedError();
    const query = ProductLookupQuerySchema.parse(req.query);
    const data = await getFactory().getProductCatalogService().lookup(user, query);
    return res.json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
};

export const createProductVariants = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) throw new UnauthorizedError();
    const { productId } = ProductVariantParamsSchema.parse(req.params);
    const input = CreateProductVariantsSchema.parse(req.body);
    const scope = await getFactory().getAccountingScopeResolver().resolve(user, input.unitId, { access: 'write' });
    const data = await getFactory().getProductVariantService().createVariants(user, scope, productId, input);
    return res.status(201).json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
};

export const copyVariantFiscalProfiles = async (req: Request, res: Response) => {
  try {
    const user = getUserContextFromRequest(req);
    if (!user) throw new UnauthorizedError();
    const { productId } = ProductVariantParamsSchema.parse(req.params);
    const { unitId } = CopyVariantFiscalProfilesSchema.parse(req.body);
    const scope = await getFactory().getAccountingScopeResolver().resolve(user, unitId, { access: 'write' });
    const data = await getFactory().getProductVariantService().copyFiscalProfiles(user, scope, productId);
    return res.json({ success: true, data });
  } catch (error) {
    return handleApiError(error, res);
  }
};
