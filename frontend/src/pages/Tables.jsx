import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Coffee, Plus, Banknote, X, MonitorSmartphone,
  Lock, ArrowRightLeft, Printer, Ban, Clock, CheckCircle2
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../lib/axios';
import useAuthStore from '../store/authStore';
import useVenueStore from '../store/venueStore';
import ReceiptPreviewModal from '../components/ReceiptPreviewModal';

export default function Tables() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const venueName = useVenueStore((state) => state.venueName) || 'Zemen POS';
  const autoSettleOrders = useVenueStore((state) => state.autoSettleOrders);

  const [rawTables, setRawTables] = useState([]);
  const [staffUsers, setStaffUsers] = useState([]);
  const [selectedTable, setSelectedTable] = useState(null);

  const [walkinQueue, setWalkinQueue] = useState([]);
  const [selectedWalkinToSettle, setSelectedWalkinToSettle] = useState(null);
  const [settledReceiptData, setSettledReceiptData] = useState(null);

  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isSettleModalOpen, setIsSettleModalOpen] = useState(false);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [selectedTransferUserId, setSelectedTransferUserId] = useState('');

  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [amountTendered, setAmountTendered] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchTables();
    fetchStaff();
    fetchWalkinQueue();
    const interval = setInterval(() => {
      fetchTables();
      fetchWalkinQueue();
    }, 6000);
    return () => clearInterval(interval);
  }, []);

  const fetchTables = async () => {
    try {
      const res = await api.get('tables/');
      setRawTables(res.data);
    } catch (error) {
      toast.error('Failed to load tables');
    }
  };

  // Natural numeric ascending sort: 1, 2, ... 9, 10, 11 (preventing 1 and 10 side-by-side)
  const tables = useMemo(() => {
    return [...rawTables].sort((a, b) => {
      return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
    });
  }, [rawTables]);

  const fetchStaff = async () => {
    try {
      const res = await api.get('auth/public-users/');
      setStaffUsers(res.data);
    } catch (e) { }
  };

  const fetchWalkinQueue = async () => {
    try {
      const res = await api.get('pos/walkin-queue/');
      setWalkinQueue(res.data || []);
    } catch (e) { }
  };

  const isUserPrivileged = user?.role === 'admin' || user?.role === 'manager' || user?.role === 'superadmin' || user?.is_superuser;

  const handleTableClick = (table) => {
    if (table.status === 'free') {
      navigate(`/pos?table_id=${table.id}`);
      return;
    }

    const isOpener = table.opener_id === user?.id || table.opener_username === user?.username;
    const canAccess = isOpener || isUserPrivileged || user?.role === 'cashier';

    if (!canAccess) {
      toast.error(`Table ${table.name} is occupied and assigned to @${table.opener_username}.`, {
        icon: '🔒',
        duration: 3500
      });
      return;
    }

    setSelectedTable(table);
    setAmountTendered(parseFloat(table.running_total).toFixed(2));
    setIsDetailModalOpen(true);
  };

  const runningTotal = selectedTable ? parseFloat(selectedTable.running_total) : 0;
  const tendered = parseFloat(amountTendered) || 0;
  const changeDue = tendered >= runningTotal ? tendered - runningTotal : 0;

  const handleFreeTable = async (printReceipt = false) => {
    if (!selectedTable) return;
    setLoading(true);
    try {
      const res = await api.post(`tables/${selectedTable.id}/free_table/`, {
        print_receipt: printReceipt
      });
      toast.success(res.data.message || `Table ${selectedTable.name} freed.`);

      if (printReceipt && res.data.items) {
        setSettledReceiptData({
          tableName: `Table ${selectedTable.name}`,
          serverName: selectedTable.opener_username || user?.username,
          items: res.data.items,
          total: res.data.total,
          paidAmount: res.data.total,
          changeDue: 0.0,
          paymentMethod: 'Cash',
        });
      }

      setIsDetailModalOpen(false);
      fetchTables();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to free table.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmSettle = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await api.post(`tables/${selectedTable.id}/settle_payment/`, {
        payment_method: paymentMethod,
        paid_amount: amountTendered,
        print_receipt: true
      });
      toast.success(`Table ${selectedTable.name} settled and closed!`);

      setSettledReceiptData({
        tableName: `Table ${selectedTable.name}`,
        serverName: res.data.server || selectedTable.opener_username || user?.username,
        items: res.data.items || [],
        total: res.data.final_total || runningTotal,
        paidAmount: tendered,
        changeDue: paymentMethod === 'cash' ? changeDue : 0,
        paymentMethod: paymentMethod,
      });

      setIsSettleModalOpen(false);
      setIsDetailModalOpen(false);
      fetchTables();
    } catch (error) {
      toast.error(error.response?.data?.error || 'Failed to settle table');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmSettleWalkin = async (e) => {
    e.preventDefault();
    if (!selectedWalkinToSettle) return;

    setLoading(true);
    try {
      const res = await api.post('pos/settle-walkin/', {
        sale_id: selectedWalkinToSettle.id,
        payment_method: paymentMethod,
        paid_amount: amountTendered
      });
      toast.success(res.data.message || 'Walk-in order settled!');

      setSettledReceiptData({
        tableName: 'Walk-in',
        serverName: selectedWalkinToSettle.server || user?.username,
        items: res.data.items || [],
        total: res.data.total,
        paidAmount: res.data.paidAmount,
        changeDue: res.data.changeDue,
        paymentMethod: res.data.paymentMethod,
      });

      setSelectedWalkinToSettle(null);
      fetchWalkinQueue();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to settle walk-in order.');
    } finally {
      setLoading(false);
    }
  };

  const handleVoidWalkinOrder = async (walkin) => {
    if (!isUserPrivileged) {
      return toast.error('Permission Denied: Waitstaff cannot void orders.');
    }

    const reason = window.prompt(`Reason for voiding Walk-in Order #${walkin.id}:`, 'Customer Left / Cancelled');
    if (reason === null) return;

    try {
      await api.post('pos/void/', {
        sale_id: walkin.id,
        reason: reason.trim() || 'Walk-in Cancelled'
      });
      toast.success(`Walk-in Order #${walkin.id} voided and removed from queue.`);
      fetchWalkinQueue();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to void walk-in order.');
    }
  };

  const handleVoidCurrentTab = async () => {
    if (!selectedTable) return;
    if (!isUserPrivileged) {
      return toast.error('Permission Denied: Waitstaff are not authorized to void tabs.');
    }

    const reason = window.prompt(`Reason for voiding Table ${selectedTable.name} tab:`, 'Guest Left / Order Error');
    if (reason === null) return;

    setLoading(true);
    try {
      await api.post(`tables/${selectedTable.id}/void_tab/`, {
        reason: reason.trim() || 'Tab Cancelled'
      });

      toast.success(`Table ${selectedTable.name} tab voided and freed.`);
      setIsDetailModalOpen(false);
      fetchTables();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to void tab.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmTransfer = async (e) => {
    e.preventDefault();
    if (!selectedTransferUserId) {
      return toast.error('Select a staff member to receive this table.');
    }

    setLoading(true);
    try {
      const res = await api.post(`tables/${selectedTable.id}/transfer_table/`, {
        target_user_id: selectedTransferUserId
      });
      toast.success(res.data.message || 'Table handed over successfully!');
      setIsTransferModalOpen(false);
      setIsDetailModalOpen(false);
      fetchTables();
    } catch (error) {
      toast.error(error.response?.data?.error || 'Failed to transfer table');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-bg-main overflow-y-auto">

      <header className="px-6 md:px-8 py-5 shrink-0 border-b border-border-light bg-surface flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-text-main flex items-center gap-2">
            {t('dining_floor')}
          </h1>
          <p className="text-text-muted text-xs md:text-sm mt-0.5">
            {autoSettleOrders
              ? t('pay_as_you_go_desc')
              : 'Traditional Tab Mode: Open tabs settled at the end of the customer visit'}
          </p>
        </div>

        <div className="hidden sm:flex items-center gap-2 px-3.5 py-1.5 rounded-xl border border-border-light bg-bg-main text-xs font-mono font-bold">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span className="text-text-muted uppercase tracking-wider">{user?.role}:</span>
          <span className="text-text-main">@{user?.username}</span>
        </div>
      </header>

      <div className="p-6 md:p-8 space-y-6 flex-1">

        {/* Active Walk-in Queue */}
        {!autoSettleOrders && walkinQueue.length > 0 && (
          <div className="bg-surface rounded-3xl p-5 border border-amber-500/30 shadow-sm">
            <div className="flex items-center justify-between mb-3 pb-2 border-b border-border-light">
              <div className="flex items-center gap-2">
                <Clock size={18} className="text-brand-orange animate-pulse" />
                <h2 className="text-base font-bold text-text-main">
                  Active Walk-in Queue ({walkinQueue.length})
                </h2>
                <span className="text-xs text-text-muted">Tickets sent to kitchen; close when customer pays</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {walkinQueue.map(walkin => (
                <div
                  key={walkin.id}
                  className="p-4 rounded-2xl bg-bg-main border border-border-light flex flex-col justify-between hover:border-brand-orange/40 transition-all shadow-sm"
                >
                  <div>
                    <div className="flex justify-between items-start mb-1">
                      <span className="font-extrabold text-sm text-text-main">Walk-in #{walkin.id}</span>
                      <span className="font-extrabold font-mono text-sm text-brand-orange">
                        ${walkin.total.toFixed(2)} Nfk
                      </span>
                    </div>

                    <div className="text-[11px] text-text-muted font-mono mb-2">
                      @{walkin.server} • {new Date(walkin.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>

                    <div className="space-y-0.5 text-xs text-text-main mb-3">
                      {walkin.items?.map((it, idx) => (
                        <div key={idx} className="truncate text-[11px]">
                          <strong>{it.qty}x</strong> {it.name}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className={`grid ${isUserPrivileged ? 'grid-cols-2' : 'grid-cols-1'} gap-2 pt-2 border-t border-border-light`}>
                    {isUserPrivileged && (
                      <button
                        type="button"
                        onClick={() => handleVoidWalkinOrder(walkin)}
                        className="py-2 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1"
                      >
                        <Ban size={13} /> {t('cancel')}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedWalkinToSettle(walkin);
                        setAmountTendered(walkin.total.toFixed(2));
                      }}
                      className="py-2 bg-brand-orange hover:bg-brand-orange-hover text-white rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1 shadow-sm"
                    >
                      <Banknote size={13} /> {t('settle_pay')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Naturally Ordered Tables Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 md:gap-6">

          <div
            onClick={() => navigate('/pos')}
            className="aspect-square bg-gradient-to-br from-stone-800 to-stone-950 rounded-2xl p-4 cursor-pointer hover:-translate-y-1 hover:shadow-xl transition-all active:scale-95 flex flex-col items-center justify-center text-white border-2 border-transparent hover:border-brand-orange/60 shadow-sm group"
          >
            <MonitorSmartphone size={38} className="mb-2 opacity-80 group-hover:opacity-100 group-hover:scale-110 transition-all text-amber-400" />
            <span className="font-bold text-center leading-tight text-sm">
              {t('quick_walk_in')}
            </span>
          </div>

          {tables.map(table => {
            const isFree = table.status === 'free';
            const isMyTable = table.opener_id === user?.id || table.opener_username === user?.username;
            const isLocked = !isFree && !isMyTable && user?.role === 'waitstaff';

            return (
              <div
                key={table.id}
                onClick={() => handleTableClick(table)}
                className={`aspect-square rounded-2xl p-4 flex flex-col items-center justify-center border-2 shadow-sm relative overflow-hidden select-none transition-all duration-200
                  ${isFree
                    ? 'bg-surface border-border-light hover:border-brand-orange text-text-main cursor-pointer hover:-translate-y-1 hover:shadow-lg active:scale-95'
                    : isLocked
                      ? 'bg-surface/50 border-stone-300 dark:border-stone-800 text-text-muted opacity-65 cursor-not-allowed hover:border-red-400/40'
                      : autoSettleOrders
                        ? 'bg-amber-500/10 border-amber-500 text-text-main cursor-pointer hover:-translate-y-1 hover:shadow-xl active:scale-95'
                        : 'bg-brand-orange-light border-brand-orange text-brand-orange cursor-pointer hover:-translate-y-1 hover:shadow-xl active:scale-95'
                  }`}
              >
                {!isFree && (
                  <div className="absolute top-2.5 right-2.5 flex items-center gap-1">
                    {isLocked ? (
                      <span className="p-1 rounded-md bg-stone-200 dark:bg-stone-800 text-stone-500" title={`Locked by @${table.opener_username}`}>
                        <Lock size={12} />
                      </span>
                    ) : (
                      <span className={`w-2.5 h-2.5 rounded-full ${autoSettleOrders ? 'bg-amber-500' : 'bg-brand-orange'} animate-pulse shadow-[0_0_8px_currentColor]`} />
                    )}
                  </div>
                )}

                <span className={`font-serif text-3xl md:text-4xl font-bold mb-1 transition-transform ${isLocked ? 'text-stone-400' : 'group-hover:scale-110'}`}>
                  {table.name}
                </span>

                {isFree ? (
                  <span className="text-text-muted font-mono font-medium text-xs uppercase tracking-wider">{t('free')}</span>
                ) : (
                  <div className="flex flex-col items-center gap-0.5 text-center">
                    <span className="font-extrabold text-xs sm:text-sm bg-white/70 dark:bg-black/40 px-2 py-0.5 rounded-md">
                      {autoSettleOrders ? t('seated_paid') : `${parseFloat(table.running_total).toFixed(2)} Nfk`}
                    </span>
                    <span className="text-[10px] font-mono truncate max-w-[95px] opacity-80">
                      {isMyTable ? `● ${t('my_table')}` : `@${table.opener_username}`}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Occupied Table Management Modal */}
      {isDetailModalOpen && selectedTable && (() => {
        const isOpener = selectedTable.opener_id === user?.id || selectedTable.opener_username === user?.username;
        const canSettle = isOpener || isUserPrivileged || user?.role === 'cashier';
        const canTransfer = isOpener || isUserPrivileged;

        return (
          <div className="fixed inset-0 bg-text-main/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in">
            <div className="bg-surface p-6 sm:p-8 rounded-[2.5rem] w-full max-w-sm shadow-2xl border border-border-light scale-in-center relative">

              <button onClick={() => setIsDetailModalOpen(false)} className="absolute top-4 right-4 p-2 text-text-muted hover:text-text-main bg-gray-100 dark:bg-stone-800 rounded-full">
                <X size={20} />
              </button>

              <div className="text-center mb-6 mt-1">
                <div className="w-16 h-16 bg-brand-orange-light rounded-2xl flex items-center justify-center mx-auto mb-3 text-brand-orange shadow-md border border-brand-orange/30">
                  <Coffee size={30} />
                </div>
                <h2 className="text-2xl font-bold text-text-main mb-1">ጠረጴዛ {selectedTable.name}</h2>
                <p className="text-xs text-text-muted flex items-center justify-center gap-1 font-mono">
                  {t('server')}: <span className="font-bold text-text-main">@{selectedTable.opener_username}</span>
                </p>
              </div>

              <div className="bg-bg-main p-4 rounded-2xl border border-border-light mb-5 flex justify-between items-center">
                <span className="font-semibold text-text-muted text-xs uppercase tracking-wider">
                  {autoSettleOrders ? t('seating_total_paid') : t('tab_balance')}
                </span>
                <span className="text-2xl font-extrabold text-brand-orange font-mono">
                  {parseFloat(selectedTable.running_total).toFixed(2)} Nfk
                </span>
              </div>

              <div className="flex flex-col gap-2.5">
                <button
                  onClick={() => navigate(`/pos?table_id=${selectedTable.id}`)}
                  className="w-full py-3.5 bg-brand-orange text-white font-bold rounded-xl flex items-center justify-center gap-2 hover:bg-brand-orange-hover shadow-md shadow-brand-orange/20 active:scale-95 transition-all text-sm"
                >
                  <Plus size={18} /> {t('add_round')}
                </button>

                {autoSettleOrders ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleFreeTable(true)}
                      disabled={loading}
                      className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl flex items-center justify-center gap-2 shadow-sm active:scale-95 transition-all text-xs sm:text-sm disabled:opacity-50"
                      title="Prints one consolidated receipt of all rounds and frees the table"
                    >
                      <Printer size={16} /> {t('print_final_bill_free')}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleFreeTable(false)}
                      disabled={loading}
                      className="w-full py-3 bg-bg-main border border-border-light text-text-muted hover:text-text-main font-bold rounded-xl flex items-center justify-center gap-1.5 text-xs transition-colors"
                      title="Frees table immediately without paper receipt"
                    >
                      <CheckCircle2 size={15} /> {t('free_table_only')}
                    </button>
                  </>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => setIsTransferModalOpen(true)}
                      disabled={!canTransfer}
                      className="py-3 bg-bg-main border border-border-light text-text-main font-bold rounded-xl flex items-center justify-center gap-1.5 hover:bg-gray-100 dark:hover:bg-stone-800 text-xs transition-colors disabled:opacity-40"
                    >
                      <ArrowRightLeft size={15} /> {t('handover_tab')}
                    </button>

                    <button
                      onClick={() => setIsSettleModalOpen(true)}
                      disabled={!canSettle}
                      className="py-3 bg-stone-900 dark:bg-white text-white dark:text-stone-900 font-bold rounded-xl flex items-center justify-center gap-1.5 hover:opacity-90 text-xs shadow-sm transition-all disabled:opacity-40"
                    >
                      <Banknote size={15} /> {t('settle_pay')}
                    </button>
                  </div>
                )}

                {isUserPrivileged && (
                  <button
                    type="button"
                    onClick={handleVoidCurrentTab}
                    disabled={loading}
                    className="w-full py-2.5 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-950/70 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-colors mt-1"
                  >
                    <Ban size={14} /> {t('void_tab_manager')}
                  </button>
                )}
              </div>

            </div>
          </div>
        );
      })()}

      {/* Table Handover Modal */}
      {isTransferModalOpen && selectedTable && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[999] flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-surface p-6 sm:p-8 rounded-3xl w-full max-w-sm shadow-2xl border border-border-light scale-in-center relative">
            <button onClick={() => setIsTransferModalOpen(false)} className="absolute top-4 right-4 p-2 text-text-muted hover:text-text-main bg-gray-100 dark:bg-stone-800 rounded-full">
              <X size={18} />
            </button>

            <div className="text-center mb-5 mt-1">
              <div className="w-14 h-14 bg-amber-500/10 text-brand-orange rounded-2xl flex items-center justify-center mx-auto mb-2 border border-brand-orange/25">
                <ArrowRightLeft size={26} />
              </div>
              <h2 className="text-xl font-bold text-text-main">{t('handover_tab')} (ጠረጴዛ {selectedTable.name})</h2>
              <p className="text-xs text-text-muted mt-0.5">{t('transfer_ownership_desc')}</p>
            </div>

            <form onSubmit={handleConfirmTransfer} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1.5">
                  {t('staff')}
                </label>
                <select
                  required
                  value={selectedTransferUserId}
                  onChange={(e) => setSelectedTransferUserId(e.target.value)}
                  className="w-full p-3 bg-bg-main border border-border-light rounded-xl font-bold text-sm text-text-main outline-none focus:border-brand-orange cursor-pointer"
                >
                  <option value="">{t('choose_staff_member')}</option>
                  {staffUsers
                    .filter(s => s.id !== selectedTable.opener_id)
                    .map(staff => (
                      <option key={staff.id} value={staff.id}>
                        {staff.username} ({staff.role})
                      </option>
                    ))}
                </select>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsTransferModalOpen(false)}
                  className="flex-1 py-3 bg-gray-100 dark:bg-stone-800 text-text-muted rounded-xl font-bold text-xs hover:bg-gray-200 transition-colors"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-[2] py-3 bg-brand-orange text-white rounded-xl font-bold text-xs hover:bg-brand-orange-hover shadow-md shadow-brand-orange/25 transition-all"
                >
                  {loading ? t('scanning') : t('confirm_handover')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Traditional Tab Settle Modal */}
      {isSettleModalOpen && selectedTable && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[999] flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-surface p-6 sm:p-8 rounded-[2.5rem] w-full max-w-md shadow-2xl border border-border-light scale-in-center relative">

            <button onClick={() => setIsSettleModalOpen(false)} className="absolute top-4 right-4 p-2 text-text-muted hover:text-text-main bg-gray-100 dark:bg-stone-800 rounded-full">
              <X size={20} />
            </button>

            <h2 className="text-2xl font-bold text-text-main mb-1">{t('settle_pay')} (ጠረጴዛ {selectedTable.name})</h2>
            <p className="text-text-muted text-xs mb-6">Finalize bill, generate itemized customer receipt, and free table.</p>

            <form onSubmit={handleConfirmSettle} className="space-y-4">

              <div className="p-4 bg-brand-orange-light/40 border border-brand-orange/30 rounded-2xl flex justify-between items-center">
                <span className="font-bold text-text-main text-sm">{t('total_due')}:</span>
                <span className="text-3xl font-extrabold text-brand-orange font-mono">${runningTotal.toFixed(2)} Nfk</span>
              </div>

              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">{t('payment_method')}</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full p-3 bg-bg-main border border-border-light rounded-xl font-bold text-text-main outline-none focus:border-brand-orange cursor-pointer"
                >
                  <option value="cash">💵 {t('cash')}</option>
                  <option value="card">💳 {t('card')}</option>
                  <option value="transfer">📱 {t('transfer')}</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">{t('amount_tendered')}</label>
                <input
                  type="number" step="0.01" required
                  value={amountTendered}
                  onChange={(e) => setAmountTendered(e.target.value)}
                  className="w-full p-3 bg-bg-main border border-border-light rounded-xl font-bold text-xl text-text-main outline-none focus:border-brand-orange font-mono"
                />
              </div>

              {paymentMethod === 'cash' && (
                <div className="p-3 bg-bg-main rounded-xl border border-border-light flex justify-between items-center text-sm">
                  <span className="text-text-muted font-bold">{t('change_due')}:</span>
                  <span className="font-extrabold text-lg text-emerald-600 font-mono">${changeDue.toFixed(2)} Nfk</span>
                </div>
              )}

              <div className="flex gap-3 pt-4">
                <button type="button" onClick={() => setIsSettleModalOpen(false)} className="flex-1 py-3 bg-gray-100 dark:bg-stone-800 text-text-muted rounded-xl font-bold text-sm">{t('cancel')}</button>
                <button type="submit" disabled={loading} className="flex-[2] bg-brand-orange text-white rounded-xl font-bold py-3 hover:bg-brand-orange-hover shadow-md flex items-center justify-center gap-2 text-sm">
                  <Printer size={18} /> {loading ? t('testing') : t('print_receipt')}
                </button>
              </div>

            </form>

          </div>
        </div>
      )}

      {/* Settle Walk-in Queue Order Modal */}
      {selectedWalkinToSettle && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[999] flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-surface p-6 sm:p-8 rounded-[2.5rem] w-full max-w-md shadow-2xl border border-border-light scale-in-center relative">
            <button onClick={() => setSelectedWalkinToSettle(null)} className="absolute top-4 right-4 p-2 text-text-muted hover:text-text-main bg-gray-100 dark:bg-stone-800 rounded-full">
              <X size={20} />
            </button>

            <h2 className="text-2xl font-bold text-text-main mb-1">{t('settle_pay')} #{selectedWalkinToSettle.id}</h2>
            <p className="text-text-muted text-xs mb-6">Receive payment and print the customer receipt.</p>

            <form onSubmit={handleConfirmSettleWalkin} className="space-y-4">
              <div className="p-4 bg-brand-orange-light/40 border border-brand-orange/30 rounded-2xl flex justify-between items-center">
                <span className="font-bold text-text-main text-sm">{t('total_due')}:</span>
                <span className="text-3xl font-extrabold text-brand-orange font-mono">${selectedWalkinToSettle.total.toFixed(2)} Nfk</span>
              </div>

              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">{t('payment_method')}</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full p-3 bg-bg-main border border-border-light rounded-xl font-bold text-text-main outline-none focus:border-brand-orange cursor-pointer"
                >
                  <option value="cash">💵 {t('cash')}</option>
                  <option value="card">💳 {t('card')}</option>
                  <option value="transfer">📱 {t('transfer')}</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">{t('amount_tendered')}</label>
                <input
                  type="number" step="0.01" required
                  value={amountTendered}
                  onChange={(e) => setAmountTendered(e.target.value)}
                  className="w-full p-3 bg-bg-main border border-border-light rounded-xl font-bold text-xl text-text-main outline-none focus:border-brand-orange font-mono"
                />
              </div>

              {paymentMethod === 'cash' && (
                <div className="p-3 bg-bg-main rounded-xl border border-border-light flex justify-between items-center text-sm">
                  <span className="text-text-muted font-bold">{t('change_due')}:</span>
                  <span className="font-extrabold text-lg text-emerald-600 font-mono">
                    ${Math.max(0, parseFloat(amountTendered || 0) - selectedWalkinToSettle.total).toFixed(2)} Nfk
                  </span>
                </div>
              )}

              <div className="flex gap-3 pt-4">
                <button type="button" onClick={() => setSelectedWalkinToSettle(null)} className="flex-1 py-3 bg-gray-100 dark:bg-stone-800 text-text-muted rounded-xl font-bold text-sm">{t('cancel')}</button>
                <button type="submit" disabled={loading} className="flex-[2] bg-brand-orange text-white rounded-xl font-bold py-3 hover:bg-brand-orange-hover shadow-md flex items-center justify-center gap-2 text-sm">
                  <Printer size={18} /> {loading ? t('testing') : t('print_receipt')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Customer Consolidated Receipt Modal */}
      {settledReceiptData && (
        <ReceiptPreviewModal
          isOpen={true}
          onClose={() => setSettledReceiptData(null)}
          tableName={settledReceiptData.tableName}
          serverName={settledReceiptData.serverName}
          items={settledReceiptData.items}
          total={settledReceiptData.total}
          paidAmount={settledReceiptData.paidAmount}
          changeDue={settledReceiptData.changeDue}
          paymentMethod={settledReceiptData.paymentMethod}
        />
      )}

    </div>
  );
}