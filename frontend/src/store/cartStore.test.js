import { describe, it, expect, beforeEach } from 'vitest';
import useCartStore from './cartStore';

describe('Cart Store', () => {
  const initialStoreState = useCartStore.getState();

  beforeEach(() => {
    // Reset store before each test
    useCartStore.setState(initialStoreState, true);
  });

  const mockProduct = { id: 1, name: 'Asmara Beer', price: '50.00' };
  const mockVariant = { id: 10, variant_name: 'Half', variant_price: '25.00' };

  it('adds a standard product to the cart', () => {
    const { addToCart } = useCartStore.getState();
    addToCart(mockProduct);

    const items = useCartStore.getState().items;
    expect(items).toHaveLength(1);
    expect(items[0].qty).toBe(1);
    expect(items[0].price).toBe(50.00);
    expect(items[0].key).toBe('1-0');
  });

  it('adds a variant product to the cart and formats name', () => {
    const { addToCart } = useCartStore.getState();
    addToCart(mockProduct, mockVariant);

    const items = useCartStore.getState().items;
    expect(items[0].qty).toBe(1);
    expect(items[0].price).toBe(25.00);
    expect(items[0].receipt_name).toBe('Asmara Beer (Half)');
    expect(items[0].key).toBe('1-10');
  });

  it('increments quantity if product already exists', () => {
    const { addToCart } = useCartStore.getState();
    addToCart(mockProduct);
    addToCart(mockProduct);

    const items = useCartStore.getState().items;
    expect(items).toHaveLength(1);
    expect(items[0].qty).toBe(2);
  });

  it('updates quantity and removes item if qty reaches 0', () => {
    const { addToCart, updateQty } = useCartStore.getState();
    addToCart(mockProduct);

    // Increment
    updateQty('1-0', 1);
    expect(useCartStore.getState().items[0].qty).toBe(2);

    // Decrement to 0
    updateQty('1-0', -2);
    expect(useCartStore.getState().items).toHaveLength(0);
  });

  it('calculates the cart total correctly', () => {
    const { addToCart, getCartTotal } = useCartStore.getState();
    addToCart(mockProduct); // 50 * 1
    addToCart(mockProduct, mockVariant); // 25 * 1

    // Add another variant
    addToCart(mockProduct, mockVariant); // + 25

    const total = getCartTotal();
    expect(total).toBe(100.00);
  });
});