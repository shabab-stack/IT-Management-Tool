import * as service from './service.js';

export const list        = wrap(service.list);
export const get         = wrap(({ params }) => service.getById(params.id));
export const history     = wrap(({ params }) => service.history(params.id));
export const create      = wrap(({ body }) => service.create(body));
export const update      = wrap(({ params, body }) => service.update(params.id, body));
export const softDelete  = wrap(({ params }) => service.softDelete(params.id));
export const bulkImport  = wrap(({ body }) => service.bulkImport(body.rows));

function wrap(fn) {
  return async (req, res, next) => {
    try { res.json(await fn(req)); }
    catch (err) { next(err); }
  };
}
