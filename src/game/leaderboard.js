/**
 * Leaderboard storage.
 *
 * The whole UI talks to this tiny async interface:
 *
 *   getTop(limit)            -> Promise<Entry[]>        (best first)
 *   qualifies(score)         -> Promise<boolean>        (would it make the board?)
 *   submit(name, score)      -> Promise<{ entry, rank, entries }>
 *
 * Today it is backed by localStorage. When the scores move to a server, write
 * another factory with the same three methods (fetch / POST) and change the
 * default export at the bottom — nothing else in the game has to change.
 */

export const MAX_ENTRIES = 10;
export const NAME_MAX = 8;
export const STORAGE_KEY = "cnp-dash:leaderboard:v1";

/** Uppercase, A-Z 0-9 space . _ - only, trimmed, max NAME_MAX chars. */
export function sanitizeName(raw) {
  return String(raw ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9 ._-]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, NAME_MAX);
}

function isEntry(e) {
  return (
    e &&
    typeof e === "object" &&
    typeof e.name === "string" &&
    Number.isFinite(e.score)
  );
}

const byRank = (a, b) => b.score - a.score || a.createdAt - b.createdAt;

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => void map.set(k, String(v)),
    removeItem: (k) => void map.delete(k),
  };
}

/** localStorage can throw (private mode, blocked cookies) — fall back to memory. */
function pickStorage() {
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

export function createLocalLeaderboard({
  storage = pickStorage(),
  key = STORAGE_KEY,
  maxEntries = MAX_ENTRIES,
} = {}) {
  function read() {
    try {
      const raw = storage.getItem(key);
      if (!raw) return [];
      const data = JSON.parse(raw);
      if (!Array.isArray(data)) return [];
      return data
        .filter(isEntry)
        .map((e, i) => ({
          id: String(e.id ?? `${i}`),
          name: sanitizeName(e.name) || "???",
          score: Math.max(0, Math.floor(e.score)),
          createdAt: Number.isFinite(e.createdAt) ? e.createdAt : 0,
        }))
        .sort(byRank)
        .slice(0, maxEntries);
    } catch {
      return [];
    }
  }

  function write(entries) {
    try {
      storage.setItem(key, JSON.stringify(entries));
    } catch {
      /* storage full / blocked: the score just won't persist */
    }
  }

  return {
    async getTop(limit = maxEntries) {
      return read().slice(0, limit);
    },

    async qualifies(score) {
      if (!(score > 0)) return false;
      const entries = read();
      if (entries.length < maxEntries) return true;
      return score > entries[entries.length - 1].score;
    },

    async submit(name, score) {
      const clean = sanitizeName(name) || "???";
      const entry = {
        id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
        name: clean,
        score: Math.max(0, Math.floor(score)),
        createdAt: Date.now(),
      };
      const all = [...read(), entry].sort(byRank);
      const entries = all.slice(0, maxEntries);
      write(entries);
      const idx = entries.findIndex((e) => e.id === entry.id);
      return { entry, rank: idx === -1 ? null : idx + 1, entries };
    },

    async clear() {
      try {
        storage.removeItem(key);
      } catch {
        /* ignore */
      }
    },
  };
}

const leaderboard = createLocalLeaderboard();
export default leaderboard;
