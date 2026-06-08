import * as service from './service.js';

function wrap(fn) {
  return async (req, res, next) => {
    try { res.json(await fn(req)); }
    catch (err) { next(err); }
  };
}

export const listEvents = wrap(() => service.listEvents());
export const onboard    = wrap(({ body, user }) => service.onboard(body, user.id));
export const offboard   = wrap(({ body, user }) => service.offboard(body, user.id));
