## Mandatory Execution and Context Management Instructions

Treat the following complete prompt as the master project specification.

Before starting implementation:

1. Save this entire specification without omitting any requirements in `docs/draw-on-a-map-spec.md`.
2. Create `docs/draw-on-a-map-progress.md` to track implementation progress.
3. Create a detailed implementation checklist covering every requirement in the master specification.
4. Inspect the existing repository, `AGENTS.md`, `design.md`, architecture and dependencies.
5. Use Astro Docs MCP, `tailwind-4-docs` and `web-design-guidelines` as required throughout implementation.

Divide the implementation into the following sequential milestones:

- Phase 1A: Repository inspection, competitor research and architecture.
- Phase 1B: Drawing engine and geographical drawing tools.
- Phase 1C: UI, customization, layer management and responsive design.
- Phase 1D: Measurements, radius tools, legends, service area checker and templates.
- Phase 1E: File imports and exports.
- Phase 1F: Local persistence, D1 integration, sharing, recovery and embedding.
- Phase 1G: SEO, page content, metadata, structured data and internal linking.
- Phase 1H: Comprehensive testing, accessibility, security, performance and regression audit.

### Execution rules

- Execute the milestones sequentially without waiting for my approval between routine implementation steps.
- Complete and test each milestone before proceeding to the next one.
- Update the progress document after every milestone.
- Record completed requirements, modified files, architectural decisions, test results, unresolved issues and remaining tasks.
- Before starting a new milestone, reread the master specification and progress document.
- If context compaction occurs, use these documents to recover the full project requirements.
- Do not skip requirements merely to reduce token consumption.
- Do not create non-functional buttons, mock implementations or misleading placeholders.
- Do not mark a feature as complete until its functionality has been verified.
- Resolve implementation errors before continuing whenever possible.
- Preserve all existing website functionality.
- Do not overwrite or modify unrelated uncommitted changes.
- Do not introduce paid services or APIs.
- Do not deploy to production or execute remote database migrations without my explicit authorization.

If a session limit prevents completing the entire project, update the progress document with the exact remaining requirements and the next actionable implementation step.

At the end, audit every requirement from the original master specification individually and classify it as:

- Implemented and verified.
- Implemented but requires manual verification.
- Partially implemented.
- Blocked, with an explanation.
- Not implemented, with an explanation.

Do not silently omit any requirement.

Continue with actual implementation rather than stopping after generating a plan.

The complete master project specification follows below.

# Project: Draw on a Map — Free Online Map Drawing Tool

## 1. Role and primary objective

Act as a senior full-stack web developer, geospatial application engineer, UI/UX designer, technical SEO specialist and product strategist.

Implement a production-ready, feature-rich, free online map drawing tool within my existing website:

https://map-embed-code.com/

Create the primary tool at:

`/draw-on-a-map/`

The objective is to build a genuinely useful map drawing application that can compete with and eventually outrank:

https://drawonamap.com/

Do not simply clone the competitor's interface, content or source code. Understand its functionality, monetization model, user experience, search intent coverage and limitations, then develop an original and improved solution.

The primary competitive advantages must be:

- Free map drawing and customization.
- No registration or login.
- No paid API dependency.
- No promotional watermarks on exports.
- Free high-quality image and PDF downloads.
- Account-free map saving, editing and deletion.
- Free interactive map sharing and embedding.
- Real-time geographical measurements.
- Excellent mobile and desktop usability.
- Local draft recovery.
- Advanced shape and layer customization.
- Support for practical business, educational and personal mapping use cases.

The application should be suitable for an advertising-supported business model rather than requiring subscriptions.

## 2. Mandatory documentation, skills and project inspection

Before implementing anything:

1. Inspect the entire existing project structure.
2. Read all applicable `AGENTS.md` instructions.
3. Read the existing `design.md` and treat it as the source of truth for design decisions.
4. Use the Astro Docs MCP server to verify current Astro implementation patterns and recommended practices.
5. Load and use the `tailwind-4-docs` skill for all Tailwind CSS v4 implementation decisions.
6. Load and use the `web-design-guidelines` skill for interface design, usability, accessibility and final UI review.
7. Inspect the existing Multiple Location Map Generator implementation.
8. Inspect the existing MapLibre initialization, OpenFreeMap configuration, Photon search integration, Cloudflare Pages Functions, D1 schemas, environment variables, Turnstile configuration, map viewer and embed endpoints.
9. Inspect existing layouts, navigation, components, typography, color tokens, icons, buttons, spacing and responsive breakpoints.
10. Review existing SEO components, metadata generation, canonical URLs, structured data, sitemap generation, robots directives and internal linking.

Do not assume that the existing implementation exactly matches the specification in this prompt. Verify the actual repository.

Reuse existing functionality wherever technically appropriate.

If a requested MCP server or skill is unavailable, document the limitation and use verified official documentation instead.

Do not initialize a separate Astro project.

Do not introduce a new frontend framework unless absolutely necessary and justified.

Do not break or significantly redesign existing pages.

## 3. Technology stack and non-negotiable constraints

Use the following technology stack:

