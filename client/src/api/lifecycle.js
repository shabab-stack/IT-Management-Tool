import { api } from './client.js';

export const listEvents = ()     => api.get('/lifecycle/events');
export const onboard    = (data) => api.post('/lifecycle/onboard', data);
export const offboard   = (data) => api.post('/lifecycle/offboard', data);
