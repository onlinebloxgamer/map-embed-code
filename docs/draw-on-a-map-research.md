# Research and implementation decisions

Reviewed 2026-12-12. These are public documentation observations, not hands-on competitor benchmarks.

| Product | Verified observations | Unverified |
| --- | --- | --- |
| [Draw on a Map](https://drawonamap.com/) | Public copy describes drawing, sharing without accounts, freehand, exact radii, templates, imports and embedding. Unsaved share links are snapshots; account saves update links. Printable exports advertise free watermarked output and paid watermark removal. Service area publishing advertises a trial then a subscription. Tool hub links target separate mapping intents. | Actual checkout, file fidelity, mobile gestures, accessibility and performance. |
| [Mapcustomizer](https://www.mapcustomizer.com/) | Public page attributes Geoapify search and OSM data; indexed signup and my-maps routes exist. | Export restrictions, complete editing workflow, account necessity for each action, accessibility and mobile performance. Initial non-www fetch failed. |
| [geojson.io](https://github.com/mapbox/geojson.io) | Official repository documents geospatial editing and imports/exports including GeoJSON, KML and CSV; Mapbox-based rendering. | Hosted service quotas, mobile accessibility and runtime performance. |

Differentiate through free attributed exports, private recovery credentials without accounts, geographic measurements and explicit layer controls. Do not reproduce competitor content or infer search volumes. No ranking promises.

## Documentation consulted

- Astro Docs MCP: processed scripts, TypeScript props and static page architecture.
- Official Astro [routing](https://docs.astro.build/en/guides/routing/), [components](https://docs.astro.build/en/basics/astro-components/), [styling](https://docs.astro.build/en/guides/styling/).
- Official [Tailwind utility styling](https://tailwindcss.com/docs/styling-with-utility-classes), plus local engineering playbook. Skill snapshot not initialized; user-authorized official-documentation fallback used.
- [Web Interface Guidelines](https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/main/command.md): semantic controls, labeled inputs, live status, focus visibility, touch alternatives, reduced motion, destructive-action confirmation.
- [Terra Draw adapters](https://github.com/JamesLMilner/terra-draw/blob/main/guides/3.ADAPTERS.md): independent MapLibre adapter accepts map instance; core receives adapter and mode instances. MIT licensing documented in package metadata.
- [OpenFreeMap quick start](https://openfreemap.org/quick_start/): existing supported style configuration retained; attribution must remain.

## Existing infrastructure

`functions/_shared/runtime.ts` provides streaming payload caps, same-origin checks, salted client rate-limit keys, Turnstile verification and hashed edit credentials. Existing marker API uses parameterized D1 queries. Viewer shells are static Astro HTML with function-injected inert JSON and explicit CSP/noindex headers. Keep these conventions for drawing routes.

`src/lib/multiple-maps/client.ts` provides explicit geocoder unlocking and search. Drawing search must only call `search` following form submission; no autocomplete or bulk lookup. Existing production configuration limits Photon to 100/day, 1/second and 5/client/minute. Public coverage checking should use coordinates to avoid expanding public geocoding.

The existing sitemap excludes marker viewer shells; drawing viewer must receive the same exclusion when introduced. IndexNow filters noneditorial route families and consumes sitemap content; no submission is needed during implementation. Existing pages.dev noindex protection remains.

## Planned bounded model

Version 1 project, GeoJSON Point/LineString/Polygon, stable string IDs, explicit properties and ordered feature array. Default limits: 200 features, 2,000 vertices per feature, 10,000 total vertices, 256 KiB serialized project, 2 MiB input files. These are conservative application limits, not claims about unlimited free-tier capacity. Reassess with browser and D1 tests before release.

Terra Draw owns temporary drawing/vertex gestures; application model owns completed persistent features. Hidden/locked features are excluded from editable Terra Draw snapshots; a separate presentation renderer keeps locked visible features selectable from layers. History stores bounded project snapshots, not every pointer movement.
