import { api } from './client.js';

export const getMatrix = ()                          => api.get('/access-control');
export const toggle    = (employee_id, tool_id)      => api.post('/access-control/toggle', { employee_id, tool_id });
