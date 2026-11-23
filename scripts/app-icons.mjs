#!/usr/bin/env node
// Makes the home-screen app's images from the Nepto Dragon (src/assets/neptodragon.png), pixel art scaled without
// smoothing, on the light page colour as a flat background (the dragon's dark outline is lost on the dark one):
//   public/app-icon-180.png (iOS), app-icon-192.png and app-icon-512.png (manifest), app-icon-maskable-512.png
//   (Android crops it to a circle or squircle, so the dragon sits in the middle 60%)
//   public/splash/*.png: iOS launch screens, light and dark, the dragon over "Of Dragons Deep" in Neuton, linked
//   from index.html between the splash markers (rewritten here). Android builds its own from the manifest.
// The colours match the page's top as rendered (gradient + paper), also used for the status bar in index.html.
// Uses headless Chromium via Playwright (a dev dependency) and Google Fonts: `npm run app-icons`.
import { mkdir, readFile, readdir, unlink, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const root = new URL("..", import.meta.url);
const THEMES = { light: { bg: "#d9d8d2", ink: "#2b2b2b" }, dark: { bg: "#272622", ink: "#e0ded7" } };
const ICON_BG = THEMES.light.bg;
const ICONS = [["app-icon-180.png", 180, 0.72], ["app-icon-192.png", 192, 0.72], ["app-icon-512.png", 512, 0.72], ["app-icon-maskable-512.png", 512, 0.56]];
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

for (const [name, size, scale] of ICONS) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0;width:${size}px;height:${size}px;background:${ICON_BG};display:grid;place-items:center">
    <img src="${dragon}" style="width:${Math.round(size * scale)}px;image-rendering:pixelated">`);
  await page.locator("img").evaluate(i => i.decode());
  await writeFile(new URL(`public/${name}`, root), await page.screenshot());
  console.log(`public/${name} (${size}×${size})`);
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

const html = await readFile(new URL("index.html", root), "utf8");
const block = /<!-- splash:start -->[\s\S]*<!-- splash:end -->/;
if (!block.test(html)) throw new Error("index.html has no <!-- splash:start --> … <!-- splash:end --> block");
await writeFile(new URL("index.html", root), html.replace(block, `<!-- splash:start -->\n${links.join("\n")}\n<!-- splash:end -->`));
console.log(`public/splash/: ${links.length} launch screens, linked from index.html`);
