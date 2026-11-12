import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock jwt-decode
vi.mock('jwt-decode', () => ({
  jwtDecode: vi.fn()
}));

import { jwtDecode } from 'jwt-decode';
import useAuthStore from './authStore';

describe('useAuthStore', () => {
  // Capture initial state including the action methods (login, logout, initializeAuth)
  const initialStoreState = useAuthStore.getState();

  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    // Reset state while preserving store action methods
    useAuthStore.setState(initialStoreState, true);
  });

  it('initializes with default unauthenticated state', () => {
    const state = useAuthStore.getState();
    expect(state.user).toBeNull();
    expect(state.token).toBeNull();
    expect(state.isInitialized).toBe(false);
  });

  it('logs in successfully and populates user info', () => {
    const mockToken = 'mock.jwt.token';
    jwtDecode.mockReturnValue({
      user_id: 42,
      username: 'habibi_bartender',
      role: 'bartender',
      exp: Math.floor(Date.now() / 1000) + 3600
    });

    useAuthStore.getState().login(mockToken);

    const state = useAuthStore.getState();
    expect(localStorage.getItem('access_token')).toBe(mockToken);
    expect(state.token).toBe(mockToken);
    expect(state.user).toEqual({
      id: 42,
      username: 'habibi_bartender',
      role: 'bartender'
    });
    expect(state.isInitialized).toBe(true);
  });

  it('logs out and wipes tokens and user state', () => {
    useAuthStore.setState({ user: { id: 1 }, token: 'xyz', isInitialized: true });

    useAuthStore.getState().logout();

    const state = useAuthStore.getState();
    expect(localStorage.getItem('access_token')).toBeNull();
    expect(state.user).toBeNull();
    expect(state.token).toBeNull();
    expect(state.isInitialized).toBe(true);
  });

  it('initializeAuth handles valid stored token', () => {
    localStorage.setItem('access_token', 'saved.valid.token');
    jwtDecode.mockReturnValue({
      user_id: 10,
      username: 'manager_mary',
      role: 'admin',
      exp: Math.floor(Date.now() / 1000) + 7200
    });

    useAuthStore.getState().initializeAuth();

    const state = useAuthStore.getState();
    expect(state.token).toBe('saved.valid.token');
    expect(state.user?.username).toBe('manager_mary');
    expect(state.isInitialized).toBe(true);
  });

  it('initializeAuth clears expired stored token', () => {
    localStorage.setItem('access_token', 'saved.expired.token');
    jwtDecode.mockReturnValue({
      user_id: 10,
      username: 'manager_mary',
      role: 'admin',
      exp: Math.floor(Date.now() / 1000) - 60
    });

    useAuthStore.getState().initializeAuth();

    const state = useAuthStore.getState();
    expect(localStorage.getItem('access_token')).toBeNull();
    expect(state.token).toBeNull();
    expect(state.user).toBeNull();
    expect(state.isInitialized).toBe(true);
  });

  it('initializeAuth handles missing token by marking initialized', () => {
    useAuthStore.getState().initializeAuth();

    const state = useAuthStore.getState();
    expect(state.token).toBeNull();
    expect(state.user).toBeNull();
    expect(state.isInitialized).toBe(true);
  });
});