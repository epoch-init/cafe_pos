import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Trash2, CreditCard } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../lib/axios';
import useCartStore from '../store/cartStore';
import VariantModal from '../components/VariantModal';

export default function POS() {
  const { t } = useTranslation();
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [activeCategory, setActiveCategory] = useState(0); // 0 means All
  const [selectedProductForVariant, setSelectedProductForVariant] = useState(null);

  const { items, addToCart, updateQty, removeFromCart, clearCart, getCartTotal } = useCartStore();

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
      toast.error('Failed to load POS data');
    }
  };

  const filteredProducts = activeCategory === 0
    ? products
    : products.filter(p => p.category === activeCategory);

  const handleProductClick = (product) => {
    if (product.variants && product.variants.length > 0) {
      setSelectedProductForVariant(product);
    } else {
      addToCart(product);
    }
  };

  const handleVariantSelect = (product, variant) => {
    addToCart(product, variant);
    setSelectedProductForVariant(null);
  };

  const handleCheckout = async () => {
    if (items.length === 0) return toast.error(t('cart_empty'));

    // We will build the actual checkout API in Phase 6, mocking for now
    toast.success('Sale Processed! (API Integration coming)');
    clearCart();
  };

  return (
    <div className="flex w-full h-[calc(100vh-72px)] p-3 gap-3">

      {/* Categories Sidebar */}
      <aside className="w-[180px] bg-gradient-to-b from-[#12100f] to-[#191614] rounded-xl p-3 border border-white/5 overflow-y-auto hidden md:block shadow-xl">
        <h3 className="text-bar-gold font-serif text-lg mb-3">{t('categories')}</h3>
        <button
          onClick={() => setActiveCategory(0)}
          className={`w-full text-left p-3 rounded-lg font-bold mb-2 transition-all ${activeCategory === 0 ? 'bg-gradient-to-r from-bar-gold/20 to-white/5 text-bar-gold translate-x-1' : 'text-bar-cream hover:bg-white/5'}`}
        >
          {t('all')}
        </button>
        {categories.map(cat => (
          <button
            key={cat.id}
            onClick={() => setActiveCategory(cat.id)}
            className={`w-full text-left p-3 rounded-lg font-bold mb-2 transition-all ${activeCategory === cat.id ? 'bg-gradient-to-r from-bar-gold/20 to-white/5 text-bar-gold translate-x-1' : 'text-bar-cream hover:bg-white/5'}`}
          >
            {cat.name}
          </button>
        ))}
      </aside>

      {/* Products Grid */}
      <div className="flex-1 overflow-y-auto p-2 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 content-start">
        {filteredProducts.map(product => (
          <div
            key={product.id}
            onClick={() => handleProductClick(product)}
            className="bg-gradient-to-b from-white/5 to-white/0 border border-white/5 rounded-xl p-3 text-center cursor-pointer hover:-translate-y-1 hover:shadow-[0_6px_30px_rgba(212,175,55,0.1)] transition-all active:scale-95 flex flex-col items-center justify-start min-h-[160px]"
          >
            <div className="w-20 h-20 bg-black/40 rounded-xl mb-3 border border-white/10 flex items-center justify-center text-xs text-bar-muted overflow-hidden">
              {product.image ? <img src={product.image} alt={product.name} className="w-full h-full object-cover" /> : 'No Img'}
            </div>
            <div className="font-bold text-sm text-white mb-1 line-clamp-2">{product.name}</div>
            <div className="font-extrabold text-bar-gold text-sm mt-auto">
              {product.variants?.length > 0 ? `${product.variants.length} Options` : `${product.price} Nfk`}
            </div>
          </div>
        ))}
      </div>

      {/* Cart Sidebar */}
      <aside className="w-[340px] bg-gradient-to-b from-[#12100f] to-[#1b1715] rounded-xl p-3 border border-white/5 flex flex-col shadow-xl shrink-0">
        <h3 className="text-bar-gold font-serif text-xl text-center mb-3">{t('cart')}</h3>

        <div className="flex-1 overflow-y-auto space-y-2 pr-1">
          {items.length === 0 ? (
            <div className="text-center text-bar-muted mt-10">{t('cart_empty')}</div>
          ) : (
            items.map(item => (
              <div key={item.key} className="bg-white/5 p-2 rounded-lg flex justify-between items-center">
                <div className="flex-1 pr-2">
                  <div className="font-bold text-sm leading-tight">{item.receipt_name}</div>
                  <div className="text-xs text-bar-muted">{item.price.toFixed(2)} Nfk</div>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <div className="flex items-center gap-2">
                    <button onClick={() => updateQty(item.key, -1)} className="w-6 h-6 flex items-center justify-center bg-white/5 text-bar-muted rounded hover:bg-white/10">-</button>
                    <span className="font-bold w-4 text-center">{item.qty}</span>
                    <button onClick={() => updateQty(item.key, 1)} className="w-6 h-6 flex items-center justify-center bg-white/5 text-bar-muted rounded hover:bg-white/10">+</button>
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <div className="font-bold text-sm">{(item.price * item.qty).toFixed(2)}</div>
                    <button onClick={() => removeFromCart(item.key)} className="text-bar-danger hover:text-red-400"><Trash2 size={16} /></button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="mt-4 pt-3 border-t border-white/10">
          <div className="flex justify-between items-center text-lg font-bold mb-4">
            <span className="text-bar-muted">{t('total')}</span>
            <span className="text-bar-gold">{getCartTotal().toFixed(2)} Nfk</span>
          </div>
          <div className="flex gap-2">
            <button onClick={clearCart} className="flex-1 py-3 rounded-lg border border-white/10 text-bar-muted hover:bg-white/5 font-bold transition">
              {t('clear')}
            </button>
            <button onClick={handleCheckout} className="flex-[2] bg-gradient-to-r from-bar-wood to-bar-leather py-3 rounded-lg text-white font-bold hover:opacity-90 transition flex items-center justify-center gap-2 shadow-[0_8px_26px_rgba(106,78,58,0.22)]">
              <CreditCard size={18} /> {t('checkout')}
            </button>
          </div>
        </div>
      </aside>

      {selectedProductForVariant && (
        <VariantModal
          product={selectedProductForVariant}
          onClose={() => setSelectedProductForVariant(null)}
          onSelect={handleVariantSelect}
        />
      )}
    </div>
  );
}