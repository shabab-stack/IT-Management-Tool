import * as service from './service.js';

export async function list(req, res, next) {
  try { res.json(await service.list(req.query)); }
  catch (err) { next(err); }
}
