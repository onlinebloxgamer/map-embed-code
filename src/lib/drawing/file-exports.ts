import { projectSchema, serializeProject, type DrawingProject } from './model';
export const escapeXml = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');
export function exportData(value: DrawingProject, format: 'geojson' | 'json' | 'kml' | 'gpx') {
  const project = projectSchema.parse(value); const features = project.features.filter(f => !f.properties.hidden);
  const warnings: string[] = [];
  if (format === 'json') return { text: serializeProject(project), mime: 'application/json', warnings };
  if (format === 'geojson') return { text: JSON.stringify({ type: 'FeatureCollection', features, metadata: { application: 'map-embed-drawing', version: 1, title: project.title } }), mime: 'application/geo+json', warnings };
  if (format === 'gpx') {
    if(features.some(f=>f.properties.pin||f.properties.rotation))warnings.push('GPX keeps supported coordinates. Marker artwork, labels and orientation metadata require project JSON.');
    const parts: string[] = [];
    for (const f of [...features].sort((a, b) => Number(a.geometry.type !== 'Point') - Number(b.geometry.type !== 'Point'))) {
      const label = `<name>${escapeXml(f.properties.name)}</name><desc>${escapeXml(f.properties.description)}</desc>`;
      if (f.geometry.type === 'Point' && f.properties.kind !== 'text') { const [lng, lat] = f.geometry.coordinates; parts.push(`<wpt lat="${lat}" lon="${lng}">${label}</wpt>`); }
      else if (f.geometry.type === 'LineString') parts.push(`<trk>${label}<trkseg>${f.geometry.coordinates.map(([lng, lat]) => `<trkpt lat="${lat}" lon="${lng}"/>`).join('')}</trkseg></trk>`);
      else warnings.push(`${f.properties.name}: polygons and text are not GPX tracks or waypoints; omitted.`);
    }
    if (!parts.length) throw new Error('This map has no GPX-compatible markers or lines.');
    return { text: `<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="Map Embed Code" xmlns="http://www.topografix.com/GPX/1/1">${parts.join('')}</gpx>`, mime: 'application/gpx+xml', warnings };
  }
  const coords = (positions: number[][]) => positions.map(p => `${p[0]},${p[1]},0`).join(' ');
  const color = (hex: string, opacity: number) => `${Math.round(opacity * 255).toString(16).padStart(2, '0')}${hex.slice(5, 7)}${hex.slice(3, 5)}${hex.slice(1, 3)}`;
  const placemarks = features.map(f => {
    const p = f.properties; const g = f.geometry;
    const geometry = g.type === 'Point' ? `<Point><coordinates>${coords([g.coordinates])}</coordinates></Point>` : g.type === 'LineString' ? `<LineString><coordinates>${coords(g.coordinates)}</coordinates></LineString>` : `<Polygon>${g.coordinates.map((ring, i) => `<${i ? 'inner' : 'outer'}BoundaryIs><LinearRing><coordinates>${coords(ring)}</coordinates></LinearRing></${i ? 'inner' : 'outer'}BoundaryIs>`).join('')}</Polygon>`;
    return `<Placemark><name>${escapeXml(p.kind === 'text' ? p.text || p.name : p.name)}</name><description>${escapeXml(p.description)}</description><Style><LineStyle><color>${color(p.stroke, p.strokeOpacity)}</color><width>${p.strokeWidth}</width></LineStyle><PolyStyle><color>${color(p.fill, p.fillOpacity)}</color></PolyStyle><IconStyle><color>${color(p.stroke, 1)}</color></IconStyle></Style>${geometry}</Placemark>`;
  });
  warnings.push('KML preserves basic colors and geometry. Dashes, arrowheads, text backgrounds, marker shapes and editor metadata are not preserved.');
  return { text: `<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${escapeXml(project.title)}</name>${placemarks.join('')}</Document></kml>`, mime: 'application/vnd.google-earth.kml+xml', warnings };
}
export { download } from './download';