| Requirement | Technology |
|---|---|
| Frontend | Existing Astro project |
| Styling | Existing Tailwind CSS v4 |
| Design system | Existing design.md |
| Interactive map | Existing MapLibre GL JS |
| Map tiles | OpenFreeMap |
| Drawing engine | Terra Draw |
| MapLibre drawing integration | Terra Draw MapLibre adapter or compatible maplibre-gl-terradraw integration |
| Geospatial calculations | Turf.js |
| Address search | Existing Photon integration |
| Local storage | IndexedDB |
| Server-side functionality | Cloudflare Pages Functions |
| Database | Existing Cloudflare D1 infrastructure |
| Abuse protection | Existing Cloudflare Turnstile |
| Image export | Browser Canvas APIs and compatible MapLibre rendering |
| PDF export | jsPDF or another suitable free open-source solution |
| Geospatial file handling | GeoJSON and suitable lightweight open-source converters |
| Spreadsheet import | Native CSV parsing or an appropriate lightweight library |
| Deployment | Existing Cloudflare Pages project |

Verify current package documentation, licenses, compatibility and maintenance status before installing dependencies.

Do not use:

- Google Maps JavaScript API.
- Paid Google Maps services.
- Paid Mapbox services.
- Paid Geoapify services.
- Paid routing APIs.
- Paid geocoding APIs.
- Paid satellite imagery.
- Subscription-based third-party services.
- External image-generation APIs.
- Unnecessary server-side processing.
- New paid Cloudflare products.

Keep the complete implementation compatible with the existing Cloudflare free-tier infrastructure.

Preserve all required OpenStreetMap, OpenFreeMap and applicable data-provider attribution.

Do not remove mandatory map attribution when exporting maps.

Do not promise unlimited server-side storage or geocoding.

## 4. Competitor research and competitive differentiation

Review the publicly accessible functionality and SEO architecture of:

- https://drawonamap.com/
- https://mapcustomizer.com/
- Other relevant free online map drawing and annotation tools.

Evaluate:

- Drawing workflows.
- Shape customization.
- Account requirements.
- Export restrictions.
- Promotional watermarks.
- Sharing and embedding.
- Mobile usability.
- Map measurements.
- Import capabilities.
- Service area mapping.
- Content structure.
- Search intent targeting.
- Internal linking.
- Accessibility.
- Page performance.

Clearly distinguish verified competitor functionality from assumptions.

Use the findings to improve the product rather than copying the competitor.

The primary differentiation should be the combination of advanced free drawing tools, watermark-free exports, account-free map management and a simplified user experience.

## 5. Main drawing interface

Create a complete interactive map editor that loads directly on the primary page.

Users must be able to start drawing without creating an account, completing a tutorial or opening an unnecessary modal.

### Desktop interface

Implement:

- Existing website header and navigation.
- Tool title and concise introduction.
- Address and coordinate search bar.
- Interactive map canvas.
- Left-side drawing toolbar.
- Right-side contextual properties and layers panel.
- Save, Share, Import and Export actions.
- Measurement status bar.
- Fullscreen map control.
- Collapsible panels to maximize drawing space.

### Mobile interface

Implement:

- Responsive map canvas.
- Touch-friendly drawing controls.
- Compact horizontal or collapsible bottom toolbar.
- Bottom-sheet properties editor.
- Accessible shape selection.
- Touch-friendly vertex editing.
- Pinch-to-zoom and map panning.
- Clear distinction between drawing mode and navigation mode.
- Responsive export and sharing dialogs.

Avoid horizontal overflow and overlapping interface elements.

Do not simply shrink the desktop interface to fit mobile screens.

Follow `design.md` for all visual design decisions.

## 6. Complete drawing toolbar

Implement the following functional tools.

### Navigation and selection

- Pan or Hand tool.
- Select tool.
- Multi-select where practical.
- Zoom in and out.
- Reset map orientation.
- Fit map to all drawn objects.
- Fullscreen mode.

### Drawing tools

- Freehand pen.
- Highlighter.
- Straight line.
- Multi-segment polyline.
- Directional arrow.
- Polygon.
- Rectangle.
- Circle.
- Exact-distance radius.
- Location marker.
- Text annotation.
- Distance measurement tool.
- Area measurement tool.
- Eraser or feature deletion tool.

### Editing controls

- Undo.
- Redo.
- Duplicate selected feature.
- Delete selected feature.
- Clear all features with confirmation.
- Move existing features.
- Edit vertices.
- Resize supported shapes.
- Modify circle radius.
- Cancel active drawing.

Use Terra Draw for supported geographical drawing modes.

Where Terra Draw does not natively support a required feature, such as advanced text annotations, custom arrows or specialized highlighting, implement a compatible MapLibre-based extension using geographic coordinates.

Do not implement drawings as simple screen-fixed overlays that lose their geographical positions when the user zooms or moves the map.

All map features must remain geographically anchored.

## 7. Advanced drawing properties

Display a contextual properties editor whenever a user selects a feature.

Support applicable properties based on feature type.

### Lines and arrows

- Stroke color.
- Stroke width.
- Stroke opacity.
- Solid, dashed and dotted styles.
- Arrow at start, end or both ends.
- Feature name.
- Description.

### Polygons and rectangles

- Border color.
- Border width.
- Border style.
- Border opacity.
- Fill color.
- Fill opacity.
- Shape name.
- Description.
- Area.
- Perimeter.

### Circles and radius shapes

- Center coordinates.
- Editable radius.
- Radius units.
- Border color.
- Fill color.
- Border and fill opacity.
- Circle area.
- Diameter.
- Circumference.

