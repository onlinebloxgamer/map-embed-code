# Draw on a Map — rotation and transformation controls

16 December 2026 · Local implementation

## Interaction and ownership

Select an unlocked drawing to reveal the dashed frame, center point, scale handles and circular arrow. Drag the arrow in either direction. Choose Style for the absolute numeric angle, ±15° and ±90° actions, Reset and the snapping increment. The displayed reference spans 0° to below 360°. It starts at the original drawing or imported orientation. It is independent of the basemap bearing.

The existing selection controller resolves transformation handles before body dragging. It captures one pointer, applies the existing movement threshold, and suppresses the competing map gesture. Edit shape hides the transformation frame and uses the existing vertex controls. A release commits one feature with the same ID. Escape, pointer cancellation, another pointer or focus loss restores the original preview. Undo and redo use the same project history. No new geometry is created by the overlay.

The optional snap switch or Shift engages 5°, 15°, 30°, 45° or 90° steps. The suggested step is 15°. The threshold is 22% of the interval, capped at 3°. A previously snapped angle releases at 1.6 times that threshold. Distance is circular, so 359° can snap to 0°. The readout distinguishes a snapped angle from free rotation.

## Coordinate math

The implementation evaluates geographic vertices in continuous Web Mercator around the first longitude. The pivot is the mean of projected vertices with closing duplicates excluded. A line uses its midpoint and a rectangle its center. A polygon with holes includes vertices from every ring. Uneven sampling can bias the pivot and a concave feature's pivot can fall outside the shape.

For every pointer frame, the original coordinates are transformed about the fixed pivot by the difference between the desired angle and the saved angle. Projecting the pointer back into map coordinates separates object rotation from camera rotation. Inverse projection writes real longitude and latitude. A complete ring retains its closing coordinate and vertex count. The original snapshot survives until release. Reset reverses the current orientation on the **current** geometry, so later edits remain. A full turn has the same reference as zero.

The [Turf rotate operation](https://turfjs.org/docs/api/transformRotate) supports a pivot and clockwise angles. The local projected calculation also supplies the axes needed for an oriented frame and constrained rectangle editing. Inverse rotation establishes local bounds. The corners are projected back through the [MapLibre map](https://maplibre.org/maplibre-gl-js/docs/API/classes/Map/) on camera changes. Side scaling fixes the opposite side. Corner scaling fixes the opposite corner. Very narrow objects receive a minimum visual hit area. Shape previews update the active source and existing arrowheads at animation-frame cadence. The bounds and controls stay out of the project and export renderer.

## Eligibility and compatibility

| Object | Behavior |
| --- | --- |
| Polygon, area, rectangle and imported polygon rings | Geographic rotation and local-axis scaling. Rectangle kind survives rotation, resizing and movement. |
| Line, polyline, arrow, distance, pen and highlighter | Rotate the complete path. Arrowheads follow the changed endpoints. |
| Text, standalone symbol, landmark and flag | Rotate at the stored point. The angle is screen-relative by default. Turn with map bearing switches to map-relative orientation. |
| Classic, symbol, number and letter pins | Stay upright with the geographic anchor at the tip. |
| Dot, circle and radius | Symmetric objects have no rotation controls. |
| Locked or hidden | No transformation grips. |

The version-one project reuses rotation and adds optional mapAligned. Existing text angles remain readable. The exact angle uses the stored orientation reference, including after import. Public viewer and iframe rendering share the renderer. JSON and GeoJSON include metadata and rotated coordinates. KML and supported GPX paths preserve transformed coordinates with the existing format restrictions. PNG, JPG and PDF use the transformed geometry and point orientation. No D1 table, external calculation, geocoder request or extra account access is needed.

## Accuracy and limits

Unit checks rotate a 0.01° square with a hole near 28° north. The permitted change is less than 0.1% for both area and perimeter at 45°. After repeated changes including 100 alternating 33° and 0° operations, the maximum permitted per-vertex restoration error is 0.001 m. The suite also checks 359.5°, the wrap boundary, negative turns, reset after a vertex edit and a rotated rectangle corner. The benchmark computed 100 rotations of a 2,000-point path in 103 ms on the first local run, excluding WebGL, measurement, DOM and history work.

Projection scale varies with latitude. Continental extents, very high latitudes, repeated worlds and paths spanning more than half the globe need manual review. Rotation rejects points beyond the Web Mercator range. Longitudes wrap, but rendering across the date line needs independent checking. A path with zero width or height cannot gain thickness from scaling. The reference for an arbitrary imported line is its initial editor orientation. There is no inferred geographic heading, custom pivot or group rotation. Layer group names do not form a multi-object selection.

## Implementation files

`src/lib/drawing/transform.ts` contains projection, pivot, angle snapping, rotation and scaling. `transform-overlay.ts` controls the interactive frame. `shape-editor.ts` and `shape-geometry.ts` integrate gestures and rectangle edits. `editor.ts`, `properties.ts`, `model.ts`, `render.ts`, `image-export.ts`, `Editor.astro` and `drawing-editor.css` connect the controls, schema and renderers. The [combined report](draw-on-a-map-marker-enhancement-report.md) records the final verification results.

## Visual checks

[Initial frame](screenshots/drawing-markers/unrotated.jpg) · [45° snapping and live measurements](screenshots/drawing-markers/angle-snap.jpg) · [30°](screenshots/drawing-markers/polygon-30.jpg) · [90°](screenshots/drawing-markers/polygon-90.jpg) · [359.5°](screenshots/drawing-markers/polygon-359.5.jpg) · [Rectangle](screenshots/drawing-markers/rotated-rectangle.jpg)

[Line](screenshots/drawing-markers/line.jpg) · [Text](screenshots/drawing-markers/text.jpg) · [Symbol](screenshots/drawing-markers/symbol.jpg) · [Touch controls](screenshots/drawing-markers/mobile-angle.jpg) · [Touch selection](screenshots/drawing-markers/mobile-rotation.jpg) · [PNG](screenshots/drawing-markers/map.png)

The comparison screenshot showed a separate external turn grip and an oriented dashed frame. Here the circular arrow is separate from vertex insertion. The numeric controls remain in the properties panel. Physical touch devices, screen readers, Safari and Firefox, pitched views, large imports and dense label layouts still need manual checks.


[Watch the rotation workflow](screenshots/drawing-markers/rotation.webm). The recording uses evenly spaced browser frames. Playback was verified in Chrome at 896 × 630 for 7.24 seconds. Other checks include the [arrow](screenshots/drawing-markers/arrow.jpg), [shared drawing](screenshots/drawing-markers/shared.jpg), [iframe](screenshots/drawing-markers/embed.jpg) and [PDF](screenshots/drawing-markers/map.pdf).

Verification passed for drag snapping, cancellation, stored coordinates and feature count, undo/redo, unchanged basemap bearing, decimal input, rectangle constraints, orientation eligibility, rotated point and text artifacts, draft restoration and local sharing. The new mobile browser scenario uses the exact angle alternative. Free-drag rotation on physical mobile hardware remains unverified.

