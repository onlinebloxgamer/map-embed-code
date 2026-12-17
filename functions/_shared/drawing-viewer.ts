import { mapId } from '../../src/lib/multiple-maps/schema';
import { publicDrawing } from './public-drawing';
import type { Env } from './runtime';
export function drawingViewer(embed: boolean): PagesFunction<Env> {
  return async ({ request, env, params, waitUntil }) => {
    const headers = new Headers({ 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Content-Security-Policy': `default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://tiles.openfreemap.org; connect-src 'self' https://tiles.openfreemap.org; base-uri 'none'; object-src 'none'; form-action 'none'; frame-ancestors ${embed ? '*' : "'self'"}` });
    const unavailable = () => new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Drawing unavailable</title><h1>This drawing is unavailable</h1><p>It may have been deleted or the link may be incorrect.</p></html>', { status: 404, headers });
    const id = mapId.safeParse(params.id); if (!id.success) return unavailable();
    try {
      const saved = await publicDrawing(request, env, id.data, waitUntil); if (saved.status === 404) return unavailable();
      const [payload, shell] = await Promise.all([saved.text(), env.ASSETS.fetch(new URL('/drawing-viewer/', request.url).toString())]);
      if (!shell.ok) throw new Error('Viewer unavailable');
      return new HTMLRewriter().on('#drawing-data', { element(node) { node.setInnerContent(payload.replaceAll('<', '\\u003c'), { html: true }); } }).transform(new Response(shell.body, { headers }));
    } catch { return new Response('The drawing viewer is temporarily unavailable.', { status: 503, headers }); }
  };
}
