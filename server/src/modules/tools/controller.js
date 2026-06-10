import * as service from './service.js';

function wrap(fn) {
  return async (req, res, next) => {
    try { res.json(await fn(req)); }
    catch (err) { next(err); }
  };
}

export const list       = wrap(() => service.list());
export const get        = wrap(({ params }) => service.getById(params.id));
export const create     = wrap(({ body }) => service.create(body));
export const update     = wrap(({ params, body }) => service.update(params.id, body));
export const deprecate  = wrap(({ params }) => service.deprecate(params.id));
export const remove     = wrap(({ params }) => service.remove(params.id));
export const assignUser = wrap(({ params, body }) => service.assignUser(params.id, body.employeeId));
export const revokeUser = wrap(({ params }) => service.revokeUser(params.id, params.employeeId));
