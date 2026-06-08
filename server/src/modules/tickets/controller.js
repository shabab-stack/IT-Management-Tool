import * as service from './service.js';

function wrap(fn) {
  return async (req, res, next) => {
    try { res.json(await fn(req)); }
    catch (err) { next(err); }
  };
}

export const list       = wrap(() => service.list());
export const get        = wrap(({ params }) => service.getById(params.id));
export const messages   = wrap(({ params, user }) => service.messages(params.id, user));
export const create     = wrap(({ body, user }) => service.create(body, user));
export const update     = wrap(({ params, body, user }) => service.update(params.id, body, user));
export const addMessage = wrap(({ params, body, user }) => service.addMessage(params.id, body, user));
