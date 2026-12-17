# Draw on a Map implementation report

Date: 13 December 2026. Primary route: `/draw-on-a-map/`.

This implementation adds a geographic drawing editor to the existing Astro application. It has not been deployed, and no remote database migration or IndexNow submission was performed. Final verification results are recorded below; remaining release checks are explicit rather than implied by a successful build.

## Implemented behavior

The editor supports pen, highlighter, straight lines, polylines, arrows, polygons, rectangles, circles, exact and concentric radii, markers, text, distance and area measurements. Terra Draw handles drawing and supported vertex/drag editing; MapLibre renders geographic features, labels and popups. Contextual controls cover colors, opacity, line styles, arrowheads, labels, marker symbols, text appearance and coordinates. Radius inputs accept all five distance units.

Features have stable IDs, names, optional group labels, visibility, locks, duplication, ordering and a name/group filter. History retains up to 40 completed transactions. The legend follows visible features and supports descriptions, a title and per-feature inclusion. Nine optional synthetic templates cover delivery, property presentations, classrooms, events, travel, farms, logistics, running and website coverage.

Turf calculates geographic distances, polygon areas, radii and containment. The checker reports all overlapping visible zones and customizable inside/outside messages. Protected address search reuses the existing Photon session; coordinate checks remain local. Public viewers provide coordinate checking without opening a public geocoding service.

IndexedDB stores debounced local drafts and separately remembers ownership credentials. New map preserves the previous draft; restoration swaps drafts. Clearing browser drafts removes local recovery access. JSON backups include hidden features and editor settings but exclude private recovery credentials. Public saves are explicit, verified actions.

Imports support project JSON, compatible marker-map configurations, GeoJSON, CSV, KML and GPX. Preview, warnings, merge and confirmed replacement precede changes. GeoJSON, KML, GPX, JSON, PNG, JPG and A4 PDF exports are generated in the browser. Image/PDF output has required provider attribution and no promotional watermark. GPX omits unsupported polygon/text features only after a warning. KML explains styling losses.

Account-free publishing returns a public map ID and separate private recovery token. Recovery, updates and deletion require the token in an Authorization header. Updates keep the same URL. The embed dialog supplies dimensions, responsive sizing, zoom, navigation, legend settings and a live iframe preview.

## Architecture and reused functionality

- Existing BaseLayout, Header, Footer, Geist tokens, MapLibre worker, OpenFreeMap style mapping and responsive design conventions.
- Existing protected Photon client, Turnstile action/hostname validation, request-size enforcement, salted client keys, management rate limiting and SHA-256 credential hashing.
- Existing `MAPS_DB` binding and Pages Functions patterns; marker data schema and marker limits are unchanged.
- Existing sitemap and IndexNow infrastructure. New route families are excluded from noneditorial submissions; no new search credentials.
- Existing Papa Parse, Zod and installed Chrome/Playwright testing conventions. No frontend framework was added.

`src/lib/drawing/` separates model, geometry, history, layers, engine, renderer, properties, imports, exports, persistence, sharing and viewer code. `tool-config.ts` and Editor props support different initial tools and enabled toolbar controls. Future routes must add distinct original content and meaningful defaults; no placeholder tool or guide routes were published.

## Dependencies

| Package | Purpose | License |
| --- | --- | --- |
| terra-draw 1.40.0 | Geographic drawing/selection modes | MIT |
| terra-draw-maplibre-gl-adapter 1.5.0 | Existing MapLibre integration | MIT |
| Selective @turf packages 7.5.1 | Area, length, distance, circle, containment, helpers | MIT |
| jspdf 4.2.1 | Lazy A4 PDF export | MIT |
| @tmcw/togeojson 7.1.4 | Lazy KML/GPX conversion | BSD-2-Clause |

Security updates: Undici 8.14.1 in the existing production dependency tree; Miniflare 5.20261208.1 and Wrangler 4.173.1 for local testing/tooling. Updated tooling requires Node >=22.19.0; the tested runtime is 22.22.2. The lockfile records exact installed versions.

