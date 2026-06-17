import { api } from './client.js';

export const list         = ()           => api.get('/auth/users');
export const listITStaff  = ()           => api.get('/auth/it-staff');
export const create       = (data)       => api.post('/auth/users', data);
export const promoteStaff  = (data)       => api.post('/auth/staff', data);   // promote an existing employee to IT staff
export const update       = (id, data)   => api.patch(`/auth/users/${id}`, data);
export const unlock       = (id)         => api.patch(`/auth/users/${id}/unlock`);
export const deactivate   = (id)         => api.delete(`/auth/users/${id}`);
