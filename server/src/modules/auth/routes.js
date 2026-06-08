import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/rbac.js';
import * as ctrl from './controller.js';

const router = Router();

// FR-AUTH-01/02
router.post('/login', ctrl.login);
router.post('/refresh', ctrl.refresh);
router.post('/logout', authenticate, ctrl.logout);
router.get('/me', authenticate, ctrl.me);

// FR-AUTH-03 — admin user management
router.post('/users', authenticate, authorize('manage_users'), ctrl.createUser);
router.patch('/users/:id/unlock', authenticate, authorize('manage_users'), ctrl.unlockUser);

export default router;
