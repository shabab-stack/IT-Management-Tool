import { api } from './client.js';

export const login      = (email, password) => api.post('/auth/login', { email, password });
export const logout     = ()                => api.post('/auth/logout');
export const refresh    = ()                => api.post('/auth/refresh');
export const me         = ()                => api.get('/auth/me');
export const createUser = (data)            => api.post('/auth/users', data);
export const unlockUser = (id)              => api.patch(`/auth/users/${id}/unlock`);