### Text annotations

- Text content.
- Font size.
- Text color.
- Background color.
- Background opacity.
- Text alignment.
- Rotation where practical.
- Geographic anchor position.

### Markers

- Marker color.
- Marker icon.
- Marker size.
- Label.
- Description.
- Geographic coordinates.
- Popup preview.

Use an original set of suitable open-source icons or existing project icons.

Do not use paid icon libraries.

Provide sensible default colors and styling.

Support custom hex color values.

## 8. Layer management

Implement a layers and features panel that allows users to manage complex maps.

Each drawn object should have a stable identifier and an editable name.

Support:

- Selecting features from the layers panel.
- Renaming features.
- Reordering features.
- Hiding and showing features.
- Locking and unlocking features.
- Duplicating features.
- Deleting features.
- Grouping features where practical.
- Filtering or locating features in complex drawings.
- Displaying feature-type icons.
- Zooming directly to a selected feature.

Ensure locked features cannot be accidentally moved or deleted through normal drawing interactions.

Hidden features should not appear in exports unless explicitly requested.

Maintain consistency between the map selection state and the layers panel.

## 9. Real-time geographic measurements

Use Turf.js and appropriate geographic calculations for real-time measurements.

Display relevant measurements while drawing and editing.

Support:

- Total line distance.
- Individual line segment distance.
- Polygon area.
- Polygon perimeter.
- Rectangle area.
- Circle radius.
- Circle diameter.
- Circle area.
- Circle circumference.
- Total selected-feature measurements where meaningful.

Support the following units:

Distance:

- Meters.
- Kilometers.
- Miles.
- Feet.
- Yards.

Area:

- Square meters.
- Square kilometers.
- Square feet.
- Square miles.
- Acres.
- Hectares.

Allow users to change measurement units without modifying the original geometry.

Avoid inaccurate screen-pixel-based measurements.

Clearly distinguish manually drawn straight-line distances from road-following routes.

Display an appropriate disclaimer stating that geographic measurements are estimates and are not substitutes for professional land surveys or legal property boundaries.

## 10. Advanced radius and multi-radius functionality

Implement an exact-distance map radius tool.

Users must be able to:

- Select a center by clicking the map.
- Enter latitude and longitude.
- Search for an address.
- Use their current location after granting permission.
- Enter an exact radius value.
- Choose distance units.
- Customize circle colors and opacity.
- Move the center.
- Edit the radius after creation.

Support multiple concentric radius circles around the same location.

Example:

- 5 km — green.
- 10 km — yellow.
- 20 km — red.

Allow users to independently customize, rename, hide and delete each radius.

Generate geographically appropriate radius polygons using geospatial calculations rather than screen-space circles.

This functionality must be modular so it can later power `/map-radius-tool/`.

## 11. Automatic map legend

Implement an automatic map legend based on visible map features.

The legend should support:

- Feature names.
- Marker icons.
- Line styles.
- Polygon fill colors.
- Radius colors.
- Custom descriptions.
- Manual reordering.
- Editable legend title.
- Hiding specific legend entries.
- Showing or hiding the entire legend.

Allow users to include the legend in:

- Interactive map previews.
- Shared maps.
- Embedded maps.
- PNG exports.
- PDF exports.

Do not include hidden features in the automatic legend by default.

## 12. Real-world problem-solving workflows

Build the editor around practical user needs instead of treating it solely as a generic drawing application.

Provide optional starter templates or contextual examples that users can load into the editor.

### Delivery businesses

Allow users to:

- Draw delivery boundaries.
- Create multiple delivery zones.
- Add zone names.
- Assign different zone colors.
- Create delivery radius circles.
- Add service locations.
- Share and embed coverage maps.

### Real estate agents

Allow users to:

- Draw estimated property boundaries.
- Highlight access roads.
- Add nearby landmarks.
- Mark schools, shops and other amenities.
- Add labels and descriptions.
- Download clean presentation-ready maps.

### Students and teachers

Allow users to:

- Annotate geographical areas.
- Draw routes.
- Highlight regions.
- Add text labels.
- Generate printable maps.
- Create classroom-friendly legends.

### Event organizers

Allow users to:

- Mark entrances and exits.
- Draw walking paths.
- Highlight parking areas.
- Annotate meeting points.
- Create venue maps.
- Share interactive maps.

### Travelers

Allow users to:

- Draw sightseeing routes.
- Mark attractions.
- Add notes.
- Measure approximate route distances.
- Create shareable itinerary maps.

### Farmers and landowners

Allow users to:

- Outline estimated land boundaries.
- Calculate approximate area.
- View measurements in acres and hectares.
- Draw multiple field boundaries.
- Download annotated maps.

### Logistics companies

Allow users to:

- Draw service territories.
- Create color-coded coverage zones.
- Mark distribution locations.
- Share operational maps.

### Runners and cyclists

Allow users to:

- Manually draw planned routes.
- Measure approximate distances.
- Edit route points.
- Export compatible GPX tracks.

Do not advertise manually drawn paths as turn-by-turn navigation or verified road routes.

### Website developers

Allow users to:

- Create custom geographical maps.
- Customize markers and shapes.
- Generate responsive iframe embeds.
- Update previously saved maps without changing embed URLs.

Templates should be optional and should not prevent users from starting with a blank map.

