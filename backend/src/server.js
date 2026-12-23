/**
 * Minimal HTTP API on top of the leaderboard (only `node:http`).
 *
 *   GET  /leaderboard                 -> 200 { leaderboard: [{ rank, id, name, score }] }
 *   POST /leaderboard { name, score } -> 201 { added: true,  rank, entry, leaderboard }
 *                                        200 { added: false, rank: null, ... } (didn't make the top)
 */

import { createServer } from "node:http";
import { ValidationError } from "./leaderboard.js";

const MAX_BODY_BYTES = 1024;

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new HttpError(413, "body too large");
    chunks.push(chunk);
  }
  let body;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError(400, "body must be valid JSON");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new HttpError(400, "body must be a JSON object");
  }
  return body;
}

/**
 * @param {object} options
 * @param {ReturnType<import("./leaderboard.js").createLeaderboard>} options.leaderboard
 * @param {string} [options.corsOrigin]  another origin allowed to call the API
 *   from a browser; without it no CORS headers are sent (same origin only)
 */
export function createLeaderboardServer({ leaderboard, corsOrigin }) {
  const corsHeaders = corsOrigin
    ? {
        "Access-Control-Allow-Origin": corsOrigin,
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      }
    : {};

  function send(res, status, payload, extraHeaders = {}) {
    const body = payload === undefined ? "" : JSON.stringify(payload);
    res.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...corsHeaders,
      ...extraHeaders,
    });
    res.end(body);
  }

  async function handle(req, res) {
    const { pathname } = new URL(req.url, "http://localhost");
    if (pathname !== "/leaderboard") throw new HttpError(404, "not found");

    switch (req.method) {
      case "OPTIONS":
        return send(res, 204);
      case "GET":
        return send(res, 200, { leaderboard: leaderboard.getLeaderboard() });
      case "POST": {
        const { name, score } = await readJson(req);
        const result = leaderboard.addScore(name, score);
        return send(res, result.added ? 201 : 200, result);
      }
      default:
        throw new HttpError(405, "method not allowed");
    }
  }

  return createServer((req, res) => {
    handle(req, res).catch((err) => {
      if (err instanceof HttpError) {
        const headers = err.status === 405 ? { Allow: "GET, POST, OPTIONS" } : {};
        return send(res, err.status, { error: err.message }, headers);
      }
      if (err instanceof ValidationError) {
        return send(res, 400, { error: err.message });
      }
      console.error(err);
      send(res, 500, { error: "internal error" });
    });
  });
}
