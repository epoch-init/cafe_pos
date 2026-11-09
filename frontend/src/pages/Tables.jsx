import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Coffee, Plus, Banknote, X, AlertCircle, MonitorSmartphone } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../lib/axios';
import useAuthStore from '../store/authStore';

export default function Tables() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const [tables, setTables] = useState([]);
  const [selectedTable, setSelectedTable] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchTables();
    // Optional: Set up polling here to refresh table statuses every X seconds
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
      // Navigate directly to POS with table_id in the URL
      navigate(`/?table_id=${table.id}`);
    } else {
      // Open modal to view tab details
      setSelectedTable(table);
      setIsModalOpen(true);
    }
  };

  const handleCloseTable = async () => {
    if (!selectedTable) return;
    if (!window.confirm(`Are you sure you want to close and pay Table ${selectedTable.name}?`)) return;

    setLoading(true);
    try {
      await api.post(`tables/${selectedTable.id}/close_table/`);
      toast.success(`Table ${selectedTable.name} closed successfully!`);
      setIsModalOpen(false);
      fetchTables();
    } catch (error) {
      toast.error(error.response?.data?.error || 'Failed to close table');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-bg-main">

      {/* Header */}
      <header className="px-6 md:px-8 py-6 shrink-0 border-b border-border-light bg-surface flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-text-main">Tables & Tabs</h1>
          <p className="text-text-muted text-sm">Manage dining floor and running orders</p>
        </div>
      </header>

      {/* Grid */}
      <div className="flex-1 overflow-y-auto p-6 md:p-8">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 md:gap-6">

          {/* Quick POS / Walk-in Card */}
          <div
            onClick={() => navigate('/')}
            className="aspect-square bg-gradient-to-br from-gray-800 to-black rounded-2xl p-4 cursor-pointer hover:-translate-y-1 hover:shadow-xl transition-all active:scale-95 flex flex-col items-center justify-center text-white border-2 border-transparent hover:border-gray-600 shadow-sm group"
          >
            <MonitorSmartphone size={40} className="mb-2 opacity-80 group-hover:opacity-100 transition-opacity" />
            <span className="font-bold text-center leading-tight">Quick<br />Walk-in</span>
          </div>

          {/* Table Cards */}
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
              {/* Opener Indicator */}
              {table.status === 'occupied' && (
                <div className="absolute top-2 right-2 w-2 h-2 rounded-full bg-brand-orange animate-pulse"></div>
              )}

              <span className="font-serif text-3xl md:text-4xl font-bold mb-1 group-hover:scale-110 transition-transform">
                {table.name}
              </span>

              {table.status === 'occupied' ? (
                <span className="font-bold text-sm bg-white/50 px-2 py-1 rounded-md">
                  {parseFloat(table.running_total).toFixed(2)} Nfk
                </span>
              ) : (
                <span className="text-text-muted font-medium text-sm">Free</span>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Occupied Table Modal */}
      {isModalOpen && selectedTable && (() => {
        const hasPermission = user.role === 'admin' || user.username === selectedTable.opener_username;

        return (
          <div className="fixed inset-0 bg-text-main/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in">
            <div className="bg-surface p-6 sm:p-8 rounded-3xl w-full max-w-sm shadow-2xl border border-border-light scale-in-center relative">

              <button onClick={() => setIsModalOpen(false)} className="absolute top-4 right-4 p-2 text-text-muted hover:text-text-main bg-gray-100 rounded-full transition-colors">
                <X size={20} />
              </button>

              <div className="text-center mb-6 mt-2">
                <div className="w-16 h-16 bg-brand-orange-light rounded-full flex items-center justify-center mx-auto mb-3 text-brand-orange">
                  <Coffee size={32} />
                </div>
                <h2 className="text-2xl font-bold text-text-main mb-1">Table {selectedTable.name}</h2>
                <p className="text-sm text-text-muted">Opened by: <span className="font-bold text-text-main">{selectedTable.opener_username}</span></p>
              </div>

              <div className="bg-bg-main p-4 rounded-xl border border-border-light mb-6 flex justify-between items-center">
                <span className="font-semibold text-text-muted">Running Total:</span>
                <span className="text-2xl font-extrabold text-brand-orange">{parseFloat(selectedTable.running_total).toFixed(2)} Nfk</span>
              </div>

              {!hasPermission && (
                <div className="mb-6 bg-red-50 text-red-600 p-3 rounded-xl border border-red-100 flex gap-3 items-start text-sm">
                  <AlertCircle size={18} className="shrink-0 mt-0.5" />
                  <p><strong>Permission Denied.</strong> Only the user who opened this tab ({selectedTable.opener_username}) or an Admin can modify it.</p>
                </div>
              )}

              <div className="flex gap-3">
                <button
                  onClick={() => navigate(`/?table_id=${selectedTable.id}`)}
                  disabled={!hasPermission}
                  className="flex-1 py-3.5 bg-bg-main border border-border-light text-text-main font-bold rounded-xl flex items-center justify-center gap-2 hover:bg-gray-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Plus size={18} /> Add
                </button>
                <button
                  onClick={handleCloseTable}
                  disabled={!hasPermission || loading}
                  className="flex-[2] py-3.5 bg-brand-orange text-white font-bold rounded-xl flex items-center justify-center gap-2 hover:bg-brand-orange-hover shadow-md shadow-brand-orange/30 transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Banknote size={18} /> {loading ? 'Closing...' : 'Close & Pay'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}