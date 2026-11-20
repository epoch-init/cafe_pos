import { describe, it, expect, beforeEach, vi } from 'vitest';
import useVenueStore from './venueStore';
import api from '../lib/axios';

vi.mock('../lib/axios', () => ({
  default: {
    get: vi.fn(),
  },
}));

describe('useVenueStore', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useVenueStore.setState({
      venueName: 'Lodi POS',
      footerText: 'Thank you for dining with us!',
      isSetupCompleted: true,
      isCheckingSetup: true
    });
  });

  it('initializes with default venue values', () => {
    const state = useVenueStore.getState();
    expect(state.venueName).toBe('Lodi POS');
    expect(state.isSetupCompleted).toBe(true);
    expect(state.isCheckingSetup).toBe(true);
  });

  it('fetchSetupStatus updates store with API response', async () => {
    api.get.mockResolvedValueOnce({
      data: {
        is_setup_completed: false,
        venue_name: 'Red Sea Bistro',
        footer_text: 'Fresh Seafood Daily'
      }
    });

    const data = await useVenueStore.getState().fetchSetupStatus();

    const state = useVenueStore.getState();
    expect(state.isSetupCompleted).toBe(false);
    expect(state.venueName).toBe('Red Sea Bistro');
    expect(state.footerText).toBe('Fresh Seafood Daily');
    expect(state.isCheckingSetup).toBe(false);
    expect(data.venue_name).toBe('Red Sea Bistro');
  });

  it('fetchSetupStatus handles API failure gracefully', async () => {
    api.get.mockRejectedValueOnce(new Error('Network error'));

    const result = await useVenueStore.getState().fetchSetupStatus();

    const state = useVenueStore.getState();
    expect(state.isCheckingSetup).toBe(false);
    expect(result).toBeNull();
  });

  it('setVenueDetails manually sets venue values', () => {
    useVenueStore.getState().setVenueDetails('Massawa Cafe', 'Best Coffee in Town');

    const state = useVenueStore.getState();
    expect(state.venueName).toBe('Massawa Cafe');
    expect(state.footerText).toBe('Best Coffee in Town');
    expect(state.isSetupCompleted).toBe(true);
  });
});