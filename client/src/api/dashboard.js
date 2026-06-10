import { api } from './client.js';

export const kpis           = ()       => api.get('/dashboard/kpis');
export const csvExport      = (module) => api.get(`/dashboard/export/${module}`);
export const getBadgeCounts = ()       => api.get('/dashboard/badge-counts');
