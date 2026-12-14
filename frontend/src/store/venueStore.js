import { create } from 'zustand';
import api from '../lib/axios';

const useVenueStore = create((set) => ({
  venueName: 'Zemen POS',
  footerText: 'Thank you for dining with us!',
  loginBackground: null,
  isSetupCompleted: true, // Default to true while checking to prevent layout flash
  isCheckingSetup: true,

  fetchSetupStatus: async () => {
    try {
      const res = await api.get('setup/status/');
      set({
        isSetupCompleted: res.data.is_setup_completed,
        venueName: res.data.venue_name || 'Zemen POS',
        footerText: res.data.footer_text || 'Thank you for dining with us!',
        loginBackground: res.data.login_background || null,
        isCheckingSetup: false
      });
      return res.data;
    } catch (e) {
      set({ isCheckingSetup: false });
      return null;
    }
  },

  setVenueDetails: (venueName, footerText, loginBackground = null) => {
    set((state) => ({
      venueName: venueName || state.venueName,
      footerText: footerText || state.footerText,
      loginBackground: loginBackground !== undefined ? loginBackground : state.loginBackground,
      isSetupCompleted: true
    }));
  }
}));

export default useVenueStore;