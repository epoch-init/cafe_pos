import { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Printer, X, ChefHat } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../lib/axios';
import useVenueStore from '../store/venueStore';
import { generateKitchenTicketHtml } from '../lib/receiptTemplate';

export default function KitchenOrderPreviewModal({
  isOpen,
  onClose,
  onConfirmSend,
  items = [],
  tableName = 'Table',
  serverName = 'Staff',
  orderId = null,
  total = 0,
  loading = false
}) {
  const { t } = useTranslation();
  const venueName = useVenueStore((state) => state.venueName) || 'Zemen POS';
  const defaultPrinterTarget = useVenueStore((state) => state.printerTarget);
  const printPriceOnKot = useVenueStore((state) => state.printPriceOnKot);

  const stationGroups = useMemo(() => {
    const groups = {};
    items.forEach(item => {
      const kId = item.kitchen_id || 0;
      const kName = item.kitchen_name || 'General Prep';
      if (!groups[kId]) {
        groups[kId] = {
          kitchen_id: kId,
          kitchen_name: kName,
          printer_target: item.printer_target || '',
          items: []
        };
      }
      groups[kId].items.push(item);
    });
    return Object.values(groups);
  }, [items]);

  const [activeTab, setActiveTab] = useState(0);
  const [printingDirect, setPrintingDirect] = useState(false);

  if (!isOpen) return null;

  const handlePrintStationDirect = async (station) => {
    setPrintingDirect(true);
    try {
      const res = await api.post('printers/print-kot/', {
        stationName: station.kitchen_name,
        tableName,
        serverName,
        order_id: orderId,
        items: station.items,
        kitchen_id: station.kitchen_id,
        target: station.printer_target || defaultPrinterTarget
      });
      toast.success(res.data.message || `${station.kitchen_name} ${t('print_station_ticket')}`);
    } catch (err) {
      toast.error(err.response?.data?.error || `Failed to print to ${station.kitchen_name}`);
    } finally {
      setPrintingDirect(false);
    }
  };

  const handlePrintAllStationsDirect = async () => {
    setPrintingDirect(true);
    try {
      for (const station of stationGroups) {
        await api.post('printers/print-kot/', {
          stationName: station.kitchen_name,
          tableName,
          serverName,
          order_id: orderId,
          items: station.items,
          kitchen_id: station.kitchen_id,
          target: station.printer_target || defaultPrinterTarget
        });
      }
      toast.success('All station tickets sent to thermal printer!');
      onConfirmSend({ skipPrinter: true });
    } catch (err) {
      toast.error('Failed to print station tickets. Please check printer.');
    } finally {
      setPrintingDirect(false);
    }
  };

  const currentStation = stationGroups[activeTab] || stationGroups[0];

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[999] flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
      <div className="bg-surface p-5 sm:p-7 rounded-[2.5rem] w-full max-w-lg shadow-2xl border border-border-light flex flex-col scale-in-center max-h-[94dvh]">

        {/* Header */}
        <div className="flex justify-between items-center pb-3 border-b border-border-light shrink-0">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-text-main flex items-center gap-2">
              <ChefHat size={22} className="text-brand-orange" /> {t('kot_title')}
            </h2>
            <p className="text-xs text-text-muted mt-0.5">
              {t('kot_direct_preview', { count: stationGroups.length })}
              {printPriceOnKot && ` • ${t('prices_included_kot')}`}
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 text-text-muted hover:text-text-main bg-gray-100 dark:bg-stone-800 rounded-full">
            <X size={18} />
          </button>
        </div>

        {/* Station Tabs */}
        {stationGroups.length > 1 && (
          <div className="flex gap-2 p-1.5 bg-bg-main border border-border-light rounded-2xl overflow-x-auto hide-scrollbar shrink-0 my-2">
            {stationGroups.map((group, idx) => (
              <button
                key={group.kitchen_id}
                onClick={() => setActiveTab(idx)}
                className={`px-3 py-1.5 rounded-xl font-bold text-xs whitespace-nowrap transition-all ${activeTab === idx
                  ? 'bg-brand-orange text-white shadow-sm'
                  : 'text-text-muted hover:text-text-main'
                  }`}
              >
                {group.kitchen_name} ({group.items.length})
              </button>
            ))}
          </div>
        )}

        {/* Active Station Ticket Preview */}
        <div className="flex-1 overflow-y-auto py-2">
          {currentStation && (
            <div className="w-full bg-white text-black p-4 rounded-2xl shadow-md border border-stone-300 mx-auto max-w-[340px]">
              <div dangerouslySetInnerHTML={{
                __html: generateKitchenTicketHtml({
                  venueName,
                  stationName: currentStation.kitchen_name,
                  tableName,
                  serverName,
                  orderId,
                  items: currentStation.items,
                  printPrices: printPriceOnKot
                })
              }} />

              {/* Station-specific quick direct print button */}
              <div className="pt-3 border-t border-dashed border-stone-400 mt-3">
                <button
                  type="button"
                  onClick={() => handlePrintStationDirect(currentStation)}
                  disabled={printingDirect}
                  className="w-full py-2 bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 transition-colors shadow-sm disabled:opacity-50"
                >
                  <Printer size={14} /> {t('print_station_ticket', { station: currentStation.kitchen_name })}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Actions Footer */}
        <div className="flex flex-col gap-2 pt-3 border-t border-border-light shrink-0">
          <button
            type="button"
            onClick={handlePrintAllStationsDirect}
            disabled={loading || printingDirect}
            className="w-full py-3.5 bg-brand-orange text-white rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 hover:bg-brand-orange-hover active:scale-95 transition-all shadow-md shadow-brand-orange/20 disabled:opacity-50"
          >
            <Printer size={16} /> {printingDirect ? t('scanning') : t('print_all_stations_dispatch')}
          </button>

          <button
            type="button"
            onClick={() => onConfirmSend({ skipPrinter: false })}
            disabled={loading || printingDirect}
            className="w-full py-2.5 rounded-xl text-text-muted hover:text-text-main font-bold text-xs transition-colors"
          >
            {t('dispatch_without_printing')}
          </button>
        </div>

      </div>
    </div>
  );
}