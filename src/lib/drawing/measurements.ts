import { invalidRing } from './readout';
import { continuousGeometry, measurements, distanceFactors, areaFactors } from './geometry';
import type { DrawingFeature, DrawingProject } from './model';
const display = (n: number) => new Intl.NumberFormat('en', { maximumFractionDigits: 3 }).format(n);
export function measurementSummary(feature: DrawingFeature, project: DrawingProject): string {
  const m = measurements(feature);
  const d = (value: number) => `${display(value / distanceFactors[project.distanceUnit])} ${project.distanceUnit}`;
  const a = (value: number) => `${display(value / areaFactors[project.areaUnit])} ${project.areaUnit.replaceAll('-', ' ')}`;
  if (feature.geometry.type === 'Point') return `${feature.properties.name}: ${feature.geometry.coordinates[1].toFixed(6)}, ${feature.geometry.coordinates[0].toFixed(6)}`;
  if (m.radius) return `Radius: ${d(m.radius)} · Diameter: ${d(m.diameter)} · Circumference: ${d(m.circumference)} · Area: ${a(m.area)}`;
  const g=continuousGeometry(feature.geometry);
  if(g.type==='Polygon'&&(!m.area||g.coordinates.some(invalidRing)))return 'Check crossing or flat edges before using the area.';
  return feature.geometry.type === 'Polygon' ? `Area: ${a(m.area)} · Perimeter: ${d(m.distance)}` : `Total distance: ${d(m.distance)}`;
}
export function segmentSummary(feature: DrawingFeature, project: DrawingProject): string {
  return measurements(feature).segments.map((d, i) => `${i + 1}: ${display(d / distanceFactors[project.distanceUnit])} ${project.distanceUnit}`).join(' · ');
}