## 13. Service area address checker

Implement an initial functional version of a service area checker.

This should be a reusable module that can later power:

`/service-area-map-generator/`

Users must be able to:

1. Draw one or more coverage polygons or radius circles.
2. Name and color each coverage area.
3. Enable or disable address checking.
4. Enter test coordinates or search for an address.
5. Determine whether the selected location falls within a coverage area.
6. Display the matching zone or zones.
7. Display a clear inside-area or outside-area result.

Use Turf.js point-in-polygon calculations.

For overlapping areas, display all matching areas or allow the map creator to define an explicit priority.

Support the following result states:

- Inside service area.
- Outside service area.
- Multiple matching service areas.
- Address not found.
- Unable to verify address.
- Search quota temporarily exceeded.

Allow the map creator to customize the result messages.

Make geographic containment calculations client-side wherever possible.

Use the existing Photon integration for address lookup.

Do not introduce unrestricted public geocoding endpoints.

Respect existing rate limits and provider usage policies.

If public embedded address checking would exceed the current free-tier geocoding architecture or provider policies, implement coordinate-based checking and a creator-side address checker first. Document the limitation and keep the public address-checking architecture extensible.

Do not implement routing-based delivery areas or driving-time isochrones using paid APIs.

## 14. Address search and initial map location

Reuse the existing Photon search implementation.

Retain the existing behavior of:

- User enters an address.
- User explicitly clicks Search.
- Search results are displayed.
- User selects a result.

Do not introduce unrestricted autocomplete or background address requests.

Support:

- Address search.
- City search.
- Landmark search when available.
- Latitude and longitude input.
- Clicking the map to select locations.
- Manual map navigation.

Reuse existing geocoding cache and rate-limit infrastructure where applicable.

Provide clear error messages for failed searches and unavailable results.

For the initial map view, use the following priority:

1. Existing saved map viewport when restoring a map.
2. Previously saved local draft viewport.
3. Coarse IP-based city or region location if available through the existing Cloudflare environment.
4. Appropriate default map viewport.

Do not introduce a paid IP geolocation service.

Do not request precise browser geolocation automatically on page load.

Provide a separate Use My Location button that requests browser permission only after the user clicks it.

If location detection fails or is denied, keep the map usable.

## 15. Map styles

Reuse supported OpenFreeMap styles.

Provide a map-style selector where technically appropriate.

Possible options include:

- Standard street map.
- Light map.
- Dark map.
- Minimal or monochrome map, if a suitable compatible style exists.

Verify which styles are currently supported before implementation.

Maintain all drawings when switching styles.

Preserve the current camera position, zoom and selected features where practical.

Do not introduce unlicensed satellite imagery or paid basemap services.

## 16. Local autosave and draft recovery

Implement IndexedDB-based autosave.

Automatically preserve:

- Map features.
- Feature properties.
- Layer order.
- Map center and zoom.
- Map style.
- Legend settings.
- Measurement preferences.
- Relevant editor settings.

Restore unfinished work when users return to the page.

Display a clear local-save status.

Allow users to:

- Start a new map.
- Restore their previous draft.
- Clear the saved draft.
- Download a project backup.
- Reopen a compatible project backup.

Use debounced autosave to avoid excessive database writes.

Do not send unfinished drawings to Cloudflare D1 automatically.

Local autosave must work without account creation.

Clearly explain that local drafts are stored in the current browser and may be lost if browser data is cleared.

Do not claim that offline basemap rendering is available unless actually supported. Offline draft recovery and offline map tiles are separate capabilities.

## 17. Free exports without promotional watermarks

Implement a comprehensive export dialog.

All supported exports must be free within reasonable device and infrastructure limitations.

### PNG export

Support:

- Current map viewport.
- Visible drawing features.
- Map labels.
- Text annotations.
- Markers.
- Optional map title.
- Optional legend.
- Required map attribution.

Provide resolution options such as:

- Standard.
- HD.
- Full HD.
- Higher resolution where supported by the device.

### JPG export

Provide a compressed image-export option with configurable quality where practical.

### PDF export

Support:

- A4 landscape.
- A4 portrait.
- Map title.
- Optional description.
- Optional legend.
- Required attribution.
- Printable map layout.

### GeoJSON export

Export valid geographical features and relevant application metadata.

Preserve applicable feature properties and coordinate precision.

### KML export

Support compatible markers, lines and polygons for use in Google Earth and other compatible applications.

Clearly document any unsupported styling properties.

### GPX export

Support compatible waypoints, routes and tracks.

Do not silently export unsupported polygon or text features as if they were valid GPX features.

### JSON project export

Export a complete, versioned project backup that can restore the editor state.

Do not include private edit credentials in ordinary project exports.

### Export reliability

Handle:

- WebGL rendering.
- Cross-origin image restrictions.
- Map tile loading completion.
- Browser canvas limitations.
- High-resolution memory consumption.
- Unsupported export formats.
- Device limitations.
- Required attribution placement.

Do not produce blank or incomplete images.

Where necessary, use a dedicated export rendering instance instead of permanently enabling expensive rendering settings on the main editor.

Prefer client-side export generation.

Do not add promotional watermarks.

## 18. Import existing maps and files

Implement map import functionality for:

- GeoJSON.
- KML.
- GPX.
- CSV containing compatible coordinates.
- Compatible JSON project backups.

