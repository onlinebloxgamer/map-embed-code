# Draw on a Map iframe regression

16 December 2026 · Local Pages build and isolated D1

## Diagnosis

The project had added Functions for drawings but retained the marker-only invocation list in [public/_routes.json](../public/_routes.json). Astro copied it unchanged to dist. [Cloudflare Pages routing](https://developers.cloudflare.com/pages/functions/routing/) only invokes Functions for included paths that are not excluded. Static hosting therefore answered requests before validation, D1 lookup, HTML injection or JavaScript initialization. A new save could fail before generating any code, and previously generated links could reach a generic error page.

The only Git history found for the manifest was the earlier multiple-location change (f2d06d1). The drawing routes and enhancement files were untracked in the workspace. The earlier Miniflare tests dispatched directly to the compiled worker and could render previews without testing the Pages allowlist. The evidence establishes a local packaging defect. It does not establish when a deployed site stopped working or implicate the export changes.

## HTTP evidence

Chrome fetched paths through Wrangler Pages on 127.0.0.1 using a synthetic 32-character ID. Before the change the console reported “Failed to load resource” with 405 and 404. The missing pages returned the site's ordinary HTML without the drawing CSP or X-Robots-Tag. After the fix a legacy marker fixture was present in the isolated local database.

| Request | Before | After |
| --- | --- | --- |
| GET /draw-on-a-map/ | 200 HTML | 200 HTML |
| POST /api/drawings without JSON | 405 empty | 415 JSON from the expected content-type guard |
| GET /api/drawings/:id | 404 HTML | 200 JSON |
| GET /drawing/:id | 404 HTML | 200 HTML, frame-ancestors 'self' |
| GET /drawing-embed/:id with query options | 404 HTML | 200 HTML, frame-ancestors * |

The malformed POST probes dispatch only. The local Functions suite separately exercises a valid 201 save with Turnstile fixtures and an authenticated recovery. No production credentials are required. Both dynamic HTML responses retain noindex, nofollow and no-store. The iframe route permits external parents and has no blocking X-Frame-Options. Scripts and workers remain same-origin. Image and connect rules still permit OpenFreeMap. The editor's frame-src permits same-origin previews and Turnstile. No header relaxation was necessary.

## Changes and compatibility

- Added only /api/drawings, /api/drawings/*, /drawing/* and /drawing-embed/* to the Pages include list. Existing IDs, query settings, marker routes, API authorization, cache keys, schema and migrations remain unchanged.
- In [marker.ts](../src/lib/drawing/marker.ts), a failed optional symbol import or image decode now displays a local colored fallback. This is defensive handling, separate from the routing repair. Unknown symbol IDs already use a star.
- The viewer still parses the validated public configuration, draws committed shapes through DrawingRenderer, and uses the existing legend, measurement overlay and [MapLibre resize](https://maplibre.org/maplibre-gl-js/docs/API/classes/Map/#resize) observer. It never loads the editor controls, icon picker or export preferences. Hidden features are removed before public caching. The public cache can last 60 seconds and missing IDs 15 seconds.
- [drawing-server.test.mjs](../tests/drawing-server.test.mjs) checks the built manifest and exercises the actual editor save and generated iframe. A Playwright-intercepted host initially triggered Chrome ERR_BLOCKED_BY_LOCAL_NETWORK_ACCESS_CHECKS when it tried to load loopback. The test now serves generated markup over a second real local HTTP port. Browser security settings remain enabled.

## Local verification

The production build passed. Type checks reported zero errors, warnings or hints. All 78 distinct tests passed across runs. These comprised 39 drawing tests including exports and the marker profile, five server and iframe tests, the live drawing export smoke test, 23 map-generator tests including cross-origin embeds, and ten IndexNow tests. Both the controlled raster and live vector versions of the new iframe test passed. The commands below combine the separately executed drawing groups.

Run from the project root in PowerShell with the existing dependencies and Chrome installation. The server tests create temporary Miniflare D1 databases using both repository migrations. They stub verification and use a distinct raster tile by default. The live variant caches successful provider responses in memory for that run.

```powershell
npm.cmd run check
npm.cmd run test:indexnow
npm.cmd run test:maps
$env:DRAWING_PROFILE='1'
npm.cmd run test:drawing
$env:DRAWING_IFRAME_LIVE='1'
node --test --test-name-pattern="generated iframe" tests/drawing-server.test.mjs
$env:DRAWING_LIVE='1'
node --test tests/drawing-live.test.mjs
```

For a separate Pages dispatch smoke test, use a fresh local persistence directory and open the editor on the displayed local URL. A missing ID should produce the drawing-specific unavailable page. Saving via Wrangler requires local verification configuration.

```powershell
npm.cmd run build
node_modules/.bin/wrangler.cmd d1 migrations apply MAPS_DB --local --persist-to .wrangler/iframe-probe
node_modules/.bin/wrangler.cmd pages dev dist --port 8894 --ip 127.0.0.1 --persist-to .wrangler/iframe-probe
```

No deployment, database reset or remote migration was performed. Production still needs confirmation of the deployed manifest, MAPS_DB binding, drawing_maps table, Turnstile hostname and secrets, actual saved ID and the embedding site's own frame-src policy.

## Visual evidence

The same editor-generated HTML was served by a separate HTTP origin. The test checks a real WebGL canvas, raster tile color in deterministic mode, live vector tile responses in live mode, shape-specific screenshot colors, decoded images, measurement overlays, popup interaction, resizing and the legend query setting. No essential asset failures or uncaught viewer errors were recorded in the passing run. The small preview can place wrapped credits over features at its lower edge. The mobile check resizes desktop Chromium to 390 CSS pixels.

[Editor](screenshots/drawing-iframe/editor.png) · [Public viewer](screenshots/drawing-iframe/public.png) · [Built-in preview](screenshots/drawing-iframe/preview.png) · [Direct embed](screenshots/drawing-iframe/direct.png) · [External page](screenshots/drawing-iframe/host.png) · [Embedded content](screenshots/drawing-iframe/external.png) · [Mobile](screenshots/drawing-iframe/mobile.png)

The test scene includes a legacy circle marker, teardrop pin, hospital symbol, landmark, number, standalone symbol, polygon, circle, rotated rectangle, angled line and arrow, rotated text and a hidden marker. The visible features were compared against the public API. Export preferences were deliberately set to a conflicting selection, resolution and legend state. No owner data or hidden marker appeared in the public payload.
