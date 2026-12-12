# Of Dragons Deep

Web app that tracks the fish you've caught in Final Fantasy XIV, to help with the big fishing achievements: the Fish Guide and spearfishing log, catch-window timers, Fisher achievements, a planned route through every uncaught fish, and a shareable progress card. Live at **https://ofdragonsdeep.jadedzilla.com/** (GitHub Pages).

Built with **React + Vite** (plain JavaScript with JSX), deployed as static files.

## Owner's rules

- **Never commit, push or deploy without explicit confirmation.** Show the new version first (a preview plus screenshots and a summary), then wait for an OK. Pushing to `main` deploys.
- **No em dashes** anywhere: app text, code, comments, docs, commit messages, replies. Use a full stop, colon, semicolon, comma, parentheses or "·". En dashes in ranges ("ET 16–19") are fine.
- **Commits are credited to the owner only:** author and committer `jadedzilla <4943147+jadedzilla@users.noreply.github.com>`, no AI attribution lines (`Co-Authored-By`, `Claude-Session`, …) in commits or PRs.
- **Keyboard accessibility is not a requirement.** Don't flag or add it.
- Comments are short and only say what the code doesn't.

## Commands

- `npm install` once (Playwright's Chromium for the end-to-end tests and icon scripts: `npx playwright install chromium`, unless it's already installed)
- `npm run dev`: dev server at http://localhost:5173
- `npm run build`: refreshes the game data (`npm run data`), then builds into `dist/`; `npm run build:app` builds without refreshing; `npm run preview` serves it
- `npm test`: unit and component tests (Vitest)
- `npm run lint`: ESLint with React's hooks rules (keep it clean; a disabled rule says why after `--`)
- `npm run test:e2e`: end-to-end tests in Chromium (Playwright), against a production build of the committed data (no refresh) with the network blocked
- `npm run data`: refreshes the game data in `src/data/` from XIVAPI and Teamcraft (`scripts/update-data.mjs`; needs v2.xivapi.com and raw.githubusercontent.com, uses a proxy from `HTTPS_PROXY` by itself) and reports what changed (new fish, patch); a file is only rewritten when it changed; a source that can't be reached keeps its committed file. Commit the refreshed files now and then so tests and dev use current data
- `npm run fetch:icons`: rebuilds the fish icon sprite sheets in `src/assets/icons/` (needs Playwright's Chromium for WebP); `npm run data` says when new fish need it
- `npm run app-icons`: regenerate the home-screen icons, both manifests and the iOS launch screens in `public/` from the dragon (`src/assets/neptodragon.png`) and rewrite their links in `index.html`; the app's name and description live in the script

**Deploy:** `.github/workflows/pages.yml` runs `npm ci`, `npm run data`, `npm run lint`, `npm test` and `npm run build:app` on every push to `main` and daily at 11:17 UTC (so a new patch goes live without a push; GitHub pauses schedules after 60 days without repo activity), and publishes `dist/` to GitHub Pages (custom domain set in the repo's Settings → Pages; DNS: CNAME `ofdragonsdeep` → `jadedzilla.github.io`). Vite's `base` is `./`, so every URL stays relative and the build also works from a sub-path.

## Layout

```
index.html               page shell (fonts, theme script before first paint, #root)
public/                  copied as is: home-screen icons (hashed names), splash/ (iOS launch screens),
                         manifest-light / manifest-dark.webmanifest, robots.txt (all but robots.txt from `npm run app-icons`)
src/
  main.jsx               mounts <App/>, imports the stylesheets in cascade order
  App.jsx                app-wide state (fish lists, caught, marks, progress) in a context, nav, title bar, tabs,
                         page switching (#timers, #achievements, #route, #share), dialogs, ?import= links
  context.js             AppContext / useApp()
  pages/                 FishGuide (grid, pager, filters, edit, bulk dialog, tooltip), FishTimers, Achievements,
                         LogRoute, Share
  components/            Dialog, FishIcon, FishView, BaitView, BaitChip, ImportDialog (+ Toast), Skeleton, Img,
                         reveal/ (Reveal.jsx, effects.js: the canvas burst and the rope-physics line)
  lib/                   logic without React: xivapi (asset URLs), fishData (load + decode), teamcraft,
                         timers (weather + windows), logRoute (planner), gatherBuddy, achievements, importFormat,
                         fishFacts, baits, icons (sprite sheets), pager, shareCard (canvas), storage
  hooks/                 useStored, useHashRoute, useMediaQuery, useNow, useAsync, useTheme
  styles/                tokens.css (light/dark), base, guide, skeleton, dialogs, buttons, pages, reveal, share,
                         achievements, chrome (the Carrd look, last so it wins)
  data/                  game data made by `npm run data`: fish, teamcraft, spots (names + weather), items (names +
                         icons), descriptions, achievements, ocean, baits; icons.json (`npm run fetch:icons`);
                         by hand: rules.json (level bands, region → expansion, achievement counters, Teamcraft codes,
                         ocean routes), delivery-fish.json
  assets/                bg.jpg (paper texture), neptodragon.png (title and favicon), icons/sheet-NN.webp
scripts/                 update-data + data/ (one fetcher per data file), fetch-icons + webp-sheets, app-icons, png (PNG codec)
tests/
  unit/                  lib/ logic (Vitest, Node)
  components/            React components (Vitest + Testing Library, jsdom)
  e2e/                   user flows (Playwright) + fixtures.js (blocked network, storage, clock)
```

`lib/` has no React (the scripts and unit tests use it directly; JSON imports carry `with { type: "json" }` so Node can run them). Pages own their own state; app-wide state lives in the context from `App.jsx`, saved to localStorage (`lib/storage.js` lists every key). Pages are mounted the first time they're opened and stay mounted (hidden) so their data loads once. Pages that tick every second (Timers, Log Route) pass rows only the text that changes, so unchanged rows don't re-render. Data files are imported, so Vite hashes their names (no stale caches after a deploy); each game data file is its own chunk, loaded the first time a page needs it. The app never fetches game data at run time; only game images (bait, weather, achievement icons, fish icons missing from the sheets) come from XIVAPI's asset URL. A data file that fails to load (offline) shows an error whose **try again** reloads the page (the browser remembers a failed import).

## Data

All of it is fetched at build time by `scripts/update-data.mjs` into `src/data/` (one fetcher per file in `scripts/data/`); rules the feeds don't spell out are hand-kept in `src/data/rules.json`.
- **Fish Guide** (`fish.json`): XIVAPI v2 `FishParameter` rows with `IsInLog`, paged until a page holds no guide rows. Fields: `Item.Name/Icon/IsCollectable/Rarity`, `GatheringItemLevel`, `FishingRecordType.Addon.Text` (water), `FishingSpot.TerritoryType.PlaceNameRegion/PlaceName`, `Unknown1` (sort key). Every request pins the schema revision (`XIVAPI_SCHEMA`). Ask for linked rows as `Field@as(raw)` when only the id is needed.
- **Spearfishing:** `SpearfishingItem` rows with `IsInLog` (sort key `Unknown2`); size class in the water column; region/zone from `SpearfishingNotebook.TerritoryType`; expansion = `Unknown2` / 1000 − 2.
- **Aquarium:** `AquariumFish` (`Item@as(raw)`): `{ itemId: [size 1–4, water] }`. Optional.
- **Order:** the game's log order (sort key, then row), identical to the FFXIV Fish Tracker's. Never sort; filters keep it.
- **Rules:** expansion = level band (≤50 ARR … >90 DT), raised to the region's expansion when later; category = expansion except "The High Seas" → Ocean Fishing; big fish = `Rarity >= 2`; ocean fish have level 1 (don't show it).
- **Patch:** the footer shows the game patch of the bundled data (`/api/version`).
- **Teamcraft** (`teamcraft.json`: `fishing-sources`, `spearfishing-sources`, `fishing-spots` trimmed to id + zone, staging branch): bait and mooch chains (followed back to the real bait; several baits at a spot are alternatives), hookset (1 Powerful, 2 Precision), tug (0 Medium !!, 1 Heavy !!!, 2 Light !; 0/−1 unknown), catch windows (`spawn`, `duration`, `weathers`, `weathersFrom`; end hour snapped to the ET minute; ocean entries skipped).
- **Bait sources:** `src/data/baits.json` (vendors with zone, X/Y and price incl. currencies; crafting job + level), built from Teamcraft + XIVAPI; seasonal vendors left out.
- **Names, weather, descriptions:** `spots.json` (spot name, zone, territory; weather rates per territory; weather names and icons), `items.json` (every fish, bait and mooch: name, icon path), `descriptions.json` (every log fish), `achievements.json`, `ocean.json` (IKD stops and routes).
- **Canvas size:** only in the item description's "[Suitable for printing on … canvases.]" note.
- **Icons:** packed sprite sheets (80×80, 10×10 per sheet, WebP) in `src/assets/icons/`, `src/data/icons.json` maps game icon id → index; Vite gives each sheet a hashed name. Missing icons fall back to XIVAPI's asset URL, then a placeholder. Icons fade in when their sheet loads; neighbouring pages' sheets are prefetched, the rest load in the background (not with Save-Data).

## Features

### Fish Guide (default page)
- Paged **10×10 grid**, 100 fish per page, in log order. **Fishing / Spearfishing** tabs hang from the bottom of the sheet; the choice is remembered (`odd-tab`); switching resets to page 1, keeps search and filters, and shows per-list counts.
- Toolbar: page numbers top-left with a fixed number of slots so ‹ › never move (7 on desktop, 5 at ≤ 520 px, 3 at ≤ 350 px), then search (a round icon until focused or filled), then Edit, Import, Filter at the right (icon-only; the label slides out on mouse hover). Phones: one row; an open search drops to its own row.
- **Filter:** status, category (only the list's own), big fish only, collectables only; a count badge when active.
- **Edit mode** (off on every load): click a fish to toggle caught; **Mark all caught / uncaught** for the current tab after a confirmation (Cancel focused; "Unmark all" red). Edit off: clicking a fish opens the **fish view**; mouse hover shows a tooltip.
- **Fish view:** icon, name, tags, location, water/size, level, expansion, best bait (per spot group, bait chips open the **bait view**), hookset, tug, aquarium, canvas, status, item id and the in-game description.
- **Bait view:** where to buy (6 shown, "N more vendors"; gil first, cheapest first, cities before housing) and craft a bait.

### Import (Fish Guide and Achievements)
- One dialog for the plugin's v2 export: `{"source":"OfDragonsDeep","version":2,"fish":[ids],"achievements":[{"id","complete","current","max"}]}`. Older formats and plain id lists get an "update the plugin" message.
- **Replace** (default) makes fish and achievements match the export, asking with a second click before it unmarks anything; **Add** only adds.
- **Link:** `?import=2.<base64url of raw-DEFLATE'd LEB128 varints>` (fish count + sorted id deltas, then achievement count + id delta + status 0/1/2 [+ current + max]) opens the dialog filled in; never imports by itself; the parameter is removed from the address bar.
- Then the **reveal** if new fish were caught, then a notice at the bottom (5 s, 9 s if anything was skipped).
- **Reveal:** a bobber is cast on a rope-physics line, a fish's blurry shadow rises and strikes twice (the bite mark shows the best catch: !!! big fish, !! collectable, ! otherwise), the bobber is yanked in as rays burst out and the screen floods white; the white dissolves as soon as it covers the screen while white bubbles rise through it; then up to 10 paper cards flip one after another (each starts as the one before is half over) with their kind's mark and a thin border (gold big fish, blue collectables, silver the rest); more fish show as small icons "+N more". A tap skips to the end. Then only **Close** closes it. With a mouse each card tilts toward the pointer with a foil shine; tapping a card grows it into the middle and turns it over to its details (**More details** opens the fish view); a tap beside it or Esc puts it back. The pointer cursor shows only over things that can be clicked. `prefers-reduced-motion` shows the end at once. Timing constants live in the reveal's module.

### Fish Timers (`#timers`)
- Every timed fish (443 today) with its current or next window: up-now first (soonest end), then upcoming (soonest start); countdowns tick every second and the list re-sorts as windows open and close. Filters: hide caught (on by default), big fish only, search. Click opens the fish view.
- **Weather** odds from XIVAPI (`TerritoryType.WeatherRate`); forecast with the game's formula (periods of 8 Eorzea hours = 1400 s; 1 ET hour = 175 s). `nextWindow(fish, from)` walks weather periods (previous + current must match), intersects the fish's hours (may wrap midnight), merges across periods, looks ≈ 39 days ahead. Teamcraft is credited on the page.

### Achievements (`#achievements`)
- All Fisher achievements (XIVAPI `AchievementCategory=34`, 133 today) in collapsible sections (all collapsed at first; open ones remembered): Fish log, Big fish, Ocean Fishing, Fishing milestones, Other. Summary: obtained count and points; "Hide obtained".
- Worked out from caught fish where possible: counter 202 (unique fish), big-fish counters 267 / 826 / 1000 / 1145, Denizens/Specters (every fish at an ocean stop, shown as icons). Meta achievements are **groups** with their parts nested (open by default, closed ones remembered). Everything else has an "Obtained" checkbox. Imported in-game progress shows as "312 / 500 in game"; a "Last imported …" line under the summary.

### Log Route (`#route`)
- Plans the order to catch every uncaught Fish Guide fish from now (`planLogRoute()`, pure): spot stops by greedy set cover (grouped by zone), timed fish by simulating the clock (rare ones as soon as open, frequent ones after a stop in their zone), ocean fishing last (one step per voyage stop with port, time of day, example route and weather), then fish with no window soon and fish without data.
- Each fish: bait → mooch chain with hookset and tug, intuition, snagging, lures, minimum Gathering. Step 1 says **Next**; later timed steps show an estimated local time; timed steps show ET hours, weather and a live countdown (turns green when up; removed when missed, with a "re-plan" note).
- Header: summary tiles, notes, **Include timed fish** (off by default) and **Include big fish** (on by default; off leaves big fish out, ocean rares included) and **Include custom delivery fish** (off by default; the 10 Dawntrail delivery fish that only bite once Nitowikwe or Tiisol Ja is unlocked, hand-kept in `src/data/delivery-fish.json`, since the game data doesn't mark them; all three remembered), **Re-plan**, **GatherBuddy** (desktop only: copies the whole land route as a GatherBuddy Reborn auto-gather list: base64 of gzip(byte 6 + JSON), 1 of each fish pinned to its spot, imported disabled, "Copied!" feedback). 15 steps at a time; a ✓ marks a fish caught without re-planning.

### Share (`#share`)
- A 1200×675 PNG of your progress drawn on a canvas: a torn-paper sheet (seeded tear) with the paper texture in the current mode's colours, on a fully transparent background. Fish Guide / spearfishing / big fish / ocean counts and % per expansion; achievements obtained and points, **Recently obtained** and **Almost there** (3 each, XIVAPI icons). Optional character name and the date; redrawn when the light / dark mode is switched, the old card fading out over the new one. **Download PNG**, **Share…** (where the Web Share API takes files), **Copy image**.
- "Recently obtained" uses the first time the app saw each achievement obtained (`odd-achievements-seen-v1`).

### Everywhere
- **Loading placeholders** (shimmering shapes) wherever something loads, including a page opened directly by its hash; no shimmer with reduced motion.
- **Credit line** at the bottom of every page: "created with 🐟 by jadedzilla".
- **Home-screen app:** two standalone manifests, one per mode (same `id` `./`, `start_url`/`scope` `./`, background and theme `#d9d8d2` light / `#272622` dark, icons 192/512 + maskable); the script in `index.html` links the current mode's, so Android's gesture bar and launch screen match it (taken when the app is installed or Chrome next updates it). The icons are the dragon on a flat `#d9d8d2` (the light page's top; the dragon's outline is lost on the dark one), with a content hash in their names so phones don't keep a cached icon. iOS: launch screens per iPhone/iPad size in portrait, light and dark (`prefers-color-scheme`), the dragon over the title in Neuton; status bar style `default`. The status bar colour (`theme-color`) follows the app's own light/dark choice: `#d9d8d2` / `#272622`, the page's top as rendered, set by the script in `index.html`. Safe-area padding stays for notches; no service worker.

## Design

After the Carrd **A Fisher's Guide to Eorzea**:
- **Light and dark mode** (`html[data-theme]`), set before first paint from the saved choice (`odd-theme`) or the device setting; the sun/moon button in the title bar switches it. Light: greige page, stone cards, charcoal ink, slate-grey secondary text. Dark: charcoal page, warm dark-grey cards, paper ink.
- **Paper texture:** `src/assets/bg.jpg`, used as it is (never edited or filtered), blended with `soft-light` over the page, the reveal cards and the share card.
- **Layout:** no window frame; title "Of Dragons Deep" in large Neuton with the Nepto Dragon (`src/assets/neptodragon.png`, also the favicon) to its left, on one line from 390 px up; each page's content on a raised **sheet**.
- **Fonts:** Neuton (titles, headings), Montserrat (names, numbers, navigation), Rethink Sans (text).
- **Controls:** current page and page number are a filled pill; Edit / Import / Filter / theme are round filled icon buttons; primary buttons filled; other buttons outlined in ink and fill on hover; danger is red. Edit on is gold.
- **Fish kinds:** big fish gold, collectables blue, caught / up now green, other reveal cards silver.
- **Tokens:** colours, fonts and radii are CSS variables in `src/styles/tokens.css` (per mode); use them, not raw values. One rule per selector.
- **Consistency:** every fish or game icon frame rounds at `--r-icon`; every floating panel (dialogs, filter panel, tooltip, notice) has the sheets' hairline edge (`--sheet-line`); the pointer cursor shows only on things that can be clicked.

## Tests

- **Unit** (`tests/unit`): data decoding and ordering, bait chains, timers vs a brute-force scan, route planner, import format and links, GatherBuddy export, achievements progress, storage.
- **Components** (`tests/components`): the Import dialog (errors, Replace confirmation, Add), fish icons, placeholders.
- **End-to-end** (`tests/e2e`): the main flows in Chromium against the production build: navigation and placeholders, paging, search and filters, tabs, phone layout, light/dark, installability, edit and mark all, fish and bait views, import + reveal + links, timers, achievements, route (countdowns, missed windows, GatherBuddy), share card. No network: the data is bundled, XIVAPI images are a 1px PNG and everything else is blocked; a test makes a data file fail or wait with `page.route(dataChunk("teamcraft"), …)`. Tests use the committed data, so keep counts in them loose (">" rather than exact) where a patch can change them.
- Wait for conditions, never fixed sleeps; fixed time with `openApp(page, { clock })` (`T0` = ET 05:42), Playwright's clock to move it.
- Visual changes: also look at the page in a browser (light and dark, desktop and phone).

## Known gaps

- Progress lives in one browser's localStorage: no accounts or sync; no export yet.
- The home-screen app's look can't be tested here on a real iPhone or Android device; check it there after a change.
