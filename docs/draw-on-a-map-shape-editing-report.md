# Draw on a Map — selection and shape editing

15 December 2026 · Local implementation

## Reproduction and causes

Chrome reproduced two issues on the previous production build. A triangle immediately displayed all three vertex handles and all three insertion handles on a single selection. An empty click left the same feature ID pressed in Layers and its contextual actions visible. The fresh selection test also exposed an intermittent miss while switching tools immediately after drawing.

- Terra Draw Select enabled feature dragging, coordinate dragging, midpoint creation and deletion together. Ordinary selection removed the selected vector from the main renderer and installed a separate editable copy. This gave the same physical area different meanings depending on the nearest handle.
- The app's rendered-layer click handler ignored misses, while the adapter handled selection separately. The old circle center shortcut searched earlier features first. A click could be evaluated against the last rendered tiles during a source update.
- A rectangle edit explicitly changed its type to polygon. Circle center and radius drags used their own marker events. The previous finish callback treated unrecognized snapshot IDs as new objects. New polygon creation during a selection drag was not independently reproduced on the baseline. The new edit path always carries the existing ID.
- Persistent polygon drawing intentionally begins another object after a completed polygon. Choosing Select discards the unfinished path and stops staged creation. The active toolbar reflects the engine mode.

## How to operate the editor

Choose **Select / edit**. Click a feature or pick it from Layers. Drag its body to move the entire object. Click empty space to deselect. The dashed outline identifies the current selection. Locked objects are inspectable. Unlock in Layers to edit.

Choose **Edit shape** to reveal vertices. A large round handle changes one vertex. A smaller plus adds one point on that segment by click or drag. Select a vertex and use **Delete vertex** or Delete. The minimum is three distinct vertices per ring or two per open path. Delete in edit mode cannot delete the feature. **Done** returns to body movement. Escape during a drag restores its starting geometry. Escape in idle edit mode exits editing. The coordinate fields under Style remain available.

Rectangle corners change two adjacent sides. Side handles shift a single side. **Convert to polygon** explicitly enables arbitrary vertices. Circles keep their center and four circumference handles directly available in selection. Drag the body or center to move, a circumference grip to resize, or choose **Enter exact radius**. Markers and text use body movement. Line and arrow endpoints are available in Edit shape. Continue and Extend remain separate object actions.

## Implementation

The existing project and history own the saved features. Terra Draw 1.40.0 and its MapLibre adapter remain responsible for freehand sampling and highlighting. Other creation tools retain the staged drawing controller. The editor has one pointer owner for moving or editing existing objects. No private adapter API, new dependency, storage migration or paid service was introduced.

1. Resolve DOM labels and handles first. For vector features, project committed coordinates in reverse layer order and test edge proximity and even-odd ring containment. Include stroke width and allow an additional 6 CSS pixels for mouse or 12 for touch. Ignore hidden features. Layers remains available for obscured objects.
2. Only the selected unlocked object can own a drag. A handle takes priority. During vertex editing the body is available for navigation. Space temporarily bypasses body dragging. Capture the pointer and intercept the matching navigation start for owned gestures only. The threshold is 4 px for mouse or pen and 7 px for touch.
3. Calculate from the original geometry on each animation frame. Update the existing source, marker or arrowhead and the selected outline. The measurement card uses project units. Preview state never enters the project. Pointer release recomputes the final position and commits once. Cancel, loss of capture, window blur or another pointer restores the original. Keyboard and toolbar history use the same project history.
4. Vertex, midpoint, endpoint, circle and point edits use the existing snap engine with the edited ID excluded. A body grab within 24 px of a vertex uses that vertex as its single anchor. Interior grabs farther away translate freely. Alt bypasses snap assistance. Existing neighbors stay unchanged.

### Geographic behavior

Body movement applies a common longitude and latitude delta derived by unprojecting the pointer positions. All rings move together. Longitudes wrap at the date line and moves beyond a pole are rejected. This preserves relative coordinate offsets and axis-aligned sides. Physical length and area can change when a shape moves to a different latitude. For large features, check the resulting measurements. Circle movement regenerates its Turf ring from center and radius in meters. Circumference changes preserve the center. Midpoint clicks use the shorter wrapped longitude interval and mean latitude.

### Changed files

- Added `src/lib/drawing/shape-geometry.ts` for geometric operations and `shape-editor.ts` for pointer ownership, grips, selection and contextual controls.
- Updated `src/lib/drawing/engine.ts`, `editor.ts`, `gestures.ts`, `properties.ts` and `render.ts` to route selection, protect rectangle edits, reuse snapping and update individual render sources.
- Extended `src/components/drawing/Editor.astro` and `src/styles/drawing-editor.css`. The surrounding site and public viewer workflow retain their existing layout.
- Added `tests/drawing-shape.test.mjs`. Updated `tests/drawing-browser.test.mjs` to choose Edit shape before its existing vertex assertion, extended `tests/drawing-unit.test.mjs` and included the new browser suite in `package.json`. Updated the progress log and added this report and local visual evidence.

### References

