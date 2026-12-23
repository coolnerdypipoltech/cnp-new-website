import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createLeaderboard } from "../src/leaderboard.js";
import { createLeaderboardServer } from "../src/server.js";

let leaderboard;
let server;
let base;

before(async () => {
  leaderboard = createLeaderboard();
  server = createLeaderboardServer({ leaderboard });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${server.address().port}/leaderboard`;
});

after(() => {
  server.closeAllConnections();
  server.close();
  leaderboard.close();
});

const post = (body, raw = false) =>
  fetch(base, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: raw ? body : JSON.stringify(body),
  });

test("GET returns an empty board at first", async () => {
  const res = await fetch(base);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("access-control-allow-origin"), null);
  assert.deepEqual(await res.json(), { leaderboard: [] });
});

test("POST adds a score and GET returns it", async () => {
  const res = await post({ name: "ana", score: 1200 });
  assert.equal(res.status, 201);
  const data = await res.json();
  assert.equal(data.added, true);
  assert.equal(data.rank, 1);
  assert.deepEqual(data.leaderboard, [{ rank: 1, id: 1, name: "ANA", score: 1200 }]);

  const got = await (await fetch(base)).json();
  assert.deepEqual(got.leaderboard, data.leaderboard);
});

test("POST of a score that does not make the top answers 200 added:false", async () => {
  for (let i = 1; i <= 10; i++) await post({ name: `P${i}`, score: 1000 + i });
  const res = await post({ name: "LOW", score: 5 });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.added, false);
  assert.equal(data.rank, null);
  assert.equal(data.leaderboard.length, 10);
});

test("bad input gets a 400", async () => {
  assert.equal((await post({ name: "A", score: "lots" })).status, 400);
  assert.equal((await post({ name: "A" })).status, 400);
  assert.equal((await post({ name: "HACK", score: 999_999 })).status, 400);
  assert.equal((await post("{not json", true)).status, 400);
  assert.equal((await post("[1,2]", true)).status, 400);
});

test("huge bodies get a 413", async () => {
  const res = await post({ name: "A", score: 1, pad: "x".repeat(5000) });
  assert.equal(res.status, 413);
});

test("unknown path is 404, other methods 405, OPTIONS 204", async () => {
  const other = base.replace("/leaderboard", "/nope");
  assert.equal((await fetch(other)).status, 404);

  const del = await fetch(base, { method: "DELETE" });
  assert.equal(del.status, 405);

  const pre = await fetch(base, { method: "OPTIONS" });
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get("access-control-allow-methods"), null);
});

test("CORS headers are sent only when an origin is configured", async () => {
  const origin = "http://localhost:3000";
  const dev = createLeaderboardServer({ leaderboard, corsOrigin: origin });
  await new Promise((resolve) => dev.listen(0, "127.0.0.1", resolve));
  try {
    const url = `http://127.0.0.1:${dev.address().port}/leaderboard`;
    const pre = await fetch(url, { method: "OPTIONS" });
    assert.equal(pre.headers.get("access-control-allow-origin"), origin);
    assert.match(pre.headers.get("access-control-allow-methods"), /POST/);
  } finally {
    dev.closeAllConnections();
    dev.close();
  }
});
