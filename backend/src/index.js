import { fileURLToPath } from "node:url";
import { createLeaderboard } from "./leaderboard.js";
import { createLeaderboardServer } from "./server.js";

const PORT = Number(process.env.PORT) || 3001;
const DB_FILE =
  process.env.DB_FILE ||
  fileURLToPath(new URL("../data/leaderboard.db", import.meta.url));
const CORS_ORIGIN = process.env.CORS_ORIGIN || "*";

const leaderboard = createLeaderboard({ file: DB_FILE });
const server = createLeaderboardServer({ leaderboard, corsOrigin: CORS_ORIGIN });

server.listen(PORT, () => {
  console.log(`Leaderboard API on http://localhost:${PORT}/leaderboard`);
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
