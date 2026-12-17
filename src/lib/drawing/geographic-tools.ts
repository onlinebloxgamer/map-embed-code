import type { Map } from 'maplibre-gl';
import { distanceFactors, matchingZones, radiusFeature } from './geometry';
import { positionSchema, type DrawingProject, type Position } from './model';
import { templateFeatures } from './templates';
import { renderLegend } from './legend';

export function mountGeographicTools(root: HTMLElement, map: Map, state: () => DrawingProject, commit: (project: DrawingProject) => void, pan: () => void, status: (message: string) => void) {
  const el = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>(`#${id}`)!;
  let picking = false;
  function attempt(action: () => void) { try { action(); } catch (error) { status(error instanceof Error ? error.message : 'Check the geographical values.'); } }
  function coordinates(form: HTMLFormElement): Position {
    const data = new FormData(form); return positionSchema.parse([Number(data.get('lng')), Number(data.get('lat'))]);
  }
  function located(center: Position) {
    for (const id of ['draw-radius-form', 'draw-checker-form']) {
      const form = el<HTMLFormElement>(id); (form.elements.namedItem('lat') as HTMLInputElement).value = center[1].toFixed(6); (form.elements.namedItem('lng') as HTMLInputElement).value = center[0].toFixed(6);
    }
    if (state().checker.enabled) check(center);
  }
  function check(center: Position) {
    const project = state();
    if (!project.checker.enabled) { el('draw-checker-result').textContent = 'Checking is disabled.'; return; }
    const matches = matchingZones(project.features, center);
    el('draw-checker-result').textContent = matches.length ? `${matches.length > 1 ? 'Multiple matching service areas. ' : ''}${project.checker.inside}: ${matches.map(f => f.properties.name).join(', ')}` : project.checker.outside;
  }
  el('draw-radius-center').onclick = () => located([map.getCenter().wrap().lng, map.getCenter().lat]);
  el('draw-radius-pick').onclick = () => { picking = true; pan(); status('Click the map to choose the radius center.'); };
  map.on('click', event => { if (!picking) return; picking = false; located([event.lngLat.wrap().lng, event.lngLat.lat]); status('Radius center selected. Enter distances and add circles.'); });
  root.addEventListener('keydown', event => { if (event.key === 'Escape') picking = false; });
  const radiusForm=el<HTMLFormElement>('draw-radius-form');
  const prefs=['custom','radius-stroke','radius-fill','radius-strokeWidth'].map(key=>radiusForm.elements.namedItem(key) as HTMLInputElement);
  for(const input of prefs){
    try{
      const saved=localStorage.getItem('draw.radius.'+input.name);
      if(saved!==null){if(input.type==='checkbox')input.checked=saved==='true';else input.value=saved;}
    }catch{/* Browser storage unavailable. */}
    input.onchange=()=>{try{localStorage.setItem('draw.radius.'+input.name,input.type==='checkbox'?String(input.checked):input.value);}catch{/* Optional preference. */}};
  }
  el('reset-radius-style').onclick=()=>{for(const input of prefs){
    if(input.type==='checkbox')input.checked=false;else input.value=input.defaultValue;
    input.dispatchEvent(new Event('change'));
  }};
  el<HTMLFormElement>('draw-radius-form').onsubmit = event => {
    event.preventDefault(); attempt(() => {
      const form = el<HTMLFormElement>('draw-radius-form'); const data = new FormData(form); const center = coordinates(form);
      const unit = String(data.get('unit')) as keyof typeof distanceFactors;
      const values = String(data.get('radii')).split(',').map(v => Number(v.trim()));
      if (!values.length || values.length > 10 || values.some(v => !Number.isFinite(v) || v <= 0)) throw new Error('Enter one to ten positive radii, separated by commas.');
      const colors = ['#24693e', '#986400', '#ba3a39', '#2461ae', '#7540a0'];
      const features = [...new Set(values)].sort((a, b) => a - b).map((v, i) => radiusFeature(center, v * distanceFactors[unit], `${v} ${unit} radius`, colors[i % colors.length])).reverse();
      if(data.has('custom'))for(const f of features)Object.assign(f.properties,{fill:data.get('radius-fill'),stroke:data.get('radius-stroke'),strokeWidth:Number(data.get('radius-strokeWidth'))});
      const project = state(); commit({ ...project, features: [...project.features, ...features] }); status(`Added ${features.length} radius circles.`);
    });
  };
  for (const [id, key] of [['draw-distance-unit', 'distanceUnit'], ['draw-area-unit', 'areaUnit']] as const) el<HTMLSelectElement>(id).onchange = event => attempt(() => commit({ ...state(), [key]: (event.target as HTMLSelectElement).value }));
  el<HTMLFormElement>('draw-legend-form').onsubmit = event => { event.preventDefault(); attempt(() => { const data = new FormData(el<HTMLFormElement>('draw-legend-form')); commit({ ...state(), legend: { title: String(data.get('title')), show: data.has('show') } }); }); };
  el<HTMLFormElement>('draw-checker-settings').onsubmit = event => { event.preventDefault(); attempt(() => {
    const data = new FormData(el<HTMLFormElement>('draw-checker-settings')); commit({ ...state(), checker: { enabled: data.has('enabled'), inside: String(data.get('inside')), outside: String(data.get('outside')) } }); check(coordinates(el<HTMLFormElement>('draw-checker-form')));
  }); };
  el<HTMLFormElement>('draw-checker-form').onsubmit = event => { event.preventDefault(); attempt(() => check(coordinates(el<HTMLFormElement>('draw-checker-form')))); };
  el<HTMLFormElement>('draw-template-form').onsubmit = event => { event.preventDefault(); attempt(() => {
    const name = String(new FormData(el<HTMLFormElement>('draw-template-form')).get('template'));
    const project = state(); const features = templateFeatures(name, [map.getCenter().wrap().lng, map.getCenter().lat]);
    commit({ ...project, features: [...project.features, ...features] }); status(`Added ${name} example. Edit these illustrative features for your actual location.`);
  }); };
  function refresh() {
    const project = state(); renderLegend(el('draw-legend'), project);
    el<HTMLSelectElement>('draw-distance-unit').value = project.distanceUnit; el<HTMLSelectElement>('draw-area-unit').value = project.areaUnit;
    const legend = el<HTMLFormElement>('draw-legend-form'); (legend.elements.namedItem('title') as HTMLInputElement).value = project.legend.title; (legend.elements.namedItem('show') as HTMLInputElement).checked = project.legend.show;
    const checker = el<HTMLFormElement>('draw-checker-settings'); for (const key of ['inside', 'outside'] as const) (checker.elements.namedItem(key) as HTMLInputElement).value = project.checker[key]; (checker.elements.namedItem('enabled') as HTMLInputElement).checked = project.checker.enabled;
    check(coordinates(el<HTMLFormElement>('draw-checker-form')));
  }
  return { located, refresh };
}
