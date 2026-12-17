import { pathHit } from './shape-geometry';
import { widthAt } from './labels';
import { gestures } from './gestures';
import { shapeEditor } from './shape-editor';
import { TerraDraw, TerraDrawFreehandLineStringMode } from 'terra-draw';
import { TerraDrawMapLibreGLAdapter } from 'terra-draw-maplibre-gl-adapter';
import { LngLatBounds, type Map } from 'maplibre-gl';
import type { XY } from './snap';
import { newFeature, type DrawingFeature, type DrawingProject } from './model';
import { DrawingRenderer } from './render';
import { coordinatesOf } from './geometry';

export const TOOL_LABELS = { pan: 'Pan', select: 'Select / edit', freehand: 'Freehand pen', highlighter: 'Highlighter', line: 'Straight line', polyline: 'Polyline', arrow: 'Arrow', polygon: 'Polygon', rectangle: 'Rectangle', circle: 'Circle', marker: 'Marker', text: 'Text', distance: 'Measure distance', area: 'Measure area', eraser: 'Eraser' } as const;
export type DrawingTool = keyof typeof TOOL_LABELS;
export function mountDrawingEngine(map: Map, initial: DrawingProject, actions: {
  changed: (feature: DrawingFeature) => void; selected: (id?: string) => void; deleted: (id: string) => void;
  status: (message: string) => void; live?: (feature: DrawingFeature) => void;
  style: () => DrawingFeature|undefined;
  keep: () => boolean;
  mode?: (tool: DrawingTool) => void;
}) {
  let project = initial;
  let selected: string | undefined;
  let tool: DrawingTool = 'pan';
  let gestureTool: DrawingTool = 'pan';
  let syncing = false;

  let draw: TerraDraw;
  const renderer = new DrawingRenderer(map, select);
  const previewRenderer = new DrawingRenderer(map, undefined, 'preview-');
  let previewing = false;
  const drawing=gestures(map,()=>project,()=>tool,actions.style,f=>{
    actions.changed(f);
    if(!actions.keep())select(f.id);
  },actions.status);
  function hit(q:XY,touch:boolean){
    const t=touch?12:6;
    for(let i=project.features.length-1;i>=0;i--){
      const f=project.features[i],g=f.geometry;
      if(f.properties.hidden||g.type==='Point')continue;
      const tolerance=t+widthAt(f.properties,map.getZoom())/2;
      let inside=false;
      for(const path of g.type==='Polygon'?g.coordinates:[g.coordinates]){
        const result=pathHit(path,p=>map.project(p),q,tolerance);
        if(result==='edge')return f.id;
        if(result==='inside')inside=!inside;
      }
      if(g.type==='Polygon'&&inside)return f.id;
    }
  }
  const shapes=shapeEditor(map,drawing,hit,f=>renderer.move(f),actions.changed,actions.status);
  function init() {
    draw = new TerraDraw({ adapter: new TerraDrawMapLibreGLAdapter({ map, coordinatePrecision: 7 }), idStrategy: { getId: () => crypto.randomUUID(), isValidId: id => typeof id === 'string' && /^[\w-]{1,80}$/.test(id) }, modes: [
      new TerraDrawFreehandLineStringMode({ minDistance: 3 }),
    ] });
    draw.start();
    draw.on('finish', (id) => {
      if (syncing) return;
      const snapshot = draw.getSnapshotFeature(id);
      if (!snapshot) return;
      try {
        if(tool!=='freehand'&&tool!=='highlighter')return;
        const feature=newFeature(tool,snapshot.geometry as DrawingFeature['geometry']);
        drawing.reset();actions.changed(feature);
        queueMicrotask(() => { if (!actions.keep()) select(feature.id); else { refresh(); } });
      } catch (error) { actions.status(error instanceof Error ? error.message : 'Drawing exceeds the map limits.'); queueMicrotask(refresh); }
    });
    draw.on('change', () => {
      if (syncing || !actions.live) return;
      const f = draw.getSnapshot().find(f => !f.properties.selectionPoint && !f.properties.midPoint);
      if (f) { try { const live=newFeature(f.geometry.type === 'Polygon' ? 'polygon' : f.geometry.type === 'Point' ? 'marker' : 'polyline', f.geometry as DrawingFeature['geometry']);
        const pos=coordinatesOf(live).at(-1);
        if(pos&&live.geometry.type!=='Point')drawing.show(live,pos);
        actions.live(live);
      } catch { /* Incomplete geometry has no measurable feature yet. */ } }
    });
    refresh();
  }
  function refresh() {
    if (!draw) return;
    syncing = true;
    if (previewing) { previewRenderer.clear(); previewing = false; }
    draw.setMode('static'); draw.clear();
    const f = project.features.find(f => f.id === selected);
    shapes.sync(f);
    drawing.handlesFor(f);
    renderer.draw(project.features);
    draw.setMode(['freehand','highlighter'].includes(tool)?'freehand-linestring':'static');
    if(drawing.supports()||tool==='select')map.doubleClickZoom.disable();else map.doubleClickZoom.enable();
    syncing = false;
  }
  function select(id?: string) {
    if (id && tool === 'eraser') { actions.deleted(id); return; }
    shapes.cancel();drawing.reset(); selected = id;
    if (id) tool = 'select';
    map.getContainer().dataset.mode = tool;
    actions.mode?.(tool);
    actions.selected(id); refresh();
  }
  function setTool(next: DrawingTool) { shapes.cancel();drawing.reset(); tool = next; map.getContainer().dataset.mode = tool; actions.mode?.(tool); selected = undefined; actions.selected(); drawing.resume(); refresh(); actions.status(next === 'pan' ? 'Pan mode: drag to move the map.' : next === 'select' ? 'Select a feature to move it or edit its vertices.' : `${TOOL_LABELS[next]} mode.`); }
  map.on('zoomend',()=>{if(selected&&project.features.find(f=>f.id===selected)?.properties.scaleZoom!=null)refresh();});
  map.on('mousedown', () => { gestureTool = tool; });
  map.on('touchstart', () => { gestureTool = tool; });
  map.on('click', event => {
    if(drawing.ignoreClick())return;
    if(drawing.supports()){drawing.click(event.point,event.originalEvent.altKey);return;}
    if (!['select','eraser'].includes(tool)||gestureTool!==tool)return;
    const id=hit(event.point,matchMedia("(pointer:coarse)").matches);
    if(!id){if(selected)select();return;}
    if(id===selected)return;
    if (tool === 'eraser') actions.deleted(id); else select(id);
  });
  map.on('style.load', () => { if (draw) draw.stop(); init(); });
  if (map.isStyleLoaded()) init();
  return {
    continueLine(f:DrawingFeature,extend:boolean){
      if(f.properties.locked||f.properties.hidden){actions.status('Show and unlock the line before continuing.');return;}
      setTool(extend?'polyline':'line');drawing.start(f,extend);
    },
    deleteSelection(){if(shapes.editing)shapes.removeVertex();else if(selected)actions.deleted(selected);},
    setTool, select, resetPath(){shapes.cancel();drawing.reset();}, escape(){
      if(['freehand','highlighter'].includes(tool)&&draw?.getSnapshot().length){refresh();drawing.reset();return;}
      if(!drawing.cancel())setTool('pan');
    },
    preview(feature: DrawingFeature) { if (!draw) return; if (!previewing) { syncing = true; draw.setMode('static'); draw.clear(); syncing = false; renderer.draw(project.features.filter(f => f.id !== feature.id)); previewing = true; } previewRenderer.draw([feature]); },
    update(next: DrawingProject) { project = next;
      if(selected&&!project.features.some(f=>f.id===selected)){selected=undefined;actions.selected();}
      drawing.update(); refresh(); },
    fit(id?: string) {
      const points = project.features.filter(f => !f.properties.hidden && (!id || f.id === id)).flatMap(coordinatesOf);
      if (!points.length) return;
      const bounds = new LngLatBounds(points[0], points[0]); points.forEach(p => bounds.extend(p));
      map.fitBounds(bounds, { padding: 50, maxZoom: 17, duration: 0 });
    },
    cancel() { setTool('pan'); },
    destroy() { draw?.stop(); renderer.destroy(); previewRenderer.destroy(); },
  };
}
