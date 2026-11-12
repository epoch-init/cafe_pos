// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import Tables from './Tables';
import api from '../lib/axios';
import useAuthStore from '../store/authStore';
import toast from 'react-hot-toast';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k) => k }),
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

describe('Tables Page Component', () => {
  const mockTables = [
    { id: 1, name: '1', status: 'free', running_total: '0.00', opener_username: null },
    { id: 2, name: '2', status: 'occupied', running_total: '350.00', opener_username: 'cashier_bob' },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      user: { id: 10, username: 'cashier_bob', role: 'cashier' },
      token: 'valid.token',
      isInitialized: true,
    });
    api.get.mockResolvedValue({ data: mockTables });
  });

  it('fetches and renders tables and quick walk-in option', async () => {
    render(<Tables />);

    // Use regex to match across <br/>
    expect(screen.getByText(/Quick/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith('tables/');
      expect(screen.getByText('1')).toBeInTheDocument();
      expect(screen.getByText('2')).toBeInTheDocument();
      expect(screen.getByText('Free')).toBeInTheDocument();
      expect(screen.getByText(/350\.00\s*Nfk/)).toBeInTheDocument();
    });
  });

  it('clicking quick walk-in navigates to POS directly', async () => {
    render(<Tables />);
    fireEvent.click(screen.getByText(/Quick/i));
    expect(mockNavigate).toHaveBeenCalledWith('/');
  });

  it('clicking a free table navigates to POS with table_id parameter', async () => {
    render(<Tables />);

    await waitFor(() => screen.getByText('1'));
    fireEvent.click(screen.getByText('1'));

    expect(mockNavigate).toHaveBeenCalledWith('/?table_id=1');
  });

  it('clicking an occupied table opens detail modal', async () => {
    render(<Tables />);

    await waitFor(() => screen.getByText('2'));
    fireEvent.click(screen.getByText('2'));

    expect(screen.getByText('Table 2')).toBeInTheDocument();
    expect(screen.getByText('cashier_bob')).toBeInTheDocument();

    // There are 2 instances (on the table card in background and in the modal)
    expect(screen.getAllByText(/350\.00\s*Nfk/)).toHaveLength(2);
  });

  it('allows the opener to add items to the order', async () => {
    render(<Tables />);

    await waitFor(() => screen.getByText('2'));
    fireEvent.click(screen.getByText('2'));

    const addBtn = screen.getByRole('button', { name: /Add/i });
    expect(addBtn).not.toBeDisabled();

    fireEvent.click(addBtn);
    expect(mockNavigate).toHaveBeenCalledWith('/?table_id=2');
  });

  it('blocks non-opener non-admin from modifying tab', async () => {
    useAuthStore.setState({
      user: { id: 99, username: 'server_sally', role: 'server' },
    });

    render(<Tables />);

    await waitFor(() => screen.getByText('2'));
    fireEvent.click(screen.getByText('2'));

    expect(screen.getByText(/Permission Denied/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Close & Pay/i })).toBeDisabled();
  });

  it('closes an occupied table when close button is clicked', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    api.post.mockResolvedValueOnce({ data: { status: 'success' } });

    render(<Tables />);

    await waitFor(() => screen.getByText('2'));
    fireEvent.click(screen.getByText('2'));

    const closeBtn = screen.getByRole('button', { name: /Close & Pay/i });
    fireEvent.click(closeBtn);

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('tables/2/close_table/');
      expect(toast.success).toHaveBeenCalledWith('Table 2 closed successfully!');
    });
  });
});