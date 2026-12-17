import { api, verify } from '../multiple-maps/client';
import { configSchema } from '../multiple-maps/schema';
import { projectSchema, type DrawingProject } from './model';
import { ownershipSchema, type DrawingOwnership } from './ownership';
import { drawingLinks } from './embed';
import { download } from './download';

export function mountSharing(root: HTMLElement, state: () => DrawingProject, update: (project: DrawingProject, restore?: boolean) => void, credentialsChanged: () => void, initial?: DrawingOwnership) {
  const el = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>(`#${id}`)!;
  let ownership = initial; let busy = false;
  const dialog = el<HTMLDialogElement>('draw-share-dialog');
  const status = (message: string) => { el('draw-share-status').textContent = message; };
  const headers = () => ({ Authorization: `Bearer ${ownership!.token}` });
  function links() {
    el('draw-share-links').hidden = !ownership;
    if (!ownership) { el<HTMLIFrameElement>('draw-embed-preview').removeAttribute('src'); return; }
    const data = new FormData(el<HTMLFormElement>('draw-embed-form'));
    const result = drawingLinks(location.origin, ownership.id, state().title, { width: Number(data.get('width')), height: Number(data.get('height')), zoom: Number(data.get('zoom')), responsive: data.has('responsive'), navigation: data.has('navigation'), legend: data.has('legend') });
    el<HTMLInputElement>('draw-public-url').value = result.publicUrl; el<HTMLTextAreaElement>('draw-embed-code').value = result.code; el<HTMLIFrameElement>('draw-embed-preview').src = result.embedUrl;
  }
  async function action(work: () => Promise<void>) {
    if (busy) return; busy = true; dialog.querySelectorAll<HTMLButtonElement>('button:not(form[method=dialog] button)').forEach(b => { b.disabled = true; });
    try { await work(); } catch (error) { status(error instanceof Error ? error.message : 'The map service is unavailable. Your local drawing is unchanged.'); }
    finally { busy = false; dialog.querySelectorAll<HTMLButtonElement>('button').forEach(b => { b.disabled = false; }); }
  }
  el('draw-share').onclick = () => {
    const project = state(); const form = el<HTMLFormElement>('draw-save-form'); (form.elements.namedItem('title') as HTMLInputElement).value = project.title; (form.elements.namedItem('description') as HTMLTextAreaElement).value = project.description;
    (el<HTMLFormElement>('draw-embed-form').elements.namedItem('zoom') as HTMLInputElement).value = String(project.viewport.zoom); links(); dialog.showModal();
  };
  el<HTMLFormElement>('draw-save-form').onsubmit = event => { event.preventDefault(); void action(async () => {
    const data = new FormData(el<HTMLFormElement>('draw-save-form')); const project = projectSchema.parse({ ...state(), title: String(data.get('title')), description: String(data.get('description')) }); update(project);
    status('Saving map…');
    if (ownership) await api(`/api/drawings/${ownership.id}`, 'PATCH', project, headers());
    else {
      const config = configSchema.parse(await api('/api/map-tool/config'));
      const verification = await verify(config.turnstileSiteKey, 'publish-map', 'en');
      const result = await api('/api/drawings', 'POST', { configuration: project, verification }) as Record<string, unknown>;
      ownership = ownershipSchema.parse({ ...result, kind: 'drawing-map-recovery', version: 1 });
    }
    credentialsChanged(); links(); status('Saved. Download the private recovery file and keep it somewhere safe. Public updates can take up to one minute to appear.');
  }); };
  el<HTMLFormElement>('draw-embed-form').onsubmit = event => { event.preventDefault(); try { links(); } catch { status('Check the embed dimensions and zoom.'); } };
  for (const [button, field] of [['draw-copy-link', 'draw-public-url'], ['draw-copy-embed', 'draw-embed-code']]) el(button).onclick = () => void action(async () => { await navigator.clipboard.writeText(el<HTMLInputElement>(field).value); status('Copied.'); });
  el('draw-recovery-download').onclick = () => { if (ownership) download(new Blob([JSON.stringify(ownership)], { type: 'application/json' }), `drawing-${ownership.id}-private-recovery.json`); };
  el('draw-recover').onclick = () => void action(async () => {
    const file = el<HTMLInputElement>('draw-recovery-file').files?.[0]; if (!file || file.size > 8192) throw new Error('Choose a private drawing recovery JSON file smaller than 8 KiB.');
    const credentials = ownershipSchema.parse(JSON.parse(await file.text()));
    if (!confirm('Open this saved drawing in the editor? Download a project backup first if you want to keep the current drawing separately.')) return;
    const result = await api(`/api/drawings/${credentials.id}`, 'POST', undefined, { Authorization: `Bearer ${credentials.token}` }) as { configuration: unknown };
    const project = projectSchema.parse(result.configuration); ownership = credentials; update(project, true); credentialsChanged(); links(); status('Editing access restored.');
  });
  el('draw-delete-saved').onclick = () => void action(async () => {
    if (!ownership || !confirm('Delete this published map? Its public URL and embeds will stop working. This cannot be undone on the server.')) return;
    await api(`/api/drawings/${ownership.id}`, 'DELETE', undefined, headers()); ownership = undefined; credentialsChanged(); links(); status('Published map deleted. Your local drawing is still available.');
  });
  return { owner: () => ownership, setOwner(next?: DrawingOwnership) { ownership = next; links(); } };
}
