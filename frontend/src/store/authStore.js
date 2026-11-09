import { create } from 'zustand';
import { jwtDecode } from 'jwt-decode';

const useAuthStore = create((set) => ({
  user: null,
  token: localStorage.getItem('access_token') || null,
  isInitialized: false, // <-- Added flag

  login: (token) => {
    localStorage.setItem('access_token', token);
    const decoded = jwtDecode(token);
    set({ token, user: { id: decoded.user_id, username: decoded.username, role: decoded.role }, isInitialized: true });
  },

  logout: () => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    set({ user: null, token: null, isInitialized: true });
  },

  initializeAuth: () => {
    const token = localStorage.getItem('access_token');
    if (token) {
      try {
        const decoded = jwtDecode(token);
        if (decoded.exp * 1000 < Date.now()) {
          localStorage.removeItem('access_token');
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