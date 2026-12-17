import { create } from 'zustand';
import api from '../lib/axios';

const useVenueStore = create((set) => ({
  venueName: 'Zemen POS',
  footerText: 'Thank you for dining with us!',
  loginBackground: null,
  printerTarget: '',
  autoPrintReceipt: false,
  isSetupCompleted: false, // Strictly false until verified from backend database!
  isCheckingSetup: true,

  fetchSetupStatus: async () => {
    try {
      const res = await api.get('setup/status/');
      set({
        isSetupCompleted: Boolean(res.data.is_setup_completed),
        venueName: res.data.venue_name || 'Zemen POS',
        footerText: res.data.footer_text || 'Thank you for dining with us!',
        loginBackground: res.data.login_background || null,
        printerTarget: res.data.printer_target || '',
        autoPrintReceipt: Boolean(res.data.auto_print_receipt),
        isCheckingSetup: false
      });
      return res.data;
    } catch (e) {
      set({ isSetupCompleted: false, isCheckingSetup: false });
      return null;
    }
  },

  setVenueDetails: ({ venueName, footerText, loginBackground, printerTarget, autoPrintReceipt, isSetupCompleted }) => {
    set((state) => ({
      venueName: venueName !== undefined ? venueName : state.venueName,
      footerText: footerText !== undefined ? footerText : state.footerText,
      loginBackground: loginBackground !== undefined ? loginBackground : state.loginBackground,
      printerTarget: printerTarget !== undefined ? printerTarget : state.printerTarget,
      autoPrintReceipt: autoPrintReceipt !== undefined ? Boolean(autoPrintReceipt) : state.autoPrintReceipt,
      isSetupCompleted: isSetupCompleted !== undefined ? Boolean(isSetupCompleted) : state.isSetupCompleted
    }));
  }
}));

export default useVenueStore;