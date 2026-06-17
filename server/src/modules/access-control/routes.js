import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/rbac.js';
import * as svc from './service.js';

const router = Router();
router.use(authenticate, authorize('read'));

router.get('/', async (req, res, next) => {
  try { res.json(await svc.getMatrix()); } catch (e) { next(e); }
});

router.post('/toggle', authorize('write'), async (req, res, next) => {
  try {
    const { employee_id, tool_id } = req.body;
    if (!employee_id || !tool_id) { res.status(400).json({ error: 'employee_id and tool_id required' }); return; }
    res.json(await svc.toggle(employee_id, tool_id));
  } catch (e) { next(e); }
});

export default router;
