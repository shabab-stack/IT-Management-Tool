import { api } from './client.js';

export const list       = ()              => api.get('/tools');
export const getById    = (id)            => api.get(`/tools/${id}`);
export const create     = (data)          => api.post('/tools', data);
export const update     = (id, data)      => api.patch(`/tools/${id}`, data);
export const deprecate  = (id)            => api.patch(`/tools/${id}/deprecate`);
export const remove     = (id)            => api.delete(`/tools/${id}`);
export const assignUser = (id, empId)     => api.post(`/tools/${id}/assign`, { employeeId: empId });
export const revokeUser = (id, empId)     => api.delete(`/tools/${id}/assign/${empId}`);
