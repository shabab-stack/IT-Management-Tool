import { api } from './client.js';

export const list    = ()           => api.get('/equipment-requests');
export const review  = (id, data)   => api.patch(`/equipment-requests/${id}`, data);
export const forward = (id, data)   => api.post(`/equipment-requests/${id}/forward`, data);
