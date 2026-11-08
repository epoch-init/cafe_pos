import { create } from 'zustand';
import { jwtDecode } from 'jwt-decode';

const useAuthStore = create((set) => ({
  user: null,
  token: localStorage.getItem('access_token') || null,

  login: (token) => {
    localStorage.setItem('access_token', token);
    const decoded = jwtDecode(token);
    set({ token, user: { id: decoded.user_id, username: decoded.username, role: decoded.role } });
  },

  logout: () => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    set({ user: null, token: null });
  },

  initializeAuth: () => {
    const token = localStorage.getItem('access_token');
    if (token) {
      try {
        const decoded = jwtDecode(token);
        // Basic check if token is expired
        if (decoded.exp * 1000 < Date.now()) {
          localStorage.removeItem('access_token');
          set({ user: null, token: null });
        } else {
          set({ token, user: { id: decoded.user_id, username: decoded.username, role: decoded.role } });
        }
      } catch (e) {
        set({ user: null, token: null });
      }
    }
  }
}));

export default useAuthStore;