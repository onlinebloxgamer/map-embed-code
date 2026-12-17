# Draw on a Map — marker library and object rotation

16 December 2026 · Local implementation and evidence

## Findings and design

The old "pin" was a bullet in a white, center-anchored button. A separate image renderer painted a circle, the legend used a color sample and the number came from the object's position among all features. The Multiple Location Map Generator has separate marker layout, clustering and popup behavior. Its code was left unchanged.

I inspected the December 16 marker screen, full-page reference picker and transformation screenshot. The crowded marker screen illustrated the problem with small numbered badges. The reference picker grouped symbols clearly, but its full-page capture ran to several screen heights. This implementation keeps the title, search, categories and current choice above an internally scrolling grid. The rotation reference informed the external handle and box. All visual controls use the site's existing styling. The [asset inventory](draw-on-a-map-marker-licenses.md) lists the independent sources, original artwork and notice files.

## Using markers

Select Marker and place pins repeatedly. The classic SVG has a round head, contrasting center and pointed tip. Symbol, numbered and alphabetical pins share this silhouette. Other choices are standalone symbols, landmark silhouettes, flags and a minimal dot. Legacy projects omit the optional pin configuration and retain their original rendering. **Convert legacy marker to pin** upgrades a selected marker explicitly.

Choose icon opens a native dialog with named buttons, search, selected state, visible focus, favorites, Recent and category filters. Selecting an item closes the dialog and restores focus. The index searches names, categories and related words, including bike, delivery, medical, food and India. Up to 12 recent IDs and personal favorites stay in local browser storage. Use Clear recent to remove that history. Neither preference is sent to D1.

| Registry category | Distinct entries |
| --- | ---: |
| Basic symbols | 31 |
| Transportation | 32 |
| Buildings | 25 |
| Food and shopping | 28 |
| Travel and tourism | 25 |
| Nature and geography | 33 |
| Public services | 28 |
| Sports and recreation | 26 |
| Business and logistics | 27 |
| Original landmark silhouettes | 9 |
| Country and territory flags plus the UN | 250 |
| **Total** | **514** |

The renderer supports fill, inner color, border width and color, size, opacity, and a caption with four positions, font size, text color, optional background and visibility. Flags keep their native colors. The panel preview and desktop placement preview use the selected artwork. The active tool retains its settings. A drag updates the selected point. Labels ignore pointer events. The normal feature fields retain description, legend inclusion, grouping, visibility and locking. Labels can overlap in dense areas. Hiding a caption retains its content. No automatic collision displacement is applied.

Automatic numbering uses a starting value and the highest stored value of that presentation plus one. Existing pins keep their values after deletion or reordering. The letter sequence is one-based, with 1 = A and 27 = AA. Turn automatic off to repeat a manual value. Change a selected value to edit it. The explicit renumber action walks forward from the selected marker through unlocked peers of the same presentation and group, in one history entry. Deleting the maximum can make that number available again.

## Geographic rendering and compatibility

