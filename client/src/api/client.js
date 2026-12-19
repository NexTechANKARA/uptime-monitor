import axios from 'axios';

const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api' });

// Attach the token to every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Expired token: log out and go to login (but not for a failed login itself)
api.interceptors.response.use((res) => res, (err) => {
  if (err.response?.status === 401 && !err.config.url.includes('/auth/')) {
    localStorage.clear();
    window.location.href = '/login';
  }
  return Promise.reject(err);
});

// One place that turns any API error into a readable sentence
export const errorMessage = (err) =>
  err.response?.data?.errors?.[0]?.message ||
  err.response?.data?.message ||
  'Network error: is the API running?';

export default api;