Support:

- File selection.
- Drag and drop.
- Import preview.
- File validation.
- Feature counts.
- Unsupported feature warnings.
- Invalid coordinate detection.
- Merge with current map.
- Replace current map after confirmation.

Preserve compatible feature names, descriptions, geometries and styles.

Normalize imported data into the shared internal feature model.

Treat imported text as untrusted content.

Sanitize labels, descriptions and any HTML-like content.

Enforce reasonable file-size, geometry-complexity and feature-count limits.

Do not silently discard unsupported features.

## 19. Integration with the existing Multiple Location Map Generator

Create interoperability between:

`/multiple-location-map-generator/`

and:

`/draw-on-a-map/`

Users should be able to transfer compatible marker-based maps into the drawing editor and continue editing them.

Where appropriate, provide an action such as:

"Open in Draw on a Map"

Support importing compatible existing marker-map backups.

Preserve:

- Marker positions.
- Marker names.
- Descriptions.
- Compatible marker colors.
- Compatible icons.
- Map viewport.

Do not silently remove unsupported drawing features when transferring maps in the opposite direction.

If direct integration would introduce breaking changes, implement a safe compatible project-import workflow first.

Preserve all existing map generator functionality.

## 20. Account-free map saving, sharing and editing

Inspect the existing Cloudflare D1 map-saving architecture.

Reuse existing map-management patterns where suitable.

Implement:

- Save map.
- Generate public viewing URL.
- Generate responsive iframe embed code.
- Update existing saved map.
- Delete saved map using authorized recovery credentials.
- Download private recovery information.
- Restore editing access using the recovery mechanism.

Users must not need to create an account.

Use a versioned map-data schema.

Store only necessary geographical data, styling, settings and ownership-verification information.

Do not store raw map images or PDF files in D1.

Ensure public map identifiers and private edit credentials are separate.

Do not expose private edit credentials through:

- Public viewing URLs.
- Iframe URLs.
- Public API responses.
- Analytics events.
- Server logs.
- Ordinary map exports.

Use cryptographically secure identifiers and appropriate server-side credential verification.

Preserve existing map compatibility.

If D1 changes are required, create additive migrations and document their effects.

Do not reset the existing database.

Do not execute destructive migrations or production deployment without explicit authorization.

## 21. Interactive map sharing and embedding

Provide a responsive public map viewer.

The viewer should display:

- All visible geographical features.
- Marker popups.
- Text annotations.
- Configured map style.
- Optional legend.
- Appropriate map navigation controls.
- Map attribution.
- Optional service area checking where safely supported.

Generate responsive iframe embed code.

Allow configurable:

- Width.
- Height.
- Responsive layout.
- Initial zoom.
- Map navigation.
- Legend visibility.
- Relevant viewer controls.

Generate an embed preview.

Updating a saved map should preserve its public identifier and existing iframe URL.

Prevent unauthorized modifications.

Keep editor functionality separate from the public viewer.

Do not insert hidden backlinks, misleading attribution links or unnecessary promotional overlays into iframe embeds.

## 22. Data model and reusable architecture

Design a modular drawing engine that can power multiple future mapping tools.

Avoid building the entire editor as one large component.

Create reusable modules for:

- Map initialization.
- Drawing modes.
- Feature normalization.
- Feature styling.
- Layer management.
- Selection management.
- Undo and redo.
- Geometry calculations.
- Radius generation.
- Service area validation.
- Legend generation.
- Import processing.
- Export processing.
- Local persistence.
- Server persistence.
- Sharing.
- Public map viewing.
- Embed generation.
- Accessibility.
- Tool-specific configuration.

Use GeoJSON-compatible geometries as the common foundation.

Preserve specialized feature metadata for circles, arrows, text annotations and other application-specific objects.

Use a versioned project schema.

Support explicit migration of older compatible project formats.

Keep map rendering and application state appropriately synchronized.

Avoid unnecessary duplicated state.

The architecture must support future pages opening the editor with different default modes, controls and use cases.

## 23. SEO architecture

Implement the primary indexable page:

`/draw-on-a-map/`

Build the shared architecture so future pages can support:

- `/draw-line-on-map/`
- `/draw-polygon-on-map/`
- `/draw-circle-on-map/`
- `/map-radius-tool/`
- `/map-area-calculator/`
- `/map-distance-calculator/`
- `/map-annotation-tool/`
- `/service-area-map-generator/`
- `/printable-map-maker/`
- `/geojson-editor/`

Future informational guides:

- `/guides/how-to-draw-on-a-map/`
- `/guides/how-to-draw-on-google-maps/`
- `/guides/how-to-draw-a-polygon-on-a-map/`
- `/guides/how-to-create-a-delivery-area-map/`

Do not publish incomplete, placeholder, duplicate or thin-content pages merely to target keywords.

During this implementation, publish the primary Draw on a Map page and prepare the reusable architecture for the other tools.

Each future page must eventually offer distinct functionality, default configurations, relevant examples and original content appropriate to its specific search intent.

Do not create doorway pages.

Do not automatically redirect users from future tool pages to the main drawing editor.

## 24. Primary keyword targeting

Optimize the primary page for the following natural keyword cluster.

Primary keyword:

- Draw on a map.

Secondary keywords:

