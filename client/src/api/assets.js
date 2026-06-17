import { api } from './client.js';

export const list           = ()           => api.get('/assets');
export const getById        = (id)         => api.get(`/assets/${id}`);
export const history         = (id)         => api.get(`/assets/${id}/history`);
export const costByLocation = ()           => api.get('/assets/report/by-location');
export const create         = (data)       => api.post('/assets', data);
export const update         = (id, data)   => api.patch(`/assets/${id}`, data);
export const assign         = (id, empId)  => api.patch(`/assets/${id}/assign`, { employeeId: empId });
export const unassign       = (id)         => api.patch(`/assets/${id}/unassign`);
export const retire         = (id)         => api.patch(`/assets/${id}/retire`);
export const restore        = (id)         => api.patch(`/assets/${id}/restore`);
export const repair         = (id)         => api.patch(`/assets/${id}/repair`);
export const returnFromRepair = (id)       => api.patch(`/assets/${id}/repair/return`);
export const bulkImport     = (rows)       => api.post('/assets/import', { rows });
