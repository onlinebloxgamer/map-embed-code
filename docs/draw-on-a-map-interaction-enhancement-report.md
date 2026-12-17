# Phase 1.2 — Drawing experience and smart geometry

15 December 2026 · Local implementation and verification · No production deployment or remote migrations

## What changed

A baseline Chrome run selected Straight Line once and clicked six points. The result was one feature and Select mode. The finish callback queued selection after every creation. A single editable Terra Draw copy represented the selection while a separate renderer owned the completed project. Drawing modes could not see all those rendered features as native snap targets. Style defaults lived in memory, line widths were constant, and measurement text was separated from the active gesture.

Straight Line now produces three independent features from those six clicks and remains active. Keep drawing is on by default. Turn it off for automatic selection after creation. Escape discards a pending path first. A second Escape returns to pan. Undo and redo clear unfinished geometry and keep the tool. Closing Style leaves the tool and its current settings available. Tool appearance and snap switches use browser preferences with a reset for style. These preferences omit personal text, coordinates and credentials.

Continue last line starts a **new feature** at the latest eligible endpoint. On a selected line, Continue from endpoint starts from its final coordinate. Extend polyline edits the existing path under its original ID. Hidden and locked geometry cannot be extended. Double-click the last point or use Enter to finish a path. Close an area at its first vertex. Drag to navigate between clicks. On touch, a single tap commits once, a drag cancels the tap candidate and multi-touch is reserved for navigation.

## Implementation

The installed stack is MapLibre GL JS 6.19.0, Terra Draw 1.40.0 with its MapLibre adapter 1.5.0, and Turf 7.5.1. No dependency was added. Terra Draw still handles freehand and highlighting, ordinary selection, moving geometry, vertex editing and midpoint insertion. The adapter retains seven decimal places. MapLibre click and touch events stage point, path and shape geometry in memory. A separate canvas draws temporary guides up to once per animation frame. The project receives only completed transactions. A selected circle uses draggable MapLibre markers around the circumference and at the center.

### Finding a target

- SnapIndex caches projected points and segments in 48 CSS pixel cells. Long edges use a separate fallback. A local search tests the closest screen point on candidate segments, then unprojects it. Vertices and endpoints reuse their original geographic tuples. Hidden targets are omitted. Locked targets remain read-only. A handle excludes its own feature.
- A 10 px mouse radius makes small gaps easy to close. Touch uses 18 px for finger occlusion. Distances are evaluated in screen space at the current projection. A small preference for specific targets and a 2 px score advantage for the previous target reduce flicker. Alt bypasses snapping during click drawing. Smart snapping and individual targets can also be disabled.
- The index is invalidated by camera and project updates and rebuilt on demand. Project limits made a lazy rebuild simpler than maintaining a second mutable geometry store. Circle constraints use a separate pass over feature metadata. Cached checkbox references avoid repeated DOM queries. Intersection work is bounded to nearby segments from different features. Midpoints and intersections represent the projected drawing.
- A labelled ring marks the active candidate. Neither that ring nor preview guides, editing grips or the measurement card enter saved features or image exports.

### Circle geometry

Each circle stores a geographic center and radius in meters. A direct spherical calculation using Turf's Earth radius finds the circumference along the bearing to the pointer. This avoids snapping to chords of the 96-sided display ring. For external tangency while creating or resizing, the proposed radius is the geodesic distance between centers minus the existing radius. Moving a circle uses the sum of both radii as the distance between centers. The projected candidate must fall within the input tolerance. Tangency is optional. Concentric circles share the exact center and retain individual identities. Overlap remains possible.

The center grip preserves radius. Four circumference grips preserve center. Drag previews commit on release. Enter exact radius converts the requested unit to meters and updates the same ID, with undo and redo. The existing multi-radius tool retains its palette and supports saved custom colors and stroke width.

### Measurements, styling and compatibility

The live readout uses the project's distance and area units and four significant digits. Paths show segment and total distance. Closed shapes show perimeter and area, rectangles include dimensions, and circles show radius, diameter, circumference and area. Flat or crossing rings receive a warning. Live motion updates the visual card, with status announcements at interaction boundaries. The mobile card sits above the controls.

Optional measurement fields and center dots use the same label generator in the editor, viewer and raster export path used for PNG and PDF. Closely spaced labels are culled by cell. The version-one schema adds optional labels and scaleZoom. Omitting them preserves the previous unlabeled, fixed-pixel rendering. Disabling Keep width on zoom anchors the width at the reference zoom, doubling per zoom level within 1–64 px. Older backups, drafts, public IDs and iframe routes remain usable. No schema migration, increased application limits, paid service or new API is required.

## File inventory

- Added `src/lib/drawing/gestures.ts`, `snap.ts`, `radial.ts`, `readout.ts` and `labels.ts`.
- Updated the drawing modules `engine.ts`, `editor.ts`, `editor-ui.ts`, `geographic-tools.ts`, `measurements.ts`, `properties.ts`, `model.ts`, `render.ts`, `viewer.ts` and `image-export.ts`.
- Updated `src/components/drawing/Editor.astro`, `GeographicTools.astro` and `src/styles/drawing-editor.css`.
- Added `tests/drawing-interactions.test.mjs`. Updated the drawing unit, browser, UI, UI helper, server and live tests and the serial test command in `package.json`. Earlier browser scenarios explicitly exercise the opt-out preference.
- Added this report and screenshots. Updated the progress document and checklist. The master specification is unchanged.

## Visual review

