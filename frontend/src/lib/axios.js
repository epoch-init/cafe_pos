import axios from 'axios';

const api = axios.create({
  baseURL: 'http://127.0.0.1:8000/api/', // Django local server URL
});

// Request interceptor: attach token only to protected endpoints
api.interceptors.request.use(
  (config) => {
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
    // If calling a public endpoint, do not send stale tokens that could trigger 401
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
      // Don't wipe during login attempts; wipe only if an active session expired
      if (!url.includes('auth/login') && !url.includes('auth/pin-login') && !url.includes('setup/')) {
        localStorage.removeItem('access_token');
        localStorage.removeItem('refresh_token');
      }
    }
    return Promise.reject(error);
  }
);

export default api;