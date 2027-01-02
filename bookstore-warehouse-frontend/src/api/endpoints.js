import apiClient from './client';

export const authApi = {
  login: (payload) => apiClient.post('/auth/login', payload).then((r) => r.data.data),
  logout: (refreshToken, accessToken) =>
    apiClient
      .post(
        '/auth/logout',
        refreshToken ? { refreshToken } : {},
        accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : undefined
      )
      .then((r) => r.data),
  me: () => apiClient.get('/auth/me').then((r) => r.data.data),
};

export const booksApi = {
  list: (params) => apiClient.get('/books', { params }).then((r) => r.data.data),
  get: (id) => apiClient.get(`/books/${id}`).then((r) => r.data.data),
  lookup: (isbn) => apiClient.get('/books/lookup', { params: { isbn } }).then((r) => r.data.data),
  create: (payload) => apiClient.post('/books', payload).then((r) => r.data.data),
  update: (id, payload) => apiClient.put(`/books/${id}`, payload).then((r) => r.data.data),
  updateLocation: (id, shelfLocation) =>
    apiClient.patch(`/books/${id}/location`, { shelfLocation }).then((r) => r.data.data),
  softDelete: (id) => apiClient.delete(`/books/${id}`).then((r) => r.data),
  logs: (id, params) => apiClient.get(`/books/${id}/logs`, { params }).then((r) => r.data.data),
};

export const categoriesApi = {
  list: () => apiClient.get('/categories').then((r) => r.data.data),
  create: (payload) => apiClient.post('/categories', payload).then((r) => r.data.data),
  update: (id, payload) => apiClient.put(`/categories/${id}`, payload).then((r) => r.data.data),
  remove: (id) => apiClient.delete(`/categories/${id}`).then((r) => r.data),
};

export const suppliersApi = {
  list: () => apiClient.get('/suppliers').then((r) => r.data.data),
  create: (payload) => apiClient.post('/suppliers', payload).then((r) => r.data.data),
  update: (id, payload) => apiClient.put(`/suppliers/${id}`, payload).then((r) => r.data.data),
  remove: (id) => apiClient.delete(`/suppliers/${id}`).then((r) => r.data),
};

export const transactionsApi = {
  list: (params) => apiClient.get('/transactions', { params }).then((r) => r.data.data),
  approvalSummary: () => apiClient.get('/transactions/approval-summary').then((r) => r.data.data),
  myDecisions: (size = 20) => apiClient.get('/transactions/my-decisions', { params: { size } }).then((r) => r.data.data),
  detail: (id) => apiClient.get(`/transactions/${id}`).then((r) => r.data.data),
  create: (payload) => apiClient.post('/transactions', payload).then((r) => r.data.data),
  approve: (id) => apiClient.put(`/transactions/${id}/approve`).then((r) => r.data.data),
  cancel: (id, rejectionReason) =>
    apiClient
      .put(`/transactions/${id}/cancel`, { rejectionReason })
      .then((r) => r.data.data),
};

export const reportsApi = {
  dashboard: (days = 14) => apiClient.get('/reports/dashboard', { params: { days } }).then((r) => r.data.data),
  lowStock: () => apiClient.get('/reports/low-stock').then((r) => r.data.data),
  slowMoving: (days = 30) => apiClient.get('/reports/slow-moving', { params: { days } }).then((r) => r.data.data),
  valuation: () => apiClient.get('/reports/valuation').then((r) => r.data.data),
  logs: (params) => apiClient.get('/reports/logs', { params }).then((r) => r.data.data),
};

export const usersApi = {
  list: (params) => apiClient.get('/users', { params }).then((r) => r.data.data),
  create: (payload) => apiClient.post('/users', payload).then((r) => r.data.data),
  update: (id, payload) => apiClient.put(`/users/${id}`, payload).then((r) => r.data.data),
  toggleStatus: (id, active) => apiClient.patch(`/users/${id}/status`, { active }).then((r) => r.data.data),
};
