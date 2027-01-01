import { useState, useEffect, useMemo } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Search, RotateCcw, Minus, Plus, Star, Coffee, Pizza, Wine,
  GlassWater, MonitorSmartphone, ShoppingCart, X, Trash2, ChefHat, Clock
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../lib/axios';
import useCartStore from '../store/cartStore';
import useAuthStore from '../store/authStore';
import useVenueStore from '../store/venueStore';
import VariantModal from '../components/VariantModal';
import KitchenOrderPreviewModal from '../components/KitchenOrderPreviewModal';

const getCategoryIcon = (index) => {
  const icons = [Star, GlassWater, Coffee, Pizza, Wine];
  const Icon = icons[index % icons.length];
  return <Icon size={18} />;
};

export default function POS() {
  const { t, i18n } = useTranslation();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const { user } = useAuthStore();
  const autoSettleOrders = useVenueStore((state) => state.autoSettleOrders);
  const manualTableAssignment = useVenueStore((state) => state.manualTableAssignment);

  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [rawTables, setRawTables] = useState([]);
  const [activeCategory, setActiveCategory] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProductForVariant, setSelectedProductForVariant] = useState(null);
  const [isMobileCartOpen, setIsMobileCartOpen] = useState(false);

  // Single Order ID and Current Round state
  const [isKitchenOrderModalOpen, setIsKitchenOrderModalOpen] = useState(false);
  const [currentOrderId, setCurrentOrderId] = useState(null);
  const [currentRoundNumber, setCurrentRoundNumber] = useState(1);
  const [actionLoading, setActionLoading] = useState(false);
  const [walkinQueueCount, setWalkinQueueCount] = useState(0);

  const initialTableId = parseInt(searchParams.get('table_id') || '0');
  const [selectedTableId, setSelectedTableId] = useState(initialTableId);

  const { items, addToCart, updateQty, clearCart, getCartTotal } = useCartStore();
  const isTigrinya = i18n.language === 'ti';

  useEffect(() => {
    fetchInitialData();
    fetchWalkinQueueCount();
  }, []);

  const tables = useMemo(() => {
    return [...rawTables].sort((a, b) => {
      return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
    });
  }, [rawTables]);

  useEffect(() => {
    if (initialTableId > 0 && tables.length > 0) {
      const targetTable = tables.find(t => t.id === initialTableId);
      if (targetTable && user?.role === 'waitstaff') {
        if (targetTable.status === 'free') {
          if (manualTableAssignment) {
            const isAssigned = targetTable.assigned_staff_id === user?.id || targetTable.assigned_staff_username === user?.username;
            if (!isAssigned) {
              toast.error(`Table ${targetTable.name} is not assigned to you. Selecting Walk-in.`);
              setSelectedTableId(0);
              return;
            }
          }
        } else if (targetTable.status === 'occupied') {
          const isOpener = targetTable.opener_id === user?.id || targetTable.opener_username === user?.username;
          if (!isOpener) {
            toast.error(`Table ${targetTable.name} is occupied and locked to @${targetTable.opener_username}. Selecting Walk-in.`);
            setSelectedTableId(0);
            return;
          }
        }
      }
      setSelectedTableId(initialTableId);
    }
  }, [initialTableId, tables, user, manualTableAssignment]);

  const fetchInitialData = async () => {
    try {
      const [catRes, prodRes, tableRes] = await Promise.all([
        api.get('categories/'),
        api.get('products/'),
        api.get('tables/')
      ]);
      setCategories(catRes.data);
      setProducts(prodRes.data);
      setRawTables(tableRes.data);
    } catch (error) {
      toast.error('Failed to load menu or table data.');
    }
  };

  const fetchWalkinQueueCount = async () => {
    try {
      const res = await api.get('pos/walkin-queue/');
      setWalkinQueueCount(res.data?.length || 0);
    } catch (e) { }
  };

  const getProductTitle = (product) => {
    return (isTigrinya && product.name_ti) ? product.name_ti : product.name;
  };

  const getCategoryTitle = (cat) => {
    return (isTigrinya && cat.name_ti) ? cat.name_ti : cat.name;
  };

  const filteredProducts = useMemo(() => {
    let list = products.filter(p => {
      const matchesCat = activeCategory === 0 || p.category === activeCategory;
      const searchLower = searchQuery.toLowerCase();
      const matchesEn = p.name.toLowerCase().includes(searchLower);
      const matchesTi = p.name_ti ? p.name_ti.toLowerCase().includes(searchLower) : false;
      return matchesCat && (matchesEn || matchesTi);
    });

    if (activeCategory === 0) {
      return [...list].sort((a, b) => (b.order_count || 0) - (a.order_count || 0));
    }
    return list;
  }, [products, activeCategory, searchQuery]);

  const handleProductClick = (product) => {
    if (product.variants && product.variants.length > 0) {
      setSelectedProductForVariant(product);
    } else {
      const uiDisplayName = getProductTitle(product);
      addToCart(product, null, uiDisplayName);
      toast.success(`${uiDisplayName} added`, { icon: '🛒', position: 'top-center' });
    }
  };

  const handleOpenKitchenModal = async () => {
    if (items.length === 0) return toast.error(t('cart_empty'));
    try {
      const res = await api.get('pos/next-order-id/', {
        params: { table_id: selectedTableId }
      });
      setCurrentOrderId(res.data.next_order_id);
      setCurrentRoundNumber(res.data.round_number || 1);
    } catch (e) {
      setCurrentOrderId(null);
      setCurrentRoundNumber(1);
    }
    setIsKitchenOrderModalOpen(true);
  };

  const handleConfirmOrder = async (options = {}) => {
    setActionLoading(true);
    const isWalkin = selectedTableId === 0;

    const payload = {
      items: items.map(i => ({
        product_id: i.product_id,
        variant_id: i.variant_id,
        name: i.name,
        receipt_name: i.receipt_name,
        qty: i.qty,
        price: i.price
      })),
      table_id: isWalkin ? null : selectedTableId,
      payment_method: 'cash',
      skip_printer: Boolean(options.skipPrinter)
    };

    try {
      const res = await api.post('pos/checkout/', payload);

      const purchasedProductIds = new Set(items.map(i => i.product_id));
      setProducts(prev => prev.map(p => {
        if (purchasedProductIds.has(p.id)) {
          return { ...p, order_count: (p.order_count || 0) + 1 };
        }
        return p;
      }));

      const activeOrderId = res.data.order_id || res.data.sale_id;
      const roundNum = res.data.round_number || currentRoundNumber;

      if (isWalkin) {
        if (autoSettleOrders) {
          toast.success(`Walk-in Order #${activeOrderId} paid & sent to kitchen!`);
        } else {
          toast.success(`Walk-in Order #${activeOrderId} sent to kitchen and added to Queue!`);
          fetchWalkinQueueCount();
        }
      } else {
        toast.success(`Order #${activeOrderId} (Round ${roundNum}) sent to kitchen & ${currentTableName}!`);
      }

      clearCart();
      setIsKitchenOrderModalOpen(false);
      setIsMobileCartOpen(false);

      if (!isWalkin) {
        navigate('/');
      }
    } catch (error) {
      toast.error(error.response?.data?.error || 'Failed to dispatch order');
    } finally {
      setActionLoading(false);
    }
  };

  const grandTotal = getCartTotal();
  const cartItemCount = items.reduce((sum, item) => sum + item.qty, 0);

  const selectedTableObj = tables.find(t => t.id === selectedTableId);
  const currentTableName = selectedTableObj ? `Table ${selectedTableObj.name}` : 'Walk-in';

  return (
    <div className="flex w-full h-full relative overflow-hidden">

      <div className="flex-1 flex flex-col h-full bg-bg-main min-w-0">

        <header className="h-[70px] md:h-[80px] px-4 md:px-8 flex items-center justify-between shrink-0">
          <div className="relative w-full max-w-md">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted" size={20} />
            <input
              type="text"
              placeholder={t('search_menu')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-surface pl-12 pr-4 py-2.5 md:py-3 rounded-xl outline-none border border-border-light focus:border-brand-orange transition-colors text-text-main shadow-sm text-sm md:text-base"
            />
          </div>

          <div className="flex items-center gap-3">
            {!autoSettleOrders && walkinQueueCount > 0 && (
              <button
                onClick={() => navigate('/')}
                className="flex items-center gap-1.5 px-3 py-2 bg-amber-500/10 border border-amber-500/30 text-brand-orange rounded-xl text-xs font-bold font-mono animate-pulse hover:bg-amber-500/20 transition-colors"
                title="View active open walk-in orders in queue"
              >
                <Clock size={14} /> Walk-in Queue ({walkinQueueCount})
              </button>
            )}

            <div className="text-right hidden sm:block bg-brand-orange-light px-4 py-2 rounded-xl border border-brand-orange/30">
              <div className="text-[10px] text-brand-orange font-bold uppercase tracking-wider capitalize">{user?.role || 'Staff'}</div>
              <div className="font-bold text-brand-orange leading-none">{user?.username || 'Staff'}</div>
            </div>

            <button onClick={clearCart} className="hidden md:flex items-center gap-2 px-4 py-2.5 bg-surface border border-border-light rounded-xl font-semibold text-text-main hover:bg-gray-50 transition-colors shadow-sm">
              <RotateCcw size={18} className="text-text-muted" /> {t('reset')}
            </button>
          </div>
        </header>

        <div className="px-4 md:px-8 py-3 md:py-4 flex gap-2 md:gap-3 overflow-x-auto shrink-0 hide-scrollbar">
          <button
            onClick={() => setActiveCategory(0)}
            className={`flex items-center gap-2 px-4 md:px-5 py-2 md:py-2.5 rounded-xl font-semibold whitespace-nowrap transition-all shadow-sm text-sm md:text-base ${activeCategory === 0 ? 'bg-brand-orange text-white' : 'bg-surface text-text-muted border border-border-light hover:bg-brand-orange-light hover:text-brand-orange'
              }`}
          >
            <Star size={18} /> {t('most_ordered')}
          </button>

          {categories.map((cat, index) => (
            <button
              key={cat.id}
              onClick={() => setActiveCategory(cat.id)}
              className={`flex items-center gap-2 px-4 md:px-5 py-2 md:py-2.5 rounded-xl font-semibold whitespace-nowrap transition-all shadow-sm text-sm md:text-base ${activeCategory === cat.id ? 'bg-brand-orange text-white' : 'bg-surface text-text-muted border border-border-light hover:bg-brand-orange-light hover:text-brand-orange'
                }`}
            >
              {getCategoryIcon(index + 1)} {getCategoryTitle(cat)}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto px-4 md:px-8 pb-24 md:pb-8">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 gap-3 md:gap-5">
            {filteredProducts.map(product => {
              const hasVariants = product.variants && product.variants.length > 0;
              const productTitle = getProductTitle(product);

              return (
                <div
                  key={product.id}
                  onClick={() => handleProductClick(product)}
                  className="bg-surface rounded-2xl p-3 md:p-4 shadow-[0_2px_10px_rgba(0,0,0,0.02)] border border-border-light cursor-pointer hover:-translate-y-1 hover:shadow-lg transition-all active:scale-95 flex flex-col h-full group"
                >
                  <div className="w-full aspect-[4/3] rounded-xl overflow-hidden bg-gray-100 dark:bg-stone-800 mb-3 md:mb-4 relative">
                    {product.image ? (
                      <img src={product.image} alt={productTitle} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-border-light">
                        <Coffee size={40} className="md:w-12 md:h-12" />
                      </div>
                    )}
                    {product.kitchen_name && (
                      <span className="absolute bottom-2 left-2 bg-black/60 backdrop-blur-sm text-white text-[10px] px-2 py-0.5 rounded-md font-semibold">
                        {product.kitchen_name}
                      </span>
                    )}
                    {hasVariants && (
                      <span className="absolute top-2 right-2 bg-brand-orange text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow-sm">
                        {product.variants.length} {t('portions')}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-col flex-1">
                    <h3 className="font-bold text-text-main leading-tight mb-1 line-clamp-2 text-sm md:text-base">
                      {productTitle}
                    </h3>
                    <div className="mt-auto flex items-end justify-between pt-2">
                      <div className="font-bold text-brand-orange text-base md:text-lg">
                        {hasVariants ? (
                          <span className="text-xs sm:text-sm font-semibold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-md">
                            {t('from')} ${parseFloat(product.variants[0].variant_price).toFixed(2)}
                          </span>
                        ) : (
                          `$${parseFloat(product.price).toFixed(2)}`
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <button
        onClick={() => setIsMobileCartOpen(true)}
        className="lg:hidden fixed bottom-20 right-5 z-40 bg-brand-orange text-white p-4 rounded-full shadow-2xl shadow-brand-orange/50 flex items-center justify-center hover:bg-brand-orange-hover active:scale-90 transition-all border-2 border-white/20"
        aria-label="Open Cart"
      >
        <ShoppingCart size={24} />
        {cartItemCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 bg-red-500 text-white text-xs font-bold w-6 h-6 rounded-full flex items-center justify-center border-2 border-surface shadow-md">
            {cartItemCount}
          </span>
        )}
      </button>

      <aside className={`
        fixed inset-y-0 right-0 z-40 w-full sm:w-[400px] bg-surface shadow-2xl flex flex-col shrink-0 transition-transform duration-300 ease-in-out
        lg:relative lg:translate-x-0 lg:w-[380px] lg:shadow-[-10px_0_30px_rgba(0,0,0,0.02)]
        ${isMobileCartOpen ? 'translate-x-0' : 'translate-x-full'}
      `}>

        <div className="p-4 md:p-6 pb-2 flex justify-between items-center border-b border-border-light lg:border-none shrink-0">
          <h2 className="text-xl md:text-2xl font-bold text-text-main">
            {selectedTableId > 0 ? `${currentTableName} ${t('table_order')}` : t('walk_in_order')}
          </h2>
          <button onClick={() => setIsMobileCartOpen(false)} className="lg:hidden p-2 text-text-muted hover:text-text-main bg-gray-100 dark:bg-stone-800 rounded-full">
            <X size={20} />
          </button>
        </div>

        <div className="px-4 md:px-6 py-2 border-b border-border-light shrink-0">
          <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">
            {t('order_destination')}
          </label>
          <select
            value={selectedTableId}
            onChange={(e) => setSelectedTableId(parseInt(e.target.value))}
            className="w-full p-2.5 bg-bg-main border border-border-light rounded-xl font-bold text-sm text-text-main outline-none focus:border-brand-orange cursor-pointer"
          >
            <option value={0}>{t('walk_in_send_kitchen')}</option>
            {tables.map(tItem => {
              const isFree = tItem.status === 'free';
              const isMyTable = tItem.opener_id === user?.id || tItem.opener_username === user?.username;

              let isLocked = false;
              if (user?.role === 'waitstaff') {
                if (isFree) {
                  if (manualTableAssignment) {
                    const isAssigned = tItem.assigned_staff_id === user?.id || tItem.assigned_staff_username === user?.username;
                    isLocked = !isAssigned;
                  }
                } else {
                  // Occupied tables are locked to everyone except the opener waiter
                  isLocked = !isMyTable;
                }
              }

              return (
                <option
                  key={tItem.id}
                  value={tItem.id}
                  disabled={isLocked}
                >
                  {isLocked
                    ? `🔒 ጠረጴዛ ${tItem.name} (@${isFree ? (tItem.assigned_staff_username || 'Unassigned') : tItem.opener_username})`
                    : isFree
                      ? `ጠረጴዛ ${tItem.name} (${t('free')})`
                      : autoSettleOrders
                        ? `ጠረጴዛ ${tItem.name} (@${tItem.opener_username} - ${t('seated_paid')})`
                        : `ጠረጴዛ ${tItem.name} (@${tItem.opener_username} - ${parseFloat(tItem.running_total).toFixed(2)} Nfk)`}
                </option>
              );
            })}
          </select>
        </div>

        <div className="flex-1 overflow-y-auto px-4 md:px-6 py-2">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-text-muted gap-4 opacity-60">
              <MonitorSmartphone size={48} strokeWidth={1} />
              <p>{t('cart_empty')}</p>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {items.map(item => (
                <div key={item.key} className="flex gap-3 items-center">
                  <div className="w-12 h-12 md:w-14 md:h-14 rounded-lg bg-gray-100 dark:bg-stone-800 overflow-hidden shrink-0 border border-border-light">
                    {item.img ? <img src={item.img} className="w-full h-full object-cover" /> : <div className="w-full h-full bg-brand-orange-light"></div>}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-text-main text-sm truncate leading-tight mb-1">
                      {item.display_name || item.receipt_name}
                    </div>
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

        <div className="p-4 md:p-6 bg-surface border-t border-border-light shrink-0">
          <div className="flex justify-between items-end mb-4">
            <span className="text-text-muted font-medium text-base">{t('order_total')}</span>
            <span className="text-text-main font-extrabold text-2xl md:text-3xl">${grandTotal.toFixed(2)} Nfk</span>
          </div>

          <div className="flex flex-col gap-2">
            <button
              onClick={handleOpenKitchenModal}
              className="w-full py-4 rounded-2xl bg-brand-orange text-white font-bold text-lg hover:bg-brand-orange-hover hover:shadow-lg hover:shadow-brand-orange/30 transition-all active:scale-95 flex items-center justify-center gap-2 shadow-md"
            >
              <ChefHat size={22} />
              {autoSettleOrders
                ? (selectedTableId > 0 ? t('pay_round_send_kot') : t('pay_send_kitchen'))
                : (selectedTableId > 0 ? t('send_order') : t('send_order'))}
            </button>

            <button
              onClick={clearCart}
              className="w-full py-2.5 rounded-xl text-text-muted hover:text-red-500 hover:bg-red-50 text-sm font-bold flex items-center justify-center gap-1.5 transition-colors mt-1"
            >
              <Trash2 size={16} /> {t('clear_cart')}
            </button>
          </div>
        </div>
      </aside>

      {selectedProductForVariant && (
        <VariantModal
          product={selectedProductForVariant}
          onClose={() => setSelectedProductForVariant(null)}
          onSelect={(product, variant) => {
            const prodUiTitle = getProductTitle(product);
            const varUiTitle = (isTigrinya && variant.variant_name_ti) ? variant.variant_name_ti : variant.variant_name;
            const combinedUiTitle = `${prodUiTitle} (${varUiTitle})`;

            addToCart(product, variant, combinedUiTitle);

            toast.success(`${combinedUiTitle} added`, { icon: '🛒' });
            setSelectedProductForVariant(null);
          }}
        />
      )}

      <KitchenOrderPreviewModal
        isOpen={isKitchenOrderModalOpen}
        onClose={() => setIsKitchenOrderModalOpen(false)}
        onConfirmSend={handleConfirmOrder}
        items={items}
        tableName={currentTableName}
        serverName={user?.username || 'Staff'}
        orderId={currentOrderId}
        roundNumber={currentRoundNumber}
        total={grandTotal}
        loading={actionLoading}
      />

    </div>
  );
}