## Database, endpoints and configuration

`migrations/0002_drawing_maps.sql` adds only `drawing_maps` and its creation-time index. Rows hold the public ID, validated project JSON, hashed edit token and timestamps. No images, PDFs, raw tokens or visitor IPs are stored in this table. Migration 0001 and the existing maps table remain intact.

| Endpoint | Behavior |
| --- | --- |
| POST `/api/drawings` | Same-origin, bounded project, creation limit and Turnstile `publish-map`; returns ID/token |
| GET `/api/drawings/:id` | Public configuration with hidden features removed; no ownership fields |
| PATCH `/api/drawings/:id` | Authorized update; stable ID |
| POST `/api/drawings/:id` | Private authorized recovery of full editor configuration |
| DELETE `/api/drawings/:id` | Authorized deletion |
| `/drawing/:id` | Public viewer, noindex |
| `/drawing-embed/:id` | Embeddable viewer, noindex |

No new required environment variables. Reuse `MAPS_DB`, `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `TURNSTILE_HOSTNAME`, `MAP_SESSION_SECRET` and existing `PHOTON_*` settings. Store secrets in Cloudflare encrypted variables or ignored `.dev.vars`, never source control. Preserve the existing Photon provider approval and quotas.

The drawing editor's static CSP permits the existing providers plus same-origin iframe previews. Viewer Functions set their own strict CSP and noindex headers; `_headers` alone does not control dynamic responses. Existing pages.dev protections remain. Public configuration caching can delay changes/deletion visibility by up to 60 seconds at other cache locations.

Application limits are configurable in source: `LIMITS` in `model.ts` (200 features, 2,000 vertices per feature, 10,000 total, 256 KiB project, 2 MiB import, 40 history entries); creation uses six requests/minute/client in the drawing POST handler; management reuses the existing 25/minute/client shared bucket. Image map area is capped at 8 MP, complete image at 12 MP, with a 60-second tile loading timeout per rendering stage. Export-only maps disable interaction and fades. Server-side limits independently reject invalid/oversized projects. Quota/provider failures leave the local drawing available and display an error. These limits do not reserve D1 capacity or promise unlimited storage.

## SEO and content

The primary page uses the requested title, H1, description and trailing-slash canonical through BaseLayout, with OG/Twitter metadata, WebApplication and BreadcrumbList JSON-LD. Useful instructions, use cases, limitations and visible FAQs are rendered in initial HTML below the working tool. No reviews, ratings, user counts or ranking claims were invented. FAQPage markup was omitted; a visible FAQ does not require a rich-result schema.

English navigation/footer, homepage, marker editor and shared tool/guide content link contextually to the drawing tool. The drawing page links only to existing routes. The sitemap includes the primary page and excludes the viewer shell. Public map/API/embed route families remain nonindexable. No hidden iframe backlinks were added.

## Verification

- Astro build: 27 static pages, successful. The existing large MapLibre chunk warning remains.
- Type check: 112 files, zero errors, warnings or hints; Functions TypeScript check passed.
- Drawing suite: 16 tests passed, including actual gestures, dragged vertices/undo, radius-unit changes, concentric circles, all seven downloads, all supported imports, previous/browser draft recovery, touch marker editing, five viewport widths, publishing, recovery, stable updates, iframe popups and authorized deletion.
- Existing map-generator regression suite: all 23 tests passed, including the new compatible drawing-project download check, localized pages, manual placement/dragging and cross-origin embeds.
- IndexNow: all 10 tests passed with fixtures; no real submission.
- Live OpenFreeMap: the final attributed PNG export test passed in 24.5 seconds and was visually inspected. Actual New Delhi streets/labels, a marker, title, legend and footer attribution are present. Earlier attempts intermittently hit the 30-second render-idle allowance; export-only fades are now disabled and each loading stage allows up to 60 seconds. Real-device/network smoke testing remains appropriate. Combined verification comprises 49 core/regression tests plus this opt-in live check; the final action-layout change also passed a targeted browser/SEO rerun.
- Source audit coverage check: all 1,089 nonempty nonheading statements appear exactly once, in order, including constraints/examples/table rows. `git diff --check` passed.

Browser suites use actual MapLibre/WebGL and Terra Draw with deterministic basemap/Turnstile/Photon fixtures. Local Miniflare applies migrations only to isolated test databases. Those fixtures verify strict hostname/action handling without weakening production checks. They do not prove production credentials, provider availability or Cloudflare bindings.

## Accessibility and performance findings

Semantic buttons, labeled fields, live statuses, native dialogs, visible focus, reduced-motion CSS, 44px app targets, keyboard undo/redo/delete/Escape and coordinate editing alternatives are present. Shortcuts avoid form inputs. Mobile properties use a closable bottom sheet; the toolbar scrolls horizontally. Rendering reuses unchanged GeoJSON sources; freehand sampling, bounded history, selective Turf imports, lazy file libraries and debounced IndexedDB writes limit work.

The MapLibre chunk still exceeds Vite's 500 kB warning threshold. Drawing-specific code is confined to drawing routes; importing a marker project is an explicit lazy action. Lab numbers describe the local test environment, not field Core Web Vitals. Real-device and assistive-technology checks remain necessary before making broad accessibility or mobile-performance claims.

The final targeted probe used Chrome, a local static server, live OpenFreeMap tiles, software WebGL and no throttling. It recorded navigation LCP **2,080 ms**, navigation and post-interaction CLS **0.00195**, longest observed task **653 ms**, and maximum sampled interaction event duration **528 ms**. The last measure is a small-sample event timing observation, not field INP; it does not meet the desired 200 ms interaction target. An earlier run exposed CLS 0.61 from font-driven action wrapping; stable desktop action grid rows and server-rendered empty legend content removed that large shift. Field targets still require measurement on actual devices/networks.

Raw build/gzip sizes: MapLibre renderer 1,083,834 / 295,427 bytes; worker 550,379 / 158,191; drawing editor chunk 226,535 / 50,740; optional jsPDF chunk 399,025 / 128,654. Renderer/worker are reused with the existing map system. jsPDF and converters load on explicit import/export actions. Artifacts: `.wrangler/drawing/live-metrics.json`, `bundle-sizes.json`, `live-export.png`, `live-editor.png`, `mobile-touch.png`, `editor-{width}.png` and `npm-audit.json`.

Residual interface-review findings: `src/lib/drawing/render.ts` uses DOM labels above GL shapes (mixed stacking limitation); `src/lib/drawing/properties.ts` exposes coordinate JSON as the precise-pointer alternative (screen-reader usability needs manual review); `src/styles/drawing-editor.css` provides the mobile sheet, but physical phone keyboard/safe-area behavior remains unverified. Custom user colors can reduce contrast. The review used the repository's web-design-guidelines skill and its current source rules.

## Security findings and limitations

- Final npm audit after targeted updates: four moderate advisories, zero high/critical. The remaining chain is existing Astro/SVGO/css-select/css-what. Patched Astro 7.4.7/7.5.1 requires Node >=22.23.4, beyond this host's 22.22.2. Upgrade the build runtime and verify Astro separately. Latest inspected SVGO still depends on affected selector majors; no forced incompatible override was applied. This static app does not use the Node image endpoint or untrusted dynamic Astro tag names; uploaded SVG/CSS is not passed to SVGO. These observations limit exposure but do not eliminate the advisories.
- No production deployment or binding smoke test, real Turnstile/Photon verification, mobile Safari/device pinch-and-vertex test, screen-reader review or field CWV collection has been performed.
- Multi-select is not implemented. Grouping is a searchable label, not nested group operations. Legend ordering follows layer ordering. DOM markers/text/arrowheads appear above map geometry, so mixed marker-versus-polygon stacking is not a unified canvas z-order.
- Vertex editing rounds the edited copy to seven decimal places. Unsupported handle geometry falls back to coordinate fields with an explanation. Arbitrary rectangle vertex edits become polygons. Pole-enclosing shapes and globe-scale self-intersections need additional specialist testing; measurements are estimates.
- Public address lookup is intentionally coordinates-only. Creator address search uses protected Photon. No road routing, travel-time zones, offline tiles or legal boundary verification is provided.
- Image/PDF output is raster, bounded by device memory and basemap availability. Provider failures stop the download with a message. Advanced external KML styling/resources and GPX polygon/text features cannot be preserved.
- The private recovery file grants editing/deletion access. Losing it and the remembered browser credentials cannot be repaired through an account. Ordinary backups restore drawings but do not grant published-map ownership.
- Competitor research verified public documentation/copy; checkout, mobile gestures and comparative performance were not measured. Search terms are hypotheses, not verified volumes.

No new ad scripts or monetization settings were introduced. Future ad placements belong in the explanatory content outside editor controls, with reserved dimensions set when an actual ad unit is selected.

## Local testing and manual verification

From the repository root in PowerShell:

```powershell
npm.cmd ci --cache .npm-cache
npm.cmd run check
npm.cmd run test:drawing
npm.cmd run test:maps
npm.cmd run test:indexnow
```

Browser tests currently use installed Chrome at `C:/Program Files/Google/Chrome/Application/chrome.exe`. Adapt that executable path on other platforms. Generated screenshots, downloads, metrics and isolated databases are under ignored `.wrangler/`.

Frontend-only development follows the repository instruction:

```powershell
npx.cmd astro dev --background
npx.cmd astro dev status
npx.cmd astro dev logs
npx.cmd astro dev stop
```

To test Functions locally, follow `multiple-location-maps.md` to create the ignored local config and secrets only if they do not already exist, then:

```powershell
npx.cmd wrangler d1 migrations apply MAPS_DB --local --config wrangler.local.jsonc
npm.cmd run build
npx.cmd wrangler pages dev dist --config wrangler.local.jsonc --port 8788
```

Use a correctly configured localhost Turnstile widget for live verification. Generic test tokens do not necessarily return the required hostname/action; never bypass production validation. Open `/draw-on-a-map/`, draw/edit, save, download recovery, reload, update, recover in another browser and delete. Verify public/embedded views, hidden-feature exclusion and cache expiry. Confirm actual Photon error/quota handling without bulk queries. On physical phones test pinch/pan, vertex dragging, sheet dismissal, keyboard opening and PDF downloads. With a screen reader test feature selection, error/status announcements, dialogs and coordinate editing.

Optional live tile/export check (does not publish):

```powershell
$env:DRAWING_LIVE = '1'
node --test tests/drawing-live.test.mjs
Remove-Item Env:DRAWING_LIVE
```

## Deployment commands for the owner only

These commands were **not executed**. Resolve the documented release checks, verify that `wrangler.jsonc` identifies the intended existing database/project, then run when ready:

```powershell
npx.cmd wrangler d1 migrations list MAPS_DB --remote --config wrangler.jsonc
npx.cmd wrangler d1 migrations apply MAPS_DB --remote --config wrangler.jsonc
npm.cmd run check
npm.cmd run test:drawing
npm.cmd run test:maps
npm.cmd run test:indexnow
npm.cmd run build
npx.cmd wrangler pages deploy dist --project-name=map-embed-code
```

The migration runner applies pending additive migrations; do not reset the database. Confirm secret bindings in the intended Pages environment before publishing. IndexNow submission remains a separate explicitly authorized action through the existing workflow.

## File inventory

See [files created and modified](draw-on-a-map-files.md) and [individual requirement audit](draw-on-a-map-checklist.md). The inventory includes every changed source, component, route, test, migration, dependency/configuration file and document. There are no generated build artifacts or private credentials in the tracked deliverables.
