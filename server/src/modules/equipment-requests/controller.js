import * as service from './service.js';

export async function list(req, res, next) {
  try { res.json(await service.list()); }
  catch (err) { next(err); }
}

export async function review(req, res, next) {
  try { res.json(await service.review(req.params.id, req.body, req.user.id)); }
  catch (err) { next(err); }
}

export async function forward(req, res, next) {
  try { res.json(await service.forward(req.params.id, req.body.manager_employee_id)); }
  catch (err) { next(err); }
}
