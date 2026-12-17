# Draw on a Map implementation progress

## Drawing iframe routing — 16 December 2026

Restored Pages invocation for the drawing collection, individual API, public viewer and embed paths. Local Wrangler returned the static 405/404 responses before the change and the expected Function responses afterward. A real second HTTP origin now exercises editor-generated iframe markup, rendering, resizing, popups and privacy. See the [regression report](draw-on-a-map-iframe-regression-fix.md) for screenshots, verification and deployment-specific checks. No deployment or remote D1 changes.

## Custom map downloads — 16 December 2026

The download dialog starts with a clean map. Image and PDF exports support opt-in content, measurement overrides, grouped or custom legends, coverage and layout controls, a preview and local preference reuse. See the [export report](draw-on-a-map-export-enhancement-report.md) for sample files, verification and limitations. Existing geographic data downloads still use the file exporter.

Master specification: `draw-on-a-map-spec.md` (verbatim attachment copy). Individual audit: `draw-on-a-map-checklist.md`.

## Current handoff — 13 December 2026

Local implementation and Phase 1H audit are complete. Build: 27 pages. Type check: 112 files, no errors/warnings/hints, Functions check passed. Tests: 16 drawing + 23 existing-map + 10 IndexNow passed; final layout browser/SEO rerun passed; live OpenFreeMap PNG test passed after export-only fade/timeout adjustment. No remote migration, deployment or IndexNow submission. See `draw-on-a-map-report.md` and `draw-on-a-map-files.md` for the complete handoff.

The audit retains all 1,089 source statements: 1,014 verified against local/source/test evidence, 40 partial, 34 requiring manual verification, and one optional multi-select requirement not implemented. Remaining release work: physical-device/screen-reader checks, live Turnstile/Photon and Cloudflare bindings, field performance, and four moderate existing Astro/SVGO toolchain advisories. Latest lab: LCP 2,080 ms, CLS 0.00195, longest task 653 ms, sampled interaction duration 528 ms (not field INP). No claim of full production certification. The chronological entries below preserve prior findings; this handoff supersedes their pending-task notes.

## Milestones

- Phase 1A: Complete with documented research limitations — repository inspection, research, architecture.
- Phase 1B: Complete locally; automated drawing/vertex/undo tests passed, physical-device gesture checks remain manual.
- Phase 1C: Implemented; type checks and seven drawing tests passed. Live protected address search and touchscreen/manual accessibility audit remain configuration/device checks.
- Phase 1D: Implemented and ten tests passed — units, radii, legends, checker, nine templates. Public viewer/export reuse follows in later phases.
- Phase 1E: Complete locally; all supported downloads/imports tested, live attributed PNG inspected. Device/network limitations documented.
- Phase 1F: Complete locally; IndexedDB, isolated D1 APIs, sharing/recovery/viewer/embed and marker-generator transfer regression passed.
- Phase 1G: Complete — SEO/content/configuration and built-page assertions passed.
- Phase 1H: Complete local audit — all required local suites, targeted layout rerun and final live PNG check passed. Report, file inventory, source audit and manual release checks delivered.

## Constraints and inspection

- Initial git worktree clean. Existing Astro 7, Tailwind 4, MapLibre 6, Zod 4, Papa Parse; no frontend framework.
- Read root AGENTS.md and DESIGN.md (uppercase actual filename). Use existing monochrome Geist tokens and 6px app controls.
- Astro Docs MCP available and consulted for static routes and processed client scripts.
- Requested skills read. Tailwind snapshot uninitialized; specification explicitly permits official-doc fallback. No license acceptance or snapshot download performed.
- Existing protected Photon client, Turnstile, D1 authorization/rate limits, marker schema and viewer inspected. Keep marker schema and marker limits unchanged.
- No production deployment, remote migration, IndexNow submission, paid service, or new advertising script authorized.

## Architecture

Use `src/lib/drawing/` for versioned GeoJSON model, limits, history, geometry, engine, styles, layers, import/export and persistence modules. Astro editor shell with route-specific TypeScript, no additional framework. Reuse MapLibre worker configuration, supported OpenFreeMap styles and protected search client. Public drawing API/table will be separate and additive to preserve marker-map compatibility. Server must independently validate the same bounded schema. Local drafts never automatically publish.

## Verification

Baseline `npm run check`: 75 files, zero errors/warnings/hints. Five existing marker-map unit tests passed outside sandbox after esbuild filesystem restrictions; ten IndexNow tests passed inside sandbox. Competitor observations and remaining hands-on research gaps are recorded in `draw-on-a-map-research.md`.

Installed Terra Draw 1.40.0, MapLibre adapter 1.5.0 (peer MapLibre >=4), selective Turf 7.5.1 modules, all MIT. Registry metadata confirmed recent maintenance. npm reports 8 audit findings; triage required before release, no blind audit-fix applied.

