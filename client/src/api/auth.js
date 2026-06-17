import { api } from './client.js';

export const login      = (email, password) => api.post('/auth/login', { email, password });
export const register   = (data)            => api.post('/auth/register', data);
export const logout     = ()                => api.post('/auth/logout');
export const refresh    = ()                => api.post('/auth/refresh');
export const me         = ()                => api.get('/auth/me');
export const listITStaff = ()               => api.get('/auth/it-staff');
export const createUser = (data)            => api.post('/auth/users', data);
export const unlockUser = (id)              => api.patch(`/auth/users/${id}/unlock`);
export const inviteEmployee  = (employeeId)  => api.post('/auth/invite', { employeeId });
export const setPassword     = (token, password) => api.post('/auth/set-password', { token, password });
export const forgotPassword  = (email)           => api.post('/auth/forgot-password', { email });
export const resetPassword   = (token, password) => api.post('/auth/set-password', { token, password });
