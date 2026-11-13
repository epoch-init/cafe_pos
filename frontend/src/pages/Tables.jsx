import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Coffee, Plus, Banknote, X, AlertCircle, MonitorSmartphone, CheckCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../lib/axios';
import useAuthStore from '../store/authStore';

export default function Tables() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const [tables, setTables] = useState([]);
  const [selectedTable, setSelectedTable] = useState(null);

  // Modals
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isSettleModalOpen, setIsSettleModalOpen] = useState(false);

  // Settlement Form State
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [amountTendered, setAmountTendered] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchTables();
    const interval = setInterval(fetchTables, 10000);
    return () => clearInterval(interval);
  }, []);

  const fetchTables = async () => {
    try {
      const res = await api.get('tables/');
      setTables(res.data);
    } catch (error) {
      toast.error('Failed to load tables');
    }
  };

  const handleTableClick = (table) => {
    if (table.status === 'free') {
      navigate(`/?table_id=${table.id}`);
    } else {
      setSelectedTable(table);
      setAmountTendered(parseFloat(table.running_total).toFixed(2));
      setIsDetailModalOpen(true);
    }
  };

  const handleConfirmSettle = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post(`tables/${selectedTable.id}/settle_payment/`, {
        payment_method: paymentMethod,
        paid_amount: amountTendered
      });
      toast.success(`Table ${selectedTable.name} settled and closed!`);

      // Print final settlement receipt if desired
      window.print();

      setIsSettleModalOpen(false);
      setIsDetailModalOpen(false);
      fetchTables();
    } catch (error) {
      toast.error(error.response?.data?.error || 'Failed to settle table');
    } finally {
      setLoading(false);
    }
  };

  const runningTotal = selectedTable ? parseFloat(selectedTable.running_total) : 0;
  const tendered = parseFloat(amountTendered) || 0;
  const changeDue = tendered >= runningTotal ? tendered - runningTotal : 0;

  return (
    <div className="flex-1 flex flex-col h-full bg-bg-main">

      <header className="px-6 md:px-8 py-6 shrink-0 border-b border-border-light bg-surface flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-text-main">Dining Floor & Tabs</h1>
          <p className="text-text-muted text-sm">Add rounds to active tables or settle customer bills.</p>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-6 md:p-8">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 md:gap-6">

          {/* Quick Walk-in */}
          <div
            onClick={() => navigate('/')}
            className="aspect-square bg-gradient-to-br from-gray-800 to-black rounded-2xl p-4 cursor-pointer hover:-translate-y-1 hover:shadow-xl transition-all active:scale-95 flex flex-col items-center justify-center text-white border-2 border-transparent hover:border-gray-600 shadow-sm group"
          >
            <MonitorSmartphone size={40} className="mb-2 opacity-80 group-hover:opacity-100 transition-opacity" />
            <span className="font-bold text-center leading-tight">Quick<br />Walk-in</span>
          </div>

          {/* Tables */}
          {tables.map(table => (
            <div
              key={table.id}
              onClick={() => handleTableClick(table)}
              className={`aspect-square rounded-2xl p-4 cursor-pointer hover:-translate-y-1 hover:shadow-xl transition-all active:scale-95 flex flex-col items-center justify-center border-2 shadow-sm relative overflow-hidden group
                ${table.status === 'free'
                  ? 'bg-surface border-border-light hover:border-brand-orange text-text-main'
                  : 'bg-brand-orange-light border-brand-orange text-brand-orange'
                }`}
            >
              {table.status === 'occupied' && (
                <div className="absolute top-2 right-2 w-2 h-2 rounded-full bg-brand-orange animate-pulse"></div>
              )}

              <span className="font-serif text-3xl md:text-4xl font-bold mb-1 group-hover:scale-110 transition-transform">
                {table.name}
              </span>

              {table.status === 'occupied' ? (
                <span className="font-bold text-sm bg-white/50 dark:bg-black/30 px-2 py-1 rounded-md">
                  {parseFloat(table.running_total).toFixed(2)} Nfk
                </span>
              ) : (
                <span className="text-text-muted font-medium text-sm">Free</span>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* 1. Occupied Table Option Modal */}
      {isDetailModalOpen && selectedTable && (() => {
        const hasPermission = user.role === 'admin' || user.username === selectedTable.opener_username;

        return (
          <div className="fixed inset-0 bg-text-main/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in">
            <div className="bg-surface p-6 sm:p-8 rounded-3xl w-full max-w-sm shadow-2xl border border-border-light scale-in-center relative">

              <button onClick={() => setIsDetailModalOpen(false)} className="absolute top-4 right-4 p-2 text-text-muted hover:text-text-main bg-gray-100 dark:bg-stone-800 rounded-full">
                <X size={20} />
              </button>

              <div className="text-center mb-6 mt-2">
                <div className="w-16 h-16 bg-brand-orange-light rounded-full flex items-center justify-center mx-auto mb-3 text-brand-orange">
                  <Coffee size={32} />
                </div>
                <h2 className="text-2xl font-bold text-text-main mb-1">Table {selectedTable.name}</h2>
                <p className="text-sm text-text-muted">Server: <span className="font-bold text-text-main">{selectedTable.opener_username}</span></p>
              </div>

              <div className="bg-bg-main p-4 rounded-xl border border-border-light mb-6 flex justify-between items-center">
                <span className="font-semibold text-text-muted">Total (All Rounds):</span>
                <span className="text-2xl font-extrabold text-brand-orange">{parseFloat(selectedTable.running_total).toFixed(2)} Nfk</span>
              </div>

              {!hasPermission && (
                <div className="mb-6 bg-red-50 text-red-600 p-3 rounded-xl border border-red-100 flex gap-3 items-start text-sm">
                  <AlertCircle size={18} className="shrink-0 mt-0.5" />
                  <p>Only the server who opened this tab ({selectedTable.opener_username}) or an Admin can manage it.</p>
                </div>
              )}

              <div className="flex gap-3">
                <button
                  onClick={() => navigate(`/?table_id=${selectedTable.id}`)}
                  disabled={!hasPermission}
                  className="flex-1 py-3.5 bg-bg-main border border-border-light text-text-main font-bold rounded-xl flex items-center justify-center gap-2 hover:bg-gray-100 disabled:opacity-50"
                >
                  <Plus size={18} /> Add Round
                </button>
                <button
                  onClick={() => setIsSettleModalOpen(true)}
                  disabled={!hasPermission}
                  className="flex-[2] py-3.5 bg-brand-orange text-white font-bold rounded-xl flex items-center justify-center gap-2 hover:bg-brand-orange-hover shadow-md shadow-brand-orange/30 disabled:opacity-50"
                >
                  <Banknote size={18} /> Settle & Pay
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 2. One-Step Settle Payment Modal */}
      {isSettleModalOpen && selectedTable && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[999] flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-surface p-6 sm:p-8 rounded-3xl w-full max-w-md shadow-2xl border border-border-light scale-in-center relative">

            <button onClick={() => setIsSettleModalOpen(false)} className="absolute top-4 right-4 p-2 text-text-muted hover:text-text-main bg-gray-100 dark:bg-stone-800 rounded-full">
              <X size={20} />
            </button>

            <h2 className="text-2xl font-bold text-text-main mb-1">Settle Table {selectedTable.name}</h2>
            <p className="text-text-muted text-sm mb-6">Finalize bill and free table for new customers.</p>

            <form onSubmit={handleConfirmSettle} className="space-y-4">

              <div className="p-4 bg-brand-orange-light/40 border border-brand-orange/30 rounded-2xl flex justify-between items-center">
                <span className="font-bold text-text-main">Total Bill Due:</span>
                <span className="text-3xl font-extrabold text-brand-orange">${runningTotal.toFixed(2)}</span>
              </div>

              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">Payment Method</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full p-3 bg-bg-main border border-border-light rounded-xl font-bold text-text-main outline-none focus:border-brand-orange"
                >
                  <option value="cash">💵 Cash</option>
                  <option value="card">💳 Card</option>
                  <option value="transfer">📱 Bank / Mobile Transfer</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">Amount Tendered</label>
                <input
                  type="number" step="0.01" required
                  value={amountTendered}
                  onChange={(e) => setAmountTendered(e.target.value)}
                  className="w-full p-3 bg-bg-main border border-border-light rounded-xl font-bold text-xl text-text-main outline-none focus:border-brand-orange"
                />
              </div>

              {paymentMethod === 'cash' && (
                <div className="p-3 bg-bg-main rounded-xl border border-border-light flex justify-between items-center text-sm">
                  <span className="text-text-muted font-bold">Change Due:</span>
                  <span className="font-extrabold text-lg text-green-600">${changeDue.toFixed(2)}</span>
                </div>
              )}

              <div className="flex gap-3 pt-4">
                <button type="button" onClick={() => setIsSettleModalOpen(false)} className="flex-1 py-3 bg-gray-100 dark:bg-stone-800 text-text-muted rounded-xl font-bold">Cancel</button>
                <button type="submit" disabled={loading} className="flex-[2] bg-brand-orange text-white rounded-xl font-bold py-3 hover:bg-brand-orange-hover shadow-md flex items-center justify-center gap-2">
                  <CheckCircle size={18} /> {loading ? 'Settling...' : 'Confirm Settle & Close'}
                </button>
              </div>

            </form>

          </div>
        </div>
      )}

    </div>
  );
}