- Draw on map online.
- Draw on a map free.
- Free online map drawing tool.
- Map drawing tool.
- Draw on an interactive map.
- Draw on a map without signing up.
- Draw lines on a map.
- Draw shapes on a map.
- Draw polygons on a map.
- Draw circles on a map.
- Draw arrows on a map.
- Annotate a map online.
- Highlight areas on a map.
- Draw boundaries on a map.
- Create a custom drawn map.
- Draw and measure on a map.
- Free map maker without watermark.

Future dedicated keyword clusters:

| Keyword cluster | Target page |
|---|---|
| Draw lines on a map | `/draw-line-on-map/` |
| Draw a polygon on a map | `/draw-polygon-on-map/` |
| Draw boundaries on a map | `/draw-polygon-on-map/` |
| Draw a circle on a map | `/draw-circle-on-map/` |
| Draw radius on map | `/map-radius-tool/` |
| Multiple radius circles on map | `/map-radius-tool/` |
| Draw area on map | `/map-area-calculator/` |
| Measure land area on map | `/map-area-calculator/` |
| Measure distance on map | `/map-distance-calculator/` |
| Annotate a map online | `/map-annotation-tool/` |
| Create delivery area map | `/service-area-map-generator/` |
| Printable map maker | `/printable-map-maker/` |
| Map maker without watermark | `/printable-map-maker/` |
| Free GeoJSON editor | `/geojson-editor/` |
| How to draw on Google Maps | Relevant informational guide |

Treat these as search-intent hypotheses rather than verified search-volume data.

Avoid keyword stuffing and excessive repetition.

Do not imply that the drawing application uses Google Maps when it uses OpenStreetMap-derived map data.

## 25. Primary page metadata

Use the following suggested metadata, refining it only if necessary to match the existing SEO architecture.

URL:

`https://map-embed-code.com/draw-on-a-map/`

SEO title:

Draw on a Map – Free Online Map Drawing Tool

H1:

Draw on a Map Online for Free

Meta description:

Draw lines, circles, polygons, arrows and markers on an interactive map. Customize, measure, download, share and embed your map for free.

Implement:

- Self-referencing canonical URL.
- Open Graph metadata.
- Appropriate social sharing metadata.
- Crawlable page title and description.
- Consistent trailing-slash behavior.
- Existing breadcrumb conventions.
- Sitemap inclusion.
- Appropriate internal linking.
- Responsive viewport configuration.

Use the existing site's SEO components instead of duplicating metadata infrastructure.

## 26. SEO page content structure

Place the working interactive tool prominently near the top of the page.

Do not force users to scroll through a long article before accessing the tool.

Provide original, useful, server-rendered explanatory content below the application.

Suggested structure:

H1: Draw on a Map Online for Free

Short introductory description.

Interactive map drawing tool.

H2: How to Draw on a Map Online

Explain the actual steps supported by the application.

H2: What Can You Draw on a Map?

Explain lines, arrows, polygons, circles, markers and text annotations.

H2: Customize Your Map Drawings

Explain colors, transparency, labels, layers and feature editing.

H2: Measure Distance and Area on a Map

Explain geographic measurements and supported units.

H2: Create Delivery Zones and Service Areas

Explain business mapping workflows.

H2: Download Your Map Without a Watermark

Explain available formats and required map attribution.

H2: Save, Share and Embed Your Drawn Map

Explain account-free map saving and private recovery.

H2: Who Can Use This Map Drawing Tool?

Explain real-world use cases.

H2: Frequently Asked Questions

Provide helpful answers based on the actual implemented functionality.

Possible FAQ topics:

- How can I draw on a map online for free?
- Can I draw lines and arrows on a map?
- Can I draw a circle with a specific radius?
- Can I draw property boundaries on a map?
- Can I measure the area of a polygon?
- Can I draw multiple delivery zones?
- Can I download a map without a watermark?
- Do I need to create an account?
- Can I save and edit a map later?
- Can I embed a drawn map on my website?
- Can I import GeoJSON, KML or GPX files?
- Can I draw on a map using my phone?
- Does this tool use Google Maps?
- How accurate are the measurements?
- What happens if I close my browser?

Only describe features that are implemented and working.

Do not make unsupported claims about accuracy, unlimited usage, competitor superiority or search rankings.

Avoid generic filler content and AI-generated marketing language.

## 27. Structured data

Implement relevant and accurate structured data using the existing SEO infrastructure.

Consider:

- WebApplication or SoftwareApplication.
- BreadcrumbList.
- Existing Organization and WebSite entities where appropriate.
- FAQPage only if appropriate under current search-engine guidance and matching visible content.

Do not create:

- Fake reviews.
- Fake ratings.
- Invented user counts.
- Unsupported aggregateRating values.
- Misleading product schema.
- Structured data for nonexistent features.

Validate structured data.

Do not assume that valid structured data guarantees a rich search result.

## 28. Internal linking strategy

Add relevant, contextual internal links between the existing website and the new drawing tool.

Consider links from:

- Homepage.
- Existing navigation.
- Footer where appropriate.
- Multiple Location Map Generator.
- Create Map with Multiple Pins.
- Custom Map with Multiple Pins.
- Relevant mapping guides.

Add links from the drawing page to relevant existing tools.

Use natural descriptive anchor text.

Do not introduce links to unpublished routes.

Do not over-optimize anchor text.

Maintain a clear mapping-related topical hierarchy.

