/**
 * Development only (react-scripts loads this file on `npm start`): forward
 * /api/leaderboard to the backend, like nginx does on the server.
 */
const http = require("http");

module.exports = function setupProxy(app) {
  app.use("/api/leaderboard", (req, res) => {
    const upstream = http.request(
      {
        host: "127.0.0.1",
        port: 3001,
        path: "/leaderboard",
        method: req.method,
        headers: req.headers,
      },
      (answer) => {
        res.writeHead(answer.statusCode, answer.headers);
        answer.pipe(res);
      },
    );
    upstream.on("error", () => {
      res.statusCode = 502; // backend not running
      res.end();
    });
    req.pipe(upstream);
  });
};
