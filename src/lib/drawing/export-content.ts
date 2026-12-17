import type { DrawingFeature as Feature, DrawingProject as Project, Position } from './model';
import { describe } from './readout';
import { coordinatesOf } from './geometry';
import { letters } from './marker';

export type Settings = Record<string, string>;
export interface Entry {
  feature: Feature;
  text: string;
  count: number;
}
export function legendRows(features: Feature[], o: Settings, order: string[]) {
  const rows = new Map<string, Entry>();
  for (const f of [...features].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))) {
    const p = f.properties;
    if (p.hidden || (o.mode === 'custom' ? !o['key' + f.id] : !p.legend)) continue;
    const name = (o.mode === 'custom' ? o['label' + f.id] : p.name)?.trim() || p.kind;
    const style = [p.kind, p.stroke, p.strokeOpacity, p.group, p.description, name];
    const visual =
      f.geometry.type === 'Point'
        ? p.kind === 'text'
          ? [p.text, p.textColor, p.background, p.backgroundOpacity, p.fontSize, p.align, p.rotation]
          : [p.pin, p.size, p.icon, p.rotation, p.icon === 'number' && !p.pin ? f.id : null]
        : [
            p.strokeStyle,
            p.strokeWidth,
            p.scaleZoom,
            p.arrows,
            ...(f.geometry.type === 'Polygon' ? [p.fill, p.fillOpacity] : []),
          ];
    const key = o.mode === 'group' ? JSON.stringify([style, visual]) : f.id;
    const row = rows.get(key);
    if (row) row.count++;
    else rows.set(key, { feature: f, text: name, count: 1 });
  }
  return Array.from(rows.values(), (row) => {
    const p = row.feature.properties;
    if (row.count > 1 && o.Counts) {
      if (row.text.toLowerCase() === p.kind) row.text += 's';
      row.text += ' (' + row.count + ')';
    }
    if (o.Descriptions && p.description) row.text += ' — ' + p.description;
    return row;
  });
}

export function contents(project: Project, o: Settings, selected?: string) {
  const features = project.features.filter(
    (f) =>
      !f.properties.hidden &&
      o['show' + f.id] &&
      (o.coverage !== 'selected' || selected === f.id) &&
      (f.properties.kind === 'text' ? o.annotations : f.properties.kind === 'marker' ? o.markers : o.draw),
  );
  if (!features.length && (!o.base || o.coverage !== 'current'))
    throw Error('Include a visible drawing or choose the current view with a basemap.');
  const items: { position: Position; text: string; feature: Feature }[] = [];
  const details: Entry[] = [];
  for (const f of features) {
    const p = f.properties;
    if (p.pin && o.captions !== 'inherit') p.pin.visible = o.captions === 'show';
    if (!o['info' + f.id]) continue;
    const path = coordinatesOf(f);
    const position =
      p.center ??
      (f.geometry.type === 'Point'
        ? f.geometry.coordinates
        : ([0, 1].map((i) => path.reduce((sum, c) => sum + c[i], 0) / path.length) as Position));
    const parts: string[] = [];
    if (o.names && p.name) parts.push(p.name);
    if (o.notes && p.description) parts.push(p.description);
    if (o.coords) parts.push(position[1].toFixed(5) + ', ' + position[0].toFixed(5));
    if (o.numbers && p.pin && ['number', 'letter'].includes(p.pin.type))
      parts.push(p.pin.type === 'letter' ? letters(p.pin.value) : String(p.pin.value));
    if (f.geometry.type !== 'Point') {
      const { fields, segments } = describe(f, project);
      const keys: Record<string, string> = p.radiusMeters
        ? { radius: 'Radius', diameter: 'Diameter', circleArea: 'Area', circumference: 'Circumference' }
        : p.kind === 'rectangle'
          ? { rectWidth: 'Width', rectHeight: 'Height', rectArea: 'Area', rectPerimeter: 'Perimeter' }
          : f.geometry.type === 'Polygon'
            ? { area: 'Area', perimeter: 'Perimeter' }
            : p.kind === 'line' || p.kind === 'arrow'
              ? { line: 'Total' }
              : { total: 'Total' };
      fields.Width = segments[0];
      fields.Height = segments[1];
      for (const [key, label] of Object.entries(keys))
        if (o[key] && fields[label]) parts.push(label + ' ' + fields[label]);
      if ((f.geometry.type === 'LineString' && o.segments && keys.total) || (keys.area && o.edges)) {
        segments.forEach((text, i) => {
          if (o.placement === 'section') parts.push(i + 1 + '. ' + text);
          else if (path[i + 1])
            items.push({
              feature: f,
              text,
              position: [(path[i][0] + path[i + 1][0]) / 2, (path[i][1] + path[i + 1][1]) / 2],
            });
        });
      }
    }
    if (parts.length || (o.symbols && p.pin)) {
      const text = parts.join(' · ');
      if (o.placement === 'section') details.push({ feature: f, text, count: 1 });
      else items.push({ feature: f, position, text });
    }
  }
  return { features, items, details };
}
