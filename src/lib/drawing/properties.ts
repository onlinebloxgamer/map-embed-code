import { markerControls,pinFromForm } from './marker-controls';
import { rectangular } from './shape-geometry';
import { featureSchema, type DrawingFeature } from './model';
import { radiusFeature, distanceFactors } from './geometry';

type Field = { key: keyof DrawingFeature['properties']; label: string; type?: 'text' | 'number' | 'color' | 'textarea'; min?: number; max?: number; options?: string[] };
const fields: Field[] = [
  { key: 'name', label: 'Name', max: 120 }, { key: 'description', label: 'Description', type: 'textarea', max: 1000 }, { key: 'group', label: 'Group', max: 80 },
  { key: 'stroke', label: 'Stroke / marker color (hex)' }, { key: 'strokeWidth', label: 'Stroke width', type: 'number', min: 1, max: 30 },
  { key: 'strokeOpacity', label: 'Stroke opacity', type: 'number', min: 0, max: 1 }, { key: 'strokeStyle', label: 'Stroke style', options: ['solid', 'dashed', 'dotted'] },
  { key: 'fill', label: 'Fill color (hex)' }, { key: 'fillOpacity', label: 'Fill opacity', type: 'number', min: 0, max: 1 },
  { key: 'arrows', label: 'Arrowheads', options: ['none', 'start', 'end', 'both'] },
  { key: 'text', label: 'Text', type: 'textarea', max: 500 }, { key: 'fontSize', label: 'Font size', type: 'number', min: 10, max: 96 },
  { key: 'textColor', label: 'Text color (hex)' }, { key: 'background', label: 'Text background (hex)' }, { key: 'backgroundOpacity', label: 'Background opacity', type: 'number', min: 0, max: 1 },
  { key: 'align', label: 'Text alignment', options: ['left', 'center', 'right'] }, { key: 'rotation', label: 'Rotation (degrees)', type: 'number', min: -180, max: 180 },
  { key: 'icon', label: 'Marker icon', options: ['pin', 'circle', 'number'] }, { key: 'size', label: 'Marker size', type: 'number', min: 8, max: 64 },
  { key: 'radiusMeters', label: 'Radius (meters)', type: 'number', min: 0.01, max: 2000000 },
];
function applicable(key: Field['key'], feature: DrawingFeature) {
  if(feature.properties.kind==='marker'&&feature.properties.pin&&['fontSize','textColor','background','strokeOpacity'].includes(key))return true;
  if (['name', 'description', 'group'].includes(key)) return true;
  if (['text', 'fontSize', 'textColor', 'background', 'backgroundOpacity', 'align', 'rotation'].includes(key)) return feature.properties.kind === 'text';
  if (['icon', 'size'].includes(key)) return feature.properties.kind === 'marker';
  if (key === 'radiusMeters') return Boolean(feature.properties.radiusMeters);
  if (['fill', 'fillOpacity'].includes(key)) return feature.geometry.type === 'Polygon';
  if (key === 'arrows') return feature.geometry.type === 'LineString';
  return key === 'stroke' ? feature.properties.kind !== 'text' : feature.geometry.type !== 'Point';
}
const palette = ['#2461ae','#24693e','#e0ad00','#ba3a39','#7540a0','#171717','#0070f3','#22a699','#f97316','#ec4899','#8b5cf6','#ffffff'];
const colors = ['stroke','fill','textColor','background'];
export function showProperties(container: HTMLElement, feature: DrawingFeature, defaults = false) {
  const openSections = container.dataset.featureId === feature.id ? [...container.querySelectorAll<HTMLDetailsElement>('details[open]')].map(d => d.querySelector('summary')?.getAttribute('aria-label') ?? d.querySelector('summary')?.textContent) : [];
  container.dataset.featureId = feature.id;
  container.replaceChildren();
  const sections = new Map<string, HTMLElement>();
  const section = (name: string) => {
    if (sections.has(name)) return sections.get(name)!;
    const node = document.createElement(name === 'Feature details' ? 'details' : 'fieldset');
    node.className = name === 'Feature details' ? 'draw-advanced' : 'draw-property-section';
    const heading = document.createElement(name === 'Feature details' ? 'summary' : 'legend'); heading.textContent = name; node.append(heading); container.append(node); sections.set(name,node); return node;
  };
  if(feature.properties.kind==='marker'){
    if(feature.properties.pin)markerControls(container,feature.properties,defaults);
    else{
      const upgrade=document.createElement('button');upgrade.type='button';upgrade.disabled=feature.properties.locked;
      upgrade.textContent='Convert legacy marker to pin';upgrade.onclick=()=>container.dispatchEvent(new Event('upgrade-pin',{bubbles:true}));container.append(upgrade);
    }
  }
  const editable = fields.filter(f => !(f.key==='icon'&&feature.properties.pin)&&!(f.key==='rotation'&&!defaults) && applicable(f.key, feature) && (!defaults || !['name','description','group','radiusMeters'].includes(f.key)));
  const order = (key: string) => ['fill','fillOpacity'].includes(key) ? 0 : ['name','description','group'].includes(key) ? 4 : 1;
  editable.sort((a,b) => order(a.key) - order(b.key));
  for (const field of editable) {
    const group = ['name','description','group'].includes(field.key) ? 'Feature details' : ['fill','fillOpacity'].includes(field.key) ? 'Fill' : feature.properties.kind === 'text' ? 'Text' : feature.properties.kind === 'marker' ? 'Marker' : field.key === 'radiusMeters' ? 'Radius' : 'Outline';
    const parent = section(group);
    const value = String(feature.properties[field.key]);
    if(feature.properties.pin&&colors.includes(field.key)){
      const hint=document.createElement('span');hint.textContent=field.key==='stroke'?'Marker color':field.key==='background'?'Label background':'Label color';hint.dataset.hint=field.key;parent.append(hint);
    }
    const id = `draw-property-${field.key}`;
    const label = document.createElement('label'); label.textContent = field.label; label.htmlFor = id;
    const input = field.options ? document.createElement('select') : field.type === 'textarea' ? document.createElement('textarea') : document.createElement('input');
    input.id = id; input.name = field.key; input.disabled = feature.properties.locked;
    if (input instanceof HTMLSelectElement) for (const option of field.options!) { const el = document.createElement('option'); el.value = option; el.textContent = option; input.append(el); }
    if (input instanceof HTMLInputElement) { input.type = field.type === 'number' ? 'number' : 'text'; input.autocomplete = 'off'; if (field.type === 'number') { input.min = String(field.min); input.max = String(field.max); input.step = 'any'; } else if (field.max) input.maxLength = field.max; }
    if (input instanceof HTMLTextAreaElement) input.maxLength = field.max ?? 1000;
    input.value = value;
    if (colors.includes(field.key)) {
      const details = document.createElement('details'); details.className = 'draw-color';
      const summary = document.createElement('summary'); summary.setAttribute('aria-label',field.label);
      const swatch = document.createElement('span'); swatch.className = 'draw-color-swatch'; swatch.style.backgroundColor = value;
      const hex = document.createElement('span'); hex.textContent = value.toUpperCase(); summary.append(swatch,hex); details.append(summary);
      const choices = document.createElement('div'); choices.className = 'draw-palette';
      const custom = document.createElement('div'); custom.className = 'draw-color-custom';
      const native = document.createElement('input'); native.type = 'color'; native.value = value; native.disabled = feature.properties.locked; native.setAttribute('aria-label',`Choose ${field.label}`);
      const sync = () => { const valid = /^#[\da-f]{6}$/i.test(input.value); (input as HTMLInputElement).setCustomValidity(valid ? '' : 'Enter a six-digit hex color, such as #2461ae.'); if (!valid) return; swatch.style.backgroundColor = input.value; hex.textContent = input.value.toUpperCase(); native.value = input.value; choices.querySelectorAll<HTMLButtonElement>('button').forEach(b => b.setAttribute('aria-pressed',String(b.dataset.color === input.value.toLowerCase()))); };
      for (const color of palette) { const button = document.createElement('button'); button.type = 'button'; button.disabled = feature.properties.locked; button.dataset.color = color; button.setAttribute('aria-label',`${field.label} ${color}`); const dot = document.createElement('span'); dot.className = 'draw-color-swatch'; dot.style.backgroundColor = color; button.append(dot); button.onclick = () => { input.value = color; sync(); input.dispatchEvent(new Event('input',{bubbles:true})); input.dispatchEvent(new Event('change',{bubbles:true})); }; choices.append(button); }
      input.addEventListener('input',sync); native.oninput = () => { input.value = native.value; sync(); input.dispatchEvent(new Event('input',{bubbles:true})); }; native.onchange = () => input.dispatchEvent(new Event('change',{bubbles:true}));
      input.setAttribute('aria-label',field.label); custom.append(input,native); details.append(choices,custom); parent.append(details); sync(); continue;
    }
    if (field.type === 'number' && field.key !== 'radiusMeters') {
      const opacity = field.key.endsWith('Opacity'); const scale = opacity ? 100 : 1;
      const numeric = input as HTMLInputElement; numeric.value = String(Number(value) * scale); numeric.min = String(field.min! * scale); numeric.max = String(field.max! * scale); numeric.step = '1'; numeric.dataset.scale = String(scale);
      const row = document.createElement('div'); row.className = 'draw-slider-row';
      const box = document.createElement('div'); box.className = 'draw-number'; const unit = document.createElement('span'); unit.textContent = opacity ? '%' : field.key === 'rotation' ? '°' : 'px'; box.append(numeric,unit); row.append(label,box);
      const range = document.createElement('input'); range.type = 'range'; range.min = numeric.min; range.max = numeric.max; range.step = '1'; range.value = numeric.value; range.disabled = feature.properties.locked; range.setAttribute('aria-label',`${field.label} slider`);
      const update = () => { range.value = numeric.value; range.style.setProperty('--range',`${(Number(range.value)-Number(range.min))/(Number(range.max)-Number(range.min))*100}%`); range.setAttribute('aria-valuetext',`${numeric.value}${unit.textContent}`); };
      numeric.addEventListener('input',update); range.oninput = () => { numeric.value = range.value; update(); }; range.onchange = () => numeric.dispatchEvent(new Event('change',{bubbles:true})); update(); parent.append(row,range); continue;
    }
    if (field.options && ['strokeStyle','arrows','align'].includes(field.key)) {
      const group = document.createElement('div'); group.className = 'draw-segments'; group.setAttribute('role','group'); group.setAttribute('aria-label',field.label);
      input.hidden = true;
      for (const option of field.options) { const button = document.createElement('button'); button.type = 'button'; button.textContent = option; button.disabled = feature.properties.locked; button.setAttribute('aria-pressed',String(option === value)); button.onclick = () => { input.value = option; group.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed',String(b === button))); input.dispatchEvent(new Event('input',{bubbles:true})); input.dispatchEvent(new Event('change',{bubbles:true})); }; group.append(button); }
      parent.append(label,input,group); continue;
    }
    label.append(input); parent.append(label);
  }
  if (feature.properties.radiusMeters && !defaults) {
    const unitLabel = document.createElement('label'); unitLabel.textContent = 'Radius units';
    const units = document.createElement('select'); units.name = 'radiusUnit'; units.disabled = feature.properties.locked;
    for (const unit of Object.keys(distanceFactors)) { const option = document.createElement('option'); option.value = unit; option.textContent = unit; units.append(option); }
    let previous: keyof typeof distanceFactors = 'meters';
    const radius = container.querySelector<HTMLInputElement>('[name=radiusMeters]')!;
    units.onchange = () => { const unit = units.value as keyof typeof distanceFactors; radius.value = String(Number(radius.value) * distanceFactors[previous] / distanceFactors[unit]); radius.min = String(.01 / distanceFactors[unit]); radius.max = String(2000000 / distanceFactors[unit]); previous = unit; };
    unitLabel.append(units); section('Radius').append(unitLabel);
  }
  if(feature.geometry.type!=='Point'){
    const controls=section('Map display');
    function toggle(key:string,text:string,on:boolean){
      const label=document.createElement('label');label.className='draw-check';label.textContent=text;
      const input=document.createElement('input');input.type='checkbox';input.setAttribute('role','switch');
      input.name=key;input.checked=on;input.disabled=feature.properties.locked;
      label.append(input);controls.append(label);
    }
    toggle('fixedWidth','Keep width on zoom',feature.properties.scaleZoom==null);
    const choices=feature.properties.radiusMeters?['Radius','Diameter','Area','Circumference','Center']:feature.geometry.type==='LineString'?['Total','Segments']:['Area','Perimeter','Segments',...(feature.properties.kind==='rectangle'?['Dimensions']:[])];
    for(const key of choices)toggle('label'+key,'Show '+(key==='Total'?'total distance':key==='Segments'?'segment distances':key==='Center'?'center point':key.toLowerCase()+' label'),!!feature.properties.labels?.some(k=>k===key));
  }
  if (!defaults) {
    const advanced = section('Feature details');
    const label = document.createElement('label'); label.textContent = feature.properties.center ? 'Center coordinates [longitude, latitude]' : 'Geometry coordinates (GeoJSON order: longitude, latitude)';
    const input = document.createElement('textarea'); input.name = 'coordinates'; input.spellcheck = false; input.value = JSON.stringify(feature.properties.center ?? feature.geometry.coordinates); input.disabled = feature.properties.locked; label.append(input); advanced.append(label);
    const legendLabel = document.createElement('label'); legendLabel.className = 'draw-check'; legendLabel.textContent = 'Include in legend';
    const legend = document.createElement('input'); legend.type = 'checkbox'; legend.setAttribute('role','switch'); legend.name = 'legend'; legend.checked = feature.properties.legend; legend.disabled = feature.properties.locked; legendLabel.append(legend); advanced.append(legendLabel);
  }
  container.querySelectorAll<HTMLDetailsElement>('details').forEach(d => { const summary = d.querySelector('summary'); if (openSections.includes(summary?.getAttribute('aria-label') ?? summary?.textContent)) d.open = true; });
}
/** Convert display percentages back to schema fractions, leaving non-UI callers unchanged. */
export function propertyValues(form: HTMLFormElement) {
  const data = new FormData(form);
  form.querySelectorAll<HTMLInputElement>('[data-scale]').forEach(input => { if (!input.disabled) data.set(input.name,String(Number(input.value)/Number(input.dataset.scale))); });
  return data;
}
export function applyProperties(feature: DrawingFeature, data: FormData): DrawingFeature {
  const next = structuredClone(feature);
  if(data.has('pin-type')){
    next.properties.pin=pinFromForm(data);
    if(['classic','letter','symbol','number','dot'].includes(next.properties.pin.type)){
      next.properties.rotation=0;delete next.properties.mapAligned;
    }
  }
  const props = next.properties as Record<string, unknown>;
  // Full property forms include coordinates; sparse programmatic patches preserve legend settings.
  if (data.has('coordinates')) props.legend = data.has('legend');
  for (const field of fields.filter(f => applicable(f.key, feature))) if (data.has(field.key)) props[field.key] = field.type === 'number' ? Number(data.get(field.key)) : String(data.get(field.key));
  if (data.has('radiusMeters')) {
    const unit = String(data.get('radiusUnit') ?? 'meters');
    if (!Object.hasOwn(distanceFactors, unit)) throw new Error('Choose a valid radius unit.');
    next.properties.radiusMeters = Number(data.get('radiusMeters')) * distanceFactors[unit as keyof typeof distanceFactors];
  }
  if (data.has('coordinates')) {
    const coordinates = JSON.parse(String(data.get('coordinates')));
    if (next.properties.center && next.properties.radiusMeters) {
      const circle = radiusFeature(coordinates, next.properties.radiusMeters);
      next.geometry = circle.geometry; next.properties.center = circle.properties.center;
    } else {
      if(next.properties.kind==='rectangle'&&JSON.stringify(coordinates)!==JSON.stringify(next.geometry.coordinates)&&
          (coordinates.length!==1||!rectangular(coordinates[0])))throw Error('Keep rectangle sides aligned or convert to polygon first.');
      next.geometry.coordinates = coordinates;
    }
  }
  if (next.properties.center && next.properties.radiusMeters) next.geometry = radiusFeature(next.properties.center, next.properties.radiusMeters).geometry;
  return featureSchema.parse(next);
}
