import { projectSchema } from '../../src/lib/drawing/model';
import { database, json, type Env } from './runtime';
const key = (request: Request, id: string) => new Request(new URL(`/api/drawings/${id}`, request.url));
export async function publicDrawing(request: Request, env: Env, id: string, waitUntil: (promise: Promise<unknown>) => void): Promise<Response> {
  const cache = typeof caches === 'undefined' ? undefined : caches.default;
  const hit = await cache?.match(key(request, id)); if (hit) return hit;
  const row = await database(env).prepare('SELECT configuration FROM drawing_maps WHERE id = ?').bind(id).first<{ configuration: string }>();
  let response: Response;
  if (!row) response = json({ error: 'This drawing is unavailable.' }, 404, 'public, max-age=0, s-maxage=15');
  else {
    const project = projectSchema.parse(JSON.parse(row.configuration));
    // Hidden editor features are retained for recovery, not disclosed through public views.
    project.features = project.features.filter(f => !f.properties.hidden);
    response = json({ id, configuration: project }, 200, 'public, max-age=0, s-maxage=60');
  }
  if (cache) waitUntil(cache.put(key(request, id), response.clone()).catch(() => {}));
  return response;
}
export async function invalidateDrawing(request: Request, id: string) { if (typeof caches !== 'undefined') await caches.default.delete(key(request, id)).catch(() => {}); }
