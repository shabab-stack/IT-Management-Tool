import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/rbac.js';
import * as ctrl from './controller.js';

const router = Router();
router.use(authenticate);

router.get('/', authorize('read'), ctrl.list);
router.get('/:id', authorize('read'), ctrl.get);
router.get('/:id/messages', authorize('read'), ctrl.messages);
router.post('/', authorize('read'), ctrl.create);             // FR-TKT-01 any user
router.patch('/:id', authorize('write'), ctrl.update);
router.post('/:id/messages', authorize('read'), ctrl.addMessage); // FR-TKT-04

export default router;
