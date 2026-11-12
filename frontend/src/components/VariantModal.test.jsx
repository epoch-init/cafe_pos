// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import VariantModal from './VariantModal';

// Mock translation hook
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key) => key,
  })
}));

describe('VariantModal Component', () => {
  const mockProduct = {
    id: 1,
    name: 'Areki',
    variants: [
      { id: 101, variant_name: 'Single Shot', variant_price: '15.00' },
      { id: 102, variant_name: 'Double Shot', variant_price: '30.00' },
      { id: 103, variant_name: 'Bottle', variant_price: '300.00' }
    ]
  };

  it('renders nothing when product is null', () => {
    const { container } = render(
      <VariantModal product={null} onClose={vi.fn()} onSelect={vi.fn()} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders product name and all variant buttons with prices', () => {
    render(
      <VariantModal product={mockProduct} onClose={vi.fn()} onSelect={vi.fn()} />
    );

    expect(screen.getByText('Areki')).toBeInTheDocument();
    expect(screen.getByText('Single Shot')).toBeInTheDocument();
    expect(screen.getByText('Double Shot')).toBeInTheDocument();
    expect(screen.getByText('Bottle')).toBeInTheDocument();
    expect(screen.getByText('$15.00')).toBeInTheDocument();
    expect(screen.getByText('$300.00')).toBeInTheDocument();
  });

  it('calls onSelect with product and variant when an option is clicked', () => {
    const handleSelect = vi.fn();
    render(
      <VariantModal product={mockProduct} onClose={vi.fn()} onSelect={handleSelect} />
    );

    fireEvent.click(screen.getByText('Double Shot'));
    expect(handleSelect).toHaveBeenCalledTimes(1);
    expect(handleSelect).toHaveBeenCalledWith(mockProduct, mockProduct.variants[1]);
  });

  it('calls onClose when cancel button is clicked', () => {
    const handleClose = vi.fn();
    render(
      <VariantModal product={mockProduct} onClose={handleClose} onSelect={vi.fn()} />
    );

    fireEvent.click(screen.getByText('cancel'));
    expect(handleClose).toHaveBeenCalledTimes(1);
  });
});