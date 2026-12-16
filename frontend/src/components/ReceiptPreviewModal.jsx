import { Printer, X, Download, CheckCircle2 } from 'lucide-react';
import useVenueStore from '../store/venueStore';
import { printReceipt, generateUniqueFileName } from '../lib/printUtils';
import { downloadReceiptPdf } from '../lib/pdfReceiptGenerator';
import { generateCustomerReceiptHtml } from '../lib/receiptTemplate';

export default function ReceiptPreviewModal({
  isOpen,
  onClose,
  onConfirmCheckout = null,
  items = [],
  total = 0,
  tableName = 'Walk-in',
  serverName = 'Cashier',
  paidAmount = null,
  changeDue = null,
  paymentMethod = 'Cash',
  loading = false
}) {
  const venueName = useVenueStore((state) => state.venueName) || 'Zemen POS';
  const footerText = useVenueStore((state) => state.footerText) || '*** THANK YOU FOR VISITING ***';

  if (!isOpen) return null;

  const receiptData = {
    venueName,
    tableName,
    serverName,
    items,
    total,
    paidAmount,
    changeDue,
    paymentMethod,
    footerText
  };

  const receiptHtml = generateCustomerReceiptHtml(receiptData);

  const handleDownloadPdf = () => {
    downloadReceiptPdf(receiptData);
  };

  const handlePrint = () => {
    const fileName = generateUniqueFileName(`Receipt_${tableName}`);
    printReceipt(fileName, receiptHtml);
  };

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[999] flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
      <div className="bg-surface p-5 sm:p-7 rounded-[2.5rem] w-full max-w-md shadow-2xl border border-border-light flex flex-col scale-in-center max-h-[94dvh]">

        {/* Modal Header */}
        <div className="flex justify-between items-center pb-3 border-b border-border-light shrink-0">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-text-main flex items-center gap-2">
              <Printer size={20} className="text-brand-orange" /> Customer Receipt
            </h2>
            <p className="text-xs text-text-muted mt-0.5">80mm Professional Thermal Receipt Preview</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-text-muted hover:text-text-main bg-gray-100 dark:bg-stone-800 rounded-full transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* 80mm Realistic Thermal Paper Preview */}
        <div className="flex-1 overflow-y-auto py-3 px-1 my-2">
          <div className="w-full bg-white text-black p-4 rounded-2xl shadow-md border border-stone-300 font-mono text-[11px] leading-relaxed mx-auto max-w-[320px]">
            <div dangerouslySetInnerHTML={{ __html: receiptHtml }} />
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-col gap-2 pt-2 border-t border-border-light shrink-0">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="py-3 px-3 bg-bg-main border border-border-light text-text-main rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-gray-100 dark:hover:bg-stone-800 active:scale-95 transition-all shadow-sm"
              title="Download standalone 80mm PDF file"
            >
              <Download size={15} className="text-brand-orange" /> Download PDF
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="py-3 px-3 bg-bg-main border border-border-light text-text-main rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-gray-100 dark:hover:bg-stone-800 active:scale-95 transition-all shadow-sm"
              title="Send to 80mm thermal receipt printer"
            >
              <Printer size={15} /> Print Receipt
            </button>
          </div>

          {onConfirmCheckout ? (
            <button
              type="button"
              onClick={onConfirmCheckout}
              disabled={loading}
              className="w-full py-3.5 bg-brand-orange hover:bg-brand-orange-hover text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-md shadow-brand-orange/30 active:scale-95 transition-all disabled:opacity-50"
            >
              <CheckCircle2 size={18} /> {loading ? 'Finalizing...' : 'Confirm & Complete Sale'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="w-full py-3 bg-bg-main border border-border-light text-text-muted hover:text-text-main rounded-xl font-bold text-xs transition-colors"
            >
              Close Receipt
            </button>
          )}
        </div>

      </div>
    </div>
  );
}