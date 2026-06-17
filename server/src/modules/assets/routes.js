import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/rbac.js';
import * as ctrl from './controller.js';

const router = Router();
router.use(authenticate);

router.get('/', authorize('read'), ctrl.list);
router.get('/report/by-location', authorize('read'), ctrl.costByLocation);  // FR-ASSET-07
router.get('/:id', authorize('read'), ctrl.get);
router.get('/:id/history', authorize('read'), ctrl.history);   // custody trail (who held it, when)
router.post('/', authorize('write'), ctrl.create);
router.post('/import', authorize('write'), ctrl.bulkImport);                // FR-ASSET-05
router.patch('/:id', authorize('write'), ctrl.update);
router.patch('/:id/assign', authorize('write'), ctrl.assign);
router.patch('/:id/unassign', authorize('write'), ctrl.unassign);
router.patch('/:id/retire', authorize('write'), ctrl.retire);               // FR-ASSET-01
router.patch('/:id/restore', authorize('write'), ctrl.restore);            // bring a retired asset back
router.patch('/:id/repair', authorize('write'), ctrl.repair);              // send for repair (out of service)
router.patch('/:id/repair/return', authorize('write'), ctrl.returnFromRepair); // back from repair → available

export default router;
