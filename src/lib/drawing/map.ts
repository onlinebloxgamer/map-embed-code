import { Map, NavigationControl, FullscreenControl, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { STYLES } from '../multiple-maps/schema';
import type { DrawingProject } from './model';

setWorkerUrl(workerUrl);
export const ATTRIBUTION = '© OpenStreetMap contributors · © OpenMapTiles · OpenFreeMap';
export const styleUrl = (style: DrawingProject['style']) => `https://tiles.openfreemap.org/styles/${STYLES[style]}`;
export function createDrawingMap(container: HTMLElement, project: DrawingProject, exportMode = false, navigation = true, base = true, pixelRatio?: number) {
  const map = new Map({ container, style: base ? styleUrl(project.style) : { version: 8, sources: {}, layers: [] }, ...project.viewport, minZoom: 0, maxZoom: exportMode ? 24 : 20, maxPitch: 60,
    canvasContextAttributes: { preserveDrawingBuffer: exportMode },
    ...(exportMode ? { pixelRatio, interactive: false, fadeDuration: 0 } : {}),
    attributionControl: { customAttribution: '<a href="https://openfreemap.org/">OpenFreeMap</a> · <a href="https://openmaptiles.org/">© OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>' },
  });
  if (!exportMode && navigation) { map.addControl(new NavigationControl(), 'top-right'); if (!container.closest('#drawing-editor')) map.addControl(new FullscreenControl({ container }), 'top-right'); }
  if (!navigation) { map.dragPan.disable(); map.scrollZoom.disable(); map.doubleClickZoom.disable(); map.boxZoom.disable(); map.keyboard.disable(); map.touchZoomRotate.disable(); map.dragRotate.disable(); }
  return map;
}
