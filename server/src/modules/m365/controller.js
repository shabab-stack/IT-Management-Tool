import * as service from './service.js';

function wrap(fn) {
  return async (req, res, next) => {
    try { res.json(await fn(req)); }
    catch (err) { next(err); }
  };
}

export const listLicenses   = wrap(() => service.listLicenses());
export const assignLicense  = wrap(({ body }) => service.assignLicense(body));
export const revokeLicense  = wrap(({ params }) => service.revokeLicense(params.id));
export const listGroups     = wrap(() => service.listGroups());
export const listMembers    = wrap(({ params }) => service.listMembers(params.id));
export const createGroup    = wrap(({ body }) => service.createGroup(body));
export const addMember      = wrap(({ params, body }) => service.addMember(params.id, body.employeeId));
export const removeMember   = wrap(({ params }) => service.removeMember(params.id, params.employeeId));
export const listReviews    = wrap(() => service.listReviews());
export const accessSummary  = wrap(({ params }) => service.accessSummary(params.employeeId));
export const createReview   = wrap(({ body }) => service.createReview(body));
export const submitReview   = wrap(({ params, body, user }) => service.submitReview(params.id, body, user.id));
