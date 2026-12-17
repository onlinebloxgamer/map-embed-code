import type { DrawingTool } from './engine';

const titles: Partial<Record<DrawingTool, string>> = { freehand:'Pen Style', highlighter:'Highlighter Style', line:'Line Style', polyline:'Polyline Style', arrow:'Arrow Style', polygon:'Polygon Style', rectangle:'Rectangle Style', circle:'Circle Style', marker:'Marker Style', text:'Text Style', distance:'Measurement Settings', area:'Measurement Settings' };
export function mountEditorUI(root: HTMLElement) {
  const el = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>(`#${id}`)!;
  let returnFocus: HTMLElement | undefined;
  function closePanels(focus = false) {
    root.querySelectorAll<HTMLElement>('.draw-panel').forEach(panel => { panel.hidden = true; });
    root.querySelectorAll('[data-panel],#draw-panel-toggle').forEach(button => button.setAttribute('aria-expanded','false'));
    if (focus) (returnFocus?.closest<HTMLDetailsElement>('details:not([open])')?.querySelector<HTMLElement>('summary') ?? returnFocus)?.focus();
  }
  function openPanel(id: string, trigger?: HTMLElement) {
    closePanels(); returnFocus = trigger ?? root.querySelector<HTMLElement>('[data-tool][aria-pressed=true]') ?? el('draw-panel-toggle');
    el(id).hidden = false;
    root.querySelectorAll(`[data-panel="${id}"]${id === 'draw-panel' ? ',#draw-panel-toggle' : ''}`).forEach(button => button.setAttribute('aria-expanded','true'));
  }
  root.querySelectorAll<HTMLElement>('[data-panel]').forEach(button => button.onclick = () => { const panel = el(button.dataset.panel!); if (panel.hidden) openPanel(panel.id, button); else closePanels(true); });
  root.querySelectorAll<HTMLElement>('[data-close-panel]').forEach(button => button.onclick = () => closePanels(true));
  el('draw-panel-toggle').onclick = () => el('draw-panel').hidden ? openPanel('draw-panel', el('draw-panel-toggle')) : closePanels(true);
  const menus = () => [...root.querySelectorAll<HTMLDetailsElement>('.draw-menu,.draw-tool-group,.draw-layer-menu')];
  root.addEventListener('click', event => {
    const target = event.target as HTMLElement;
    const summary = target.closest('summary');
    const menu = summary?.parentElement;
    if (menu?.matches('.draw-menu,.draw-tool-group,.draw-layer-menu')) menus().forEach(other => { if (other !== menu) other.open = false; });
    if (target.closest('button') && !target.closest('#draw-search')) menus().forEach(other => { other.open = false; });
  });
  document.addEventListener('pointerdown', event => { menus().forEach(menu => { if (!menu.contains(event.target as Node)) menu.open = false; }); });
  document.addEventListener('focusin', event => { menus().forEach(menu => { if (!menu.contains(event.target as Node)) menu.open = false; }); });
  root.addEventListener('keydown', event => {
    const target = event.target as HTMLElement;
    const menu = target.closest<HTMLDetailsElement>('.draw-menu,.draw-tool-group,.draw-layer-menu');
    if (menu && ['ArrowDown','ArrowUp','Home','End'].includes(event.key) && !target.matches('input,select,textarea')) {
      event.preventDefault(); menu.open = true;
      const items = [...menu.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
      const index = items.indexOf(target as HTMLButtonElement);
      items[event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (index + (event.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length]?.focus();
    }
    if (event.key !== 'Escape') return;
    if(root.dataset.unfinished==='true'&&!target.closest('input,textarea,select,dialog')&&!menus().some(m=>m.open))return;
    const open = menus().find(menu => menu.open);
    if (open) { open.open = false; open.querySelector('summary')?.focus(); event.preventDefault(); event.stopImmediatePropagation(); }
    else if (root.querySelector('.draw-panel:not([hidden])')) { closePanels(true); event.preventDefault(); event.stopImmediatePropagation(); }
  });
  root.querySelectorAll<HTMLElement>('[data-proxy]').forEach(button => button.onclick = () => el(button.dataset.proxy!).click());
  root.querySelectorAll<HTMLElement>('[data-share-open],[data-embed-open]').forEach(button => button.onclick = () => {
    el('draw-share').click();
    if (button.hasAttribute('data-embed-open') && !el('draw-share-links').hidden) el('draw-embed-code').focus();
  });
  const radiusButton = el('draw-radius-open');
  if (radiusButton) radiusButton.onclick = () => { root.querySelector<HTMLButtonElement>('[data-tool=pan]')?.click(); openPanel('draw-settings-panel', el('draw-radius-open')); el<HTMLDetailsElement>('draw-radius-tools').open = true; el('draw-radius-tools').scrollIntoView({ block:'nearest' }); };
  const legendSettings = el('draw-legend-form').closest('details')!;
  el('draw-legend-settings-slot').append(legendSettings);
  root.querySelectorAll<HTMLInputElement>('input[type=checkbox]').forEach(input => input.setAttribute('role','switch'));
  const full = el('draw-fullscreen');
  function fullscreenState() {
    const active = document.fullscreenElement === root || root.classList.contains('draw-fullscreen');
    full.setAttribute('aria-label', active ? 'Exit fullscreen editor' : 'Fullscreen editor'); full.setAttribute('aria-pressed',String(active));
    full.dataset.tip = active ? 'Exit fullscreen editor' : 'Fullscreen editor';
  }
  full.onclick = async () => {
    if (document.fullscreenElement === root) await document.exitFullscreen();
    else if (root.classList.contains('draw-fullscreen')) { root.classList.remove('draw-fullscreen'); document.documentElement.classList.remove('draw-fullscreen-open'); }
    else { try { await root.requestFullscreen(); } catch { root.classList.add('draw-fullscreen'); document.documentElement.classList.add('draw-fullscreen-open'); } }
    fullscreenState();
  };
  document.addEventListener('fullscreenchange',fullscreenState);
  document.addEventListener('keydown',event => { if (event.key === 'Escape' && root.classList.contains('draw-fullscreen')) { root.classList.remove('draw-fullscreen'); document.documentElement.classList.remove('draw-fullscreen-open'); fullscreenState(); } });
  function mode(tool: DrawingTool) {
    const touch = matchMedia('(pointer:coarse)').matches; const click = touch ? 'Tap' : 'Click';
    const instructions: Record<DrawingTool,string> = {
      pan:'Drag the map to move around.', select:`${click} a feature to edit its properties.`, freehand:`${click} to start. Move to draw, then ${click.toLowerCase()} to finish.`, highlighter:`${click} to start highlighting. ${click} again to finish.`,
      line:`${click} a start point, then an end point.`, arrow:`${click} a start point, then an arrow tip.`, polyline:`${click} to add points. ${touch ? 'Double-tap' : 'Double-click'} to finish.`, distance:`${click} to measure points. ${touch ? 'Double-tap' : 'Double-click'} to finish.`,
      polygon:`${click} at least three corners. Close at the first point.`, area:`${click} at least three corners. Close to measure area.`, rectangle:`${click} two opposite corners.`, circle:`${click} a center, then an edge.`, marker:`${click} the map to place a marker.`, text:`${click} the map to add an annotation.`, eraser:`${click} an unlocked feature to remove it.`,
    };
    el('draw-instructions').textContent = instructions[tool];
    root.querySelectorAll<HTMLDetailsElement>('.draw-tool-group').forEach(group => { group.dataset.active = String(Boolean(group.querySelector(`[data-tool="${tool}"]`))); });
    if (titles[tool]) { el('draw-panel-title').textContent = titles[tool]!; openPanel('draw-panel', root.querySelector<HTMLElement>(`[data-tool="${tool}"]`) ?? undefined); }
    else closePanels();
  }
  return { openPanel, closePanels, mode, title: (title: string) => { el('draw-panel-title').textContent = title; }, titles };
}
