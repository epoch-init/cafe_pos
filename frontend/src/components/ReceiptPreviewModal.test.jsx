// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ReceiptPreviewModal from './ReceiptPreviewModal';

describe('ReceiptPreviewModal Component', () => {
  const mockItems = [
    { key: '1-0', receipt_name: 'Asmara Beer', qty: 2, price: 50.00 },
    { key: '2-1', receipt_name: 'Gin (Double)', qty: 1, price: 80.00 }
  ];

  it('renders nothing when isOpen is false', () => {
    const { container } = render(
      <ReceiptPreviewModal isOpen={false} onClose={vi.fn()} onConfirmPrint={vi.fn()} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders receipt preview with items, server, and totals when isOpen is true', () => {
    render(
      <ReceiptPreviewModal
        isOpen={true}
        onClose={vi.fn()}
        onConfirmPrint={vi.fn()}
        items={mockItems}
        subtotal={180}
        tax={27}
        total={207}
        tableName="Table 4"
        serverName="bartender_bob"
      />
    );

    expect(screen.getByText('Receipt Preview')).toBeInTheDocument();
    expect(screen.getByText('BAR LODI')).toBeInTheDocument();
    expect(screen.getByText('bartender_bob')).toBeInTheDocument();
    expect(screen.getByText('Table 4')).toBeInTheDocument();
    expect(screen.getByText('Asmara Beer')).toBeInTheDocument();
    expect(screen.getByText('Gin (Double)')).toBeInTheDocument();
    expect(screen.getByText('$207.00 Nfk')).toBeInTheDocument();
  });

  it('calls onClose when Back button is clicked', () => {
    const handleClose = vi.fn();
    render(
      <ReceiptPreviewModal isOpen={true} onClose={handleClose} onConfirmPrint={vi.fn()} />
    );

    fireEvent.click(screen.getByRole('button', { name: /Back/i }));
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it('calls onConfirmPrint when Print & Pay button is clicked', () => {
    const handleConfirm = vi.fn();
    render(
      <ReceiptPreviewModal isOpen={true} onClose={vi.fn()} onConfirmPrint={handleConfirm} />
    );

    fireEvent.click(screen.getByRole('button', { name: /Print & Pay/i }));
    expect(handleConfirm).toHaveBeenCalledTimes(1);
  });
});