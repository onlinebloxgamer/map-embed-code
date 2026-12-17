import {decorate,pointed} from './marker';
import {widthAt} from './labels';
import { type ExpressionSpecification, Marker, Popup, type Map, type GeoJSONSource } from 'maplibre-gl';
import type { DrawingFeature, Position } from './model';
import { continuousGeometry } from './geometry';

/** One source per object preserves explicit feature stacking, including mixed geometries. */
export class DrawingRenderer {
  private ids: string[] = [];
  private pins: Marker[] = [];
  private popup?: Popup;
  private shapes = new globalThis.Map<string, string>();
  private arrows: { id:string; start:boolean; marker: Marker; tip: Position; tail: Position }[] = [];
  private orientArrows = () => {
    for (const { marker, tip, tail } of this.arrows) {
      const a = this.map.project(tip); const b = this.map.project(tail);
      marker.setRotation(Math.atan2(a.y - b.y, a.x - b.x) * 180 / Math.PI);
    }
  };
  constructor(private map: Map, private select?: (id: string) => void, private prefix = 'drawing-') { map.on('move', this.orientArrows); }
  // Update only the feature that owns this pointer gesture.
  move(f:DrawingFeature){
    if(f.geometry.type==='Point'){
      const pin=this.pins.find(m=>m.getElement().dataset.objectId===f.id);
      if(pin){
        const p=f.properties,el=pin.getElement();
        pin.setLngLat(f.geometry.coordinates).setRotation(pointed(p)?0:p.rotation);
        if(p.kind==='text')el.style.fontSize=p.fontSize+'px';
        else if(p.pin){
          const img=el.querySelector('img')!;
          img.width=img.height=p.size;el.style.width=el.style.height=p.size+'px';
        }
      }
      return;
    }
    const id=this.prefix+f.id;
    this.shapes.delete(id);
    this.map.getSource<GeoJSONSource>(id)?.setData({...f,geometry:continuousGeometry(f.geometry)});
    if(f.geometry.type==='LineString'){
      const c=f.geometry.coordinates;
      for(const a of this.arrows)if(a.id===f.id){
        a.tip=c.at(a.start?0:-1)!;a.tail=c.at(a.start?1:-2)!;a.marker.setLngLat(a.tip);
      }
      this.orientArrows();
    }
  }
  clear() {
    this.popup?.remove(); this.popup = undefined;
    this.pins.forEach(p => p.remove()); this.pins = [];
    for (const id of this.ids) {
      for (const suffix of ['-fill', '-line']) if (this.map.getLayer(id + suffix)) this.map.removeLayer(id + suffix);
      if (this.map.getSource(id)) this.map.removeSource(id);
    }
    this.ids = []; this.shapes.clear(); this.arrows = [];
  }
  draw(features: DrawingFeature[], editing?: string) {
    this.popup?.remove(); this.popup = undefined;
    this.pins.forEach(p => p.remove()); this.pins = []; this.arrows = [];
    const nextIds = features.filter(f => !f.properties.hidden && f.geometry.type !== 'Point' && f.id !== editing).map(f => `${this.prefix}${f.id}`);
    for (const id of this.ids.filter(id => !nextIds.includes(id))) {
      for (const suffix of ['-fill', '-line']) if (this.map.getLayer(id + suffix)) this.map.removeLayer(id + suffix);
      if (this.map.getSource(id)) this.map.removeSource(id);
      this.shapes.delete(id);
    }
    const reordered = this.ids.join() !== nextIds.join(); this.ids = nextIds;
    for (const f of features) {
      if (f.properties.hidden) continue;
      const p = f.properties;
      const id = `${this.prefix}${f.id}`;
      if (f.geometry.type !== 'Point' && f.id !== editing) {
        const width: number|ExpressionSpecification = p.scaleZoom==null ? p.strokeWidth :
          ['interpolate',['exponential',2],['zoom'],0,widthAt(p,0),...Array.from({length:20},(_,i)=>[i+1,widthAt(p,i+1)]).flat()];
        const signature = JSON.stringify(f);
        const dash = p.strokeStyle === 'dashed' ? [3, 2] : p.strokeStyle === 'dotted' ? [0.5, 2] : [1, 0];
        if (!this.map.getSource(id)) {
          this.map.addSource(id, { type: 'geojson', data: { ...f, geometry: continuousGeometry(f.geometry) } });
          if (f.geometry.type === 'Polygon') this.map.addLayer({ id: id + '-fill', type: 'fill', source: id, paint: { 'fill-color': p.fill, 'fill-opacity': p.fillOpacity } });
          this.map.addLayer({ id: id + '-line', type: 'line', source: id, paint: { 'line-color': p.stroke, 'line-width': width, 'line-opacity': p.strokeOpacity, 'line-dasharray': dash } });
        } else if (this.shapes.get(id) !== signature) {
          this.map.getSource<GeoJSONSource>(id)!.setData({ ...f, geometry: continuousGeometry(f.geometry) });
          if (f.geometry.type === 'Polygon' && !this.map.getLayer(id + '-fill')) this.map.addLayer({ id: id + '-fill', type: 'fill', source: id }, id + '-line');
          if (f.geometry.type !== 'Polygon' && this.map.getLayer(id + '-fill')) this.map.removeLayer(id + '-fill');
          if (this.map.getLayer(id + '-fill')) { this.map.setPaintProperty(id + '-fill', 'fill-color', p.fill); this.map.setPaintProperty(id + '-fill', 'fill-opacity', p.fillOpacity); }
          this.map.setPaintProperty(id + '-line', 'line-color', p.stroke);
          this.map.setPaintProperty(id + '-line', 'line-width', width);
          this.map.setPaintProperty(id + '-line', 'line-opacity', p.strokeOpacity);
          this.map.setPaintProperty(id + '-line', 'line-dasharray', dash);
        }
        this.shapes.set(id, signature);
        if (reordered) { if (this.map.getLayer(id + '-fill')) this.map.moveLayer(id + '-fill'); this.map.moveLayer(id + '-line'); }
      } else if (f.geometry.type === 'Point') {
        const button = document.createElement('button'); button.type = 'button'; button.className = 'draw-map-label'; button.dataset.objectId=f.id;
        button.setAttribute('aria-label', `${this.select ? 'Select' : 'Details for'} ${p.name}`);
        if(p.pin){button.dataset.presentation=p.pin.type;decorate(button,p);}
        else {
        button.textContent = p.kind === 'text' ? p.text || p.name : p.icon === 'number' ? String(features.indexOf(f) + 1) : p.icon === 'pin' ? '●' : '○';
        Object.assign(button.style, p.kind === 'text' ? { fontSize: `${p.fontSize}px`, color: p.textColor, backgroundColor: `${p.background}${Math.round(p.backgroundOpacity * 255).toString(16).padStart(2, '0')}`, textAlign: p.align } : { fontSize: `${p.size}px`, color: p.stroke, background: 'white', borderRadius: '50%' });
        }
        const content = document.createElement('div'); const title = document.createElement('strong'); title.textContent = p.name;
        const description = document.createElement('p'); description.textContent = p.description; content.append(title, description);
        const coordinates = f.geometry.coordinates;
        button.addEventListener('click', event => {
          event.stopPropagation(); if(this.select){this.select(f.id);return;} this.popup?.remove();
          this.popup = new Popup().setLngLat(coordinates).setDOMContent(content).addTo(this.map);
        });
        this.pins.push(new Marker({ element:button,anchor:pointed(p)?'bottom':'center',subpixelPositioning:true,rotation:pointed(p)?0:p.rotation,rotationAlignment:p.mapAligned&&!pointed(p)?'map':'viewport' }).setLngLat(coordinates).addTo(this.map));
      }
      if (f.geometry.type === 'LineString' && p.arrows !== 'none') {
        const c = f.geometry.coordinates;
        for (const start of p.arrows === 'both' ? [true, false] : [p.arrows === 'start']) {
          const point = start ? c[0] : c.at(-1)!; const previous = start ? c[1] : c.at(-2)!;
          const tip = this.map.project(point); const tail = this.map.project(previous);
          const el = document.createElement('span'); el.textContent = '➤'; el.setAttribute('aria-hidden', 'true'); el.style.pointerEvents = 'none'; el.style.color = p.stroke; el.style.fontSize = `${Math.max(18, p.strokeWidth * 4)}px`;
          el.style.opacity = String(p.strokeOpacity);
          const marker = new Marker({ element: el, rotation: Math.atan2(tip.y - tail.y, tip.x - tail.x) * 180 / Math.PI, rotationAlignment: 'viewport' }).setLngLat(point).addTo(this.map);
          this.pins.push(marker); this.arrows.push({ id:f.id,start,marker, tip: point, tail: previous });
        }
      }
    }
  }
  destroy() { this.map.off('move', this.orientArrows); this.clear(); }
}
