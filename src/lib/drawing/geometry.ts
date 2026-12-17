import { area } from '@turf/area';
import { length } from '@turf/length';
import { circle } from '@turf/circle';
import { distance } from '@turf/distance';
import { booleanPointInPolygon } from '@turf/boolean-point-in-polygon';
import { earthRadius } from '@turf/helpers';
import { newFeature, positionSchema, type DrawingFeature, type Position } from './model';

export const distanceFactors = { meters: 1, kilometers: 1000, miles: 1609.344, feet: 0.3048, yards: 0.9144 };
export const areaFactors = { 'square-meters': 1, 'square-kilometers': 1e6, 'square-feet': 0.09290304, 'square-miles': 2589988.110336, acres: 4046.8564224, hectares: 10000 };
/** Terra Draw validates adapter precision; keep rounding confined to its editable copy. */
export function editingGeometry(geometry: DrawingFeature['geometry']): DrawingFeature['geometry'] {
  return JSON.parse(JSON.stringify(geometry, (_key, value) => typeof value === 'number' ? Number(value.toFixed(7)) : value));
}
/** Unwrap dateline crossings for calculations/rendering without changing stored GeoJSON. */
export function continuousGeometry(geometry: DrawingFeature['geometry']): DrawingFeature['geometry'] {
  if (geometry.type === 'Point') return structuredClone(geometry);
  const unwrap = (points: Position[], anchor = points[0][0]): Position[] => {
    let previous = anchor;
    return points.map(([lng, lat]) => { const adjusted = lng + 360 * Math.round((previous - lng) / 360); previous = adjusted; return [adjusted, lat]; });
  };
  return geometry.type === 'LineString' ? { type: 'LineString', coordinates: unwrap(geometry.coordinates) } : { type: 'Polygon', coordinates: geometry.coordinates.map(ring => unwrap(ring, geometry.coordinates[0][0][0])) };
}
export function radiusFeature(center: Position, meters: number, name = 'Radius', color = '#2461ae'): DrawingFeature {
  positionSchema.parse(center);
  if (!Number.isFinite(meters) || meters <= 0 || meters > 2000000) throw new Error('Radius must be greater than zero and no more than 2,000 km.');
  const geometry = circle(center, meters / 1000, { steps: 96 }).geometry;
  // Keep longitudes valid when a circle crosses the antimeridian.
  geometry.coordinates.forEach(ring => ring.forEach(p => { p[0] = ((p[0] + 180) % 360 + 360) % 360 - 180; }));
  return newFeature('radius', geometry as DrawingFeature['geometry'], { center, radiusMeters: meters, name, stroke: color, fill: color });
}
export function measurements(feature: DrawingFeature) {
  const g = continuousGeometry(feature.geometry);
  const rings = g.type === 'Polygon' ? g.coordinates : g.type === 'LineString' ? [g.coordinates] : [];
  const segments = rings.flatMap(r => r.slice(1).map((p, i) => distance(r[i], p, { units: 'meters' })));
  return {
    distance: rings.reduce((sum, coordinates) => sum + length({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates } }, { units: 'meters' }), 0),
    area: g.type === 'Polygon' ? area(g) : 0, segments,
    radius: feature.properties.radiusMeters ?? 0,
    diameter: (feature.properties.radiusMeters ?? 0) * 2,
    circumference: 2 * Math.PI * earthRadius * Math.sin((feature.properties.radiusMeters ?? 0) / earthRadius),
  };
}
export function matchingZones(features: DrawingFeature[], position: Position): DrawingFeature[] {
  positionSchema.parse(position);
  return features.filter(f => {
    if (f.properties.hidden || f.geometry.type !== 'Polygon') return false;
    const geometry = continuousGeometry(f.geometry);
    if (geometry.type !== 'Polygon') return false;
    const anchor = geometry.coordinates[0][0][0];
    const adjusted: Position = [position[0] + 360 * Math.round((anchor - position[0]) / 360), position[1]];
    return booleanPointInPolygon(adjusted, geometry);
  });
}
export function coordinatesOf(feature: DrawingFeature): Position[] {
  const g = feature.geometry;
  return g.type === 'Point' ? [g.coordinates] : g.type === 'LineString' ? g.coordinates : g.coordinates.flat();
}
