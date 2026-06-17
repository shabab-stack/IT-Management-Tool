import * as service from './service.js';

function wrap(fn) {
  return async (req, res, next) => {
    try { res.json(await fn(req)); }
    catch (err) { next(err); }
  };
}

export const portal        = wrap(({ user }) => service.getPortal(user));
export const badgeCounts   = wrap(({ user }) => service.getBadgeCounts(user));
export const notifications  = wrap(({ user }) => service.getNotifications(user));
export const createTicket   = wrap(({ user, body }) => service.createTicket(user, body));
export const ticketThread   = wrap(({ user, params }) => service.getTicketThread(user, params.id));
export const replyTicket    = wrap(({ user, params, body }) => service.replyToTicket(user, params.id, body.body));
export const requestItem    = wrap(({ user, body }) => service.requestItem(user, body));
export const myRequests        = wrap(({ user }) => service.getMyRequests(user));
export const requestThread     = wrap(({ user, params }) => service.getRequestThread(user, params.id));
export const replyRequest      = wrap(({ user, params, body }) => service.replyToRequest(user, params.id, body.body));
export const pendingApprovals  = wrap(({ user }) => service.getPendingApprovals(user));
export const managerDecide     = wrap(({ user, params, body }) => service.managerDecide(user, params.id, body));
export const reportDevice   = wrap(({ user, params, body }) => service.reportDevice(user, params.id, body));
export const acknowledge    = wrap(({ user, params }) => service.acknowledgeAsset(user, params.id));
export const updateProfile      = wrap(({ user, body }) => service.updateProfile(user, body));
export const changePassword     = wrap(({ user, body }) => service.changePassword(user, body));
export const updateUser         = wrap(({ user, body }) => service.updateUser(user, body));
export const getStaffProfile    = wrap(({ user })       => service.getStaffProfile(user));
export const updateStaffProfile = wrap(({ user, body }) => service.updateStaffProfile(user, body));
