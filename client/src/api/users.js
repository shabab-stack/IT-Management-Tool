import { api } from './client.js';

export const list         = ()           => api.get('/auth/users');
export const listITStaff  = ()           => api.get('/auth/it-staff');
export const create       = (data)       => api.post('/auth/users', data);
export const update       = (id, data)   => api.patch(`/auth/users/${id}`, data);
export const unlock       = (id)         => api.patch(`/auth/users/${id}/unlock`);
export const deactivate   = (id)         => api.delete(`/auth/users/${id}`);
