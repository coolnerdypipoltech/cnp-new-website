/**
 * Global (lifetime) player stats. Right now just the coin counter that keeps
 * growing across runs.
 *
 *   getTotalCoins()   -> Promise<number>
 *   addCoins(n)       -> Promise<number>   (the new total)
 *   spendCoins(n)     -> Promise<{ ok: boolean, total: number }>
 *                        (ok = false and nothing taken when there are fewer than n)
 *
 * Like the leaderboard this is async on purpose: when the numbers move to a
 * server, write a fetch-based version with the same methods and change the
 * default export at the bottom. (A server must be the one to decide whether a
 * purchase goes through, otherwise coins can be edited in the browser.)
 */

import { pickStorage } from "./storage.js";

export const STATS_KEY = "cnp-dash:stats:v1";

export function createLocalStats({ storage = pickStorage(), key = STATS_KEY } = {}) {
  function read() {
    try {
      const data = JSON.parse(storage.getItem(key) || "{}");
      const coins = Math.floor(Number(data && data.coins));
      return { coins: Number.isFinite(coins) && coins > 0 ? coins : 0 };
    } catch {
      return { coins: 0 };
    }
  }

  function write(stats) {
    try {
      storage.setItem(key, JSON.stringify(stats));
    } catch {
      /* storage full / blocked: the total just won't persist */
    }
  }

  return {
    async getTotalCoins() {
      return read().coins;
    },

    async addCoins(n) {
      const add = Math.max(0, Math.floor(Number(n) || 0));
      const stats = read();
      stats.coins += add;
      if (add > 0) write(stats);
      return stats.coins;
    },

    async spendCoins(n) {
      const cost = Math.max(0, Math.floor(Number(n) || 0));
      const stats = read();
      if (stats.coins < cost) return { ok: false, total: stats.coins };
      stats.coins -= cost;
      if (cost > 0) write(stats);
      return { ok: true, total: stats.coins };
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

const stats = createLocalStats();
export default stats;
