import { create } from 'zustand';

const useCartStore = create((set, get) => ({
  items: [],

  addToCart: (product, variant = null, displayName = null) => {
    set((state) => {
      const key = variant ? `${product.id}-${variant.id}` : `${product.id}-0`;

      const existingItemIndex = state.items.findIndex(item => item.key === key);

      if (existingItemIndex > -1) {
        const newItems = [...state.items];
        newItems[existingItemIndex].qty += 1;
        return { items: newItems };
      }

      // Canonical English names for printing and storage
      const englishProductName = product.name;
      const englishVariantName = variant ? (variant.variant_name || '') : '';
      const englishReceiptName = englishVariantName
        ? `${englishProductName} (${englishVariantName})`
        : englishProductName;

      // Localized display name strictly for the touchscreen tablet UI
      const uiDisplayName = displayName || englishReceiptName;
      const price = variant ? parseFloat(variant.variant_price) : parseFloat(product.price);

      const newItem = {
        key,
        product_id: product.id,
        variant_id: variant ? variant.id : 0,
        name: englishProductName,
        variant_name: englishVariantName,
        receipt_name: englishReceiptName,
        display_name: uiDisplayName,
        kitchen_id: product.kitchen || product.kitchen_id || 0,
        kitchen_name: product.kitchen_name || 'General Prep',
        printer_target: product.printer_target || product.kitchen_printer_target || '',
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
      }).filter(item => item.qty > 0);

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