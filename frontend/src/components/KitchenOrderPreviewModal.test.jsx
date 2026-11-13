// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import KitchenOrderPreviewModal from './KitchenOrderPreviewModal';

describe('KitchenOrderPreviewModal Component', () => {
  const mockItems = [
    { key: '1-0', receipt_name: 'Cocktail', qty: 2, price: 75.00 },
    { key: '2-0', receipt_name: 'Burger', qty: 1, price: 120.00 }
  ];

  it('renders nothing when isOpen is false', () => {
    const { container } = render(
      <KitchenOrderPreviewModal isOpen={false} onClose={vi.fn()} onConfirmSend={vi.fn()} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders server ticket with table name, items, and round total when open', () => {
    render(
      <KitchenOrderPreviewModal
        isOpen={true}
        onClose={vi.fn()}
        onConfirmSend={vi.fn()}
        items={mockItems}
        tableName="Table 7"
        serverName="waiter_will"
        total={270}
      />
    );

    expect(screen.getByText('Kitchen & Server Tickets')).toBeInTheDocument();
    expect(screen.getByText('Table 7')).toBeInTheDocument();
    expect(screen.getByText(/waiter_will/)).toBeInTheDocument();
    expect(screen.getByText(/Cocktail/)).toBeInTheDocument();
    expect(screen.getByText(/Burger/)).toBeInTheDocument();
    expect(screen.getByText('$270.00 Nfk')).toBeInTheDocument();
  });

  it('calls onClose when Back is clicked', () => {
    const handleClose = vi.fn();
    render(
      <KitchenOrderPreviewModal isOpen={true} onClose={handleClose} onConfirmSend={vi.fn()} />
    );

    fireEvent.click(screen.getByRole('button', { name: /Back/i }));
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it('calls onConfirmSend when Print & Send Order is clicked', () => {
    const handleSend = vi.fn();
    render(
      <KitchenOrderPreviewModal isOpen={true} onClose={vi.fn()} onConfirmSend={handleSend} />
    );

    fireEvent.click(screen.getByRole('button', { name: /Print & Send Order/i }));
    expect(handleSend).toHaveBeenCalledTimes(1);
  });
});