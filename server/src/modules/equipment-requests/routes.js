import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/rbac.js';
import * as ctrl from './controller.js';

const router = Router();
router.use(authenticate);

router.get  ('/',          authorize('read'),  ctrl.list);
router.get  ('/:id/messages', authorize('read'),  ctrl.messages);
router.post ('/:id/messages', authorize('write'), ctrl.addMessage);
router.patch('/:id',       authorize('write'), ctrl.review);
router.post ('/:id/forward', authorize('write'), ctrl.forward);

export default router;
