import { useState, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Search, AlertTriangle, Plus, PackageCheck, Boxes, X, DollarSign, History, SlidersHorizontal } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/axios';
import useAuthStore from '../../store/authStore';

export default function Inventory() {
  const { t, i18n } = useTranslation();
  const { user } = useAuthStore();
  const [inventoryItems, setInventoryItems] = useState([]);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');

  // Receive Stock / Delivery Modal
  const [isReceiveModalOpen, setIsReceiveModalOpen] = useState(false);
  const [selectedItemForReceive, setSelectedItemForReceive] = useState(null);
  const [receiveQuantity, setReceiveQuantity] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [receiveNote, setReceiveNote] = useState('');
  const [receiveLoading, setReceiveLoading] = useState(false);

  // Stock Adjustment / Spillage Modal
  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState(false);
  const [selectedItemForAdjust, setSelectedItemForAdjust] = useState(null);
  const [adjustType, setAdjustType] = useState('adjustment'); // 'adjustment' | 'spillage'
  const [adjustQty, setAdjustQty] = useState('');
  const [adjustReason, setAdjustReason] = useState('');
  const [adjustLoading, setAdjustLoading] = useState(false);

  // Transaction Audit History Modal
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [selectedItemForHistory, setSelectedItemForHistory] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // New Raw Inventory Item Modal
  const [isNewItemModalOpen, setIsNewItemModalOpen] = useState(false);
  const [newItemForm, setNewItemForm] = useState({
    item_name: '',
    item_name_ti: '',
    category: 'Kitchen Meat',
    unit: 'kg',
    stock_quantity: '0.0000',
    unit_cost: '0.00',
    alert_threshold: '5.0000'
  });
  const [newItemLoading, setNewItemLoading] = useState(false);

  const isSuperAdmin = user?.role === 'superadmin' || user?.is_superuser;
  const isTigrinya = i18n.language === 'ti';

  useEffect(() => {
    fetchInventory();
  }, []);

  const fetchInventory = async () => {
    try {
      const res = await api.get('inventory/');
      setInventoryItems(res.data);
    } catch (error) {
      toast.error('Failed to load raw inventory items.');
    }
  };

  const categories = useMemo(() => {
    const set = new Set();
    inventoryItems.forEach(item => {
      if (item.category) set.add(item.category);
    });
    return Array.from(set);
  }, [inventoryItems]);

  const filteredItems = useMemo(() => {
    return inventoryItems.filter(item => {
      const searchLower = search.toLowerCase();
      const matchEn = item.item_name.toLowerCase().includes(searchLower);
      const matchTi = item.item_name_ti ? item.item_name_ti.toLowerCase().includes(searchLower) : false;
      const matchCat = selectedCategory === 'all' || item.category === selectedCategory;
      return (matchEn || matchTi) && matchCat;
    });
  }, [inventoryItems, search, selectedCategory]);

  const totalAssetValue = useMemo(() => {
    return inventoryItems.reduce((sum, item) => {
      return sum + (parseFloat(item.stock_quantity || 0) * parseFloat(item.unit_cost || 0));
    }, 0);
  }, [inventoryItems]);

  const lowStockCount = useMemo(() => {
    return inventoryItems.filter(item => parseFloat(item.stock_quantity || 0) <= parseFloat(item.alert_threshold || 0)).length;
  }, [inventoryItems]);

  // Open Receive Stock Modal
  const openReceiveModal = (item) => {
    setSelectedItemForReceive(item);
    setReceiveQuantity('');
    setPurchasePrice(parseFloat(item.unit_cost || 0).toFixed(2));
    setReceiveNote('');
    setIsReceiveModalOpen(true);
  };

  // Submit Restock (Calculates Moving Weighted Average Cost)
  const handleConfirmReceive = async (e) => {
    e.preventDefault();
    if (!selectedItemForReceive) return;

    const addQty = parseFloat(receiveQuantity);
    const cost = parseFloat(purchasePrice);
    if (isNaN(addQty) || addQty <= 0) return toast.error('Enter a valid incoming quantity.');
    if (isNaN(cost) || cost < 0) return toast.error('Enter a valid purchase price.');

    setReceiveLoading(true);
    try {
      const res = await api.post(`inventory/${selectedItemForReceive.id}/receive_stock/`, {
        quantity: addQty,
        purchase_price: cost,
        note: receiveNote.trim()
      });

      toast.success(res.data.message || 'Stock received and Weighted Average Cost updated!');
      setIsReceiveModalOpen(false);
      fetchInventory();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to update stock.');
    } finally {
      setReceiveLoading(false);
    }
  };

  // Open Adjust Modal
  const openAdjustModal = (item) => {
    setSelectedItemForAdjust(item);
    setAdjustType('adjustment');
    setAdjustQty('');
    setAdjustReason('');
    setIsAdjustModalOpen(true);
  };

  // Submit Adjustment / Spillage
  const handleConfirmAdjust = async (e) => {
    e.preventDefault();
    if (!selectedItemForAdjust) return;

    const qty = parseFloat(adjustQty);
    if (isNaN(qty) || qty === 0) return toast.error('Enter a non-zero quantity change.');

    setAdjustLoading(true);
    try {
      const res = await api.post(`inventory/${selectedItemForAdjust.id}/adjust_stock/`, {
        type: adjustType,
        quantity_change: qty,
        reason: adjustReason.trim()
      });

      toast.success(res.data.message || 'Stock adjustment logged successfully.');
      setIsAdjustModalOpen(false);
      fetchInventory();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to adjust stock.');
    } finally {
      setAdjustLoading(false);
    }
  };

  // Open History Audit Modal
  const openHistoryModal = async (item) => {
    setSelectedItemForHistory(item);
    setIsHistoryModalOpen(true);
    setHistoryLoading(true);
    try {
      const res = await api.get(`inventory/${item.id}/transactions/`);
      setTransactions(res.data || []);
    } catch (err) {
      toast.error('Failed to load transaction history.');
    } finally {
      setHistoryLoading(false);
    }
  };

  // Create New Raw Item
  const handleCreateNewItem = async (e) => {
    e.preventDefault();
    if (!newItemForm.item_name.trim()) return toast.error('Item name is required.');

    setNewItemLoading(true);
    try {
      await api.post('inventory/', {
        item_name: newItemForm.item_name.trim(),
        item_name_ti: newItemForm.item_name_ti ? newItemForm.item_name_ti.trim() : null,
        category: newItemForm.category.trim(),
        unit: newItemForm.unit,
        stock_quantity: parseFloat(newItemForm.stock_quantity || 0),
        unit_cost: parseFloat(newItemForm.unit_cost || 0),
        alert_threshold: parseFloat(newItemForm.alert_threshold || 5)
      });

      toast.success(`Raw inventory item "${newItemForm.item_name}" registered!`);
      setIsNewItemModalOpen(false);
      setNewItemForm({
        item_name: '',
        item_name_ti: '',
        category: 'Kitchen Meat',
        unit: 'kg',
        stock_quantity: '0.0000',
        unit_cost: '0.00',
        alert_threshold: '5.0000'
      });
      fetchInventory();
    } catch (err) {
      toast.error('Failed to register raw inventory item.');
    } finally {
      setNewItemLoading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto flex flex-col h-full space-y-6 pb-8">

      {/* Top Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 shrink-0">
        <div>
          <h1 className="text-2xl font-bold text-text-main flex items-center gap-2">
            <Boxes className="text-brand-orange" size={26} />
            {t('inventory_management') || 'Raw Storeroom Inventory'}
          </h1>
          <p className="text-text-muted text-xs md:text-sm mt-0.5">
            {t('inventory_desc') || 'Manage stock, track purchase price variations via weighted average costing, and log adjustments.'}
          </p>
        </div>

        {isSuperAdmin && (
          <button
            onClick={() => setIsNewItemModalOpen(true)}
            className="flex items-center gap-2 bg-brand-orange hover:bg-brand-orange-hover text-white px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm shadow-md shadow-brand-orange/20 active:scale-95 transition-all"
          >
            <Plus size={18} /> Register Storeroom Item
          </button>
        )}
      </div>

      {/* KPI Cards: Valuation & Low Stock Alerts */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 shrink-0">
        <div className="bg-surface p-5 rounded-3xl border border-border-light shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-brand-orange-light text-brand-orange flex items-center justify-center shrink-0">
            <Boxes size={24} />
          </div>
          <div>
            <div className="text-text-muted text-xs font-bold uppercase tracking-wider">Total Raw Items</div>
            <div className="text-xl sm:text-2xl font-extrabold font-mono text-text-main mt-0.5">
              {inventoryItems.length} items
            </div>
          </div>
        </div>

        <div className="bg-surface p-5 rounded-3xl border border-border-light shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <DollarSign size={24} />
          </div>
          <div>
            <div className="text-text-muted text-xs font-bold uppercase tracking-wider">Total Stock Asset Value</div>
            <div className="text-xl sm:text-2xl font-extrabold font-mono text-emerald-600 dark:text-emerald-400 mt-0.5">
              {totalAssetValue.toFixed(2)} Nfk
            </div>
          </div>
        </div>

        <div className={`p-5 rounded-3xl border shadow-sm flex items-center gap-4 ${lowStockCount > 0
          ? 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-300 dark:border-rose-900'
          : 'bg-surface border-border-light'
          }`}>
          <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${lowStockCount > 0
            ? 'bg-rose-100 dark:bg-rose-900 text-rose-600 dark:text-rose-300'
            : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400'
            }`}>
            <AlertTriangle size={24} />
          </div>
          <div>
            <div className="text-text-muted text-xs font-bold uppercase tracking-wider">Low Stock Warnings</div>
            <div className={`text-xl sm:text-2xl font-extrabold font-mono mt-0.5 ${lowStockCount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-text-main'}`}>
              {lowStockCount} items
            </div>
          </div>
        </div>
      </div>

      {/* Filter Ribbon & Search HUD */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-surface p-3 rounded-2xl border border-border-light shadow-sm shrink-0">
        <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar w-full sm:w-auto">
          <button
            onClick={() => setSelectedCategory('all')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${selectedCategory === 'all'
              ? 'bg-brand-orange text-white shadow-sm'
              : 'text-text-muted hover:text-text-main'
              }`}
          >
            All Storeroom ({inventoryItems.length})
          </button>
          {categories.map(cat => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${selectedCategory === cat
                ? 'bg-brand-orange text-white shadow-sm'
                : 'text-text-muted hover:text-text-main'
                }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" size={16} />
          <input
            type="text"
            placeholder="Search raw items..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-xs text-text-main"
          />
        </div>
      </div>

      {/* Inventory Items Table */}
      <div className="bg-surface border border-border-light rounded-3xl shadow-sm overflow-hidden flex-1 flex flex-col">
        <div className="overflow-x-auto flex-1">
          <table className="w-full text-left border-collapse min-w-[850px] text-xs">
            <thead>
              <tr className="bg-bg-main border-b border-border-light text-text-muted uppercase font-mono tracking-wider">
                <th className="p-4 font-semibold">Status</th>
                <th className="p-4 font-semibold">Raw Item Description</th>
                <th className="p-4 font-semibold">Category</th>
                <th className="p-4 font-semibold">Current Stock</th>
                <th className="p-4 font-semibold">Weighted Avg Cost</th>
                <th className="p-4 font-semibold">Total Value</th>
                <th className="p-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-light font-mono">
              {filteredItems.map(item => {
                const stock = parseFloat(item.stock_quantity || 0);
                const threshold = parseFloat(item.alert_threshold || 0);
                const cost = parseFloat(item.unit_cost || 0);
                const isLow = stock <= threshold;
                const lineVal = stock * cost;

                const displayName = (isTigrinya && item.item_name_ti) ? item.item_name_ti : item.item_name;

                return (
                  <tr key={item.id} className={`hover:bg-gray-50/50 dark:hover:bg-stone-800/30 transition-colors ${isLow ? 'bg-rose-50/30 dark:bg-rose-950/20' : ''}`}>
                    <td className="p-4">
                      {isLow ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                          ⚠️ Low Stock
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                          ● In Stock
                        </span>
                      )}
                    </td>
                    <td className="p-4 font-bold font-sans text-text-main text-sm">
                      {displayName}
                      {item.item_name_ti && (
                        <span className="text-xs text-text-muted font-normal block font-sans">
                          {isTigrinya ? item.item_name : item.item_name_ti}
                        </span>
                      )}
                    </td>
                    <td className="p-4 text-text-muted font-sans">{item.category || 'General'}</td>
                    <td className={`p-4 font-bold text-sm ${isLow ? 'text-rose-600 dark:text-rose-400' : 'text-text-main'}`}>
                      {stock.toFixed(2)} <span className="text-xs font-normal text-text-muted font-sans">{item.unit}</span>
                    </td>
                    <td className="p-4 text-text-muted font-sans">
                      {cost.toFixed(2)} Nfk
                      <span className="text-[10px] text-text-muted block font-mono">AVCO</span>
                    </td>
                    <td className="p-4 font-bold text-brand-orange">{lineVal.toFixed(2)} Nfk</td>
                    <td className="p-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openHistoryModal(item)}
                          className="p-1.5 text-text-muted hover:text-brand-orange hover:bg-brand-orange-light rounded-xl transition-all"
                          title="View Audit History & Purchase Batches"
                        >
                          <History size={16} />
                        </button>

                        {isSuperAdmin && (
                          <>
                            <button
                              type="button"
                              onClick={() => openAdjustModal(item)}
                              className="px-2.5 py-1.5 bg-surface border border-border-light text-text-main hover:bg-gray-100 dark:hover:bg-stone-800 rounded-xl text-xs font-bold transition-all shadow-sm flex items-center gap-1"
                              title="Count Correction or Spillage / Breakage"
                            >
                              <SlidersHorizontal size={13} /> Adjust
                            </button>

                            <button
                              type="button"
                              onClick={() => openReceiveModal(item)}
                              className="px-3 py-1.5 bg-brand-orange-light text-brand-orange hover:bg-brand-orange hover:text-white rounded-xl text-xs font-bold transition-all shadow-sm active:scale-95 flex items-center gap-1"
                              title="Receive stock at supplier purchase price"
                            >
                              <Plus size={14} /> Receive
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredItems.length === 0 && (
                <tr>
                  <td colSpan="7" className="p-12 text-center text-text-muted font-sans text-sm">
                    No raw inventory items found. Click &quot;Register Storeroom Item&quot; to add raw ingredients.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL 1: RECEIVE STOCK / INCOMING DELIVERY (Weighted Average Costing) */}
      {isReceiveModalOpen && selectedItemForReceive && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[999] flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-surface p-6 sm:p-8 rounded-[2.5rem] w-full max-w-md shadow-2xl border border-border-light scale-in-center relative">
            <button
              onClick={() => setIsReceiveModalOpen(false)}
              className="absolute top-4 right-4 p-2 text-text-muted hover:text-text-main bg-gray-100 dark:bg-stone-800 rounded-full"
            >
              <X size={18} />
            </button>

            <div className="text-center mb-6">
              <div className="w-14 h-14 bg-brand-orange-light text-brand-orange rounded-2xl flex items-center justify-center mx-auto mb-2 border border-brand-orange/30">
                <PackageCheck size={28} />
              </div>
              <h2 className="text-xl font-bold text-text-main">Receive Stock / Delivery</h2>
              <p className="text-xs text-text-muted mt-0.5">
                {selectedItemForReceive.item_name} (Current: {parseFloat(selectedItemForReceive.stock_quantity).toFixed(2)} {selectedItemForReceive.unit} @ {parseFloat(selectedItemForReceive.unit_cost).toFixed(2)} Nfk)
              </p>
            </div>

            <form onSubmit={handleConfirmReceive} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">
                  Incoming Quantity ({selectedItemForReceive.unit}) *
                </label>
                <input
                  type="number"
                  step="0.0001"
                  autoFocus
                  required
                  placeholder={`e.g. 10 ${selectedItemForReceive.unit}`}
                  value={receiveQuantity}
                  onChange={(e) => setReceiveQuantity(e.target.value)}
                  className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange font-bold text-base text-text-main font-mono"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">
                  Purchase Unit Cost (Nfk / {selectedItemForReceive.unit}) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={purchasePrice}
                  onChange={(e) => setPurchasePrice(e.target.value)}
                  className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange font-bold text-sm text-text-main font-mono"
                />
                <p className="text-[10px] text-text-muted mt-1 leading-relaxed">
                  Moving Weighted Average Cost (AVCO) updates automatically based on this purchase price and your remaining stock.
                </p>
              </div>

              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">
                  Supplier / Invoice Note (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Asmara Brewery Inv #412"
                  value={receiveNote}
                  onChange={(e) => setReceiveNote(e.target.value)}
                  className="w-full p-2.5 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-xs text-text-main"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsReceiveModalOpen(false)}
                  className="flex-1 py-3 bg-gray-100 dark:bg-stone-800 text-text-muted rounded-xl font-bold text-xs hover:bg-gray-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={receiveLoading}
                  className="flex-[2] py-3 bg-brand-orange text-white rounded-xl font-bold text-xs hover:bg-brand-orange-hover shadow-md shadow-brand-orange/25 transition-all active:scale-95 disabled:opacity-50"
                >
                  {receiveLoading ? 'Calculating AVCO...' : 'Confirm Stock Addition'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: ADJUST STOCK / SPILLAGE LOGGING */}
      {isAdjustModalOpen && selectedItemForAdjust && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[999] flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-surface p-6 sm:p-8 rounded-[2.5rem] w-full max-w-md shadow-2xl border border-border-light scale-in-center relative">
            <button
              onClick={() => setIsAdjustModalOpen(false)}
              className="absolute top-4 right-4 p-2 text-text-muted hover:text-text-main bg-gray-100 dark:bg-stone-800 rounded-full"
            >
              <X size={18} />
            </button>

            <div className="text-center mb-6">
              <div className="w-14 h-14 bg-amber-500/10 text-brand-orange rounded-2xl flex items-center justify-center mx-auto mb-2 border border-brand-orange/30">
                <SlidersHorizontal size={26} />
              </div>
              <h2 className="text-xl font-bold text-text-main">Stock Adjustment</h2>
              <p className="text-xs text-text-muted mt-0.5">
                {selectedItemForAdjust.item_name} (Current: {parseFloat(selectedItemForAdjust.stock_quantity).toFixed(2)} {selectedItemForAdjust.unit})
              </p>
            </div>

            <form onSubmit={handleConfirmAdjust} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">
                  Adjustment Type
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAdjustType('adjustment')}
                    className={`py-2 rounded-xl text-xs font-bold transition-all border ${adjustType === 'adjustment'
                      ? 'bg-brand-orange text-white border-brand-orange shadow-sm'
                      : 'bg-bg-main text-text-muted border-border-light'
                      }`}
                  >
                    Count Correction (±)
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdjustType('spillage')}
                    className={`py-2 rounded-xl text-xs font-bold transition-all border ${adjustType === 'spillage'
                      ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                      : 'bg-bg-main text-text-muted border-border-light'
                      }`}
                  >
                    Spillage / Breakage (-)
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">
                  {adjustType === 'spillage' ? `Wastage Amount (${selectedItemForAdjust.unit}) *` : `Quantity Change (${selectedItemForAdjust.unit}) *`}
                </label>
                <input
                  type="number"
                  step="0.0001"
                  autoFocus
                  required
                  placeholder={adjustType === 'spillage' ? 'e.g. 1.0 (will be subtracted)' : 'e.g. -2.0 or +3.0'}
                  value={adjustQty}
                  onChange={(e) => setAdjustQty(e.target.value)}
                  className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange font-bold text-base text-text-main font-mono"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">
                  Reason / Audit Log Note *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Bottle fell behind bar, Weekly physical count variance"
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  className="w-full p-2.5 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-xs text-text-main"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAdjustModalOpen(false)}
                  className="flex-1 py-3 bg-gray-100 dark:bg-stone-800 text-text-muted rounded-xl font-bold text-xs hover:bg-gray-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={adjustLoading}
                  className="flex-[2] py-3 bg-brand-orange text-white rounded-xl font-bold text-xs hover:bg-brand-orange-hover shadow-md shadow-brand-orange/25 transition-all active:scale-95 disabled:opacity-50"
                >
                  {adjustLoading ? 'Logging...' : 'Save Adjustment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: AUDIT HISTORY & PURCHASE TRANSACTIONS */}
      {isHistoryModalOpen && selectedItemForHistory && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[999] flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-surface p-6 sm:p-8 rounded-[2.5rem] w-full max-w-2xl shadow-2xl border border-border-light scale-in-center flex flex-col max-h-[85vh]">
            <div className="flex justify-between items-center pb-3 border-b border-border-light shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-brand-orange-light text-brand-orange flex items-center justify-center shrink-0">
                  <History size={20} />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-text-main">
                    Stock Audit Log: {selectedItemForHistory.item_name}
                  </h2>
                  <p className="text-xs text-text-muted font-mono">
                    Current: {parseFloat(selectedItemForHistory.stock_quantity).toFixed(2)} {selectedItemForHistory.unit} • AVCO Cost: {parseFloat(selectedItemForHistory.unit_cost).toFixed(2)} Nfk
                  </p>
                </div>
              </div>

              <button
                onClick={() => setIsHistoryModalOpen(false)}
                className="p-1.5 text-text-muted hover:text-text-main bg-bg-main rounded-full"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-3 divide-y divide-border-light text-xs font-mono">
              {historyLoading ? (
                <div className="p-8 text-center text-brand-orange font-bold animate-pulse">Loading transaction history...</div>
              ) : transactions.length > 0 ? (
                transactions.map(tx => {
                  const isPositive = parseFloat(tx.quantity_change) > 0;
                  const typeLabel = tx.transaction_type === 'purchase' ? 'Stock In (Purchase)' : tx.transaction_type === 'spillage' ? 'Spillage / Breakage' : 'Audit Adjustment';

                  return (
                    <div key={tx.id} className="py-2.5 flex justify-between items-center">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${tx.transaction_type === 'purchase'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                            : tx.transaction_type === 'spillage'
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                              : 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                            }`}>
                            {typeLabel}
                          </span>
                          <span className="text-text-muted text-[11px] font-sans">
                            {new Date(tx.created_at).toLocaleDateString()} {new Date(tx.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                          {tx.username && <span className="text-text-muted text-[11px]">@{tx.username}</span>}
                        </div>
                        {tx.reason && <div className="text-[11px] text-text-main font-sans mt-0.5">{tx.reason}</div>}
                      </div>

                      <div className="text-right">
                        <div className={`font-bold text-sm ${isPositive ? 'text-emerald-600' : 'text-rose-500'}`}>
                          {isPositive ? '+' : ''}{parseFloat(tx.quantity_change).toFixed(2)} {selectedItemForHistory.unit}
                        </div>
                        <div className="text-[10px] text-text-muted">
                          @ {parseFloat(tx.unit_price).toFixed(2)} Nfk (Tot: {parseFloat(tx.total_cost).toFixed(2)} Nfk)
                        </div>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="p-8 text-center text-text-muted font-sans">
                  No stock transactions logged yet for this item.
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-border-light shrink-0 flex justify-end">
              <button
                type="button"
                onClick={() => setIsHistoryModalOpen(false)}
                className="w-full py-2.5 bg-bg-main border border-border-light text-text-main rounded-xl font-bold text-xs"
              >
                Close History
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: REGISTER NEW RAW INVENTORY ITEM */}
      {isNewItemModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[999] flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-surface p-6 sm:p-8 rounded-[2.5rem] w-full max-w-md shadow-2xl border border-border-light scale-in-center relative">
            <button
              onClick={() => setIsNewItemModalOpen(false)}
              className="absolute top-4 right-4 p-2 text-text-muted hover:text-text-main bg-gray-100 dark:bg-stone-800 rounded-full"
            >
              <X size={18} />
            </button>

            <div className="text-center mb-6">
              <div className="w-14 h-14 bg-brand-orange-light text-brand-orange rounded-2xl flex items-center justify-center mx-auto mb-2 border border-brand-orange/30">
                <Plus size={28} />
              </div>
              <h2 className="text-xl font-bold text-text-main">Register Storeroom Item</h2>
              <p className="text-xs text-text-muted mt-0.5">Define raw stock (e.g. Meat, Buns, Bottles, Coffee beans).</p>
            </div>

            <form onSubmit={handleCreateNewItem} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">Item Name (EN) *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Minced Beef Meat, Asmara Gin 750ml"
                  value={newItemForm.item_name}
                  onChange={(e) => setNewItemForm({ ...newItemForm, item_name: e.target.value })}
                  className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-sm font-bold text-text-main"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">Item Name (ትግርኛ - Optional)</label>
                <input
                  type="text"
                  placeholder="ኣብነት፡ ዝተጠሓነ ስጋ፡ ናይ ኣስመራ ጂን"
                  value={newItemForm.item_name_ti}
                  onChange={(e) => setNewItemForm({ ...newItemForm, item_name_ti: e.target.value })}
                  className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-sm font-bold text-text-main"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">Category *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Meat, Spirits, Bakery"
                    value={newItemForm.category}
                    onChange={(e) => setNewItemForm({ ...newItemForm, category: e.target.value })}
                    className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-xs text-text-main"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">Unit of Measure *</label>
                  <select
                    value={newItemForm.unit}
                    onChange={(e) => setNewItemForm({ ...newItemForm, unit: e.target.value })}
                    className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-xs font-bold text-text-main cursor-pointer"
                  >
                    <option value="bottle">Bottle</option>
                    <option value="can">Can</option>
                    <option value="kg">Kilogram (kg)</option>
                    <option value="g">Gram (g)</option>
                    <option value="liter">Liter (L)</option>
                    <option value="ml">Milliliter (ml)</option>
                    <option value="pcs">Pieces (pcs)</option>
                    <option value="box">Box / Crate</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">Initial Qty</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={newItemForm.stock_quantity}
                    onChange={(e) => setNewItemForm({ ...newItemForm, stock_quantity: e.target.value })}
                    className="w-full p-2.5 bg-bg-main border border-border-light rounded-xl font-mono text-xs text-text-main"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">Unit Cost (Nfk)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={newItemForm.unit_cost}
                    onChange={(e) => setNewItemForm({ ...newItemForm, unit_cost: e.target.value })}
                    className="w-full p-2.5 bg-bg-main border border-border-light rounded-xl font-mono text-xs text-text-main"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">Low Alert</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={newItemForm.alert_threshold}
                    onChange={(e) => setNewItemForm({ ...newItemForm, alert_threshold: e.target.value })}
                    className="w-full p-2.5 bg-bg-main border border-border-light rounded-xl font-mono text-xs text-text-main"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsNewItemModalOpen(false)}
                  className="flex-1 py-3 bg-gray-100 dark:bg-stone-800 text-text-muted rounded-xl font-bold text-xs hover:bg-gray-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={newItemLoading}
                  className="flex-[2] py-3 bg-brand-orange text-white rounded-xl font-bold text-xs hover:bg-brand-orange-hover shadow-md shadow-brand-orange/25 transition-all active:scale-95 disabled:opacity-50"
                >
                  {newItemLoading ? 'Saving...' : 'Register Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}