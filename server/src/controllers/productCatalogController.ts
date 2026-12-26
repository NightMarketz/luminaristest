import { Request, Response } from 'express';
import { getUserContextFromRequest } from '../lib/authUtils';
import { handleApiError } from '../lib/apiUtils';
import { UnauthorizedError } from '../lib/errors';
import { getFactory } from '../lib/factory';
import { ProductLookupQuerySchema } from '../features/integration/dtos/ProductCatalogDto';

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
