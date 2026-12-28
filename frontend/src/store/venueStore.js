import { create } from 'zustand';
import api from '../lib/axios';

export const getInitialReceiptFontScale = () => {
  if (typeof localStorage !== 'undefined') {
    const saved = localStorage.getItem('receipt_font_scale') || localStorage.getItem('font_scale');
    if (saved) {
      const parsed = parseInt(saved, 10);
      if (!isNaN(parsed) && parsed >= 70 && parsed <= 150) {
        return parsed;
      }
    }
  }
  return 100;
};

// Reset root document element font size so web app UI remains at natural 100%
if (typeof document !== 'undefined') {
  document.documentElement.style.fontSize = '';
}

const useVenueStore = create((set) => ({
  venueName: 'Zemen POS',
  footerText: 'Thank you for dining with us!',
  loginBackground: null,
  printerTarget: '',
  autoPrintReceipt: false,
  autoSettleOrders: false,
  printPriceOnKot: true,
  manualTableAssignment: false,
  receiptFontScale: getInitialReceiptFontScale(),
  fontScale: getInitialReceiptFontScale(),
  isSetupCompleted: false,
  isCheckingSetup: true,

  fetchSetupStatus: async () => {
    try {
      const res = await api.get('setup/status/');
      const serverScale = res.data.font_scale ? parseInt(res.data.font_scale, 10) : getInitialReceiptFontScale();

      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('receipt_font_scale', serverScale.toString());
      }

      set({
        isSetupCompleted: Boolean(res.data.is_setup_completed),
        venueName: res.data.venue_name || 'Zemen POS',
        footerText: res.data.footer_text || 'Thank you for dining with us!',
        loginBackground: res.data.login_background || null,
        printerTarget: res.data.printer_target || '',
        autoPrintReceipt: Boolean(res.data.auto_print_receipt),
        autoSettleOrders: Boolean(res.data.auto_settle_orders),
        printPriceOnKot: res.data.print_price_on_kot !== undefined ? Boolean(res.data.print_price_on_kot) : true,
        manualTableAssignment: Boolean(res.data.manual_table_assignment),
        receiptFontScale: serverScale,
        fontScale: serverScale,
        isCheckingSetup: false
      });
      return res.data;
    } catch (e) {
      set({ isSetupCompleted: false, isCheckingSetup: false });
      return null;
    }
  },

  setReceiptFontScale: (scale) => {
    const validScale = Math.max(70, Math.min(150, parseInt(scale, 10) || 100));
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('receipt_font_scale', validScale.toString());
    }
    set({ receiptFontScale: validScale, fontScale: validScale });
  },

  setVenueDetails: ({ venueName, footerText, loginBackground, printerTarget, autoPrintReceipt, autoSettleOrders, printPriceOnKot, manualTableAssignment, fontScale, receiptFontScale, isSetupCompleted }) => {
    const effectiveScale = receiptFontScale !== undefined ? receiptFontScale : (fontScale !== undefined ? fontScale : undefined);
    if (effectiveScale !== undefined && typeof localStorage !== 'undefined') {
      localStorage.setItem('receipt_font_scale', parseInt(effectiveScale, 10).toString());
    }

    set((state) => ({
      venueName: venueName !== undefined ? venueName : state.venueName,
      footerText: footerText !== undefined ? footerText : state.footerText,
      loginBackground: loginBackground !== undefined ? loginBackground : state.loginBackground,
      printerTarget: printerTarget !== undefined ? printerTarget : state.printerTarget,
      autoPrintReceipt: autoPrintReceipt !== undefined ? Boolean(autoPrintReceipt) : state.autoPrintReceipt,
      autoSettleOrders: autoSettleOrders !== undefined ? Boolean(autoSettleOrders) : state.autoSettleOrders,
      printPriceOnKot: printPriceOnKot !== undefined ? Boolean(printPriceOnKot) : state.printPriceOnKot,
      manualTableAssignment: manualTableAssignment !== undefined ? Boolean(manualTableAssignment) : state.manualTableAssignment,
      receiptFontScale: effectiveScale !== undefined ? parseInt(effectiveScale, 10) : state.receiptFontScale,
      fontScale: effectiveScale !== undefined ? parseInt(effectiveScale, 10) : state.fontScale,
      isSetupCompleted: isSetupCompleted !== undefined ? Boolean(isSetupCompleted) : state.isSetupCompleted
    }));
  }
}));

export default useVenueStore;