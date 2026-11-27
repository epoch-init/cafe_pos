import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Search, AlertTriangle, Plus, Minus } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/axios';
import useAuthStore from '../../store/authStore';

export default function Inventory() {
  const { t, i18n } = useTranslation();
  const { user } = useAuthStore();
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [isAdjusting, setIsAdjusting] = useState(null);
  const [adjustmentValue, setAdjustmentValue] = useState('');

  const isSuperAdmin = user?.role === 'superadmin' || user?.is_superuser;
  const isTigrinya = i18n.language === 'ti';

  useEffect(() => {
    fetchInventory();
  }, []);

  const fetchInventory = async () => {
    try {
      const res = await api.get('products/');
      setProducts(res.data);
    } catch (error) {
      toast.error('Failed to load inventory data');
    }
  };

  const handleAdjustmentSubmit = async (product, type) => {
    const amount = parseFloat(adjustmentValue);
    if (isNaN(amount) || amount <= 0) return toast.error('Enter a valid amount');

    const newStock = type === 'add'
      ? parseFloat(product.stock_quantity) + amount
      : parseFloat(product.stock_quantity) - amount;

    try {
      await api.patch(`products/${product.id}/`, {
        stock_quantity: newStock
      });

      toast.success(`Stock ${type === 'add' ? 'added' : 'deducted'} successfully!`);
      setAdjustmentValue('');
      setIsAdjusting(null);
      fetchInventory();
    } catch (error) {
      toast.error('Failed to update stock');
    }
  };

  const filteredProducts = products.filter(p => {
    const sLower = search.toLowerCase();
    const matchEn = p.name.toLowerCase().includes(sLower);
    const matchTi = p.name_ti ? p.name_ti.toLowerCase().includes(sLower) : false;
    return (matchEn || matchTi) && p.active;
  });

  return (
    <div className="max-w-7xl mx-auto flex flex-col h-full">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6 shrink-0">
        <div>
          <h1 className="text-2xl font-bold text-text-main">{t('inventory_management')}</h1>
          <p className="text-text-muted text-sm">{t('inventory_desc')}</p>
        </div>

        <div className="relative w-full md:w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
          <input
            type="text"
            placeholder={t('search_menu')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-surface border border-border-light rounded-xl outline-none focus:border-brand-orange text-xs sm:text-sm shadow-sm text-text-main"
          />
        </div>
      </div>

      <div className="bg-surface border border-border-light rounded-2xl shadow-sm overflow-hidden flex-1 flex flex-col">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[700px]">
            <thead>
              <tr className="bg-bg-main border-b border-border-light text-text-muted text-xs uppercase tracking-wider">
                <th className="p-4 font-semibold">{t('status')}</th>
                <th className="p-4 font-semibold">{t('product_name_en')}</th>
                <th className="p-4 font-semibold">{t('category')}</th>
                <th className="p-4 font-semibold">{t('current_stock')}</th>
                <th className="p-4 font-semibold">{t('cost_value')}</th>
                {isSuperAdmin && <th className="p-4 font-semibold text-right">{t('quick_adjust')}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border-light text-sm">
              {filteredProducts.map((product) => {
                const stockQty = parseFloat(product.stock_quantity);
                const threshold = parseFloat(product.low_stock_threshold);
                const isLow = stockQty <= threshold;
                const totalValue = stockQty * parseFloat(product.cost_price || 0);

                const displayName = (isTigrinya && product.name_ti) ? product.name_ti : product.name;

                return (
                  <tr key={product.id} className={`hover:bg-gray-50 dark:hover:bg-stone-800/40 transition-colors ${isLow ? 'bg-red-50/50 dark:bg-red-950/20' : ''}`}>
                    <td className="p-4">
                      {isLow ? (
                        <div className="flex items-center justify-center w-8 h-8 rounded-full bg-red-100 text-red-600" title={`Low Stock! Threshold is ${threshold}`}>
                          <AlertTriangle size={16} />
                        </div>
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-green-100 text-green-600 flex items-center justify-center">
                          <span className="w-2 h-2 bg-green-500 rounded-full"></span>
                        </div>
                      )}
                    </td>
                    <td className="p-4">
                      <div className="font-bold text-text-main">{displayName}</div>
                      {product.name_ti && (
                        <div className="text-xs text-text-muted">{isTigrinya ? product.name : product.name_ti}</div>
                      )}
                    </td>
                    <td className="p-4 text-text-muted">{product.category_name || '—'}</td>
                    <td className={`p-4 font-bold font-mono ${isLow ? 'text-red-600' : 'text-text-main'}`}>
                      {stockQty.toFixed(2)}
                    </td>
                    <td className="p-4 text-text-muted font-mono">{totalValue.toFixed(2)}</td>
                    {isSuperAdmin && (
                      <td className="p-4">
                        {isAdjusting === product.id ? (
                          <div className="flex items-center justify-end gap-2">
                            <input
                              type="number"
                              autoFocus
                              value={adjustmentValue}
                              onChange={(e) => setAdjustmentValue(e.target.value)}
                              placeholder="Qty"
                              className="w-20 p-2 text-xs bg-surface border border-border-light rounded-lg outline-none focus:border-brand-orange font-bold text-text-main"
                            />
                            <button onClick={() => handleAdjustmentSubmit(product, 'add')} className="p-2 bg-green-100 text-green-700 hover:bg-green-200 rounded-lg transition-colors"><Plus size={16} /></button>
                            <button onClick={() => handleAdjustmentSubmit(product, 'deduct')} className="p-2 bg-red-100 text-red-700 hover:bg-red-200 rounded-lg transition-colors"><Minus size={16} /></button>
                            <button onClick={() => { setIsAdjusting(null); setAdjustmentValue(''); }} className="p-2 text-text-muted hover:bg-gray-200 rounded-lg text-xs font-bold px-3">Cancel</button>
                          </div>
                        ) : (
                          <div className="flex justify-end">
                            <button onClick={() => setIsAdjusting(product.id)} className="px-4 py-2 bg-bg-main border border-border-light text-text-main font-bold text-xs rounded-xl hover:bg-brand-orange-light hover:text-brand-orange transition-all shadow-sm">
                              {t('adjust_stock')}
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}