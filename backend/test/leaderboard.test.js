import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  createLeaderboard,
  MAX_SCORE,
  sanitizeName,
  ValidationError,
} from "../src/leaderboard.js";

const names = (lb) => lb.getLeaderboard().map((e) => e.name);

test("starts empty", () => {
  const lb = createLeaderboard();
  assert.deepEqual(lb.getLeaderboard(), []);
});

test("orders by score, best first, with its rank", () => {
  const lb = createLeaderboard();
  lb.addScore("B", 200);
  lb.addScore("A", 500);
  lb.addScore("C", 100);
  assert.deepEqual(lb.getLeaderboard(), [
    { rank: 1, id: 2, name: "A", score: 500 },
    { rank: 2, id: 1, name: "B", score: 200 },
    { rank: 3, id: 3, name: "C", score: 100 },
  ]);
});

test("addScore reports the place it landed in", () => {
  const lb = createLeaderboard();
  assert.equal(lb.addScore("A", 500).rank, 1);
  assert.equal(lb.addScore("B", 100).rank, 2);
  const mid = lb.addScore("C", 300);
  assert.equal(mid.added, true);
  assert.equal(mid.rank, 2);
  assert.deepEqual(mid.entry, { rank: 2, id: 3, name: "C", score: 300 });
  assert.deepEqual(names(lb), ["A", "C", "B"]);
});

test("on a tie the earlier score stays ahead", () => {
  const lb = createLeaderboard();
  lb.addScore("FIRST", 100);
  const second = lb.addScore("SECOND", 100);
  assert.equal(second.rank, 2);
  assert.deepEqual(names(lb), ["FIRST", "SECOND"]);
});

test("keeps only the top 10 and drops the lowest when beaten", () => {
  const lb = createLeaderboard();
  for (let i = 1; i <= 10; i++) lb.addScore(`P${i}`, i * 100); // 100..1000
  assert.equal(lb.getLeaderboard().length, 10);

  const res = lb.addScore("NEW", 550);
  assert.equal(res.added, true);
  assert.equal(res.rank, 6);

  const board = lb.getLeaderboard();
  assert.equal(board.length, 10);
  assert.ok(!names(lb).includes("P1"), "the old last place (100) falls out");
  assert.equal(board[9].score, 200);
  assert.deepEqual(
    board.map((e) => e.rank),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  );
});

test("a new #1 pushes everyone down and removes only the last", () => {
  const lb = createLeaderboard();
  for (let i = 1; i <= 10; i++) lb.addScore(`P${i}`, i * 100);
  const res = lb.addScore("KING", 5000);
  assert.equal(res.rank, 1);
  assert.equal(lb.getLeaderboard()[0].name, "KING");
  assert.equal(lb.getLeaderboard()[1].name, "P10");
  assert.ok(!names(lb).includes("P1"));
});

test("a score that does not beat the 10th is not added", () => {
  const lb = createLeaderboard();
  for (let i = 1; i <= 10; i++) lb.addScore(`P${i}`, i * 100);
  const before = lb.getLeaderboard();

  const lower = lb.addScore("LOW", 50);
  assert.equal(lower.added, false);
  assert.equal(lower.rank, null);
  assert.equal(lower.entry, null);

  const tie = lb.addScore("TIE", 100); // equal to the last place: it keeps it
  assert.equal(tie.added, false);

  assert.deepEqual(lb.getLeaderboard(), before);
});

test("score 0 never makes the board", () => {
  const lb = createLeaderboard();
  assert.equal(lb.addScore("ZERO", 0).added, false);
  assert.deepEqual(lb.getLeaderboard(), []);
});

test("floors decimal scores", () => {
  const lb = createLeaderboard();
  lb.addScore("A", 99.9);
  assert.equal(lb.getLeaderboard()[0].score, 99);
});

test("sanitizes the name like the game does", () => {
  assert.equal(sanitizeName("  dylan<script>  "), "DYLANSCR");
  assert.equal(sanitizeName("a   b"), "A B");
  assert.equal(sanitizeName(undefined), "");

  const lb = createLeaderboard();
  lb.addScore("ñññ", 10);
  lb.addScore(null, 20);
  lb.addScore("abcdefghijkl", 30);
  assert.deepEqual(names(lb), ["ABCDEFGH", "???", "???"]);
});

test("rejects invalid scores", () => {
  const lb = createLeaderboard();
  for (const bad of [-1, NaN, Infinity, "100", null, undefined, {}]) {
    assert.throws(() => lb.addScore("A", bad), ValidationError);
  }
  assert.deepEqual(lb.getLeaderboard(), []);
});

test("rejects scores above the cap", () => {
  const lb = createLeaderboard();
  assert.equal(lb.addScore("TOP", MAX_SCORE).added, true);
  assert.throws(() => lb.addScore("HACK", MAX_SCORE + 1), ValidationError);
  assert.deepEqual(names(lb), ["TOP"]);

  const custom = createLeaderboard({ maxScore: 100 });
  assert.throws(() => custom.addScore("A", 101), ValidationError);
  assert.equal(custom.addScore("A", 100).added, true);
});

test("scores survive closing and reopening the database", () => {
  const dir = mkdtempSync(join(tmpdir(), "lb-"));
  const file = join(dir, "nested", "lb.db");
  try {
    const first = createLeaderboard({ file });
    first.addScore("SAVED", 123);
    first.close();

    const second = createLeaderboard({ file });
    assert.deepEqual(second.getLeaderboard(), [
      { rank: 1, id: 1, name: "SAVED", score: 123 },
    ]);
    second.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("maxEntries is configurable", () => {
  const lb = createLeaderboard({ maxEntries: 3 });
  for (let i = 1; i <= 5; i++) lb.addScore(`P${i}`, i * 10);
  assert.deepEqual(names(lb), ["P5", "P4", "P3"]);
});
