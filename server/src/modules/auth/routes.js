import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/rbac.js';
import * as ctrl from './controller.js';

const router = Router();

// Public
router.post('/register', ctrl.register);             // public self-signup (READ_ONLY)
router.post('/login',   ctrl.login);
router.post('/refresh', ctrl.refresh);
router.post('/set-password',   ctrl.setPassword);    // complete portal account setup via token
router.post('/forgot-password', ctrl.forgotPassword); // request a password reset link

// Authenticated
router.post('/logout', authenticate, ctrl.logout);
router.get('/me',      authenticate, ctrl.me);

// Any authenticated IT staff — lightweight list for dropdowns
router.get   ('/it-staff',          authenticate, authorize('read'), ctrl.listITStaff);

// IT_ADMIN — user management
router.post  ('/invite',            authenticate, authorize('manage_users'), ctrl.inviteEmployee);
router.post  ('/staff',             authenticate, authorize('manage_users'), ctrl.promoteToStaff); // promote an employee to IT staff
router.get   ('/users',             authenticate, authorize('manage_users'), ctrl.listUsers);
router.post  ('/users',             authenticate, authorize('manage_users'), ctrl.createUser);
router.patch ('/users/:id',         authenticate, authorize('manage_users'), ctrl.updateUser);
router.patch ('/users/:id/unlock',  authenticate, authorize('manage_users'), ctrl.unlockUser);
router.delete('/users/:id',         authenticate, authorize('manage_users'), ctrl.deactivateUser);

export default router;
