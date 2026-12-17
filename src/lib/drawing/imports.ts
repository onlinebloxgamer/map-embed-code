import { blankProject, featureSchema, LIMITS, newFeature, projectSchema, type DrawingProject } from './model';
import { mapSchema, markerColor } from '../multiple-maps/schema';

export interface ImportPreview { project: DrawingProject; warnings: string[]; sourceCount: number; restoreViewport?: boolean }
const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};

export function markerProject(input: unknown): DrawingProject {
  const map = mapSchema.parse(input); const project = blankProject(); project.title = map.title; project.description = map.description; project.style = map.settings.style;
  project.features = map.markers.map(marker => newFeature('marker', { type: 'Point', coordinates: [marker.lng, marker.lat] }, { name: marker.title, description: [marker.description, marker.address].filter(Boolean).join('\n').slice(0, 1000), stroke: markerColor(marker.color), icon: marker.icon }));
  project.viewport.center = [map.markers[0].lng, map.markers[0].lat]; project.viewport.zoom = map.settings.zoom;
  return projectSchema.parse(project);
}

export function normalizeImport(input: unknown): ImportPreview {
  const data = record(input);
  if (data.format === 'map-embed-drawing') { const project = projectSchema.parse(data); return { project, warnings: [], sourceCount: project.features.length, restoreViewport: true }; }
  const marker = data.markers ? data : record(data.configuration).markers ? data.configuration : undefined;
  if (marker) { const project = markerProject(marker); return { project, warnings: ['Marker map settings were migrated. Clustering and external website links are not drawing properties.'], sourceCount: project.features.length }; }
  if (data.token && data.id) throw new Error('This is a private recovery credential, not a map backup. Open the saved marker map first; do not share this file.');
  const source = data.type === 'FeatureCollection' && Array.isArray(data.features) ? data.features : data.type === 'Feature' ? [data] : undefined;
  if (!source) throw new Error('Expected GeoJSON, a drawing project, or a compatible marker-map configuration.');
  if (source.length > LIMITS.features) throw new Error(`Import contains more than ${LIMITS.features} source features.`);
  const project = blankProject(); const warnings: string[] = [];
  const metadata = record(data.metadata);
  if (typeof metadata.title === 'string') project.title = metadata.title;
  source.forEach((item, i) => {
    const feature = record(item); const geometry = record(feature.geometry); const props = record(feature.properties);
    let parts = [geometry];
    const multi = { MultiPoint: 'Point', MultiLineString: 'LineString', MultiPolygon: 'Polygon' } as Record<string, string>;
    if (multi[String(geometry.type)] && Array.isArray(geometry.coordinates)) {
      parts = geometry.coordinates.map(coordinates => ({ type: multi[String(geometry.type)], coordinates }));
      warnings.push(`Feature ${i + 1}: multipart geometry split into ${parts.length} editable features.`);
    }
    for (const part of parts) {
      if (!['Point', 'LineString', 'Polygon'].includes(String(part.type))) { warnings.push(`Feature ${i + 1}: unsupported ${String(part.type)} geometry skipped.`); continue; }
      try {
        const inferred = part.type === 'Point' ? 'marker' : part.type === 'LineString' ? 'polyline' : 'polygon';
        const properties = { ...props, kind: props.kind ?? inferred, name: props.name ?? props.title ?? `Imported feature ${i + 1}`, description: props.description ?? '',
          stroke: props.stroke ?? props['marker-color'] ?? '#2461ae', strokeWidth: props.strokeWidth ?? props['stroke-width'] ?? 3,
          strokeOpacity: props.strokeOpacity ?? props['stroke-opacity'] ?? 1, fill: props.fill ?? '#2461ae', fillOpacity: props.fillOpacity ?? props['fill-opacity'] ?? .2 };
        let altitude = false;
        const coordinates = JSON.parse(JSON.stringify(part.coordinates), (_key, value) => {
          if (Array.isArray(value) && value.length >= 3 && typeof value[0] === 'number' && typeof value[1] === 'number') { altitude = true; return value.slice(0, 2); } return value;
        });
        const parsed = featureSchema.parse({ type: 'Feature', id: crypto.randomUUID(), geometry: { ...part, coordinates }, properties });
        project.features.push(parsed);
        if (altitude) warnings.push(`Feature ${i + 1}: elevation was omitted from this 2D map.`);
      } catch { warnings.push(`Feature ${i + 1}: invalid coordinates, properties, or geometry complexity; skipped.`); }
    }
  });
  return { project: projectSchema.parse(project), warnings, sourceCount: source.length };
}

export async function readImport(file: File): Promise<ImportPreview> {
  if (file.size > LIMITS.importBytes) throw new Error('Files must be no larger than 2 MiB.');
  const text = await file.text(); const extension = file.name.split('.').at(-1)?.toLowerCase();
  if (extension === 'csv') {
    const { default: Papa } = await import('papaparse');
    const parsed = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: 'greedy', transformHeader: h => h.trim().toLowerCase() });
    if (parsed.errors.length) throw new Error(`CSV could not be read: ${parsed.errors[0].message}`);
    const number = (v?: string) => v && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(v.trim()) ? Number(v) : NaN;
    return normalizeImport({ type: 'FeatureCollection', features: parsed.data.map(row => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [number(row.lng ?? row.lon ?? row.longitude), number(row.lat ?? row.latitude)] }, properties: { name: row.name || row.title || 'Imported location', description: row.description || '', stroke: row.color || '#2461ae' } })) });
  }
  if (extension === 'kml' || extension === 'gpx') {
    if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw new Error('XML document types and entities are not supported.');
    const xml = new DOMParser().parseFromString(text, 'application/xml');
    if (xml.querySelector('parsererror')) throw new Error('This XML file is malformed.');
    if (xml.documentElement.localName.toLowerCase() !== extension) throw new Error(`Expected a ${extension.toUpperCase()} document.`);
    const converter = await import('@tmcw/togeojson');
    const preview = normalizeImport(extension === 'kml' ? converter.kml(xml) : converter.gpx(xml));
    if (xml.getElementsByTagName('NetworkLink').length) preview.warnings.push('KML network links were not fetched.');
    if (extension === 'kml') preview.warnings.push('KML icon images, overlays, altitude and advanced styling may not be supported. Review the imported features.');
    return preview;
  }
  if (!['json', 'geojson'].includes(extension ?? '')) throw new Error('Choose GeoJSON, JSON, KML, GPX or CSV.');
  return normalizeImport(JSON.parse(text));
}

export function mergeImport(current: DrawingProject, incoming: DrawingProject): DrawingProject {
  return projectSchema.parse({ ...current, features: [...current.features, ...incoming.features.map(f => ({ ...f, id: crypto.randomUUID() }))] });
}