Added bounded versioned model, credential-excluding serialization, snapshot history and lock-aware layer operations. Five drawing unit tests passed. Initial route and engine build passed (26 static pages); type check passed (86 files). Browser test passed marker, polygon, line, arrow, rectangle, circle, freehand, highlighter, text, color/name changes, undo/redo, lock rejection, and style restoration. Screenshots and overflow checks at 360/390/768/1024/1440px. Tests use an empty basemap fixture and real MapLibre/Terra Draw; live basemap availability and touch gestures are not verified by these tests.

Browser inspection caught and fixed lost rendering after style changes and arrowheads intercepting pointer events. Circle movement preserves radius metadata. Exact radius UI deferred to scheduled Phase 1D.

Modified files so far: package.json/lock; new docs, checklist generator, drawing model/history/layers/geometry/map/render/engine/editor modules, Editor Astro shell, primary route, scoped CSS, unit/browser tests. No existing page implementations or server schemas changed.

Audit reports production advisories in existing Astro, SVGO/css-select/css-what and Undici dependencies. Triage and compatible updates remain in 1H. Build reports a >500 kB chunk warning; performance work remains.

## Next step

Phase 1D added modular legend, measurement formatting, geographic controls and nine illustrative templates. Nine unit tests plus browser suite passed (10 tests total). Browser verified three concentric radii, automatic legend count, overlapping coverage, outside result and farm template. Type check passed (94 files before final style-loading guard); build passed. Dateline containment and area are covered by a unit test. Fixed style-loading race by disabling tool buttons until style.load. Live protected Photon/Turnstile checks still require configured Functions environment.

Phase 1E: installed jsPDF 4.2.1 (MIT) and @tmcw/togeojson 7.1.4 (BSD-2-Clause), both lazy-loaded; existing Papa Parse reused. Added imports, file-exports, image-export, files-ui modules and FileDialogs component. Browser verified GeoJSON/CSV/KML/GPX imports and GeoJSON/JSON/KML/GPX/PNG/JPG/PDF downloads; unit tests verify project restore, marker configuration migration, sanitization, unsupported geometry warnings, GPX omissions and credential exclusion. All twelve tests passed. Visually inspected `.wrangler/drawing/export.png`: features/text/legend/attribution present on fixture basemap. Live OpenFreeMap image/PDF rendering still requires a network check. Image output is bounded at 8 MP map / 12 MP with legend and uses a dedicated disposable map.

Next: local IndexedDB drafts and private recovery, additive drawing_maps D1 migration and protected APIs, public viewer and responsive embedding. Reviewed official Cloudflare D1 limits and Turnstile testing docs. Do not alter production protection to accommodate dummy tokens (dummy validation omits action and returns example.com); existing Miniflare provider fixtures can test hostname/action verification accurately.

Phase 1F results: fifteen tests passed, including isolated Miniflare D1 creation, missing/wrong credentials, recovery, update, deletion, payload/feature limits, creation rate limit, public hidden-feature filtering and private credential exclusion. Browser verified publish, iframe preview, recovery download, stable URL on update, IndexedDB restoration and recovery/deletion. Added migration 0002 only; no remote migration applied. Public routes `/drawing/:id` and `/drawing-embed/:id`, private editor recovery uses POST plus Authorization header. Viewer shell excluded from sitemap and IndexNow; editor CSP permits only existing verified providers plus self-hosted embed preview. Map updates can be cached up to 60 seconds. Public coverage checks are coordinates-only to preserve protected Photon quotas.

Next: original server-rendered explanatory content, SEO metadata/structured data, contextual links and reusable tool configuration. Then comprehensive regression/security/accessibility/performance audit and requirement-by-requirement status updates. Remaining warnings: large MapLibre chunk and existing dependency advisories; live tiles/Turnstile/real-device checks need explicit manual classification.

Phase 1G complete: original server-rendered content, exact metadata/canonical, WebApplication and BreadcrumbList JSON-LD, contextual homepage/navigation/footer/tool/guide links and reusable initial-tool configuration. No placeholder future routes. All 16 drawing tests passed, including built HTML, destinations, sitemap and sharing. Corrected a late load-event mode reset exposed by regressions. Export helper split removes eager export-module warning. Check: 110 files, zero errors/warnings/hints. Phase 1H now in progress; master specification and progress reread. Latest production npm audit: Astro/Undici fix candidates; SVGO selector dependency advisories require compatibility triage.

