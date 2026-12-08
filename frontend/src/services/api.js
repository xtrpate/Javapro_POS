import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1',
  timeout: 5000,
  withCredentials: true,
  headers: { Accept: 'application/json' },
});

let csrfToken = null;
api.interceptors.request.use((config) => {
  if (csrfToken && !['get', 'head', 'options'].includes((config.method || 'get').toLowerCase()))
    config.headers['X-CSRF-Token'] = csrfToken;
  return config;
});
export function setCsrfToken(token) {
  csrfToken = token || null;
}

export default api;
