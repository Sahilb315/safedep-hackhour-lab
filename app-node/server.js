const express = require("express");

const app = express();
const port = process.env.PORT || 3000;

app.get("/", (_req, res) => {
  res.json({ ok: true, service: "hackhour-node-app" });
});

app.get("/health", (_req, res) => res.send("ok"));

app.listen(port, () => {
  console.log(`listening on http://localhost:${port}`);
});
