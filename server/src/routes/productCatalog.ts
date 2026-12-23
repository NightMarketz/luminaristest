import { Router } from 'express';
import { copyVariantFiscalProfiles, createProductVariants, lookupProduct } from '../controllers/productCatalogController';

const router = Router();

router.get('/lookup', lookupProduct);
router.post('/products/:productId/variants', createProductVariants);
router.post('/products/:productId/variants/fiscal-profiles', copyVariantFiscalProfiles);

export default router;
