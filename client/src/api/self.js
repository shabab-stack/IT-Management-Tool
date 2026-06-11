import { api } from './client.js';

export const getPortal      = ()          => api.get('/me/portal');
export const getBadgeCounts = ()          => api.get('/me/badge-counts');
export const getNotifications = ()         => api.get('/me/notifications');
export const createTicket    = (data)      => api.post('/me/tickets', data);
export const getTicketThread = (id)        => api.get(`/me/tickets/${id}/thread`);
export const replyTicket     = (id, body)  => api.post(`/me/tickets/${id}/messages`, { body });
export const getMyRequests       = ()           => api.get('/me/requests');
export const getPendingApprovals = ()           => api.get('/me/pending-approvals');
export const managerDecide       = (id, data)   => api.patch(`/me/equipment-requests/${id}/decide`, data);
export const requestItem     = (data)       => api.post('/me/requests', data);
export const reportDevice    = (id, data)  => api.post(`/me/assets/${id}/report`, data);
export const acknowledgeAsset = (id)       => api.post(`/me/assets/${id}/acknowledge`);
export const updateProfile      = (data) => api.patch('/me/profile', data);
export const updateUser         = (data) => api.patch('/me/user', data);
export const changePassword     = (data) => api.post('/me/change-password', data);
export const getStaffProfile    = ()     => api.get('/me/staff-profile');
export const updateStaffProfile = (data) => api.patch('/me/staff-profile', data);
