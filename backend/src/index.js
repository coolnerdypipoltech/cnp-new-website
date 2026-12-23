import { fileURLToPath } from "node:url";
import { createLeaderboard } from "./leaderboard.js";
import { createLeaderboardServer } from "./server.js";

// Loopback only, on purpose not configurable: the API is reached from this same
// machine (the web server proxies to it), never straight from the internet.
const HOST = "127.0.0.1";
const PORT = Number(process.env.PORT) || 3001;
const DB_FILE =
  process.env.DB_FILE ||
  fileURLToPath(new URL("../data/leaderboard.db", import.meta.url));
// Unset in production (same origin through the proxy). Only for local dev.
const CORS_ORIGIN = process.env.CORS_ORIGIN;

const MAX_SCORE = Number(process.env.MAX_SCORE) || undefined; // default in leaderboard.js

const leaderboard = createLeaderboard({ file: DB_FILE, maxScore: MAX_SCORE });
const server = createLeaderboardServer({ leaderboard, corsOrigin: CORS_ORIGIN });

server.listen(PORT, HOST, () => {
  console.log(`Leaderboard API on http://${HOST}:${PORT}/leaderboard`);
  console.log(`Database: ${DB_FILE}`);
});

function shutdown() {
  server.close(() => {
    leaderboard.close();
    process.exit(0);
  });
  server.closeAllConnections();
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
