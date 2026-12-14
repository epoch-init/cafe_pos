import { Printer, X, ChefHat, CheckCircle2 } from 'lucide-react';
import useVenueStore from '../store/venueStore';
import { printReceipt } from '../lib/printUtils';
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

  if (!isOpen) return null;

  // Separate kitchen food preparation items from bar drink items
  const kitchenFoodItems = items.filter(i => {
    const kName = (i.kitchen_name || '').toLowerCase();
    return !kName.includes('bar') && !kName.includes('drink') && !kName.includes('beverage');
  });

  const barDrinkItems = items.filter(i => {
    const kName = (i.kitchen_name || '').toLowerCase();
    return kName.includes('bar') || kName.includes('drink') || kName.includes('beverage');
  });

  const handlePrintTickets = () => {
    let combinedHtml = '';

    // 1. Kitchen Food Prep Ticket (KOT)
    if (kitchenFoodItems.length > 0) {
      combinedHtml += generateKitchenTicketHtml({
        venueName,
        stationName: 'MAIN KITCHEN',
        tableName,
        serverName,
        items: kitchenFoodItems
      });
      combinedHtml += '<div style="page-break-after: always; height: 10px;"></div>';
    }

    // 2. Beverage Bar Ticket (BOT)
    if (barDrinkItems.length > 0) {
      combinedHtml += generateKitchenTicketHtml({
        venueName,
        stationName: 'BEVERAGE BAR',
        tableName,
        serverName,
        items: barDrinkItems
      });
      combinedHtml += '<div style="page-break-after: always; height: 10px;"></div>';
    }

    // 3. Companion Server Round Check
    combinedHtml += generateCustomerReceiptHtml({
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

    const fileName = `KOT_${tableName.replace(/\s+/g, '_')}_${Date.now()}`;
    printReceipt(fileName, combinedHtml);
    onConfirmSend();
  };

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[999] flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
      <div className="bg-surface p-5 sm:p-7 rounded-[2.5rem] w-full max-w-lg shadow-2xl border border-border-light flex flex-col scale-in-center max-h-[94dvh]">

        {/* Header */}
        <div className="flex justify-between items-center pb-3 border-b border-border-light shrink-0">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-text-main flex items-center gap-2">
              <ChefHat size={22} className="text-brand-orange" /> Kitchen Order Tickets (KOT)
            </h2>
            <p className="text-xs text-text-muted mt-0.5">High-visibility tickets formatted for chefs and bartenders</p>
          </div>
          <button onClick={onClose} className="p-1.5 text-text-muted hover:text-text-main bg-gray-100 dark:bg-stone-800 rounded-full">
            <X size={18} />
          </button>
        </div>

        {/* Tickets Preview Container */}
        <div className="flex-1 overflow-y-auto py-3 space-y-4">

          {/* Kitchen KOT Preview */}
          <div className="w-full bg-white text-black p-4 rounded-2xl shadow-md border border-stone-300 mx-auto max-w-[340px]">
            <div dangerouslySetInnerHTML={{
              __html: generateKitchenTicketHtml({
                venueName,
                stationName: 'MAIN KITCHEN',
                tableName,
                serverName,
                items: kitchenFoodItems.length > 0 ? kitchenFoodItems : items
              })
            }} />
          </div>

          {/* Beverage Bar Ticket if drinks are present */}
          {barDrinkItems.length > 0 && (
            <div className="w-full bg-white text-black p-4 rounded-2xl shadow-md border border-stone-300 mx-auto max-w-[340px]">
              <div dangerouslySetInnerHTML={{
                __html: generateKitchenTicketHtml({
                  venueName,
                  stationName: 'BEVERAGE BAR',
                  tableName,
                  serverName,
                  items: barDrinkItems
                })
              }} />
            </div>
          )}

        </div>

        {/* Action Buttons */}
        <div className="flex gap-3 pt-3 border-t border-border-light shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="flex-1 py-3.5 bg-gray-100 dark:bg-stone-800 text-text-muted rounded-xl font-bold hover:bg-gray-200 transition-colors text-xs"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handlePrintTickets}
            disabled={loading}
            className="flex-[2] py-3.5 bg-brand-orange text-white rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-brand-orange-hover shadow-md shadow-brand-orange/30 transition-all active:scale-95 disabled:opacity-50 text-xs sm:text-sm"
          >
            <Printer size={18} /> {loading ? 'Dispatching...' : 'Print KOT Tickets & Send'}
          </button>
        </div>

      </div>
    </div>
  );
}