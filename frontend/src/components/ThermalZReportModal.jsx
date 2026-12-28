import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Printer, X } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../lib/axios';
import useVenueStore from '../store/venueStore';
import { generateThermalZReportPreviewHtml } from '../lib/receiptTemplate';

export default function ThermalZReportModal({
  isOpen,
  onClose,
  zReportData,
  printedBy = 'Admin'
}) {
  const { t } = useTranslation();
  const venueName = useVenueStore((state) => state.venueName) || 'Zemen POS';
  const receiptFontScale = useVenueStore((state) => state.receiptFontScale || state.fontScale || 100);
  const [printing, setPrinting] = useState(false);

  if (!isOpen || !zReportData) return null;

  const previewHtml = generateThermalZReportPreviewHtml({
    venueName,
    zReportData,
    printedBy,
    fontScale: receiptFontScale
  });

  const handleDirectThermalPrint = async () => {
    setPrinting(true);
    try {
      const res = await api.post('printers/print-zreport/', {
        zReportData
      });
      toast.success(res.data.message || 'Z-Report sent to thermal printer!');
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to print thermal Z-Report.');
    } finally {
      setPrinting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[999] flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
      <div className="bg-surface p-5 sm:p-7 rounded-[2.5rem] w-full max-w-md shadow-2xl border border-border-light flex flex-col scale-in-center max-h-[94dvh]">

        {/* Modal Header */}
        <div className="flex justify-between items-center pb-3 border-b border-border-light shrink-0">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-text-main flex items-center gap-2">
              <Printer size={20} className="text-brand-orange" />
              Thermal Z-Report Slip Preview
            </h2>
            <p className="text-xs text-text-muted mt-0.5">
              80mm Monospace Receipt Slip (Scale: {receiptFontScale}%)
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-text-muted hover:text-text-main bg-gray-100 dark:bg-stone-800 rounded-full transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* 80mm Realistic Thermal Paper Preview Scaled Proportionally */}
        <div className="flex-1 overflow-y-auto py-3 px-1 my-2">
          <div className="w-full bg-white text-black p-4 rounded-2xl shadow-md border border-stone-300 font-mono text-[11px] leading-relaxed mx-auto max-w-[320px]">
            <div dangerouslySetInnerHTML={{ __html: previewHtml }} />
          </div>
        </div>

        {/* Actions Footer */}
        <div className="flex flex-col gap-2 pt-2 border-t border-border-light shrink-0">
          <button
            type="button"
            onClick={handleDirectThermalPrint}
            disabled={printing}
            className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-md shadow-emerald-600/20 active:scale-95 transition-all disabled:opacity-50"
          >
            <Printer size={16} />
            {printing ? 'Sending to Thermal Printer...' : 'Print to Thermal Printer'}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 bg-bg-main border border-border-light text-text-muted hover:text-text-main rounded-xl font-bold text-xs transition-colors"
          >
            {t('close') || 'Close'}
          </button>
        </div>

      </div>
    </div>
  );
}