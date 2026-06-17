import * as service from './service.js';

function wrap(fn) {
  return async (req, res, next) => {
    try { res.json(await fn(req)); }
    catch (err) { next(err); }
  };
}

export const list           = wrap(() => service.list());
export const get            = wrap(({ params }) => service.getById(params.id));
export const history         = wrap(({ params }) => service.history(params.id));
export const create         = wrap(({ body }) => service.create(body));
export const update         = wrap(({ params, body }) => service.update(params.id, body));
export const retire         = wrap(({ params, user }) => service.retire(params.id, user.id));
export const restore        = wrap(({ params, user }) => service.restore(params.id, user.id));
export const repair         = wrap(({ params, user }) => service.repair(params.id, user.id));
export const returnFromRepair = wrap(({ params, user }) => service.returnFromRepair(params.id, user.id));
export const assign         = wrap(({ params, body, user }) => service.assign(params.id, body.employeeId, user.id));
export const unassign       = wrap(({ params, user }) => service.unassign(params.id, user.id));
export const bulkImport     = wrap(({ body }) => service.bulkImport(body.rows));
export const costByLocation = wrap(() => service.costByLocation());
