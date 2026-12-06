import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1',
  timeout: 5000,
  headers: { Accept: 'application/json' },
});

export default api;
