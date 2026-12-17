# Draw on a Map download layouts

16 December 2026 · Local verification

## Before and after

The attachment directory contained the brief only. The [previous marker download](screenshots/drawing-markers/map.png) illustrates the same problem. The old form populated the title and description on open, enabled the legend and drew each eligible object in a new row. Measurement settings carried over from the editor. The old 800 × 812 file devoted about 440 pixels of height to geography.

The new [clean PNG](screenshots/drawing-exports/clean.png) measures 800 × 440 for a comparable New Delhi viewport with a different drawing scene. Credits sit on the map. The header and legend take zero pixels by default. The [grouped version](screenshots/drawing-exports/grouped.png) uses 95 extra pixels for six entries in three columns.

![Clean map with paths, clinic pin, landmark and rotated annotation](screenshots/drawing-exports/clean.png)

## Controls and output

The [download dialog](screenshots/drawing-exports/dialog.png) opens on Clean Map. Visible shapes, markers, existing caption visibility, user text and basemap are retained. Generated labels are off. Annotated Map enables labels and measurements. Presentation Map adds title, description, names and legend. Detailed Map Report uses a separate information section. Changing individual settings switches to Custom. Reset restores defaults while keeping the file format. Use last settings reads the last confirmed composition from browser local storage. This includes export text and per-feature choices. Reuse it only on a trusted browser. The project and public viewer do not receive export settings.

- [Title](screenshots/drawing-exports/title.png), [measurements](screenshots/drawing-exports/measurements.png) and [compact feature information](screenshots/drawing-exports/details.png)
- [Overlay](screenshots/drawing-exports/overlay.png), [individual columns](screenshots/drawing-exports/columns.png) and [custom labels and selection](screenshots/drawing-exports/custom.png)
- [Portrait](screenshots/drawing-exports/portrait.png), [landscape JPG](screenshots/drawing-exports/landscape.jpg), [selected pin without basemap](screenshots/drawing-exports/selected.png) and [A4 landscape PDF](screenshots/drawing-exports/print.pdf)

## Implementation and performance

- `src/components/drawing/FileDialogs.astro` contains the native dialog, responsive preview and controls. `editor.ts` passes the active selection to `files-ui.ts`. The latter delegates export to `export-ui.ts`. Geographic data downloads retain the existing serializers and warnings.
- `src/lib/drawing/export-content.ts` filters a cloned project and uses the existing geographic readout and units. Grouping keys include kind, group, name, description, applicable stroke and fill properties, and marker or text appearance. Position and geometry are excluded. Custom rows use stable IDs. Hidden features are excluded.
- `map.ts` supports a blank style and export pixel ratio. `image-export.ts` reuses the existing [MapLibre camera and projection API](https://maplibre.org/maplibre-gl-js/docs/API/classes/Map/), DrawingRenderer, Canvas marker artwork and lazy jsPDF. Only committed objects enter this separate map. The layout measures wrapped rows and balances columns. Oversized overlays and side legends move below the map. No editor screenshot or selection handles enter the file.
- A 200 ms debounce and a preview buffer capped at 800 pixels on the longer map edge limit work. Changing supplementary content reuses the loaded map. Larger downloads render at full size on confirmation. Limits are 8 megapixels for the map and 12 for the composition. Closing cancels outstanding waits and suppresses pending downloads. Browser image encoding can finish in the background. No geocoding, server writes or new packages are needed.
- The requested Astro MCP and design skills were consulted. The Tailwind snapshot was unavailable, so the local engineering playbook and [official responsive documentation](https://tailwindcss.com/docs/responsive-design) informed the layout. Review against the [interface guidelines](https://github.com/vercel-labs/web-interface-guidelines/blob/main/command.md) identified clipped switches. Their tracks now fit the existing editor switch styling.

## Verification

The 27-page build and type checks passed. IndexNow passed 10 tests and the map generator passed 23. The existing drawing suite passed 39 tests. Its opt-in marker profile passed separately through 200 markers. These regression runs preceded the final export cache and switch refinements. The new `tests/drawing-export.test.mjs` is included in `package.json`. Both tests passed with a deterministic background and again with live OpenFreeMap responses cached in memory per test run. They exercise grouping up to 200 entries, downloaded PNG and JPG pixels, PDF image inclusion, dimensions, selection, backup geometry, reuse and mobile width. The live files above were captured from browser downloads. No production deployment or remote database operations were performed.

The separate uncached live smoke test initially timed out and passed on retry with the revised build. A slow tile connection can still prevent a download. The captured PDF had an A4 landscape page box and an 800 × 566 RGB image containing 391 exact clinic-pink pixels and 1,645 exact drawing-blue pixels.

## Limits

Preview rasterization can differ at large pixel ratios. Different aspect ratios reveal surrounding geography. A4 uses a centered raster with 10 mm margins. Overlay positions are manual and can cover content. Dense labels may require the information section. The editor currently selects one feature at a time. Pin numbers and symbols remain part of the artwork even when supplementary information is disabled. Visual tests used desktop Chrome and emulated widths. Physical phones, screen readers, printer output and pixel-level parity across all formats remain unverified.
