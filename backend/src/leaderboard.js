/**
 * Top-N leaderboard stored in SQLite (built-in `node:sqlite`, no dependencies).
 *
 *   getLeaderboard()          -> [{ rank, id, name, score }]   best first
 *   addScore(name, score)     -> { added, rank, entry, leaderboard }
 *
 * The table only ever holds the top `maxEntries` rows: every time a score gets
 * in, whatever falls out of the top is deleted. The rank is not stored, it is
 * the row's position when sorted by score (highest first); on equal scores the
 * one that got there first stays ahead.
 */

import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

export const MAX_ENTRIES = 10;
export const NAME_MAX = 8;
// Highest score accepted, to keep absurd values off the board. Distance alone
// gives at most 160 points a second, so this is some 50 minutes of flawless play.
export const MAX_SCORE = 500_000;

export class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = "ValidationError";
  }
}

/** Same rules as the game: uppercase, A-Z 0-9 space . _ - only, max NAME_MAX. */
export function sanitizeName(raw) {
  return String(raw ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9 ._-]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, NAME_MAX);
}

function parseScore(score, maxScore) {
  if (typeof score !== "number" || !Number.isFinite(score) || score < 0) {
    throw new ValidationError("score must be a non-negative number");
  }
  if (score > maxScore) {
    throw new ValidationError(`score cannot be higher than ${maxScore}`);
  }
  return Math.floor(score);
}

/**
 * @param {object}  [options]
 * @param {string}  [options.file=":memory:"]  path of the .db file
 * @param {number}  [options.maxEntries=10]
 * @param {number}  [options.maxScore=MAX_SCORE]  higher scores are rejected
 */
export function createLeaderboard({
  file = ":memory:",
  maxEntries = MAX_ENTRIES,
  maxScore = MAX_SCORE,
} = {}) {
  if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });

  const db = new DatabaseSync(file);
  db.exec(`
    CREATE TABLE IF NOT EXISTS scores (
      id    INTEGER PRIMARY KEY AUTOINCREMENT,
      name  TEXT    NOT NULL,
      score INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_scores_rank ON scores (score DESC, id ASC);
  `);

  const selectTop = db.prepare(
    "SELECT id, name, score FROM scores ORDER BY score DESC, id ASC LIMIT ?",
  );
  const selectCount = db.prepare("SELECT COUNT(*) AS n FROM scores");
  const selectLowest = db.prepare("SELECT MIN(score) AS score FROM scores");
  const insert = db.prepare("INSERT INTO scores (name, score) VALUES (?, ?)");
  const selectRank = db.prepare(
    `SELECT COUNT(*) + 1 AS rank FROM scores
      WHERE score > ? OR (score = ? AND id < ?)`,
  );
  const pruneToTop = db.prepare(
    `DELETE FROM scores WHERE id NOT IN (
       SELECT id FROM scores ORDER BY score DESC, id ASC LIMIT ?
     )`,
  );

  /** Current top, best first, with its position. */
  function getLeaderboard() {
    return selectTop.all(maxEntries).map((row, i) => ({
      rank: i + 1,
      id: row.id,
      name: row.name,
      score: row.score,
    }));
  }

  /**
   * Try to put a score on the board. If it beats someone (or the board is not
   * full yet) it goes in at its place and whoever drops below `maxEntries` is
   * removed. A score that does not make the cut returns `added: false`.
   */
  function addScore(name, score) {
    const cleanName = sanitizeName(name) || "???";
    const value = parseScore(score, maxScore);

    db.exec("BEGIN IMMEDIATE");
    let result;
    try {
      const full = selectCount.get().n >= maxEntries;
      const makesIt =
        value > 0 && (!full || value > selectLowest.get().score);

      if (makesIt) {
        const { lastInsertRowid } = insert.run(cleanName, value);
        const { rank } = selectRank.get(value, value, lastInsertRowid);
        pruneToTop.run(maxEntries);
        result = {
          added: true,
          rank,
          entry: {
            rank,
            id: Number(lastInsertRowid),
            name: cleanName,
            score: value,
          },
        };
      } else {
        result = { added: false, rank: null, entry: null };
      }
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }

    return { ...result, leaderboard: getLeaderboard() };
  }

  return { getLeaderboard, addScore, close: () => db.close() };
}
