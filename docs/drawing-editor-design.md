# Drawing editor design extension

Scope: `/draw-on-a-map/` editor only. Extend DESIGN.md with Geist, ink #171717, white surfaces, #ebebeb borders, 6px controls and 12px floating containers. No global identity changes.

The canvas fills a stable viewport-relative workspace. A single top action strip holds search and primary actions; secondary actions live in a keyboard-operable More / Map disclosure. Left tools use original consistent 20px outline SVGs and grouped flyouts. Targets are 40px desktop and 44px touch. Active tools use ink fill plus pressed semantics. Download uses the existing ink primary token.

One auxiliary panel opens at a time: contextual style, layers, geographic settings or legend. Desktop style panels are 280px wide beside the tools; mobile uses an in-editor bottom sheet with internal scrolling, close control and safe-area spacing. Panels overlay the stable map without resizing or resetting it. Mobile drawing tools are a compact bottom row of grouped controls.

Properties separate Fill, Outline and annotation controls from collapsed feature details and coordinates. Color disclosures combine swatch, hex, presets and native picker. Native sliders and numeric values synchronize; previews are animation-frame bounded and each completed change is one undo transaction. Tool defaults apply to newly completed drawings, without creating placeholder map features.

Layers use compact rows and contextual secondary actions. Legend opens at the lower right. Attribution keeps a dedicated bottom edge. Fullscreen expands the editor, including every overlay and dialog; unsupported fullscreen browsers receive a fixed viewport fallback. Keyboard Escape closes the top disclosure/panel before canceling drawing.

Keep all backend contracts, SEO and optional-library lazy loading. No snapping or unsupported scaling controls. DOM annotations retain their existing above-geometry stacking limitation.


Reference screenshots received during implementation: Screenshot 2026-12-14 163549.png (target) and 163750.png (previous editor). Reviewed both. The reference informs proportions and interaction organization; original SVG icons and existing site tokens define the implementation.
