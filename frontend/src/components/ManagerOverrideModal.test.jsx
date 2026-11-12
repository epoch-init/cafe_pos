// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ManagerOverrideModal from './ManagerOverrideModal';
import api from '../lib/axios';
import toast from 'react-hot-toast';

// Mock dependencies
vi.mock('../lib/axios', () => ({
  default: {
    post: vi.fn()
  }
}));

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn()
  }
}));

describe('ManagerOverrideModal Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders nothing when isOpen is false', () => {
    const { container } = render(
      <ManagerOverrideModal isOpen={false} onClose={vi.fn()} onAuthorized={vi.fn()} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders keypad and action description when open', () => {
    render(
      <ManagerOverrideModal isOpen={true} onClose={vi.fn()} onAuthorized={vi.fn()} actionName="Voiding Sale #12" />
    );

    expect(screen.getByText('Manager Approval')).toBeInTheDocument();
    expect(screen.getByText(/Voiding Sale #12/)).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('C')).toBeInTheDocument();
  });

  it('accepts key clicks and auto-submits on 4 digits (Success)', async () => {
    api.post.mockResolvedValueOnce({ data: { status: 'success' } });

    const handleAuthorized = vi.fn();
    const handleClose = vi.fn();

    render(
      <ManagerOverrideModal isOpen={true} onClose={handleClose} onAuthorized={handleAuthorized} />
    );

    // Type PIN: 9, 9, 9, 9
    fireEvent.click(screen.getByText('9'));
    fireEvent.click(screen.getByText('9'));
    fireEvent.click(screen.getByText('9'));
    fireEvent.click(screen.getByText('9'));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('auth/verify-manager/', { pin: '9999' });
      expect(toast.success).toHaveBeenCalledWith('Manager Authorized');
      expect(handleAuthorized).toHaveBeenCalledTimes(1);
      expect(handleClose).toHaveBeenCalledTimes(1);
    });
  });

  it('handles invalid PIN with error toast and clears input', async () => {
    api.post.mockRejectedValueOnce(new Error('Unauthorized'));

    const handleAuthorized = vi.fn();

    render(
      <ManagerOverrideModal isOpen={true} onClose={vi.fn()} onAuthorized={handleAuthorized} />
    );

    // Type wrong PIN: 1, 2, 3, 4
    fireEvent.click(screen.getByText('1'));
    fireEvent.click(screen.getByText('2'));
    fireEvent.click(screen.getByText('3'));
    fireEvent.click(screen.getByText('4'));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('auth/verify-manager/', { pin: '1234' });
      expect(toast.error).toHaveBeenCalledWith('Invalid Manager PIN');
      expect(handleAuthorized).not.toHaveBeenCalled();
    });
  });

  it('handles Clear (C) button', () => {
    render(
      <ManagerOverrideModal isOpen={true} onClose={vi.fn()} onAuthorized={vi.fn()} />
    );

    fireEvent.click(screen.getByText('5'));
    fireEvent.click(screen.getByText('C'));

    // If we click 3 more digits, it should NOT trigger auto-submit because it was cleared
    fireEvent.click(screen.getByText('1'));
    fireEvent.click(screen.getByText('2'));
    fireEvent.click(screen.getByText('3'));

    expect(api.post).not.toHaveBeenCalled();
  });
});