import { api, createGeocoder, ApiError } from '../multiple-maps/client';
import { configSchema, coordinate } from '../multiple-maps/schema';
import { visitorCenter } from '../multiple-maps/visitor-location';
import { positionSchema, type Position } from './model';

export function mountSearch(root: HTMLElement, locate: (center: Position) => void, status: (message: string) => void) {
  const form = root.querySelector<HTMLFormElement>('#draw-search')!;
  const results = root.querySelector<HTMLElement>('#draw-search-results')!;
  let geocoder: ReturnType<typeof createGeocoder> | undefined;
  form.onsubmit = async event => {
    event.preventDefault(); results.replaceChildren();
    const query = String(new FormData(form).get('query') ?? '').trim();
    const button = form.querySelector<HTMLButtonElement>('[type=submit]')!; button.disabled = true; form.setAttribute('aria-busy', 'true'); status('Searching…');
    try {
      if (query.includes(',')) {
        const values = query.split(',').map(coordinate);
        if (values.length === 2 && values.every(Number.isFinite)) { const position = positionSchema.parse([values[1], values[0]]); locate(position); status('Moved to coordinates.'); return; }
      }
      if (query.length < 3) throw new Error('Enter at least three characters or latitude, longitude.');
      if (!geocoder) {
        const config = configSchema.parse(await api('/api/map-tool/config'));
        if (!config.geocoding) throw new Error('Address search is unavailable. Enter latitude, longitude or move the map.');
        geocoder = createGeocoder(config.turnstileSiteKey, 'en');
      }
      await geocoder.unlock(); const matches = await geocoder.search(query, 'search');
      status(matches.length ? 'Select a search result.' : 'Address not found. Try coordinates or a nearby place.');
      if (!matches.length) { const message = document.createElement('p'); message.textContent = 'Address not found. Try coordinates or a nearby place.'; results.append(message); }
      for (const match of matches) {
        const button = document.createElement('button'); button.type = 'button'; button.textContent = `${match.title} — ${match.address}`;
        button.onclick = () => { locate([match.lng, match.lat]); status(`Located ${match.title}.`); results.replaceChildren(); };
        results.append(button);
      }
    } catch (error) { const message = error instanceof ApiError && error.status === 429 ? 'Search quota temporarily exceeded. Wait before trying again.' : error instanceof Error ? error.message : 'Unable to verify address.'; status(message); const text = document.createElement('p'); text.setAttribute('role','alert'); text.textContent = message; results.append(text); }
    finally { button.disabled = false; form.setAttribute('aria-busy', 'false'); }
  };
  results.addEventListener('keydown', event => {
    const buttons = [...results.querySelectorAll('button')]; const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); buttons[(index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length]?.focus(); }
    if (event.key === 'Escape') { results.replaceChildren(); form.querySelector('input')?.focus(); event.stopPropagation(); }
  });
  form.querySelector('input')!.addEventListener('keydown', event => { if (event.key === 'ArrowDown') { event.preventDefault(); results.querySelector('button')?.focus(); } });
  root.addEventListener('pointerdown', event => { if (!form.contains(event.target as Node)) results.replaceChildren(); });
  root.querySelector<HTMLButtonElement>('#draw-location')!.onclick = () => {
    if (!navigator.geolocation) { status('Location is unavailable. You can enter coordinates.'); return; }
    status('Waiting for location permission…');
    navigator.geolocation.getCurrentPosition(p => { locate([p.coords.longitude, p.coords.latitude]); status('Moved to your location.'); }, () => status('Location was denied or unavailable. You can still navigate the map.'), { timeout: 10000, maximumAge: 60000 });
  };
  return { coarse: () => visitorCenter(AbortSignal.timeout(5000)) };
}
