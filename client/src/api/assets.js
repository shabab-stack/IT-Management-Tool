import { api } from './client.js';

export const list           = ()           => api.get('/assets');
export const getById        = (id)         => api.get(`/assets/${id}`);
export const costByLocation = ()           => api.get('/assets/report/by-location');
export const create         = (data)       => api.post('/assets', data);
export const update         = (id, data)   => api.patch(`/assets/${id}`, data);
export const assign         = (id, empId)  => api.patch(`/assets/${id}/assign`, { employeeId: empId });
export const retire         = (id)         => api.patch(`/assets/${id}/retire`);
export const bulkImport     = (rows)       => api.post('/assets/import', { rows });
