import { create } from 'zustand';
import { jwtDecode } from 'jwt-decode';
import useCartStore from './cartStore';

const getInitialToken = () => {
  if (typeof localStorage !== 'undefined') {
    return localStorage.getItem('access_token') || null;
  }
  return null;
};

const extractUserData = (decoded) => {
  if (!decoded) return null;
  const isSuper = decoded.is_superuser === true || decoded.role === 'superadmin';
  const role = isSuper ? 'superadmin' : (decoded.role || 'cashier');
  return {
    id: decoded.user_id,
    username: decoded.username,
    role,
    is_superuser: isSuper
  };
};

// Synchronously restore user state on initial page load / refresh
const getInitialAuthState = () => {
  const token = getInitialToken();
  if (!token) {
    return { token: null, user: null, isInitialized: true };
  }

  try {
    const decoded = jwtDecode(token);
    // If expired, clear and return null
    if (decoded.exp && decoded.exp * 1000 < Date.now()) {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem('access_token');
        localStorage.removeItem('refresh_token');
      }
      return { token: null, user: null, isInitialized: true };
    }
    return { token, user: extractUserData(decoded), isInitialized: true };
  } catch (e) {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('access_token');
      localStorage.removeItem('refresh_token');
    }
    return { token: null, user: null, isInitialized: true };
  }
};

const initialAuth = getInitialAuthState();

const useAuthStore = create((set) => ({
  user: initialAuth.user,
  token: initialAuth.token,
  isInitialized: initialAuth.isInitialized,

  login: (token) => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('access_token', token);
    }
    const decoded = jwtDecode(token);

    // Clear any abandoned cart from previous staff sessions
    useCartStore.getState().clearCart();

    set({
      token,
      user: extractUserData(decoded),
      isInitialized: true
    });
  },

  logout: () => {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('access_token');
      localStorage.removeItem('refresh_token');
    }

    useCartStore.getState().clearCart();
    set({ user: null, token: null, isInitialized: true });
  },

  initializeAuth: () => {
    const token = typeof localStorage !== 'undefined' ? localStorage.getItem('access_token') : null;
    if (token) {
      try {
        const decoded = jwtDecode(token);
        if (decoded.exp && decoded.exp * 1000 < Date.now()) {
          if (typeof localStorage !== 'undefined') {
            localStorage.removeItem('access_token');
            localStorage.removeItem('refresh_token');
          }
          set({ user: null, token: null, isInitialized: true });
        } else {
          set({
            token,
            user: extractUserData(decoded),
            isInitialized: true
          });
        }
      } catch (e) {
        if (typeof localStorage !== 'undefined') {
          localStorage.removeItem('access_token');
          localStorage.removeItem('refresh_token');
        }
        set({ user: null, token: null, isInitialized: true });
      }
    } else {
      set({ user: null, token: null, isInitialized: true });
    }
  }
}));

export default useAuthStore;