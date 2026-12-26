import { create } from 'zustand';
import changelogData from '../data/changelog.json';

const STORAGE_KEY_VIEWED = 'zemen_pos_viewed_changes';
const STORAGE_KEY_SEEN_VER = 'zemen_pos_last_seen_version';

const getViewedIdsFromStorage = () => {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY_VIEWED);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
};

const allChangeIds = changelogData.flatMap((r) => r.changes.map((c) => c.id));
const latestVersion = changelogData[0]?.version || '1.0.0';

export const useChangelogStore = create((set, get) => ({
  releases: changelogData,
  latestVersion,
  viewedChangeIds: getViewedIdsFromStorage(),

  // Returns true if there is any change that hasn't been viewed yet
  hasUnread: () => {
    const viewed = new Set(get().viewedChangeIds);
    return allChangeIds.some((id) => !viewed.has(id));
  },

  // Returns true if a specific change ID is still new/unviewed
  isNewChange: (changeId) => {
    return !get().viewedChangeIds.includes(changeId);
  },

  // Mark a single change as viewed
  markAsViewed: (changeId) => {
    const current = get().viewedChangeIds;
    if (!current.includes(changeId)) {
      const updated = [...current, changeId];
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY_VIEWED, JSON.stringify(updated));
      }
      set({ viewedChangeIds: updated });
    }
  },

  // Mark all changes across all versions as viewed
  markAllAsViewed: () => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY_VIEWED, JSON.stringify(allChangeIds));
      localStorage.setItem(STORAGE_KEY_SEEN_VER, latestVersion);
    }
    set({ viewedChangeIds: allChangeIds });
  }
}));

export default useChangelogStore;