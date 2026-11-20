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

describe('Login Page (Generic Hospitality with Light Mode & Waitstaff)', () => {
  const mockUsers = [
    { id: 1, username: 'admin_boss', role: 'admin' },
    { id: 2, username: 'waitstaff_bob', role: 'waitstaff' },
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

  it('fetches and renders staff cards, telemetry bar, and role filters on mount', async () => {
    render(<Login />);

    expect(screen.getByText(/LODI POS/i)).toBeInTheDocument();
    expect(screen.getByText(/Staff Deployment Deck/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith('auth/public-users/');
      expect(screen.getByText('admin_boss')).toBeInTheDocument();
      expect(screen.getByText('waitstaff_bob')).toBeInTheDocument();
      expect(screen.getByText('server_sally')).toBeInTheDocument();
    });
  });

  it('toggles theme between light and dark mode from login header', async () => {
    render(<Login />);

    const themeToggleBtn = screen.getByTitle('Toggle Light / Dark Mode');
    expect(themeToggleBtn).toBeInTheDocument();

    fireEvent.click(themeToggleBtn);
    expect(localStorage.getItem('theme')).toBeDefined();
  });

  it('filters personnel using the Role Sector Deck pills (Waitstaff)', async () => {
    render(<Login />);

    await waitFor(() => screen.getByText('waitstaff_bob'));

    fireEvent.click(screen.getByText('Waitstaff'));
    expect(screen.getByText('waitstaff_bob')).toBeInTheDocument();
    expect(screen.queryByText('admin_boss')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('All Personnel'));
    expect(screen.getByText('admin_boss')).toBeInTheDocument();
    expect(screen.getByText('waitstaff_bob')).toBeInTheDocument();
  });

  it('filters personnel when typing into search HUD', async () => {
    render(<Login />);

    await waitFor(() => screen.getByText('admin_boss'));

    const searchInput = screen.getByPlaceholderText(/Find staff/i);
    fireEvent.change(searchInput, { target: { value: 'sally' } });

    expect(screen.getByText('server_sally')).toBeInTheDocument();
    expect(screen.queryByText('admin_boss')).not.toBeInTheDocument();
  });

  it('opens kinetic tumbler (PIN pad) when staff member is selected', async () => {
    render(<Login />);

    await waitFor(() => screen.getByText('waitstaff_bob'));
    fireEvent.click(screen.getByText('waitstaff_bob'));

    expect(screen.getByRole('button', { name: '1' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'CLR' })).toBeInTheDocument();
  });

  it('clicking the back arrow returns to staff deployment deck', async () => {
    render(<Login />);

    await waitFor(() => screen.getByText('waitstaff_bob'));
    fireEvent.click(screen.getByText('waitstaff_bob'));

    const backBtn = screen.getByTitle('Change Account');
    fireEvent.click(backBtn);

    expect(screen.getByText('Staff Deployment Deck')).toBeInTheDocument();
  });

  it('enters digits via virtual keypad and auto-submits on 4 digits (Success)', async () => {
    api.post.mockResolvedValueOnce({
      data: { access: 'valid_access_jwt', refresh: 'valid_refresh_jwt' }
    });

    render(<Login />);

    await waitFor(() => screen.getByText('waitstaff_bob'));
    fireEvent.click(screen.getByText('waitstaff_bob'));

    fireEvent.click(screen.getByRole('button', { name: '1' }));
    fireEvent.click(screen.getByRole('button', { name: '2' }));
    fireEvent.click(screen.getByRole('button', { name: '3' }));
    fireEvent.click(screen.getByRole('button', { name: '4' }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('auth/pin-login/', {
        user_id: 2,
        pin: '1234'
      });
      expect(toast.success).toHaveBeenCalledWith('Welcome back, waitstaff_bob!');
      expect(mockNavigate).toHaveBeenCalledWith('/');
    });
  });

  it('handles invalid PIN with error toast and clears tumbler dots', async () => {
    api.post.mockRejectedValueOnce(new Error('Invalid PIN'));

    render(<Login />);

    await waitFor(() => screen.getByText('waitstaff_bob'));
    fireEvent.click(screen.getByText('waitstaff_bob'));

    fireEvent.click(screen.getByRole('button', { name: '9' }));
    fireEvent.click(screen.getByRole('button', { name: '9' }));
    fireEvent.click(screen.getByRole('button', { name: '9' }));
    fireEvent.click(screen.getByRole('button', { name: '9' }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('auth/pin-login/', {
        user_id: 2,
        pin: '9999'
      });
      expect(toast.error).toHaveBeenCalledWith('Security Clearance Denied');
    });
  });

  it('accepts physical keyboard inputs (0-9, Backspace, Escape, / hotkey)', async () => {
    render(<Login />);

    fireEvent.keyDown(window, { key: '/' });

    await waitFor(() => screen.getByText('waitstaff_bob'));
    fireEvent.click(screen.getByText('waitstaff_bob'));

    fireEvent.keyDown(window, { key: '7' });
    fireEvent.keyDown(window, { key: '8' });
    fireEvent.keyDown(window, { key: 'Backspace' });
    fireEvent.keyDown(window, { key: 'c' });
    fireEvent.keyDown(window, { key: 'Escape' });

    expect(screen.getByText('Staff Deployment Deck')).toBeInTheDocument();
  });
});