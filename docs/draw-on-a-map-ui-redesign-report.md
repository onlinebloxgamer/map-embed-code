# Draw on a Map UI redesign report

Date: 14 December 2026. Scope: `/draw-on-a-map/`. Implementation and local verification only; no production deployment, remote migration, new service or dependency.

## Result

The editor now uses a full-width map canvas with one floating action bar, a grouped SVG drawing toolbar, contextual style panels, collapsible layers and legend, compact navigation, mode instructions, and whole-editor fullscreen. Mobile uses a bottom tool strip and an internally scrolling properties sheet. Secondary map/draft actions live in More / Map. Download opens a format chooser, then the existing options dialog; opening it never starts a download.

Compared with the supplied reference, the same useful organization is present: small top actions, tools at the edge, a 280px style panel beside them, and map content occupying the remaining workspace. The interface uses this site's Geist typography, ink primary button, hairline borders and restrained elevation. It does not reproduce the reference's branding or unsupported snapping/width-scaling switches.

Fill, outline, marker and text controls offer hex values, preset palettes, native custom pickers, synchronized sliders/numeric values, and supported segmented choices. New-tool styles apply to completed drawings. Selected-feature styling previews on a dedicated single-feature renderer, at most once per animation frame; a completed gesture produces one history transaction. Feature details and coordinates remain available in a collapsed section. Layer rows have SVG type, visibility and lock controls plus contextual actions. Only one auxiliary panel opens at a time.

## Preserved behavior

- All MapLibre/Terra Draw tools, vertex editing, lock-aware changes, duplication, ordering, undo/redo and feature filtering.
- Geographic measurements, exact/concentric radii, units, templates and service-area checking.
- IndexedDB autosave, previous-draft swapping, browser-draft clearing and credential-free project backups.
- Import preview/merge/replace for JSON, GeoJSON, CSV, KML and GPX; PNG/JPG/PDF/GeoJSON/KML/GPX/project exports and their existing options/warnings.
- Protected Photon search, explicit precise geolocation, coarse-location initialization and Turnstile.
- Existing D1 endpoints, authorization, rate limits, private recovery credentials, saving/updating/deletion, public sharing and responsive iframe previews.
- Original URL, metadata, H1, canonical, structured data, crawlable article/FAQs, internal links, sitemap and IndexNow exclusions. The original master specification is untouched.

## Modified and added files

Added: `src/components/drawing/Icon.astro`, `ToolButton.astro`; `src/lib/drawing/editor-ui.ts`, `icons.ts`; `tests/drawing-ui-helpers.mjs`, `drawing-ui.test.mjs`; `docs/drawing-editor-design.md`; this report and `docs/screenshots/drawing-redesign/`.

Modified for this redesign: `src/components/drawing/Editor.astro`; `src/styles/drawing-editor.css`; `src/lib/drawing/editor.ts`, `properties.ts`, `engine.ts`, `render.ts`, `map.ts`, `search.ts`, `files-ui.ts`; `tests/drawing-browser.test.mjs`, `drawing-server.test.mjs`, `drawing-live.test.mjs`; `package.json` (include UI regression in drawing test command); progress, checklist and file inventory documentation.

Other existing working-tree changes belong to the preceding drawing implementation, not this redesign. No backend, database, credential, dependency-lock or unrelated-page source changes were needed for this task.

## Documentation and review

Read AGENTS.md, DESIGN.md and the original specification/progress/report/checklist/inventory, plus the Tailwind and web-design-guidelines skills. The scoped design extension is [drawing-editor-design.md](drawing-editor-design.md).

