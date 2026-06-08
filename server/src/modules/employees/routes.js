import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/rbac.js';
import * as ctrl from './controller.js';

const router = Router();
router.use(authenticate);

router.get('/', authorize('read'), ctrl.list);
router.get('/:id', authorize('read'), ctrl.get);
router.get('/:id/history', authorize('read'), ctrl.history);       // FR-EMP-06
router.post('/', authorize('write'), ctrl.create);
router.post('/import', authorize('write'), ctrl.bulkImport);       // FR-EMP-03
router.patch('/:id', authorize('write'), ctrl.update);
router.delete('/:id', authorize('delete'), ctrl.softDelete);       // FR-EMP-01 soft delete

export default router;
