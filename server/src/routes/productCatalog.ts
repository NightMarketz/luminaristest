import { Router } from 'express';
import { lookupProduct } from '../controllers/productCatalogController';

const router = Router();

router.get('/lookup', lookupProduct);

export default router;
