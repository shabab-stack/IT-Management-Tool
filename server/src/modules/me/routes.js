import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/rbac.js';
import * as ctrl from './controller.js';

// Self-service portal — every authenticated user can see their own footprint.
const router = Router();
router.use(authenticate);

router.get('/portal', authorize('read'), ctrl.portal);
router.get('/notifications', authorize('read'), ctrl.notifications);

router.post('/tickets', authorize('read'), ctrl.createTicket);
router.get('/tickets/:id/thread', authorize('read'), ctrl.ticketThread);
router.post('/tickets/:id/messages', authorize('read'), ctrl.replyTicket);

router.post('/requests', authorize('read'), ctrl.requestItem);
router.post('/assets/:id/report', authorize('read'), ctrl.reportDevice);
router.post('/assets/:id/acknowledge', authorize('read'), ctrl.acknowledge);

router.patch('/profile', authorize('read'), ctrl.updateProfile);

export default router;