The editor, viewer and embed use the same MapLibre DOM marker renderer. The four pointed presentations use the [bottom anchor](https://maplibre.org/maplibre-gl-js/docs/API/type-aliases/MarkerOptions/) and subpixel positioning. Centered symbols use the center anchor. SVG artwork is generated from validated style fields and local paths. Flag files are served from the same origin. Desktop previews, placed markers, map legend and raster export share the artwork generator. The raster renderer positions the bottom or center relative to the projected coordinate, decodes the image before painting, and draws the caption. Snapping continues to use the geographic coordinate in the feature, independent of artwork dimensions. The placement ghost, selection controls and transformation overlay are temporary.

Version-one projects add optional pin data, optional mapAligned and a wider accepted rotation range. Standard artwork is referenced by stable IDs. Project JSON, IndexedDB, D1 and application GeoJSON carry those properties. Image formats use the same canvas for PNG, JPG and PDF. KML and GPX keep supported geometry with warnings for styling and unsupported kinds. Map IDs, recovery tokens, existing byte and vertex limits, attribution and server bindings are unchanged. Personal image uploads were deferred. Arbitrary PNG or WebP payloads could consume the 256 KiB budget across a shared map. No upload endpoint, untrusted SVG support or object store was added.

## Rotation and transformation

The selected object's dashed box follows its editor-relative orientation. Use the exterior arrow for continuous clockwise and counterclockwise rotation, or enter a decimal angle in Style. The reference starts at the shape's original orientation. Presets, reset, Shift and configurable snapping provide exact alternatives. Reset preserves subsequent shape edits. Movement, rotation, local-axis resizing and vertex editing have exclusive gesture ownership. Escape restores the original snapshot and release creates one transaction.

The projection uses the mean of the projected vertices as a stable center during each gesture. The original path is rotated through the requested delta and converted back to longitude and latitude. Rectangles retain their type and resize in their rotated frame. Lines, arrows, polylines, polygons, freehand strokes, highlights and supported imported paths store actual transformed coordinates. Text, symbols, flags and landmarks turn about their anchor. Users can align their orientation to map bearing. Classic pins remain upright. Circles, dots and radius shapes have no rotation controls. Group names have no shared-selection semantics. Custom pivots are deferred. The [technical report](draw-on-a-map-rotation-report.md) gives the algorithm, test tolerances, performance and limitations.

## Asset and performance decisions

Keeping DOM markers preserves per-feature keyboard actions, popups and existing selection at the 200-feature project cap. A symbol-layer migration would require additional hit testing, image registration and text layout. The icon picker index and vector paths are separate asynchronous chunks. Local flags load by URL. An in-memory cache retains up to 400 artwork promises. Personal changes and transformations require no new API calls.

| Production JS chunk | Before, bytes | After, bytes |
| --- | ---: | ---: |
| Editor | 146,108 | 159,104 |
| Shared renderer | 24,226 | 28,646 |
| Picker and index, on demand | 0 | 34,005 |
| Vector paths, on demand | 0 | 92,624 |

These are raw built file sizes. The two existing files grew by 17,416 bytes combined. Transfer sizes depend on compression and caching. The 250 local flag files are individual assets. A profile of a live Chrome picker opening including module load, screenshot wait and screenshot capture took 4.64 s under software WebGL. Sampled JS heap was 27.3 MB before and 23.4 MB after. Garbage collection and the screenshot make this unsuitable for interpreting incremental memory or field latency.

## Visual evidence

[Classic pin](screenshots/drawing-markers/classic.jpg) · [Picker](screenshots/drawing-markers/library.jpg) · [Search](screenshots/drawing-markers/search.jpg) · [Categories](screenshots/drawing-markers/category.jpg) · [Recent](screenshots/drawing-markers/recent.jpg) · [Favorites](screenshots/drawing-markers/favorites.jpg)

[Style](screenshots/drawing-markers/style.jpg) · [Presentations](screenshots/drawing-markers/presentations.jpg) · [After movement](screenshots/drawing-markers/marker-moved.jpg) · [Mobile picker](screenshots/drawing-markers/mobile-picker.jpg) · [Public viewer](screenshots/drawing-markers/shared.jpg) · [Embed](screenshots/drawing-markers/embed.jpg)

[Rotated arrow](screenshots/drawing-markers/arrow.jpg) · [Rotation recording](screenshots/drawing-markers/rotation.webm) · [Exported PNG](screenshots/drawing-markers/map.png) · [Exported PDF](screenshots/drawing-markers/map.pdf)

Editor screenshots use public basemap tiles. Public and embedded screenshots use local D1 and a deterministic background. The embedded viewer was zoomed out so both saved features were visible.

## Files

New drawing modules include `marker.ts`, `marker-controls.ts`, `icon-picker.ts`, `marker-index.json`, `marker-paths.json`, `transform.ts` and `transform-overlay.ts`. Updated modules include `model.ts`, `properties.ts`, `editor.ts`, `gestures.ts`, `render.ts`, `legend.ts`, `image-export.ts`, `file-exports.ts`, `shape-editor.ts` and `shape-geometry.ts`. The interface uses `src/components/drawing/Editor.astro` and `src/styles/drawing-editor.css`. Added local flags and notices under `public/`. Updated the package test script, drawing unit, UI, fixture server, sharing tests and UI helper, and added `tests/drawing-marker.test.mjs`. The reports, visual assets, progress and checklist are in docs.

The master specification remains unchanged. No production deployment, remote migration, unrelated page change or Phase 2 work was performed.


## Validation results

The 27-page production build and the Astro check across 133 files plus Functions TypeScript passed. There were 74 distinct passing cases across runs. The drawing tests account for 41, including the opt-in browser profile and live PNG. The other suites account for 23 Multiple Location Map Generator and 10 IndexNow tests. The first combined run encountered an offscreen slider and an invalid Playwright single-page context operation. Scrolling to the control before dragging and opening a separate viewer page fixed the test setup. Both original assertions and the additional viewer and iframe checks passed on rerun.

The editor test measured the bottom-center anchor within 1.1 CSS pixels and compared the snapped line endpoint to the marker's stored coordinates. JSON assertions cover symbol selection, number values, IDs, appearance after movement, rotation and draft reload. The local API test reads both viewer payloads, compares line coordinates and angle, and decodes the selected marker. The image and PDF tests downloaded actual files. PNG inspection showed matching icons in the map and legend. PDF uses the same rendered canvas. The mobile run exercised icon choice and numeric rotation in Chrome touch emulation.

| Markers | Serialized bytes | Validation and serialization, ms | Reload through image decode, ms | Sampled JS heap, MB |
| ---: | ---: | ---: | ---: | ---: |
| 10 | 7,174 | 2 | 1,590 | 21.8 |
| 50 | 34,450 | 5 | 1,483 | 25.6 |
| 100 | 68,545 | 10 | 1,600 | 38.8 |
| 200 | 136,834 | 25 | 1,928 | 34.0 |

The Node fixture includes captions. The separate Chrome fixture alternates hospital and bicycle symbols, loads an IndexedDB fixture at each size and zooms in. It verifies every ID and saved coordinate after the camera change. The profile seeds fixtures on a same-origin test page to avoid competing with a previous editor's pending autosave and waits for lazy image URLs before decoding. Heap samples are page-wide readings and can decrease after garbage collection. This is a local software-WebGL measurement with fixture tiles.

Repeat with `npm run test:drawing`, `npm run test:maps`, `npm run test:indexnow`, `npm run build` and `npm run check`. Set DRAWING_PROFILE=1 for the large browser scenes. Set DRAWING_PINS=1 when running the marker and server tests for visual artifacts. Run `node --test tests/drawing-live.test.mjs` with DRAWING_LIVE=1 for the live basemap check. The local Chrome executable path is Windows-specific.

Remaining release checks include physical touch and stylus input, screen readers, cold-cache and low-memory devices, label crowding, high-latitude transforms, Safari and Firefox, and production network performance. Custom image persistence and custom rotation pivots are outside this implementation.