Phase 1H ongoing: added mobile bottom-sheet properties with explicit close, feature icons, visible focus/reduced-motion rules, radius unit editing, accurate spherical circumference, camera-updated arrowheads and incremental MapLibre source/style updates. Expanded tests cover dragged vertices, draft swapping, touch marker editing, marker-generator export and viewer popups. A longer drawing sequence exposed tile-ID selection and finishing-click reuse; fixed using stable layer IDs and gesture-start mode. Latest full run pending. Type check passed (112 files) before final popup/selection edits. Updated Undici to 8.14.1, Miniflare 5.20261208.1 and Wrangler 4.173.1; registry reports zero high and four moderate advisories remaining (Astro/SVGO toolchain). Patched Astro 7.4.7/7.5.1 require Node >=22.23.4; current runtime 22.22.2. No incompatible Astro upgrade or forced major transitive overrides. Node minimum raised to22.19 for updated tooling. Remaining: finish expanded tests, full existing maps/IndexNow regression, opt-in live basemap export, actual lab metrics and screenshots, individual checklist and final implementation report.

QA findings fixed: coordinate-generated circles exceeded Terra Draw adapter precision and were rejected when selected. Editable copies now round to seven decimals without changing stored source geometry; custom imported IDs use an explicit validated ID strategy; rejected handle geometry falls back to coordinate/radius fields with a visible explanation. Marker popup click handling is explicit and safe. All ten IndexNow tests passed without submissions. Existing map regression suite is running. Expanded drawing suite must be rebuilt/rerun after these fixes; prior run failed radius editing, now diagnosed.

Final QA: all16 drawing tests and112-file/Functions type checks passed; all23 existing map regressions and10 IndexNow tests passed. Live PNG exported successfully and visually inspected (New Delhi labels, marker, legend, required attribution), but two other live runs hit the conservative30-second idle timeout under software WebGL. Export maps now disable interaction/fades and permit60 seconds; revalidation pending. Desktop action grid + SSR legend fixed initial CLS from0.61067 to0.00045; targeted lab LCP1476ms, max sampled interaction240ms, longest task924ms. Field performance not certified. Generated audit covers all1089 source statements in order (1014 verified,40 partial,34 manual,1 optional multi-select omitted). Final CSS browser checks running; report/inventory written and need final results update.

## UI redesign — 14 December 2026

Implemented the separate UI brief; Phase 2 has not started. Replaced the form/dashboard layout with floating map controls, grouped SVG tools, contextual properties, collapsible layers/legend, desktop/mobile/fullscreen layouts, modern palette/slider/switch controls, tool style defaults and single-feature previews. User reference screenshots received and inspected during work. Scoped design: `docs/drawing-editor-design.md`; results and screenshot index: `docs/draw-on-a-map-ui-redesign-report.md`.

First verification: 115-file type check and 27-page build passed; new UI browser regression passed; existing gesture/import/export/draft/touch browser and SEO regressions passed; all 14 drawing unit/server/sharing checks passed outside sandbox. IndexNow's 10 fixture tests passed. Final verification completed across runs. All 50 distinct regression cases passed, including two isolated map-generator retries. The production build and 118-file check passed. The live PNG passed on retry in 22.2 seconds. The UI report records the initial timeout, timing comparisons and manual checks. No remote actions or master-spec edits.

## Phase 1.2 — 15 December 2026

Implemented persistent drawing and tool settings, projected snapping, path continuation, live measurements, geographic circle alignment and handles, optional saved labels and zoom-aware strokes. The [interaction report](draw-on-a-map-interaction-enhancement-report.md) contains the implementation inventory, 17 screenshots, live PNG, browser recording, measurements and limitations.

Local verification passed across runs with 60 distinct tests, a 27-page production build and a clean check across 124 files plus Functions TypeScript. Physical-device, assistive technology and performance review remain before release. The master specification is unchanged. No Phase 2 work, deployment or remote migration was performed.


## Selection, movement and shape editing — 15 December 2026

Separated whole-object selection from Edit shape. Added pointer ownership, movement and resize previews, vertex insertion and removal, rectangle constraints, explicit conversion and single-transaction history. Updated existing selection, snapping, measurements and mobile controls. The [shape editing report](draw-on-a-map-shape-editing-report.md) includes the reproduction, file inventory, screenshots, verified recording and manual checks.

The 27-page build, 127-file check, Functions TypeScript and 66 regression cases passed. The live image test timed out on immediate export. The same export assertions passed after allowing the editor basemap to settle. Immediate live export reliability and physical-device verification remain open. No deployment or remote database change.


## Location markers and 360° object rotation — 16 December 2026

Implemented tip-anchored SVG pins, eight presentations, a searchable 514-entry local library, local favorites and history, persisted labels and numbering, shared legend and export artwork, and oriented transform controls with angular snapping. Existing markers retain their previous styling until explicitly upgraded. The 27-page build and 133-file check passed. All 74 distinct tests passed across runs, including the 200-marker profile and live export.

See the [marker report](draw-on-a-map-marker-enhancement-report.md), [rotation report](draw-on-a-map-rotation-report.md) and [asset notices](draw-on-a-map-marker-licenses.md). Physical devices, assistive technology and field performance still require review. Custom uploads and custom pivots were deferred. No remote migrations, production deployment or Phase 2 work.

