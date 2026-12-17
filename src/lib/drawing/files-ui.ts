import {mountExport} from './export-ui';
import type { Map } from 'maplibre-gl';
import type { DrawingProject } from './model';
import type { ImportPreview } from './imports';

export function mountFiles(root: HTMLElement, map: Map, state: () => DrawingProject, selection:()=>string|undefined, apply: (project: DrawingProject, fit: boolean, replace?: boolean) => void) {
  const el = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>(`#${id}`)!;
  const importDialog = el<HTMLDialogElement>('draw-import-dialog'); const exportDialog = el<HTMLDialogElement>('draw-export-dialog');
  let preview: ImportPreview | undefined; let generation = 0;
  el('draw-import').onclick = () => importDialog.showModal();
  const openExport=mountExport(exportDialog,map,state,selection);
  el('draw-export').onclick=()=>openExport();
  root.querySelectorAll<HTMLButtonElement>('[data-export-format]').forEach(button=>button.onclick=()=>openExport(button.dataset.exportFormat));
  async function openFile(file: File) {
    const current = ++generation; preview = undefined; el<HTMLButtonElement>('draw-import-apply').disabled = true; el('draw-import-preview').textContent = 'Validating file…';
    if (!importDialog.open) importDialog.showModal();
    try {
      const { readImport } = await import('./imports'); const result = await readImport(file); if (current !== generation) return; preview = result;
      const box = el('draw-import-preview'); box.replaceChildren(); const summary = document.createElement('p'); summary.textContent = `${result.project.features.length} valid features from ${result.sourceCount} source features.`; box.append(summary);
      const list = document.createElement('ul'); for (const warning of result.warnings) { const li = document.createElement('li'); li.textContent = warning; list.append(li); } box.append(list);
      const names = document.createElement('p'); names.textContent = result.project.features.map(f => `${f.properties.name} (${f.geometry.type})`).join(', '); box.append(names);
      el<HTMLButtonElement>('draw-import-apply').disabled = !result.project.features.length && !result.restoreViewport;
    } catch (error) { if (current === generation) el('draw-import-preview').textContent = error instanceof Error ? error.message : 'The file could not be imported.'; }
  }
  el<HTMLInputElement>('draw-import-file').onchange = event => { const file = (event.target as HTMLInputElement).files?.[0]; if (file) void openFile(file); };
  root.addEventListener('dragover', event => { if (event.dataTransfer?.types.includes('Files')) event.preventDefault(); });
  root.addEventListener('drop', event => { if (event.dataTransfer?.files.length) { event.preventDefault(); void openFile(event.dataTransfer.files[0]); } });
  el('draw-import-apply').onclick = async () => {
    if (!preview) return;
    try {
      const replace = el<HTMLSelectElement>('draw-import-mode').value === 'replace';
      if (replace && !confirm('Replace the current map with this import? You can undo this action.')) return;
      const { mergeImport } = await import('./imports'); const next = replace ? preview.project : mergeImport(state(), preview.project);
      apply(next, !replace || !preview.restoreViewport, replace); importDialog.close(); preview = undefined; el<HTMLButtonElement>('draw-import-apply').disabled = true;
    } catch (error) { el('draw-import-preview').textContent = error instanceof Error ? error.message : 'The import exceeds map limits.'; }
  };
}
