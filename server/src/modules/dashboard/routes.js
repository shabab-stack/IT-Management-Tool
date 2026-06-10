import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/rbac.js';
import * as ctrl from './controller.js';

const router = Router();
router.use(authenticate, authorize('read'));

router.get('/kpis', ctrl.kpis);
router.get('/badge-counts', ctrl.badgeCounts);
router.get('/export/:module', ctrl.csvExport);

export default router;