The implementation used the installed package declarations and [Terra Draw modes](https://github.com/JamesLMilner/terra-draw/blob/main/guides/4.MODES.md), [MapLibre Map API](https://maplibre.org/maplibre-gl-js/docs/API/classes/Map/), [Turf translation](https://turfjs.org/docs/api/transformTranslate), [Astro components](https://docs.astro.build/en/basics/astro-components/) and [Astro styles](https://docs.astro.build/en/guides/styling/). The Tailwind snapshot was unavailable. The existing component stylesheet and local engineering guidance covered these controls without adding utilities or changing Tailwind configuration.


## Verification

The existing browser suite now explicitly enters Edit shape before dragging a polygon vertex. It passed the previous assertions for draft recovery, imports, properties, history, locks, styles, drawing tools and responsive layouts. The original interaction tests passed repeated drawing, smart snapping, tangency, exact-radius undo/redo, persisted IDs and coordinates, circle center movement and touch resizing. The local API suite passed shared map, embedding, update, recovery and deletion checks. The UI, SEO, 23 map-generator and 10 IndexNow cases passed.

The new browser cases verify the following against actual coordinates in the selected feature form and counts in Layers. The existing interaction suite also downloads project JSON.

| Workflow | Result |
| --- | --- |
| Polygon selection and body movement | One ID and feature, unchanged ring size, all coordinates translated |
| Vertex movement and cancellation | One intended vertex and its closing copy changed, Escape restored the previous values |
| Midpoint and deletion | One inserted point, removal restored the previous ring, minimum blocked |
| History and tool isolation | One undo and redo per move, reshape or insertion. Repeated edit transitions followed by two independent polygon creations |
| Rectangle and circle | Side and corner alignment preserved. Overlapping top circle selected. Locked circle stayed unchanged |
| Other objects | Line and arrow body drags moved both ends, endpoint edits preserved the opposite end. Marker and text positions changed without new IDs |
| Touch | Emulated 390 px Chrome viewport, 44 px hit targets and a single vertex transaction |

The measured 200-feature project with a 2,000-coordinate path and 199 markers took 38 ms for grip generation, one vertex edit and a validated history commit in Node. Neighbors survived an equality check. The 200-feature mixed snapping fixture took 43 ms to index and 49 ms for 1,000 queries. These are individual laboratory readings. They exclude UI painting, real projection and network timing. Hit testing runs on selection or pointer down. Movement updates the active object at animation-frame cadence. Grip DOM is rebuilt on selection, commit and camera settlement. Dense paths can still produce many overlapping focus targets.

## Visual evidence

[Selection](screenshots/shape-editing/selected.jpg) · [Whole-object movement](screenshots/shape-editing/moving.jpg) · [Edit shape](screenshots/shape-editing/editing.jpg) · [Vertex movement](screenshots/shape-editing/vertex.jpg) · [Midpoint insertion](screenshots/shape-editing/insertion.jpg)

[Rectangle resize](screenshots/shape-editing/rectangle.jpg) · [Circle movement](screenshots/shape-editing/circle-move.jpg) · [Circle resize](screenshots/shape-editing/circle-resize.jpg) · [Locked selection](screenshots/shape-editing/locked.jpg) · [Mobile editing](screenshots/shape-editing/mobile.jpg)

## Limitations and manual checks

- Verify gesture interruption, pinch, portrait and landscape layouts on physical devices, screen readers, browser zoom and high-DPI screens. Chrome emulation covers a subset of these combinations.
- Complex self-intersections and holes still require visual inspection. Ring checks prevent collapsed edges and too few distinct vertices. Rectangle constraints assume a geographic axis-aligned rectangle. Convert irregular legacy outlines explicitly. Dense handle clusters may need zoom or coordinate entry.
- Date-line coordinate wrapping is tested. Visual hit testing of repeated worlds and polar geometry remains a manual check. A very long translation can change physical dimensions. Use the radius workflow for circular distance constraints.
- No production deployment, remote D1 change or unrelated website page edit was made.


[Watch the polygon edit recording](screenshots/shape-editing/edit.webm). Chrome captured the map during body movement, vertex movement, midpoint insertion and Done. The recorder evenly spaced the captured frames. Playback verified at 896 × 630 for 7.31 seconds. Several polygon stills show the editor before the background tiles finished painting. The recording shows the loaded basemap. Separate touch screenshots confirmed the instructions and action row no longer overlap.

The final production build generated 27 pages. The 127-file Astro check reported zero errors, warnings or hints. The Functions TypeScript check and whitespace check passed. Across runs, 66 offline or local regression cases passed, including all four new shape browser workflows. The separate opt-in PNG check repeatedly timed out while waiting for the export map's idle event. The download did not occur in those runs. The editor recorded no uncaught JavaScript exception.


A diagnostic rerun kept the PNG assertions and export timeout intact, allowed eight seconds plus network settling before starting the export, and logged pending requests. It passed in 29.74 seconds. The [inspected PNG](screenshots/shape-editing/live-export.png) contains the Delhi basemap, marker, line, saved distance, legend and attribution without edit controls. The immediate export timing remains a release risk. The original live test and the production timeout were left unchanged.

