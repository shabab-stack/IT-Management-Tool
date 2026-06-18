import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/rbac.js';
import * as ctrl from './controller.js';

const router = Router();
router.use(authenticate);

// FR-M365-01 licenses
router.get('/licenses', authorize('read'), ctrl.listLicenses);
router.post('/licenses', authorize('write'), ctrl.assignLicense);
router.delete('/licenses/:id', authorize('write'), ctrl.revokeLicense);

// FR-M365-02 groups & shared mailboxes
router.get('/groups', authorize('read'), ctrl.listGroups);
router.get('/groups/:id/members', authorize('read'), ctrl.listMembers);
router.post('/groups', authorize('write'), ctrl.createGroup);
router.post('/groups/:id/members', authorize('write'), ctrl.addMember);
router.delete('/groups/:id/members/:employeeId', authorize('write'), ctrl.removeMember);

// FR-M365-03/04 access review
router.get('/access-reviews', authorize('read'), ctrl.listReviews);
router.get('/access-reviews/summary/:employeeId', authorize('read'), ctrl.accessSummary);
router.post('/access-reviews', authorize('write'), ctrl.createReview);
router.patch('/access-reviews/:id', authorize('write'), ctrl.submitReview);

export default router;
