import axios from 'axios';

/**
 * Dynamically resolves the API base URL.
 * Automatically adapts when accessed from mobile devices on a local LAN network
 * (e.g., http://192.168.1.15:8000 or http://192.168.1.15:5173).
 */
const getBaseURL = () => {
  if (typeof window !== 'undefined' && window.location) {
    const hostname = window.location.hostname;
    const protocol = window.location.protocol;
    // When running Vite dev server on port 5173 or 3000, point to port 8000 on the same host IP
    if (window.location.port === '5173' || window.location.port === '3000') {
      return `${protocol}//${hostname}:8000/api/`;
    }
    // In production, standalone Nuitka binary, or standard LAN port access, use current origin
    return `${protocol}//${window.location.host}/api/`;
  }
  return 'http://127.0.0.1:8000/api/';
};

const api = axios.create({
  baseURL: getBaseURL(),
});

// Request interceptor: attach token only to protected endpoints
api.interceptors.request.use(
  (config) => {
    // Dynamically guarantee baseURL on every request
    if (!config.baseURL || config.baseURL.includes('127.0.0.1')) {
      config.baseURL = getBaseURL();
    }

    const url = config.url || '';
    const isPublicEndpoint = (
      url.includes('setup/initialize') ||
      url.includes('setup/status') ||
      url.includes('auth/login') ||
      url.includes('auth/pin-login') ||
      url.includes('auth/public-users') ||
      url.includes('auth/verify-manager')
    );

    const token = localStorage.getItem('access_token');
    if (token && !isPublicEndpoint) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor: auto-clear expired credentials on 401
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      const url = error.config?.url || '';
      if (!url.includes('auth/login') && !url.includes('auth/pin-login') && !url.includes('setup/')) {
        localStorage.removeItem('access_token');
        localStorage.removeItem('refresh_token');
      }
    }
    return Promise.reject(error);
  }
);

export default api;