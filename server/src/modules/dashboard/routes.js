import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/rbac.js';
import * as ctrl from './controller.js';

const router = Router();
router.use(authenticate, authorize('read'));

router.get('/kpis', ctrl.kpis);                // FR-DASH-01
router.get('/export/:module', ctrl.csvExport); // FR-DASH-03

export default router;