## 29. Indexing and crawlability

Ensure the primary tool page:

- Returns HTTP 200.
- Is indexable.
- Has a correct canonical URL.
- Is included in the production sitemap.
- Contains crawlable explanatory content in the initial HTML.
- Does not depend on JavaScript to expose all important SEO content.
- Uses existing Astro rendering practices.

Keep the following out of the sitemap and appropriately non-indexable where applicable:

- Private recovery pages.
- Edit-credential URLs.
- API endpoints.
- Iframe-only viewer routes.
- User-generated maps without an explicit indexing strategy.
- Preview deployment URLs.

Inspect existing `_headers`, robots.txt handling and Cloudflare Pages Functions header behavior.

Ensure required headers are applied through the correct mechanism for static and function-generated responses.

Preserve the existing pages.dev preview indexing protections.

Integrate the page into the existing IndexNow workflow without introducing new API credentials or exposing secrets.

Do not submit URLs or deploy changes without authorization.

## 30. Performance and Core Web Vitals

Treat performance as a core competitive advantage.

Implement:

- Astro-rendered static explanatory content.
- Appropriate client-side initialization for the interactive editor.
- Route-specific JavaScript.
- Dynamic imports for heavy optional features.
- Lazy loading of import/export libraries.
- Efficient MapLibre source and layer updates.
- Debounced persistence.
- Efficient drawing event handling.
- Optimized freehand geometry generation.
- Geometry simplification where appropriate.
- Responsive image handling.
- Minimal render-blocking resources.
- Properly sized map containers to prevent layout shifts.

Do not unnecessarily load the drawing engine on unrelated website pages.

Avoid excessive framework hydration.

Use selective Turf.js imports instead of importing the entire package where possible.

Ensure the loading interface remains stable and accessible.

Target good Core Web Vitals:

- LCP at or below 2.5 seconds.
- INP at or below 200 milliseconds.
- CLS at or below 0.1.

Treat these as field-performance targets rather than guaranteed results.

Measure available lab performance and report actual results.

## 31. Advertising-compatible design

The website is intended to be monetized through advertising.

Design the page so future advertisements can be placed without interfering with map interaction.

Requirements:

- Keep ads outside active drawing controls.
- Do not place ads directly over the map canvas.
- Avoid placements that cause accidental clicks.
- Reserve appropriate layout space for future ad units where consistent with the existing design.
- Avoid layout shifts from dynamically inserted advertising.
- Preserve a useful mobile drawing experience.
- Keep save, share, export and delete buttons clearly separated from advertisements.

Do not introduce new ad scripts or change existing monetization settings without authorization.

## 32. Security and abuse prevention

Reuse the existing security infrastructure.

Inspect existing:

- Cloudflare Turnstile.
- Session handling.
- MAP_SESSION_SECRET configuration.
- D1 rate-limit tables.
- Geocoding cache.
- Content Security Policy.
- Existing environment variables.

Implement appropriate protection for server-side map saving and updating.

Validate all server-side requests independently of client-side validation.

Protect against:

- Unauthorized map editing.
- Unauthorized map deletion.
- Cross-site scripting.
- Malicious imported content.
- Oversized payloads.
- Excessive feature counts.
- Excessive geometry complexity.
- Automated map creation abuse.
- Geocoding abuse.
- Injection attacks.
- Exposure of private recovery credentials.

Use parameterized database queries.

Avoid storing unnecessary personal information.

Do not expose secrets in client-side bundles.

Update CSP only for verified dependencies that require it.

Preserve existing security behavior on other pages.

Use documented Turnstile testing mechanisms for local development where necessary.

Never disable production abuse protection merely to make local development easier.

## 33. Cloudflare free-tier resource management

Keep server-side resource usage minimal.

Perform the following operations in the browser wherever practical:

- Drawing.
- Feature editing.
- Undo and redo.
- Measurement calculations.
- Service area containment calculations.
- Layer management.
- Legend generation.
- File importing.
- Image export.
- PDF export.
- Project backups.
- Local draft persistence.

Use server-side functionality primarily for:

- Protected address search.
- Map saving.
- Map updating.
- Map retrieval.
- Map deletion.
- Public sharing and embedding.

Introduce configurable limits for:

- Maximum features per map.
- Maximum vertices per feature.
- Total geometry complexity.
- Maximum imported file size.
- Maximum serialized map payload.
- Map creation frequency.
- Map update frequency.

Choose reasonable defaults based on actual Cloudflare free-tier limits, existing database usage and device performance.

Do not silently modify the existing Multiple Location Map Generator marker limit.

Do not add recurring paid costs.

Document how the application behaves when any quota is exceeded.

## 34. Accessibility and keyboard usability

Follow the existing design system and web-design-guidelines skill.

Implement:

- Accessible button names.
- Visible focus indicators.
- Keyboard-operable controls.
- Appropriate ARIA attributes.
- Accessible dialogs.
- Escape-key cancellation.
- Sufficient color contrast.
- Touch-friendly target sizes.
- Reduced-motion support.
- Screen-reader-accessible status messages.
- Accessible feature-management controls.
- Clear empty states.
- Clear validation messages.

Support appropriate keyboard shortcuts:

- Ctrl/Cmd + Z: Undo.
- Ctrl/Cmd + Shift + Z: Redo.
- Delete: Delete selected feature.
- Escape: Cancel drawing or clear selection.