Astro Docs MCP became available during final verification and was consulted for component styling and CSS imports. Used official [Astro components](https://docs.astro.build/en/basics/astro-components/) and [styling](https://docs.astro.build/en/guides/styling/) documentation. The Tailwind snapshot was uninitialized; retained the previous task's documented fallback and engineering playbook, without accepting a new license or downloading a snapshot. Editor styling remains scoped native CSS with existing tokens.

Reviewed against the current [Web Interface Guidelines](https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/main/command.md). Native buttons/details/dialogs, named icons, focus-visible styles, keyboard menu navigation, live messages, labeled native range controls, stateful switches and reduced-motion support are retained. Menus close on Escape/outside interaction and return focus. Panel opening does not initialize or resize the geographic map. Feature-row focus is restored after list updates.

Visual review corrections: reserved additional attribution space on narrow phones; used a two-column tool/navigation arrangement for short landscape fullscreen; retained mobile map-style access; added inline search errors and consistent SVG lock/visibility controls. No unsupported switches were added.

## Screenshot evidence

[Before desktop](screenshots/drawing-redesign/before-desktop.png) · [Before mobile](screenshots/drawing-redesign/before-mobile.png)

[Default](screenshots/drawing-redesign/after-default.png) · [Polygon](screenshots/drawing-redesign/after-polygon.png) · [Line](screenshots/drawing-redesign/after-line.png) · [Circle](screenshots/drawing-redesign/after-circle.png) · [Exact radius](screenshots/drawing-redesign/after-radius.png) · [Marker](screenshots/drawing-redesign/after-marker.png) · [Text](screenshots/drawing-redesign/after-text.png) · [Color picker](screenshots/drawing-redesign/after-color-picker.png) · [Layers](screenshots/drawing-redesign/after-layers.png) · [Download](screenshots/drawing-redesign/after-download.png) · [Legend](screenshots/drawing-redesign/after-legend.png) · [Fullscreen](screenshots/drawing-redesign/after-fullscreen.png) · [Mobile](screenshots/drawing-redesign/after-390.png) · [Mobile properties](screenshots/drawing-redesign/after-mobile-properties.png) · [Landscape](screenshots/drawing-redesign/after-landscape.png).

Additional captures: `after-{360,390,768,1024,1366,1440,1920}.png`. The before desktop capture is the previous implementation's live-map artifact; the before mobile capture was refreshed by the unchanged browser regression before editing. The user also supplied screenshots 163549 (target) and 163750 (old editor), both inspected.

## Verification

The production build generated 27 pages. Astro checked 118 files with zero errors, warnings or hints, and the Functions TypeScript check passed. Git whitespace checks passed with Windows line-ending notices.

Across the verification runs, 17 drawing tests, 23 existing map-generator tests and 10 IndexNow fixture tests passed. Two map-generator cases timed out under concurrent browser load and passed on isolated rerun. The live UI run also checked camera preservation via exported viewport values, one undo after a continuous slider drag, focus return to Shapes, mobile tool switching with the sheet open, radius picking and landscape legend placement. Fixture captures write to .wrangler/drawing/ui so regular runs preserve the live screenshots.

The separate live OpenFreeMap PNG check passed in 22.2 seconds on isolated retry. The first network-enabled attempt hit the 60-second loading limit. The inspected [800px export](screenshots/drawing-redesign/live-export.png) includes New Delhi streets, a marker, legend and provider attribution.

Chrome with software WebGL recorded LCP 2,300 ms, CLS 0.00136, a 1,943 ms longest task and a 424 ms maximum sampled event against the earlier 2,080 ms, 0.00195, 653 ms and 528 ms respectively. The interaction sample improved but exceeded the 200 ms goal. Loading and longest-task time increased in this run. These observations cannot establish field INP or rule out a performance regression. The editor keeps the same map during panel transitions and limits continuous style preview work to the edited feature.

Browser tests exercise actual MapLibre/WebGL and Terra Draw; deterministic tests use blank basemap fixtures and isolated local server databases. Live screenshot/export checks use public OpenFreeMap tiles and never publish a map. Windows sandbox parent-directory restrictions prevented esbuild/Miniflare setup on initial runs; those tests were rerun with approved local execution outside the sandbox.

Reproduce from PowerShell:

```powershell
npm.cmd run check
npm.cmd run test:drawing
npm.cmd run test:maps
npm.cmd run test:indexnow
$env:DRAWING_LIVE='1'
node --test tests/drawing-live.test.mjs
$env:DRAWING_UI_LIVE='1'
node --test tests/drawing-ui.test.mjs
```

## Limitations

- Physical iOS/Android keyboards, device pinch gestures and assistive-technology review still require hands-on verification. Automated touch, viewport, focus and keyboard checks are not a blanket accessibility certification.
- Existing DOM markers/text/arrowheads remain above GL geometry; layer ordering is not a unified mixed DOM/WebGL stack. Multi-select and nested groups remain outside the existing implementation.
- Snapping and alternate stroke scaling are deliberately omitted; no unsupported controls are shown.
- Public provider availability and production credentials/bindings remain deployment checks. Existing measurement, imported-format, export-memory and recovery limitations still apply.
- Existing MapLibre large-chunk warning and the prior report's dependency advisories remain. No dependency changes were made. Field INP and Core Web Vitals require actual user/device measurements.
