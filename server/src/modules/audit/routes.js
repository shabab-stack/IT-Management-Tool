import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/rbac.js';
import * as ctrl from './controller.js';

const router = Router();
router.use(authenticate, authorize('audit'));

// FR-AUDIT-02: filter by date, actor, entity, action
router.get('/', ctrl.list);

export default router;
