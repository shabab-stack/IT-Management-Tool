import { api } from './client.js';

export const listLicenses   = ()              => api.get('/m365/licenses');
export const assignLicense  = (data)          => api.post('/m365/licenses', data);
export const revokeLicense  = (id)            => api.delete(`/m365/licenses/${id}`);
export const listGroups     = ()              => api.get('/m365/groups');
export const createGroup    = (data)          => api.post('/m365/groups', data);
export const listMembers    = (id)            => api.get(`/m365/groups/${id}/members`);
export const addMember      = (id, empId)     => api.post(`/m365/groups/${id}/members`, { employeeId: empId });
export const removeMember   = (id, empId)     => api.delete(`/m365/groups/${id}/members/${empId}`);
export const listReviews    = ()              => api.get('/m365/access-reviews');
export const accessSummary  = (employeeId)    => api.get(`/m365/access-reviews/summary/${employeeId}`);
export const createReview   = (data)          => api.post('/m365/access-reviews', data);
export const submitReview   = (id, data)      => api.patch(`/m365/access-reviews/${id}`, data);
