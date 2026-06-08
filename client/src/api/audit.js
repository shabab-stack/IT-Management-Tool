import { api } from './client.js';

export const list = (params = {}) => {
  const qs = new URLSearchParams(params).toString();
  return api.get(`/audit${qs ? `?${qs}` : ''}`);
};
