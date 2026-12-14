import { useState, useMemo } from 'react';
import { Printer, X, ChefHat, Download, Layers } from 'lucide-react';
import useVenueStore from '../store/venueStore';
import { printReceipt, generateUniqueFileName } from '../lib/printUtils';
import { downloadKitchenTicketPdf } from '../lib/pdfReceiptGenerator';
import { generateKitchenTicketHtml, generateCustomerReceiptHtml } from '../lib/receiptTemplate';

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

  // Group items by their actual kitchen station
  const stationGroups = useMemo(() => {
    const groups = {};
    items.forEach(item => {
      const kId = item.kitchen_id || 0;
      const kName = item.kitchen_name || 'General Prep';
      if (!groups[kId]) {
        groups[kId] = {
          kitchen_id: kId,
          kitchen_name: kName,
          items: []
        };
      }
      groups[kId].items.push(item);
    });
    return Object.values(groups);
  }, [items]);

  const [activeTab, setActiveTab] = useState(0);

  if (!isOpen) return null;

  // Print single station ticket
  const handlePrintStation = (station) => {
    const ticketHtml = generateKitchenTicketHtml({
      venueName,
      stationName: station.kitchen_name,
      tableName,
      serverName,
      items: station.items
    });
    const fileName = generateUniqueFileName(`KOT_${station.kitchen_name}_${tableName}`);
    printReceipt(fileName, ticketHtml);
  };

  // Download single station ticket as PDF
  const handleDownloadStationPdf = (station) => {
    downloadKitchenTicketPdf({
      venueName,
      stationName: station.kitchen_name,
      tableName,
      serverName,
      items: station.items
    });
  };

  // Print all station tickets individually in sequence
  const handlePrintAllStations = () => {
    stationGroups.forEach((station, idx) => {
      setTimeout(() => {
        handlePrintStation(station);
      }, idx * 600);
    });
    onConfirmSend();
  };

  // Print server check
  const handlePrintServerCheck = () => {
    const checkHtml = generateCustomerReceiptHtml({
      venueName,
      receiptTitle: 'SERVER ROUND CHECK',
      tableName,
      serverName,
      items,
      subtotal: total / 1.15,
      tax: total - (total / 1.15),
      total,
      footerText: 'Table round dispatched for preparation'
    });
    const fileName = generateUniqueFileName(`Server_Check_${tableName}`);
    printReceipt(fileName, checkHtml);
  };

  const currentStation = stationGroups[activeTab] || stationGroups[0];

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[999] flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
      <div className="bg-surface p-5 sm:p-7 rounded-[2.5rem] w-full max-w-lg shadow-2xl border border-border-light flex flex-col scale-in-center max-h-[94dvh]">

        {/* Header */}
        <div className="flex justify-between items-center pb-3 border-b border-border-light shrink-0">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-text-main flex items-center gap-2">
              <ChefHat size={22} className="text-brand-orange" /> Kitchen Order Tickets (KOT)
            </h2>
            <p className="text-xs text-text-muted mt-0.5">
              {stationGroups.length} separate station ticket{stationGroups.length > 1 ? 's' : ''} for this round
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
                  items: currentStation.items
                })
              }} />

              {/* Station-specific quick export controls */}
              <div className="flex gap-2 pt-3 border-t border-dashed border-stone-400 mt-3">
                <button
                  type="button"
                  onClick={() => handleDownloadStationPdf(currentStation)}
                  className="flex-1 py-1.5 bg-stone-100 hover:bg-stone-200 text-black text-[11px] font-bold rounded-lg flex items-center justify-center gap-1 transition-colors"
                >
                  <Download size={13} /> Save PDF ({currentStation.kitchen_name})
                </button>
                <button
                  type="button"
                  onClick={() => handlePrintStation(currentStation)}
                  className="flex-1 py-1.5 bg-stone-900 text-white text-[11px] font-bold rounded-lg flex items-center justify-center gap-1 transition-colors"
                >
                  <Printer size={13} /> Print ({currentStation.kitchen_name})
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Actions Footer */}
        <div className="flex flex-col gap-2 pt-3 border-t border-border-light shrink-0">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handlePrintServerCheck}
              className="py-3 px-3 bg-bg-main border border-border-light text-text-main rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-gray-100 dark:hover:bg-stone-800 active:scale-95 transition-all shadow-sm"
              title="Print server table check for guest records"
            >
              <Layers size={15} /> Print Server Check
            </button>
            <button
              type="button"
              onClick={handlePrintAllStations}
              disabled={loading}
              className="py-3 px-3 bg-brand-orange text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-brand-orange-hover active:scale-95 transition-all shadow-md shadow-brand-orange/20 disabled:opacity-50"
            >
              <Printer size={15} /> {loading ? 'Sending...' : 'Print All Station Tickets'}
            </button>
          </div>

          <button
            type="button"
            onClick={onConfirmSend}
            disabled={loading}
            className="w-full py-2.5 rounded-xl text-text-muted hover:text-text-main font-bold text-xs transition-colors"
          >
            Dispatch to Table Without Printing
          </button>
        </div>

      </div>
    </div>
  );
}