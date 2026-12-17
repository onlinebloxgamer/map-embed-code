import {markerImage} from './marker';
import type { DrawingProject } from './model';
export function legendEntries(project: DrawingProject) {
  return project.features.filter(f => !f.properties.hidden && f.properties.legend).map(f => ({
    marker:f.properties.pin?f.properties:undefined,id: f.id, name: f.properties.name, description: f.properties.description,
    color: f.geometry.type === 'Polygon' ? f.properties.fill : f.properties.stroke,
    kind: f.geometry.type, style: f.properties.strokeStyle, icon: f.properties.icon,
  }));
}
export function renderLegend(container: HTMLElement, project: DrawingProject) {
  container.replaceChildren(); container.hidden = !project.legend.show;
  if (!project.legend.show) return;
  const title = document.createElement('h3'); title.textContent = project.legend.title; container.append(title);
  const list = document.createElement('ul');
  for (const entry of legendEntries(project)) {
    const item = document.createElement('li'); const swatch = document.createElement('span'); swatch.setAttribute('aria-hidden', 'true'); swatch.className = 'draw-legend-swatch';
    if(entry.marker){swatch.style.height='20px';swatch.append(markerImage(entry.marker,20));}
    else if (entry.kind === 'LineString') swatch.style.borderTop = `3px ${entry.style === 'solid' ? 'solid' : entry.style} ${entry.color}`;
    else { swatch.style.backgroundColor = entry.color; if (entry.kind === 'Point') swatch.style.borderRadius = entry.icon === 'pin' ? '50% 50% 50% 0' : '50%'; }
    const text = document.createElement('span'); text.textContent = `${entry.name}${entry.description ? ` — ${entry.description}` : ''}`; item.append(swatch, text); list.append(item);
  }
  if (!list.children.length) { const empty = document.createElement('li'); empty.textContent = 'Visible features will appear here.'; list.append(empty); }
  container.append(list);
}
