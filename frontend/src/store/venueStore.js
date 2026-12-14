import { create } from 'zustand';
import api from '../lib/axios';

const useVenueStore = create((set) => ({
  venueName: 'Zemen POS',
  footerText: 'Thank you for dining with us!',
  loginBackground: null,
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
        isCheckingSetup: false
      });
      return res.data;
    } catch (e) {
      // Backend database unreachable: cannot assume setup is completed
      set({ isSetupCompleted: false, isCheckingSetup: false });
      return null;
    }
  },

  setVenueDetails: ({ venueName, footerText, loginBackground, isSetupCompleted }) => {
    set((state) => ({
      venueName: venueName !== undefined ? venueName : state.venueName,
      footerText: footerText !== undefined ? footerText : state.footerText,
      loginBackground: loginBackground !== undefined ? loginBackground : state.loginBackground,
      isSetupCompleted: isSetupCompleted !== undefined ? Boolean(isSetupCompleted) : state.isSetupCompleted
    }));
  }
}));

export default useVenueStore;