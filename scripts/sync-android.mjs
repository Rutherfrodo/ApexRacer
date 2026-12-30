// Syncs web game assets and version metadata into the native Android project wrapper.
import fs from "fs";
import path from "path";

const root = process.cwd();
const version = JSON.parse(fs.readFileSync(path.join(root, "version.json"), "utf-8"));

const wwwDir = path.join(root, "android", "app", "src", "main", "assets", "www");
fs.rmSync(wwwDir, { recursive: true, force: true });
fs.mkdirSync(wwwDir, { recursive: true });

const filesToCopy = [
  "index.html",
  "style.css",
  "tracks.js",
  "audio.js",
  "game.js",
  "manifest.webmanifest",
  "sw.js",
  "version.json",
];

for (const file of filesToCopy) {
  fs.copyFileSync(path.join(root, file), path.join(wwwDir, file));
}

fs.cpSync(path.join(root, "icons"), path.join(wwwDir, "icons"), { recursive: true });

// Copy xxxhdpi launcher icons only when generated icons exist (all mipmap-* densities live in res/)
const mipmapDir = path.join(root, "android", "app", "src", "main", "res", "mipmap-xxxhdpi");
fs.mkdirSync(mipmapDir, { recursive: true });
fs.copyFileSync(path.join(root, "icons", "pwa-192x192.png"), path.join(mipmapDir, "ic_launcher.png"));
if (fs.existsSync(path.join(root, "icons", "ic_launcher_foreground.png"))) {
  fs.copyFileSync(path.join(root, "icons", "ic_launcher_foreground.png"), path.join(mipmapDir, "ic_launcher_foreground.png"));
}

const versionProps = [
  `APP_ID=${version.appId}`,
  `VERSION_CODE=${version.versionCode}`,
  `VERSION_NAME=${version.versionName}`,
  "",
].join("\n");
fs.writeFileSync(path.join(root, "android", "version.properties"), versionProps, "utf-8");

console.log(`Synced Android assets (${version.appId} v${version.versionName} / code ${version.versionCode}) -> ${wwwDir}`);
