import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/rbac.js';
import * as ctrl from './controller.js';

const router = Router();
router.use(authenticate);

router.get('/', authorize('read'), ctrl.list);
router.get('/:id', authorize('read'), ctrl.get);
router.post('/', authorize('write'), ctrl.create);
router.patch('/:id', authorize('write'), ctrl.update);
router.patch('/:id/deprecate', authorize('write'), ctrl.deprecate);        // FR-TOOL-05
router.delete('/:id/assign/:employeeId', authorize('write'), ctrl.revokeUser);
router.post('/:id/assign', authorize('write'), ctrl.assignUser);           // FR-TOOL-03
router.delete('/:id', authorize('delete'), ctrl.remove);                   // permanent delete

export default router;
