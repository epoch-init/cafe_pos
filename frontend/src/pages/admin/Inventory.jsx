import { useState, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Search, AlertTriangle, Plus, PackageCheck, Boxes, X, DollarSign, Layers } from 'lucide-react';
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
  const [receiveUnitCost, setReceiveUnitCost] = useState('');
  const [receiveLoading, setReceiveLoading] = useState(false);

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
    setReceiveUnitCost(parseFloat(item.unit_cost || 0).toFixed(2));
    setIsReceiveModalOpen(true);
  };

  // Submit Restock / Delivery
  const handleConfirmReceive = async (e) => {
    e.preventDefault();
    if (!selectedItemForReceive) return;

    const addQty = parseFloat(receiveQuantity);
    const newCost = parseFloat(receiveUnitCost);
    if (isNaN(addQty) || addQty <= 0) return toast.error('Enter a valid incoming quantity.');

    setReceiveLoading(true);
    try {
      const updatedStock = parseFloat(selectedItemForReceive.stock_quantity) + addQty;
      await api.patch(`inventory/${selectedItemForReceive.id}/`, {
        stock_quantity: updatedStock,
        unit_cost: isNaN(newCost) ? selectedItemForReceive.unit_cost : newCost
      });

      toast.success(`Received ${addQty} ${selectedItemForReceive.unit} of ${selectedItemForReceive.item_name}!`);
      setIsReceiveModalOpen(false);
      fetchInventory();
    } catch (err) {
      toast.error('Failed to update inventory stock.');
    } finally {
      setReceiveLoading(false);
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
            {t('inventory_desc') || 'Manage raw goods (Meat, Buns, Whole Bottles, Coffee) deducted automatically via recipes.'}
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
          <table className="w-full text-left border-collapse min-w-[750px] text-xs">
            <thead>
              <tr className="bg-bg-main border-b border-border-light text-text-muted uppercase font-mono tracking-wider">
                <th className="p-4 font-semibold">Status</th>
                <th className="p-4 font-semibold">Raw Item Description</th>
                <th className="p-4 font-semibold">Category</th>
                <th className="p-4 font-semibold">Current Stock</th>
                <th className="p-4 font-semibold">Unit Cost</th>
                <th className="p-4 font-semibold">Total Value</th>
                {isSuperAdmin && <th className="p-4 font-semibold text-right">Receive Goods</th>}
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
                    <td className="p-4 text-text-muted font-sans">{cost.toFixed(2)} Nfk</td>
                    <td className="p-4 font-bold text-brand-orange">{lineVal.toFixed(2)} Nfk</td>
                    {isSuperAdmin && (
                      <td className="p-4 text-right">
                        <button
                          type="button"
                          onClick={() => openReceiveModal(item)}
                          className="px-3 py-1.5 bg-brand-orange-light text-brand-orange hover:bg-brand-orange hover:text-white rounded-xl text-xs font-bold transition-all shadow-sm active:scale-95 inline-flex items-center gap-1"
                          title="Log incoming shipment or purchase"
                        >
                          <Plus size={14} /> + Receive Stock
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}

              {filteredItems.length === 0 && (
                <tr>
                  <td colSpan={isSuperAdmin ? "7" : "6"} className="p-12 text-center text-text-muted font-sans text-sm">
                    No raw inventory items found. Click &quot;Register Storeroom Item&quot; to add raw ingredients.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL 1: RECEIVE STOCK / INCOMING DELIVERY */}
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
                {selectedItemForReceive.item_name} (Current: {parseFloat(selectedItemForReceive.stock_quantity).toFixed(2)} {selectedItemForReceive.unit})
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
                  Purchase Unit Cost (Nfk / {selectedItemForReceive.unit})
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={receiveUnitCost}
                  onChange={(e) => setReceiveUnitCost(e.target.value)}
                  className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange font-bold text-sm text-text-main font-mono"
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
                  {receiveLoading ? 'Updating Stock...' : 'Confirm Stock Addition'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: REGISTER NEW RAW INVENTORY ITEM */}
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