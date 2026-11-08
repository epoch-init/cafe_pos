import { create } from 'zustand';

const useCartStore = create((set, get) => ({
  items: [],

  addToCart: (product, variant = null) => {
    set((state) => {
      // Create a unique key. If variant exists, append its ID.
      const key = variant ? `${product.id}-${variant.id}` : `${product.id}-0`;
      
      const existingItemIndex = state.items.findIndex(item => item.key === key);
      
      if (existingItemIndex > -1) {
        // Increase qty if already in cart
        const newItems = [...state.items];
        newItems[existingItemIndex].qty += 1;
        return { items: newItems };
      }

      // Format names matching your old PHP logic
      const receipt_name = variant ? `${product.name} (${variant.variant_name})` : product.name;
      const price = variant ? parseFloat(variant.variant_price) : parseFloat(product.price);

      const newItem = {
        key,
        product_id: product.id,
        variant_id: variant ? variant.id : 0,
        name: product.name,
        receipt_name: receipt_name,
        qty: 1,
        price: price,
      };

      return { items: [...state.items, newItem] };
    });
  },

  updateQty: (key, delta) => {
    set((state) => {
      const newItems = state.items.map(item => {
        if (item.key === key) {
          return { ...item, qty: item.qty + delta };
        }
        return item;
      }).filter(item => item.qty > 0); // Remove if qty hits 0
      
      return { items: newItems };
    });
  },

  removeFromCart: (key) => {
    set((state) => ({
      items: state.items.filter(item => item.key !== key)
    }));
  },

  clearCart: () => set({ items: [] }),

  getCartTotal: () => {
    const { items } = get();
    return items.reduce((total, item) => total + (item.price * item.qty), 0);
  }
}));

export default useCartStore;
