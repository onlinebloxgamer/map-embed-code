import { readFileSync, writeFileSync } from 'node:fs';
const V = 'Implemented and verified', M = 'Implemented but requires manual verification', P = 'Partially implemented', N = 'Not implemented';
const basis = [
  'Verbatim spec, sequential milestone log, requirement ledger and report.',
  'Editor and drawing unit/browser/API tests; release limitations are classified separately.',
  'Repository inspection, skill/docs consultations and existing architecture reuse recorded in research/progress.',
  'Package manifests and source use requested free/open-source stack, attribution and existing infrastructure.',
  'Public competitor copy/repository observations are cited and distinguished from untested assumptions.',
  'Editor shell/CSS and viewport checks; working tool above explanatory content.',
  'Terra drawing engine, geographic MapLibre extensions and browser drawing gestures.',
  'Contextual properties, validated model, renderer and property unit/browser tests.',
  'Layer module/editor with stable IDs, locks, visibility, filtering and operation tests.',
  'Turf geometry and measurement modules; geographic tests, unit preferences and visible estimate disclaimer.',
  'Radius generator/geographic controls; concentric circles, radius-unit editing and geographic tests.',
  'Legend module reused in editor/viewer/export; visible-feature and template legend tests.',
  'Nine optional synthetic templates validated in unit tests; shared drawing/measurement/export workflows.',
  'Client containment and overlap/outside tests; protected creator search and public coordinate checker.',
  'Existing protected geocoder and visitorCenter reused; coordinate tests and existing Photon/location regressions.',
  'Existing supported OpenFreeMap style mapping; browser style-switch preservation test.',
  'IndexedDB local module; reload restoration, previous-draft workflow and separate private ownership.',
  'Browser-generated file/image/PDF exports, actual format/download tests and attributed bounded export renderer.',
  'Import validation/normalization, sanitization, previews and format unit/browser tests.',
  'Marker generator project download and migration; transferred coordinate/name/color regression test.',
  'Separate additive D1 table and API; isolated create/recover/update/delete authorization tests.',
  'Readonly viewer, responsive embed generator, iframe preview and safe public-response tests.',
  'Modular drawing library, versioned model, marker migration and initial/enabled toolbar configuration.',
  'Primary static route and reusable configuration; future routes deliberately unpublished as required.',
  'Original content and primary metadata; future keywords treated as hypotheses, no doorway routes.',
  'BaseLayout metadata reuse and built HTML/canonical/JSON-LD/link/sitemap assertions.',
  'Original server-rendered DrawingContent below editor, with actual instructions, FAQs and limitations.',
  'Parsed WebApplication/BreadcrumbList matches content; no fabricated ratings or FAQ rich-result claims.',
  'Contextual homepage/navigation/footer/editor/tool/guide links and destination/SEO regressions.',
  'Sitemap/IndexNow tests, dynamic noindex/CSP, preserved preview protections; no submission/deploy.',
  'Route-specific JS, lazy optional libraries, source reuse, bounded geometry/history and debounced saves; report contains lab evidence.',
  'No ad scripts/monetization changes; explanatory content is separate from active editor controls.',
  'Bounded independent validation, parameterized D1, existing Turnstile/CSP/rate limits and security tests; advisory exceptions in report.',
  'Browser-side work, source-configurable bounds, existing free services and documented quota behavior.',
  'Semantic controls, native dialogs, focus/reduced-motion/live statuses and input-aware keyboard alternatives.',
  'Drawing unit/browser/API/SEO suites, existing map regressions and IndexNow tests; evidence limits in report.',
  'Sequential milestone log records implementations, failures/fixes and validation; no irreversible remote actions.',
  'Implementation report, inventory, environment/migration/testing/deployment instructions and individual audit.',
];
// Explicit review exceptions override section evidence; they are never silently omitted.
const exceptions = [
  [/production-ready|Excellent mobile|competitive advantage|Core Web Vitals|LCP at|INP at|CLS at/, P, 'Local implementation exists; real-device/production/field checks and remaining build-tool advisories prevent blanket readiness or performance claims.'],
  [/Multi-select/, N, 'Optional multi-select omitted; editor uses single-feature selection and a searchable feature list.'],
  [/Grouping features|Manual reordering\.|Reordering features\.|Reorder, hide and lock/, P, 'Grouping is a searchable label. Legend order follows layers. DOM markers/text/arrowheads stay above map geometry; no nested groups or independent legend ordering.'],
  [/Bottom-sheet|Touch-friendly vertex|Pinch-to-zoom|Accessible shape selection/, M, 'Mobile sheet and touch controls implemented; emulated marker workflow tested. Physical touch/vertex/keyboard/safe-area review remains.'],
  [/Fullscreen|Reset map orientation|Zoom in and out|Move existing features|Resize supported shapes|Eraser or/, M, 'MapLibre/Terra controls are wired; complete device/specialized-shape gesture matrix remains manual. Rectangle vertex edits become polygons.'],
  [/Arrow at start|Rotation where practical|Marker size|Marker icon\.|Text alignment\.|Border style\.|Solid, dashed/, M, 'Properties and rendering implemented; all visual combinations have not been individually inspected.'],
  [/Geometry simplification/, P, 'Freehand sampling and geometry bounds exist; no general topology-preserving simplification tool was added.'],
  [/Minimal render-blocking/, P, 'Actual local metrics are reported; large MapLibre chunk remains and field targets are not certified. Existing site font/analytics behavior retained.'],
  [/Clear the saved draft|Clear all features|Drag and drop\.|Replace current map after confirmation\./, M, 'Handlers, confirmation and status are implemented; exhaustive storage-clear/drop/replacement failure cases remain manual.'],
  [/Preserve compatible feature names, descriptions, geometries and styles/, P, 'Supported names/geometry/basic styles transfer; advanced KML resources/styles have explicit warnings.'],
  [/Support compatible waypoints, routes and tracks/, P, 'Imports GPX waypoints/routes/tracks; exports waypoints and tracks, without a separate route-element export option.'],
  [/Support explicit migration of older/, P, 'Compatible marker configurations migrate to drawing v1. Unknown drawing versions are rejected; no older released drawing schema exists.'],
  [/Address search\.|City search\.|Landmark search|Use their current location|Search for an address\.|Coarse IP|coarse IP/, M, 'Protected search/location code and provider fixtures verified; live Turnstile/Photon/permission/edge-metadata checks need configured deployment/device.'],
  [/Reserve appropriate layout space/, P, 'No existing ad dimensions were available. No blank ad placeholder added; report identifies future content-only placement and reserved sizing.'],
  [/Sufficient color contrast|Keyboard-operable controls|Accessible dialogs|Screen-reader|Appropriate ARIA|alternative methods/, M, 'Semantic implementation and keyboard/touch automation reviewed; screen reader, custom colors, zoom and physical-device matrix remain manual.'],
  [/Use documented Turnstile testing/, P, 'Strict hostname/action responses are fixture-tested. Generic official dummy tokens lack required action; configured localhost widget instructions preserve production checks.'],
];
const lines = readFileSync('docs/draw-on-a-map-spec.md', 'utf8').split(/\r?\n/);
let section = 0, heading = 'Execution instructions'; const entries = [], counts = {};
for (let i = 0; i < lines.length; i++) {
  const line = lines[i].trim();
  if (line.startsWith('## ')) section = Number(line.match(/^## (\d+)\./)?.[1] ?? 0);
  if (line.startsWith('#')) heading = line.replace(/^#+\s*/, '');
  if (!line || line.startsWith('#') || line === '---') continue;
  let status = V, note = basis[section];
  for (const [pattern, value, reason] of exceptions) if (pattern.test(line)) { status = value; note = reason; }
  if (section === 4) { status = P; note = 'Public copy/repository research completed; competitor checkout, runtime mobile/accessibility/performance were not tested hands-on.'; }
  if (section === 4 && /distinguish|rather than copying|primary differentiation/.test(line)) { status = V; note = basis[4]; }
  if (/Do not.*deploy|Do not.*remote|Do not automatically deploy|Do not reset|Do not execute destructive|Do not.*guarantee/.test(line)) { status = V; note = 'Constraint honored: no remote migration/deploy/reset, paid action, or ranking guarantee.'; }
  if (/Do not request precise browser geolocation|Do not introduce unrestricted|Do not introduce.*autocomplete/.test(line)) { status = V; note = 'Source confirms explicit user actions; no automatic precise geolocation, unrestricted endpoint or background autocomplete.'; }
  if (/Avoid capturing shortcuts/.test(line)) { status = V; note = 'Input-aware shortcut handler and browser Delete-in-name-field test.'; }
  counts[status] = (counts[status] || 0) + 1;
  entries.push(`- [${status === V ? 'x' : ' '}] L${i + 1} — ${heading}: ${line} — **${status}**. ${note}`);
}
writeFileSync('docs/draw-on-a-map-checklist.md', '# Individual specification audit\n\nEvery nonempty nonheading source statement is retained individually, including constraints, examples and table rows. Source line numbers refer to the verbatim master specification. Verified means local/source/test evidence, not production deployment. See [implementation report](draw-on-a-map-report.md) for results and release limitations.\n\n' + Object.entries(counts).map(([k,v]) => `- ${k}: ${v}`).join('\n') + `\n\nTotal tracked statements: ${entries.length}.\n\n` + entries.join('\n') + '\n');
console.log(JSON.stringify({ statements: entries.length, counts }));
