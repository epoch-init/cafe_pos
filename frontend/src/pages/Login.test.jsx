// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import Login from './Login';
import api from '../lib/axios';
import useAuthStore from '../store/authStore';
import toast from 'react-hot-toast';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
}));

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('../lib/axios', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

describe('Login Page (Atmospheric Redesign)', () => {
  const mockUsers = [
    { id: 1, username: 'admin_boss', role: 'admin' },
    { id: 2, username: 'bartender_bob', role: 'bartender' },
    { id: 3, username: 'server_sally', role: 'server' },
    { id: 4, username: 'cashier_charlie', role: 'cashier' },
    { id: 5, username: 'manager_mary', role: 'manager' },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    useAuthStore.setState({ user: null, token: null, isInitialized: true });
    api.get.mockResolvedValue({ data: mockUsers });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('fetches and renders staff cards and system status bar on mount', async () => {
    render(<Login />);

    expect(screen.getByText(/BAR LODI/i)).toBeInTheDocument();
    expect(screen.getByText(/ASMARA • OFFLINE TERMINAL/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith('auth/public-users/');
      expect(screen.getByText('admin_boss')).toBeInTheDocument();
      expect(screen.getByText('bartender_bob')).toBeInTheDocument();
      expect(screen.getByText('server_sally')).toBeInTheDocument();
    });
  });

  it('filters staff profiles when typing into the search input', async () => {
    render(<Login />);

    await waitFor(() => screen.getByText('admin_boss'));

    const searchInput = screen.getByPlaceholderText(/Find staff.../i);
    fireEvent.change(searchInput, { target: { value: 'bartender' } });

    expect(screen.getByText('bartender_bob')).toBeInTheDocument();
    expect(screen.queryByText('admin_boss')).not.toBeInTheDocument();
  });

  it('selecting a staff card opens the PIN pad overlay', async () => {
    render(<Login />);

    await waitFor(() => screen.getByText('bartender_bob'));
    fireEvent.click(screen.getByText('bartender_bob'));

    expect(screen.getByText('BB')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '1' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'CLR' })).toBeInTheDocument();
  });

  it('clicking the back arrow returns to the staff grid', async () => {
    render(<Login />);

    await waitFor(() => screen.getByText('bartender_bob'));
    fireEvent.click(screen.getByText('bartender_bob'));

    const backBtn = screen.getByTitle('Change Account');
    fireEvent.click(backBtn);

    expect(screen.getByText('Staff Sign In')).toBeInTheDocument();
  });

  it('enters digits via virtual keypad and auto-submits on 4 digits (Success)', async () => {
    api.post.mockResolvedValueOnce({
      data: { access: 'valid_access_jwt', refresh: 'valid_refresh_jwt' }
    });

    render(<Login />);

    await waitFor(() => screen.getByText('bartender_bob'));
    fireEvent.click(screen.getByText('bartender_bob'));

    // Press: 1, 2, 3, 4
    fireEvent.click(screen.getByRole('button', { name: '1' }));
    fireEvent.click(screen.getByRole('button', { name: '2' }));
    fireEvent.click(screen.getByRole('button', { name: '3' }));
    fireEvent.click(screen.getByRole('button', { name: '4' }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('auth/pin-login/', {
        user_id: 2,
        pin: '1234'
      });
      expect(toast.success).toHaveBeenCalledWith('Welcome back, bartender_bob!');
      expect(mockNavigate).toHaveBeenCalledWith('/');
    });
  });

  it('handles invalid PIN with error toast and clears PIN', async () => {
    api.post.mockRejectedValueOnce(new Error('Invalid PIN'));

    render(<Login />);

    await waitFor(() => screen.getByText('bartender_bob'));
    fireEvent.click(screen.getByText('bartender_bob'));

    // Press wrong digits: 9, 9, 9, 9
    fireEvent.click(screen.getByRole('button', { name: '9' }));
    fireEvent.click(screen.getByRole('button', { name: '9' }));
    fireEvent.click(screen.getByRole('button', { name: '9' }));
    fireEvent.click(screen.getByRole('button', { name: '9' }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('auth/pin-login/', {
        user_id: 2,
        pin: '9999'
      });
      expect(toast.error).toHaveBeenCalledWith('Invalid Security PIN');
    });
  });

  it('accepts physical keyboard inputs (0-9, Backspace, Escape)', async () => {
    render(<Login />);

    await waitFor(() => screen.getByText('bartender_bob'));
    fireEvent.click(screen.getByText('bartender_bob'));

    // Keydown physical digits
    fireEvent.keyDown(window, { key: '5' });
    fireEvent.keyDown(window, { key: '6' });

    // Keydown Backspace
    fireEvent.keyDown(window, { key: 'Backspace' });

    // Keydown Escape (closes overlay)
    fireEvent.keyDown(window, { key: 'Escape' });

    expect(screen.getByText('Staff Sign In')).toBeInTheDocument();
  });
});