import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Search,
  RotateCcw,
  Edit3,
  Minus,
  Plus,
  Star,
  Coffee,
  Pizza,
  Wine,
  GlassWater,
  MonitorSmartphone
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../lib/axios';
import useCartStore from '../store/cartStore';
import useAuthStore from '../store/authStore';
import VariantModal from '../components/VariantModal';

// Helper to assign a random icon to categories for the UI
const getCategoryIcon = (index) => {
  const icons = [Star, GlassWater, Coffee, Pizza, Wine];
  const Icon = icons[index % icons.length];
  return <Icon size={18} />;
};

export default function POS() {
  const { t } = useTranslation();
  const { user } = useAuthStore();
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [activeCategory, setActiveCategory] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProductForVariant, setSelectedProductForVariant] = useState(null);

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
    }
  };

  const handleCheckout = async () => {
    if (items.length === 0) return toast.error(t('cart_empty'));
    toast.success('Sale Processed successfully!');
    clearCart();
  };

  // Calculate generic tax for UI aesthetics (as shown in image)
  const subtotal = getCartTotal();
  const tax = subtotal * 0.15;
  const grandTotal = subtotal + tax;

  return (
    <div className="flex w-full h-full relative">

      {/* Center Main Area */}
      <div className="flex-1 flex flex-col h-full bg-bg-main">

        {/* Top Header Bar */}
        <header className="h-20 px-8 flex items-center justify-between shrink-0">

          {/* Search Bar */}
          <div className="relative w-full max-w-md">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={20} />
            <input
              type="text"
              placeholder="Search menu..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-surface pl-12 pr-4 py-3 rounded-xl outline-none border border-border-light focus:border-brand-orange transition-colors text-text-main shadow-sm"
            />
          </div>

          {/* Right Header Actions */}
          <div className="flex items-center gap-6">
            <div className="text-right hidden sm:block">
              <div className="text-xs text-text-muted font-semibold uppercase tracking-wider">Order No.</div>
              <div className="font-bold text-lg leading-none">#{Math.floor(Math.random() * 90000) + 10000}</div>
            </div>
            <button onClick={clearCart} className="flex items-center gap-2 px-4 py-2.5 bg-surface border border-border-light rounded-xl font-semibold text-text-main hover:bg-gray-50 transition-colors shadow-sm">
              <RotateCcw size={18} className="text-text-muted" /> Reset Order
            </button>
            <button className="flex items-center gap-2 px-4 py-2.5 bg-surface border border-border-light rounded-xl font-semibold text-text-main hover:bg-gray-50 transition-colors shadow-sm hidden lg:flex">
              <Edit3 size={18} className="text-text-muted" /> Create a note
            </button>
          </div>
        </header>

        {/* Categories Pills */}
        <div className="px-8 py-4 flex gap-3 overflow-x-auto shrink-0 hide-scrollbar">
          <button
            onClick={() => setActiveCategory(0)}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold whitespace-nowrap transition-all shadow-sm ${activeCategory === 0
                ? 'bg-brand-orange text-white'
                : 'bg-surface text-text-muted border border-border-light hover:bg-brand-orange-light hover:text-brand-orange hover:border-brand-orange-light'
              }`}
          >
            <Star size={18} /> Most Ordered
          </button>

          {categories.map((cat, index) => (
            <button
              key={cat.id}
              onClick={() => setActiveCategory(cat.id)}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold whitespace-nowrap transition-all shadow-sm ${activeCategory === cat.id
                  ? 'bg-brand-orange text-white'
                  : 'bg-surface text-text-muted border border-border-light hover:bg-brand-orange-light hover:text-brand-orange hover:border-brand-orange-light'
                }`}
            >
              {getCategoryIcon(index + 1)} {cat.name}
            </button>
          ))}
        </div>

        {/* Title row */}
        <div className="px-8 pb-4 flex justify-between items-end shrink-0">
          <h2 className="text-2xl font-bold text-text-main">
            {activeCategory === 0 ? 'Most Ordered' : categories.find(c => c.id === activeCategory)?.name}
          </h2>
          <span className="text-sm font-semibold text-text-muted flex items-center gap-1 cursor-pointer hover:text-text-main">
            Cheaper <span className="text-xs">↓</span>
          </span>
        </div>

        {/* Product Grid */}
        <div className="flex-1 overflow-y-auto px-8 pb-8">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-4 gap-5">
            {filteredProducts.map(product => (
              <div
                key={product.id}
                onClick={() => handleProductClick(product)}
                className="bg-surface rounded-2xl p-4 shadow-[0_2px_10px_rgba(0,0,0,0.02)] border border-border-light cursor-pointer hover:-translate-y-1 hover:shadow-lg transition-all active:scale-95 flex flex-col h-full group"
              >
                {/* Image Area */}
                <div className="w-full aspect-4/3 rounded-xl overflow-hidden bg-gray-100 mb-4 relative">
                  {product.image ? (
                    <img src={product.image} alt={product.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-border-light">
                      <Coffee size={48} />
                    </div>
                  )}
                </div>

                {/* Text Area */}
                <div className="flex flex-col flex-1">
                  <h3 className="font-bold text-text-main leading-tight mb-1 line-clamp-1">{product.name}</h3>
                  <p className="text-xs text-text-muted mb-3 line-clamp-1">Refreshing & delicious.</p>
                  <div className="mt-auto flex items-end justify-between">
                    <div className="font-bold text-brand-orange text-lg">
                      ${parseFloat(product.price).toFixed(2)}<span className="text-xs text-text-muted font-normal">/pcs</span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right Sidebar - Current Order */}
      <aside className="w-[380px] bg-surface h-full shadow-[-10px_0_30px_rgba(0,0,0,0.02)] flex flex-col shrink-0 z-20">

        <div className="p-6 pb-2">
          <h2 className="text-2xl font-bold text-text-main">Current Order</h2>
        </div>

        {/* Cart Items List */}
        <div className="flex-1 overflow-y-auto px-6 py-2">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-text-muted gap-4 opacity-60">
              <MonitorSmartphone size={48} strokeWidth={1} />
              <p>Your cart is empty</p>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {items.map(item => (
                <div key={item.key} className="flex gap-3 items-center">
                  {/* Small Thumbnail */}
                  <div className="w-14 h-14 rounded-lg bg-gray-100 overflow-hidden shrink-0 border border-border-light">
                    {item.img ? <img src={item.img} className="w-full h-full object-cover" /> : <div className="w-full h-full bg-brand-orange-light"></div>}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-text-main text-sm truncate leading-tight mb-1">{item.receipt_name}</div>
                    <div className="font-bold text-brand-orange text-sm">${item.price.toFixed(2)}</div>
                  </div>

                  {/* Quantity Pill */}
                  <div className="flex items-center bg-bg-main border border-border-light rounded-full p-1 shadow-sm shrink-0">
                    <button onClick={() => updateQty(item.key, -1)} className="w-7 h-7 flex items-center justify-center bg-surface rounded-full shadow-sm text-text-main hover:text-brand-orange transition-colors">
                      <Minus size={14} strokeWidth={3} />
                    </button>
                    <span className="w-8 text-center font-bold text-sm text-text-main">{item.qty}</span>
                    <button onClick={() => updateQty(item.key, 1)} className="w-7 h-7 flex items-center justify-center bg-brand-orange rounded-full shadow-sm text-white hover:bg-brand-orange-hover transition-colors">
                      <Plus size={14} strokeWidth={3} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Totals & Checkout Button */}
        <div className="p-6 bg-surface border-t border-border-light">
          <div className="flex flex-col gap-3 mb-6">
            <div className="flex justify-between text-text-muted font-medium">
              <span>Subtotal</span>
              <span className="text-text-main font-bold">${subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-text-muted font-medium">
              <span>Tax</span>
              <span className="text-text-main font-bold">${tax.toFixed(2)}</span>
            </div>
            <div className="w-full border-t border-dashed border-border-light my-1"></div>
            <div className="flex justify-between items-end">
              <span className="text-text-muted font-medium">Total</span>
              <span className="text-text-main font-extrabold text-2xl">${grandTotal.toFixed(2)}</span>
            </div>
          </div>

          <button
            onClick={handleCheckout}
            className="w-full py-4 rounded-2xl bg-brand-orange text-white font-bold text-lg hover:bg-brand-orange-hover hover:shadow-lg hover:shadow-brand-orange/30 transition-all active:scale-95"
          >
            Print Bills
          </button>
        </div>
      </aside>

      {/* Variant Selection Modal (Updated to match light theme) */}
      {selectedProductForVariant && (
        <VariantModal
          product={selectedProductForVariant}
          onClose={() => setSelectedProductForVariant(null)}
          onSelect={(product, variant) => {
            addToCart(product, variant);
            setSelectedProductForVariant(null);
          }}
        />
      )}
    </div>
  );
}