Avoid capturing shortcuts when users are entering text or editing form fields.

Provide alternative methods for important actions that would otherwise require precise pointer interactions.

## 35. Testing requirements

Use the existing project testing conventions.

Add automated tests for:

- Feature normalization.
- Geometry validation.
- Project serialization.
- Project restoration.
- Distance calculations.
- Area calculations.
- Radius generation.
- Point-in-polygon checking.
- Layer operations.
- Undo and redo.
- Import validation.
- Export conversion.
- Save authorization.
- Update authorization.
- Delete authorization.
- Invalid recovery credentials.
- Server-side request limits.

Test the following user workflows:

1. Draw a freehand line and change its color.
2. Draw a polygon and edit its vertices.
3. Draw a circle with an exact radius.
4. Create multiple concentric circles.
5. Add markers and text annotations.
6. Reorder, hide and lock features.
7. Undo and redo changes.
8. Refresh the page and recover a local draft.
9. Import a compatible GeoJSON file.
10. Export a valid GeoJSON file.
11. Download a PNG without a promotional watermark.
12. Download a printable PDF with attribution.
13. Draw a delivery area and test inside/outside coordinates.
14. Save a map and generate a public URL.
15. Generate and preview a responsive iframe.
16. Restore editing access using private recovery information.
17. Update a map while preserving its public URL.
18. Reject unauthorized map updates.
19. Delete an authorized map.
20. Confirm existing Multiple Location Map Generator functionality remains intact.

Test at representative viewport widths, including:

- 360px.
- 390px.
- 768px.
- 1024px.
- 1440px.

Use available browser automation and visual inspection capabilities.

Verify real functionality rather than considering a feature complete merely because its button is visible.

Distinguish automated tests, manual tests and tests blocked by unavailable production configuration.

## 36. Implementation sequence

Execute the work in manageable internal milestones.

### Milestone A — Foundation

- Inspect repository.
- Load documentation and skills.
- Review competitor functionality.
- Establish shared architecture.
- Create the primary Astro page.
- Integrate MapLibre and Terra Draw.

### Milestone B — Drawing experience

- Implement drawing modes.
- Implement shape editing.
- Implement properties panel.
- Implement layer management.
- Implement responsive controls.
- Implement undo and redo.

### Milestone C — Geospatial features

- Add measurements.
- Add exact radius controls.
- Add multi-radius functionality.
- Add map legends.
- Add service area validation.
- Add use-case templates.

### Milestone D — Persistence and file management

- Implement local autosave.
- Implement project recovery.
- Implement file imports.
- Implement all supported exports.
- Add integration with the existing marker generator.

### Milestone E — Sharing infrastructure

- Extend D1 data handling safely.
- Implement protected map saving.
- Implement account-free editing.
- Implement public map viewing.
- Implement responsive iframe embedding.

### Milestone F — SEO and integration

- Add page metadata.
- Add original explanatory content.
- Add internal links.
- Add structured data.
- Update sitemap integration.
- Prepare configurations for future dedicated tool pages.

### Milestone G — Quality assurance

- Run tests.
- Review UI using web-design-guidelines.
- Validate accessibility.
- Inspect mobile layouts.
- Check security.
- Measure available performance metrics.
- Verify existing pages.
- Build the project.
- Resolve implementation errors.

Continue through the milestones without requiring unnecessary confirmation between routine implementation steps.

Stop and request authorization only before destructive database operations, production deployments, paid-service adoption or other irreversible actions.

If a particular feature is technically blocked, document it explicitly and complete the remaining functionality rather than implementing misleading placeholders.

## 37. Final deliverables

Provide:

1. Complete working implementation of `/draw-on-a-map/`.
2. Reusable drawing-engine architecture.
3. Responsive desktop and mobile interface.
4. Functional drawing and editing controls.
5. Geographic measurement tools.
6. Exact-radius and multi-radius functionality.
7. Layer management and automatic legends.
8. Service area checking.
9. Local draft recovery.
10. Supported map imports and exports.
11. Account-free map saving and management.
12. Public map viewing and iframe embedding.
13. SEO-optimized page content and metadata.
14. Internal linking integration.
15. Sitemap compatibility.
16. Automated tests.
17. Necessary additive D1 migration files.
18. Updated project documentation.
19. Environment configuration documentation where needed.
20. Future tool-page architecture.

At the end, provide a detailed implementation report containing:

- Summary of implemented functionality.
- Files created.
- Files modified.
- Dependencies installed and reasons.
- Existing functionality reused.
- Database changes.
- Required environment variables.
- Cloudflare configuration changes.
- Build results.
- Test results.
- SEO improvements.
- Accessibility findings.
- Performance findings.
- Security considerations.
- Known limitations.
- Features requiring additional work.
- Manual verification steps.
- Exact local testing commands.
- Exact deployment commands for me to run when ready.

Do not claim that a feature works unless it has been implemented and appropriately verified.

Do not claim that Google rankings are guaranteed.

Do not automatically deploy the project or apply remote D1 migrations.

The final product must be genuinely useful, original, maintainable, production-ready and compatible with the existing website's zero-paid-API strategy.

Begin by inspecting the repository, reading design.md, loading the required skills and consulting Astro Docs MCP. Then proceed with implementation rather than stopping after presenting a development plan.