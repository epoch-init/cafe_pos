import { Printer, X, Download } from 'lucide-react';
import useVenueStore from '../store/venueStore';
import { printReceipt } from '../lib/printUtils';

export default function ReceiptPreviewModal({
  isOpen,
  onClose,
  onConfirmPrint,
  items = [],
  subtotal = 0,
  tax = 0,
  total = 0,
  tableName = 'Walk-in',
  serverName = 'Cashier',
  loading = false
}) {
  const venueName = useVenueStore((state) => state.venueName) || 'Zemen POS';
  const footerText = useVenueStore((state) => state.footerText) || '*** THANK YOU FOR VISITING ***';

  if (!isOpen) return null;

  const now = new Date();

  const handlePrint = () => {
    const printableElement = document.getElementById('receipt-printable-content');
    if (printableElement) {
      const fileName = `Receipt_${tableName.replace(/\s+/g, '_')}_${now.toISOString().slice(0, 10)}`;
      printReceipt(fileName, printableElement.innerHTML);
    }
    onConfirmPrint();
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[999] flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="bg-surface p-6 sm:p-8 rounded-3xl w-full max-w-md shadow-2xl border border-border-light flex flex-col scale-in-center max-h-[90dvh]">

        {/* Header */}
        <div className="flex justify-between items-center pb-4 border-b border-border-light shrink-0">
          <h2 className="text-xl font-bold text-text-main flex items-center gap-2">
            <Printer size={20} className="text-brand-orange" /> Receipt Preview
          </h2>
          <button
            onClick={onClose}
            className="p-1.5 text-text-muted hover:text-text-main bg-gray-100 dark:bg-stone-800 rounded-full transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Paper Receipt Simulation */}
        <div
          id="receipt-printable-content"
          className="flex-1 overflow-y-auto py-4 px-2 my-2 font-mono text-xs leading-relaxed bg-bg-main p-4 rounded-xl border border-dashed border-border-light text-text-main"
        >
          <div className="text-center pb-3 border-b border-dashed border-gray-400">
            <h3 className="text-base font-bold tracking-widest">{venueName.toUpperCase()}</h3>
            <p className="text-[10px] text-text-muted uppercase">Hospitality Terminal</p>
          </div>

          <div className="py-2.5 border-b border-dashed border-gray-400 space-y-0.5 text-[11px]">
            <div className="flex justify-between">
              <span>Date:</span>
              <span>{now.toLocaleDateString()} {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
            </div>
            <div className="flex justify-between">
              <span>Server:</span>
              <span className="font-bold">@{serverName}</span>
            </div>
            <div className="flex justify-between">
              <span>Destination:</span>
              <span className="font-bold">{tableName}</span>
            </div>
          </div>

          {/* Itemized lines */}
          <div className="py-2.5 border-b border-dashed border-gray-400 space-y-1.5">
            {items.map((item) => (
              <div key={item.key} className="flex justify-between items-start">
                <div className="flex-1 pr-2">
                  <div className="font-bold">{item.receipt_name}</div>
                  <div className="text-[10px] text-text-muted">{item.qty} x ${parseFloat(item.price).toFixed(2)}</div>
                </div>
                <div className="font-bold shrink-0">
                  ${(item.qty * item.price).toFixed(2)}
                </div>
              </div>
            ))}
          </div>

          {/* Totals */}
          <div className="pt-2.5 space-y-1 text-[11px]">
            <div className="flex justify-between">
              <span>Subtotal:</span>
              <span>${subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-text-muted">
              <span>Tax (15%):</span>
              <span>${tax.toFixed(2)}</span>
            </div>
            <div className="flex justify-between font-extrabold text-sm pt-1 border-t border-dashed border-gray-400">
              <span>TOTAL DUE:</span>
              <span>${total.toFixed(2)} Nfk</span>
            </div>
          </div>

          <p className="text-center text-[10px] text-text-muted pt-4">{footerText}</p>
        </div>

        {/* Action Buttons */}
        <div className="flex gap-3 pt-3 shrink-0">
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
            <Printer size={18} /> {loading ? 'Saving...' : 'Print / Save as PDF'}
          </button>
        </div>

      </div>
    </div>
  );
}