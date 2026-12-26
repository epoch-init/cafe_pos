import { create } from 'zustand';
import api from '../lib/axios';

/**
 * Proportionally scales root typography across the whole application.
 * Because all Tailwind classes (text-xs, text-sm, text-base, text-lg, text-xl) use `rem`,
 * setting document.documentElement.style.fontSize to a percentage (e.g. 110%) scales
 * all font sizes proportionally without making every text identical in size.
 */
export const applyFontScaleToDOM = (scale) => {
  if (typeof document !== 'undefined') {
    const validScale = Math.max(70, Math.min(150, parseInt(scale, 10) || 100));
    document.documentElement.style.fontSize = `${validScale}%`;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('font_scale', validScale.toString());
    }
  }
};

export const getInitialFontScale = () => {
  if (typeof localStorage !== 'undefined') {
    const saved = localStorage.getItem('font_scale');
    if (saved) {
      const parsed = parseInt(saved, 10);
      if (!isNaN(parsed) && parsed >= 70 && parsed <= 150) {
        return parsed;
      }
    }
  }
  return 100;
};

// Immediately apply saved scale on script load to eliminate visual layout flash
applyFontScaleToDOM(getInitialFontScale());

const useVenueStore = create((set) => ({
  venueName: 'Zemen POS',
  footerText: 'Thank you for dining with us!',
  loginBackground: null,
  printerTarget: '',
  autoPrintReceipt: false,
  autoSettleOrders: false,
  printPriceOnKot: true,
  fontScale: getInitialFontScale(),
  isSetupCompleted: false,
  isCheckingSetup: true,

  fetchSetupStatus: async () => {
    try {
      const res = await api.get('setup/status/');
      const serverScale = res.data.font_scale ? parseInt(res.data.font_scale, 10) : getInitialFontScale();
      applyFontScaleToDOM(serverScale);

      set({
        isSetupCompleted: Boolean(res.data.is_setup_completed),
        venueName: res.data.venue_name || 'Zemen POS',
        footerText: res.data.footer_text || 'Thank you for dining with us!',
        loginBackground: res.data.login_background || null,
        printerTarget: res.data.printer_target || '',
        autoPrintReceipt: Boolean(res.data.auto_print_receipt),
        autoSettleOrders: Boolean(res.data.auto_settle_orders),
        printPriceOnKot: res.data.print_price_on_kot !== undefined ? Boolean(res.data.print_price_on_kot) : true,
        fontScale: serverScale,
        isCheckingSetup: false
      });
      return res.data;
    } catch (e) {
      set({ isSetupCompleted: false, isCheckingSetup: false });
      return null;
    }
  },

  setFontScale: (scale) => {
    const validScale = Math.max(70, Math.min(150, parseInt(scale, 10) || 100));
    applyFontScaleToDOM(validScale);
    set({ fontScale: validScale });
  },

  setVenueDetails: ({ venueName, footerText, loginBackground, printerTarget, autoPrintReceipt, autoSettleOrders, printPriceOnKot, fontScale, isSetupCompleted }) => {
    if (fontScale !== undefined) {
      applyFontScaleToDOM(fontScale);
    }
    set((state) => ({
      venueName: venueName !== undefined ? venueName : state.venueName,
      footerText: footerText !== undefined ? footerText : state.footerText,
      loginBackground: loginBackground !== undefined ? loginBackground : state.loginBackground,
      printerTarget: printerTarget !== undefined ? printerTarget : state.printerTarget,
      autoPrintReceipt: autoPrintReceipt !== undefined ? Boolean(autoPrintReceipt) : state.autoPrintReceipt,
      autoSettleOrders: autoSettleOrders !== undefined ? Boolean(autoSettleOrders) : state.autoSettleOrders,
      printPriceOnKot: printPriceOnKot !== undefined ? Boolean(printPriceOnKot) : state.printPriceOnKot,
      fontScale: fontScale !== undefined ? parseInt(fontScale, 10) : state.fontScale,
      isSetupCompleted: isSetupCompleted !== undefined ? Boolean(isSetupCompleted) : state.isSetupCompleted
    }));
  }
}));

export default useVenueStore;