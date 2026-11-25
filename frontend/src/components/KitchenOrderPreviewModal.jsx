import { Printer, X, ChefHat } from 'lucide-react';
import useVenueStore from '../store/venueStore';
import { printReceipt } from '../lib/printUtils';

export default function KitchenOrderPreviewModal({
  isOpen,
  onClose,
  onConfirmSend,
  items = [],
  tableName = 'Table',
  serverName = 'Staff',
  total = 0,
  loading = false
}) {
  const venueName = useVenueStore((state) => state.venueName) || 'Zemen POS';

  if (!isOpen) return null;

  const now = new Date();

  const handlePrint = () => {
    const printableElement = document.getElementById('kitchen-printable-content');
    if (printableElement) {
      const fileName = `Kitchen_Ticket_${tableName.replace(/\s+/g, '_')}_${now.toISOString().slice(0, 10)}`;
      printReceipt(fileName, printableElement.innerHTML);
    }
    onConfirmSend();
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[999] flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="bg-surface p-6 sm:p-8 rounded-3xl w-full max-w-lg shadow-2xl border border-border-light flex flex-col scale-in-center max-h-[90dvh]">

        {/* Header */}
        <div className="flex justify-between items-center pb-4 border-b border-border-light shrink-0">
          <div>
            <h2 className="text-xl font-bold text-text-main flex items-center gap-2">
              <ChefHat size={22} className="text-brand-orange" /> Kitchen & Server Tickets
            </h2>
            <p className="text-xs text-text-muted mt-0.5">Sub-order tickets for prep stations and guest table record.</p>
          </div>
          <button onClick={onClose} className="p-1.5 text-text-muted hover:text-text-main bg-gray-100 dark:bg-stone-800 rounded-full">
            <X size={18} />
          </button>
        </div>

        {/* Tickets Preview Container */}
        <div id="kitchen-printable-content" className="flex-1 overflow-y-auto py-4 space-y-4 font-mono text-xs">

          {/* Server Master Sub-Order Ticket */}
          <div className="bg-bg-main p-4 rounded-xl border border-dashed border-gray-400">
            <div className="text-center pb-2 border-b border-dashed border-gray-400 font-bold">
              <div>*** {venueName.toUpperCase()} ***</div>
              <div className="text-sm font-extrabold text-brand-orange mt-1">{tableName}</div>
              <div className="text-[11px] font-normal text-text-muted">
                Server: @{serverName} • {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </div>
            </div>

            <div className="py-2.5 border-b border-dashed border-gray-400 space-y-1">
              {items.map(item => (
                <div key={item.key} className="flex justify-between">
                  <span>{item.qty}x {item.receipt_name}</span>
                  <span className="font-bold">${(item.qty * item.price).toFixed(2)}</span>
                </div>
              ))}
            </div>

            <div className="pt-2 flex justify-between font-bold text-sm">
              <span>ROUND TOTAL:</span>
              <span>${total.toFixed(2)} Nfk</span>
            </div>
            <div className="text-center text-[10px] text-text-muted pt-2">Deliver this receipt to table for guest review</div>
          </div>

        </div>

        {/* Action Buttons */}
        <div className="flex gap-3 pt-3 border-t border-border-light shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="flex-1 py-3 bg-gray-100 dark:bg-stone-800 text-text-muted rounded-xl font-bold hover:bg-gray-200 transition-colors"
          >
            Back
          </button>
          <button
            type="button"
            onClick={handlePrint}
            disabled={loading}
            className="flex-[2] py-3 bg-brand-orange text-white rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-brand-orange-hover shadow-md shadow-brand-orange/30 transition-all active:scale-95 disabled:opacity-50 text-sm"
          >
            <Printer size={18} /> {loading ? 'Dispatching...' : 'Print / Save as PDF'}
          </button>
        </div>

      </div>
    </div>
  );
}