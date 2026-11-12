import { create } from 'zustand';
import { jwtDecode } from 'jwt-decode';

const getInitialToken = () => {
  if (typeof localStorage !== 'undefined') {
    return localStorage.getItem('access_token') || null;
  }
  return null;
};

const useAuthStore = create((set) => ({
  user: null,
  token: getInitialToken(),
  isInitialized: false,

  login: (token) => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('access_token', token);
    }
    const decoded = jwtDecode(token);
    set({ token, user: { id: decoded.user_id, username: decoded.username, role: decoded.role }, isInitialized: true });
  },

  logout: () => {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('access_token');
      localStorage.removeItem('refresh_token');
    }
    set({ user: null, token: null, isInitialized: true });
  },

  initializeAuth: () => {
    const token = typeof localStorage !== 'undefined' ? localStorage.getItem('access_token') : null;
    if (token) {
      try {
        const decoded = jwtDecode(token);
        if (decoded.exp * 1000 < Date.now()) {
          if (typeof localStorage !== 'undefined') {
            localStorage.removeItem('access_token');
          }
          set({ user: null, token: null, isInitialized: true });
        } else {
          set({ token, user: { id: decoded.user_id, username: decoded.username, role: decoded.role }, isInitialized: true });
        }
      } catch (e) {
        set({ user: null, token: null, isInitialized: true });
      }
    } else {
      set({ isInitialized: true });
    }
  }
}));

export default useAuthStore;