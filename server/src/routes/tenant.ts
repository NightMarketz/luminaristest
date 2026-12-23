import { Router } from 'express';
import {
  cancelInvite,
  createInvite,
  deleteRole,
  getTenantMe,
  listInvites,
  listMembers,
  listRoles,
  putRole,
  revokeMember,
  updateMember,
} from '../controllers/tenantAccessController';

const router = Router();

router.get('/me', getTenantMe);
router.get('/roles', listRoles);
router.put('/roles/:key', putRole);
router.delete('/roles/:key', deleteRole);
router.get('/invites', listInvites);
router.post('/invites', createInvite);
router.post('/invites/:id/cancel', cancelInvite);
router.get('/members', listMembers);
router.patch('/members/:id', updateMember);
router.post('/members/:id/revoke', revokeMember);

export default router;
