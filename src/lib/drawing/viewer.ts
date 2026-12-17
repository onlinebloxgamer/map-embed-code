import {labelOverlay} from './labels';
import { projectSchema, positionSchema } from './model';
import { createDrawingMap } from './map';
import { DrawingRenderer } from './render';
import { renderLegend } from './legend';
import { coordinatesOf, matchingZones } from './geometry';
import { LngLatBounds } from 'maplibre-gl';
const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id)! as T;
try {
  const payload = JSON.parse(el('drawing-data').textContent ?? 'null');
  if (!payload) throw new Error('This drawing is unavailable. Check the public link.');
  const project = projectSchema.parse(payload.configuration); const query = new URLSearchParams(location.search);
  const embedded = location.pathname.startsWith('/drawing-embed/'); document.body.dataset.embedded = String(embedded);
  const navigation = query.get('navigation') !== '0'; const zoom = Number(query.get('zoom'));
  if (query.has('zoom') && Number.isFinite(zoom) && zoom >= 0 && zoom <= 20) project.viewport.zoom = zoom;
  if (query.get('legend') === '0') project.legend.show = false;
  document.title = project.title; el('drawing-title').textContent = project.title; el('drawing-description').textContent = project.description; el('drawing-summary').hidden = embedded;
  const map = createDrawingMap(el('drawing-view-map'), project, false, navigation);
  labelOverlay(map)(project.features,project);
  const renderer = new DrawingRenderer(map);
  map.on('style.load', () => renderer.draw(project.features));
  map.on('load', () => { el('drawing-view-status').hidden = true; });
  map.on('error', () => { el('drawing-view-status').hidden = false; el('drawing-view-status').textContent = 'Some map tiles could not load. The feature list remains available.'; });
  renderLegend(el('drawing-view-legend'), project);
  for (const feature of project.features.filter(f => !f.properties.hidden)) {
    const item = document.createElement('li'); const button = document.createElement('button'); button.type = 'button'; button.textContent = `${feature.properties.name}${feature.properties.description ? ` — ${feature.properties.description}` : ''}`;
    button.onclick = () => { const points = coordinatesOf(feature); const bounds = new LngLatBounds(points[0], points[0]); points.forEach(p => bounds.extend(p)); map.fitBounds(bounds, { padding: 40, maxZoom: 17, duration: 0 }); }; item.append(button); el('drawing-view-list').append(item);
  }
  const checker = el<HTMLFormElement>('drawing-view-checker'); checker.hidden = !project.checker.enabled;
  checker.onsubmit = event => {
    event.preventDefault();
    try { const data = new FormData(checker); const point = positionSchema.parse([Number(data.get('lng')), Number(data.get('lat'))]); const zones = matchingZones(project.features, point);
      el('drawing-view-result').textContent = zones.length ? `${zones.length > 1 ? 'Multiple matching service areas. ' : ''}${project.checker.inside}: ${zones.map(f => f.properties.name).join(', ')}` : project.checker.outside;
    } catch { el('drawing-view-result').textContent = 'Enter valid latitude and longitude.'; }
  };
  const resize = new ResizeObserver(() => map.resize()); resize.observe(el('drawing-view-map'));
} catch (error) { el('drawing-view-status').textContent = error instanceof Error ? error.message : 'This drawing is unavailable.'; }
