import { newFeature, type DrawingFeature, type Position } from './model';
import { radiusFeature } from './geometry';
export const TEMPLATE_NAMES = ['Delivery zones', 'Property presentation', 'Classroom geography', 'Event venue', 'Travel itinerary', 'Farm fields', 'Logistics territories', 'Running route', 'Website coverage'] as const;
export function templateFeatures(name: string, center: Position): DrawingFeature[] {
  if (!(TEMPLATE_NAMES as readonly string[]).includes(name)) throw new Error('Choose an available template.');
  const x = Math.max(-170, Math.min(170, center[0])); const y = Math.max(-75, Math.min(75, center[1]));
  const point = (dx: number, dy: number): Position => [x + dx, y + dy];
  const marker = (label: string, dx = 0, dy = 0) => newFeature('marker', { type: 'Point', coordinates: point(dx, dy) }, { name: label, description: 'Example location. Move this to your actual site.' });
  const polygon = (label: string, dx: number, color: string) => newFeature('polygon', { type: 'Polygon', coordinates: [[point(dx, 0), point(dx + .015, 0), point(dx + .015, .01), point(dx, .01), point(dx, 0)]] }, { name: label, stroke: color, fill: color, description: 'Illustrative boundary. Edit to match your location; not a surveyed boundary.' });
  const route = (label: string) => newFeature('polyline', { type: 'LineString', coordinates: [point(0, 0), point(.008, .004), point(.015, .012), point(.025, .008)] }, { name: label, description: 'Manually drawn example, not a verified road route.' });
  const note = (text: string) => newFeature('text', { type: 'Point', coordinates: point(0, .015) }, { name: text, text });
  switch (name) {
    case 'Delivery zones': case 'Website coverage': return [radiusFeature([x, y], 10000, 'Outer delivery zone', '#ba3a39'), radiusFeature([x, y], 5000, 'Local delivery zone', '#24693e'), marker('Service location')];
    case 'Property presentation': return [polygon('Estimated property', 0, '#24693e'), route('Access road'), marker('Nearby school', .025, .01), note('Illustrative property map')];
    case 'Classroom geography': return [polygon('Study region', 0, '#7540a0'), route('Journey'), note('Add your geographical observations')];
    case 'Event venue': return [polygon('Parking', -.02, '#2461ae'), route('Walking path'), marker('Entrance'), marker('Exit', .025, .008), note('Meeting point')];
    case 'Travel itinerary': return [route('Sightseeing walk'), marker('First attraction'), marker('Second attraction', .015, .012), note('Add travel notes')];
    case 'Farm fields': return [polygon('Field A', 0, '#24693e'), polygon('Field B', .02, '#986400'), marker('Farm entrance')];
    case 'Logistics territories': return [polygon('West territory', -.02, '#2461ae'), polygon('East territory', .01, '#7540a0'), marker('Distribution center')];
    default: return [route('Planned running route'), marker('Start'), marker('Finish', .025, .008)];
  }
}
