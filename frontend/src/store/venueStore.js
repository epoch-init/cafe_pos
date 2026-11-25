import { create } from 'zustand';
import api from '../lib/axios';

const useVenueStore = create((set) => ({
  venueName: 'Zemen POS',
  footerText: 'Thank you for dining with us!',
  isSetupCompleted: true, // Default to true while checking to prevent layout flash
  isCheckingSetup: true,

  fetchSetupStatus: async () => {
    try {
      const res = await api.get('setup/status/');
      set({
        isSetupCompleted: res.data.is_setup_completed,
        venueName: res.data.venue_name || 'Zemen POS',
        footerText: res.data.footer_text || 'Thank you for dining with us!',
        isCheckingSetup: false
      });
      return res.data;
    } catch (e) {
      set({ isCheckingSetup: false });
      return null;
    }
  },

  setVenueDetails: (venueName, footerText) => {
    set({
      venueName,
      footerText,
      isSetupCompleted: true
    });
  }
}));

export default useVenueStore;