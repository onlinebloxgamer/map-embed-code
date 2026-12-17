import { z } from 'zod';

export const LIMITS = Object.freeze({ features: 200, vertices: 2000, totalVertices: 10000, bytes: 256 * 1024, importBytes: 2 * 1024 * 1024, history: 40 });
export const positionSchema = z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]);
const line = z.array(positionSchema).min(2).max(LIMITS.vertices);
const ring = z.array(positionSchema).min(4).max(LIMITS.vertices).refine(p => p[0][0] === p.at(-1)![0] && p[0][1] === p.at(-1)![1], 'Polygon rings must be closed.');
export const geometrySchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('Point'), coordinates: positionSchema }),
  z.object({ type: z.literal('LineString'), coordinates: line }),
  z.object({ type: z.literal('Polygon'), coordinates: z.array(ring).min(1).max(32) }),
]);
const color = z.string().regex(/^#[\da-f]{6}$/i);
const text = (max: number) => z.string().max(max).transform(s => s.replace(/<[^>]*>/g, '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ''));
export const propertiesSchema = z.object({
  kind: z.enum(['marker', 'text', 'line', 'polyline', 'arrow', 'freehand', 'highlighter', 'polygon', 'rectangle', 'circle', 'radius', 'distance', 'area']).default('marker'),
  name: text(120).default('Untitled feature'), description: text(1000).default(''),
  stroke: color.default('#2461ae'), strokeWidth: z.number().min(1).max(30).default(3), strokeOpacity: z.number().min(0).max(1).default(1),
  strokeStyle: z.enum(['solid', 'dashed', 'dotted']).default('solid'), fill: color.default('#2461ae'), fillOpacity: z.number().min(0).max(1).default(0.2),
  arrows: z.enum(['none', 'start', 'end', 'both']).default('none'),
  text: text(500).default(''), fontSize: z.number().min(10).max(96).default(18), textColor: color.default('#171717'),
  background: color.default('#ffffff'), backgroundOpacity: z.number().min(0).max(1).default(0.85), align: z.enum(['left', 'center', 'right']).default('center'), rotation: z.number().min(-360).max(360).default(0),
  mapAligned:z.boolean().optional(),
  pin:z.object({
    type:z.enum(['classic','symbol','standalone','number','letter','landmark','flag','dot']),
    id:z.string().regex(/^[a-z0-9-]{1,64}$/).default('star'),
    ink:color.default('#ffffff'),outline:color.default('#ffffff'),border:z.number().min(0).max(5).default(1),
    value:z.number().int().min(1).max(99999).default(1),auto:z.boolean().default(true),
    caption:text(80).default(''),side:z.enum(['above','below','left','right']).default('above'),
    visible:z.boolean().default(true),badge:z.boolean().default(true)
  }).optional(),
  icon: z.enum(['pin', 'circle', 'number']).default('pin'), size: z.number().min(8).max(64).default(24),
  hidden: z.boolean().default(false), locked: z.boolean().default(false), legend: z.boolean().default(true), group: text(80).default(''),
  labels: z.array(z.enum(['Total','Radius','Diameter','Area','Perimeter','Dimensions','Circumference','Center','Segments'])).max(9).optional(),
  scaleZoom: z.number().min(0).max(20).optional(),
  center: positionSchema.optional(), radiusMeters: z.number().positive().max(2000000).optional(),
});
export const featureSchema = z.object({ type: z.literal('Feature'), id: z.string().min(1).max(80).regex(/^[\w-]+$/), geometry: geometrySchema, properties: propertiesSchema }).superRefine((f, ctx) => {
  const p = f.properties;
  if(p.pin&&p.kind!=='marker')ctx.addIssue({code:'custom',message:'Only markers support pin artwork.'});
  const expected = ['marker', 'text'].includes(p.kind) ? 'Point' : ['polygon', 'rectangle', 'circle', 'radius', 'area'].includes(p.kind) ? 'Polygon' : 'LineString';
  if (f.geometry.type !== expected) ctx.addIssue({ code: 'custom', message: 'Feature kind does not match its geometry.' });
  if (['circle', 'radius'].includes(p.kind) && (!p.center || !p.radiusMeters)) ctx.addIssue({ code: 'custom', message: 'Circles need a center and radius.' });
});
export type DrawingFeature = z.infer<typeof featureSchema>;
export type Position = z.infer<typeof positionSchema>;
export type FeatureKind = DrawingFeature['properties']['kind'];
export function vertexCount(f: DrawingFeature): number {
  return f.geometry.type === 'Point' ? 1 : f.geometry.type === 'LineString' ? f.geometry.coordinates.length : f.geometry.coordinates.reduce((n, r) => n + r.length, 0);
}
export const projectSchema = z.object({
  format: z.literal('map-embed-drawing'), version: z.literal(1), title: text(120).default('My drawn map'), description: text(1000).default(''),
  features: z.array(featureSchema).max(LIMITS.features),
  viewport: z.object({ center: positionSchema, zoom: z.number().min(0).max(20), bearing: z.number().min(-180).max(180), pitch: z.number().min(0).max(60) }),
  style: z.enum(['streets', 'bright', 'light', 'dark']).default('streets'),
  distanceUnit: z.enum(['meters', 'kilometers', 'miles', 'feet', 'yards']).default('kilometers'),
  areaUnit: z.enum(['square-meters', 'square-kilometers', 'square-feet', 'square-miles', 'acres', 'hectares']).default('square-kilometers'),
  legend: z.object({ show: z.boolean().default(true), title: text(120).default('Map legend') }).default({ show: true, title: 'Map legend' }),
  checker: z.object({ enabled: z.boolean().default(false), inside: text(200).default('Inside service area'), outside: text(200).default('Outside service area') }).default({ enabled: false, inside: 'Inside service area', outside: 'Outside service area' }),
}).superRefine((p, ctx) => {
  if (new Set(p.features.map(f => f.id)).size !== p.features.length) ctx.addIssue({ code: 'custom', message: 'Feature IDs must be unique.' });
  if (p.features.some(f => vertexCount(f) > LIMITS.vertices) || p.features.reduce((n, f) => n + vertexCount(f), 0) > LIMITS.totalVertices) ctx.addIssue({ code: 'custom', message: 'Map exceeds geometry limits.' });
  if (new TextEncoder().encode(JSON.stringify(p)).byteLength > LIMITS.bytes) ctx.addIssue({ code: 'custom', message: 'Map exceeds the 256 KiB project limit.' });
});
export type DrawingProject = z.infer<typeof projectSchema>;
export function blankProject(): DrawingProject {
  return projectSchema.parse({ format: 'map-embed-drawing', version: 1, features: [], viewport: { center: [0, 25], zoom: 2, bearing: 0, pitch: 0 } });
}
export function newFeature(kind: FeatureKind, geometry: DrawingFeature['geometry'], properties: Partial<DrawingFeature['properties']> = {}): DrawingFeature {
  return featureSchema.parse({ type: 'Feature', id: crypto.randomUUID(), geometry, properties: { kind, name: kind[0].toUpperCase() + kind.slice(1), ...properties } });
}
/** Whitelist serialization intentionally excludes ownership credentials and unknown input keys. */
export function serializeProject(value: unknown): string { return JSON.stringify(projectSchema.parse(value)); }
export function restoreProject(json: string): DrawingProject {
  if (new TextEncoder().encode(json).byteLength > LIMITS.bytes) throw new Error('Project exceeds 256 KiB.');
  return projectSchema.parse(JSON.parse(json));
}
