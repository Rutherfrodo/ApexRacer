import express from "express";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = "0.0.0.0";

// Do not expose server, build scripts, Android project, or package metadata files
app.use((req, res, next) => {
  const blocked = new Set(["/server.js", "/package.json", "/package-lock.json", "/metadata.json"]);
  if (blocked.has(req.path) || req.path.startsWith("/android/") || req.path === "/android" || req.path.startsWith("/scripts/") || req.path === "/scripts") {
    return res.status(404).end();
  }
  next();
});

app.use(
  express.static(__dirname, {
    dotfiles: "ignore",
    index: "index.html",
    setHeaders: (res, filePath) => {
      if (filePath.endsWith(".webmanifest")) {
        res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
      }
    },
  })
);

app.get("/", (_req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.listen(PORT, HOST, () => {
  console.log(`APEX Racing running at http://${HOST}:${PORT}`);
});
