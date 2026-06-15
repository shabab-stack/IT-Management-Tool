import { api } from './client.js';

export const list           = ()        => api.get('/employees');
export const listOffboarded  = ()        => api.get('/employees?offboarded=true');
export const getById     = (id)         => api.get(`/employees/${id}`);
export const history     = (id)         => api.get(`/employees/${id}/history`);
export const create      = (data)       => api.post('/employees', data);
export const update      = (id, data)   => api.patch(`/employees/${id}`, data);
export const remove      = (id)         => api.delete(`/employees/${id}`);
export const bulkImport  = (rows)       => api.post('/employees/import', { rows });
