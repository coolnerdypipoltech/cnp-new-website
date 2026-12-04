/**
 * Tiny storage helpers shared by the leaderboard and the global stats.
 * localStorage can throw (private mode, blocked cookies), so we fall back to a
 * plain in-memory Map: the game keeps working, the data just won't persist.
 */

export function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => void map.set(k, String(v)),
    removeItem: (k) => void map.delete(k),
  };
}

export function pickStorage() {
  try {
    const ls = window.localStorage;
    const probe = "__cnp_probe__";
    ls.setItem(probe, "1");
    ls.removeItem(probe);
    return ls;
  } catch {
    return memoryStorage();
  }
}
