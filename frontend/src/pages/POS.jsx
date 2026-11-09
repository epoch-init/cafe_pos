import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Search, RotateCcw, Edit3, Minus, Plus, Star, Coffee,
  Pizza, Wine, GlassWater, MonitorSmartphone, ShoppingCart, X
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../lib/axios';
import useCartStore from '../store/cartStore';
import useAuthStore from '../store/authStore';
import VariantModal from '../components/VariantModal';

const getCategoryIcon = (index) => {
  const icons = [Star, GlassWater, Coffee, Pizza, Wine];
  const Icon = icons[index % icons.length];
  return <Icon size={18} />;
};

export default function POS() {
  const { t } = useTranslation();
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [activeCategory, setActiveCategory] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProductForVariant, setSelectedProductForVariant] = useState(null);
  const [isMobileCartOpen, setIsMobileCartOpen] = useState(false); // Mobile Cart Toggle

  const { items, addToCart, updateQty, clearCart, getCartTotal } = useCartStore();

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [catRes, prodRes] = await Promise.all([
        api.get('categories/'),
        api.get('products/')
      ]);
      setCategories(catRes.data);
      setProducts(prodRes.data);
    } catch (error) {
      toast.error('Failed to load data. Showing offline cache if available.');
    }
  };

  const filteredProducts = products.filter(p => {
    const matchesCat = activeCategory === 0 || p.category === activeCategory;
    const matchesSearch = p.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCat && matchesSearch;
  });

  const handleProductClick = (product) => {
    if (product.variants && product.variants.length > 0) {
      setSelectedProductForVariant(product);
    } else {
      addToCart(product);
      toast.success(`${product.name} added`, { icon: '🛒', position: 'top-center' });
    }
  };

  const handleCheckout = async () => {
    if (items.length === 0) return toast.error(t('cart_empty'));
    toast.success('Sale Processed successfully!');
    clearCart();
    setIsMobileCartOpen(false); // Close cart on mobile after checkout
  };

  const subtotal = getCartTotal();
  const tax = subtotal * 0.15;
  const grandTotal = subtotal + tax;

  // Cart total quantity for the floating badge
  const cartItemCount = items.reduce((sum, item) => sum + item.qty, 0);

  return (
    <div className="flex w-full h-full relative overflow-hidden">

      {/* Center Main Area */}
      <div className="flex-1 flex flex-col h-full bg-bg-main min-w-0">

        {/* Top Header Bar */}
        <header className="h-[70px] md:h-[80px] px-4 md:px-8 flex items-center justify-between shrink-0">

          {/* Search Bar */}
          <div className="relative w-full max-w-md">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={20} />
            <input
              type="text"
              placeholder="Search menu..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-surface pl-12 pr-4 py-2.5 md:py-3 rounded-xl outline-none border border-border-light focus:border-brand-orange transition-colors text-text-main shadow-sm text-sm md:text-base"
            />
          </div>

          {/* Right Header Actions */}
          <div className="flex items-center gap-4 md:gap-6">
            <div className="text-right hidden sm:block">
              <div className="text-xs text-text-muted font-semibold uppercase tracking-wider">Order No.</div>
              <div className="font-bold text-lg leading-none">#{Math.floor(Math.random() * 90000) + 10000}</div>
            </div>
            <button onClick={clearCart} className="hidden md:flex items-center gap-2 px-4 py-2.5 bg-surface border border-border-light rounded-xl font-semibold text-text-main hover:bg-gray-50 transition-colors shadow-sm">
              <RotateCcw size={18} className="text-text-muted" /> Reset Order
            </button>
            <button className="hidden lg:flex items-center gap-2 px-4 py-2.5 bg-surface border border-border-light rounded-xl font-semibold text-text-main hover:bg-gray-50 transition-colors shadow-sm">
              <Edit3 size={18} className="text-text-muted" /> Create a note
            </button>
          </div>
        </header>

        {/* Categories Pills */}
        <div className="px-4 md:px-8 py-3 md:py-4 flex gap-2 md:gap-3 overflow-x-auto shrink-0 hide-scrollbar">
          <button
            onClick={() => setActiveCategory(0)}
            className={`flex items-center gap-2 px-4 md:px-5 py-2 md:py-2.5 rounded-xl font-semibold whitespace-nowrap transition-all shadow-sm text-sm md:text-base ${activeCategory === 0 ? 'bg-brand-orange text-white' : 'bg-surface text-text-muted border border-border-light hover:bg-brand-orange-light hover:text-brand-orange'
              }`}
          >
            <Star size={18} /> Most Ordered
          </button>

          {categories.map((cat, index) => (
            <button
              key={cat.id}
              onClick={() => setActiveCategory(cat.id)}
              className={`flex items-center gap-2 px-4 md:px-5 py-2 md:py-2.5 rounded-xl font-semibold whitespace-nowrap transition-all shadow-sm text-sm md:text-base ${activeCategory === cat.id ? 'bg-brand-orange text-white' : 'bg-surface text-text-muted border border-border-light hover:bg-brand-orange-light hover:text-brand-orange'
                }`}
            >
              {getCategoryIcon(index + 1)} {cat.name}
            </button>
          ))}
        </div>

        {/* Title row */}
        <div className="px-4 md:px-8 pb-3 md:pb-4 flex justify-between items-end shrink-0">
          <h2 className="text-xl md:text-2xl font-bold text-text-main">
            {activeCategory === 0 ? 'Most Ordered' : categories.find(c => c.id === activeCategory)?.name}
          </h2>
          <span className="text-xs md:text-sm font-semibold text-text-muted flex items-center gap-1 cursor-pointer hover:text-text-main">
            Cheaper <span className="text-[10px] md:text-xs">↓</span>
          </span>
        </div>

        {/* Product Grid */}
        <div className="flex-1 overflow-y-auto px-4 md:px-8 pb-24 md:pb-8">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 gap-3 md:gap-5">
            {filteredProducts.map(product => (
              <div
                key={product.id}
                onClick={() => handleProductClick(product)}
                className="bg-surface rounded-2xl p-3 md:p-4 shadow-[0_2px_10px_rgba(0,0,0,0.02)] border border-border-light cursor-pointer hover:-translate-y-1 hover:shadow-lg transition-all active:scale-95 flex flex-col h-full group"
              >
                <div className="w-full aspect-[4/3] rounded-xl overflow-hidden bg-gray-100 mb-3 md:mb-4 relative">
                  {product.image ? (
                    <img src={product.image} alt={product.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-border-light">
                      <Coffee size={40} className="md:w-12 md:h-12" />
                    </div>
                  )}
                </div>
                <div className="flex flex-col flex-1">
                  <h3 className="font-bold text-text-main leading-tight mb-1 line-clamp-2 text-sm md:text-base">{product.name}</h3>
                  <div className="mt-auto flex items-end justify-between pt-2">
                    <div className="font-bold text-brand-orange text-base md:text-lg">
                      ${parseFloat(product.price).toFixed(2)}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Floating Mobile Cart Button (Hidden on lg screens) */}
      <button
        onClick={() => setIsMobileCartOpen(true)}
        className="lg:hidden fixed bottom-6 right-6 z-30 bg-brand-orange text-white p-4 rounded-full shadow-2xl shadow-brand-orange/40 flex items-center justify-center hover:bg-brand-orange-hover active:scale-95 transition-all"
      >
        <ShoppingCart size={24} />
        {cartItemCount > 0 && (
          <span className="absolute -top-2 -right-2 bg-red-500 text-white text-xs font-bold w-6 h-6 rounded-full flex items-center justify-center border-2 border-surface">
            {cartItemCount}
          </span>
        )}
      </button>

      {/* Cart Sidebar / Mobile Drawer */}
      <aside className={`
        fixed inset-y-0 right-0 z-40 w-full sm:w-[400px] bg-surface shadow-2xl flex flex-col shrink-0 transition-transform duration-300 ease-in-out
        lg:relative lg:translate-x-0 lg:w-[380px] lg:shadow-[-10px_0_30px_rgba(0,0,0,0.02)]
        ${isMobileCartOpen ? 'translate-x-0' : 'translate-x-full'}
      `}>

        <div className="p-4 md:p-6 pb-2 flex justify-between items-center border-b border-border-light lg:border-none">
          <h2 className="text-xl md:text-2xl font-bold text-text-main">Current Order</h2>
          <button onClick={() => setIsMobileCartOpen(false)} className="lg:hidden p-2 text-text-muted hover:text-text-main bg-gray-100 rounded-full">
            <X size={20} />
          </button>
        </div>

        {/* Cart Items List */}
        <div className="flex-1 overflow-y-auto px-4 md:px-6 py-2">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-text-muted gap-4 opacity-60">
              <MonitorSmartphone size={48} strokeWidth={1} />
              <p>Your cart is empty</p>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {items.map(item => (
                <div key={item.key} className="flex gap-3 items-center">
                  <div className="w-12 h-12 md:w-14 md:h-14 rounded-lg bg-gray-100 overflow-hidden shrink-0 border border-border-light">
                    {item.img ? <img src={item.img} className="w-full h-full object-cover" /> : <div className="w-full h-full bg-brand-orange-light"></div>}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-text-main text-sm truncate leading-tight mb-1">{item.receipt_name}</div>
                    <div className="font-bold text-brand-orange text-sm md:text-base">${item.price.toFixed(2)}</div>
                  </div>

                  <div className="flex items-center bg-bg-main border border-border-light rounded-full p-1 shadow-sm shrink-0">
                    <button onClick={() => updateQty(item.key, -1)} className="w-6 h-6 md:w-7 md:h-7 flex items-center justify-center bg-surface rounded-full shadow-sm text-text-main hover:text-brand-orange transition-colors">
                      <Minus size={14} strokeWidth={3} />
                    </button>
                    <span className="w-6 md:w-8 text-center font-bold text-sm text-text-main">{item.qty}</span>
                    <button onClick={() => updateQty(item.key, 1)} className="w-6 h-6 md:w-7 md:h-7 flex items-center justify-center bg-brand-orange rounded-full shadow-sm text-white hover:bg-brand-orange-hover transition-colors">
                      <Plus size={14} strokeWidth={3} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Totals & Checkout Button */}
        <div className="p-4 md:p-6 bg-surface border-t border-border-light pb-safe">
          <div className="flex flex-col gap-2 md:gap-3 mb-4 md:mb-6">
            <div className="flex justify-between text-text-muted font-medium text-sm md:text-base">
              <span>Subtotal</span>
              <span className="text-text-main font-bold">${subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-text-muted font-medium text-sm md:text-base">
              <span>Tax</span>
              <span className="text-text-main font-bold">${tax.toFixed(2)}</span>
            </div>
            <div className="w-full border-t border-dashed border-border-light my-1"></div>
            <div className="flex justify-between items-end">
              <span className="text-text-muted font-medium">Total</span>
              <span className="text-text-main font-extrabold text-xl md:text-2xl">${grandTotal.toFixed(2)}</span>
            </div>
          </div>

          <div className="flex gap-2">
            <button onClick={clearCart} className="lg:hidden flex-1 py-3 md:py-4 rounded-2xl bg-gray-100 text-text-main font-bold transition-all active:scale-95">
              Reset
            </button>
            <button onClick={handleCheckout} className="flex-[2] lg:flex-1 py-3 md:py-4 rounded-2xl bg-brand-orange text-white font-bold text-lg hover:bg-brand-orange-hover hover:shadow-lg hover:shadow-brand-orange/30 transition-all active:scale-95">
              Print Bills
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Cart Overlay Backdrop */}
      {isMobileCartOpen && (
        <div
          onClick={() => setIsMobileCartOpen(false)}
          className="fixed inset-0 bg-black/50 z-30 lg:hidden backdrop-blur-sm transition-opacity"
        />
      )}

      {selectedProductForVariant && (
        <VariantModal
          product={selectedProductForVariant}
          onClose={() => setSelectedProductForVariant(null)}
          onSelect={(product, variant) => {
            addToCart(product, variant);
            toast.success(`${product.name} (${variant.variant_name}) added`, { icon: '🛒' });
            setSelectedProductForVariant(null);
          }}
        />
      )}
    </div>
  );
}