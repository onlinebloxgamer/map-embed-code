import type { Map } from 'maplibre-gl';
import type { DrawingProject } from './model';
import type { Settings } from './export-content';
const key = 'draw-export-v1';
export function mountExport(
  dialog: HTMLDialogElement,
  map: Map,
  state: () => DrawingProject,
  selection: () => string | undefined,
) {
  const form = dialog.querySelector<HTMLFormElement>('#draw-export-form')!;
  const find = (id: string) => dialog.querySelector<HTMLElement>('#' + id)!;
  const control = (name: string) => form.elements.namedItem(name) as HTMLInputElement;
  const status = find('draw-export-status'),
    paper = find('export-paper'),
    caption = dialog.querySelector('figcaption')!;
  const fields = find('draw-image-options') as HTMLFieldSetElement;
  const button = form.querySelector<HTMLButtonElement>('[type=submit]')!;
  let project: DrawingProject,
    selected: string | undefined,
    session: ReturnType<typeof import('./image-export').imageSession> | undefined;
  let pending: AbortController | undefined,
    timer: number,
    busy = false;
  const all = () => Array.from(fields.querySelectorAll<HTMLInputElement>('input,select,textarea'));
  const order = () => Array.from(find('export-order').children, (row) => (row as HTMLElement).dataset.id!);
  const options = () => Object.fromEntries(new FormData(form)) as Settings;
  function reset() {
    const format = control('format').value;
    form.reset();
    control('format').value = format;
    control('title').value = project.title;
    control('description').value = project.description;
    control('keyTitle').value = project.legend.title;
    find('export-list').replaceChildren();
    find('export-order').replaceChildren();
    for (const f of project.features.filter((f) => !f.properties.hidden)) {
      const name = f.properties.name || f.properties.kind;
      const row = document.createElement('div'),
        item = document.createElement('div');
      item.dataset.id = f.id;
      const span = document.createElement('span');
      span.textContent = name;
      row.append(span);
      function check(target: HTMLElement, prefix: string, text: string, checked = true) {
        const label = document.createElement('label'),
          input = document.createElement('input');
        label.className = 'ex-check';
        input.type = 'checkbox';
        input.name = prefix + f.id;
        input.checked = checked;
        input.setAttribute('aria-label', text + ' ' + name);
        label.append(input, text);
        target.append(label);
      }
      check(row, 'show', 'Draw');
      check(row, 'info', 'Info');
      check(item, 'key', 'Include', f.properties.legend);
      const label = document.createElement('input');
      label.type = 'text';
      label.maxLength = 120;
      label.name = 'label' + f.id;
      label.value = name;
      label.setAttribute('aria-label', 'Legend label for ' + name);
      item.append(label);
      for (const up of [true, false]) {
        const move = document.createElement('button');
        move.type = 'button';
        move.textContent = up ? '↑' : '↓';
        move.setAttribute('aria-label', 'Move ' + name + (up ? ' up' : ' down'));
        move.onclick = () => {
          if (up) item.previousElementSibling?.before(item);
          else item.nextElementSibling?.after(item);
          move.focus();
          refresh();
        };
        item.append(move);
      }
      find('export-list').append(row);
      find('export-order').append(item);
    }
  }
  function preset(value: string) {
    if (value === 'custom') return;
    const rich = value === 'report' || value === 'annotated';
    const presentation = value === 'report' || value === 'presentation';
    for (const input of fields.querySelectorAll<HTMLInputElement>('[data-content]')) {
      input.checked =
        input.defaultChecked ||
        (['heading', 'intro', 'legend'].includes(input.name)
          ? presentation
          : ['notes', 'coords', 'numbers', 'symbols'].includes(input.name)
            ? value === 'report'
            : input.name === 'names'
              ? rich || presentation
              : rich && !['scale', 'north'].includes(input.name));
    }
    control('captions').value = value === 'clean' ? 'inherit' : 'show';
    control('placement').value = value === 'report' ? 'section' : 'map';
  }
  function stop() {
    clearTimeout(timer);
    pending?.abort();
    pending = undefined;
  }
  function refresh() {
    stop();
    const format = control('format').value;
    const image = ['png', 'jpg', 'pdf'].includes(format);
    fields.hidden = fields.disabled = !image;
    find('export-preview').hidden = !image;
    find('export-data-note').hidden = image;
    status.textContent = '';
    paper.replaceChildren();
    if (!image) {
      session?.dispose();
      session = undefined;
      return;
    }
    const custom = control('width').value === 'custom';
    for (const [name, show] of Object.entries({
      quality: format === 'jpg',
      page: format === 'pdf',
      cw: custom,
      ch: custom,
      orientation: !custom,
      padding: control('coverage').value !== 'current',
      title: control('heading').checked,
      description: control('intro').checked,
    })) {
      control(name).parentElement!.hidden = !show;
      control(name).disabled = !show;
    }
    find('export-key').hidden = !control('legend').checked;
    find('export-order').hidden = control('mode').value !== 'custom';
    const allowed = !!selected && !!control('show' + selected)?.checked;
    form.querySelector<HTMLOptionElement>('[value=selected]')!.disabled = !allowed;
    find('export-hint').hidden = allowed;
    if (!allowed && control('coverage').value === 'selected') control('coverage').value = 'current';
    caption.textContent = 'Preparing preview…';
    const { signal } = (pending = new AbortController());
    timer = window.setTimeout(async () => {
      try {
        const { imageSession, dimensions } = await import('./image-export');
        signal.throwIfAborted();
        const o = options(),
          { width, height } = dimensions(map, o);
        session ??= imageSession(map, true);
        const canvas = await session.render(project, { o, selected, order: order(), signal });
        signal.throwIfAborted();
        paper.replaceChildren(canvas);
        caption.textContent =
          'Map ' + width + ' × ' + height + ' px · Complete ' + canvas.dataset.size + ' px';
        if (format === 'pdf') {
          paper.style.aspectRatio = o.page === 'portrait' ? '210/297' : '297/210';
          const portrait = o.page === 'portrait';
          paper.style.width = portrait ? 'min(100%,28dvh)' : 'min(100%,56dvh)';
          paper.style.marginInline = 'auto';
          paper.style.padding = '0';
          canvas.style.width = portrait ? '90.47%' : '93.26%';
          canvas.style.height = portrait ? '93.26%' : '90.47%';
          if (matchMedia('(max-width:720px)').matches) paper.style.width = portrait ? '13dvh' : '26dvh';
        } else paper.removeAttribute('style');
      } catch (e) {
        if (!signal.aborted) {
          session?.dispose();
          session = undefined;
          caption.textContent = e instanceof Error ? e.message : 'Preview unavailable.';
        }
      }
    }, 200);
  }
  find('export-reset').onclick = () => {
    reset();
    refresh();
  };
  find('export-reuse').onclick = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
      if (!saved) throw Error();
      reset();
      for (const input of all()) {
        const value = saved.values[input.name];
        if (
          saved.order.join() !== order().join() &&
          ['title', 'description', 'keyTitle'].includes(input.name)
        )
          continue;
        if (typeof value === 'boolean') input.checked = value;
        else if (typeof value === 'string') input.value = value;
      }
      for (const id of saved.order)
        control('label' + id)?.parentElement &&
          find('export-order').append(control('label' + id).parentElement!);
      refresh();
    } catch {
      status.textContent = 'No previous settings available in this browser.';
    }
  };
  form.oninput = (event) => {
    const input = event.target as HTMLInputElement;
    if (input.name === 'preset') {
      if (input.value === 'clean') reset();
      else preset(input.value);
    } else if (input.name !== 'format') control('preset').value = 'custom';
    refresh();
  };
  dialog.onclose = () => {
    stop();
    session?.dispose();
    session = undefined;
    paper.replaceChildren();
  };
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (busy) return;
    stop();
    const o = options(),
      format = o.format,
      { signal } = (pending = new AbortController());
    const preferences = {
      values: Object.fromEntries(all().map((i) => [i.name, i.type === 'checkbox' ? i.checked : i.value])),
      order: order(),
    };
    busy = button.disabled = true;
    find('export-settings').inert = true;
    status.textContent = 'Preparing download…';
    try {
      const { download, exportData } = await import('./file-exports');
      let blob: Blob;
      if (format === 'png' || format === 'jpg' || format === 'pdf') {
        status.textContent = 'Rendering map and drawings…';
        const { imageSession, pdfBlob, imageBlob, dimensions } = await import('./image-export');
        const { width, height } = dimensions(map, o);
        const reusable = Math.max(width, height) <= 800;
        if (!reusable) {
          session?.dispose();
          session = undefined;
        }
        const final = reusable ? (session ??= imageSession(map, true)) : imageSession(map);
        let canvas: HTMLCanvasElement;
        try {
          canvas = await final.render(project, { o, selected, order: preferences.order, signal });
        } finally {
          if (!reusable) final.dispose();
        }
        status.textContent = 'Encoding ' + format.toUpperCase() + '…';
        blob =
          format === 'pdf'
            ? await pdfBlob(canvas, o.page === 'portrait' ? 'portrait' : 'landscape')
            : await imageBlob(canvas, format, +o.quality);
        signal.throwIfAborted();
        try {
          localStorage.setItem(key, JSON.stringify(preferences));
        } catch {
          /* Optional storage */
        }
      } else if (format === 'json' || format === 'geojson' || format === 'kml' || format === 'gpx') {
        const result = exportData(project, format);
        if (
          result.warnings.length &&
          !confirm(result.warnings.join('\n') + '\nContinue with this download?')
        ) {
          status.textContent = 'Download canceled.';
          return;
        }
        blob = new Blob([result.text], { type: result.mime });
      } else throw Error('Unsupported format.');
      signal.throwIfAborted();
      download(blob, 'drawn-map.' + format);
      status.textContent = 'Download prepared.';
    } catch (e) {
      if (!signal.aborted)
        status.textContent = e instanceof Error ? e.message : 'Export failed. Try a smaller resolution.';
    } finally {
      busy = button.disabled = false;
      find('export-settings').inert = false;
    }
  };
  return (format = 'png') => {
    project = state();
    selected = selection();
    control('format').value = format;
    reset();
    dialog.showModal();
    refresh();
  };
}