The four provided examples show a tool rail, compact styling, distance tags, concentric and adjacent circles and direct manipulation. The implementation keeps the site's monochrome controls, uses a blue target with text, a dark temporary card, white saved labels and four radial grips. Actions stay in the workspace so the geometry remains reachable near an edge.

[Continuous lines](screenshots/drawing-interactions/three-lines.jpg) · [Endpoint](screenshots/drawing-interactions/endpoint.jpg) · [Vertex](screenshots/drawing-interactions/vertex.jpg) · [Edge](screenshots/drawing-interactions/edge.jpg) · [Live distance](screenshots/drawing-interactions/line-distance.jpg) · [Area](screenshots/drawing-interactions/polygon.jpg)

[Center](screenshots/drawing-interactions/circle-center.jpg) · [Card](screenshots/drawing-interactions/circle-card.jpg) · [Center snap](screenshots/drawing-interactions/center-snap.jpg) · [Concentric](screenshots/drawing-interactions/concentric.jpg) · [Tangent](screenshots/drawing-interactions/tangency.jpg) · [Overlap](screenshots/drawing-interactions/overlap.jpg)

[Resize](screenshots/drawing-interactions/handles.jpg) · [Exact radius](screenshots/drawing-interactions/exact-radius.jpg) · [Labels](screenshots/drawing-interactions/measurement-labels.jpg) · [Minimized Style](screenshots/drawing-interactions/style.jpg) · [Touch](screenshots/drawing-interactions/mobile.jpg)


[Inspected live PNG](screenshots/drawing-interactions/live-export.png) shows a 1.759 km total, line, marker, New Delhi streets, legend and attribution. The editor's handles and snap feedback are absent.

## Performance

A local Node benchmark used 12-coordinate paths interspersed with one circle every 20 features. Each fixture passed project serialization. The grid used a linear test projection. Times are single-run milliseconds.

| Features | Grid construction | 1,000 nearest-target queries |
| ---: | ---: | ---: |
| 10 | 1 | 50 |
| 50 | 3 | 41 |
| 100 | 6 | 49 |
| 200 | 81 | 76 |

The largest fixture contained 190 paths and 10 circles. A separate 2,000-vertex backup round trip checked the exact interior snap coordinate. The benchmark excludes browser rendering, real projection and radial calculations. The 81 ms cold build could stall a first interaction after changes. Earlier measurements on the same machine varied substantially. With live tiles and Chrome software WebGL, one local load measured LCP 3.32 s, CLS 0.00136, longest task 3.252 s and a maximum observed event duration of 696 ms through marker placement. Those figures are laboratory observations. Field responsiveness needs independent measurement.

## Acceptance evidence and remaining work

- Tests inspect downloaded project JSON, including exact shared endpoints, the disabled case, a second zoom level, line continuation and extension IDs, concentric centers, radius edits and undo/redo. Tangency and circumference tests enforce a residual under 0.001 m using the same spherical model. This tolerance measures numerical consistency, independent of basemap and real-world survey accuracy.
- A local save, update, reload, recovery and delete test checks painted label pixels in the embedded viewer. Touch emulation checks stored endpoint equality, the completed measurement card, resize movement and that a two-finger gesture creates no pending or committed feature. A regression in the first mobile trials came from compatibility mouse events after taps. Tap handling now filters movement and suppresses those duplicate events.
- External tangency is supported. Internal tangency and automatic topology changes are out of scope. Intersection snapping checks up to 32 nearby edges across distinct features. Very dense intersections, repeated world copies, high latitudes and coincident labels warrant visual review. A crossing warning is a basic ring check. It cannot establish the validity of every imported polygon with holes.
- Smart targets apply to staged drawing and circle grips. Native freehand samples and ordinary Terra Draw vertex drags retain their own behavior. The separate numeric multi-radius form uses the picked or entered coordinates. Continuing a path starts from the final endpoint. Touch feedback appears on taps. Continuous hover previews require a pointing device.
- Before release, check a physical phone and tablet, keyboard-only and screen reader interaction, Safari and Firefox, high-DPI PDFs and crowded overlays. Check actual camera scale during pinch and drag a center across other targets. Profile the first snap after navigation on low-end hardware. Existing release gates in the main report still apply. No production service, deployment or remote database was used to run the local save tests.


## Final verification

The 27-page production build passed. Astro checked 124 files with zero errors, warnings or hints and the Functions TypeScript check passed. **60 distinct tests passed across the final runs.** The initial combined regression attempt had two failures. All component suites passed when rerun separately. The logs available for the initial attempt do not isolate its two causes.

| Suite | Passed |
| --- | ---: |
| Drawing units | 17 |
| Drawing interaction tests | 3 |
| Drawing browser, responsive UI and SEO | 3 |
| Drawing API and recovery | 3 |
| Live OpenFreeMap image export | 1 |
| Multiple Location Map Generator | 23 |
| IndexNow | 10 |

A focused Chrome test additionally verified a line's stored polygon vertex, moved a circle by its center grip, compared its ID and radius, checked both other features for changes and undid the drag.

[Watch three connected lines drawn with one tool selection](screenshots/drawing-interactions/continuous.webm). Chrome captured the browser viewport during automation. Frames were evenly timed for a short demonstration. Playback verified at 896 × 630 for 7.07 seconds. Use the benchmark and event measurements above for timing analysis.

To repeat locally, run `npm run check`, `npm run test:drawing`, `npm run test:maps` and `npm run test:indexnow`. After building, run `node --test tests/drawing-live.test.mjs` with DRAWING_LIVE=1 and `node --test tests/drawing-interactions.test.mjs` with DRAWING_INTERACTIONS=1 for public tiles and screenshots. Browser fixtures use local Chrome on Windows.

