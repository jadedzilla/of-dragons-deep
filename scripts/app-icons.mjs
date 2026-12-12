#!/usr/bin/env node
// Makes the home-screen app's images from the Nepto Dragon (src/assets/neptodragon.png), pixel art scaled without
// smoothing, on the light page colour as a flat background (the dragon's dark outline is lost on the dark one):
//   public/app-icon-180-<hash>.png (iOS), app-icon-192/512-<hash>.png (manifest), app-icon-maskable-512-<hash>.png
//   (Android crops it to a circle or squircle, so the dragon sits in the middle 60%). The hash in the name makes
//   phones fetch a changed icon instead of keeping the cached one.
//   public/manifest-light.webmanifest, manifest-dark.webmanifest: the same app (one id) in each mode's colours, which
//   Android uses for the gesture bar and its launch screen; index.html links the one for the current mode.
//   public/splash/*.png: iOS launch screens, light and dark, the dragon over "Of Dragons Deep" in Neuton, linked
//   from index.html between the splash markers (rewritten here). Android builds its own from the manifest.
// The colours match the page's top as rendered (gradient + paper), also used for the status bar in index.html.
// Uses headless Chromium via Playwright (a dev dependency) and Google Fonts: `npm run app-icons`.
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, unlink, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const root = new URL("..", import.meta.url);
const THEMES = { light: { bg: "#d9d8d2", ink: "#2b2b2b" }, dark: { bg: "#272622", ink: "#e0ded7" } };
const ICON_BG = THEMES.light.bg;
const ICONS = [["app-icon-180", 180, 0.72], ["app-icon-192", 192, 0.72], ["app-icon-512", 512, 0.72], ["app-icon-maskable-512", 512, 0.56]];
const MANIFEST = {
  id: "./", name: "Of Dragons Deep", short_name: "Dragons Deep",
  description: "Track the fish you've caught in Final Fantasy XIV and work toward the big fishing achievements.",
  start_url: "./", scope: "./", display: "standalone",
};
// iPhones and iPads in portrait: CSS width × height @ pixel ratio
const DEVICES = [
  [375, 667, 2], [414, 736, 3], [375, 812, 3], [414, 896, 2], [414, 896, 3], [390, 844, 3], [428, 926, 3], [393, 852, 3],
  [430, 932, 3], [402, 874, 3], [440, 956, 3], [420, 912, 3],
  [768, 1024, 2], [744, 1133, 2], [810, 1080, 2], [820, 1180, 2], [834, 1112, 2], [834, 1194, 2], [834, 1210, 2],
  [1024, 1366, 2], [1032, 1376, 2],
];

const dragon = "data:image/png;base64," + (await readFile(new URL("src/assets/neptodragon.png", root))).toString("base64");
const browser = await chromium.launch();
const page = await browser.newPage();

const pub = new URL("public/", root);
for (const f of await readdir(pub)) if (/^app-icon-.*\.png$/.test(f)) await unlink(new URL(f, pub));
const files = {};
for (const [name, size, scale] of ICONS) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0;width:${size}px;height:${size}px;background:${ICON_BG};display:grid;place-items:center">
    <img src="${dragon}" style="width:${Math.round(size * scale)}px;image-rendering:pixelated">`);
  await page.locator("img").evaluate(i => i.decode());
  const png = await page.screenshot();
  files[name] = `${name}-${createHash("sha256").update(png).digest("hex").slice(0, 8)}.png`;
  await writeFile(new URL(files[name], pub), png);
  console.log(`public/${files[name]} (${size}×${size})`);
}
for (const [theme, { bg }] of Object.entries(THEMES)) {
  const icons = [["app-icon-192", "192x192", "any"], ["app-icon-512", "512x512", "any"], ["app-icon-maskable-512", "512x512", "maskable"]]
    .map(([name, sizes, purpose]) => ({ src: files[name], sizes, type: "image/png", purpose }));
  await writeFile(new URL(`manifest-${theme}.webmanifest`, pub), JSON.stringify({ ...MANIFEST, background_color: bg, theme_color: bg, icons }, null, 2) + "\n");
}

const dir = new URL("public/splash/", root);
await mkdir(dir, { recursive: true });
for (const f of await readdir(dir)) if (f.endsWith(".png")) await unlink(new URL(f, dir));
const links = [];
for (const [w, h, dpr] of DEVICES) {
  const p = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
  for (const [theme, { bg, ink }] of Object.entries(THEMES)) {
    await p.setContent(`<link href="https://fonts.googleapis.com/css2?family=Neuton&display=block" rel="stylesheet">
      <body style="margin:0;height:100vh;background:${bg};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px">
      <img src="${dragon}" style="width:${w >= 700 ? 160 : 112}px;image-rendering:pixelated;margin-top:-8vh">
      <div style="font:400 ${w >= 700 ? 44 : 34}px Neuton,serif;color:${ink}">Of Dragons Deep</div>`);
    await p.evaluate(() => document.fonts.ready);
    const file = `splash-${w * dpr}x${h * dpr}-${theme}.png`;
    await writeFile(new URL(file, dir), await p.screenshot());
    links.push(`<link rel="apple-touch-startup-image" href="/splash/${file}" media="(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${dpr}) and (orientation: portrait) and (prefers-color-scheme: ${theme})">`);
  }
  await p.close();
}
await browser.close();

let html = (await readFile(new URL("index.html", root), "utf8"))
  .replace(/(<link rel="apple-touch-icon" href="\/)[^"]+/, `$1${files["app-icon-180"]}`);
const block = /<!-- splash:start -->[\s\S]*<!-- splash:end -->/;
if (!block.test(html)) throw new Error("index.html has no <!-- splash:start --> … <!-- splash:end --> block");
html = html.replace(block, `<!-- splash:start -->\n${links.join("\n")}\n<!-- splash:end -->`);
await writeFile(new URL("index.html", root), html);
console.log(`public/splash/: ${links.length} launch screens, linked from index.html`);
