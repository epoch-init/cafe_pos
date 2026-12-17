import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Banknote, ChevronDown, DollarSign, Users, Printer,
  CreditCard, Smartphone, ShoppingBag, X, Clock, ChevronRight
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../lib/axios';
import useVenueStore from '../store/venueStore';
import { printReceipt, generateUniqueFileName } from '../lib/printUtils';

export default function CashierSummary() {
  const { t } = useTranslation();
  const venueName = useVenueStore((state) => state.venueName) || 'Zemen POS';

  const [shifts, setShifts] = useState([]);
  const [selectedShiftId, setSelectedShiftId] = useState('');
  const [cashierData, setCashierData] = useState(null);
  const [loading, setLoading] = useState(false);

  // Selected waitstaff for the drilldown modal
  const [selectedStaffForOrders, setSelectedStaffForOrders] = useState(null);

  useEffect(() => {
    fetchCashierSummary(selectedShiftId);
  }, [selectedShiftId]);

  const fetchCashierSummary = async (shiftId) => {
    setLoading(true);
    try {
      const params = shiftId ? { shift_id: shiftId } : {};
      const res = await api.get('pos/cashier-summary/', { params });
      setCashierData(res.data);
      setShifts(res.data.shifts || []);
      if (!selectedShiftId && res.data.shift) {
        setSelectedShiftId(res.data.shift.id);
      }
    } catch (error) {
      toast.error('Failed to load cashier cash summary.');
    } finally {
      setLoading(false);
    }
  };

  const totals = cashierData?.totals || {
    total_cash: 0,
    total_card: 0,
    total_transfer: 0,
    grand_total: 0,
    orders_count: 0
  };
  const employees = cashierData?.employees || [];
  const currentShift = cashierData?.shift;

  const handlePrintSlip = () => {
    const el = document.getElementById('cashier-slip-printable');
    if (el && cashierData) {
      const fileName = generateUniqueFileName(`Cashier_Shift_${currentShift?.id || 'Summary'}`);
      printReceipt(fileName, el.innerHTML);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-bg-main overflow-y-auto">

      {/* Header Bar */}
      <header className="px-6 md:px-8 py-5 shrink-0 border-b border-border-light bg-surface flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-text-main flex items-center gap-2">
            <Banknote className="text-emerald-500" size={32} />
            {t('cashier_console') || 'Cash Register Summary'}
          </h1>
          <p className="text-text-muted text-xs sm:text-sm mt-0.5">
            Tap any waiter to view their complete list of orders
          </p>
        </div>

        {/* Shift Dropdown & Print Button */}
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          <div className="relative flex-1 sm:flex-initial min-w-[260px]">
            <select
              value={selectedShiftId}
              onChange={(e) => setSelectedShiftId(e.target.value)}
              className="appearance-none bg-bg-main border-2 border-border-light rounded-2xl pl-4 pr-10 py-3 font-bold text-sm text-text-main outline-none focus:border-brand-orange cursor-pointer w-full shadow-sm"
            >
              {shifts.map(s => {
                const openDate = new Date(s.datetime_opened).toLocaleDateString([], { day: '2-digit', month: '2-digit' });
                const openTime = new Date(s.datetime_opened).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                const statusLabel = s.active_status ? '● ACTIVE' : '[CLOSED]';
                return (
                  <option key={s.id} value={s.id}>
                    Shift #{s.id}: {s.name} ({openDate} {openTime}) {statusLabel}
                  </option>
                );
              })}
            </select>
            <ChevronDown size={18} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none" />
          </div>

          <button
            onClick={handlePrintSlip}
            disabled={loading || !cashierData}
            className="flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-3 rounded-2xl font-bold text-sm shadow-md shadow-emerald-600/20 active:scale-95 transition-all disabled:opacity-50"
          >
            <Printer size={18} /> Print Cash Sheet
          </button>
        </div>
      </header>

      {/* Main Container */}
      <div className="p-6 md:p-8 space-y-6 flex-1 max-w-5xl w-full mx-auto">

        {/* 1. HUGE HEADLINE CARD: TOTAL CASH IN DRAWER */}
        <div className="bg-gradient-to-br from-emerald-600 to-emerald-800 text-white rounded-[2.5rem] p-6 sm:p-8 shadow-xl relative overflow-hidden flex flex-col justify-between">
          <div className="relative z-10">
            <span className="text-emerald-100 font-bold uppercase tracking-widest text-xs sm:text-sm">
              Total Cash In Drawer (Current Shift)
            </span>
            <div className="text-4xl sm:text-6xl font-black font-mono tracking-tight mt-2 text-white">
              {totals.total_cash.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} <span className="text-xl sm:text-2xl font-bold font-sans">Nfk</span>
            </div>
          </div>

          <div className="relative z-10 flex flex-wrap gap-4 pt-6 mt-4 border-t border-emerald-400/30 text-xs sm:text-sm">
            <div className="flex items-center gap-1.5 bg-black/20 px-3.5 py-1.5 rounded-xl">
              <CreditCard size={16} className="text-emerald-200" />
              <span>Card: <strong>{totals.total_card.toFixed(2)} Nfk</strong></span>
            </div>
            <div className="flex items-center gap-1.5 bg-black/20 px-3.5 py-1.5 rounded-xl">
              <Smartphone size={16} className="text-emerald-200" />
              <span>Mobile Transfer: <strong>{totals.total_transfer.toFixed(2)} Nfk</strong></span>
            </div>
            <div className="flex items-center gap-1.5 bg-black/20 px-3.5 py-1.5 rounded-xl">
              <ShoppingBag size={16} className="text-emerald-200" />
              <span>Completed Orders: <strong>{totals.orders_count}</strong></span>
            </div>
          </div>
        </div>

        {/* 2. EMPLOYEE CASH BREAKDOWN CARDS */}
        <div className="space-y-4">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-lg sm:text-xl font-bold text-text-main flex items-center gap-2">
              <Users size={20} className="text-brand-orange" />
              Staff Cash to Collect ({employees.length} Servers)
            </h2>
            <span className="text-xs text-text-muted font-mono">Tap any server to view order tickets</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {employees.map(emp => (
              <div
                key={emp.id}
                onClick={() => setSelectedStaffForOrders(emp)}
                className="bg-surface p-5 sm:p-6 rounded-3xl border border-border-light shadow-sm flex flex-col justify-between space-y-4 hover:border-emerald-500/60 hover:shadow-md cursor-pointer transition-all active:scale-[0.99] group"
              >
                <div className="flex justify-between items-start">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-brand-orange-light text-brand-orange font-bold text-lg flex items-center justify-center uppercase shrink-0">
                      {emp.username.charAt(0)}
                    </div>
                    <div>
                      <div className="text-base font-bold text-text-main group-hover:text-brand-orange transition-colors flex items-center gap-1.5">
                        @{emp.username}
                        <ChevronRight size={16} className="opacity-0 group-hover:opacity-100 transition-opacity text-brand-orange" />
                      </div>
                      <div className="text-xs text-text-muted capitalize mt-0.5">
                        {emp.role} • {emp.orders_count} orders served
                      </div>
                    </div>
                  </div>

                  {emp.void_count > 0 && (
                    <span className="text-[10px] font-bold text-rose-500 bg-rose-50 dark:bg-rose-950/40 px-2 py-0.5 rounded-md">
                      {emp.void_count} voids
                    </span>
                  )}
                </div>

                <div className="bg-bg-main p-4 rounded-2xl border border-border-light flex justify-between items-center">
                  <div>
                    <span className="text-[11px] font-bold text-text-muted uppercase tracking-wider block">
                      Cash to Collect
                    </span>
                    <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                      Tap to view {emp.orders?.length || 0} orders
                    </span>
                  </div>
                  <div className="text-2xl font-black font-mono text-emerald-600 dark:text-emerald-400">
                    {emp.cash_total.toFixed(2)} <span className="text-xs font-sans font-bold">Nfk</span>
                  </div>
                </div>

                {(emp.card_total > 0 || emp.transfer_total > 0) && (
                  <div className="flex justify-between text-[11px] text-text-muted font-mono pt-1 px-1">
                    <span>Non-Cash:</span>
                    <span>
                      {emp.card_total > 0 ? `Card: ${emp.card_total.toFixed(2)} ` : ''}
                      {emp.transfer_total > 0 ? `Transfer: ${emp.transfer_total.toFixed(2)}` : ''}
                    </span>
                  </div>
                )}
              </div>
            ))}

            {employees.length === 0 && !loading && (
              <div className="col-span-full p-12 text-center text-text-muted font-sans text-sm bg-surface rounded-3xl border border-dashed border-border-light">
                No staff sales recorded for this shift yet.
              </div>
            )}
          </div>
        </div>

      </div>

      {/* 3. DRILLDOWN MODAL: WAITSTAFF ORDERS LIST */}
      {selectedStaffForOrders && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[999] flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-surface p-6 sm:p-8 rounded-[2.5rem] w-full max-w-xl shadow-2xl border border-border-light scale-in-center flex flex-col max-h-[90dvh]">

            {/* Modal Header */}
            <div className="flex justify-between items-center pb-4 border-b border-border-light shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-brand-orange-light text-brand-orange font-bold text-lg flex items-center justify-center uppercase shrink-0">
                  {selectedStaffForOrders.username.charAt(0)}
                </div>
                <div>
                  <h2 className="text-xl font-bold text-text-main">
                    Orders by @{selectedStaffForOrders.username}
                  </h2>
                  <p className="text-xs text-text-muted">
                    Total Cash: <strong className="text-emerald-600 font-mono">${selectedStaffForOrders.cash_total.toFixed(2)} Nfk</strong> • Total Sales: <strong className="text-text-main font-mono">${selectedStaffForOrders.total_amount.toFixed(2)} Nfk</strong>
                  </p>
                </div>
              </div>

              <button
                onClick={() => setSelectedStaffForOrders(null)}
                className="p-2 text-text-muted hover:text-text-main bg-bg-main border border-border-light rounded-full"
              >
                <X size={18} />
              </button>
            </div>

            {/* Orders List */}
            <div className="flex-1 overflow-y-auto py-3 space-y-3">
              {(selectedStaffForOrders.orders || []).map(order => (
                <div
                  key={order.id}
                  className={`p-4 rounded-2xl border ${order.is_void
                      ? 'bg-rose-50/50 dark:bg-rose-950/20 border-rose-300 dark:border-rose-900 opacity-75'
                      : 'bg-bg-main border-border-light'
                    }`}
                >
                  <div className="flex justify-between items-start mb-1.5">
                    <div className="flex items-center gap-2">
                      <span className={`font-bold text-sm ${order.is_void ? 'line-through text-rose-500' : 'text-text-main'}`}>
                        Order #{order.id}
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-surface border border-border-light text-text-muted">
                        {order.destination}
                      </span>
                      {order.is_void && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-900 dark:text-rose-200">
                          VOIDED
                        </span>
                      )}
                    </div>

                    <div className="text-right">
                      <span className={`font-extrabold font-mono text-sm ${order.is_void ? 'line-through text-rose-500' : 'text-brand-orange'}`}>
                        ${order.total.toFixed(2)} Nfk
                      </span>
                      <div className="text-[10px] text-text-muted capitalize">
                        {order.payment_method} • {order.is_paid ? 'Paid' : 'Unpaid Tab'}
                      </div>
                    </div>
                  </div>

                  <div className="text-xs text-text-muted font-mono mb-2 flex items-center gap-1.5">
                    <Clock size={12} />
                    <span>{new Date(order.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>

                  {order.is_void && order.void_reason && (
                    <div className="text-[11px] text-rose-600 dark:text-rose-400 font-sans italic mb-2">
                      Reason: {order.void_reason}
                    </div>
                  )}

                  {/* Itemized lines */}
                  <div className="flex flex-wrap gap-1.5 pt-1 border-t border-border-light/60">
                    {order.items?.map((it, idx) => (
                      <span key={idx} className="text-[11px] px-2 py-0.5 rounded-md bg-surface text-text-main border border-border-light">
                        <strong>{it.qty}x</strong> {it.name}
                      </span>
                    ))}
                  </div>
                </div>
              ))}

              {(!selectedStaffForOrders.orders || selectedStaffForOrders.orders.length === 0) && (
                <div className="p-8 text-center text-text-muted text-xs">
                  No orders recorded for this staff member in this shift.
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-border-light shrink-0 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedStaffForOrders(null)}
                className="w-full py-3 bg-bg-main border border-border-light text-text-main rounded-xl font-bold text-xs hover:bg-gray-100 dark:hover:bg-stone-800 transition-colors"
              >
                Close
              </button>
            </div>

          </div>
        </div>
      )}

      {/* 80MM THERMAL CASHIER SHIFT AUDIT SLIP */}
      <div id="cashier-slip-printable" className="hidden">
        {cashierData && (
          <div style={{ fontFamily: 'monospace', fontSize: '11px', width: '100%', maxWidth: '300px', margin: '0 auto', textAlign: 'center' }}>
            <h2 style={{ fontSize: '16px', margin: '0 0 4px 0', fontWeight: 'bold' }}>{venueName.toUpperCase()}</h2>
            <p style={{ margin: '0 0 4px 0', fontSize: '12px', fontWeight: 'bold' }}>CASHIER SHIFT DRAWER AUDIT</p>
            <p style={{ margin: '0 0 6px 0', fontSize: '10px' }}>Shift: #{currentShift?.id} ({currentShift?.name})</p>

            <div style={{ borderTop: '2px solid black', borderBottom: '2px solid black', padding: '8px 0', margin: '8px 0', textAlign: 'left' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', fontWeight: 'bold' }}>
                <span>TOTAL CASH IN DRAWER:</span>
                <span>${totals.total_cash.toFixed(2)} Nfk</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '4px', fontSize: '10px' }}>
                <span>Card Payments:</span>
                <span>${totals.total_card.toFixed(2)} Nfk</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px' }}>
                <span>Mobile Transfer:</span>
                <span>${totals.total_transfer.toFixed(2)} Nfk</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px' }}>
                <span>Total Orders:</span>
                <span>{totals.orders_count}</span>
              </div>
            </div>

            <div style={{ textAlign: 'left', marginTop: '8px' }}>
              <p style={{ fontWeight: 'bold', textAlign: 'center', margin: '0 0 6px 0', textTransform: 'uppercase' }}>-- Staff Cash Breakdown --</p>
              {employees.map((emp, idx) => (
                <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', marginBottom: '4px', borderBottom: '1px dashed #ccc', paddingBottom: '3px' }}>
                  <span>@{emp.username} ({emp.orders_count} ord)</span>
                  <span style={{ fontWeight: 'bold' }}>${emp.cash_total.toFixed(2)} Nfk</span>
                </div>
              ))}
            </div>

            <div style={{ borderTop: '1px dashed black', paddingTop: '8px', marginTop: '12px', fontSize: '10px' }}>
              <p style={{ margin: '0 0 2px 0' }}>*** VERIFIED CASH DRAWER BALANCE ***</p>
              <p style={{ margin: '0' }}>Printed: {new Date().toLocaleString()}</p>
            </div>
          </div>
        )}
      </div>

    </div>
  );
}