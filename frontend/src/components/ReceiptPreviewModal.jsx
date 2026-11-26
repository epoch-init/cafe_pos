import { Printer, X, Download, CheckCircle2 } from 'lucide-react';
import useVenueStore from '../store/venueStore';
import { printReceipt } from '../lib/printUtils';
import { downloadReceiptPdf } from '../lib/pdfReceiptGenerator';

export default function ReceiptPreviewModal({
  isOpen,
  onClose,
  onConfirmCheckout,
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

  const receiptData = {
    venueName,
    tableName,
    serverName,
    items,
    subtotal,
    tax,
    total,
    footerText
  };

  const handleDownloadPdf = () => {
    downloadReceiptPdf(receiptData);
  };

  const handlePrint = () => {
    const printableElement = document.getElementById('receipt-printable-content');
    if (printableElement) {
      const fileName = `Receipt_${tableName.replace(/\s+/g, '_')}_${now.toISOString().slice(0, 10)}`;
      printReceipt(fileName, printableElement.innerHTML);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[999] flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
      <div className="bg-surface p-5 sm:p-7 rounded-[2.5rem] w-full max-w-md shadow-2xl border border-border-light flex flex-col scale-in-center max-h-[94dvh]">

        {/* Modal Header */}
        <div className="flex justify-between items-center pb-3 border-b border-border-light shrink-0">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-text-main flex items-center gap-2">
              <Printer size={20} className="text-brand-orange" /> Receipt Print Preview
            </h2>
            <p className="text-xs text-text-muted mt-0.5">Exact 80mm thermal receipt format</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-text-muted hover:text-text-main bg-gray-100 dark:bg-stone-800 rounded-full transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* 80mm Realistic Thermal Receipt Paper Canvas */}
        <div className="flex-1 overflow-y-auto py-3 px-1 my-2">
          <div
            id="receipt-printable-content"
            className="w-full bg-white text-black p-5 rounded-2xl shadow-md border border-stone-200 font-mono text-[11px] leading-relaxed mx-auto max-w-[320px]"
          >
            {/* Header */}
            <div className="text-center pb-3 border-b border-dashed border-stone-400">
              <h3 className="text-base font-extrabold tracking-widest text-black">{venueName.toUpperCase()}</h3>
              <p className="text-[10px] text-stone-600 uppercase tracking-wider">HOSPITALITY TERMINAL</p>
              <p className="text-[9px] text-stone-500">Asmara, Eritrea</p>
            </div>

            {/* Metadata */}
            <div className="py-2.5 border-b border-dashed border-stone-400 space-y-0.5 text-[10px] text-stone-800">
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

            {/* Itemized Lines */}
            <div className="py-2.5 border-b border-dashed border-stone-400 space-y-1.5">
              <div className="flex justify-between font-bold text-[10px] text-stone-700">
                <span>ITEM</span>
                <span>QTY  PRICE  TOTAL</span>
              </div>
              {items.map((item) => (
                <div key={item.key} className="flex justify-between items-start text-[11px]">
                  <div className="flex-1 pr-2">
                    <div className="font-bold text-black">{item.receipt_name}</div>
                    <div className="text-[9px] text-stone-600">
                      {item.qty}x @${parseFloat(item.price).toFixed(2)}
                    </div>
                  </div>
                  <div className="font-bold text-black shrink-0">
                    ${(item.qty * item.price).toFixed(2)}
                  </div>
                </div>
              ))}
            </div>

            {/* Totals */}
            <div className="pt-2.5 space-y-1 text-[11px] text-stone-800">
              <div className="flex justify-between">
                <span>Subtotal:</span>
                <span>${subtotal.toFixed(2)} Nfk</span>
              </div>
              <div className="flex justify-between text-stone-600 text-[10px]">
                <span>Sales Tax (15%):</span>
                <span>${tax.toFixed(2)} Nfk</span>
              </div>
              <div className="flex justify-between font-extrabold text-xs pt-1.5 border-t border-dashed border-stone-400 text-black">
                <span>TOTAL DUE:</span>
                <span>${total.toFixed(2)} Nfk</span>
              </div>
            </div>

            {/* Footer */}
            <div className="text-center pt-3 border-t border-dashed border-stone-400 mt-3 text-[10px] text-stone-600">
              <p className="font-sans text-[10px]">{footerText}</p>
              <p className="font-bold tracking-widest text-[9px] mt-1 text-black">*** THANK YOU FOR VISITING ***</p>
            </div>
          </div>
        </div>

        {/* Modal Actions */}
        <div className="flex flex-col gap-2 pt-2 border-t border-border-light shrink-0">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="py-3 px-3 bg-bg-main border border-border-light text-text-main rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-gray-100 dark:hover:bg-stone-800 active:scale-95 transition-all shadow-sm"
              title="Save a standalone 80mm PDF file"
            >
              <Download size={15} className="text-brand-orange" /> Download PDF
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="py-3 px-3 bg-bg-main border border-border-light text-text-main rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-gray-100 dark:hover:bg-stone-800 active:scale-95 transition-all shadow-sm"
              title="Open browser print dialog"
            >
              <Printer size={15} /> Print Receipt
            </button>
          </div>

          <button
            type="button"
            onClick={onConfirmCheckout}
            disabled={loading}
            className="w-full py-3.5 bg-brand-orange hover:bg-brand-orange-hover text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-md shadow-brand-orange/30 active:scale-95 transition-all disabled:opacity-50"
          >
            <CheckCircle2 size={18} /> {loading ? 'Finalizing...' : 'Confirm & Complete Sale'}
          </button>
        </div>

      </div>
    </div>
  );
}