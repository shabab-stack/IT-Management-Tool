import { api } from './client.js';

export const list       = ()              => api.get('/tickets');
export const getById    = (id)            => api.get(`/tickets/${id}`);
export const messages   = (id)            => api.get(`/tickets/${id}/messages`);
export const create     = (data)          => api.post('/tickets', data);
export const update     = (id, data)      => api.patch(`/tickets/${id}`, data);
export const addMessage = (id, data)      => api.post(`/tickets/${id}/messages`, data);
