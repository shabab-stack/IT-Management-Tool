import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/rbac.js';
import * as ctrl from './controller.js';

// Self-service portal — every authenticated user can see their own footprint.
const router = Router();
router.use(authenticate);

router.get('/portal', authorize('read'), ctrl.portal);
router.get('/notifications', authorize('read'), ctrl.notifications);
router.get('/badge-counts', authorize('read'), ctrl.badgeCounts);

router.post('/tickets', authorize('read'), ctrl.createTicket);
router.get('/tickets/:id/thread', authorize('read'), ctrl.ticketThread);
router.post('/tickets/:id/messages', authorize('read'), ctrl.replyTicket);

router.get  ('/requests',                       authorize('read'), ctrl.myRequests);
router.post ('/requests',                       authorize('read'), ctrl.requestItem);
router.get  ('/requests/:id/messages',          authorize('read'), ctrl.requestThread);
router.post ('/requests/:id/messages',          authorize('read'), ctrl.replyRequest);
router.get  ('/pending-approvals',              authorize('read'), ctrl.pendingApprovals);
router.patch('/equipment-requests/:id/decide',  authorize('read'), ctrl.managerDecide);
router.post('/assets/:id/report', authorize('read'), ctrl.reportDevice);
router.post('/assets/:id/acknowledge', authorize('read'), ctrl.acknowledge);

router.patch('/profile',          authorize('read'), ctrl.updateProfile);
router.patch('/user',             authorize('read'), ctrl.updateUser);
router.post ('/change-password',  authorize('read'), ctrl.changePassword);
router.get  ('/staff-profile',    authorize('read'), ctrl.getStaffProfile);
router.patch('/staff-profile',    authorize('read'), ctrl.updateStaffProfile);

export default router;
