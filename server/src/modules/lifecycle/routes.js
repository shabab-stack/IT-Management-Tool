import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/rbac.js';
import * as ctrl from './controller.js';

const router = Router();
router.use(authenticate);

router.get('/events', authorize('read'), ctrl.listEvents);
router.post('/onboard', authorize('write'), ctrl.onboard);    // FR-LC-01
router.post('/offboard', authorize('write'), ctrl.offboard);  // FR-LC-02

export default router;
