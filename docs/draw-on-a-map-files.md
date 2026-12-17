# Drawing implementation file inventory

## Created

- docs/draw-on-a-map-checklist.md
- docs/draw-on-a-map-files.md
- docs/draw-on-a-map-progress.md
- docs/draw-on-a-map-report.md
- docs/draw-on-a-map-research.md
- docs/draw-on-a-map-spec.md
- functions/_shared/drawing-viewer.ts
- functions/_shared/public-drawing.ts
- functions/api/drawings/[id].ts
- functions/api/drawings/index.ts
- functions/drawing-embed/[id].ts
- functions/drawing/[id].ts
- migrations/0002_drawing_maps.sql
- scripts/draw-spec-checklist.mjs
- src/components/drawing/DrawingContent.astro
- src/components/drawing/Editor.astro
- src/components/drawing/FileDialogs.astro
- src/components/drawing/GeographicTools.astro
- src/components/drawing/SharingDialog.astro
- src/lib/drawing/download.ts
- src/lib/drawing/editor.ts
- src/lib/drawing/embed.ts
- src/lib/drawing/engine.ts
- src/lib/drawing/file-exports.ts
- src/lib/drawing/files-ui.ts
- src/lib/drawing/geographic-tools.ts
- src/lib/drawing/geometry.ts
- src/lib/drawing/history.ts
- src/lib/drawing/image-export.ts
- src/lib/drawing/imports.ts
- src/lib/drawing/layers.ts
- src/lib/drawing/legend.ts
- src/lib/drawing/local.ts
- src/lib/drawing/map.ts
- src/lib/drawing/measurements.ts
- src/lib/drawing/model.ts
- src/lib/drawing/ownership.ts
- src/lib/drawing/properties.ts
- src/lib/drawing/render.ts
- src/lib/drawing/search.ts
- src/lib/drawing/sharing.ts
- src/lib/drawing/templates.ts
- src/lib/drawing/tool-config.ts
- src/lib/drawing/viewer.ts
- src/pages/draw-on-a-map.astro
- src/pages/drawing-viewer.astro
- src/styles/drawing-editor.css
- tests/drawing-browser.test.mjs
- tests/drawing-live.test.mjs
- tests/drawing-seo.test.mjs
- tests/drawing-server.test.mjs
- tests/drawing-unit.test.mjs

## Modified

- astro.config.mjs
- package-lock.json
- package.json
- public/_headers
- scripts/indexnow-content.mjs
- src/components/layout/Footer.astro
- src/components/layout/Header.astro
- src/components/multiple-maps/MapContentLayout.astro
- src/components/multiple-maps/MapEditor.astro
- src/components/pages/HomePage.astro
- src/lib/multiple-maps/editor.ts
- src/lib/multiple-maps/maplibre.ts
- tests/multiple-maps.test.mjs


## UI redesign additions

The original inventory above describes the preceding implementation. This follow-up adds:

- src/components/drawing/Icon.astro
- src/components/drawing/ToolButton.astro
- src/lib/drawing/editor-ui.ts
- src/lib/drawing/icons.ts
- tests/drawing-ui-helpers.mjs
- tests/drawing-ui.test.mjs
- docs/drawing-editor-design.md
- docs/draw-on-a-map-ui-redesign-report.md
- docs/screenshots/drawing-redesign/ (before/after captures)

The redesign's modified-file list, preservation notes and results are in the UI redesign report.
