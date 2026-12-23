import { Router } from 'express';
import {
  cancelInvite,
  createInvite,
  deleteRole,
  listInvites,
  listRoles,
  putRole,
} from '../controllers/tenantAccessController';

const router = Router();

router.get('/roles', listRoles);
router.put('/roles/:key', putRole);
router.delete('/roles/:key', deleteRole);
router.get('/invites', listInvites);
router.post('/invites', createInvite);
router.post('/invites/:id/cancel', cancelInvite);

export default router;
