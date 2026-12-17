import {frame,normalize,rotatable} from './transform';
import { nextPin,pinDefaults } from './marker';
import {labelOverlay} from './labels';
import {featureSchema} from './model';
import { distanceFactors } from './geometry';
import { drawingIcon } from './icons';
import { blankProject, newFeature, type DrawingFeature, type DrawingProject, type FeatureKind } from './model';
import { ProjectHistory } from './history';
import { changeLayer, updateFeature } from './layers';
import { measurementSummary, segmentSummary } from './measurements';
import { mountGeographicTools } from './geographic-tools';
import { createDrawingMap, styleUrl } from './map';
import { mountDrawingEngine, type DrawingTool } from './engine';
import { showProperties, applyProperties, propertyValues } from './properties';
import { mountEditorUI } from './editor-ui';
import { mountSearch } from './search';
import { mountFiles } from './files-ui';
import { clearDrafts, readDraft, writeDraft, type LocalDraft } from './local';
import { mountSharing } from './sharing';

export async function startEditor() {
  const root = document.querySelector<HTMLElement>('#drawing-editor')!;
  const el = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>(`#${id}`)!;
  const ui = mountEditorUI(root);
  let activeTool: DrawingTool = 'pan';
  const defaults = new Map<DrawingTool, DrawingFeature>();
  const keep = el<HTMLInputElement>('draw-keep');
  const pref = (key:string, value?:string) => {
    try {
      if(value !== undefined) localStorage.setItem('draw.v1.'+key,value);
      return localStorage.getItem('draw.v1.'+key);
    } catch { return null; }
  };
  keep.checked = pref('keep') !== 'false';
  keep.onchange = () => { pref('keep',String(keep.checked)); };
  const units=el<HTMLSelectElement>('style-distance');
  units.onchange=()=>{const field=el<HTMLSelectElement>('draw-distance-unit');field.value=units.value;field.dispatchEvent(new Event('change'));};
  el('draw-reset').onclick = () => { defaults.delete(activeTool); pref(activeTool,''); renderProperties(); };
  function remember(feature:DrawingFeature) {
    defaults.set(activeTool,feature);
    const {text,center,radiusMeters,name,group,description,...style} = feature.properties;
    pref(activeTool,JSON.stringify({...style,pin:style.pin?{...style.pin,caption:''}:undefined}));
  }
  let previewFrame = 0;
  let previewFeature: DrawingFeature | undefined;
  let restored: LocalDraft | undefined;
  try { restored = await readDraft(); el('draw-local-status').textContent = restored ? 'Previous browser draft restored.' : 'Changes will be saved in this browser.'; }
  catch { el('draw-local-status').textContent = 'Browser draft could not be restored. Download backups to keep your work.'; }
  let project = restored?.project ?? blankProject();
  const history = new ProjectHistory(project);
  let selected: string | undefined;
  const status = (message: string) => { el('draw-status').textContent = message; if (message.includes('radius center') || message.startsWith('Radius center')) el('draw-instructions').textContent = message; };
  const map = createDrawingMap(el('draw-map'), project);
  const updateLabels=labelOverlay(map);
  let renderedStyle = project.style;
  let saveTimer: ReturnType<typeof setTimeout> | undefined; let saveVersion = 0; let autosave = true; let loaded = false; let pendingSave = false;
  function scheduleSave() {
    if (!autosave) return;
    clearTimeout(saveTimer); const version = ++saveVersion; pendingSave = true; el('draw-local-status').textContent = 'Saving browser draft…';
    saveTimer = setTimeout(() => {
      void writeDraft({ project: snapshot(), ownership: sharing.owner() }).then(() => { if (version === saveVersion) { pendingSave = false; el('draw-local-status').textContent = 'Saved in this browser.'; } }).catch(() => { if (version === saveVersion) el('draw-local-status').textContent = 'Browser save failed. Download a project backup to keep your work.'; });
    }, 600);
  }
  const styleBusy = (busy: boolean) => {
    root.dataset.styleReady = String(!busy);
    root.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach(button => { button.disabled = busy; });
  };
  styleBusy(true);
  const engine = mountDrawingEngine(map, project, {
    style:()=>defaults.get(activeTool),
    keep: () => keep.checked,
    mode(tool) { activeTool = tool; ui.mode(tool); root.querySelectorAll<HTMLElement>('[data-tool]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.tool === tool))); },
    changed(feature) { const next = structuredClone(project); const i = next.features.findIndex(f => f.id === feature.id); if (i < 0) { const style = defaults.get(activeTool); if (style) { const { name, kind, center, radiusMeters, ...appearance } = style.properties; Object.assign(feature.properties, appearance); } if(feature.properties.pin)feature.properties.pin=nextPin(feature.properties.pin,project.features);
      next.features.push(feature); } else next.features[i] = feature; commit(next); },
    selected(id) { selected = id; if(!id&&!el('draw-panel').hidden&&activeTool==='select')ui.closePanels(); renderProperties(); root.querySelectorAll<HTMLElement>('button[data-feature-id]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.featureId === id))); if (id) { ui.title(`${project.features.find(f => f.id === id)?.properties.kind ?? 'Feature'} properties`); ui.openPanel('draw-panel'); root.querySelectorAll<HTMLElement>('[data-tool]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.tool === 'select'))); } }, deleted(id) { safely(() => commit(changeLayer(project, id, 'delete'))); }, status,
    live(feature) { el('draw-measurements').textContent = measurementSummary(feature, project); },
  });
  function safely(action: () => void) { try { action(); } catch (error) { status(error instanceof Error ? error.message : 'This action could not be completed.'); } }
  function sync() {
    updateLabels(project.features,project);
    engine.update(project);
    if (project.style !== renderedStyle) { renderedStyle = project.style; styleBusy(true); status('Loading map style…'); map.setStyle(styleUrl(project.style)); }
    el<HTMLSelectElement>('draw-style').value = project.style;
    render();
  }
  function commit(next: DrawingProject) { history.commit(next); project = history.value; sync(); autosave = true; scheduleSave(); }
  const angle=el<HTMLInputElement>('object-angle'),aligned=el<HTMLInputElement>('map-aligned');
  function rotateTo(value:number){
    const f=project.features.find(f=>f.id===selected);
    if(!f||!rotatable(f))return;
    safely(()=>commit(updateFeature(project,f.id,obj=>Object.assign(obj,frame(f).rotate(value)))));
  }
  angle.onchange=()=>rotateTo(angle.valueAsNumber);
  angle.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();angle.blur();}};
  root.querySelectorAll<HTMLButtonElement>('[data-turn]').forEach(b=>b.onclick=()=>rotateTo(b.dataset.turn==='reset'?0:Number(angle.value)+Number(b.dataset.turn)));
  aligned.onchange=()=>{if(selected)safely(()=>commit(updateFeature(project,selected!,f=>{f.properties.mapAligned=aligned.checked;})));};
  function rotationPanel(f?:DrawingFeature){
    el('object-rotation').hidden=!selected||!f||!rotatable(f);
    if(!f)return;
    angle.value=String(Number(normalize(f.properties.rotation).toFixed(6)));
    aligned.parentElement!.hidden=f.geometry.type!=='Point';aligned.checked=!!f.properties.mapAligned;
  }
  function renderProperties() {
    let f = project.features.find(f => f.id === selected);
    if (!f && ui.titles[activeTool]) {
      if (!defaults.has(activeTool)) {
        const polygon = ['polygon','rectangle','circle','area'].includes(activeTool);
        const point = ['marker','text'].includes(activeTool);
        const geometry: DrawingFeature['geometry'] = point ? { type:'Point', coordinates:[0,0] } : polygon ? { type:'Polygon', coordinates:[[[0,0],[1,0],[1,1],[0,0]]] } : { type:'LineString', coordinates:[[0,0],[1,1]] };
        defaults.set(activeTool, newFeature(activeTool as FeatureKind, geometry, activeTool==='marker'?{pin:pinDefaults(),size:42,fontSize:14}:activeTool === 'circle' ? { center:[0,0],radiusMeters:1000 } : activeTool === 'highlighter' ? { stroke:'#e0ad00',strokeOpacity:.35,strokeWidth:14 } : activeTool === 'arrow' ? { arrows:'end' } : activeTool === 'text' ? { text:'Your text' } : {}));
        const base = defaults.get(activeTool)!;
        try {
          const saved = JSON.parse(pref(activeTool) || '{}');
          const values = new FormData();
          for(const key of ['stroke','strokeOpacity','strokeWidth','strokeStyle','fill','fillOpacity','icon','size','arrows','fontSize','align','textColor','background','backgroundOpacity','rotation']) if(saved[key] != null) values.set(key,String(saved[key]));
          const styled=applyProperties(base,values);
          defaults.set(activeTool,featureSchema.parse({...styled,properties:{...styled.properties,pin:activeTool==="marker"?saved.pin??pinDefaults():undefined,labels:saved.labels,scaleZoom:saved.scaleZoom}}));
        } catch { /* Ignore malformed browser settings. */ }
      }
      f = defaults.get(activeTool);
    }
    rotationPanel(f);
    const form = el<HTMLFormElement>('draw-properties'); form.hidden = !f;
    const line=!!selected&&f?.geometry.type==='LineString';
    el('draw-quick').hidden=!selected||!f;
    el('connect-line').hidden=!line;
    el('extend-line').hidden=!line||f?.properties.kind!=='polyline';
    el('radius-quick').hidden=!selected||!f?.properties.radiusMeters||f.properties.locked;
    el('exact-edit').hidden=!selected||!f?.properties.radiusMeters||f.properties.locked;
    el('draw-reopen').hidden=!f;
    units.value=project.distanceUnit;
    units.parentElement!.hidden=['marker','text'].includes(activeTool);
    el('continue-setting').hidden=!['line','arrow','distance','polyline'].includes(activeTool);
    if(!f&&selected){selected=undefined;ui.closePanels();el('draw-quick').hidden=true;}
    el('draw-preferences').hidden = !!selected || !f;
    el('draw-property-hint').hidden = Boolean(selected);
    el('draw-property-hint').textContent = f ? 'Style for your next drawing.' : 'Choose a tool or select a feature to customize its style.';
    el('draw-feature-actions').hidden = !selected;
    el<HTMLButtonElement>('draw-delete-selection').disabled = !selected;
    if (!f) { el('draw-measurements').textContent = ''; el('draw-segments').textContent = ''; return; }
    showProperties(el('draw-property-fields'), f, !selected);
    el('draw-measurements').textContent = selected ? measurementSummary(f, project) : '';
    el('draw-segments').textContent = segmentSummary(f, project) || 'This feature has no line segments.';
  }
  function render() {
    const focused = document.activeElement as HTMLElement | null;
    const focusId = focused?.id;
    const focusRow = focused?.closest<HTMLElement>('.draw-layer')?.dataset.rowId;
    const focusAction = focused?.dataset.layerAction;
    el<HTMLButtonElement>('draw-undo').disabled = !history.canUndo; el<HTMLButtonElement>('draw-redo').disabled = !history.canRedo;
    el<HTMLButtonElement>('shape-undo').disabled = !history.canUndo;
    el('draw-empty').hidden = project.features.length > 0;
    el('draw-feature-count').textContent = String(project.features.length);
    const list = el('draw-layers'); list.replaceChildren();
    for (const feature of [...project.features].reverse()) {
      const filter = el<HTMLInputElement>('draw-filter').value.toLowerCase();
      if (filter && !`${feature.properties.name} ${feature.properties.group}`.toLowerCase().includes(filter)) continue;
      const row = document.createElement('div'); row.className = 'draw-layer'; row.dataset.rowId = feature.id;
      const select = document.createElement('button'); select.type = 'button'; select.textContent = feature.properties.name; select.title = `${feature.properties.kind}${feature.properties.group ? ` · ${feature.properties.group}` : ''}`; select.dataset.featureId = feature.id; select.setAttribute('aria-pressed', String(feature.id === selected));
      const icon = document.createElement('span'); icon.className = 'draw-feature-icon'; icon.setAttribute('aria-hidden', 'true');
      icon.append(drawingIcon(feature.properties.kind)); icon.style.color = feature.properties.stroke;
      select.prepend(icon); select.setAttribute('aria-label', feature.properties.name);
      select.onclick = () => { engine.setTool('select'); engine.select(feature.id); }; row.append(select);
      for (const [action, label] of [['visibility', feature.properties.hidden ? 'Show' : 'Hide'], ['lock', feature.properties.locked ? 'Unlock' : 'Lock']] as const) {
        const button = document.createElement('button'); button.type = 'button'; button.className = 'draw-layer-switch'; button.dataset.layerAction = action; button.textContent = action === 'visibility' ? (feature.properties.hidden ? '○' : '●') : (feature.properties.locked ? '▣' : '□'); button.setAttribute('role','switch'); button.setAttribute('aria-checked',String(action === 'visibility' ? !feature.properties.hidden : feature.properties.locked)); button.setAttribute('aria-label', `${label} ${feature.properties.name}`); button.title = `${label} ${feature.properties.name}`; button.onclick = () => safely(() => commit(changeLayer(project, feature.id, action))); row.append(button);
      }
      const menu = document.createElement('details'); menu.className = 'draw-layer-menu';
      const summary = document.createElement('summary'); summary.textContent = '⋯'; summary.setAttribute('aria-label',`Actions for ${feature.properties.name}`);
      const actions = document.createElement('div'); actions.className = 'draw-surface';
      for (const [action,label] of [['rename','Rename / properties'],['duplicate','Duplicate'],['up','Move up'],['down','Move down'],['locate','Zoom to feature'],['delete','Delete']] as const) {
        const button = document.createElement('button'); button.type = 'button'; button.textContent = label;
        button.onclick = () => { menu.open = false; if (action === 'rename') { engine.setTool('select'); engine.select(feature.id); el<HTMLDetailsElement>('draw-property-fields').querySelector<HTMLDetailsElement>('details.draw-advanced')!.open = true; el('draw-property-fields').querySelector<HTMLInputElement>('[name=name]')!.focus(); } else if (action === 'locate') engine.fit(feature.id); else safely(() => commit(changeLayer(project,feature.id,action))); }; actions.append(button);
      }
      menu.append(summary,actions); row.append(menu);
      list.append(row);
    }
    renderProperties();
    geographic?.refresh();
    if (focusId) root.querySelector<HTMLElement>(`#${focusId}`)?.focus({preventScroll:true});
    else if (focusRow && focusAction) root.querySelector<HTMLElement>(`[data-row-id="${focusRow}"] [data-layer-action="${focusAction}"]`)?.focus({preventScroll:true});
    else if (focusRow) (root.querySelector<HTMLElement>(`button[data-feature-id="${focusRow}"]`) ?? el('draw-layers-toggle')).focus({preventScroll:true});
  }
  root.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach(button => button.onclick = () => {
    engine.setTool(button.dataset.tool as DrawingTool);
    root.querySelectorAll('[data-tool]').forEach(other => other.setAttribute('aria-pressed', String(other === button)));
  });
  el('draw-fit').onclick = () => engine.fit();
  el('draw-clear').onclick = () => { if (project.features.length && confirm('Clear all unlocked drawings? You can undo this action.')) commit({ ...project, features: project.features.filter(f => f.properties.locked) }); };
  el('draw-undo').onclick = () => { engine.resetPath(); project = history.undo(); sync(); scheduleSave(); };
  el('draw-redo').onclick = () => { engine.resetPath(); project = history.redo(); sync(); scheduleSave(); };
  for (const action of ['delete', 'duplicate', 'up', 'down'] as const) el(`draw-${action}`).onclick = () => { if (selected) safely(() => commit(changeLayer(project, selected!, action))); };
  el('draw-locate-feature').onclick = () => engine.fit(selected);
  el<HTMLInputElement>('draw-filter').oninput = () => render();
  for(const id of ['connect-line','extend-line'])el(id).onclick=()=>{
    const f=project.features.find(x=>x.id===selected);
    if(f)engine.continueLine(f,id==='extend-line');
  };
  root.querySelectorAll<HTMLInputElement>('[data-snap]').forEach(input=>{
    const key='snap.'+input.dataset.snap;
    if(pref(key)!=null)input.checked=pref(key)==='true';
    input.onchange=()=>{pref(key,String(input.checked));};
  });
  const dialog=el<HTMLDialogElement>('radius-dialog');
  const exact=el<HTMLFormElement>('radius-edit');
  const size=exact.querySelector('input')!,unit=exact.querySelector('select')!;
  let factor=1;
  function convert(){
    const scale=distanceFactors[unit.value as keyof typeof distanceFactors];
    size.value=String(Number(size.value)*factor/scale);factor=scale;
    size.min=String(.01/scale);size.max=String(2e6/scale);
  }
  unit.onchange=convert;
  el('exact-edit').onclick=()=>{
    const f=project.features.find(x=>x.id===selected);
    if(!f?.properties.radiusMeters||f.properties.locked)return;
    size.value=String(f.properties.radiusMeters);factor=1;unit.value=project.distanceUnit;convert();dialog.showModal();
  };
  el('radius-cancel').onclick=()=>dialog.close();
  exact.onsubmit=event=>{
    event.preventDefault();
    safely(()=>{
      const data=new FormData();data.set('radiusMeters',size.value);data.set('radiusUnit',unit.value);
      commit(updateFeature(project,selected!,f=>Object.assign(f,applyProperties(f,data))));
      dialog.close();
    });
  };
  const propertyForm = el<HTMLFormElement>('draw-properties');
  propertyForm.addEventListener('upgrade-pin',()=>{if(selected)safely(()=>commit(updateFeature(project,selected!,f=>{
    const pin=pinDefaults();if(f.properties.icon==='number'){pin.type='number';pin.value=project.features.findIndex(x=>x.id===f.id)+1;}
    Object.assign(f.properties,{pin,size:42});
  })));});
  propertyForm.addEventListener('renumber',()=>safely(()=>{
    const target=project.features.find(f=>f.id===selected)?.properties;
    if(!target?.pin||target.locked)return;
    const next=structuredClone(project);let n=target.pin.value;
    for(const f of next.features.slice(next.features.findIndex(f=>f.id===selected))){
      const p=f.properties;if(!p.locked&&p.group===target.group&&p.pin?.type===target.pin.type)p.pin.value=n++;
    }
    commit(next);
  }));
  function editedFeature() { const feature = project.features.find(f => f.id === selected) ?? defaults.get(activeTool); if (!feature || feature.properties.locked) return; const data=propertyValues(propertyForm);
    const edited=applyProperties(feature,data);
    if(edited.properties.pin){rotationPanel(edited);}
    if(edited.properties.pin)el('draw-property-fields').dispatchEvent(new CustomEvent('pin-preview',{detail:edited.properties}));
    if(feature.geometry.type!=='Point'){
      const keys=[...data.keys()].filter(k=>k.startsWith('label')).map(k=>k.slice(5));
      return featureSchema.parse({...edited,properties:{...edited.properties,labels:keys.length?keys:undefined,
        scaleZoom:data.has('fixedWidth')?undefined:feature.properties.scaleZoom??map.getZoom()}});
    }
    return edited; }
  function applyEdit(refresh: boolean) {
    cancelAnimationFrame(previewFrame); previewFeature = undefined;
    try { if (!propertyForm.checkValidity()) { engine.update(project); propertyForm.reportValidity(); return; } const feature = editedFeature(); if (!feature) return;
      if (!selected) { remember(feature); status('Style saved for your next drawing.'); }
      else if (refresh) commit(updateFeature(project,selected,f => Object.assign(f,feature)));
      else { const next = updateFeature(project,selected,f => Object.assign(f,feature)); history.commit(next); project = history.value; engine.update(project); updateLabels(project.features,project); geographic.refresh(); scheduleSave(); el<HTMLButtonElement>('draw-undo').disabled = !history.canUndo; el<HTMLButtonElement>('draw-redo').disabled = !history.canRedo; }
      el('draw-property-error').textContent = '';
    } catch (error) { el('draw-property-error').textContent = error instanceof Error ? error.message : 'Check the property value.'; engine.update(project); }
  }
  propertyForm.onsubmit = event => { event.preventDefault(); applyEdit(true); };
  propertyForm.addEventListener('input', event => {
    if ((event.target as HTMLInputElement).type==='checkbox'||(event.target as HTMLElement).closest('.draw-advanced') || (event.target as HTMLInputElement).name === 'radiusMeters') return;
    cancelAnimationFrame(previewFrame);
    previewFrame = requestAnimationFrame(() => { try { if (!propertyForm.checkValidity()) return; previewFeature = editedFeature(); if (previewFeature && selected) engine.preview(previewFeature); else if (previewFeature) defaults.set(activeTool,previewFeature); } catch { /* Incomplete input leaves the last valid map preview intact. */ } });
  });
  propertyForm.addEventListener('change', event => { const target = event.target as HTMLInputElement; if (target.closest('.draw-advanced') || ['radiusMeters','radiusUnit'].includes(target.name) || target.type === 'range') return; applyEdit(false); });
  el('draw-delete-selection').onclick = () => el('draw-delete').click();
  el<HTMLSelectElement>('draw-style').onchange = event => {
    const style = (event.target as HTMLSelectElement).value as DrawingProject['style'];
    engine.cancel(); commit({ ...project, style });
  };
  root.addEventListener('keydown', event => {
    if ((event.target as HTMLElement).closest('input,textarea,select,[contenteditable=true]')) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') { event.preventDefault(); el(event.shiftKey ? 'draw-redo' : 'draw-undo').click(); }
    if (event.key === 'Escape') engine.escape();
    if (event.key === 'Delete' && selected) { event.preventDefault(); engine.deleteSelection(); }
  });
  map.on('load', () => { loaded = true; });
  map.on('moveend', () => { if (loaded) scheduleSave(); });
  let initializedTool = false;
  map.on('style.load', () => {
    styleBusy(false);
    if (!initializedTool) { initializedTool = true; root.querySelector<HTMLButtonElement>(`[data-tool="${root.dataset.initialTool}"]`)?.click(); }
  });
  map.on('error', () => status('Some map tiles could not load. Check your connection.'));
  const resize = new ResizeObserver(() => map.resize()); resize.observe(el('draw-map'));
  let navigated = false; map.on('movestart', event => { if (event.originalEvent) navigated = true; });
  const geographic = mountGeographicTools(root, map, () => project, commit, () => { engine.cancel(); ui.openPanel('draw-settings-panel'); }, status);
  const snapshot = (): DrawingProject => ({ ...project, viewport: { center: [map.getCenter().wrap().lng, map.getCenter().lat], zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() } });
  const sharing = mountSharing(root, snapshot, (next, restore) => { engine.cancel(); commit(next); if (restore) map.jumpTo(next.viewport); }, scheduleSave, restored?.ownership);
  mountFiles(root, map, snapshot, () => selected, (next, fit, replace) => { engine.cancel(); if (replace) sharing.setOwner(); commit(next); if (fit) engine.fit(); else map.jumpTo(next.viewport); });
  el('draw-new').onclick = async () => {
    if (!confirm('Start a new blank map? The current draft will be available under Restore previous draft.')) return;
    try { clearTimeout(saveTimer); await writeDraft({ project: snapshot(), ownership: sharing.owner() }, 'previous'); engine.cancel(); sharing.setOwner(); commit(blankProject()); map.jumpTo(project.viewport); }
    catch { status('Could not preserve the previous draft. Download a backup before starting a new map.'); }
  };
  el('draw-restore-draft').onclick = async () => {
    try { const previous = await readDraft('previous'); if (!previous) { status('There is no previous draft.'); return; } if (!confirm('Restore the previous draft? The current draft will become the previous draft.')) return;
      clearTimeout(saveTimer); await writeDraft({ project: snapshot(), ownership: sharing.owner() }, 'previous'); engine.cancel(); sharing.setOwner(previous.ownership); commit(previous.project); map.jumpTo(previous.project.viewport); status('Previous draft restored.');
    } catch { status('The previous draft could not be restored.'); }
  };
  el('draw-clear-draft').onclick = async () => {
    if (!confirm('Clear browser drafts and locally remembered recovery access? Download backups and recovery files first. The current map stays open.')) return;
    try { autosave = false; clearTimeout(saveTimer); ++saveVersion; await clearDrafts(); sharing.setOwner(); pendingSave = false; el('draw-local-status').textContent = 'Browser drafts cleared. The next edit will start a new local draft.'; }
    catch { status('Browser storage could not be cleared.'); }
  };
  window.addEventListener('beforeunload', event => { if (pendingSave) event.preventDefault(); });
  const search = mountSearch(root, center => { navigated = true; map.jumpTo({ center, zoom: 13 }); geographic.located(center); }, status);
  if (!restored) void search.coarse().then(center => { if (center && !navigated && !project.features.length) map.jumpTo({ center: [center.lng, center.lat], zoom: 10 }); });
  updateLabels(project.features,project);
  render();
}
