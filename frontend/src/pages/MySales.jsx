import { useState, useEffect } from 'react';
import {
  CalendarDays, ChevronDown, DollarSign, ShoppingBag,
  TrendingUp, Ban, Printer, Coffee, Utensils, Clock, User
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../lib/axios';
import useAuthStore from '../store/authStore';
import useVenueStore from '../store/venueStore';
import { printReceipt } from '../lib/printUtils';

export default function MySales() {
  const { user } = useAuthStore();
  const venueName = useVenueStore((state) => state.venueName) || 'Zemen POS';

  const [shifts, setShifts] = useState([]);
  const [selectedShiftId, setSelectedShiftId] = useState('');
  const [salesData, setSalesData] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchMySales(selectedShiftId);
  }, [selectedShiftId]);

  const fetchMySales = async (shiftId) => {
    setLoading(true);
    try {
      const params = shiftId ? { shift_id: shiftId } : {};
      const res = await api.get('pos/my-sales/', { params });
      setSalesData(res.data);
      setShifts(res.data.shifts || []);
      if (!selectedShiftId && res.data.shift) {
        setSelectedShiftId(res.data.shift.id);
      }
    } catch (error) {
      toast.error('Failed to load your shift sales.');
    } finally {
      setLoading(false);
    }
  };

  const summary = salesData?.summary || {
    total_sales: 0,
    order_count: 0,
    avg_ticket: 0,
    void_count: 0,
    void_amount: 0
  };
  const itemsSold = salesData?.items_sold || [];
  const orders = salesData?.orders || [];
  const currentShift = salesData?.shift;

  const handlePrintCashOut = () => {
    const printableElement = document.getElementById('cashout-printable-content');
    if (printableElement && salesData) {
      const shiftId = currentShift?.id || 'Active';
      const fileName = `Server_CashOut_${user?.username || 'Staff'}_Shift_${shiftId}`;
      printReceipt(fileName, printableElement.innerHTML);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-bg-main overflow-y-auto">

      {/* Header Bar */}
      <header className="px-6 md:px-8 py-5 shrink-0 border-b border-border-light bg-surface flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-main flex items-center gap-2">
            My Shift Sales
          </h1>
          <p className="text-text-muted text-xs md:text-sm mt-0.5">
            Your personal sales record, orders served, and cash-out reconciliation
          </p>
        </div>

        {/* Server Identity Badge & Shift Selector */}
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          {/* Shift Dropdown */}
          <div className="relative flex-1 sm:flex-initial">
            <select
              value={selectedShiftId}
              onChange={(e) => setSelectedShiftId(e.target.value)}
              className="appearance-none bg-bg-main border border-border-light rounded-xl pl-3.5 pr-9 py-2.5 font-bold text-xs sm:text-sm text-text-main outline-none focus:border-brand-orange cursor-pointer w-full"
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
            <ChevronDown size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none" />
          </div>

          <button
            onClick={handlePrintCashOut}
            disabled={loading || !salesData}
            className="flex items-center justify-center gap-2 bg-brand-orange hover:bg-brand-orange-hover text-white px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm shadow-md shadow-brand-orange/20 active:scale-95 transition-all disabled:opacity-50 print:hidden"
          >
            <Printer size={16} /> Print / Save as PDF
          </button>
        </div>
      </header>

      {/* Main Container */}
      <div className="p-6 md:p-8 space-y-6 flex-1 max-w-7xl w-full mx-auto">

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-surface p-5 rounded-2xl border border-border-light shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-brand-orange-light text-brand-orange flex items-center justify-center shadow-sm shrink-0">
              <DollarSign size={24} />
            </div>
            <div>
              <div className="text-text-muted text-xs font-semibold uppercase tracking-wider">My Total Sales</div>
              <div className="text-text-main text-xl md:text-2xl font-extrabold font-mono mt-0.5">
                {Number(summary?.total_sales || 0).toFixed(2)} Nfk
              </div>
            </div>
          </div>

          <div className="bg-surface p-5 rounded-2xl border border-border-light shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400 flex items-center justify-center shadow-sm shrink-0">
              <ShoppingBag size={24} />
            </div>
            <div>
              <div className="text-text-muted text-xs font-semibold uppercase tracking-wider">Orders Served</div>
              <div className="text-text-main text-xl md:text-2xl font-extrabold font-mono mt-0.5">
                {summary?.order_count || 0}
              </div>
            </div>
          </div>

          <div className="bg-surface p-5 rounded-2xl border border-border-light shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shadow-sm shrink-0">
              <TrendingUp size={24} />
            </div>
            <div>
              <div className="text-text-muted text-xs font-semibold uppercase tracking-wider">Average Order</div>
              <div className="text-text-main text-xl md:text-2xl font-extrabold font-mono mt-0.5">
                {Number(summary?.avg_ticket || 0).toFixed(2)} Nfk
              </div>
            </div>
          </div>

          <div className="bg-surface p-5 rounded-2xl border border-border-light shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-rose-100 dark:bg-rose-950 text-rose-600 dark:text-rose-400 flex items-center justify-center shadow-sm shrink-0">
              <Ban size={24} />
            </div>
            <div>
              <div className="text-text-muted text-xs font-semibold uppercase tracking-wider">Voided Rounds</div>
              <div className="text-rose-500 text-xl md:text-2xl font-extrabold font-mono mt-0.5">
                {summary?.void_count || 0} ({Number(summary?.void_amount || 0).toFixed(2)} Nfk)
              </div>
            </div>
          </div>
        </div>

        {/* Content Columns: Items Sold by Me + My Shift Orders */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

          {/* 1. Items Sold Breakdown */}
          <div className="bg-surface border border-border-light rounded-3xl shadow-sm flex flex-col overflow-hidden">
            <div className="p-4 border-b border-border-light bg-gray-50/50 dark:bg-stone-800/40 flex items-center justify-between">
              <span className="font-bold text-text-main text-sm flex items-center gap-2">
                <Utensils size={16} className="text-brand-orange" />
                Items Sold by Me ({itemsSold.length})
              </span>
              <span className="text-xs text-text-muted font-mono">Completed rounds</span>
            </div>

            <div className="overflow-x-auto flex-1 max-h-[420px]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-bg-main border-b border-border-light text-text-muted uppercase font-mono tracking-wider">
                    <th className="p-3.5 font-semibold">Item Name</th>
                    <th className="p-3.5 font-semibold text-right">Price</th>
                    <th className="p-3.5 font-semibold text-right">Qty</th>
                    <th className="p-3.5 font-semibold text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-light font-mono">
                  {itemsSold.map((item, idx) => (
                    <tr key={idx} className="hover:bg-gray-50/50 dark:hover:bg-stone-800/30">
                      <td className="p-3.5 font-bold font-sans text-text-main">{item.name}</td>
                      <td className="p-3.5 text-right text-text-muted">{Number(item?.unit_price || 0).toFixed(2)}</td>
                      <td className="p-3.5 text-right font-bold text-text-main">{item.quantity}</td>
                      <td className="p-3.5 text-right font-bold text-brand-orange">{Number(item?.total_price || 0).toFixed(2)} Nfk</td>
                    </tr>
                  ))}
                  {itemsSold.length === 0 && (
                    <tr>
                      <td colSpan="4" className="p-8 text-center text-text-muted font-sans text-xs">
                        No items sold by you in this shift.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* 2. My Shift Order History */}
          <div className="bg-surface border border-border-light rounded-3xl shadow-sm flex flex-col overflow-hidden">
            <div className="p-4 border-b border-border-light bg-gray-50/50 dark:bg-stone-800/40 flex items-center justify-between">
              <span className="font-bold text-text-main text-sm flex items-center gap-2">
                <Clock size={16} className="text-brand-orange" />
                My Orders in this Shift ({orders.length})
              </span>
              <span className="text-xs text-text-muted font-mono">Chronological order</span>
            </div>

            <div className="overflow-y-auto flex-1 max-h-[420px] divide-y divide-border-light">
              {orders.map(order => (
                <div key={order.id} className="p-4 hover:bg-gray-50/50 dark:hover:bg-stone-800/30 transition-colors">
                  <div className="flex justify-between items-start mb-1.5">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-text-main text-sm">Order #{order.id}</span>
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-bg-main border border-border-light text-text-muted">
                        {order.destination}
                      </span>
                    </div>
                    <span className="font-extrabold text-brand-orange font-mono text-sm">
                      {Number(order?.total || 0).toFixed(2)} Nfk
                    </span>
                  </div>

                  <div className="flex justify-between items-center text-xs text-text-muted font-mono">
                    <span>{new Date(order.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    <span className="capitalize">{order.payment_method} • {order.is_paid ? 'Paid' : 'Open Tab'}</span>
                  </div>

                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {order.items?.map((i, idx) => (
                      <span key={idx} className="text-[11px] px-2 py-0.5 rounded-md bg-bg-main text-text-main border border-border-light font-sans">
                        {i.qty}x {i.name}
                      </span>
                    ))}
                  </div>
                </div>
              ))}

              {orders.length === 0 && (
                <div className="p-8 text-center text-text-muted text-xs font-sans">
                  No orders recorded under your account for this shift.
                </div>
              )}
            </div>
          </div>

        </div>

      </div>

      {/* Hidden container for Server Cash-out Print/PDF rendering */}
      <div id="cashout-printable-content" className="hidden">
        {salesData && (
          <div style={{ fontFamily: 'monospace', fontSize: '11px', width: '100%', maxWidth: '300px', margin: '0 auto', textAlign: 'center' }}>
            <h2 style={{ fontSize: '16px', margin: '0 0 4px 0', fontWeight: 'bold' }}>{venueName.toUpperCase()}</h2>
            <p style={{ margin: '0 0 4px 0', fontSize: '12px', fontWeight: 'bold' }}>SERVER CASH-OUT REPORT</p>
            <p style={{ margin: '0 0 6px 0', fontSize: '10px' }}>Server: @{user?.username} ({user?.role?.toUpperCase()})</p>

            <div style={{ borderTop: '1px dashed black', borderBottom: '1px dashed black', padding: '6px 0', margin: '8px 0', textAlign: 'left' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Shift:</span>
                <span>#{currentShift?.id} ({currentShift?.name})</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Printed:</span>
                <span>{new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 'bold', marginTop: '4px' }}>
                <span>Total Orders:</span>
                <span>{summary?.order_count || 0}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 'bold' }}>
                <span>Total Revenue:</span>
                <span>{Number(summary?.total_sales || 0).toFixed(2)} Nfk</span>
              </div>
            </div>

            <div style={{ textAlign: 'left', marginTop: '8px' }}>
              <p style={{ fontWeight: 'bold', textAlign: 'center', margin: '0 0 4px 0', textTransform: 'uppercase' }}>-- Items Sold --</p>
              {itemsSold.map((item, idx) => (
                <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', marginBottom: '2px' }}>
                  <span>{item.quantity}x {item.name}</span>
                  <span>{Number(item?.total_price || 0).toFixed(2)} Nfk</span>
                </div>
              ))}
            </div>

            <div style={{ borderTop: '1px dashed black', paddingTop: '6px', marginTop: '10px', fontSize: '10px' }}>
              <p style={{ margin: '0 0 2px 0' }}>*** SERVER RECONCILIATION SLIP ***</p>
              <p style={{ margin: '0' }}>Please hand this to the Cashier or Manager.</p>
            </div>
          </div>
        )}
      </div>

    </div>
  );
}