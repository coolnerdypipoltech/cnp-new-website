/**
 * Leaderboard storage.
 *
 * The whole UI talks to this tiny async interface:
 *
 *   getTop(limit)            -> Promise<Entry[]>        (best first)
 *   qualifies(score)         -> Promise<boolean>        (would it make the board?)
 *   submit(name, score)      -> Promise<{ entry, rank, entries }>
 *
 * The game uses the shared board kept by the server in `backend/`
 * (createRemoteLeaderboard). Its methods reject when the server can't be
 * reached or refuses, so callers have to handle that. createLocalLeaderboard is
 * the same interface on localStorage, for running without a server.
 */

import { pickStorage } from "./storage.js";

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

/** Same origin as the game: the web server forwards it to the backend. */
export const API_URL = "/api/leaderboard";
const TIMEOUT_MS = 5000;

export function createRemoteLeaderboard({
  url = API_URL,
  fetchImpl = (...args) => window.fetch(...args),
  maxEntries = MAX_ENTRIES,
  timeoutMs = TIMEOUT_MS,
} = {}) {
  /** GET (no options) or POST. Errors carry the HTTP `status` when there is one. */
  async function request(options) {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), timeoutMs);
    try {
      const res = await fetchImpl(url, { ...options, signal: abort.signal });
      if (!res.ok) {
        const error = new Error(`leaderboard: HTTP ${res.status}`);
        error.status = res.status;
        throw error;
      }
      const data = await res.json();
      if (!Array.isArray(data?.leaderboard)) {
        throw new Error("leaderboard: unexpected answer");
      }
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  const toEntries = (rows) =>
    rows
      .filter(isEntry)
      .slice(0, maxEntries)
      .map((e) => ({
        id: String(e.id),
        name: sanitizeName(e.name) || "???",
        score: e.score,
      }));

  async function getTop(limit = maxEntries) {
    const { leaderboard: rows } = await request();
    return toEntries(rows).slice(0, limit);
  }

  return {
    getTop,

    async qualifies(score) {
      if (!(score > 0)) return false;
      const entries = await getTop();
      if (entries.length < maxEntries) return true;
      return score > entries[entries.length - 1].score;
    },

    async submit(name, score) {
      const sent = {
        name: sanitizeName(name) || "???",
        score: Math.max(0, Math.floor(score)),
      };
      const data = await request({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sent),
      });
      const entries = toEntries(data.leaderboard);
      // someone may have taken the last place since `qualifies` said yes
      const rank = data.added ? data.rank : null;
      const entry = rank ? entries[rank - 1] : { id: null, ...sent };
      return { entry, rank, entries };
    },
  };
}

const leaderboard = createRemoteLeaderboard();
export default leaderboard;
